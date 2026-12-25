// A gate call without `dir` must fail, not pass on the server's own working directory.
// Runs against dist/mcp-server.js (built by `pnpm build`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../dist/mcp-server.js", import.meta.url));

test("pixel_verify without dir is an error", () => {
  const cwd = mkdtempSync(join(tmpdir(), "pixel-mcp-dir-"));
  try {
    const call = {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "pixel_verify", arguments: { directory: "/some/app" } },
    };
    const r = spawnSync(process.execPath, [SERVER], { cwd, input: JSON.stringify(call) + "\n", encoding: "utf8", timeout: 30_000 });
    const { result } = JSON.parse(r.stdout);
    assert.equal(result.isError, true, result.content[0].text);
    assert.match(result.content[0].text, /`dir` is required/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
