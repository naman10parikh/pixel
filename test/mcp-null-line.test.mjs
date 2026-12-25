// A line that holds only null is dropped like any other bad line. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));

test("a null line does not end the server", () => {
  const input = `null\n${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" })}\n`;
  const r = spawnSync(process.execPath, [SERVER], { input, encoding: "utf8", timeout: 30_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { jsonrpc: "2.0", id: 1, result: {} });
});
