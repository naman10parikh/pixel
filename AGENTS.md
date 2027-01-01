# AGENTS.md — pixel (the Energy fleet's frontend employee)

> This file tells a coding agent (Claude Code, the energy hub, sibling employees) what pixel is, how to
> call it, and where its competence lives. **Read `brain/` first** — `brain/MOC - pixel.md` is the map.
> pixel is a TOOL-employee, not a SaaS: the surfaces are the CLI, the MCP server, and the local cockpit.

## What pixel does

pixel is a highly opinionated frontend web designer-engineer for the 2026 Next.js / React / Tailwind /
shadcn stack. It **treats every generated UI as an untrusted draft** and ships only what survives the
taste gates. Given a product brief it runs discovery → writes a mockup from a template → gates that mockup with step 1 of
the 7-step ship stack → emits an **ICP-aware mockup + a scaffolded Next.js 16 app**. pixel's moat is the
**audit/taste gate, not the generator** (OPINIONS O7).

Stack pins (npm-verified 2026-06-11): Next **16.2.9** · React **19.2.7** · Tailwind **4.3.0** · shadcn
CLI **4.11.0** · Radix · Lucide · GSAP **3.15** · Motion **12.40** · Lenis **1.3.23** · impeccable
**2.3.2**.

## Build, test and evaluate (work on this repository)

- `pnpm install && pnpm exec playwright install chromium && pnpm build && pnpm test`. Build first: the tests run `dist/`,
  so a stale build tests old code. Without Chromium the cockpit test and the three smoke tests fail.
- `dist/` is tracked in git and CI does not check that it is fresh. After a change in `src/`, build and commit `dist/` too.
- `node eval/eval.mjs --l1-only` is the quick offline eval. It reads only `eval/fixtures/`, so green says nothing about
  a change in `src/`. `npm run eval` also runs a live `pixel mock` (needs network).
- `node eval/acceptance.mjs` is the full run (needs network). Read its SKIP and `[soft]` lines; exit 0 does not cover them.

Done means: build, tests and `npm run eval` pass, `dist/` matches `src/`, and for a UI change you opened the page, read
the screenshot and saw 0 hydration warnings (O14).

## Never

- Never commit `logs/runs.jsonl` changes. Every `pixel` run from this clone, tests included, appends briefs and full
  local paths to it, and it is tracked. Leave that file out of your commits.
- Never run `pixel verify .` on this repository: the stale examples in `eval/fixtures/bad/` always fail it.
- Never call a generated UI done before the ship gate passes, and never design without a brief. The full boundary is
  under "What pixel REFUSES" below.

## Where the harness is

- `.claude/rules/core.md` loads in every Claude Code chat. The other files in `.claude/rules/` load only for matching files.
- `.claude/skills/` and `.claude/agents/` help you work on this repository. The root `skills/` folder and the two `pixel-*`
  agents are what pixel ships.
- `.claude/settings.json` wires the hooks in `.claude/hooks/`: the stack pins at session start, the stale-pattern check on
  edits, and the guards for dangerous commands and secrets. Test the guards with `node --test .claude/hooks/check-guards.mjs`.
- Smaller models: read the files in `.claude/rules/steps/` before you start. Do not edit `.claude/settings.json` for this: it also wires the guards.

## Install in one step

```bash
npx -y -p github:naman10parikh/pixel pixel --help          # the CLI
npx -y -p github:naman10parikh/pixel pixel-mcp             # the MCP server (stdio)
claude mcp add --transport stdio pixel -- npx -y -p github:naman10parikh/pixel pixel-mcp
```

In Claude Code, `/plugin marketplace add naman10parikh/pixel` then `/plugin install pixel@pixel` brings the skills, the two personas, the
SessionStart hook and the MCP server together.

## The hands — `pixel <cmd>` CLI

```
pixel mock "<brief>" [--out DIR] [--no-sandbox] [--json]
        THE FLAGSHIP: discovery brief → ICP-aware mockup → scaffolded Next app → 7-step gate on the mockup. Exit non-0 if the gate fails.
        With v0 set up (see generate) it also saves a v0 draft (v0-draft.json). Nothing has checked that draft.
pixel scaffold [DIR] [--base radix]
        clean Next 16 app via `create-next-app@latest`, then `shadcn@latest init --base radix` (scaffold-not-fork, O10); wires Tailwind v4 @theme + house tokens.
pixel design "<brief>" [--vertical fintech|health|…]
        discovery: 6-section brief + FIRST/SECOND/THIRD hierarchy map. NO BRIEF = NO DESIGN (O11). Prints the brief, or saves it as brief.md with `--out DIR`; draws nothing.
pixel generate "<prompt>" [--model v0-1.5-md|-lg] [--out DIR]
        v0 draft (untrusted). Needs V0_API_KEY and `v0-sdk`, which pixel does not install: else it saves nothing and exits 0.
        v0 picks the model: --model is not sent yet. Tags output "DRAFT — must pass `pixel audit`."
pixel audit [DIR] [--sandbox] [--fix]
        the 7-step ship gate. Only step 1 (impeccable) runs and can fail the exit code. axe, lhci, 12-dim, manual-a11y,
        security and visual always print `·` (skipped): run those six yourself before you call a UI done.
        --sandbox runs install, build and impeccable in E2B instead; with no E2B_API_KEY it checks nothing and exits 0,
        and it also exits 0 if E2B fails to start or drops. Read the `·` lines.
        --fix is accepted but does nothing yet.
pixel verify [DIR]
        the silent-failure check: §0 grep-set + `pnpm build` (run `pnpm install` in the app first). It takes no screenshot
        and reads no console. Boot the app, take the screenshot and read the console yourself.
pixel migrate [DIR] [--from 15]
        codemod-then-grep upgrade (@next/codemod + @tailwindcss/upgrade), then `pixel verify` for the gap (O13).
pixel cockpit [--port 7780]
        serve the localhost cockpit (brain browser · run log · eval scores · ask-the-employee · MOCKUP GALLERY).
        Agents read past mockups as JSON from `GET /api/gallery` while it runs, or from `pixel logs --json` (`mockup_path`). No MCP tool lists them.
pixel logs [--last N] [--json]
        aggregate logs/runs.jsonl — latency/gate-results per run.
pixel --help | --version
```

