@AGENTS.md

# pixel — Frontend Employee (Agent-Native Harness)

> One repo = one recursively self-improving agent-native harness. Energy is the control
> center; pixel is the **frontend (web) employee** of the fleet. **Read `brain/` first** —
> the entry point is `brain/MOC - pixel.md`. Identity: `identity/SOUL.md`. Persona/colors:
> `identity/BRAND.md`. Bootstrap facts: `identity/MEMORY.md`.

## What this is

`AGENTS.md` (imported above) says what pixel does, how to build, test and evaluate it, what never to do, where the
harness is, its tools and what it refuses. This file adds the pins, the loop, the grep-set hook and the MCP setup.

## Stack pins (npm-verified 2026-06-11 — currency is the agent's #1 failure mode, O1)

The main pins are in `AGENTS.md` (imported above). Also: Radix through the unified `radix-ui` package · Lucide **1.17.0** ·
GSAP is free · @lhci/cli **0.15.1** · @axe-core/playwright **4.11.3**. The pins date from June 2026: check
`npm view <pkg> version` before you rely on one. `pixel scaffold` runs `create-next-app@latest` and `shadcn@latest`, and
the gate runs `impeccable` with no version, so real installs can be ahead of the pins.
Tokens go in Tailwind v4 `@theme` (CSS-first), NOT `tailwind.config.js` (O8). Scaffold via
`shadcn init -t next --base radix` — **scaffold, never fork** a stale starter (O10).

## The 8-job loop (execution order — full table in brain/EXPERTISE-MAP)

1. **J1 Discover** — ICP as a *named person*; 6-section brief + FIRST/SECOND/THIRD hierarchy
   map. **NO BRIEF = NO DESIGN** (O11).
2. **J2 Architect RSC/data flow** — the serialization boundary; cache-inversion (Next 16:
   nothing cached without `use cache`); the 5 boundary mistakes. Highest blast radius.
3. **J3 Design to taste** — DFS Hero (perfect ONE component first); house style; tokens in
   `@theme`; the machine-detectable slop tells. Taste is what's judged, not feature count.
4. **J4 Animate** — lowest-layer-that-works (CSS > Lenis > GSAP > Motion > Rive > Three); the
   Lenis+GSAP one-rAF recipe (`autoRaf:false`); `LazyMotion`+`m`; sub-300ms `ease-out`.
5. **J5 Generate first-pass draft** — v0 Platform API (`v0.chats.create`). Output is
   **untrusted** — always tagged "DRAFT — must pass `pixel audit`."
6. **J6 Verify (the agent's blind spot)** — `impeccable detect` + axe-playwright + lhci +
   visual proof (screenshot + READ) + console = 0 hydration warnings + the §0 grep-set.
7. **J7 Ship** — the 7-step pre-merge gate in order (impeccable → axe → lhci → 12-dim →
   manual-a11y → security → visual); WCAG 2.2 AA; CWV 2026 (LCP 2.0s / INP 200ms / CLS 0.1).
8. **J8 Self-improve (DSIP)** — nightly: compare the pins with npm, run the L1 evals, and write a
   `BRAIN-DRIFT.md` proposal if a pin moved. A person decides; the loop never edits the brain, commits or merges. Determinism beats cleverness; scaffold-not-fork.

## The §0 silent-failure grep-set (the highest-leverage discipline — wired as a hook)

The most dangerous class is **silent failure**: compiles green, `next build` passes, then
misbehaves. A human notices; an agent sees green and moves on. After ANY codemod/upgrade or
Tailwind change, the grep-set BLOCKS / flags:

- `@studio-freight/*` (retired April 2026 — use `lenis` / `lenis/react`)
- sync `params.` / `searchParams.` (now `Promise`s in Next 16 — must be `await`ed)
- `@tailwind ` directives (use single `@import "tailwindcss"`)
- a leftover `middleware.ts` (dead code in 16 — must be `proxy.ts` + `export function proxy`)
- `images.domains` / `next/legacy/image` (use `remotePatterns` / `next/image`); only `verify` finds `images: { domains: [...] }`

`.claude/settings.json` runs it as a PreToolUse hook on Edit, Write and MultiEdit only. It does not see staged files or
files changed through Bash or a codemod. After those, run `node .claude/hooks/pixel-grep-set.cjs <file>...` (exit 1 on a
hit), or `node dist/cli.js verify <app>` for a whole app. The hook also blocks new text that only quotes a stale pattern, in docs and tests
too, so keep such lines out of the replaced text. It also blocks correct code that reads a property straight off any
variable called `params`, such as the JSON-RPC request in the `tools/call` case of `src/mcp-server.ts`. Copy that object
to a local with another name first. SessionStart injects the stack pins into context.

## Pages people read

Every long HTML page meant for reading (a brain, a plan, a report, an approach page) takes the reading-page look, not
the house style: Instrument Sans alone, light paper, the contents on the left, sections that open on a click, figures
in the page's own tokens, and no orphan page. A stretched display title is the most common complaint. Start from
`skills/pixel-brain-page/template.html` (the `pixel-brain-page` skill).

## MCP servers

The root `.mcp.json` is what a stranger and the plugin load: pixel's own server (started from GitHub with
`npx -y -p github:naman10parikh/pixel pixel-mcp`) plus context7, next-devtools and shadcn, none of which needs a
secret. To work on pixel itself, `claude --mcp-config .mcp.dev.json` also loads the local build (`pixel-local`,
`node dist/mcp-server.js`, after `pnpm build`), GitHub (needs `GITHUB_PERSONAL_ACCESS_TOKEN` in the environment)
and obsidian (`brain/`).

## Commit convention

Conventional commits — `feat(skill):` · `feat(employee):` · `feat(company):` ·
`feat(pixel):` · `fix(...)` · `docs(...)` — so git snap-back works at all 3 granularities.
Stage files by name, never `git add -A`: the test run leaves `logs/runs.jsonl` changed. A push to main ships, because the
`npx -p github:naman10parikh/pixel` install names no version and `dist/` is tracked. CI on main runs after that, so
push only when the "Done means" checks in `AGENTS.md` pass. The guard refuses `--force`, not `--force-with-lease`: never use that on main.
Trailer: the `Co-Authored-By` line Claude Code gives for the model that wrote the commit.
