// test/mock-json.test.mjs — `pixel mock --json` must print JSON and nothing else on stdout.
// PATH points at an empty folder, so npx is missing and the run stays offline (scaffold and gate skip).

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = resolve(here, "..", "dist", "cli.js");

test("mock --json keeps stdout parseable and sends progress to stderr", () => {
  const root = mkdtempSync(join(tmpdir(), "pixel-mock-json-"));
  try {
    const bin = join(root, "bin");
    mkdirSync(bin);
    const env = { ...process.env, PATH: bin };
    delete env.V0_API_KEY;
    delete env.V0_TOKEN;
    delete env.VERCEL_V0_API_KEY;
    const r = spawnSync(
      process.execPath,
      [CLI, "mock", "a dashboard for Marcus, a hedge-fund PM", "--out", join(root, "out"), "--json"],
      { encoding: "utf8", env, timeout: 60_000 },
    );
    const result = JSON.parse(r.stdout);
    assert.equal(result.exit, r.status);
    assert.ok(existsSync(result.mockup_path), "the JSON must name the emitted mockup");
    assert.match(r.stderr, /pixel mock/, "the progress lines must still be shown, on stderr");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
