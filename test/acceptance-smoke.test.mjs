// A real smoke failure must turn eval/acceptance.mjs red; a missing browser must stay a SKIP.
// Runs the real acceptance.mjs in a temp repo with stubs for the CLI, smoke.mjs, pnpm and npx (no network).

import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ACCEPTANCE = fileURLToPath(new URL("../eval/acceptance.mjs", import.meta.url));

const CLI_STUB = `
const fs = require("node:fs");
const { join } = require("node:path");
const i = process.argv.indexOf("--out");
if (i >= 0) {
  const out = process.argv[i + 1];
  for (const d of ["mockup", "app/app", "app/.next"]) fs.mkdirSync(join(out, d), { recursive: true });
  fs.writeFileSync(join(out, "mockup/index.html"), "<html></html>");
  fs.writeFileSync(join(out, "app/app/page.tsx"), "export default () => null;");
  fs.writeFileSync(
    join(out, "brief.md"),
    ["## 1. Who", "**ICP**", "- Marcus, a hedge-fund PM who watches his book all day and lives in Bloomberg Terminal", "## 2. Next", ""].join("\\n"),
  );
}
`;

function runAcceptance(smokeExit) {
  const root = mkdtempSync(join(tmpdir(), "pixel-accept-test-"));
  try {
    for (const d of ["eval", "dist", "bin"]) mkdirSync(join(root, d));
    copyFileSync(ACCEPTANCE, join(root, "eval", "acceptance.mjs"));
    writeFileSync(join(root, "eval", "smoke.mjs"), `console.log("smoke stub");\nprocess.exit(${smokeExit});\n`);
    writeFileSync(join(root, "dist", "cli.js"), CLI_STUB);
    for (const bin of ["pnpm", "npx"]) writeFileSync(join(root, "bin", bin), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const r = spawnSync(process.execPath, [join(root, "eval", "acceptance.mjs"), "--json"], {
      encoding: "utf8",
      env: { ...process.env, PATH: join(root, "bin") + delimiter + process.env.PATH },
    });
    const report = JSON.parse(r.stdout);
    return { code: r.status, hardFails: report.hardFails, smoke: report.steps.find((s) => s.name === "4.playwright-smoke") };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("acceptance: a failed smoke (exit 2) turns the run red", () => {
  const r = runAcceptance(2);
  assert.deepEqual(r.hardFails, ["4.playwright-smoke"]);
  assert.equal(r.code, 1);
});

test("acceptance: a skipped smoke (exit 3) stays a SKIP and does not block", () => {
  const r = runAcceptance(3);
  assert.equal(r.smoke.pass, null);
  assert.deepEqual(r.hardFails, []);
  assert.equal(r.code, 0);
});

test("acceptance: a passing smoke (exit 0) is green", () => {
  const r = runAcceptance(0);
  assert.equal(r.smoke.pass, true);
  assert.equal(r.code, 0);
});
