// A route named like a tool's output folder must still be uploaded. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { collectSource } from "../dist/lib/sandbox.js";

function pathsOf(files) {
  const root = mkdtempSync(join(tmpdir(), "pixel-routes-"));
  try {
    for (const f of files) {
      mkdirSync(dirname(join(root, f)), { recursive: true });
      writeFileSync(join(root, f), "{}\n");
    }
    return collectSource(root).map((f) => f.path).sort();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("collectSource keeps app/coverage and app/dist but skips tool output", () => {
  const page = join("app", "coverage", "page.tsx");
  const dist = join("app", "dist", "page.tsx");
  const paths = pathsOf(["package.json", page, dist, join("coverage", "lcov.info"), join("dist", "index.js")]);
  assert.deepEqual(paths, ["package.json", page, dist].sort());
});

test("collectSource still skips tool output of an app nested under app/", () => {
  const pkg = join("app", "package.json");
  assert.deepEqual(pathsOf([pkg, join("app", "coverage", "lcov.info"), join("app", "dist", "index.js")]), [pkg]);
});
