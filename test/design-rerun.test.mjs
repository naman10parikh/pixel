// test/design-rerun.test.mjs: a second `pixel design --out` must keep a brief filled in by hand.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CLI = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist", "cli.js");

test("design --out keeps an earlier brief.md that was filled in", { skip: !existsSync(CLI) }, () => {
  const out = mkdtempSync(join(tmpdir(), "pixel-design-"));
  const design = () => spawnSync(process.execPath, [CLI, "design", "a dashboard for Marcus", "--out", out], { encoding: "utf8" });
  try {
    assert.equal(design().status, 0);
    const path = join(out, "brief.md");
    const blank = readFileSync(path, "utf8");
    assert.equal(design().status, 0);
    assert.deepEqual(readdirSync(out), ["brief.md"], "an untouched brief needs no copy");

    const filled = blank + "\nSuccess metric: 40 percent weekly return\n";
    writeFileSync(path, filled);
    assert.equal(design().status, 0);
    assert.equal(readFileSync(path, "utf8"), blank);
    const all = readdirSync(out).map((f) => readFileSync(join(out, f), "utf8"));
    assert.ok(all.includes(filled), "the filled-in brief must still be on disk");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
