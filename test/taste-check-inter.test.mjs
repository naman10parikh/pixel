// The Inter rule must see the TSX spellings, not only the CSS one. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tasteCheck } from "../dist/lib/taste-check.js";

const RULE = "O-F6 inter-for-everything";

test("Inter is reported from a next/font import, a style key and CSS", () => {
  for (const code of [
    'import { Inter } from "next/font/google";',
    'import { Geist_Mono, Inter as Sans } from "next/font/google";',
    '<p style={{ fontFamily: "Inter, sans-serif" }}>Hi</p>',
    "<p style={{ fontFamily: \"'Inter', sans-serif\" }}>Hi</p>",
    "body { font-family: 'Inter', sans-serif; }",
  ]) {
    assert.deepEqual(tasteCheck(code).slop_rules_hit, [RULE], code);
  }
});

test("other fonts and words that start with Inter stay clean", () => {
  for (const code of [
    'import { Spectral, Poppins } from "next/font/google";',
    'import { Interval } from "./interval";',
    '<p style={{ fontFamily: "Poppins, sans-serif" }}>International</p>',
  ]) {
    assert.deepEqual(tasteCheck(code).slop_rules_hit, [], code);
  }
});

test("the cockpit's copy of the Inter rule is the same", () => {
  const pattern = (path) =>
    /rule: "O-F6 inter-for-everything",\s*regex: (.+),\n/.exec(readFileSync(new URL(path, import.meta.url), "utf8"))?.[1];
  assert.ok(pattern("../src/lib/taste-check.ts"));
  assert.equal(pattern("../src/cockpit/server.mjs"), pattern("../src/lib/taste-check.ts"));
});
