// The gray placeholder rule is about empty boxes, not every light gray surface. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tasteCheck } from "../dist/lib/taste-check.js";

const RULE = "O-HS5 gray-placeholder";

test("a gray surface with content, a hover state and a divider are clean", () => {
  for (const code of [
    '<main className="min-h-screen bg-gray-100"><h1>Orders</h1></main>',
    '<div className="min-h-screen bg-gray-100"><h1>Orders</h1></div>',
    '<button className="px-3 hover:bg-gray-100">Save</button>',
    '<div className="h-px bg-gray-200" />',
    '<div className={cn("bg-gray-100", className)} {...props} />',
    // Many comments before the content: a pattern that backtracks would never finish here.
    `<div className="bg-gray-100">${"{/* note */}".repeat(40)}<h1>Orders</h1></div>`,
    `<div class="bg-gray-100">${"<!-- note -->".repeat(40)}<h1>Orders</h1></div>`,
  ]) {
    assert.deepEqual(tasteCheck(code).slop_rules_hit, [], code);
  }
});

test("an empty gray box is still reported", () => {
  for (const code of [
    '<div className="h-48 bg-gray-200" />',
    '<div onClick={() => open()} className="h-48 bg-zinc-300 rounded"></div>',
    '<section><div class="h-48 bg-slate-100">\n  <!-- image -->\n</div></section>',
    '<div className="h-48 bg-neutral-200">{/* image goes here */}</div>',
  ]) {
    assert.deepEqual(tasteCheck(code).slop_rules_hit, [RULE], code);
  }
});

test("the cockpit's copy of the gray rule is the same", () => {
  const pattern = (path) =>
    /rule: "O-HS5 gray-placeholder",\s*regex: (.+),\n/.exec(readFileSync(new URL(path, import.meta.url), "utf8"))?.[1];
  assert.ok(pattern("../src/lib/taste-check.ts"));
  assert.equal(pattern("../src/cockpit/server.mjs"), pattern("../src/lib/taste-check.ts"));
});
