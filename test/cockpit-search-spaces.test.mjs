// test/cockpit-search-spaces.test.mjs — the cockpit search keeps a hit whose file name has spaces.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const SERVER = resolve(here, "..", "src", "cockpit", "server.mjs");
const SEARCH = resolve(here, "..", "scripts", "memory-search.sh");
const QUERY = "wikilink";
const MOC = "brain/MOC - pixel.md";

async function freePort() {
  const s = createServer();
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  const { port } = s.address();
  s.close();
  await once(s, "close");
  return port;
}

test("/api/brain/search returns the 'MOC - pixel.md' hit the script printed", { timeout: 60_000 }, async () => {
  const script = spawnSync("bash", [SEARCH, QUERY], { encoding: "utf8" });
  assert.ok(script.stdout.includes(`] ${MOC} (score:`), "the search script itself must list the MOC note");

  const port = await freePort();
  const child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, PIXEL_COCKPIT_PORT: String(port) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    await once(child.stdout, "data"); // the ready line
    const res = await fetch(`http://127.0.0.1:${port}/api/brain/search?q=${QUERY}`);
    const { hits } = await res.json();
    assert.ok(hits.some((h) => h.file === MOC), `MOC hit missing, got: ${hits.map((h) => h.file).join(", ")}`);
    assert.ok(!hits.some((h) => h.snippet.includes("(score:")), "no hit may hold another hit's header");
  } finally {
    child.kill("SIGKILL");
  }
});
