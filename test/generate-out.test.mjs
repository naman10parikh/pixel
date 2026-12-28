// test/generate-out.test.mjs: `pixel generate` must check --out before it makes the paid v0 call.
// A module hook swaps v0-sdk for a local stub, so nothing here touches the network.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CLI = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist", "cli.js");

test("generate checks --out before calling v0", { skip: !existsSync(CLI) }, () => {
  const dir = mkdtempSync(join(tmpdir(), "pixel-generate-"));
  try {
    const called = join(dir, "called.txt");
    const stub = join(dir, "v0-stub.mjs");
    writeFileSync(
      stub,
      `import { writeFileSync } from "node:fs";\n` +
        `export const createClient = process.env.STUB_NO_CLIENT ? undefined : () => ({ chats: { create: async () => { writeFileSync(${JSON.stringify(called)}, "yes"); return { id: "draft" }; } } });\n`,
    );
    const hooks = join(dir, "hooks.mjs");
    writeFileSync(
      hooks,
      `export async function resolve(s, c, next) { return s === "v0-sdk" ? { url: ${JSON.stringify(pathToFileURL(stub).href)}, shortCircuit: true } : next(s, c); }\n`,
    );
    const preload = join(dir, "preload.mjs");
    writeFileSync(preload, `import { register } from "node:module";\nregister(${JSON.stringify(pathToFileURL(hooks).href)});\n`);
    const generate = (out, extra = {}) =>
      spawnSync(process.execPath, ["--import", pathToFileURL(preload).href, CLI, "generate", "a pricing page", "--out", out, ...(extra.ASK_MODEL ? ["--model", extra.ASK_MODEL] : [])], {
        encoding: "utf8",
        env: { ...process.env, V0_API_KEY: "test", ...extra },
      });

    const file = join(dir, "notes.txt");
    writeFileSync(file, "mine");
    const bad = generate(file);
    assert.equal(existsSync(called), false, "v0 must not be called when the draft cannot be saved");
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);

    const unused = join(dir, "unused");
    const noClient = generate(unused, { STUB_NO_CLIENT: "1" });
    assert.equal(noClient.status, 0, noClient.stdout + noClient.stderr);
    assert.equal(existsSync(unused), false, "no folder is made when v0 cannot be called");

    const good = generate(join(dir, "draft"));
    assert.equal(good.status, 0, good.stdout + good.stderr);
    assert.ok(existsSync(called), "the stub must be reached on the normal path");
    assert.ok(existsSync(join(dir, "draft", "v0-draft.json")));

    // The model never reaches v0, so nothing may claim it did. An earlier draft was paid for, so it is kept.
    writeFileSync(join(dir, "draft", "v0-draft.json"), "the first draft");
    const again = generate(join(dir, "draft"), { ASK_MODEL: "v0-1.5-lg" });
    assert.match(again.stderr, /v0-1\.5-lg is not sent to v0/);
    assert.equal(JSON.parse(readFileSync(join(dir, "draft", "v0-draft.json"), "utf8")).model, null);
    const kept = readdirSync(join(dir, "draft")).filter((f) => f.startsWith("v0-draft.previous-"));
    assert.deepEqual(kept.map((f) => readFileSync(join(dir, "draft", f), "utf8")), ["the first draft"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
