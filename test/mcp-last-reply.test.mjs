// The last request gets a whole answer, however long, when the caller closes stdin right after it.
// Runs against dist/mcp-server.js (built by `pnpm build`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));
const ask = (input) => spawnSync(process.execPath, [SERVER], { input, encoding: "utf8", timeout: 30_000, maxBuffer: 2 ** 24 }).stdout;

test("a reply longer than a pipe holds (64 KB) is not cut", () => {
  const brief = `a dashboard for Marcus ${"x".repeat(400_000)}`;
  const call = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "pixel_design", arguments: { brief } } };
  const { result } = JSON.parse(ask(JSON.stringify(call) + "\n"));
  assert.ok(result.content[0].text.includes(brief));
});

test("a last line without a newline is answered", () => {
  assert.deepEqual(JSON.parse(ask('{"jsonrpc":"2.0","id":1,"method":"ping"}')), { jsonrpc: "2.0", id: 1, result: {} });
});
