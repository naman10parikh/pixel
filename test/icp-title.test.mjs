// A title or a double name must not cut the named user short. Runs against dist/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMockupHtml, extractIcpName } from "../dist/lib/mockup.js";

test("a title keeps the name after it", () => {
  assert.equal(extractIcpName("a ledger for Mr. Smith, a baker"), "Mr. Smith");
  assert.equal(extractIcpName("a planner for Mrs Jones, a teacher"), "Mrs Jones");
  assert.equal(extractIcpName("a lab page for Prof. Chen, a chemist"), "Prof. Chen");
  assert.match(buildMockupHtml("a ledger for Mr. Smith, a baker"), /Built for <em>Mr\. Smith<\/em>/);
});

test("a double name is kept whole", () => {
  assert.equal(extractIcpName("a planner for Mary-Jane, a nurse"), "Mary-Jane");
  assert.equal(extractIcpName("a dashboard for O'Brien, a pilot"), "O'Brien");
});

test("a possessive is not part of the name", () => {
  assert.equal(extractIcpName("a dashboard for Marcus's desk"), "Marcus");
  assert.equal(extractIcpName("a tracker for Dr. Lena who runs a clinic"), "Dr. Lena");
});
