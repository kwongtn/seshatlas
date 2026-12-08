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

## Tracks (agents) and handoff files

Filled in as tracks report. ADR numbers reserved: 0138 architecture (facade, table switch, transactions), 0139 PG schema
generator, 0140 search fold and PG search contract, 0141 async-misuse guard, 0142 PG tooling.

## Owner-only items (cannot be done by an agent)

- Four weeks of the owner's own journal on PostgreSQL (plan M11.5 soak).
- SPEC.md and README.md edits for M11 (`SESHATLAS_DATABASE_*` in 14.2 and 14.8, the M11 row): a proposal file is written at
  the end; nothing in those two files is edited without the owner's word.
- Hosted-service checks (managed PostgreSQL 19 offerings), a real non-local database host and TLS setup.
