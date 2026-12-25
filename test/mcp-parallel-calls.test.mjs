// Two tool calls sent together must not mix their output.
// Runs against dist/mcp-server.js (built by `pnpm build`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));

const verify = (id, dir) =>
  JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "pixel_verify", arguments: { dir } } }) + "\n";

test("parallel tool calls each get only their own output", () => {
  const input = verify(1, "/pixel-missing-one") + verify(2, "/pixel-missing-two");
  const r = spawnSync(process.execPath, [SERVER], { input, encoding: "utf8", timeout: 30_000 });
  const replies = r.stdout.trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(replies.length, 2, r.stdout);
  const text = (id) => replies.find((m) => m.id === id).result.content[0].text;
  assert.match(text(1), /pixel-missing-one/);
  assert.doesNotMatch(text(1), /pixel-missing-two/);
  assert.match(text(2), /pixel-missing-two/);
  assert.doesNotMatch(text(2), /pixel-missing-one/);
});
