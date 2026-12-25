// A root pages/ beside src/ must be inside the scanned target. Runs against dist/ (build first).
// A stand-in npx on PATH records the target, so the test needs no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { runShipGate } from "../dist/lib/ship-gate.js";

test("runShipGate scans the whole app when pages/ sits beside src/", () => {
  const base = mkdtempSync(join(tmpdir(), "pixel-pages-"));
  const realPath = process.env.PATH;
  try {
    const bin = join(base, "bin");
    const app = join(base, "site");
    const seen = join(base, "target.txt");
    mkdirSync(bin);
    mkdirSync(join(app, "pages"), { recursive: true });
    mkdirSync(join(app, "src"));
    writeFileSync(join(bin, "npx"), '#!/bin/sh\nfor a in "$@"; do last="$a"; done\nprintf "%s" "$last" > "$PIXEL_TEST_TARGET"\n', { mode: 0o755 });
    process.env.PATH = bin + delimiter + realPath;
    process.env.PIXEL_TEST_TARGET = seen;
    runShipGate(app);
    assert.equal(readFileSync(seen, "utf8"), app);
  } finally {
    process.env.PATH = realPath;
    delete process.env.PIXEL_TEST_TARGET;
    rmSync(base, { recursive: true, force: true });
  }
});
