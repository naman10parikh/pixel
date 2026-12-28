// A dropped sandbox connection is a skip; a command that runs out of time stays a failure.
// Runs against dist/ (build first). Sandbox.create is replaced, so nothing reaches the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sandbox } from "e2b";
import { auditInSandbox } from "../dist/lib/sandbox.js";

/** Audit a tiny app whose sandbox answers each command with `answer(cmd, opts)`, or rc 0 when that returns nothing. */
async function auditWith(answer) {
  const app = mkdtempSync(join(tmpdir(), "pixel-transport-"));
  const realCreate = Sandbox.create;
  const realKey = process.env.E2B_API_KEY;
  process.env.E2B_API_KEY = "placeholder";
  Sandbox.create = async () => ({
    files: { write: async () => [] },
    commands: { run: async (cmd, opts) => ({ stdout: answer(cmd, opts) ?? "__RC__=0\n", stderr: "", exitCode: 0 }) },
    kill: async () => true,
  });
  try {
    writeFileSync(join(app, "package.json"), "{}");
    return await auditInSandbox(app);
  } finally {
    Sandbox.create = realCreate;
    if (realKey === undefined) delete process.env.E2B_API_KEY;
    else process.env.E2B_API_KEY = realKey;
    rmSync(app, { recursive: true, force: true });
  }
}

test("a connection that drops during the build is a skip", async () => {
  const r = await auditWith((cmd) => {
    if (cmd.includes("pnpm build")) throw new Error("socket hang up");
  });
  assert.equal(r.rc, 0);
  assert.deepEqual(r.steps.filter((s) => s.pass === false), []);
  assert.equal(r.steps.at(-1).gate, "sandbox");
  assert.equal(r.steps.at(-1).pass, null);
});

test("a build that uses up its time stays a failure", async () => {
  const realNow = Date.now;
  let skew = 0;
  Date.now = () => realNow() + skew;
  try {
    const r = await auditWith((cmd, opts) => {
      if (!cmd.includes("pnpm build")) return;
      skew += opts.timeoutMs;
      throw new Error("deadline exceeded");
    });
    assert.equal(r.rc, 1);
    assert.equal(r.steps.find((s) => s.gate === "sandbox-build").pass, false);
  } finally {
    Date.now = realNow;
  }
});

test("a failed setup step fails the audit, even when the rest passes", async () => {
  const r = await auditWith((cmd) => (cmd.includes("corepack") ? "corepack: command not found\n__RC__=127\n" : undefined));
  assert.equal(r.steps.find((s) => s.gate === "sandbox-setup").pass, false);
  assert.equal(r.rc, 1);
});

test("a dropped connection does not hide an earlier failure", async () => {
  const r = await auditWith((cmd) => {
    if (cmd.includes("pnpm install")) return "ERR\n__RC__=1\n";
    if (cmd.includes("impeccable")) throw new Error("socket hang up");
  });
  assert.equal(r.rc, 1);
});
