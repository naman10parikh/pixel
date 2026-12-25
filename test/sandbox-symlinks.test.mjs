// The sandbox upload must not follow symlinks out of the app. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectSource } from "../dist/lib/sandbox.js";

test("collectSource skips symlinks to outside files, outside folders and missing targets", () => {
  const base = mkdtempSync(join(tmpdir(), "pixel-symlink-"));
  try {
    const app = join(base, "app");
    const host = join(base, "host");
    mkdirSync(app);
    mkdirSync(host);
    writeFileSync(join(app, "package.json"), "{}");
    writeFileSync(join(host, "credentials"), "placeholder\n");
    symlinkSync(join(host, "credentials"), join(app, "notes.txt"));
    symlinkSync(host, join(app, "conf"));
    symlinkSync(join(base, "missing"), join(app, "gone.ts"));
    assert.deepEqual(collectSource(app).map((f) => f.path), ["package.json"]);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
