// The stale image setting must be found on one line as well as on its own line. Runs against dist/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runGrepSet } from "../dist/lib/grep-set.js";

/** Scan a folder that holds only this next.config.ts and return the rule ids found. */
function scan(config) {
  const dir = mkdtempSync(join(tmpdir(), "pixel-grep-"));
  try {
    writeFileSync(join(dir, "next.config.ts"), config);
    return runGrepSet(dir).map((f) => f.id);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the stale image setting is found on one line", () => {
  assert.deepEqual(scan('const config = { images: { domains: ["cdn.example.com"] } };\n'), ["stale-image-api"]);
});

test("the stale image setting is still found on its own line", () => {
  assert.deepEqual(scan('const config = {\n  images: {\n    domains: ["cdn.example.com"],\n  },\n};\n'), ["stale-image-api"]);
});

test("a comment that names the stale setting stays clean", () => {
  assert.deepEqual(scan('// was images: { domains: ["cdn.example.com"] }\n/* images: { domains: [] } */\n * images: { domains: [] }\n'), []);
});

test("remotePatterns on one line stays clean", () => {
  assert.deepEqual(scan('const config = { images: { remotePatterns: [{ hostname: "cdn.example.com" }] } };\n'), []);
});
