// pixel_design must return its brief in the tool result and keep stdout pure JSON-RPC.
// Runs against dist/mcp-server.js (built by `pnpm build`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));

test("pixel_design returns the brief and writes only JSON to stdout", () => {
  const call = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "pixel_design", arguments: { brief: "a dashboard for Marcus, a hedge-fund PM" } },
  };
  const r = spawnSync(process.execPath, [SERVER], { input: JSON.stringify(call) + "\n", encoding: "utf8", timeout: 30_000 });
  const lines = r.stdout.split("\n").filter((l) => l.trim());
  assert.equal(lines.length, 1, `stdout must hold one JSON-RPC frame, got:\n${r.stdout}`);
  const { result } = JSON.parse(lines[0]);
  assert.equal(result.isError, false);
  assert.match(result.content[0].text, /# Discovery Brief/);
});
