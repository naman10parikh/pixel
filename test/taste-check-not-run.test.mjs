// A taste check that checked nothing must not read as clean. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { tasteCheck } from "../dist/lib/taste-check.js";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));

test("pixel_taste_check refuses a call without code", () => {
  const line = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "pixel_taste_check", arguments: { snippet: "<div className='bg-indigo-500' />" } },
  });
  const r = spawnSync("node", [SERVER], { input: line + "\n", encoding: "utf8", timeout: 60_000 });
  assert.equal(JSON.parse(r.stdout.trim()).result.isError, true);
});

test("tasteCheck is not clean when the stale-pattern scan cannot run", () => {
  const real = process.env.TMPDIR;
  process.env.TMPDIR = join(tmpdir(), "pixel-no-such-folder", "nested");
  try {
    const r = tasteCheck("export const a = 1;");
    assert.equal(r.clean, false);
    assert.deepEqual(r.slop_rules_hit, ["grep-set-not-run"]);
  } finally {
    if (real === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = real;
  }
});
