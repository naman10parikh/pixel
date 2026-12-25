// test/scaffold-base.test.mjs: `--base base-ui` must reach shadcn as `base`, the only name it accepts.
// A fake npx on PATH stands in for create-next-app and shadcn, so this needs no network.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CLI = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist", "cli.js");

const FAKE_NPX = `#!/bin/sh
echo "$@" >> "$FAKE_NPX_LOG"
case "$2" in
  create-next-app@*) mkdir -p "$3/app" && touch "$3/app/globals.css" "$3/app/layout.tsx" "$3/app/page.tsx" ;;
esac
exit 0
`;

test("scaffold --base base-ui asks shadcn for `base`", () => {
  const dir = mkdtempSync(join(tmpdir(), "pixel-scaffold-base-"));
  try {
    const bin = join(dir, "bin");
    const log = join(dir, "npx.log");
    mkdirSync(bin);
    writeFileSync(join(bin, "npx"), FAKE_NPX, { mode: 0o755 });
    const r = spawnSync(process.execPath, [CLI, "scaffold", join(dir, "demo"), "--base", "base-ui"], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, FAKE_NPX_LOG: log },
    });
    assert.equal(r.status, 0, r.stderr);
    const shadcn = readFileSync(log, "utf8").split("\n").find((l) => l.includes("shadcn@")) ?? "";
    assert.match(shadcn, /--base base( |$)/, `shadcn was called with: ${shadcn}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
