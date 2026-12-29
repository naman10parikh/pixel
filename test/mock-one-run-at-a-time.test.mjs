// Two `pixel mock` runs on one folder moved each other's app aside: the person's app ended up as app.failed-<time> while
// the message named another. The second run is refused while the first still works. Runs against dist/; no network.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const CLI = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist", "cli.js");
const BRIEF = "a dashboard for Dana, a data analyst";

/** An output folder that holds the person's app, and a PATH with only a fake npx in it. */
function setUp(npx) {
  const root = mkdtempSync(join(tmpdir(), "pixel-mock-one-run-"));
  const out = join(root, "out");
  mkdirSync(join(root, "bin"));
  mkdirSync(join(out, "mockup"), { recursive: true });
  mkdirSync(join(out, "app", "app"), { recursive: true });
  writeFileSync(join(out, "mockup", "index.html"), "<html></html>");
  writeFileSync(join(out, "app", "app", "page.tsx"), "my edits\n");
  writeFileSync(join(root, "bin", "npx"), `#!/bin/sh\ncase "$*" in *create-next-app*) ${npx(root)};; esac\n`, { mode: 0o755 });
  const env = { ...process.env, PATH: join(root, "bin") };
  for (const key of ["V0_API_KEY", "V0_TOKEN", "VERCEL_V0_API_KEY"]) delete env[key];
  return { root, out, args: [CLI, "mock", BRIEF, "--out", out], env };
}

const kept = (out) => {
  assert.equal(readFileSync(join(out, "app", "app", "page.tsx"), "utf8"), "my edits\n", "app/ is still the person's own");
  assert.deepEqual(readdirSync(out).filter((f) => f.startsWith(".pixel-mock")), [], "the folder was given back");
};

test("a second run on the same folder is refused while the first still scaffolds", async () => {
  // The scaffold leaves a half-made app, says so, waits for "go" and fails.
  const { root, out, args, env } = setUp((r) =>
    `/bin/mkdir -p "${r}/out/app"; echo half > "${r}/out/app/half.txt"; echo > "${r}/started"; while [ ! -f "${r}/go" ]; do /bin/sleep 0.1; done; exit 1`);
  const first = spawn(process.execPath, args, { env, stdio: "ignore" });
  const ended = once(first, "exit");
  try {
    for (let i = 0; i < 300 && !existsSync(join(root, "started")); i++) await sleep(100);
    assert.ok(existsSync(join(root, "started")), "the first run reached its scaffold");

    const second = spawnSync(process.execPath, args, { encoding: "utf8", env, timeout: 60_000 });
    assert.equal(second.status, 2, second.stdout);
    assert.match(second.stderr, new RegExp(`another run \\(process ${first.pid}\\) is still working`));

    writeFileSync(join(root, "go"), "");
    const [code] = await ended;
    assert.equal(code, 0);
    kept(out);
  } finally {
    writeFileSync(join(root, "go"), "");
    first.kill();
    rmSync(root, { recursive: true, force: true });
  }
});

test("a run that was stopped does not hold the folder", () => {
  const { root, out, args, env } = setUp(() => "exit 1");
  try {
    const gone = spawnSync(process.execPath, ["-e", ""]).pid;
    writeFileSync(join(out, ".pixel-mock.pid"), String(gone));
    const run = spawnSync(process.execPath, args, { encoding: "utf8", env, timeout: 60_000 });
    assert.equal(run.status, 0, run.stderr);
    kept(out);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
