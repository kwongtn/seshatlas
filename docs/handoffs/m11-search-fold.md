# M11 search fold: handoff

Track: the shared search fold and the PostgreSQL search contract (plan `docs/ideas/m11-postgres.md` 5.2). Decisions and
numbers: ADR-0140. Date: 2026-12-09. Nothing in the server was changed except the new test file.

## What exists
| Path | What |
|---|---|
| `packages/core/src/search/fold.ts` | `foldForSearch`, `searchDocument`, `foldTokens`, `MAX_SEARCH_TOKENS`, `likePattern`, `searchScore`, `foldWithOffsets` (`SearchFold`), `matchRanges`; exported from `@seshatlas/core` |
| `packages/core/src/search/fold.test.ts` | 51 tests, brute force over every code point (about 4 s) |
| speed | `foldForSearch` 0.01 to 0.05 ms, `matchRanges` 0.12 to 0.14 ms per 1.6 KB field (Node 24, this Mac) |
| `apps/server/src/search/fold.diff.test.ts` | FTS5 (the shipped `ftsRowids` on `readings_fts` from the real migrations) against the fold on 554 documents and 2,739 queries; every difference classified and the counts pinned; snippet and relevance comparisons; a PostgreSQL block (skipped without `SESHATLAS_TEST_DATABASE_URL`) |
| `docs/adr/0140-search-fold-and-pg-search.md` | the contract: fold, tables, index DDL, query shape, NUL rule, relevance, snippets, differences, speed, call sites |

Commits: `bcffada` (core), `949db19` and `1e02c17` (differential test), plus the docs commit.

## Run
- `corepack pnpm exec vitest run packages/core/src/search/fold.test.ts`
- `corepack pnpm exec vitest run apps/server/src/search/fold.diff.test.ts` (SQLite part, about 3 s)
- With PostgreSQL 19: `url=$(corepack pnpm -s pg:up)` (ADR-0142 tooling) or any 19 server URL whose user may create
  databases, then `SESHATLAS_TEST_DATABASE_URL=$url corepack pnpm exec vitest run apps/server/src/search/fold.diff.test.ts`.
  The block creates `seshatlas_fold_<pid>` with the builtin `C.UTF-8` locale, proves both query shapes with and without
  the GIN index, and drops the database. Ran green on 19.0 (kiri, container `seshatlas-m11-fold`, since removed).

## Results in one paragraph
Class (c), the fold being wrong: **0** pairs (it misses nothing FTS5 rightly finds; its extra rows are accepted by
category, checked by samples). Class (a), the fold finding more by design: 20,087 pairs (compatibility
forms 15,575, letters NFKD keeps whole 4,109, invisible characters 356, dropped empty tokens 47). Class (b), FTS5 short of
its own contract or surprising: 22,607 pairs (accents 19,240, mostly the 1-2 character `LIKE` path; case 2,870; NFD text
374; NUL ending `LIKE` 60; FTS5-only artefacts 63: lone accent or zero-width tokens, and カ inside a decomposed ガ).
Agreeing pairs: 31,226. PostgreSQL returns exactly the fold's rows. Timings: ADR-0140 decision 10 (natural text: 13.2 ms
without the index, 0.019 ms with it for a rare 5-letter token; 1-2 character tokens always scan, about 11 to 15 ms).

## For M11.2 (search integration)
1. Build `readings_search` and `entities_search` as in ADR-0140 decision 4 (through the schema generator and the
   `.lock` rule), `pg_trgm` and the two GIN indexes, the boot `show_trgm` warning.
2. Use the query shape of decision 5 exactly: `strpos` below 3 code points, `LIKE '%' || $k || '%' ESCAPE '\'` with
   `likePattern` from 3. Never prepare a search statement by name (generic plans take a full GIN scan: 131 to 189 ms).
   Core `likePattern` has no `%` around the token, unlike the private one in `search/fts.ts`: do not swap them.
3. One field builder for both backends (P10 selection as `reindexReading` does today); strip U+0000 from the unfolded
   columns on the PostgreSQL write path.
4. Relevance with `searchScore` in TypeScript; measure the candidate fetch on 10,000 readings.
5. Snippets from `matchRanges` (fixes accent-folded hits whose snippet is null today; changes SQLite snippets too: ask
   the orchestrator).
6. Port the PostgreSQL block of the differential test into the `server-pg` project once the adapter exists, against the
   adapter instead of hand-written SQL.
7. Call sites to move: ADR-0140 decision 12.

## Open, for the orchestrator or the owner
- SQLite adopting the fold (ADR-0140 decision 11): recommended after M11; costs one migration and a reindex at boot.
- Simplified/Traditional Chinese unification is out of scope (塔罗 does not find 塔羅 on either backend).
- `search/routes.ts` folds tag filters with `toLocaleLowerCase` (server-locale dependent) and SQL `instr`: worth moving
  to `foldForSearch` in M11.2, which changes tag search slightly on SQLite too.

## Not checked
- Browsers: the fold uses only standard APIs, but no browser test runs it (it is server-side today).
- Relevance cost and snippet cost on a large journal; managed PostgreSQL offerings and whether they allow `pg_trgm`.
