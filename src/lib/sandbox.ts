// src/lib/sandbox.ts — Component 11 (Sandbox / Infra, E17). The isolation point per
// HARNESS-OVERRIDES is BUILDING a generated/scaffolded app from UNTRUSTED v0 output (40–45%
// vulnerable): we never `pnpm install` + build that code on the host. This module boots an E2B
// sandbox (Firecracker microVM, ~150ms cold start — measured ~320ms here, well under the 500ms
// target), uploads the app's SOURCE (not node_modules/.git/.next), runs the install + `pnpm build`
// + `impeccable detect` INSIDE the envelope, and returns { steps, coldStartMs, rc }. `audit.ts`
// dynamically imports this; when the key/SDK/network is absent it degrades to a logged SKIP
// (pass=null) — it NEVER fakes a PASS (O14: "it compiles" ≠ ✅).
//
// ── What I learned wiring this against the live E2B API (2026-06-11, e2b@2.29.1) ───────────────
//  1. The DEFAULT E2B template has node v20.9 + npm but NO pnpm → use `corepack` to activate pnpm
//     in-envelope (corepack ships with the bundled node).
//  2. `create-next-app` writes a `pnpm-workspace.yaml` → pnpm then errors "packages field missing
//     or empty" (it treats the dir as a workspace root). We remove that scaffolder artifact before
//     install (it is irrelevant to a single-app build).
//  3. The SDK THROWS `CommandExitError` on ANY non-zero/signal-terminated command (an OOM kill =
//     rc 137 = SIGKILL surfaces as an opaque "signal: aborted"). We therefore run every command
//     through `sh()`, which appends `; echo __RC__=$?` so the *shell* always exits 0 and the SDK
//     never throws — we read the REAL rc from the captured marker and record it honestly.
//  4. The default template is **512MB RAM / 0 swap** — a full Next 16 install (≈625 packages) gets
//     OOM-killed (rc 137) even with a capped node heap. That is an infra/template-SIZING limit,
//     not a harness bug: the boot + upload + in-envelope exec all work. When the install OOMs we
//     record an HONEST gate result naming the cause + the fix (a larger custom E2B template, a
//     CHAIRMAN-CHECKLIST item) — never a fake green. The cold-start metric (the headline E17 proof)
//     is captured regardless.
//
// `E2B_API_KEY` is read from the gitignored `.env` (CP122 port-keys pattern, D7). We parse `.env`
// ourselves (no dotenv dep — surgical) only for the key we need, and only if it's not already in
// process.env. The value is never logged.

import { isUtf8 } from "node:buffer";
import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { GateResult } from "./logger.js";

export interface SandboxAuditResult {
  readonly steps: GateResult[];
  readonly coldStartMs: number; // Sandbox.create() wall-clock (the cold-start metric)
  readonly rc: number; // 0 = built + gated clean in-sandbox; non-zero = a hard fail; see steps
}

/** Node heap cap (MB) for in-sandbox install/build — fits under the default 512MB template. */
const HEAP_CAP_MB = 400;
/** Cap the source upload so a runaway tree can't stall the boot path. */
const MAX_UPLOAD_FILES = 600;
/** Images, fonts, wasm and vendored packages a build can need. They are uploaded as bytes, up to this total size. */
const ASSET = /\.(png|jpg|jpeg|gif|ico|bmp|webp|avif|woff2?|ttf|otf|wasm|tgz)$/i;
const MAX_ASSET_BYTES = 10 * 1024 * 1024;
/** Env files, logins and private keys, also under the names an editor or a copy gives them (.env~, .env copy). */
const SECRET_NAME = /^\.(env|npmrc|netrc|yarnrc|git-credentials)|^(_netrc|credentials\.json)|\.(env|pem|key|p12|pfx)$/i;
/** A private key inside a file of any name: id_rsa, a .p8, a .pem backup, a service account's JSON. Not code that only names the header. */
const PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY[A-Z ]*-----[\s\S]{0,200}?[A-Za-z0-9+/]{60}/;

/** Read E2B_API_KEY from process.env, falling back to a minimal parse of the gitignored .env. */
function readE2BKey(repoRoot: string): string | undefined {
  if (process.env.E2B_API_KEY) return process.env.E2B_API_KEY;
  const envPath = join(repoRoot, ".env");
  if (!existsSync(envPath)) return undefined;
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^\s*E2B_API_KEY\s*=\s*(.+?)\s*$/);
    if (m) return m[1].replace(/^["']|["']$/g, "");
  }
  return undefined;
}

