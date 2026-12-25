// A one-argument revalidateTag must be found whatever the tag holds. Runs against dist/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runGrepSet } from "../dist/lib/grep-set.js";

/** Scan a folder that holds only this actions.ts and return the rule ids found. */
function scan(code) {
  const dir = mkdtempSync(join(tmpdir(), "pixel-grep-tag-"));
  try {
    writeFileSync(join(dir, "actions.ts"), code + "\n");
    return runGrepSet(dir).map((f) => f.id);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("one-argument calls are found for every kind of tag", () => {
  for (const tag of ['"posts"', '"post:42"', "'user/7'", "`post-${id}`"]) {
    assert.deepEqual(scan(`revalidateTag(${tag});`), ["revalidatetag-1arg"], tag);
  }
});

test("two-argument calls stay clean", () => {
  assert.deepEqual(scan('revalidateTag("post:42", "max");'), []);
  assert.deepEqual(scan('revalidateTag(`post-${id}`, "max");'), []);
});
