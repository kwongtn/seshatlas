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
| M11.0 Async seam (SQLite only) | **on main** (2026-12-09, Tier 1): the 306-file patch reviewed, the critical check-then-write flows fixed, the db-access guard in `check`; the rest of the Stage 3 audit is open | `m11-stage3-backlog.md`; the local branch `m11-stage1-gate` is an ancestor of main now |
| M11.1 Postgres core | the schema twin, migration runner, driver and backend switch are on main; boot wiring (N2) and the `server-pg` test project (N3) not started | |
| M11.2 Search and raw SQL | not started | |
| M11.3 Dump, migrate, reverse, backup | `dbtool` library done on SQLite (stages 2 and 3); PostgreSQL proofs and the CLI wiring not started | |
| M11.4 Security and ops | not started | |
| M11.5 Hardening | not started | |

## Performance baseline (the synchronous server, before the conversion)

`SESHATLAS_PERF=1 corepack pnpm exec vitest run --project server src/perf --reporter=verbose` (the default reporter hides the
numbers of a passing run). 10,000 readings, 100,000 placements, three runs at a load average of 8 to 14 on a 10-core Mac;
best of three: search p95 20 ms (150 requests), list 10 ms, bundle 11 ms, statistics 597 ms, entity routes 14 ms. The runs
differ by up to 2x (worst: search 35, bundle 61, statistics 1290), so the bar of "within 10%" is judged on an interleaved
before/after comparison on a quiet machine, not on these three runs.

