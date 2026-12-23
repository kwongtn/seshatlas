# Tier 4 brief (common): M11.2 to M11.5, the rest of Optional PostgreSQL

Today is 2026-12-10. The owner said: "Please proceed with Tier 4, use as many subagents as possible to increase parallelism." Read this file
completely, then your own task file `T4-<id>.md` in the same folder, then `common-rules.md` in the same folder (commit identity, privacy,
containers). All three bind you. Accuracy matters more than speed. Several tracks run at once on one machine: stay in your lane.

## Where you work
- Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-t4` (main at 7745fa28 plus these briefs). NOT the owner's tree
  `/Users/kwongtn/seshatlas` (read only, never edit there). Other agents edit other paths of the same clone at the same time: touch only the paths
  your task file says you own. If a correct change needs a file you do not own, do not edit it: describe the change in your notes and in your report
  (or `SendMessage` to `main` when it blocks you).
- Model and advisor (`AGENTS.md` "Subagents"): you run on the model your task file names. Use the `advisor` tool at most three times: after you have
  read the code and before you change anything, before you declare done, and once more only if you are stuck.
- Usage limit: the owner's five-hour window resets within the hour. If you see an API 429, stop and report what is committed; do not retry in a loop.
  The orchestrator resumes you after the reset.
- You may start read-only helper agents (searching, running commands, summarising output) if that saves your own context. Never a second writer on your paths.
- Never run the full `corepack pnpm check`, never the whole server suite, never `corepack pnpm test:pg` (the orchestrator does). You run focused tests of your own paths with ONE worker
  (many agents share a ten-core Mac; timing-sensitive tests flake under load, so rerun a red timing test alone before believing it, and never loosen a timeout to pass):
  - SQLite: `cd <clone>/apps/server && corepack pnpm exec vitest run --project server --maxWorkers=1 <paths>`
  - PostgreSQL: `cd <clone>/apps/server && SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url) SESHATLAS_TEST_DB_PREFIX=<your prefix>_ corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=1 <paths>`

## What is on main (Tiers 1 to 3), and what is missing
- Read `docs/handoffs/m11-status.md` ("Paused after Tier 3" and the Tracks table), `docs/handoffs/m11-stage3-backlog.md` section 6 (what is open) and `docs/handoffs/m11-pg-triage.md` section 10.
- The async `Db` facade (ADR-0138, ADR-0149 `db.tx(fn, { readOnly, lock })`), boot wiring and guards (ADR-0148, `db/open.ts`, `db/boot-pg.ts`, `db/storage-guards.ts`), the `server-pg` test project
  (`apps/server/vitest.pg.config.ts`, harness in `apps/server/src/test/`), dbtool on both backends (ADR-0145, `apps/server/src/dbtool/`), portable fragments (`db/fragments.ts`), the jsonb
  hygiene (codec, `wellFormed`), `seshatctl` on PostgreSQL data folders (`docs/handoffs/m11-cli-matrix.md`), the search fold (ADR-0140, `packages/core/src/search/fold.ts`).
- **THE GAP that M11.2 closes:** PostgreSQL has no search tables. On a real database every save of a reading, an interpretation or a person answers 500 (`relation "readings_fts" does not exist`) and every
  text search answers 500 (`MATCH`). The `server-pg` project hides the writes behind two stand-in tables of the SQLite names (`SEARCH_STAND_IN` in `apps/server/src/test/pg-scratch.ts`). Track S1 replaces
  them with the real tables from ADR-0140 (`readings_search`, `entities_search`) and deletes the stand-ins; until its milestone lands, PG tests of other tracks that save a reading run on the stand-ins.
- ADR numbers (next free is 0150; use only yours): S1 0150, C1 0151, C2 0152, H1a 0153, H1b 0154, H2 0155 (or an amendment of ADR-0149), H4 0156, H5 0157, E1, H3, S2, S3 and D1 none.
- Guards in `corepack pnpm check` (run the ones that apply before every commit): `node scripts/check-async-misuse.mjs`, `check-db-access.mjs`, `check-user-scope.mjs`, `check-sql-portability.mjs`,
  `check-no-randomness.mjs` (P1), `node scripts/db-generate.mjs --check`, `node scripts/extract-schemas.mjs --check`; Biome on your own files: `corepack pnpm exec biome check --write <your .ts/.mjs/.json files>`
  (never over `*.md` or `*.yaml`, never `corepack pnpm format`); `cd apps/server && corepack pnpm exec tsc --noEmit -p .` (and `packages/cli`, `apps/web` if you touched them).

## PostgreSQL for your work
- Version 19 only (image `postgres:19`), runtime kiri (the `docker` CLI is on the `kiri` context). Shared container `seshatlas-pg-test` on 127.0.0.1:55433 (`corepack pnpm pg:up`, `corepack pnpm --silent pg:url`, superuser
  `seshatlas`, builtin `C.UTF-8`, tmpfs). NEVER `pg:reset`, NEVER `pg:down`, never stop it. Scratch databases only, named with your prefix (task file), dropped when you finish; never use the `postgres` database for data.
- A test that stops PostgreSQL, ends other sessions' backends or needs TLS/roles needs a container of YOUR OWN (name and port in your task file, `127.0.0.1` only, `postgres:19`, no tmpfs when it must
  survive a stop; recipe in `docs/handoffs/m11-boot.md`), removed with `docker rm -f -v <name>` when you finish. Do not touch containers you did not start.
- Facts: `docs/handoffs/m11-pg19-facts.md`, `docs/handoffs/m11-contracts.md` 9.2 (raw SQL differs), `docs/handoffs/m11-pg-tooling.md`. `row()` reads the whole result on PostgreSQL: a query that can match many rows needs `.limit(1)`.
- Docker image smokes: the orchestrator runs them. You may build and run your own image only if your task file says so.

## Couplings and files that are not yours
- `scripts/mutation-user-scope.mjs` holds text anchors into production code; do not edit it. If a change moves a matched line, report the anchor id.
- `mcp/architecture.test.ts` (P10) pins the MCP tools to one write; never weaken it. P7 (user scope) and P10 (accepted, non-deleted interpretation text only) bind every search change.
- Never edit `SPEC.md`, `README.md`, `AGENTS.md`, `docs/AGENT-RULES.md`. New UI strings go into BOTH `en` and `zh-CN`, then `corepack pnpm i18n:zh-tw`.
- Privacy: nothing the person wrote (names, text, tokens, passphrases, cookies, connection passwords) reaches a log line, an error message or a test title.
- "Found, not fixed": anything wrong you notice outside your task goes under that heading in your notes. Do not fix it.

## Commit procedure (also `common-rules.md`)
One commit per coherent piece, explicit paths, two steps: `git add -- <paths>` then `git commit -m "..." -- <same paths>`, with
`GIT_AUTHOR_NAME="Kwong Tung Nan" GIT_AUTHOR_EMAIL="tungnan5636@gmail.com" GIT_COMMITTER_NAME="Kwong Tung Nan" GIT_COMMITTER_EMAIL="tungnan5636@gmail.com"` in the environment, and the trailer
`Co-Authored-By: <your model name> <noreply@anthropic.com>` (Claude Sonnet 5.5 or Claude Opus 5.5). If `.git/index.lock` exists, wait and retry. Never `git add -A`/`.`/`-u`, `--amend`, `--no-verify`, reset,
stash, checkout, clean, rebase; never push. Commit before you report: uncommitted work is lost work.

## Notes and final message
- Notes file `docs/handoffs/m11-notes/t4-<id>.md` (path in your task file), committed with your last commit (plain Markdown): what you built (paths), decisions with reasons, evidence (commands and what
  they showed, counts), `## Found, not fixed`, `## Not checked`, `## Files changed`, `## Commits`.
- Final message (at most 300 words): the notes path, what exists, focused test counts (SQLite and PostgreSQL where it applies), anchors or P10 couplings, what you could not settle or need from the owner,
  what you did not check, the commands to re-run your proof.
- Milestone messages (only where your task file names one): one short `SendMessage` to `main` the moment the named condition holds, then keep working.
