// test/cockpit-text.test.mjs: text from a note, the run log, a tool or a question is shown in the cockpit, never run.
// Loads the page's own script with a stand-in page, and gives it 1,000 or more generated texts per rule. The generator is
// seeded, so a failure repeats, and the message shows the text.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { buildMockupHtml } from "../dist/lib/mockup.js";

let state = 20261228;
const int = (n) => Math.floor(((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32) * n);
const pick = (list) => list[int(list.length)];
// every mark the reader knows, every quote, and three ways to run code, one of them without a quote or a bracket
const CODE = ["javascript:go", "x onclick=go ", "<img src=x onerror=go>"];
const PIECES = [..."[]()*`#<>\"'&/- a\n", "&quot;", "https://x.test/", ...CODE];
const WRAPS = [(a) => `[[${a}]]`, (a, b) => `[${a}](${b})`, (a) => `**${a}**`, (a) => "`" + a + "`"];
const piece = (deep) => (deep && int(2) ? pick(WRAPS)(text(deep - 1), text(deep - 1)) : pick(PIECES));
const text = (deep = 3) => Array.from({ length: 1 + int(4) }, () => piece(deep)).join("");

// the stand-in page: it keeps all the HTML that the script writes, and each answer holds one text in every field
let written = [];
const elements = new Map();
const element = () => ({
  on: {},
  addEventListener(type, fn) { this.on[type] = fn; },
  querySelectorAll: () => [],
  set innerHTML(html) { written.push(html); },
});
const byId = (id) => elements.get(id) ?? elements.set(id, element()).get(id);
const answers = (t) => {
  const gate_results = [{ gate: `mockup${t}`, pass: t, detail: t }];
  const card = { icp: t, brief: t, mockup_path: t, app_path: t, mockup_exists: true, app_exists: true, gate_results };
  const row = { id: t, level: t, scenario: t, detail: t, pass: t, ciBlock: true };
  return {
    "/api/status": {},
    "/api/gallery": { cards: [card] },
    "/api/brain": { files: [{ file: t, title: t, summary: t, bytes: 1, links: [t] }], edges: [] },
    "/api/brain/search": { hits: [{ file: t, score: t, snippet: t }] },
    "/api/brain/file": { markdown: "" },
    "/api/runs": { total: t, rows: [{ ts: t, cmd: t, step: t, model: t, duration_ms: t, exit: t, gate_results }] },
    "/api/eval": { total: t, pass: t, fail: t, skip: t, blockingFails: [t], results: [row] },
    "/api/ask": { taste_tells: [{ rule: t, message: t }], citations: [{ file: t, score: t, snippet: t }] },
  };
};
let field = "x";
const page = vm.createContext({
  document: { getElementById: byId, querySelectorAll: () => [], addEventListener() {} },
  fetch: async (url) => ({ ok: true, json: async () => answers(field)[url.split("?")[0]] }),
});
vm.runInContext(readFileSync(new URL("../src/cockpit/public/app.js", import.meta.url), "utf8"), page);
await new Promise(setImmediate); // the page draws its first view by itself

/** Draw every view with this text in every field; return all the HTML that was written. */
async function draw(t) {
  field = byId("brain-q").value = byId("ask-q").value = t;
  vm.runInContext("_brainCache = null", page); // the page keeps the list of notes
  written = [];
  for (const view of ["renderGallery", "renderBrain", "renderRuns", "renderEvals", "renderAsk"]) await page[view]();
  await byId("brain-go").on.click();
  await byId("ask-go").on.click();
  await page.openBrainFile(t);
  return written.join("\n");
}

const TAG = /<\/?[a-z][a-z0-9]*(?:\s+[a-z][a-z0-9-]*(?:="[^"]*")?)*\s*\/?>/gi;
/** The tags in this HTML with the names of their attributes. A mark that is left over could open one more. */
function tags(html, t) {
  assert.doesNotMatch(html.replace(TAG, ""), /[<>"]|&(?!#?\w+;)/, `left over with ${JSON.stringify(t)}`);
  return html.match(TAG).join("").replace(/="[^"]*"/g, "");
}

test("every view has the same tags and attributes, whatever the text says", async () => {
  const plain = tags(await draw("x"), "x");
  assert.equal(plain.match(/<table>/g).length, 2, "the run log and the eval scores were drawn");
  for (let i = 0; i < 1000; i++) {
    const t = `x${text()}`;
    assert.equal(tags(await draw(t), t), plain, JSON.stringify(t));
  }
});

test("a note gives only the reader's own tags, and its links open a web or mail address or a path of this page", () => {
  const OWN = new RegExp(
    [
      "</?(?:h[1-3]|p|ul|li|pre|code|strong)>|</a>",
      '<a href="#" class="wikilink" data-link="[^"]*">',
      '<a href="(?:https?://|mailto:|[/#])[^"]*" target="_blank" rel="noopener">',
    ].join("|"),
    "g",
  );
  for (let i = 0; i < 5000; i++) {
    const note = text();
    assert.doesNotMatch(page.md(note).replace(OWN, ""), /[<>"']/, JSON.stringify(note));
  }
  const link = '<a href="https://x.test/?a=1&amp;b=2" target="_blank" rel="noopener">it&#39;s <code>a</code></a>';
  assert.equal(page.md("[it's `a`](https://x.test/?a=1&b=2)"), `<p>${link}</p>`);
});

test("escaped text reads back as it was written, in the cockpit and in a mockup", () => {
  const MARKS = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
  for (let i = 0; i < 1000; i++) {
    const t = text();
    const safe = page.esc(t);
    assert.doesNotMatch(safe, /[<>"']/, JSON.stringify(t));
    assert.equal(safe.replace(/&(?:amp|lt|gt|quot|#39);/g, (mark) => MARKS[mark]), t);
    assert.ok(buildMockupHtml(t).includes(`<p class="lede">${page.esc(t.trim())}</p>`), JSON.stringify(t));
  }
});
