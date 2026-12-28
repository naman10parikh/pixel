// A JSON-RPC notification (no id) must never get a reply; an unknown request still gets an error.
// Runs against dist/mcp-server.js (built by `pnpm build`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));

test("notifications/cancelled gets no reply", () => {
  const input = [
    { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 3 } },
    { jsonrpc: "2.0", id: 1, method: "no/such/method" },
  ]
    .map((m) => JSON.stringify(m) + "\n")
    .join("");
  const r = spawnSync(process.execPath, [SERVER], { input, encoding: "utf8", timeout: 30_000 });
  const replies = r.stdout.trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(replies.length, 1, r.stdout);
  assert.equal(replies[0].id, 1);
  assert.equal(replies[0].error.code, -32601);
});

test("a tool call without an id gets no reply, and a notification's name with an id gets one", () => {
  const input = [
    { jsonrpc: "2.0", method: "tools/call", params: { name: "pixel_taste_check", arguments: { code: "<p>Hi</p>" } } },
    { jsonrpc: "2.0", method: "tools/list" },
    { jsonrpc: "2.0", id: 2, method: "notifications/initialized" },
  ]
    .map((m) => JSON.stringify(m) + "\n")
    .join("");
  const r = spawnSync(process.execPath, [SERVER], { input, encoding: "utf8", timeout: 30_000 });
  const replies = r.stdout.trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(replies.map((m) => [m.id, m.error?.code]), [[2, -32601]]);
});
