// The sandbox must live at least as long as its steps may take. Runs against dist/ (build first).
// Sandbox.create is replaced, so nothing reaches the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sandbox } from "e2b";
import { auditInSandbox } from "../dist/lib/sandbox.js";

test("the sandbox outlives the sum of its step limits", async () => {
  const app = mkdtempSync(join(tmpdir(), "pixel-lifetime-"));
  const realCreate = Sandbox.create;
  const realKey = process.env.E2B_API_KEY;
  let lifetime = 0;
  let stepTotal = 0;
  process.env.E2B_API_KEY = "placeholder";
  Sandbox.create = async (opts) => {
    lifetime = opts.timeoutMs;
    return {
      files: { write: async () => [] },
      commands: {
        run: async (_cmd, runOpts) => {
          stepTotal += runOpts.timeoutMs;
          return { stdout: "__RC__=0\n", stderr: "", exitCode: 0 };
        },
      },
      kill: async () => true,
    };
  };
  try {
    writeFileSync(join(app, "package.json"), "{}");
    assert.equal((await auditInSandbox(app)).rc, 0);
    assert.ok(stepTotal > 0, "the steps must have run");
    assert.ok(lifetime > stepTotal, `lifetime ${lifetime}ms must exceed the steps' ${stepTotal}ms`);
  } finally {
    Sandbox.create = realCreate;
    if (realKey === undefined) delete process.env.E2B_API_KEY;
    else process.env.E2B_API_KEY = realKey;
    rmSync(app, { recursive: true, force: true });
  }
});
