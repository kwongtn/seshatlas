# Tier 3 brief (common): the PostgreSQL side of M11 (boot wiring, the PostgreSQL test project, dbtool on PostgreSQL)

Today is 2026-12-09. Read this file completely, then your own task file `T3-<id>.md` in the same folder, then `common-rules.md` in the
same folder (commit identity, privacy, containers). All three bind you. Where `common-rules.md` or an older brief names a path under
`/private/tmp/.../scratchpad/m11/` it is session scratch space from the earlier waves: use it when it still exists, otherwise derive the fact from the code.
Accuracy matters more than speed. The owner's usage limit is real: stay in your lane, do not wander, do not start subagents of your own.

## Where you work
- Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-t3` (main at cb013e2 plus these briefs). NOT the owner's tree
  `/Users/kwongtn/seshatlas` (read only, never edit there). Other agents edit other paths of the same clone at the same time: touch only the paths
  your task file says you own. If a correct change needs a file you do not own, do not edit it: describe the change in your notes and in your report.
  (`common-rules.md` says "shared working tree /Users/kwongtn/seshatlas": for you the shared tree is the clone above.)
- Model and advisor (owner policy, `AGENTS.md` "Subagents"): you run on the model your task file names. Use the `advisor` tool at most three
  times: after you have read the code and before you change anything, before you declare done, and once more only if you are stuck.
  If you see an API 429 (usage limit), stop and report; do not retry in a loop.
- Budget: the task file names a size. If the work turns out much bigger than described, finish what is coherent, commit it, and report the rest.
- Never run the full `corepack pnpm check`. Never run the whole server test suite on SQLite. Only the N3 task runs the whole suite on PostgreSQL
  (with `--maxWorkers=40%`, after looking at `uptime`). Everyone else runs the focused tests of their own paths:
  `cd <clone>/apps/server && corepack pnpm exec vitest run --project server --maxWorkers=2 <paths>`.

## What is already on main (do not redo it)
- The async `Db` facade (ADR-0138, `docs/handoffs/m11-contracts.md`; the code wins where they differ): `apps/server/src/db/{exec,facade,mutex,sqlite,pg}.ts`,
  `openSqliteDb`, `openPgDb(config, opts)`, `migratePg` (ADR-0143, `docs/handoffs/m11-pg-migrate.md`), `SERVER_LOCK_KEY` and `MIGRATE_LOCK_KEY` (`db/pg-locks.ts`),
  the backend switch (ADR-0146: `db/backend.ts`, the generated `db/schema.ts`; the environment variable `SESHATLAS_DATABASE_URL` set when a module graph
  loads selects the PostgreSQL table objects), `Config.database` and `storageSummary()` (`config.ts`), the schema twin (ADR-0139), the search fold (ADR-0140).
- Tiers 1 and 2: the whole server and its tests use the facade (no `$client`, no `.prepare(` outside `db/` and the files marked `// sqlite-only:`),
  every check-then-write flow is one statement or one `db.tx` with a parallel-claim test (rule: ADR-0147, notes in `docs/handoffs/m11-stage3-backlog.md` and
  `docs/handoffs/m11-notes/`). Tests carry `// sqlite-only: <reason>` in their first lines when they cannot run on PostgreSQL (93 files today, almost all
  "raw SQLite handle (sqliteClient)"); a test without the marker is a claim that it is portable.
- Guards in `corepack pnpm check`: `scripts/check-async-misuse.mjs`, `check-db-access.mjs` (ADAPTERS: `db/**` may do anything, `dbtool/**` may import both
  schemas and drivers, `context.ts` may open the database), `check-user-scope.mjs`, `check-sql-portability.mjs` (+ `scripts/sql-portability-baseline.json`),
  `check-no-randomness.mjs` (P1: no randomness in domain code; test infrastructure may use the process id and the clock for a name, never `Math.random`/`crypto.random*`),
  Biome, the zh-TW i18n check. The next free ADR number is **0148**.
- Facade facts you need: `Db` has `row/rows/exec/rawRow/rawRows/rawExec/tx/ping/close`; one writer at a time (FIFO gate) on BOTH backends; `db.tx` bodies may await only
  statements and pure work (tests run with `SESHATLAS_TX_STRICT=1` on SQLite; PostgreSQL projects must not set it); a failed statement dooms its transaction; `DbError`
  (`kind`, `code`, `isRetryable(e)`, no query text, no parameters, no cause in the message).

## PostgreSQL for your work
- Version 19 only (image `postgres:19`), runtime kiri (the `docker` CLI is already on the `kiri` context). Shared test container: `corepack pnpm pg:up`, then
  `export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url)` (`docs/handoffs/m11-pg-tooling.md`). It is `seshatlas-pg-test` on 127.0.0.1:55433, a tmpfs cluster
  created with the builtin `C.UTF-8` locale, superuser `seshatlas`. NEVER `pg:reset` and NEVER `pg:down` (they destroy other agents' databases or the container); the orchestrator does.
- One scratch database per test file or per test (`CREATE DATABASE "<prefix>_<pid>_<n>" TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'`, then `migratePg`),
  dropped at the end (`DROP DATABASE ... WITH (FORCE)`). Never use the `postgres` database itself for data. Your prefix is in your task file.
- A test that stops or restarts a container, or kills connections of other sessions, needs its OWN container (name and port in your task file, `127.0.0.1` only, `postgres:19`, same settings as
  `runArgs` in `scripts/pg.mjs`, removed with `docker rm -f` when you finish). Do not touch containers you did not start (`seshatlas-look`, `seshatlas-pg-test` except as a client,
  `buildx_buildkit_kiri-build0`, any other `seshatlas-m11-*`).
- Facts about PostgreSQL 19 and our contract: `docs/handoffs/m11-pg19-facts.md`, `docs/handoffs/m11-contracts.md` section 9.2 (raw SQL differs: untyped parameters, alias case, booleans, LIKE, collation).
  `openPgDb` neither migrates nor takes the server lock (boot does). `row()` reads the whole result on PostgreSQL: a query that can match many rows needs `.limit(1)`.

## Commands before every commit (from the clone root unless noted)
`corepack pnpm exec biome check --write <your changed .ts/.json files>` (never over `*.md` or `*.yaml`, never `corepack pnpm format`);
`node scripts/check-async-misuse.mjs`, `node scripts/check-db-access.mjs`, `node scripts/check-user-scope.mjs`, `node scripts/check-sql-portability.mjs`,
`node scripts/check-no-randomness.mjs`; `cd apps/server && corepack pnpm exec tsc --noEmit -p .` (and `packages/cli` if you touched it); your focused tests.
Commit per coherent piece, explicit paths, exactly the form in `common-rules.md`, with the trailer `Co-Authored-By: <your model name> <noreply@anthropic.com>`.
If `.git/index.lock` exists, wait and retry. Never `git add -A`/`.`/`-u`, `--amend`, `--no-verify`, reset, stash, checkout, clean, rebase; never push.

## Couplings and files that are not yours
- `scripts/mutation-user-scope.mjs` holds text anchors into production code; do not edit it. If a change of yours moves a matched line, report the anchor id.
- `mcp/architecture.test.ts` (P10) pins the MCP tools to one write; never weaken it.
- Never edit `SPEC.md`, `README.md`, the schema (`db/schema.sqlite.ts`, `db/schema.pg.ts`, migrations), or `apps/server/src/db/{exec,facade,mutex,sqlite,pg}.ts` unless your task file says so.
- Privacy (P7 and the product rules): nothing the person wrote (names, text, tokens, passphrases, cookies, connection passwords) reaches a log line, an error message or a test title.
- "Found, not fixed": anything wrong you notice outside your task goes under that heading in your notes. Do not fix it.

## Notes and final message
- Notes file `docs/handoffs/m11-notes/t3-<id>.md` (path in your task file), committed with your last commit (plain Markdown, no formatter): what you built (paths), the decisions with
  their reasons, evidence (commands and what they showed, counts), `## Found, not fixed`, `## Not checked`, `## Files changed`, `## Commits`.
- Final message (at most 300 words): the notes path, what exists, the focused test counts (SQLite and, where it applies, PostgreSQL), any anchor or P10 coupling, uncommitted shared hunks, what you
  could not settle or need from the owner, what you did not check, the commands to re-run your proof.
- Milestone messages (only where your task file names one): one short `SendMessage` to `main` the moment the named condition holds, then keep working.
