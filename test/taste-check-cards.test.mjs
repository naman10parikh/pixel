// The cards-in-cards rule looks at nesting, not at how many cards there are. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { tasteCheck } from "../dist/lib/taste-check.js";

const CARD = 'className="rounded-xl shadow-md p-4"';
const RULE = "O-HS4 cards-in-cards";

test("sibling cards are clean, and a card inside a card is still reported", () => {
  const flat = `<div className="grid"><div ${CARD}>A</div><div onClick={() => go(1)} ${CARD}>B</div></div>`;
  assert.deepEqual(tasteCheck(flat).slop_rules_hit, []);
  const withButton = `<div ${CARD}><button className="rounded-lg shadow">Save</button></div>`;
  assert.deepEqual(tasteCheck(withButton).slop_rules_hit, []);
  const nested = `<div onClick={() => go(1)} ${CARD}><section><div ${CARD}>A</div></section></div>`;
  assert.deepEqual(tasteCheck(nested).slop_rules_hit, [RULE]);
});
