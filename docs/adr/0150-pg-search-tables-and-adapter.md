# ADR-0150: The PostgreSQL search tables and the search adapter

Status: accepted, 2026-12-10 (M11.2, Tier 4 track S1). Builds on [ADR-0140](0140-search-fold-and-pg-search.md) (the fold and the
PostgreSQL search contract: its twelve decisions stand, this ADR says what was built and where it deviates),
[ADR-0139](0139-pg-schema-generator.md) and [ADR-0143](0143-pg-migration-runner.md) (the PostgreSQL migrations),
[ADR-0008](0008-search-tokenization.md) (FTS5 on SQLite, unchanged). Handoff with commands: [m11-search-pg.md](../handoffs/m11-search-pg.md).

## Context
Until this change PostgreSQL had no search tables: on a real database every save of a reading, an interpretation or a
person answered 500 (`42P01`, `relation "readings_fts" does not exist`), and every text search answered 500 at `MATCH`. The
`server-pg` test project hid the writes behind two stand-in tables with the FTS5 names (`SEARCH_STAND_IN` in
`apps/server/src/test/pg-scratch.ts`).

## Decisions
1. **One migration, PostgreSQL only: `apps/server/drizzle-pg/0001_search.sql`.** It creates `pg_trgm` (`IF NOT EXISTS`), the two
   tables of ADR-0140 decision 4 exactly (`seq bigint PRIMARY KEY`, the FTS5 columns `NOT NULL`, `doc text NOT NULL`, no foreign
   key, as the FTS5 `rowid` has none) and the two GIN `gin_trgm_ops` indexes on `doc`. It was made with `drizzle-kit generate
   --custom` under the `.lock` rule, so its snapshot equals the baseline's (the tables are not in the Drizzle schema, as the FTS5
   tables are not on SQLite) and the drift probe stays quiet. It has **no SQLite twin**: SQLite keeps its FTS5 tables, and an empty
   SQLite migration would add a journal row to every SQLite database for nothing (and better-sqlite3 refuses a statement that is
   only a comment). `scripts/db-generate.mjs` therefore leaves the tags of `PG_ONLY` (`['0001_search']`) out of the pairing; the
   next SQLite migration pairs with `drizzle-pg/0002_<same suffix>`, and the hint in the pairing message counts the skipped tags.
   Consequence: **the two journals no longer have the same length after the baseline** (PostgreSQL 2 entries, SQLite 18): a tool
   that compares migration levels must compare each backend with its own folder, never one count with the other.
2. **`pg_trgm` is required by the migration.** It is a trusted extension, so the database owner may create it; `migratePg` already
   needs CREATE on the database. A server that does not ship `pg_trgm` fails migration `0001_search` (ADR-0140 called the index
   optional for correctness, which still holds: search reads the same rows without it). The official `postgres:19` image ships it
   (every test here ran on it); whether managed PostgreSQL services allow it was not checked (see Not done).
3. **The interface is `apps/server/src/search/index.ts`; the SQL of both backends stays in `search/fts.ts`.** `index.ts` exports
   `ReadingFields`, `EntityFields`, `indexReading(db, seq, f)`, `indexEntity(db, seq, f)`, `dropReadingIndex(db, seq)`,
   `dropEntityIndex(db, seq)` and `rebuildSearch(app)`; `fts.ts` keeps `ftsRowids`, `matchingRowids`, `tokenize`, `snippet` and
   gains `writeIndex`, `dropOrphans` and `indexedTextOf`. `fts.ts` is the module the portability guard already treats as the search
   adapter (`fts-match`, `fts-table`, `rowid`, `like`), so no new exemption was needed and no FTS5 name appears anywhere else in
   product code. The backend is the one `db/backend.ts` decided at load, as in `db/fragments.ts`.
4. **Writing a row.** SQLite: today's `DELETE` then `INSERT` into the FTS5 table, unchanged in effect, now inside `db.tx` (a
   savepoint under the caller's transaction; `reindexEntity` had none of its own). PostgreSQL: **one upsert**
   (`INSERT ... ON CONFLICT (seq) DO UPDATE`), a deviation from the brief's "delete + insert": under READ COMMITTED two concurrent
   reindexes of one row can each delete nothing and then collide on the primary key (23505); the upsert cannot. The text columns
   lose U+0000 (`text` refuses it, ADR-0140 decision 6); `doc` is `searchDocument(fields)` of the fields as given (the fold drops
   NUL itself, so the halves around a NUL meet: `before\0after` is found by `beforeafter`).
