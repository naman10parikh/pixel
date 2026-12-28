// src/lib/grep-set.ts — the §0 SILENT-FAILURE ASSERTION GREP-SET (KNOWN-PITFALLS §0).
// The single highest-leverage habit in this stack: after ANY codemod/upgrade or Tailwind
// change, compile-green ≠ working. These checks catch the class that passes `tsc`/`next build`
// then misbehaves at runtime. Reused by `pixel verify` (post-change blind-spot check) and the
// `.claude/hooks/pixel-grep-set.js` PreCommit hook (B10, separate stream — this lib is the
// shared source of truth for the patterns so the two never drift).

import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

/** One silent-failure finding in a scanned tree. */
export interface GrepFinding {
  readonly id: string; // the §0 rule id, e.g. "params-sync", "stale-lenis"
  readonly file: string; // path of the offending file
  readonly line?: number; // 1-based line number when matched in content
  readonly message: string; // the pitfall message (what's wrong + the fix)
}

const SCAN_EXTS = new Set([".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs", ".cjs", ".css", ".scss"]);
const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "dist",
  "build",
  "coverage",
]);

/** Recursively collect scannable source files under `root`. */
function collectFiles(root: string): string[] {
  const out: string[] = [];
  if (!existsSync(root)) return out;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      let st;
      try {
        st = statSync(full);
      } catch {
        continue; // dangling symlink etc. — skip, don't abort the scan
      }
      if (st.isDirectory()) {
        if (!SKIP_DIRS.has(entry)) walk(full);
      } else if (SCAN_EXTS.has(extname(entry))) {
        out.push(full);
      }
    }
  };
  walk(root);
  return out;
}

// Content-level patterns. Each = { id, regex, message, exts? }. Kept verbatim-faithful to the
// KNOWN-PITFALLS §0 grep lines so the harness asserts exactly what the brain says to assert.
interface Pattern {
  readonly id: string;
  readonly regex: RegExp;
  readonly message: string;
  readonly exts?: ReadonlySet<string>;
}

