// The hero in the brief must fit the person: clinics and reports are not developer words. Runs against dist/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { extractIcpFacts } from "../dist/lib/mockup.js";

const hero = (brief) => extractIcpFacts(brief).dfsHero;

test("a clinic, a client or a report does not make a developer", () => {
  assert.match(hero("a pricing page for Dr. Ana, a dentist who runs two clinics"), /consumer default/);
  assert.match(hero("a booking page for Lena, a hairdresser who texts every client"), /consumer default/);
  assert.match(hero("a quarterly report viewer for Jane, a nurse who works in Excel"), /metrics/);
});

test("real developer words still pick the code hero", () => {
  assert.match(hero("a landing page for Sam, a maintainer who ships a CLI"), /developer ICP/);
  assert.match(hero("a home page for Sam, a maintainer who runs ten repos"), /developer ICP/);
  assert.match(hero("a repository browser for Sam, a maintainer"), /developer ICP/);
});
