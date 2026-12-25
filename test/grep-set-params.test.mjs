// Sync params must be found next to an unrelated await, and awaited params must stay clean. Runs against dist/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runGrepSet } from "../dist/lib/grep-set.js";

/** Scan a folder that holds only this page.tsx and return the line numbers of the params findings. */
function scan(...lines) {
  const dir = mkdtempSync(join(tmpdir(), "pixel-grep-params-"));
  try {
    writeFileSync(join(dir, "page.tsx"), lines.join("\n") + "\n");
    return runGrepSet(dir).filter((f) => f.id === "params-sync").map((f) => f.line);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a sync read is found when the line awaits something else", () => {
  assert.deepEqual(scan("export default async function Page({ params }) {", "  const post = await getPost(params.slug);", "  return post;", "}"), [2]);
});

test("a sync destructure is found", () => {
  assert.deepEqual(scan("export default function Page({ params }) {", "  const { slug } = params;", "  return slug;", "}"), [2]);
});

test("the old Next 14 prop type is still found", () => {
  assert.deepEqual(scan("export default function Page({ params }: { params: { slug: string } }) {", "  return params.slug;", "}"), [2]);
});

test("params awaited above stay clean", () => {
  assert.deepEqual(scan("export default async function Page(props) {", "  const params = await props.params;", "  return params.slug;", "}"), []);
  assert.deepEqual(scan("export default async function Page(props) {", "  const params = (await props.params) as P;", "  return params.slug;", "}"), []);
});

test("an await in another function does not cover this one", () => {
  assert.deepEqual(
    scan(
      "export async function generateMetadata(props) {",
      "  const params = await props.params;",
      "  return { title: params.slug };",
      "}",
      "export default function Page({ params }) {",
      "  return params.slug;",
      "}",
    ),
    [6],
  );
});

test("a one-line helper's own argument does not cover the page", () => {
  assert.deepEqual(
    scan("const load = (params: P) => api(params.id);", "export default function Page({ params }) {", "  return params.slug;", "}"),
    [3],
  );
});

test("props.params is still sync beside an awaited local", () => {
  assert.deepEqual(scan("async function Page(props) {", "  const params = await props.params;", "  return props.params.slug;", "}"), [3]);
});

test("URL search params and client hooks stay clean", () => {
  assert.deepEqual(scan("export function GET(request) {", '  return Response.json(request.nextUrl.searchParams.get("q"));', "}"), []);
  assert.deepEqual(scan("function C() {", "  const params = useParams<{ slug: string }>();", "  return params.slug;", "}"), []);
  assert.deepEqual(
    scan("export async function load(q) {", "  const params = new URLSearchParams({ q });", "  return await fetch(`/api?${params.toString()}`);", "}"),
    [],
  );
});

test("a helper's own params argument and a comment stay clean", () => {
  assert.deepEqual(
    scan("export async function list(params: ListParams) {", "  const { page } = params;", "  return await db.list(page, params.size);", "}"),
    [],
  );
  assert.deepEqual(scan("// Next 16: await params. Then read the slug.", "export const x = 1;"), []);
});