// Patterns are anchored to real USAGE (imports, CSS directives, config keys, calls) — not bare
// substring mentions — so a comment/doc that NAMES a stale pattern doesn't fail the scan, and
// only an app that actually USES it does. Lines carrying the "PITFALL §" message marker are
// skipped (that marker only appears in this harness's own messages, never in a scanned app).
const PATTERNS: readonly Pattern[] = [
  {
    // §0 #3 — stale Lenis package (retired April 2026). Match a real import/require, not a mention.
    id: "stale-lenis",
    regex: /(?:\bfrom|\bimport|require\(|import\()\s*['"`]@studio-freight\//,
    message:
      "PITFALL §4.1: '@studio-freight/*' Lenis packages were retired April 2026 — use 'lenis' / 'lenis/react'.",
  },
  {
    // §0 #4 — stale Tailwind directive at line start (a real CSS directive, not a sentence).
    id: "stale-tailwind-directive",
    regex: /^\s*@tailwind\s+(base|components|utilities)\b/,
    message:
      "PITFALL §2.5: '@tailwind base/components/utilities' directives were removed in v4 — use @import \"tailwindcss\".",
  },
  {
    // §0 #5 — stale image API: a `domains:` config key under images, or a next/legacy/image import.
    id: "stale-image-api",
    regex: /(?:from|require\(|import\()\s*['"`]next\/legacy\/image['"`]|^\s*(?:remotePatterns\s*:.*\]\s*,\s*)?['"]?domains['"]?\s*:|^(?!\s*(?:\/\/|\/?\*)).*\bimages['"]?\s*:\s*\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\bdomains['"]?\s*:/,
    message:
      "PITFALL §1.7: images.domains is deprecated and next/legacy/image is gone — use remotePatterns / next/image.",
  },
  {
    // §1.4 — single-arg revalidateTag call (drops SWR in 16). A text or a plain name, no 2nd profile arg.
    id: "revalidatetag-1arg",
    regex: /(?<!function\s+)\brevalidateTag\(\s*(?:"[^"]+"|'[^']+'|`[^`]+`|[\w$.]+)\s*,?\s*\)/,
    message:
      "PITFALL §1.4: single-arg revalidateTag(tag) silently loses SWR in Next 16 — add a profile e.g. revalidateTag(tag,'max'), or use updateTag(tag).",
  },
];

/**
 * Run the silent-failure grep-set over a tree. Returns every finding (empty = clean).
 * File-existence checks (#1 sync-params target dirs, #2 dead middleware) are handled
 * separately below because they assert on paths, not file content.
 */
export function runGrepSet(root: string): GrepFinding[] {
  const findings: GrepFinding[] = [];

  // §0 #2 — leftover middleware.ts (must be proxy.ts in Next 16). A path assertion.
  for (const dir of [root, join(root, "src"), join(root, "app")]) {
    for (const mw of [join(dir, "middleware.ts"), join(dir, "middleware.js")]) {
      if (!existsSync(mw)) continue;
      findings.push({
        id: "dead-middleware",
        file: mw,
        message:
          "PITFALL §1.1: middleware.ts is dead code in Next 16 — rename file to proxy.ts and export `proxy`.",
      });
    }
  }

  // Content patterns across the source tree.
  const files = collectFiles(root);
  for (const file of files) {
    let content: string;
    try {
      content = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const lines = content.split("\n");
    for (const pat of PATTERNS) {
      if (pat.exts && !pat.exts.has(extname(file))) continue;
      for (let i = 0; i < lines.length; i++) {
        // Skip a line that carries the harness's own pitfall-message marker — it appears only in
        // pixel's own source (this scanner's messages), never in a scanned app tree.
        if (lines[i].includes("PITFALL §")) continue;
        if (pat.regex.test(lines[i])) {
          findings.push({
            id: pat.id,
            file,
            line: i + 1,
            message: pat.message,
          });
        }
      }
    }

    // §0 #1 — residual SYNC params/searchParams access (Next 16 made them Promises). We flag a
    // member access or a destructure unless the same name was awaited above it in scope — a
    // heuristic, faithful to the §0 comment that expects "only awaited or destructured-from-await"
    // usages to remain. See hasSyncParams.
    if ([".ts", ".tsx"].includes(extname(file))) {
      for (let i = 0; i < lines.length; i++) {
        if (!hasSyncParams(lines, i)) continue;
        findings.push({
          id: "params-sync",
          file,
          line: i + 1,
          message:
            "PITFALL §1.2: params/searchParams are Promises in Next 16 — `await` them (the sync form was removed, not warned).",
        });
      }
    }
  }

  return findings;
}

// `params.x` / `params?.x` (not a sentence that ends in "params."), or a destructure `const { x } = params;`.
const SYNC_PARAMS = /\b(params|searchParams)\s*\??\.(?=[\w$[])|\}\s*=\s*(?:(?:props|context|ctx)\.)?(params|searchParams)\s*(?:;|$)/g;
// Method calls that only a URLSearchParams has; the page prop was always a plain object.
const URL_SEARCH_PARAMS_CALL = /^(?:get|getAll|has|set|append|delete|toString|entries|keys|values|forEach|sort)\(/;

/** Does line `at` read params/searchParams without an await? */
function hasSyncParams(lines: readonly string[], at: number): boolean {
  const ln = lines[at];
  for (const m of ln.matchAll(SYNC_PARAMS)) {
    const start = m.index ?? 0;
    const name = m[1] ?? m[2];
    const rest = ln.slice(start + m[0].length);
    if (m[1] && /^then\(/.test(rest)) continue; // used as the Promise it is
    if (m[1] === "searchParams" && URL_SEARCH_PARAMS_CALL.test(rest)) continue;
    // `props.params.x` is sync even when a local `params` was awaited (`...params.x` is a spread).
    const onObject = new RegExp(`(?<!\\.)\\.${name}`).test(ln.slice(Math.max(0, start - 2), start + m[0].length));
    if (onObject || !resolvedAbove(lines, at, start, name)) return true;
  }
  return false;
}

/**
 * Before this point, in an enclosing block: is `name` declared from an await, use(), a client hook or `new`,
 * or is it a helper's own typed argument (`list(params: X)`) and so not the page prop?
 */
function resolvedAbove(lines: readonly string[], at: number, col: number, name: string): boolean {
  const decl = new RegExp(
    `\\b(?:const|let|var)\\s+${name}\\b[^=]*=\\s*\\(*\\s*(?:await\\b|new\\b|(?:React\\.)?use(?:Params|SearchParams)?(?:<[^>]*>)?\\()`,
  );
  const arg = new RegExp(`\\(\\s*${name}\\??\\s*:(?!\\s*Promise\\b)`);
  const before = lines[at].slice(0, col);
  if (decl.test(before) || arg.test(before)) return true;
  let depth = 0; // blocks closed minus blocks opened, walking up
  let outer = 0; // the outermost enclosing block reached so far
  for (let i = at - 1; i >= 0; i--) {
    const net = lines[i].split("}").length - lines[i].split("{").length;
    // An argument counts only when its line opens the block we are in, not for a one-line helper.
    if (depth <= outer && (decl.test(lines[i]) || (net < 0 && arg.test(lines[i])))) return true;
    depth += net;
    outer = Math.min(outer, depth);
  }
  return false;
}

/** The pattern ids, exported so the B10 hook can reuse the exact same set. */
export const GREP_SET_RULES = PATTERNS.map((p) => p.id).concat([
  "dead-middleware",
  "params-sync",
]);
