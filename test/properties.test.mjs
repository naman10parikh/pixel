// test/properties.test.mjs: rules that hold for any input, each tried on 1,000 or more generated ones.
// The generator is seeded, so a failure repeats, and the message shows the input. Runs against dist/ (build first).
// Sandbox.create is replaced, so nothing reaches the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Sandbox } from "e2b";
import { auditInSandbox, collectSource } from "../dist/lib/sandbox.js";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));
let state = 20261228;
const int = (n) => Math.floor(((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32) * n);
const pick = (list) => list[int(list.length)];
const CHARS = [..."aZ09 _-.~/\\\"'{}[]<>&$\n\r\t\0éЖ日🙂", "\u{2028}", "\u{2029}", "\u{feff}", "\u{d83d}"];
const text = (max = 40) => Array.from({ length: int(max) }, () => pick(CHARS)).join("");

test("MCP: a request gets one answer under its own id, a notification none, any other line one error under null", () => {
  const BAD = ["null", "12", "[]", "{}", "true", '"ping"', '{"id":1}', '{"id":1,"method":5}', '[{"id":1,"method":"ping"}]'];
  const lines = [];
  const due = { now: [], queued: [] }; // the answers owed, in order; only tool calls wait for each other
  for (let i = 0; i < 1200; i++) {
    const method = pick(["ping", "initialize", "tools/list", "tools/call", "tools/call", "toString", "", "notifications/initialized", text()]);
    const name = pick(["pixel_taste_check", "pixel_taste_check", "toString", "constructor", "", 7, null]);
    const params = pick([undefined, null, [], "x", { name }, { name, arguments: pick([null, [], "x", { code: text() }, { code: NaN }]) }]);
    const id = pick([i, -i - 0.5, i * 2 ** 41, `${i}`, `${i}${text()}`]);
    const known = method === "tools/call" ? params?.name === "pixel_taste_check" : /^(ping|initialize|tools\/list)$/.test(method);
    const kind = pick(["request", "request", "notification", "not a request", "not JSON", "blank"]);
    if (kind === "request") due[method === "tools/call" ? "queued" : "now"].push({ at: i, id, code: known ? undefined : -32600 });
    if (kind.startsWith("not ")) due.now.push({ at: i, id: null, code: kind === "not JSON" ? -32700 : -32600 });
    if (kind === "not a request") lines.push(pick(BAD));
    else if (kind === "not JSON") lines.push(pick(['{"id":1,"meth', "ping", "{]", "NaN"]));
    else if (kind === "blank") lines.push(pick(["", "  ", "\t\r"]));
    else lines.push(JSON.stringify({ jsonrpc: "2.0", id: kind === "request" ? id : undefined, method, params }));
  }
  lines.push('{"id":"last","method":"ping"}'); // with no newline after it
  due.now.push({ at: 1200, id: "last" });
  const r = spawnSync(process.execPath, [SERVER], { input: lines.join("\n"), encoding: "utf8", timeout: 60_000, maxBuffer: 2 ** 26 });
  const calls = new Set(due.queued.map((d) => d.id));
  const replies = r.stdout.trimEnd().split("\n").map((l) => JSON.parse(l));
  for (const kind of ["now", "queued"]) {
    const got = replies.filter((m) => calls.has(m.id) === (kind === "queued"));
    for (let n = 0; n < Math.max(got.length, due[kind].length); n++) {
      const [m, want] = [got[n], due[kind][n]];
      const codeOk = want?.id === null ? m?.error?.code === want.code : (m?.error === undefined) === (want?.code === undefined);
      if (m && want && Object.is(m.id, want.id) && codeOk && "result" in m === !m.error) continue;
      const input = lines.slice(due[kind][n - 1]?.at ?? 0, (want?.at ?? lines.length) + 1); // from the last good line on
      assert.fail(`input ${JSON.stringify(input)}\ngot ${JSON.stringify(m)?.slice(0, 300)}`);
    }
  }
});

test("upload: no env file, registry login or private key leaves the host, and every other file arrives byte for byte", (t) => {
  const root = mkdtempSync(join(tmpdir(), "pixel-rule-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const base64 = (n) => Array.from({ length: n }, () => pick([..."ABCxyz0189+/"])).join("");
  const pem = (what, head = "", nl = pick(["\n", "\r\n"])) => ["-----BEGIN ", `${what}-----`, nl, head, base64(64), nl, base64(int(64)), nl, "-----END ", `${what}-----`].join("");
  const locked = "Proc-Type: 4,ENCRYPTED\nDEK-Info: AES-256-CBC,0123456789ABCDEF0123456789ABCDEF\n\n";
  const key = () => pem(pick(["", "RSA ", "EC ", "OPENSSH ", "ENCRYPTED "]) + "PRIVATE KEY", pick(["", locked]));
  const copy = () => pick(["", "", "~", ".bak", " copy", " 2", "-local", "_prod", ".local"]);
  const SECRET = [
    () => [pick([".env", ".ENV", ".envrc", ".npmrc", ".netrc", ".yarnrc.yml"]) + copy(), text()],
    () => [pick(["prod.env", "docker.ENV", "server.pem", "server.KEY", "store.p12", "store.pfx"]), text()],
    () => [pick(["id_rsa", "id_ed25519", "AuthKey_A1.p8", "server.pem", "notes.txt"]) + copy(), text() + key() + text()],
    () => [pick(["service-account.json", "firebase.json"]), JSON.stringify({ type: "x", private_key: key() }, null, int(3))],
  ];
  const PLAIN = [
    () => [pick(["page.tsx", "globals.css", "data.json", "env.ts", "query.key.ts", "npmrc.md", "ünïcode 🙂.ts"]), text(300)],
    () => ["pem.ts", `const pem = "${["-----BEGIN ", "PRIVATE KEY-----"].join("")}\\n" + key.match(/.{1,64}/g).join("\\n");`],
    () => [pick(["id_rsa.pub", "server.crt"]), pem(pick(["CERTIFICATE", "PUBLIC KEY"]))],
    () => ["file." + pick(["glb", "mp3", "csv", "eot", "tgz", "PNG", "woff2", "wasm"]), Buffer.from(Array.from({ length: int(60) }, () => int(256)))],
    () => ["pnpm-lock.yaml", "x".repeat(int(8) ? int(9) : 512 * 1024 - 1 + int(3))],
  ];
  const want = new Map();
  for (let i = 0; i < 1000; i++) {
    const secret = int(2) === 0;
    const [name, data] = pick(secret ? SECRET : PLAIN)();
    const dir = join(`d${i}`, pick(["", "app/[id]"]));
    mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, dir, name), data);
    if (!secret) want.set(join(dir, name), Buffer.from(data));
  }
  for (const { path, data } of collectSource(root, Infinity)) {
    assert.ok(want.has(path), `a secret was uploaded: ${path}`);
    assert.ok(Buffer.from(data).equals(want.get(path)), `changed on the way: ${path}`);
    want.delete(path);
  }
  assert.deepEqual([...want.keys()], [], "left behind");
  const sources = (max) => collectSource(root, max).filter((f) => !/\.(png|woff2|wasm|tgz)$/i.test(f.path)).length;
  for (const max of [0, 1, int(30), int(300)]) assert.ok(sources(max) <= max, `the limit ${max} was passed`);
});

test("sandbox audit: exit 0 if and only if nothing that ran in the sandbox failed", async (t) => {
  const app = mkdtempSync(join(tmpdir(), "pixel-rule-"));
  const real = { create: Sandbox.create, key: process.env.E2B_API_KEY ?? "" };
  t.after(() => ((Sandbox.create = real.create), (process.env.E2B_API_KEY = real.key), rmSync(app, { recursive: true, force: true })));
  let ran = [];
  const run = async (cmd) => {
    const step = ["for d in", "corepack", "pnpm install", "pnpm build", "impeccable"].find((s) => cmd.includes(s));
    const [rc, out] = [pick([0, 0, 0, 0, 0, 1, 2, 124, 127, 137, "dropped"]), pick(["", "[]\n", "__RC__=0\n", `${text()}\n`])];
    ran.push({ step, rc, out });
    if (rc === "dropped") throw new Error("socket hang up");
    return { stdout: `${out}__RC__=${rc}\n`, stderr: "", exitCode: 0 };
  };
  process.env.E2B_API_KEY = "placeholder";
  Sandbox.create = async () => ({ files: { write: async () => [] }, commands: { run }, kill: async () => true });
  writeFileSync(join(app, "package.json"), "{}");
  for (let i = 0; i < 1000; i++) {
    ran = [];
    const { rc, steps } = await auditInSandbox(app);
    // The first command only looks for package.json, impeccable prints [] when it found nothing, and a dropped connection is a skip.
    const failed = ran.some((c) => c.rc > 0 && c.step !== "for d in" && !(c.step === "impeccable" && c.out === "[]\n"));
    assert.equal(rc !== 0, failed, `exit ${rc} after ${JSON.stringify(ran)}`);
    assert.equal(steps.some((s) => s.pass === false), failed, `${JSON.stringify(steps)} after ${JSON.stringify(ran)}`);
  }
});
