// test/brain-map.test.mjs — the brain hub must link what it maps (node --test, zero-dep, offline).
// AGENTS.md, CLAUDE.md and the SessionStart hook send an agent to `brain/MOC - pixel.md` first, so
// the hub must wikilink all six expertise files, and every wikilink in it must resolve to a note.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BRAIN = join(dirname(fileURLToPath(import.meta.url)), "..", "brain");
const moc = readFileSync(join(BRAIN, "MOC - pixel.md"), "utf8");
const links = [...moc.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1].trim());

const EXPERTISE = [
  "EXPERTISE-MAP",
  "BATTLE-TESTED-SCENARIOS",
  "KNOWN-PITFALLS",
  "OPINIONS",
  "GAPS-AND-DISPUTES",
  "TOOL-MATRIX",
];

test("the brain hub links all six expertise files", () => {
  for (const note of EXPERTISE) {
    assert.ok(links.includes(note), `brain/MOC - pixel.md must link [[${note}]]`);
  }
});

test("every wikilink in the brain hub resolves to a note", () => {
  for (const note of links) {
    assert.ok(existsSync(join(BRAIN, `${note}.md`)), `[[${note}]] has no brain/${note}.md`);
  }
});
