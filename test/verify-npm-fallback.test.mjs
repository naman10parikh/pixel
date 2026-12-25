// test/verify-npm-fallback.test.mjs — without pnpm, `pixel verify` must build with npm, not pass unbuilt.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CLI = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist", "cli.js");

test("verify falls back to npm when pnpm is missing, and fails when that build fails", () => {
  const root = mkdtempSync(join(tmpdir(), "pixel-verify-npm-"));
  try {
    const bin = join(root, "bin");
    const app = join(root, "site");
    mkdirSync(bin);
    mkdirSync(app);
    writeFileSync(join(bin, "npm"), "#!/bin/sh\nexit 1\n", { mode: 0o755 }); // the only tool on PATH
    writeFileSync(join(app, "package.json"), JSON.stringify({ scripts: { build: "exit 1" } }));
    const r = spawnSync(process.execPath, [CLI, "verify", app], { encoding: "utf8", env: { ...process.env, PATH: bin } });
    assert.equal(r.status, 1, `a failing npm build must fail verify:\n${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /build failed/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
