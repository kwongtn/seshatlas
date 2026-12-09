# AGENTS.md

Seshatlas: a local-first divination diary and context engine. It never draws and never predicts.

## Read first
- [docs/AGENT-RULES.md](docs/AGENT-RULES.md): the binding rules for every agent (commit procedure, shared working tree,
  database portability, product rules, owner decisions). Follow it exactly; this file only adds to it.
- [SPEC.md](SPEC.md) and [README.md](README.md) belong to the owner. Never edit or reformat them unless your brief says
  the owner authorised it.
- [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) is the product brief; decisions live in [docs/adr/](docs/adr/).

## Subagents (owner, 2026-12-09)
- **Use subagents to increase parallelism and speed**, and to keep your own context short. Run independent pieces of
  work as concurrent subagents (several Agent calls in one message). Send anything that would flood your context
  (sweeping many files, long logs, full test output) to a subagent and keep only its conclusion.
- **Subagents may call subagents of their own, and those may call theirs, to any depth.** Pass each child the same
  rules: this file and `docs/AGENT-RULES.md`.
- **Accuracy and speed matter, and the usage limit is real** (owner, 2026-12-09; it was hit once with Opus agents running
  in parallel). **Default every subagent to Sonnet, and tell it to use the `advisor` tool** (the stronger reviewer model:
  call it before substantive work, when stuck, and before declaring done). **Use Opus or Fable only for difficult
  work:** design, concurrency or security-sensitive code, and independent review of someone else's work. Haiku for
  collection (searching, reading, inventories, fetching sources, running commands and summarising output; a collector
  reports facts with their source, file and line or URL, and makes no decisions). Run only as many agents at once as
  the work needs. If a usage limit is hit anyway, resume the interrupted agents after it resets, a few at a time.
- **Ask the owner when something is genuinely unsure.** Put the question in chat (`AskUserQuestion`) with context and
  a recommended answer, and keep the unblocked work running meanwhile. Do not ask what a default already settles.
- Give each subagent a self-contained brief: the goal, the files to read, what is already ruled out, and the shape of
  the answer you want back.
- Parallel writers need disjoint paths. A path has one writer at a time; collectors are read-only and put their notes
  in the scratchpad, not the repo. Several agents running the whole test suite at once make timing-sensitive tests
  flake on this Mac: agents run the focused tests of their own area, and the orchestrator runs the full check.
- Do not spawn one for a lookup you can finish in a handful of tool calls.

## Commands
Use `corepack pnpm ...` (pnpm 12 via Corepack), never bare `pnpm`.
- `corepack pnpm check`: schema sync, no-randomness guard, SQL portability guard, Biome, zh-TW i18n, typecheck, tests.
  It must be green for your area before you commit.
- `corepack pnpm test`, `corepack pnpm lint`, `corepack pnpm typecheck`; browser tests: `corepack pnpm e2e`.
- Never run `corepack pnpm format` or `biome --write .`: format only your own paths with
  `corepack pnpm exec biome check --write <paths>`.

## Layout
- `apps/server`: Hono API on SQLite/Drizzle (PostgreSQL 19 as an option, M11). `apps/web`: SvelteKit (static adapter).
- `packages/core`, `packages/packs`, `packages/mcp`, `packages/cli`: domain core, built-in packs, MCP server, `seshatctl`.
- `e2e`: Playwright. `scripts`: repo guards and generators. `deploy`: Dockerfile, compose, Caddy, Kubernetes. `schemas`: generated.

## Gotchas
- New UI strings go into both `en` and `zh-CN`, then run `corepack pnpm i18n:zh-tw`.
- The container runtime is **kiri** (owner, 2026-12-09), not OrbStack: the `docker` CLI talks to it through the `kiri`
  context (already active), `kiri` is its own CLI. Use `docker ...` and `docker compose ...` for `deploy/` checks and
  for PostgreSQL test containers. Do not start or use OrbStack. Leave containers you did not start alone.
- After adding built-in assets (packs, guides), rebuild and boot the Docker image (kiri); the build once missed them.
- Supported versions: only the latest and greatest of everything we add, where possible (owner, 2026-12-09). The one
  PostgreSQL version is **19**; do not write compatibility code for older ones unless something only they can do.
  Check the current version with `npm view <pkg> version` and read the current docs before you add or use a dependency.
- Commit as you go, with explicit paths and the owner's identity, as `docs/AGENT-RULES.md` describes. Never push.
