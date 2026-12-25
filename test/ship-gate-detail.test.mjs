// A failed slop gate must name its findings. Runs against dist/ (build first).
// A stand-in npx prints findings as impeccable does (indented JSON, exit 2), so the test needs no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { runShipGate } from "../dist/lib/ship-gate.js";

test("the impeccable failure detail names each finding and its place", () => {
  const base = mkdtempSync(join(tmpdir(), "pixel-detail-"));
  const realPath = process.env.PATH;
  try {
    const bin = join(base, "bin");
    const site = join(base, "site");
    mkdirSync(bin);
    mkdirSync(site);
    const findings = [
      { antipattern: "gradient-text", name: "Gradient text", file: join(site, "index.html"), line: 12, snippet: "x" },
      { antipattern: "overused-font", name: "Overused font", file: join(site, "index.html"), line: 0, snippet: "y" },
    ];
    writeFileSync(join(base, "findings.json"), JSON.stringify(findings, null, 2) + "\n");
    writeFileSync(join(bin, "npx"), '#!/bin/sh\ncat "$PIXEL_TEST_FINDINGS"\nexit 2\n', { mode: 0o755 });
    process.env.PATH = bin + delimiter + realPath;
    process.env.PIXEL_TEST_FINDINGS = join(base, "findings.json");
    const gate = runShipGate(site);
    assert.equal(gate.pass, false);
    assert.equal(gate.steps[0].detail, "2 slop finding(s): gradient-text index.html:12, overused-font index.html");
  } finally {
    process.env.PATH = realPath;
    delete process.env.PIXEL_TEST_FINDINGS;
    rmSync(base, { recursive: true, force: true });
  }
});
