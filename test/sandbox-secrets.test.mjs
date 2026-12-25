// The sandbox upload must never carry env files or private keys. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as sandbox from "../dist/lib/sandbox.js";

test("collectSource leaves env files and private keys on the host", () => {
  const app = mkdtempSync(join(tmpdir(), "pixel-upload-"));
  try {
    mkdirSync(join(app, "app"));
    writeFileSync(join(app, "package.json"), "{}");
    writeFileSync(join(app, "app", "page.tsx"), "export default function Page() { return null; }\n");
    for (const name of [".env", ".env.local", ".env.production", ".envrc", "server.pem", "server.key"]) {
      writeFileSync(join(app, name), "placeholder\n");
    }
    writeFileSync(join(app, "app", ".env.local"), "placeholder\n");
    const paths = sandbox.collectSource(app).map((f) => f.path).sort();
    assert.deepEqual(paths, [join("app", "page.tsx"), "package.json"].sort());
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});