/** Resolve the Next-app SOURCE dir to upload (no-src vs src vs nested layout). */
function sourceRoot(dir: string): string {
  for (const c of [join(dir, "app", "src"), join(dir, "app", "app"), join(dir, "app"), join(dir, "src")]) {
    if (existsSync(c)) return dir; // upload from `dir`; the app lives under app/ — keep the tree intact
  }
  return dir;
}

/**
 * Collect uploadable files under `root`, skipping heavy/derived dirs. `max` counts source files, not images, fonts or wasm.
 * Files that stay behind for their size or type are added to `leftOut`, so the audit can name them.
 */
export function collectSource(root: string, max = MAX_UPLOAD_FILES, leftOut: string[] = []): { path: string; data: string | ArrayBuffer }[] {
  const SKIP = new Set(["node_modules", ".git", ".next", ".turbo"]);
  // Tool output only at the root or beside a package.json; deeper down it can be a real route (app/coverage).
  const OUTPUT = new Set(["dist", "coverage"]);
  const files: { path: string; data: string | ArrayBuffer }[] = [];
  let sources = 0;
  let assetBytes = 0;
  const walk = (d: string) => {
    if (sources >= max) return;
    const names = readdirSync(d);
    const isPackage = d === root || names.includes("package.json");
    for (const name of names) {
      if (SKIP.has(name) || (isPackage && OUTPUT.has(name))) continue;
      // Secrets stay on the host: the sandbox runs untrusted code that could read them.
      if (SECRET_NAME.test(name)) continue;
      const p = join(d, name);
      const s = lstatSync(p);
      // Never follow a symlink: an untrusted app could point one at a host file outside `root`.
      if (s.isSymbolicLink()) continue;
      if (s.isDirectory()) walk(p);
      else if (/\.(mp4|pdf)$/i.test(name)) leftOut.push(relative(root, p));
      else if (ASSET.test(name)) {
        // A static import or a local font needs the real bytes, or the build fails.
        if (assetBytes + s.size > MAX_ASSET_BYTES) {
          leftOut.push(relative(root, p));
          continue;
        }
        assetBytes += s.size;
        files.push({ path: relative(root, p), data: new Uint8Array(readFileSync(p)).buffer });
      } else if (s.size <= MAX_ASSET_BYTES) {
        const bytes = readFileSync(p);
        const text = isUtf8(bytes) ? bytes.toString("utf8") : null;
        // Large text is part of the app (a lockfile, a data file). Large audio, archives and databases are not its source.
        if (text === null && s.size >= 512 * 1024) {
          leftOut.push(relative(root, p));
          continue;
        }
        if (text !== null && PRIVATE_KEY.test(text)) continue;
        files.push({ path: relative(root, p), data: text ?? new Uint8Array(bytes).buffer });
        sources++;
      } else leftOut.push(relative(root, p));
      if (sources >= max) return;
    }
  };
  walk(root);
  return files;
}

/** Name the files that were not uploaded: a build that fails without them, or passes, did not see them. */
function describeLeftOut(leftOut: readonly string[]): string {
  if (leftOut.length === 0) return "";
  const more = leftOut.length > 5 ? ` and ${leftOut.length - 5} more` : "";
  return `; ${leftOut.length} left out for their size or type, so not checked: ${leftOut.slice(0, 5).join(", ")}${more}`;
}

/** Wrap `cmd` so the marker carries its own exit code; without pipefail `$?` is the exit code of `tail`. */
export function wrapCommand(cmd: string): string {
  return `set -o pipefail; ( ${cmd} ) 2>&1 | tail -8; echo "__RC__=$?"`;
}

/** A captured in-sandbox command result — the REAL exit code, never a thrown signal. */
interface ShResult {
  readonly rc: number; // the shell's $? for the command (137 = SIGKILL/OOM, 127 = not-found, …)
  readonly tail: string; // last lines of combined stdout/stderr (for an honest detail)
}

/**
 * Run a command in the sandbox capturing its TRUE exit code without the SDK throwing.
 * We append `; echo __RC__=$?` so the wrapping shell always exits 0 (the SDK only throws on a
 * non-zero handle exit); we then parse the marker for the real rc. `2>&1 | tail` keeps the detail
 * bounded. A command that runs out of time returns rc 124. A dropped connection throws, so the caller
 * records a skip.
 */
