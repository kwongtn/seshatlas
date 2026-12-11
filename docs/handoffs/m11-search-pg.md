# M11.2: PostgreSQL search, as built (2026-12-10)

Decision record: [ADR-0150](../adr/0150-pg-search-tables-and-adapter.md), on top of the contract of
[ADR-0140](../adr/0140-search-fold-and-pg-search.md). Index of M11: [m11-status.md](m11-status.md). Notes of the track:
[m11-notes/t4-S1.md](m11-notes/t4-S1.md).

## What exists
| Path | What |
|---|---|
| `apps/server/drizzle-pg/0001_search.sql` | `pg_trgm`, `readings_search`, `entities_search`, the two GIN `gin_trgm_ops` indexes on `doc`. PostgreSQL only (`PG_ONLY` in `scripts/db-generate.mjs`) |
| `apps/server/src/search/index.ts` | the interface of the write paths: `ReadingFields`, `EntityFields`, `indexReading`, `indexEntity`, `dropReadingIndex`, `dropEntityIndex`, `rebuildSearch` |
| `apps/server/src/search/fts.ts` | the SQL of both backends: `ftsRowids` (FTS5 `MATCH`/`LIKE` on SQLite, `strpos`/`LIKE` on the folded `doc` on PostgreSQL), `writeIndex`, the drops, `dropOrphans`, `indexedTextOf` |
| `apps/server/src/search/index.test.ts` | the adapter on the backend of the project (`server`: SQLite, `server-pg`: PostgreSQL) |
| `apps/server/src/readings/list.ts` (`relevanceRows`), `search/fts.ts` (`RELEVANCE_CANDIDATES`, `snippet`) | the PostgreSQL relevance order and its cap, the snippet from `matchRanges` (ADR-0150 decision 12) |
| `apps/server/src/search/{relevance,relevance-cap,snippet,tag-fold}.test.ts`, `relevance-perf.test.ts` | the query side on both backends; the perf test is opt-in (`SESHATLAS_PERF=1`) |
| `apps/server/scripts/pg-parity.ts`, `src/db/schema-pg-catalog.test.ts` | the search tables are named (`PG_ONLY_TABLES`), left out of the SQLite comparison, and their shape pinned |

## How a search reads on PostgreSQL
A table row: `seq` (= `readings.seq` or `entities.seq`), the columns as the write path built them (U+0000 removed), and `doc`,
the same fields folded by `foldForSearch` and joined with `\n` (`searchDocument`). A query `q` becomes `foldTokens(q)` (split on
spaces, folded, at most 16, duplicates removed); no token, no query. Each token is one condition on `doc`, all AND-ed:

```sql
SELECT s.seq AS rowid, 0 AS rank FROM readings_search s
 WHERE strpos(s.doc, $1) > 0                               -- a folded token of 1 or 2 code points, as it is
   AND s.doc LIKE '%' || $2 || '%' ESCAPE '\'              -- 3 or more: core likePattern (% _ \ escaped, no % around)
```

The callers join this as they join the FTS5 query (`JOIN (...) f ON f.rowid = r.seq`, `r.seq IN (SELECT rowid ...)`), with their
user filter (P7). `rank` is 0: relevance on PostgreSQL is `searchScore` in TypeScript, computed by `readings/list.ts`
(`relevanceRows`) over the candidates that pass every filter of the list, the user filter among them: the newest
`RELEVANCE_CANDIDATES` (`search/fts.ts`, 2,000) of them, cut in SQL (`ORDER BY occurred_ms DESC, id DESC LIMIT`), ordered by score,
then `occurred_ms`, then `id` (all descending) and paged by the offset cursor. A query with at most that many matches is ranked
exactly; a broader one ranks its newest matches, a page past them is empty, and the date sorts page through every match. Snippets
mark the ranges of `matchRanges(text, foldTokens(q))` on both backends. ADR-0150 decision 12 has the why and the numbers; the
numbers of a run are in [m11-notes/t4-S2.md](m11-notes/t4-S2.md). Differences from SQLite are the contract of ADR-0140 decision 9
(the fold finds more: accents and case in short tokens, compatibility forms, ß/ss, invisible characters).

## Rebuilding the index
`rebuildSearch(app)` (`search/index.ts`) re-indexes every reading and entity of every account, 250 per transaction, drops the rows of
readings and entities that are gone, and returns `{ readings, entities }`. It needs an `AppContext` (card names come from the packs).
Run it after a copy into an empty database (the dump tool never copies `readings_search`, `entities_search` or the FTS5 tables) and
after a Node upgrade that raises the Unicode version. `seshatctl db migrate` and `db import` call it (`dbtool/reindex.ts`, `dbtool/run.ts`); the server does not call it at boot, and `backup verify --restore-to` leaves the restored copy without a search index.

## How to measure
On a database with data (for example `perf/seed.ts` into a scratch database), in `psql`:

```sql
EXPLAIN (ANALYZE, BUFFERS) SELECT s.seq FROM readings_search s WHERE s.doc LIKE '%' || 'lighthouse' || '%' ESCAPE '\';
EXPLAIN (ANALYZE, BUFFERS) SELECT s.seq FROM readings_search s WHERE strpos(s.doc, '塔罗') > 0;
SELECT pg_size_pretty(pg_relation_size('readings_search')), pg_size_pretty(pg_relation_size('readings_search_doc_trgm'));
SELECT cardinality(show_trgm('灯塔项目')) > 0;   -- false under a libc C locale: the index cannot serve Chinese there (still correct)
```

A 3+ token should show a Bitmap Index Scan on `readings_search_doc_trgm` once the table is large enough; a 1-2 token always a Seq
Scan. ADR-0140 decision 10 has the reference numbers (10,000 documents: 13 ms without the index, 0.02 ms with it for a rare 5-letter
token; 11 to 15 ms for short tokens).

## Commands
```sh
corepack pnpm pg:up                                      # the shared container (never pg:reset)
U=$(corepack pnpm --silent pg:url); cd apps/server
SESHATLAS_TEST_DATABASE_URL=$U SESHATLAS_TEST_DB_PREFIX=<prefix>_ corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=1 src/search/index.test.ts
corepack pnpm exec vitest run --project server --maxWorkers=1 src/search/index.test.ts      # SQLite
SESHATLAS_TEST_DATABASE_URL=$U corepack pnpm exec vitest run --project server --maxWorkers=1 src/db/schema-pg-catalog.test.ts
node ../../scripts/db-generate.mjs --check
```
