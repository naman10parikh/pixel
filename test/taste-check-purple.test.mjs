// The purple rule must see Tailwind's own purple classes. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tasteCheck } from "../dist/lib/taste-check.js";

const RULE = "O-F1 violet-prior";

test("a purple to pink gradient is reported, and an amber one is clean", () => {
  const gradient = (from, to) => `<div className="bg-gradient-to-r from-${from}-500 to-${to}-500">Hi</div>`;
  assert.deepEqual(tasteCheck(gradient("purple", "pink")).slop_rules_hit, [RULE]);
  assert.deepEqual(tasteCheck(gradient("indigo", "pink")).slop_rules_hit, [RULE]);
  assert.deepEqual(tasteCheck(gradient("amber", "orange")).slop_rules_hit, []);
});

test("the cockpit's copy of the purple rule is the same", () => {
  const pattern = (path) =>
    /rule: "O-F1 violet-prior",\s*regex: (.+),\n/.exec(readFileSync(new URL(path, import.meta.url), "utf8"))?.[1];
  assert.ok(pattern("../src/lib/taste-check.ts"));
  assert.equal(pattern("../src/cockpit/server.mjs"), pattern("../src/lib/taste-check.ts"));
});
