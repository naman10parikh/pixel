// Files that stay behind for their size must be named, a rounded id must not run a tool, and a long question must not
// start a program for each word and file. Runs against dist/. Sandbox.create is replaced, so nothing reaches the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Sandbox } from "e2b";
import { auditInSandbox, collectSource } from "../dist/lib/sandbox.js";

const REPO = fileURLToPath(new URL("..", import.meta.url));

test("the sandbox audit names each file it left out for its size or type, and no login file is ever sent", async (t) => {
  const app = mkdtempSync(join(tmpdir(), "pixel-left-"));
  const real = { create: Sandbox.create, key: process.env.E2B_API_KEY ?? "" };
  t.after(() => ((Sandbox.create = real.create), (process.env.E2B_API_KEY = real.key), rmSync(app, { recursive: true, force: true })));
  process.env.E2B_API_KEY = "placeholder";
  Sandbox.create = async () => ({
    files: { write: async () => [] },
    commands: { run: async () => ({ stdout: "__RC__=0\n", stderr: "", exitCode: 0 }) },
    kill: async () => true,
  });
  writeFileSync(join(app, "package.json"), "{}");
  const upload = async () => (await auditInSandbox(app)).steps.find((s) => s.gate === "sandbox-upload").detail;
  assert.equal(await upload(), "1 source files uploaded");
  const big = 10 * 1024 * 1024 + 1;
  writeFileSync(join(app, "hero.png"), Buffer.alloc(big));
  writeFileSync(join(app, "data.json"), "x".repeat(big));
  writeFileSync(join(app, "scene.glb"), Buffer.alloc(600 * 1024, 0xff));
  writeFileSync(join(app, "guide.pdf"), "x");
  const detail = await upload();
  for (const name of ["hero.png", "data.json", "scene.glb", "guide.pdf"]) assert.ok(detail.includes(name), `${name} is not named: ${detail}`);

  const login = ["credentials", "json"].join(".");
  for (const name of [login, "_netrc", ".git-credentials"]) writeFileSync(join(app, name), "x");
  assert.deepEqual(collectSource(app).map((f) => f.path), ["package.json"]);
});

test("MCP: an id too large to send back exactly gets an error, not an answer under another id", () => {
  const line = (id) => `{"jsonrpc":"2.0","id":${id},"method":"ping"}\n`;
  const input = line("9007199254740993") + line("1e400") + line("9007199254740991");
  const r = spawnSync(process.execPath, [join(REPO, "dist", "mcp-server.js")], { input, encoding: "utf8", timeout: 60_000 });
  const got = r.stdout.trimEnd().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(got.map((m) => [m.id, m.error?.code]), [[null, -32600], [null, -32600], [9007199254740991, undefined]]);
});

test("a long brain question starts about one grep for each word", (t) => {
  const root = mkdtempSync(join(tmpdir(), "pixel-grep-count-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const d of ["scripts", "brain", "bin"]) mkdirSync(join(root, d));
  writeFileSync(join(root, "scripts", "memory-search.sh"), readFileSync(join(REPO, "scripts", "memory-search.sh")));
  const words = Array.from({ length: 32 }, (_, i) => `word${i}`);
  for (let i = 0; i < 9; i++) writeFileSync(join(root, "brain", `n${i}.md`), `${words.join(" ")}\n`.repeat(i + 1));
  const real = spawnSync("bash", ["-c", "command -v grep"], { encoding: "utf8" }).stdout.trim();
  writeFileSync(join(root, "bin", "grep"), `#!/bin/sh\necho x >> "${join(root, "calls")}"\nexec "${real}" "$@"\n`);
  chmodSync(join(root, "bin", "grep"), 0o755);
  const env = { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}` };
  const r = spawnSync("bash", [join(root, "scripts", "memory-search.sh"), words.join(" ")], { encoding: "utf8", env });
  const calls = readFileSync(join(root, "calls"), "utf8").length / 2;
  assert.ok(calls <= 45, `${calls} greps`);
  const scores = [...r.stdout.matchAll(/^\[\d+\] brain\/n(\d)\.md \(score: (\d+)\)/gm)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.deepEqual(scores, [8, 7, 6, 5, 4].map((n) => [n, (n + 1) * 32 * 2 * 10]), r.stdout + r.stderr);
});
