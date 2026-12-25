// The ship gate must scan a root app/ folder even when src/ exists. Runs against dist/ (build first).
// A fake npx stands in for impeccable: it exits 2 when the scanned folder holds the marker word.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { runShipGate } from "../dist/lib/ship-gate.js";

test("slop in app/ fails the gate when src/ is clean", () => {
  const root = mkdtempSync(join(tmpdir(), "pixel-gate-"));
  const oldPath = process.env.PATH;
  try {
    const bin = join(root, "bin");
    const site = join(root, "site");
    mkdirSync(bin);
    mkdirSync(join(site, "app"), { recursive: true });
    mkdirSync(join(site, "src", "lib"), { recursive: true });
    writeFileSync(join(site, "app", "page.tsx"), "// slop-marker\n");
    writeFileSync(join(site, "src", "lib", "util.ts"), "export const ok = 1;\n");
    const npx = join(bin, "npx");
    writeFileSync(npx, '#!/bin/sh\nfor t; do :; done\nif grep -rq slop-marker "$t"; then echo found; exit 2; fi\nexit 0\n');
    chmodSync(npx, 0o755);
    process.env.PATH = `${bin}${delimiter}${oldPath}`;

    const gate = runShipGate(site);
    assert.equal(gate.steps[0].gate, "impeccable");
    assert.equal(gate.steps[0].pass, false);
    assert.equal(gate.pass, false);
  } finally {
    process.env.PATH = oldPath;
    rmSync(root, { recursive: true, force: true });
  }
});
