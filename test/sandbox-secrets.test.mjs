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

test("collectSource leaves copies of env files, and private keys under any name, on the host", () => {
  const app = mkdtempSync(join(tmpdir(), "pixel-upload-"));
  try {
    const key = ["-----BEGIN ", "PRIVATE KEY-----\n", "MIIB".repeat(16), "\n-----END ", "PRIVATE KEY-----\n"].join("");
    for (const name of [".env~", ".env copy", ".env-local", "prod.env", ".npmrc.bak", "store.p12", ".git-credentials", "_netrc", "credentials.json"]) writeFileSync(join(app, name), "placeholder\n");
    for (const name of ["id_rsa", "AuthKey.p8", "server.pem.bak"]) writeFileSync(join(app, name), key);
    writeFileSync(join(app, "service-account.json"), JSON.stringify({ type: "service_account", private_key: key }));
    // Code that only names the header is source, and so are a public key and a file called key.ts.
    writeFileSync(join(app, "pem.ts"), `export const isKey = (s) => s.startsWith("${key.slice(0, 27)}");\n`);
    writeFileSync(join(app, "id_rsa.pub"), "ssh-rsa placeholder\n");
    writeFileSync(join(app, "query.key.ts"), "export {};\n");
    assert.deepEqual(sandbox.collectSource(app).map((f) => f.path).sort(), ["id_rsa.pub", "pem.ts", "query.key.ts"]);
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});
