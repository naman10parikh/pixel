// A tool that throws answers with an error, and the server keeps serving. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));

test("a null byte in a brain search gets an error reply, and the next call still works", () => {
  const call = (id, name, args) => JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
  const input = [
    call(1, "pixel_brain_search", { query: "a\u0000b" }),
    call(2, "pixel_taste_check", { code: "<p>Hello</p>" }),
  ].join("\n") + "\n";
  const r = spawnSync(process.execPath, [SERVER], { input, encoding: "utf8", timeout: 30_000 });
  assert.equal(r.status, 0, r.stderr);
  const replies = r.stdout.trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(replies.map((m) => [m.id, m.result.isError]), [[1, true], [2, false]]);
});
