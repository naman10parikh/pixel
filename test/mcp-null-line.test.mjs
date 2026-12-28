// A line that is no request gets the standard error under id null, and the server goes on. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));

test("null, a number, a list, an object without a method and cut-off JSON each get an error", () => {
  const ping = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" });
  const input = ["null", "12", "[]", "{}", ping.slice(0, 30), ping].join("\n") + "\n";
  const r = spawnSync(process.execPath, [SERVER], { input, encoding: "utf8", timeout: 30_000 });
  assert.equal(r.status, 0, r.stderr);
  const replies = r.stdout.trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(replies.pop(), { jsonrpc: "2.0", id: 1, result: {} });
  assert.deepEqual(replies.map((m) => [m.id, m.error.code]), [-32600, -32600, -32600, -32600, -32700].map((code) => [null, code]));
});
