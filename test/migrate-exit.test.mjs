// test/migrate-exit.test.mjs — a codemod that fails must make `pixel migrate` exit non-zero.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(here, "..", "dist", "cli.js");

/** Run `pixel migrate` on a clean tree with a fake npx that exits with `code` when its arguments match `match`, else 0. */
function migrateWithNpxExit(code, match = "*") {
  const root = mkdtempSync(join(tmpdir(), "pixel-migrate-"));
  try {
    const bin = join(root, "bin");
    const app = join(root, "site");
    mkdirSync(bin);
    mkdirSync(app);
    writeFileSync(join(bin, "npx"), `#!/bin/sh\ncase "$*" in ${match}) exit ${code};; esac\n`, { mode: 0o755 });
    return spawnSync(process.execPath, [CLI, "migrate", app], {
      encoding: "utf8",
      env: { ...process.env, PATH: bin },
      timeout: 30_000,
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("migrate exits non-zero when a codemod fails, even if verify is clean", () => {
  const r = migrateWithNpxExit(1);
  assert.match(r.stdout, /grep-set clean/, "verify itself must be clean in this case");
  assert.equal(r.status, 1);
});

test("migrate still exits 0 when the codemods and verify pass", () => {
  assert.equal(migrateWithNpxExit(0).status, 0);
});

test("migrate exits 0 when only the Tailwind upgrade refuses (dirty git tree) and verify is clean", () => {
  assert.equal(migrateWithNpxExit(1, "*@tailwindcss/upgrade*").status, 0);
});
