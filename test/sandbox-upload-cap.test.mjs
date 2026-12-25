// An app over the upload cap must fail the sandbox audit, not pass on a partial upload.
// Runs against dist/ (build first). Sandbox.create is replaced, so nothing reaches the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sandbox } from "e2b";
import { auditInSandbox } from "../dist/lib/sandbox.js";

test("auditInSandbox fails when the app has more files than it can upload", async () => {
  const app = mkdtempSync(join(tmpdir(), "pixel-cap-"));
  const realCreate = Sandbox.create;
  const realKey = process.env.E2B_API_KEY;
  process.env.E2B_API_KEY = "placeholder";
  Sandbox.create = async () => ({
    files: { write: async () => [] },
    commands: { run: async () => ({ stdout: "__RC__=0\n", stderr: "", exitCode: 0 }) },
    kill: async () => true,
  });
  try {
    writeFileSync(join(app, "package.json"), "{}");
    for (let i = 0; i < 599; i++) writeFileSync(join(app, `f${i}.ts`), "export {};\n");
    assert.equal((await auditInSandbox(app)).rc, 0, "exactly 600 files still fit");

    writeFileSync(join(app, "z-last.ts"), "export {};\n");
    const r = await auditInSandbox(app);
    assert.equal(r.rc, 1);
    assert.equal(r.steps.find((s) => s.gate === "sandbox-upload")?.pass, false);
  } finally {
    Sandbox.create = realCreate;
    if (realKey === undefined) delete process.env.E2B_API_KEY;
    else process.env.E2B_API_KEY = realKey;
    rmSync(app, { recursive: true, force: true });
  }
});
