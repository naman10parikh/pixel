// No match is an answer; a search that could not run is an error. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));

test("no match is not an error, but an empty query and a failed script are", () => {
  // "--limit" with no number makes the search script itself fail.
  const input = ["zqxjkvwqzz", "", "--limit"]
    .map((query, id) => JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "pixel_brain_search", arguments: { query } } }) + "\n")
    .join("");
  const r = spawnSync(process.execPath, [SERVER], { input, encoding: "utf8", timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  const results = r.stdout.trim().split("\n").map((l) => JSON.parse(l).result);
  assert.deepEqual(JSON.parse(results[0].content[0].text).hits, []);
  assert.deepEqual(results.map((x) => x.isError), [false, true, true]);
});
