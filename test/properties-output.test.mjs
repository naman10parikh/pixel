// test/properties-output.test.mjs: two more rules, each tried on 1,000 or more generated inputs (see properties.test.mjs).
// The generator is seeded, so a failure repeats, and the message shows the input. Runs against dist/ (build first).
// PATH holds only a fake npx, so nothing reaches the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { runGrepSet } from "../dist/lib/grep-set.js";
import { runMockPipeline } from "../dist/lib/pipeline.js";

let state = 20261229;
const int = (n) => Math.floor(((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32) * n);
const pick = (list) => list[int(list.length)];

test("mock: whatever a person wrote in the output folder is still in it after the next runs", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "pixel-rule-"));
  const names = ["PATH", "V0_API_KEY", "V0_TOKEN", "VERCEL_V0_API_KEY", "E2B_API_KEY"];
  const real = { log: console.log, error: console.error, env: names.map((n) => [n, process.env[n]]) };
  t.after(() => {
    Object.assign(console, { log: real.log, error: real.error });
    for (const [n, v] of real.env) v === undefined ? delete process.env[n] : (process.env[n] = v);
    rmSync(root, { recursive: true, force: true });
  });
  for (const n of names) delete process.env[n];
  process.env.PATH = join(root, "bin");
  mkdirSync(process.env.PATH);
  // create-next-app fails in about every fourth run: when the file "fail" is there.
  const npx = '#!/bin/sh\ncase "$*" in *create-next-app*) [ -e "$FAIL" ] && exit 1; /bin/mkdir -p "$3/app"; echo new > "$3/app/page.tsx";; esac\n';
  writeFileSync(join(process.env.PATH, "npx"), npx.replace("$FAIL", join(root, "fail")), { mode: 0o755 });
  console.log = console.error = () => {};
  const out = join(root, "out");
  const app = join(out, "app");
  const alive = new Set(); // every text a person wrote and did not write over
  for (let run = 0; run < 12; run++) {
    const fail = run > 0 && int(4) === 0;
    if (fail) writeFileSync(join(root, "fail"), "");
    else rmSync(join(root, "fail"), { force: true });
    await runMockPipeline(pick(["a dashboard for Dana, a data analyst", "a shop page for Ben, a baker"]), { out, noSandbox: true });
    for (let i = 0; i < 100; i++) {
      const at = pick([join(app, "app", "page.tsx"), join(app, pick(["", "app", "lib"]), `f${i}.tsx`), join(out, "mockup", "index.html"), join(out, "brief.md"), join(out, `notes${run}-${i}.md`)]);
      mkdirSync(join(at, ".."), { recursive: true });
      const text = `run ${run} edit ${i} at ${at.slice(out.length)}`;
      if (existsSync(at)) alive.delete(readFileSync(at, "utf8")); // the person writes over this one
      writeFileSync(at, text);
      alive.add(text);
    }
    if (run === 11) await runMockPipeline("a third page for Ada, an author", { out, noSandbox: true });
  }
  const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  const found = new Set(files.map((f) => readFileSync(join(f.parentPath, f.name), "utf8")));
  assert.deepEqual([...alive].filter((text) => !found.has(text)), [], "lost");
});

test("verify: a stale pattern is found however it is spelled, and its modern form is never flagged", (t) => {
  const root = mkdtempSync(join(tmpdir(), "pixel-rule-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const q = (s) => ((c) => c + s + c)(pick(['"', "'"]));
  const old = "@studio-" + "freight/"; // split, so that a scan of this folder stays clean
  const pkg = () => q(old + pick(["lenis", "react-lenis", "lenis/dist/lenis.css"]));
  const host = () => q(pick(["cdn.example.com", "domains.example.com"]));
  const patterns = () => `remotePatterns: [${pick(["", `{ hostname: ${host()} }`, `{ protocol: "https", hostname: ${host()} }, { hostname: ${host()} }`])}]`;
  const domains = () => `${pick(["domains", '"domains"', "'domains'"])}${pick([":", ": "])}[${host()}]`;
  const images = (inner) => pick([
    `const config = { images: { ${inner} } };`,
    `module.exports = { reactStrictMode: true, "images": {${inner}} };`,
    `export default {\n  images: {\n    ${inner},\n  },\n};`,
  ]);
  const code = pick.bind(null, [".ts", ".tsx", ".js", ".jsx", ".mjs"]);
  const config = pick.bind(null, [".ts", ".js", ".mjs", ".cjs", ".mts"]);
  const tag = () => pick([q("posts"), "tag", "TAGS.posts", "`post-${id}`"]);
  const STALE = [
    () => ["stale-lenis", code(), pick([(p) => `import Lenis from ${p};`, (p) => `import ${p}`, (p) => `import${p};`, (p) => `export * from ${p};`, (p) => `const L = require(${p});`, (p) => `const L = await import( ${p} );`, (p) => `import {\n  ReactLenis,\n} from ${p};`])(pkg())],
    () => ["stale-lenis", pick([".css", ".scss"]), `@import ${pkg()};`],
    () => ["stale-tailwind-directive", pick([".css", ".scss"]), pick(["", "  ", "\t"]) + "@tailwind" + pick([" ", "  "]) + pick(["base;", "components;", "utilities"])],
    () => ["stale-image-api", config(), images(pick([() => domains(), () => `${patterns()}, ${domains()}`, () => `${domains()}, ${patterns()}`, () => `unoptimized: true,\n    ${domains()}`])())],
    () => ["stale-image-api", code(), `import Image from ${q("next/legacy/image")};`],
    () => ["revalidatetag-1arg", code(), `${pick(["", "  await ", "if (x) "])}revalidateTag(${tag()}${pick(["", ",", " "])});`],
  ];
  const MODERN = [
    () => [code(), `import Lenis from ${q("lenis")};\nimport ${q("lenis/dist/lenis.css")};`],
    () => [pick([".css", ".scss"]), `@import ${q("tailwindcss")};\n@theme { --color-a: #141312; }`],
    () => [config(), images(patterns())],
    () => [code(), pick(["const domains = [];", "const page = { images: [], names: { domains: 1 } };", `const hosts = { images: { size: 1 }, more: { list: [${host()}] } };`])],
    () => [code(), `revalidateTag(${tag()}, ${q("max")});`],
    () => [code(), "export function revalidateTag(tag) { return tag; }"],
  ];
  const want = new Map();
  for (let i = 0; i < 1500; i++) {
    const [id, ext, text] = int(2) ? pick(STALE)() : [undefined, ...pick(MODERN)()];
    writeFileSync(join(root, `f${i}${ext}`), text + "\n");
    want.set(`f${i}${ext}`, { id, text });
  }
  const got = new Map(runGrepSet(root).map((f) => [basename(f.file), f.id]));
  const wrong = [...want].filter(([name, w]) => got.get(name) !== w.id);
  assert.deepEqual(wrong.map(([name, w]) => `${name}: ${got.get(name) ?? "clean"}, not ${w.id ?? "clean"}: ${w.text}`).slice(0, 5), [], `${wrong.length} wrong`);

  for (const name of ["middleware.ts", "middleware.js"]) {
    mkdirSync(join(root, name, "src"), { recursive: true });
    writeFileSync(join(root, name, "src", name), "export default 1;\n");
    assert.deepEqual(runGrepSet(join(root, name)).map((f) => f.id), ["dead-middleware"], name);
  }
});