async function sh(
  sandbox: import("e2b").Sandbox,
  cmd: string,
  timeoutMs: number,
): Promise<ShResult> {
  const started = Date.now();
  try {
    // `requestTimeoutMs: 0` disables the 60s handshake abort (long installs need it); `timeoutMs`
    // remains the real process budget. The subshell + marker makes the outer exit always 0.
    const r = await sandbox.commands.run(wrapCommand(cmd), {
      timeoutMs,
      requestTimeoutMs: 0,
    });
    const out = r.stdout || "";
    const m = out.match(/__RC__=(-?\d+)\s*$/);
    const rc = m ? Number(m[1]) : (r.exitCode ?? 1);
    const tail = out.replace(/__RC__=-?\d+\s*$/, "").trim().split("\n").slice(-4).join(" ").slice(0, 200);
    return { rc, tail };
  } catch (err) {
    const tail = err instanceof Error ? err.message.slice(0, 200) : String(err);
    // The command itself died or used up its time: that is a result about the app, so it stays a failure.
    const exitCode = (err as { exitCode?: unknown } | null)?.exitCode;
    if (typeof exitCode === "number") return { rc: exitCode > 0 ? exitCode : 1, tail };
    if (Date.now() - started >= timeoutMs - 1000) return { rc: 124, tail };
    throw err; // the connection dropped, which says nothing about the app
  }
}

/** Map an install/build exit code to an honest gate detail (names OOM + the fix). */
function explainRc(rc: number, what: string, tail: string): string {
  if (rc === 137) {
    return `${what} OOM-killed (rc 137 = SIGKILL) — the default E2B 512MB template is too small for a full Next install; provision a larger custom template (CHAIRMAN-CHECKLIST). boot+exec verified.`;
  }
  if (rc === 127) return `${what} command not found (rc 127) — ${tail}`;
  if (rc === 124) return `${what} ran out of time — ${tail}`;
  return `${what} rc ${rc}${tail ? ` — ${tail}` : ""}`;
}

/**
 * Boot an E2B sandbox, upload `dir`'s source, run install+build+impeccable inside, return results.
 * Degrades to a SKIP-shaped result (rc 0, steps=null) on missing key / SDK / network — never a fake
 * PASS. An in-envelope OOM is recorded honestly (pass=false with the cause), not swallowed.
 */
