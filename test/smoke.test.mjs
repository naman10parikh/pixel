// Runs eval/smoke.mjs against tiny fake apps. Needs pnpm and the Playwright Chromium.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SMOKE = fileURLToPath(new URL("../eval/smoke.mjs", import.meta.url));

/** Serve `body` from a fake built app and run the smoke on it. Each call needs its own port. */
function smoke(body, port) {
  const app = mkdtempSync(join(tmpdir(), "pixel-smoke-"));
  try {
    const html = `<!doctype html><html><head><title>t</title></head><body style="margin:0;background:#123456">${body}</body></html>`;
    mkdirSync(join(app, ".next"));
    writeFileSync(join(app, "package.json"), JSON.stringify({ name: "fake-app", private: true, scripts: { start: "node server.mjs" } }));
    writeFileSync(
      join(app, "server.mjs"),
      `import { createServer } from "node:http";
const html = ${JSON.stringify(html)};
createServer((req, res) => res.setHeader("content-type", "text/html").end(html)).listen(Number(process.env.PORT));
setTimeout(() => process.exit(0), 90_000); // never outlive the test
`,
    );
    const r = spawnSync(process.execPath, [SMOKE, "--app", app, "--port", String(port)], { encoding: "utf8", timeout: 80_000 });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
}

test("smoke passes a clean page", () => {
  const r = smoke("<p>ok</p>", 3411);
  assert.equal(r.code, 0, r.out);
});

test("smoke fails on a production React hydration error", () => {
  const r = smoke('<script>throw new Error("Minified React error #418; visit https://react.dev/errors/418")</script>', 3412);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /uncaught page error.*#418/);
});

test("smoke fails when the page is wider than a phone", () => {
  const r = smoke('<div style="width:500px;height:20px"></div>', 3413);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /wider than the screen at 320px by 180px/);
});
