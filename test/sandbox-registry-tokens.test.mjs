// The sandbox upload must never carry files that hold registry logins. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectSource } from "../dist/lib/sandbox.js";

test("collectSource leaves registry login files on the host", () => {
  const app = mkdtempSync(join(tmpdir(), "pixel-npmrc-"));
  try {
    mkdirSync(join(app, "app"));
    writeFileSync(join(app, "package.json"), "{}");
    for (const name of [".npmrc", ".netrc", ".yarnrc.yml", join("app", ".npmrc")]) {
      writeFileSync(join(app, name), "placeholder\n");
    }
    assert.deepEqual(collectSource(app).map((f) => f.path), ["package.json"]);
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});