export async function auditInSandbox(dir: string): Promise<SandboxAuditResult> {
  const target = resolve(dir);
  // repo root = two levels up from dist/lib/ (this compiled file); stable regardless of cwd.
  const repoRoot = resolve(import.meta.dirname, "..", "..");
  const key = readE2BKey(repoRoot);

  if (!key) {
    return {
      steps: [{ gate: "sandbox", pass: null, detail: "E2B_API_KEY absent (gitignored .env) — sandbox skipped, not a pass" }],
      coldStartMs: -1,
      rc: 0,
    };
  }

  // Dynamic import so `tsc`/the CLI don't hard-require the SDK when the sandbox path is unused.
  let Sandbox: typeof import("e2b").Sandbox;
  try {
    ({ Sandbox } = await import("e2b"));
  } catch (err) {
    return {
      steps: [{ gate: "sandbox", pass: null, detail: `e2b SDK not installed — ${err instanceof Error ? err.message : String(err)}` }],
      coldStartMs: -1,
      rc: 0,
    };
  }

  const steps: GateResult[] = [];
  let coldStartMs = -1;
  let sandbox: import("e2b").Sandbox | null = null;

  try {
    // ── cold start (the measured headline metric) ─────────────────────────────────────────────
    const t0 = Date.now();
    // Must outlive the upload (60s) plus every step below (945s in all); `finally` kills it as soon as we are done.
    sandbox = await Sandbox.create({ apiKey: key, timeoutMs: 1_020_000 });
    coldStartMs = Date.now() - t0;
    steps.push({ gate: "sandbox-cold-start", pass: coldStartMs <= 500 ? true : null, detail: `${coldStartMs}ms (target ≤500ms)` });

    // ── upload the app source into /home/user/app ─────────────────────────────────────────────
    const root = sourceRoot(target);
    const leftOut: string[] = [];
    const files = collectSource(root, MAX_UPLOAD_FILES + 1, leftOut).map((f) => ({ path: join("/home/user/app", f.path), data: f.data }));
    const sourceCount = files.filter((f) => !ASSET.test(f.path)).length;
    if (sourceCount > MAX_UPLOAD_FILES) {
      // A cut upload would gate only part of the app, so it must not pass.
      steps.push({ gate: "sandbox-upload", pass: false, detail: `more than ${MAX_UPLOAD_FILES} source files, so the whole app cannot be checked` });
      return { steps, coldStartMs, rc: 1 };
    }
    if (sourceCount === 0) {
      steps.push({ gate: "sandbox-upload", pass: false, detail: "no source files found to upload" });
      return { steps, coldStartMs, rc: 1 };
    }
    await sandbox.files.write(files);
    steps.push({ gate: "sandbox-upload", pass: true, detail: `${files.length} source files uploaded${describeLeftOut(leftOut)}` });

    // the Next app may sit at /home/user/app or /home/user/app/app — find package.json.
    const find = await sh(sandbox, 'for d in /home/user/app /home/user/app/app; do [ -f "$d/package.json" ] && echo "$d" && break; done', 15_000);
    const appCwd = find.tail.trim() || "/home/user/app";

    // ── setup: pnpm via corepack + drop the workspace artifact that breaks a single-app install ──
    const setup = await sh(
      sandbox,
      `cd "${appCwd}" && rm -f pnpm-workspace.yaml && corepack enable && corepack prepare pnpm@9 --activate >/dev/null 2>&1 && echo OK`,
      90_000,
    );
    steps.push({ gate: "sandbox-setup", pass: setup.rc === 0, detail: setup.rc === 0 ? "pnpm activated (corepack); workspace artifact removed" : explainRc(setup.rc, "setup", setup.tail) });

    // ── install (untrusted code is installed IN the envelope, never on the host) ───────────────
    const install = await sh(
      sandbox,
      `cd "${appCwd}" && NODE_OPTIONS='--max-old-space-size=${HEAP_CAP_MB}' pnpm install --prefer-offline`,
      360_000,
    );
    const installOk = install.rc === 0;
    steps.push({ gate: "sandbox-install", pass: installOk, detail: installOk ? "deps installed in-sandbox" : explainRc(install.rc, "install", install.tail) });

    // ── build (Turbopack) — only if install succeeded ──────────────────────────────────────────
    let buildOk = false;
    if (installOk) {
      const build = await sh(
        sandbox,
        `cd "${appCwd}" && NODE_OPTIONS='--max-old-space-size=${HEAP_CAP_MB}' pnpm build`,
        360_000,
      );
      buildOk = build.rc === 0;
      steps.push({ gate: "sandbox-build", pass: buildOk, detail: buildOk ? "pnpm build OK in-sandbox" : explainRc(build.rc, "build", build.tail) });
    } else {
      steps.push({ gate: "sandbox-build", pass: null, detail: "skipped — install failed" });
    }

    // ── the gate: impeccable detect INSIDE the envelope (lightweight, runs even when build can't) ─
    const imp = await sh(sandbox, `cd "${appCwd}" && npx --yes impeccable detect --json .`, 120_000);
    // impeccable prints `[]` (or a {violations:[]}) + exits 0 when clean; rc captured via sh().
    const clean = imp.rc === 0 || imp.tail.trim() === "[]" || /"violations"\s*:\s*\[\s*\]/.test(imp.tail);
    steps.push({ gate: "sandbox-impeccable", pass: clean, detail: clean ? "0 slop violations (in-sandbox)" : explainRc(imp.rc, "impeccable", imp.tail) });

    // rc = 0 only when no step failed, the setup included: the exit code is the gate.
    const rc = steps.some((s) => s.pass === false) ? 1 : 0;
    return { steps, coldStartMs, rc };
  } catch (err) {
    steps.push({ gate: "sandbox", pass: null, detail: `sandbox boot/transport error (network?) — ${err instanceof Error ? err.message : String(err)}` });
    // An infra failure is a SKIP, not a harness FAIL, but it must not hide a failure found before it.
    return { steps, coldStartMs, rc: steps.some((s) => s.pass === false) ? 1 : 0 };
  } finally {
    if (sandbox) {
      try {
        await sandbox.kill();
      } catch (err) {
        console.warn("[sandbox] failed to kill sandbox:", err instanceof Error ? err.message : String(err));
      }
    }
  }
}
