// test/cockpit-ask-lines.test.mjs: the Ask box must search every line of a prompt, not only the first.
// The server finds its repo from its own path, so a copy in a temp folder searches a tiny brain.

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

test("a word on the second line of an Ask prompt is searched", { timeout: 30_000 }, async () => {
  const repo = mkdtempSync(join(tmpdir(), "pixel-cockpit-"));
  for (const d of [join("src", "cockpit"), "scripts", "brain"]) mkdirSync(join(repo, d), { recursive: true });
  copyFileSync(join(REPO, "src", "cockpit", "server.mjs"), join(repo, "src", "cockpit", "server.mjs"));
  copyFileSync(join(REPO, "scripts", "memory-search.sh"), join(repo, "scripts", "memory-search.sh"));
  writeFileSync(join(repo, "brain", "SCROLL.md"), "# Scroll\nlenis drives the scroll\n");
  const port = await freePort();
  const child = spawn(process.execPath, [join(repo, "src", "cockpit", "server.mjs")], {
    env: { ...process.env, PIXEL_COCKPIT_PORT: String(port) },
    stdio: ["ignore", "pipe", "ignore"],
  });
  try {
    await once(child.stdout, "data");
    const res = await fetch(`http://127.0.0.1:${port}/api/ask`, {
      method: "POST",
      body: JSON.stringify({ prompt: "My question:\nlenis" }),
    });
    const body = await res.json();
    assert.deepEqual(body.citations.map((c) => c.file), ["brain/SCROLL.md"]);
    assert.doesNotMatch(body.citations[0].snippet, /Found \d+ matching files/, "the script's footer is not part of the note");
  } finally {
    child.kill("SIGKILL");
    rmSync(repo, { recursive: true, force: true });
  }
});