5. **Querying.** `ftsRowids(table, q)` keeps its name, signature and meaning. On PostgreSQL it returns
   `SELECT s.seq AS rowid, 0 AS rank FROM readings_search s WHERE ...` (or `entities_search`), `ranked: false`, with one condition per
   token of `foldTokens(q)` (at most 16, AND-ed): `strpos(s.doc, $k) > 0` when the **folded** token has 1 or 2 code points, else
   `s.doc LIKE '%' || $k || '%' ESCAPE '\'` with `$k` = core `likePattern(t)` (imported as `escapeLike`, next to the private
   `likePattern` of `fts.ts` that returns `%tok%`: the name trap of ADR-0140 decision 5). An empty token list gives `undefined`, as
   on SQLite. Statements go through Drizzle on node-postgres, which sends them unnamed (never prepared by name). The callers
   (`readings/list.ts`, `entities/list.ts`, `llm/bundle.ts`, `mcp/tools-readings.ts`) need no change to run; `rank` is 0 for every
   row, so the readings list's `relevance` sort is date order on PostgreSQL until the readings track computes `searchScore`.
6. **Snippet read-back.** `readings/list.ts` read `interpretations` and `entities` back from `readings_fts`; it now calls
   `indexedTextOf(id)` from `fts.ts` (`readings_search` by `seq` on PostgreSQL). Snippets themselves are unchanged (`snippet()`).
7. **Erasing.** No `eraseDeleted`: SQLite keeps FTS5 `secure-delete` (set at open, as before). On PostgreSQL deleting the row is the
   erase as far as the application goes; the dead row version stays in the table's pages until (auto)vacuum reclaims it, and in
   the WAL until it is recycled, exactly as for the reading row itself and every other table.
8. **`rebuildSearch(app: AppContext): Promise<{ readings: number; entities: number }>`** re-indexes every reading and every entity of
   every account through the existing `reindexReading` / `reindexEntity` (so the fields and P10 are theirs), 250 rows per
   transaction, then drops the search rows whose reading or entity is gone (`dropOrphans`), and returns how many it re-indexed. For a
   database the dump tool filled (the search tables are derived and never copied: `DERIVED` in `dbtool/order.ts`) and after a Node
   upgrade that changes the Unicode version. A row written during the rebuild is indexed by its own write path; a row purged during
   it is dropped by its purge or by the sweep. Works on both backends.
9. **P7.** The search rows carry no user id. One account's rows are reached only through the callers' join on `readings` or
   `entities` with their user filter, as on SQLite (proved by `search/mu6-fts-scope.test.ts` and the cross-user matrix, not here).
   The cross-user digest skips the search tables as derived data (`_search$` in `test/cross-user/testing.ts`, beside `_fts`).
10. **The write call sites moved now, not with the readings and entities tracks** (orchestrator's decision, 2026-12-10): with the
    stand-ins deleted nothing could be saved on PostgreSQL otherwise. `readings/store.ts` `reindexReadingRow` calls `indexReading`,
    `entities/store.ts` `reindexEntity` calls `indexEntity`, `entities/purge.ts` calls `dropEntityIndex`, `readings/list.ts` calls
    `indexedTextOf`. The fields are built as before (P10 unchanged). No raw FTS5 statement is left outside `search/fts.ts` and the
    SQLite setup (`db/open.ts`, `db/sqlite.ts`).
11. **Parity checks.** `apps/server/scripts/pg-parity.ts` leaves `PG_ONLY_TABLES` (`entities_search`, `readings_search`) out of the
    comparison with SQLite and reports them (`pgExcluded`, `pgOnly`); `schema-pg-catalog.test.ts` pins their columns, key and index
    definitions, and proves `migratePg` on a fresh database and on one at the baseline.

## Not done (owned elsewhere)
Relevance with `searchScore` and its cost on 10,000 readings, the switch of snippets to `matchRanges`, the tag filter of
`search/routes.ts` (readings track); the boot `show_trgm` warning (`db/boot-pg.ts`, track H1b); calling `rebuildSearch` after a
copy (`seshatctl db migrate`, track C1) and after a Node upgrade (nothing detects the Unicode version yet); porting the PostgreSQL
block of `search/fold.diff.test.ts` onto the adapter (it still drives its own scratch table, and stays green); whether managed
PostgreSQL offerings allow `pg_trgm`.

## Tests
`apps/server/src/search/index.test.ts` (10 tests; 9 on SQLite, where the fold test is PostgreSQL-only): index, replace, drop for
both kinds; every field; Chinese tokens of 1, 2 and 4 characters; `%`, `_` and `\` literal in short and long tokens; NUL in a field;
the 16-token cap; blank queries; the fold on PostgreSQL (case, ß, accents, half-width kana); `rebuildSearch` after the rows were
dropped and an orphan added, twice; through the routes, a trashed interpretation leaves the index and comes back on restore (P10),
and a purged reading and person leave no search row (the older P10 and purge tests of the index are sqlite-only). `apps/server/src/db/schema-pg-catalog.test.ts` (3 tests, PostgreSQL). `scripts/db-generate.test.ts`
(a pairing test for `PG_ONLY`).
