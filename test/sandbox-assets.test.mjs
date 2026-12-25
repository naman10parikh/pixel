// The sandbox build needs the images and fonts the app imports. Runs against dist/ (build first).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectSource } from "../dist/lib/sandbox.js";

test("collectSource uploads images and fonts byte for byte", () => {
  const app = mkdtempSync(join(tmpdir(), "pixel-assets-"));
  try {
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe]);
    mkdirSync(join(app, "app"));
    writeFileSync(join(app, "package.json"), "{}");
    writeFileSync(join(app, "app", "page.tsx"), 'import logo from "./logo.png";\nexport default () => logo.src;\n');
    writeFileSync(join(app, "app", "logo.png"), bytes);
    writeFileSync(join(app, "app", "house.woff2"), bytes);
    const files = new Map(collectSource(app).map((f) => [f.path, f.data]));
    for (const name of ["logo.png", "house.woff2"]) {
      const data = files.get(join("app", name));
      assert.ok(data instanceof ArrayBuffer, `${name} must be uploaded as bytes`);
      assert.deepEqual(Buffer.from(data), bytes);
    }
    assert.equal(typeof files.get(join("app", "page.tsx")), "string");
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});
