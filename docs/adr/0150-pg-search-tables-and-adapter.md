# ADR-0150: The PostgreSQL search tables and the search adapter

Status: accepted, 2026-12-10 (M11.2, Tier 4 track S1); decision 12, the query side, was added on 2026-12-11 by track S2 after review R1. Builds on [ADR-0140](0140-search-fold-and-pg-search.md) (the fold and the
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
   row; the readings list computes the relevance order itself (decision 12).
6. **Snippet read-back.** `readings/list.ts` read `interpretations` and `entities` back from `readings_fts`; it now calls
   `indexedTextOf(id)` from `fts.ts` (`readings_search` by `seq` on PostgreSQL). Snippets themselves are unchanged (`snippet()`).
7. **Erasing.** No `eraseDeleted`: SQLite keeps FTS5 `secure-delete` (set at open, as before). On PostgreSQL deleting the row is the
   erase as far as the application goes; the dead row version stays in the table's pages until (auto)vacuum reclaims it, and in
   the WAL until it is recycled, exactly as for the reading row itself and every other table. **Superseded for purges by
   [ADR-0157](0157-purge-on-postgresql.md):** a vacuum frees the space of a dead row version without overwriting it, so a purge rewrites
   `readings_search` and `entities_search` (a plain `REPACK`, after the delete) as it does every table it touched.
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
12. **The query side (track S2, 2026-12-11).**
    - **Relevance.** `listReadings` with `sort=relevance` on PostgreSQL (`readings/list.ts`, `relevanceRows`) selects the candidates in
      one statement: the list's own `FROM` (the readings joined to `ftsRowids`), a join to `readings_search` for `doc` (PostgreSQL 19
      removes the self-join: the plan is the one-table plan), and `WHERE` the `where[]` of `filterConditions(userId, ...)`: the user
      filter is part of the candidate query, never applied after (P7). The candidates are cut in SQL, `ORDER BY occurred_ms DESC,
      id DESC LIMIT RELEVANCE_CANDIDATES` (below), each is scored by `searchScore(doc, foldTokens(q))` in TypeScript, and the order is
      score, `occurred_ms`, `id`, all descending: a total order, paged by the offset cursor `{ s, f, o }`. While the matching set and
      the scores do not change, a cursor never repeats or skips a reading; a write or an edit between two pages can (the offset cursor
      of `bm25` on SQLite does the same). SQLite keeps `bm25` in SQL with its `LIMIT`; the PostgreSQL order no longer depends on any
      other account's rows (T10, `search/mu6-fts-scope.test.ts`).
    - **The cap.** `RELEVANCE_CANDIDATES` (`search/fts.ts`) is 2,000: relevance ranks the NEWEST 2,000 matches, counted after every
      filter. A query with at most that many matches is ranked exactly; a broader one (a letter that most readings hold) ranks its
      newest 2,000, a page past them is empty, `next_cursor` is null at the last of them (the list never claims more than it ranked),
      and the date sorts still page through every match. Why: a request costs the text of its candidates (the fetch through the
      driver and the scoring: about 2 ms per MB of `doc` on a quiet machine, 4 under load), and the fetch holds the root gate
      (`db/mutex.ts`), so no write of any account starts meanwhile. Uncapped, one letter on 10,000 readings moved 7 MB; with documents
      of 4.7 and 16.7 KB it moved 47 and 167 MB and took p95 147 and 349 ms. N was chosen by measurement (10,000 readings, documents
      averaging 16.7 KB, the worst p95 of three 1 or 2 character words that most readings hold): 1,000 took 90 ms, 2,000 took 103
      (110 and 112 when measured again), 3,000 took 137, all 10,000 took 349; a selective 2-character word costs 115 whatever the
      cap (`strpos` has no index), and 2,000 is the largest round number that keeps the broad words under that; at 4.7 KB the worst
      of them takes 60 to 72 ms. The cap counts
      readings, not bytes: 2,000 readings of 100 KB would still move 200 MB (a `shortcut:` in `fts.ts`, with the upgrade). The cap
      was decided on 2026-12-11 (main, after review R1: option (b) of the S2 notes); its number was taken by measurement.
    - **Snippets.** `snippet()` takes its ranges from `matchRanges(text, foldTokens(q))` on both backends (`cafe` marks `Café`, `ss`
      marks `ß`); the window is the one it was, except that an edge inside a surrogate pair steps out of it.
    - **Tags and cards.** The tag filter and the card hits of `/api/search` compare `foldForSearch(name)` with `foldForSearch(text)`
      in TypeScript (the former `toLocaleLowerCase` fold depended on the server locale; SQLite changes with it, and the card hits
      share the fold of the tags). A text that folds to nothing (a lone combining mark, a zero-width space) finds no tag and no card.
    - **MCP.** `search_readings` under redaction checks `foldTokens(q)` against `foldForSearch(redacted text)`.
    - **The cursor.** A list cursor whose id holds U+0000 is refused with the 400 of any foreign cursor (PostgreSQL text cannot hold
      one, and a cursor is made by the server).

## Not done (owned elsewhere)
The boot `show_trgm` warning (`db/boot-pg.ts`, track H1b); calling `rebuildSearch` after a
copy (`seshatctl db migrate`, track C1) and after a Node upgrade (nothing detects the Unicode version yet); porting the PostgreSQL
block of `search/fold.diff.test.ts` onto the adapter (it still drives its own scratch table, and stays green); whether managed
PostgreSQL offerings allow `pg_trgm`.

*Amended 2026-12-12 (end of Tier 4).* The boot warning is built (`354dbacb`: one warning when `show_trgm` of a Chinese word is empty or the
extension is missing). `rebuildSearch` is called after a load by `seshatctl db import` and `db migrate` (`95b0c5d9`, `dbtool/reindex.ts`).
Still not done: a rebuild after a Node upgrade (nothing detects it, and no command runs it alone); the PostgreSQL block of
`fold.diff.test.ts` on the adapter (not checked); managed PostgreSQL and `pg_trgm` (not verified).

## Tests
`apps/server/src/search/index.test.ts` (10 tests; 9 on SQLite, where the fold test is PostgreSQL-only): index, replace, drop for
both kinds; every field; Chinese tokens of 1, 2 and 4 characters; `%`, `_` and `\` literal in short and long tokens; NUL in a field;
the 16-token cap; blank queries; the fold on PostgreSQL (case, ß, accents, half-width kana); `rebuildSearch` after the rows were
dropped and an orphan added, twice; through the routes, a trashed interpretation leaves the index and comes back on restore (P10),
and a purged reading and person leave no search row (the older P10 and purge tests of the index are sqlite-only). `apps/server/src/db/schema-pg-catalog.test.ts` (3 tests, PostgreSQL). `scripts/db-generate.test.ts`
(a pairing test for `PG_ONLY`). The query side (decision 12): `search/{snippet,relevance,relevance-cap,tag-fold}.test.ts`,
`mcp/search-fold.test.ts` and `readings/list-cursor.test.ts` run on both backends (the cases of one backend are marked), and
`search/relevance-perf.test.ts` is opt-in (`SESHATLAS_PERF=1`: 10,000 readings, p50 and p95 per length of query and filter, the cap
on the real number, documents of 4.7 and 16.7 KB).
