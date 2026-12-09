# M11 Optional PostgreSQL: status

Index of the M11 work. Plan: `docs/ideas/m11-postgres.md` (ideation, 2026-11-06). ADR-0060 (the migration pathway).
Owner go: 2026-12-09, "According to the specs, please do M11" (AGENT-RULES decision 31). **PostgreSQL 19 is the only
supported version.** The container runtime is kiri. Updated by the orchestrator; each track keeps its own handoff file.

## Decisions in force

| # | Decision | Source |
|---|---|---|
| 1 | PostgreSQL **19** only; the latest version of everything we add; no compatibility code for older versions. Checked: nothing we need exists only in older versions (details: `docs/handoffs/m11-pg19-facts.md` once written). | Owner, 2026-12-09 (decision 31a) |
| 2 | Purge on PostgreSQL: delete in one transaction, then rewrite the touched tables, and the purge dialog says plainly what is not erased (WAL, replicas, backups). Plan question 3, option (a). | Owner answer, 2026-12-09 |
| 3 | Plan defaults stand for questions 5 (simpler relevance), 6 (no `pg_dump` in the image; portable dump plus files), 7 (a compose override file), 8 (exactly one new runtime dependency, `pg`), 11 (a growing baseline entry blocks release). Question 2 is replaced by decision 1. Questions 9 and 10 are moot (see 5). | Plan defaults, not objected to |
| 4 | Static types stay SQLite for the whole conversion (M11.0); no flip to the pg dialect types. The same Drizzle builder code runs on both backends by swapping the table objects at module load (`schema.sqlite.ts` or the generated `schema.pg.ts`) behind one `backend.ts`. | Advisor review, 2026-12-09 |
| 5 | No per-aggregate repository modules (the plan's stage 1 / P1 was never started). The `Db`/`Exec` facade is the async boundary; a guard bans `.get() .all() .run() .values() .transaction( $client` outside `db/` instead. Deviation from plan 5.5, recorded in ADR-0138. | Orchestrator, 2026-12-09 |
| 6 | PostgreSQL `json` columns are not used: `json<T>()` becomes `text` plus a codec (`json` has no equality operator, `jsonb` reorders keys). Deviation from plan 5.3. | Advisor review, ADR-0139 |
| 7 | Every SQLite `integer()` becomes `bigint({ mode: 'number' })` on PostgreSQL; `seq` keys are identity `BY DEFAULT`; `real` is double precision. | Advisor review, ADR-0139 |
| 8 | Transactions: async mutex, `BEGIN IMMEDIATE` on SQLite, one dedicated client on PostgreSQL; `AsyncLocalStorage` scopes a transaction so a statement issued through the root `db` inside a transaction body joins it; a nested `tx` is a SAVEPOINT; a finished transaction is dead (a late continuation fails loudly); test-mode watchdog for a transaction held across slow work. | Advisor review, ADR-0138 |
| 9 | The conversion lands as one patch built in a scratch clone, accepted only with: the async-misuse guard green, the user-scope guard and its mutation proof still working, the check-then-write audit done (each flow one SQL statement or inside `db.tx`, with parallel-claim tests), the whole suite green. | Advisor review |
| 10 | Snippets use `matchRanges` (from the shared fold) on BOTH backends, so a hit found through folding (`cafe` on `Café`) gets its snippet instead of none; this changes SQLite snippets for those cases only, never which rows match. Search tests that pinned the old null snippet are updated in M11.2. | Orchestrator, on the search track's recommendation (ADR-0140 decision 8), 2026-12-09 |
| 11 | The tag filter in `search/routes.ts` (today NFKC plus `toLocaleLowerCase`, which depends on the server locale) moves to `foldForSearch` in M11.2. SQLite adopting the fold for FTS5 itself (ADR-0140 decision 11) is NOT in M11: it is an idea for after M11, the owner's call. | Orchestrator, 2026-12-09 |
| 12 | Search statements are never prepared by name on PostgreSQL; tokens of 1 or 2 characters use `strpos(doc, $k) > 0`, 3 or more use `LIKE '%..%' ESCAPE '\'` (measured: a generic plan scans the whole trigram index for a short token, 131 to 189 ms against 11 ms). | ADR-0140 decision 5 |

## Baseline at HEAD (2026-12-09, before any M11 code)

- `corepack pnpm check`: green except one web test that fails only under full-suite load (`export.test.ts`, clipboard
  fallback; passes alone). 892 test files, 16,637 tests, 14.5 minutes wall. Do not run it from several agents at once.
- It had been red before M11 for an unrelated reason: Biome tried to format the machine-local `.claude/settings.local.json`
  that `codemap setup` rewrote. `biome.json` now excludes `.claude` (commit f360a1a).
- Data layer: 561 sync Drizzle terminal calls in 89 non-test files, 73 sync transactions in 32 files, no repository modules,
  278 server test files of which 87 use `$client` and 86 use `.prepare(`.
- Postgres 19.0 runs on kiri (`docker run -p 127.0.0.1:<port>:5432 postgres:19`); `pg_trgm` 1.6, `unaccent`, `uuidv7()` present.

## Slices

| Slice | State | Notes |
|---|---|---|
| M11.0 Async seam (SQLite only) | not started: tracks A, B, C, E below run first | facade + guards first, then the conversion patch |
| M11.1 Postgres core | not started | |
| M11.2 Search and raw SQL | not started | |
| M11.3 Dump, migrate, reverse, backup | not started | |
| M11.4 Security and ops | not started | |
| M11.5 Hardening | not started | |

## Performance baseline (the synchronous server, before the conversion)

`SESHATLAS_PERF=1 corepack pnpm exec vitest run --project server src/perf --reporter=verbose` (the default reporter hides the
numbers of a passing run). 10,000 readings, 100,000 placements, three runs at a load average of 8 to 14 on a 10-core Mac;
best of three: search p95 20 ms (150 requests), list 10 ms, bundle 11 ms, statistics 597 ms, entity routes 14 ms. The runs
differ by up to 2x (worst: search 35, bundle 61, statistics 1290), so the bar of "within 10%" is judged on an interleaved
before/after comparison on a quiet machine, not on these three runs.

## Tracks (agents) and handoff files

ADR numbers reserved: 0138 architecture (facade, table switch, transactions), 0139 PG schema generator, 0140 search fold and PG
search contract, 0141 async-misuse guard, 0142 PG tooling, 0143 PG migration runner, 0144 db-access guard, 0145 dump format,
0146 backend switch.

Model policy for every agent (owner, 2026-12-09, after the usage limit was hit once): Sonnet plus the `advisor` tool by default,
Opus or Fable only for difficult work (design, concurrency or security-sensitive code, independent review), Haiku for
collection; after a limit, resume a few agents at a time. Guards in `pnpm check` and their handoffs: `m11-async-guard.md`,
`m11-guards.md`, `m11-db-access-guard.md`.

| Track | What | State | Commits and files |
|---|---|---|---|
| A | async-misuse guard (`scripts/check-async-misuse.mjs`, rules R1 to R6) | done; in `pnpm check` | e63b759, 47d75a0, 1e640f7; ADR-0141, `m11-async-guard.md`. 0 findings on the tree; 22 of 22 injected mistakes caught; one real missing `await` in a test fixed |
| C | generated PG schema twin, baseline migration, drift checks | done | 6dbaf29, 9910a69, 9607bed; ADR-0139, `m11-pg-schema.md`. 41 tables; column order differs from a migrated SQLite database in 8 tables, so every copy goes by column name; `drizzle-pg/` is not yet shipped by `build.mjs` (track I) |
| E | search fold (`foldForSearch`) and the PG search contract | done | 311b750, 73f2520, d95390e, 1e7bb78, 70c01fa; ADR-0140, `m11-search-fold.md`. Differential test against FTS5: 554 documents, 2,739 queries, the fold misses no row FTS5 rightly finds; on PostgreSQL 19 LIKE on the folded doc returns exactly the fold's rows. Call sites of FTS in the server are listed in ADR-0140 decision 12 |
| B | async `Db` facade, SQLite driver, contract, then the PostgreSQL driver | done | 6b98d4a (facade, SQLite), 4fdd65f (`db/pg.ts`, `openPgDb`); ADR-0138, `m11-contracts.md` (code wins over the document). SQLite overhead under 0.1 microsecond per statement; PostgreSQL about 110 microseconds per statement with or without the facade. Same builder code proved on both backends (81 focused tests on PostgreSQL 19). `openPgDb` neither migrates nor takes the server lock: boot does (tracks I and N). All statements are serialised on PostgreSQL too (one connection busy at a time, today's single-writer behaviour kept on purpose; reads bypassing the gate is a later optimisation); `row()` reads the whole result there, so a query that can match many rows needs `.limit(1)`; raw SQL differs between backends (contract 9.2: untyped parameters, alias case, booleans, LIKE, collation) |
| D | local PG 19 tooling on kiri (`pnpm pg:*`), compose override | done | b221024, ac05c71, e38290a; ADR-0142, `m11-pg-tooling.md`. Every database is created with the builtin `C.UTF-8` locale (byte order); `pg_trgm` makes trigrams of Chinese there; `pnpm pg:reset` drops every agent's databases; in compose the app connects as a superuser (M11.4 documents restricted roles) |
| G | the sync-to-async conversion in a scratch clone (branch `m11-async`) | in progress; stopped once by the usage limit, resumed 2026-12-09 09:17 | Stage 1 patch plus `m11-conversion.md`, then the check-then-write audit (Stage 3) |
| H | database settings in `config.ts` | done | f26d3b0. `Config.database`, `storageSummary()`, log redaction of passwords; older secrets (`sessionSecret`, `setupToken`, `devPassphrase`, `fieldKey`) are still not in `REDACT_PATHS` (M11.4) |
| I | PG migration runner, lock keys, shipping `drizzle-pg/` | done | 55ad6c1, 5eb0b52; ADR-0143, `m11-pg-migrate.md`. `migratePg(conn)` on one client under `MIGRATE_LOCK_KEY` (distinct from `SERVER_LOCK_KEY`, which will refuse a second server), each migration atomic with its journal row, errors carry tag and SQLSTATE only. For the boot wiring: a least-privilege role cannot run it even when nothing is pending (PostgreSQL 19 checks CREATE before `IF NOT EXISTS`), so boot reads the journal with a SELECT first and runs it only when something is pending; waiting for the lock has no time limit (boot must log and bound it); a newer-than-code database is accepted, as on SQLite |
| J | `scripts/check-db-access.mjs` (the guard that keeps data access behind the facade) | done; NOT in `pnpm check` yet (it goes there with the conversion patch) | 4bbf793, f1c4bab, 6f85150; ADR-0144, `m11-db-access-guard.md`. Rules D0 to D11, `// db-access-ok:` and `// sqlite-only:` escapes, an `ADAPTERS` list. On the unconverted tree: 1,446 findings in 537 files (D1 1,067, D4 211, D3 77, D6 46, D2 30). The conversion is accepted only at zero, except D6/D7 which are resolved by the facade or a `// sqlite-only:` marker. Cost: see the ADR |
| K | retarget the portability, user-scope and mutation guards for two schemas and the facade shapes | done | ff1b1e7; `m11-guards.md`. User-scope guard checks `schema`, `schema.sqlite`, `schema.pg`, `backend` imports and throws when no user table is found; mutation proof reports a stale anchor as STALE (never SURVIVED); new gated portability patterns `pg-driver-import` and `ilike`. To do at the rename of `schema.ts`: move the one `schema-default-sql` baseline entry to `schema.sqlite.ts`. To do with the conversion patch: re-anchor the `interpretation-accept` mutation (its anchor ends in `.get()?.i;`). To do once the db-access guard is gated: delete the informational `sync-call` and `sync-transaction` patterns and their test. `db/pg.ts` may need adding to the SQLite-adapter regex if it imports types from `drizzle-orm/sqlite-core` |
| L | `apps/server/src/dbtool/`: dump format, copy engine, verify (library of `seshatctl db`) | paused by the usage limit with stages 1 to 3 written and uncommitted (typecheck clean; 18 of 20 focused tests pass, the 2 failures are 20 s timeouts of the all-tables round trip); to be finished by a fresh Sonnet agent from the working tree | ADR-0145 (draft), `apps/server/src/dbtool/**` |
| N1 | the backend switch: `schema.sqlite.ts` (hand-written) plus a generated switch `schema.ts` plus `db/backend.ts` | taken over by N1b (Sonnet) after the usage limit; holds the schema lock | ADR-0146 when done |
| P | PostgreSQL 19 facts document | resumed (Sonnet) | `m11-pg19-facts.md` |
| c3 | collector: raw SQL and SQLite-only code inventory, check-then-write flows | resumed (Sonnet, Haiku groups) | scratchpad note only; its section (h) feeds G's audit |

## Owner-only items (cannot be done by an agent)

- Four weeks of the owner's own journal on PostgreSQL (plan M11.5 soak).
- SPEC.md and README.md edits for M11 (`SESHATLAS_DATABASE_*` in 14.2 and 14.8, the M11 row): a proposal file is written at
  the end; nothing in those two files is edited without the owner's word.
- Hosted-service checks (managed PostgreSQL 19 offerings), a real non-local database host and TLS setup.
