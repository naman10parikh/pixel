// The named user must come out whole. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMockupHtml, extractIcpName } from "../dist/lib/mockup.js";

test("a name with an accent or an inner capital is kept whole", () => {
  assert.equal(extractIcpName("a booking page for José, a chef who works in Square"), "José");
  assert.equal(extractIcpName("a dashboard for McKenzie, a nurse"), "McKenzie");
  assert.match(buildMockupHtml("a booking page for José, a chef"), /Built for <em>José<\/em>/);
});

test("a leading article is not taken as the name", () => {
  assert.equal(extractIcpName("The dashboard for traders"), "the user");
});

test("a product word is not taken as the name", () => {
  assert.equal(extractIcpName("SaaS dashboard for founders"), "the user");
  assert.equal(extractIcpName("Web3 wallet for traders"), "the user");
  assert.equal(extractIcpName("José needs a dashboard"), "José");
});

test("plain names still work", () => {
  assert.equal(extractIcpName("a portfolio dashboard for Marcus, a hedge-fund PM"), "Marcus");
  assert.equal(extractIcpName("a tracker for Dr. Lena who runs a clinic"), "Dr. Lena");
  assert.equal(extractIcpName("Marcus needs a dashboard"), "Marcus");
});
