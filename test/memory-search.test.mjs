// test/memory-search.test.mjs — scripts/memory-search.sh must look for the words as typed.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("a term with a leading dash or brackets matches literally", () => {
  const root = mkdtempSync(join(tmpdir(), "pixel-memory-"));
  try {
    mkdirSync(join(root, "scripts"));
    mkdirSync(join(root, "brain"));
    cpSync(join(REPO, "scripts", "memory-search.sh"), join(root, "scripts", "memory-search.sh"));
    writeFileSync(join(root, "brain", "other.md"), "plain rules\nusual things\n");
    writeFileSync(join(root, "brain", "wanted.md"), "use the --color- prefix\napp/[slug]/page.tsx\n");
    for (const query of ["--color-", "[slug]"]) {
      const r = spawnSync("bash", [join(root, "scripts", "memory-search.sh"), query], { encoding: "utf8" });
      const files = [...r.stdout.matchAll(/^\[\d+\] (.+) \(score:/gm)].map((m) => m[1]);
      assert.deepEqual(files, ["brain/wanted.md"], `query ${query}:\n${r.stdout}${r.stderr}`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