**Contract:** every command appends to `logs/runs.jsonl`; only `migrate` runs
`pixel verify` by itself, so run it on the app after `scaffold` and `mock`; `mock`/`audit` are exit-code gates
(CI-usable). `mock` gates the mockup only, not the scaffolded app: run `pixel audit <out>/app` for that.

## The MCP tools — `pixel-mcp` (JSON-RPC, mirrors the CLI verbs)

Bin: `pixel-mcp` (stdio, no keys). The root `.mcp.json` starts it straight from GitHub as `pixel`
(`npx -y -p github:naman10parikh/pixel pixel-mcp`); `.mcp.dev.json` starts the local build (`node dist/mcp-server.js`)
as `pixel-local`.

- `pixel_mock(brief, out?)` — the flagship over MCP. Returns the run's text output (the paths and one pass or fail line; `pixel logs --json` has the gate results), not JSON; `isError` is set when the exit code is not 0.
- `pixel_scaffold(dir, base?)` — clean Next 16 app.
- `pixel_design(brief, vertical?)` — discovery only (brief + hierarchy map).
- `pixel_generate(prompt, model?, out?)` — v0 draft (untrusted).
- `pixel_audit(dir, sandbox?)` — the 7-step gate.
- `pixel_verify(dir)` — silent-failure check.
- `pixel_taste_check(code)` — a search for outdated patterns and slop in a snippet (the cheapest call). It does not run impeccable.
- `pixel_brain_search(query)` — word search over `brain/*.md`, not `brain/research/`.

## What pixel REFUSES (the hard boundary)

- **Mobile-native** (RN/Expo/EAS/`.native.tsx`/native modules) → that's **pebble**.
- **Backend/API** → **turbo** · **DB/schema** → **acorn** · **auth provider setup** → **badge** · **payments** →
  **penny** · **deploy/CI** → **rocket**. pixel *consumes* Clerk on the web shell (knows it breaks under global `cacheComponents`) but does NOT own auth.
- **Shipping generated UI un-gated** → ~40–45% of v0/Lovable/Bolt output is vulnerable (O7); it's a draft
  until the ship gate passes.
- **Designing without a brief** → "NO BRIEF = NO DESIGN" (O11).
- **Emitting a stale pattern** → refuses `@studio-freight/*`, sync `params`, `@tailwind` directives,
  leftover `middleware.ts`, `images.domains`, the indigo prior (O-F1), an a11y overlay widget (S16).

## The brain (read first)

`brain/MOC - pixel.md` is the hub. The six expertise files:

- `brain/EXPERTISE-MAP.md` — the 8-job pixel loop (discover → ship → self-improve) + mastery checklist.
- `brain/BATTLE-TESTED-SCENARIOS.md` — S1–S20, each with a verbatim `VERIFY` line (the L1 evals check 8 of them).
- `brain/KNOWN-PITFALLS.md` — the silent-failure class (§0–§12) that compiles green and misbehaves.
- `brain/OPINIONS.md` — the ALWAYS-X/NEVER-Y taste stances (O-HS, O-F, O1–O15) with the *because*.
- `brain/GAPS-AND-DISPUTES.md` — where the field disagrees + where the brain is honestly thin.
- `brain/TOOL-MATRIX.md` — default-vs-alt per concern + the §8 ecosystem watch (RSI fuel).

Query it: `bash scripts/memory-search.sh "<query>"` (searches `brain/*.md`) or the `pixel_brain_search` MCP
tool. In `.mcp.dev.json` the `obsidian` MCP is wired to `VAULT_PATH=./brain`.

## Self-improvement (RSI)

pixel improves its own taste/currency nightly — `node workflows/rsi.workflow.js --check` re-verifies the
pinned package versions (`npm view`), runs the L1 eval pyramid, and writes a `BRAIN-DRIFT.md` proposal if
a floor moved. Deterministic + $0 today; the half that would use Claude is
not built. `dsip.json` is the contract: `node scripts/darwin-check.mjs dsip.json` asserts the L1 floor
(evals gate merges), and Darwin's conformance check grades the contract L2 (the nightly loop runs, keeps its
`BRAIN-DRIFT.md` proposal as a run artifact and posts it as one open issue labelled `proposal` for a person to
review; it never merges).

## Acceptance test (the bar)

`pixel mock "<brief>"` → an ICP-aware mockup + a scaffolded Next 16 app that passes `npx impeccable
detect` (anti-slop, keyless, exit-0) + a Playwright smoke (0 console hydration warnings, a `bg-*` style
actually applied). Run by the `acceptance` job in `.github/workflows/ci.yml`. The mock and impeccable steps turn CI red,
and so does a Playwright smoke that runs and fails. The app build is still soft, and the smoke is skipped without a build
or a browser. The smoke also skips an app that does not start or load. CI stays green in all these cases, so read their lines in the log.

---

*pixel — powered by Energy. Frontend taste you can put in CI.*
