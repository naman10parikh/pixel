// test/brain-search.test.mjs — brainSearch() must keep each hit's file and snippet apart.
// The compiled module finds the script relative to itself, so a copy gets its own small brain/.

import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("a brain file with spaces in its name is its own hit, and no snippet holds the script's footer", async () => {
  const root = mkdtempSync(join(tmpdir(), "pixel-brain-"));
  try {
    for (const d of ["dist/lib", "scripts", "brain"]) mkdirSync(join(root, d), { recursive: true });
    for (const f of ["dist/lib/brain-search.js", "dist/lib/exec.js", "scripts/memory-search.sh"]) cpSync(join(REPO, f), join(root, f));
    writeFileSync(join(root, "package.json"), '{"type":"module"}');
    writeFileSync(join(root, "brain", "OPINIONS.md"), "zebra stance\n");
    writeFileSync(join(root, "brain", "MOC - pixel.md"), "zebra hub\n");
    const { brainSearch } = await import(pathToFileURL(join(root, "dist/lib/brain-search.js")).href);
    const { hits } = brainSearch("zebra");
    assert.deepEqual(
      hits.map((h) => [h.file, h.snippet]),
      [
        ["brain/OPINIONS.md", "zebra stance"],
        ["brain/MOC - pixel.md", "zebra hub"],
      ],
    );
    // A line break or a tab between the words must not lose the ones after it.
    for (const query of ["nothing\nzebra", "nothing\tzebra", "\nzebra"]) {
      assert.equal(brainSearch(query).hits.length, 2, JSON.stringify(query));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
