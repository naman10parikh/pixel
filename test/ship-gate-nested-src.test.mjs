// Slop in app/app must fail the gate even when a clean app/src sits beside it. Runs against dist/ (build first).
// A fake npx stands in for impeccable: it exits 2 when the scanned folder holds the marker word.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { runShipGate } from "../dist/lib/ship-gate.js";

test("slop in app/app fails the gate when app/src is clean", () => {
  const root = mkdtempSync(join(tmpdir(), "pixel-nested-"));
  const realPath = process.env.PATH;
  try {
    const bin = join(root, "bin");
    const site = join(root, "site");
    mkdirSync(bin);
    mkdirSync(join(site, "app", "app"), { recursive: true });
    mkdirSync(join(site, "app", "src"));
    writeFileSync(join(site, "app", "app", "page.tsx"), "// slop-marker\n");
    writeFileSync(join(site, "app", "src", "util.ts"), "export const ok = 1;\n");
    writeFileSync(
      join(bin, "npx"),
      '#!/bin/sh\nfor t; do :; done\nif grep -rq slop-marker "$t"; then echo found; exit 2; fi\nexit 0\n',
      { mode: 0o755 },
    );
    process.env.PATH = bin + delimiter + realPath;
    const gate = runShipGate(site);
    assert.equal(gate.steps[0].pass, false);
    assert.equal(gate.pass, false);
  } finally {
    process.env.PATH = realPath;
    rmSync(root, { recursive: true, force: true });
  }
});
