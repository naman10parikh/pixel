// test/cockpit-ask-crash.test.mjs: a prompt the search cannot run must not end the cockpit server.
// The server finds its repo from its own path, so a copy in a temp folder never touches the real logs.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");

async function freePort() {
  const s = createServer().listen(0, "127.0.0.1");
  await once(s, "listening");
  const { port } = s.address();
  s.close();
  await once(s, "close");
  return port;
}

test("a NUL character in an Ask prompt does not end the server", { timeout: 30_000 }, async () => {
  const repo = mkdtempSync(join(tmpdir(), "pixel-cockpit-"));
  mkdirSync(join(repo, "src", "cockpit"), { recursive: true });
  mkdirSync(join(repo, "scripts"));
  copyFileSync(join(REPO, "src", "cockpit", "server.mjs"), join(repo, "src", "cockpit", "server.mjs"));
  writeFileSync(join(repo, "scripts", "memory-search.sh"), "exit 0\n");
  const port = await freePort();
  const child = spawn(process.execPath, [join(repo, "src", "cockpit", "server.mjs")], {
    env: { ...process.env, PIXEL_COCKPIT_PORT: String(port) },
    stdio: ["ignore", "pipe", "ignore"],
  });
  try {
    await once(child.stdout, "data");
    const res = await fetch(`http://127.0.0.1:${port}/api/ask`, {
      method: "POST",
      body: JSON.stringify({ prompt: "a\u0000b" }),
    });
    assert.equal(res.status, 500);
    await res.text();
    const status = await fetch(`http://127.0.0.1:${port}/api/status`);
    assert.equal(status.status, 200, "the server must still answer");
    await status.text();
  } finally {
    child.kill("SIGKILL");
    rmSync(repo, { recursive: true, force: true });
  }
});