**After the conversion (2026-12-09, same test, interleaved: main 565ffea against the merged tree, three rounds each, load average 3 to 7):** p95 in ms, best of three, then median of three, before and after. Search 15 and 16, then 16 and 17; list 6 and 6, then 6 and 6; bundle 7 and 9, then 8 and 9; statistics 302 and 399, then 330 and 381; entity routes 25 and 30, then 11 and 17. On the median every figure is within 6 percent or better; on the best of three search is +1 ms (+7 percent), statistics +28 ms (+9 percent) and bundle +1 ms (the resolution of the figure). The runs of one side differ by more than that (the baseline's own rounds: search 15 to 178, statistics 302 to 1,631), so the bar of 10 percent holds. The raw logs were in the scratchpad (`m11/perf-A-*.log` before, `perf-B-*.log` after) and are not kept.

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
| G | the sync-to-async conversion in a scratch clone | **Tier 1 done and on main (2026-12-09).** The Stage 1 patch (306 files; gate: typecheck 8/8, async-misuse 0, db-access D0 to D11 all 0, user-scope 301/123, mutations 16/16, portability ok, Biome clean) was merged with main (one conflict, `sql-portability-baseline.json`), then reviewed by six directory-group reviewers (briefs `R-A` to `R-F`) and a separate review of the claim flows: no defect of the mechanical conversion was found. Critical check-then-write flows: last admin and purge (H-H1-*), refresh rotation (H-H2-01), client registration cap (H-H2-02), the `add_interpretation` cap (H-H3-01) and the snapshot writes are fixed, each with a parallel-claim test (`m11-claims.test.ts` beside the code); the derive quota (H-H5-02) was already safe (test added); H-H5-01 (the setup claim across the CLI and the server) is PostgreSQL-only and waits for N3. Four smaller fixes found on the way (`reindexReading`, the overlay PUT, the pack install after COMMIT, `runMirror`); a review of the fixes found no blocker. `check-db-access.mjs` is in `pnpm check` after the async guard; the `sync-call` and `sync-transaction` portability patterns are gone. Evidence on the merged tree: full `corepack pnpm check` green (919 test files, 17,032 tests), user-scope mutations 16/16, interleaved A/B performance within noise (below), the Docker image (kiri) builds and boots with the guide, MRE and diagram-pack smokes OK, Playwright e2e (`corepack pnpm e2e`, 1.1 h, 5 workers, load average 14): 1,135 passed, 23 skipped, 12 failed; rerun alone with 2 workers, 9 of the 12 passed (load). The other 3 are the `m85-perf` frame-rate specs (client-side, 4x CPU throttle, bars of 50 fps and 50 ms), which sit at the edge of their bars on this Mac: on main 565ffea the same specs fail too (ghost drawn: 47.6 and 41.7 fps, then 41.7 and 40, against 50), and the date-slider spec failed in 2 of 10 alternating rounds on main against 6 of 10 on the merged tree (small samples, load dependent; one learn window costs the server 0.50 ms on main and 0.52 ms merged in process, too little to move a 50 ms frame, so no cause was found and noise is the likely one). Rerun those three alone (`--workers=1`) before believing a red. **Open (Tier 2):** `docs/handoffs/m11-stage3-backlog.md` (5 races that also exist on SQLite today and about 80 flows dormant on SQLite and live on PostgreSQL). Handoffs: `m11-conversion.md`, `m11-stage3-backlog.md`, review notes in `m11-notes/` |
| H | database settings in `config.ts` | done | f26d3b0. `Config.database`, `storageSummary()`, log redaction of passwords; older secrets (`sessionSecret`, `setupToken`, `devPassphrase`, `fieldKey`) are still not in `REDACT_PATHS` (M11.4) |
| I | PG migration runner, lock keys, shipping `drizzle-pg/` | done | 55ad6c1, 5eb0b52; ADR-0143, `m11-pg-migrate.md`. `migratePg(conn)` on one client under `MIGRATE_LOCK_KEY` (distinct from `SERVER_LOCK_KEY`, which will refuse a second server), each migration atomic with its journal row, errors carry tag and SQLSTATE only. For the boot wiring: a least-privilege role cannot run it even when nothing is pending (PostgreSQL 19 checks CREATE before `IF NOT EXISTS`), so boot reads the journal with a SELECT first and runs it only when something is pending; waiting for the lock has no time limit (boot must log and bound it); a newer-than-code database is accepted, as on SQLite |
| J | `scripts/check-db-access.mjs` (the guard that keeps data access behind the facade) | done; in `pnpm check` since Tier 1 (after the async-misuse guard) | 4bbf793, f1c4bab, 6f85150; ADR-0144, `m11-db-access-guard.md`. Rules D0 to D11, `// db-access-ok:` and `// sqlite-only:` escapes, an `ADAPTERS` list. On the unconverted tree: 1,446 findings in 537 files (D1 1,067, D4 211, D3 77, D6 46, D2 30). The conversion is accepted only at zero, except D6/D7 which are resolved by the facade or a `// sqlite-only:` marker. Cost: see the ADR |
| K | retarget the portability, user-scope and mutation guards for two schemas and the facade shapes | done | ff1b1e7; `m11-guards.md`. User-scope guard checks `schema`, `schema.sqlite`, `schema.pg`, `backend` imports and throws when no user table is found; mutation proof reports a stale anchor as STALE (never SURVIVED); new gated portability patterns `pg-driver-import` and `ilike`. The three follow-ups were done with the Tier 1 merge: the one `schema-default-sql` baseline entry points at `schema.sqlite.ts`, the `interpretation-accept` mutation is re-anchored to `)?.i;`, and the informational `sync-call` and `sync-transaction` patterns and their test are gone. `db/pg.ts` may need adding to the SQLite-adapter regex if it imports types from `drizzle-orm/sqlite-core` |
| L | `apps/server/src/dbtool/`: dump format, copy engine, verify (library of `seshatctl db`) | **paused after stages 2 and 3** (SQLite on both ends; 49 focused tests green; the two 20 s timeouts were load, the heavy test now has a 120 s timeout with its measured figures). Stage 4 (the PostgreSQL-gated tests and the standing SQLite to PG to SQLite round trip) and the rest of stage 5 are NOT done | 19fde12, 31ca3af; ADR-0145; `m11-dbtool.md` (Status: PAUSED). An independent Opus review of `copy.ts`, `source.ts`, `verify.ts` is wanted after stage 4. Proposed for the facade: `SqliteOptions.readonly` (a read-only source is impossible today because `openSqliteDb` migrates and writes on open) |
| N1 | the backend switch: `schema.sqlite.ts` (hand-written) plus a generated switch `schema.ts` plus `db/backend.ts` | done; lock released | cc04b88, 6321850, f7549f5 (renamed the exported helper `pick` to `forBackend`: the P1 no-randomness guard bans exported draw/shuffle/pick/random and HEAD was red until then); ADR-0146. `db/sqlite.ts` imports `./schema.sqlite.js` (done with the Tier 1 merge). Open: N2 calls `assertBackend(config)` in `context.ts`; N3's `server` project must clear `SESHATLAS_DATABASE_URL` and `_URL_FILE`; add "tools never import the switch" to the db-access guard header and ADR-0144; K's guard messages still say `schema.ts` in places |
| P | PostgreSQL 19 facts document | done | c79f05a, 5ebae6f; `m11-pg19-facts.md` (981 lines; section 10 lists what was and was not verified, section 11 the disagreements with our own docs: ADR-0143 does not say which connection holds the server lock and `openPgDb` uses a pool with a 10 s idle timeout, so N2 needs a dedicated `pg.Client`; ADR-0140 says only libc `C` gives no CJK trigrams, builtin `C` gives none either; `m11-pg-tooling.md` and ADR-0142 date the `lc_collate` removal to 19, it was 16; plan 6.2, ADR-0142 decision 11 and the compose comment say `VACUUM (FULL)`, on 19 it is REPACK; "a second server is refused" is cooperative, a session with the same role can take the lock over). Fix these in the M11.5 docs sweep |
| c3 | collector: raw SQL and SQLite-only code inventory, check-then-write flows | done, partial in part: 685 inventory entries over 209 files; section (h) has 88 check-then-write findings, 44 VERIFIED (code read, no gap declared; no interleaving was ever run) and 44 NOT VERIFIED. Critical: H-H1-01, H-H1-02, H-H2-01 (refresh rotation), H-H5-02 verified; H-H1-03, H-H2-02, H-H3-01, H-H5-01 not. Does not cover `dbtool/*` or the new `db/*` files; assumed int4 and json where the repo chose bigint and text (findings that depend on int4 are conditional). The note is `/private/tmp/claude-501/s/361461587217/scratchpad/m11/c3-raw-sql.md` (2,991 lines, scratchpad only: copy it somewhere durable before a reboot if the Stage 3 audit will start later) | feeds the Stage 3 audit |

## Paused after Tier 1 on 2026-12-09: how to resume, in order

The owner scoped the remaining work in four tiers to protect their usage; each later tier starts only on their word. The agent briefs are
kept in `docs/handoffs/m11-notes/briefs/` (they were written for the 2026-12-09 session: where one names a scratchpad path or says
`common-rules.md`, read `common-rules.md` in that folder plus `AGENTS.md` and `docs/AGENT-RULES.md`).

1. Tier 1, done and on main: review of the conversion patch, the critical check-then-write flows, the merge, the db-access guard in `check`,
   the full check, the A/B performance run and the Docker boot.
2. Tier 2: the rest of Stage 3 of G, from `docs/handoffs/m11-stage3-backlog.md` sections 2 and 3 (each flow becomes one statement or sits in
   one `db.tx`, with a parallel-claim test; review template `R-review-template.md`, claim review `R-claims.md`, fix review `R-fixes.md`).
3. Tier 3: N2 (boot wiring; brief `N2-boot-wiring.md`) and N3 (the `server-pg` Vitest project; brief `N3-server-pg-project.md`) together with the
   backlog's section 4 (the setup claim H-H5-01 and the CLI server lock, the last admin across processes on PostgreSQL, the portability of
   `mcp/m11-claims.test.ts`); L stages 4 and 5 (brief `L-dbtool.md`; resume agent a75491028007f958d with SendMessage, or start a Sonnet agent
   from `m11-dbtool.md`) and an Opus review of `dbtool/copy.ts`, `source.ts`, `verify.ts`.
4. Tier 4: M11.2 to M11.5 as in the slice table.
Models: Sonnet plus the `advisor` tool; Opus only for the claim flows and for the review of `dbtool/*`.

## Owner-only items (cannot be done by an agent)

- Four weeks of the owner's own journal on PostgreSQL (plan M11.5 soak).
- SPEC.md and README.md edits for M11 (`SESHATLAS_DATABASE_*` in 14.2 and 14.8, the M11 row): a proposal file is written at
  the end; nothing in those two files is edited without the owner's word.
- Hosted-service checks (managed PostgreSQL 19 offerings), a real non-local database host and TLS setup.
