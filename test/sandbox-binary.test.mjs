// A wasm module or a bitmap must reach the sandbox byte for byte. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectSource } from "../dist/lib/sandbox.js";

test("collectSource uploads wasm and bmp files byte for byte, and text stays a string", () => {
  const app = mkdtempSync(join(tmpdir(), "pixel-binary-"));
  try {
    const bytes = Buffer.from([0x00, 0x61, 0x73, 0x6d, 0xff, 0xfe, 0x80, 0xc3, 0x28]);
    writeFileSync(join(app, "mod.wasm"), bytes);
    writeFileSync(join(app, "hero.bmp"), bytes);
    writeFileSync(join(app, "page.tsx"), "// caf\u00e9\n");
    const files = new Map(collectSource(app).map((f) => [f.path, f.data]));
    for (const name of ["mod.wasm", "hero.bmp"]) {
      const data = files.get(name);
      assert.ok(data instanceof ArrayBuffer, `${name} must be uploaded as bytes`);
      assert.deepEqual(Buffer.from(data), bytes);
    }
    assert.equal(files.get("page.tsx"), "// caf\u00e9\n");
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});
