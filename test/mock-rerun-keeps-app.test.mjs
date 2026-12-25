// A second `pixel mock` whose scaffold fails must keep the app from the first run. Runs against dist/.
// PATH holds only a fake npx: create-next-app fails, everything else passes. No network.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(here, "..", "dist", "cli.js");

test("mock keeps the earlier app when the new scaffold fails", () => {
  const root = mkdtempSync(join(tmpdir(), "pixel-mock-rerun-"));
  try {
    const bin = join(root, "bin");
    const out = join(root, "out");
    const page = join(out, "app", "page.tsx");
    mkdirSync(bin);
    mkdirSync(join(out, "mockup"), { recursive: true });
    mkdirSync(join(out, "app"));
    writeFileSync(join(out, "mockup", "index.html"), "<html></html>");
    writeFileSync(page, "my edits\n");
    writeFileSync(join(bin, "npx"), '#!/bin/sh\ncase "$*" in *create-next-app*) exit 1;; esac\n', { mode: 0o755 });
    const env = { ...process.env, PATH: bin };
    delete env.V0_API_KEY;
    delete env.V0_TOKEN;
    delete env.VERCEL_V0_API_KEY;
    const r = spawnSync(process.execPath, [CLI, "mock", "a dashboard for Dana, a data analyst", "--out", out], {
      encoding: "utf8",
      env,
      timeout: 60_000,
    });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(existsSync(page), "the earlier app must still be there");
    assert.equal(readFileSync(page, "utf8"), "my edits\n");
    assert.deepEqual(readdirSync(out).filter((f) => f.startsWith("app.previous")), [], "no spare copy is left behind");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
