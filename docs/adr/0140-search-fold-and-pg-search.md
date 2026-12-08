# ADR-0140: One search fold for both backends, and the PostgreSQL search contract

Status: accepted, 2026-12-09 (M11, decision 31; search-fold track). Built: `foldForSearch` and friends in
`packages/core/src/search/fold.ts` (tests `fold.test.ts`), the differential proof `apps/server/src/search/fold.diff.test.ts`.
Not built: the PostgreSQL search adapter and every server call site (M11.2, after the async data layer). Plan:
`docs/ideas/m11-postgres.md` section 5.2. ADR-0008 (FTS5 tokenization) stays in force for SQLite; nothing of the shipped
SQLite search changes in M11. Handoff with commands and numbers: `docs/handoffs/m11-search-fold.md`.

## Context
PostgreSQL has no FTS5. The contract to keep (plan 5.2): substring match in any language, case and accent insensitive,
every token must match (at most 16), 1-2 character tokens work (Chinese words), only accepted non-deleted
interpretation text is indexed (P10, in TypeScript), snippets computed in JavaScript, no external service (P7). The plan:
one plain table per kind, a `doc` column folded in TypeScript by one shared function, `LIKE` per token, an optional
`pg_trgm` GIN index. This ADR fixes the fold, the SQL shapes and the measured differences from FTS5.

How SQLite folds today (read 2026-12-09): FTS5 `tokenize = 'trigram remove_diacritics 1'` (case-insensitive by default)
over the raw columns, nothing folded in TypeScript (`name_key` and `foldName` serve entity ordering and mentions, not
search). `tokenize()` in `search/fts.ts` NFC-normalises the query, splits on `[\s\p{Z}]+`, strips `\p{Cc}`, keeps the
first 16, removes duplicates; tokens of 3+ code points go to `MATCH` as quoted strings, shorter ones to
`col LIKE '%tok%' ESCAPE '\'` on each column. Measured: that `LIKE` folds ASCII case only and no accents at all, so
`é` finds `Café`, `É` does not, and `cafe` does (through the trigram path); `remove_diacritics` covers Latin letters only.

## Decisions
1. **One fold, `foldForSearch(text)`, on the write path (the `doc` column) and the read path (query tokens).** Pure,
   deterministic, isomorphic (only `normalize`, `toUpperCase`/`toLowerCase` and Unicode property escapes; no Node API, no
   locale), idempotent. In order:
   1. lone surrogates become U+FFFD (what a UTF-8 database stores for them anyway);
   2. NFKD: full-width and half-width forms, ligatures (ﬁ, ĳ), superscripts, circled and mathematical letters, Roman
      numerals, ℡ and ㎒, CJK compatibility ideographs and Kangxi radicals to their plain characters;
   3. dropped: `Default_Ignorable_Code_Point` (zero-width space and joiners, soft hyphen, BOM, variation selectors, bidi
      controls), control characters other than `White_Space` (NUL among them), and nonspacing marks (`Mn`) of the
      Inherited script (the combining diacritics of Latin, Greek and Cyrillic, the Arabic harakat) or of Hebrew (points);
      not the kana voicing marks U+3099/U+309A, and not the vowel signs and viramas of Indic scripts or the Thai marks,
      which spell the word;
   4. `toUpperCase()` then `toLowerCase()` (no locale): this is simple plus most of full case folding, and folds
      Turkish ı to i and old Cyrillic ᲀ to в;
   5. mapped: ß to ss (ẞ comes back from step 4 as ß), ς to σ (a word-final Σ lower-cases to ς), the stroke letters
      ø ł đ ħ ŧ to o l d h t, æ to ae, œ to oe, the typographic apostrophes ‘ ’ ‛ ʼ ′ to `'` and the dashes
      U+2010, U+2012 to U+2015 and U+2212 to `-` (as redaction does, ADR-0034);
   6. NFC: Hangul syllables and voiced kana are recomposed (ｶﾞ becomes ガ).

   Choices this makes: **Turkish** I, i, İ and ı all fold to i (no locale; a Turkish reader loses the dotted/dotless
   distinction, as accent folding already loses ş/s). **German** ß equals ss. **Greek** final sigma equals sigma; the
   iota subscript is dropped as an accent (ᾳ is α), so the all-capitals spelling ΑΙ, which writes the iota as a letter,
   is the one case pair that does not fold together (pinned by a test over every code point). **Cyrillic** й is и and
   ё is е (the breve and diaeresis are accents under NFKD). **Japanese** ガ stays apart from カ; half-width ｶﾞ is ガ.
   **Chinese**: Han characters are not touched; Simplified and Traditional are **not** unified (塔罗 does not find 塔羅),
   which is out of scope. **Whitespace and punctuation** stay in place and in order (NFKD turns exotic spaces into
   U+0020 and full-width punctuation into ASCII); a token never contains whitespace, so whitespace in a document only
   separates. **Unicode version**: the fold follows the engine (Node 24 ships Unicode 17, ICU 78). Normalization and case
   mappings are stable for assigned characters, but the dropped set rests on `Script`, `General_Category` and
   `Default_Ignorable_Code_Point`, which Unicode may still revise for an existing character, and a character assigned
   later folds as itself on an older engine. Both paths run on the server, so one engine folds both sides; after a Node
   upgrade that raises the Unicode version, `rebuild()` the PostgreSQL search tables. A browser may use the fold for
   highlighting only.
2. **Tokens: `foldTokens(query)`.** Split on `[\s\p{Z}]+` as typed, fold each token, split again on `White_Space` (NFKD
   turns a spacing accent such as ¨ into a space), drop empties, keep the first 16 (`MAX_SEARCH_TOKENS`), remove
   duplicates. All must match (AND). An empty list means no query (today `matchingRowids` returns undefined and the
   list is empty; PostgreSQL does the same).
3. **Document: `searchDocument(fields)`** is the fields folded and joined with `\n`. No token contains `\n`, so no match
   spans two fields, as FTS5 matches within one column.
4. **PostgreSQL tables (M11.2 builds them, through the schema generator and the `.lock` rule).** One plain table per kind,
   the FTS5 columns kept as written (the list reads `interpretations` and `entities` back for snippets,
   `readings/list.ts:218`) plus `doc`:
   ```sql
   CREATE TABLE readings_search (seq bigint PRIMARY KEY,            -- = readings.seq, as the FTS5 rowid is today
     question text NOT NULL, context_notes text NOT NULL, tags text NOT NULL, cards text NOT NULL,
     interpretations text NOT NULL, entities text NOT NULL, doc text NOT NULL);
   CREATE TABLE entities_search (seq bigint PRIMARY KEY,            -- = entities.seq
     name text NOT NULL, aliases text NOT NULL, summary text NOT NULL, stories text NOT NULL, doc text NOT NULL);
   CREATE EXTENSION IF NOT EXISTS pg_trgm;                          -- trusted: a database owner may create it
   CREATE INDEX readings_search_doc_trgm ON readings_search USING gin (doc gin_trgm_ops);
   CREATE INDEX entities_search_doc_trgm ON entities_search USING gin (doc gin_trgm_ops);
   ```
   The index is optional: without `pg_trgm` search is still correct (sequential scan). The database is created
   `CREATE DATABASE x TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'` (verified on
   19.0). `pg_trgm` makes trigrams of Han text there (`show_trgm('灯塔项目')` has 5) and under `en_US.utf8` (the same 5),
   but **none under libc `C`**, which leaves the index useless for Chinese (still correct). Boot runs
   `SELECT cardinality(show_trgm('灯塔项目')) > 0` and logs a warning when it is false.
5. **Query shape.** Tokens t1..tn (n at most 16), each a condition, AND-ed, joined to `readings r ON r.seq = s.seq` with
   the user filters as today:
   - a token of **3 or more code points**: `s.doc LIKE '%' || $k || '%' ESCAPE '\'` with `$k = likePattern(t)` (`%`, `_`
     and `\` escaped; in a JavaScript template literal the SQL is written `ESCAPE '\\'`);
   - a token of **1 or 2 code points**: `strpos(s.doc, $k) > 0` with `$k = t` as it is (no wildcards to escape).

   **Name trap:** core `likePattern` returns the escaped token **without** wildcards (they are in the SQL); the private
   `likePattern` in `search/fts.ts` returns `%tok%`. Swapping one for the other silently turns a substring search into an
   exact match (no rows, no error).

   **Deviation from the plan's "LIKE for every token", from a measurement:** a trigram index cannot serve a pattern with
   no trigram, and when the plan is generic (a named prepared statement after five runs, or `plan_cache_mode =
   force_generic_plan`) the planner cannot see the pattern and picks a full GIN scan: 131 ms for a 2-character Han token
   against an 11 ms sequential scan, 189 ms for `...`. `strpos` is never index-eligible, so short tokens always scan.
   Search statements are also **never prepared by name** (Drizzle on node-postgres sends unnamed statements, planned
   with the values, which is what makes the planner choose a sequential scan for a 3+ token without trigrams, such as
   `...` or emoji). Both shapes return exactly the fold's rows (decision 9).
6. **NUL (U+0000), which PostgreSQL `text` rejects.** `doc` never holds one: the fold drops every control character other
   than whitespace (the PostgreSQL proof inserts a corpus with NUL rows). The unfolded columns of the search tables come
   from records that may hold NUL (SQLite accepts it, no API check today, plan 2.4): the PostgreSQL search adapter's
   `indexReading`/`indexEntity` remove U+0000 from them (M11.2). NUL in the records themselves is the dump preflight's
   fitness scan (M11.3) and input validation (M11.4). On SQLite, a NUL ends a `LIKE` comparison, so the rest of that
   column is not searched by short tokens today (class (b) below).
7. **Relevance: `searchScore(doc, tokens)`**, non-overlapping occurrences of all tokens over the square root of the
   `doc` length in UTF-16 units, computed in TypeScript over the candidate rows; readings sort by score descending, then
   `occurred_ms` descending, then `id` descending, and page by offset as the relevance cursor does today (`{ o }`).
   Entities have no relevance sort. Measured against `bm25` on the rows both find: the first five agree for content
   words (moon, lighthouse, tarot, strasse, 塔罗关, the, café, ガイド, οδοσ) and differ for a word in nearly every row
   (`and`: no saturation and no idf, so long rows that repeat it rank with short ones). Cost not measured: the relevance
   sort fetches `seq, occurred_ms, id, doc` for every candidate row of the user (M11.2 measures it on 10,000 readings
   and caps it if needed, saying so).
8. **Snippets: `matchRanges(text, tokens)`** on the original text: `foldWithOffsets` cuts the text into runs that fold
   independently (a code point and every following one that folds to nothing or whose NFKD starts with a mark or a
   Hangul vowel or final jamo), so the folds of the runs concatenate to the fold of the whole text (proven for every such
   code point in ten contexts and for all three-character strings of a 27-character alphabet), and each folded unit
   knows its run. A match `[a, b)` in the folded text is `[from[a], to[b - 1])` in the original: `ss` marks `ß`, `cafe`
   marks `Café`, `ガイド` marks `ｶﾞｲﾄﾞ`. Cost: 0.12 to 0.14 ms for a 1.6 KB field (Latin, or Latin with Han), with
   each character's join test and each run's fold computed once per call; 1.5 ms without that memo. Today `snippet()` uses a `giu` regex on the original text, which folds no accent:
   `cafe` finds `Café` but its snippet is null (pinned in the differential test). M11.2 keeps the window logic (first
   field with a range, width 160, start a third before) and takes the ranges from `matchRanges`. Snippets are
   presentation shared by both backends: switching them improves SQLite too without changing which rows match
   (recommended; the orchestrator decides, since the brief keeps SQLite behaviour unchanged in M11).
9. **The differences from FTS5 are the contract for the PostgreSQL side** (`fold.diff.test.ts`: 554 documents built from
   100 seed phrases, in `readings_fts` made by the real migrations; 2,655 single-token and 84 multi-token queries; counts are (query, document)
   pairs and pinned in the test):

   | Class | Reason | Pairs |
   |---|---|---:|
   | same | both find it | 31,226 |
   | (a) the fold goes further, by design | compatibility forms (full-width, ligatures, half-width kana, superscripts, ⅻ, ℡, 𝐀): short / long / mixed | 12,917 / 2,645 / 13 |
   | | letters NFKD keeps whole (ß=ss, ø ł đ ħ ŧ, æ, œ) and typographic `'` and `-` | 3,482 / 625 / 2 |
   | | invisible characters (zero-width, soft hyphen, BOM, variation selectors, ZWJ in emoji) | 283 / 68 / 5 |
   | | a token that folds to nothing no longer has to match | 47 |
   | (b) FTS5 falls short of its own contract, or surprises | accents: 1-2 character tokens go through `LIKE`, which ignores none; `remove_diacritics` knows Latin only (not Greek tonos, ё, й, ї, Hebrew points, harakat) | 18,769 / 459 / 12 |
   | | case: `LIKE` folds ASCII only (É, Σ, Ж); the trigram path misses Turkish ı/I, the lower-cased İ, Cherokee, Georgian Mtavruli | 2,700 / 167 / 3 |
   | | decomposed (NFD) text: `LIKE` compares code points | 299 / 75 |
   | | a NUL ends SQLite `LIKE` | 60 |
   | | FTS5-only: a lone accent, ZWSP or VS16 finds the rows holding it (the fold has no query left) | 45 |
   | | FTS5-only: カ finds a decomposed ガ or half-width ｶﾞ, never a precomposed ガ | 18 |
   | (c) the fold is wrong | | **0** |

   How to read (c): the classifier can call a row wrong only when the fold **misses** it (a row only FTS5 finds); there
   are 63 such pairs, both FTS5 artefacts, so the fold misses nothing FTS5 rightly finds. A row only the fold finds is
   placed in a category by the first fold step that makes it match; those categories were accepted as a whole, on the
   reasons above and on samples read by hand, not pair by pair. During the work the brute-force tests
   found two gaps in the first fold design, fixed before the differential run: lower-casing alone missed ı/I and the old
   Cyrillic letters ᲀ to ᲈ (now upper-then-lower), and a per-character offset map would have split ｶ from ﾞ (now runs).
   On PostgreSQL 19.0, with a builtin `C.UTF-8` database and `pg_trgm` 1.6, every query returns exactly the fold's rows,
   in both shapes (all-LIKE and decision 5), by sequential scan and with the GIN index forced (`enable_seqscan = off`).
10. **Speed (PostgreSQL 19.0 on kiri, 10,000 generated documents, median of 9 runs, server execution time).**
    Natural text (1,636 bytes per document, table 19 MB, GIN 9.3 MB): a 5-letter Latin token in 10 rows 13.2 ms
    without the index, **0.019 ms** with it; one in no row 19.5 ms against 0.007 ms; a 3-character Han token 14.5 ms
    against 0.016 ms; a 2-character Han token about 15 ms either way (sequential scan); a token in every row 3.4 ms by
    sequential scan, 5.1 ms by index. High-entropy pseudo-words (1,507 bytes, table 16 MB, GIN **71 MB**): 10.2 to 11 ms
    for every token without the index; 0.015 to 0.018 ms for 3+ characters (Latin or Han) with it, 6.5 ms for a token in
    5,000 rows; 1-2 characters 11.5 ms (the planner chooses a sequential scan); a 2-character Han AND 5-letter Latin query
    0.027 ms (the index serves the long token). This confirms plan 5.2 (9 ms and 0.06 ms on 18.6) in order of magnitude;
    the index is 0.5 to 4.4 times the table, depending on how many distinct trigrams the text has.
11. **SQLite later adopts the shared fold (recommended, not in M11).** Keep FTS5 and its trigram index but index the
    folded `doc` with `tokenize = 'trigram case_sensitive 1'` (no second fold), match `foldTokens` output (3+ by `MATCH`,
    1-2 by `instr`), and the two backends return the same rows by construction; the differential test then asserts
    equality, and every (b) row above is fixed on SQLite. Cost: one migration that rebuilds both FTS5 tables and a
    reindex of every reading and entity at the next boot (seconds to minutes on a large journal; the index is derived
    data, so nothing is lost), the FTS5 query builder rewritten, and the search tests' expectations for the (b) cases
    updated. SPEC 8.5 still holds (FTS5 trigram). Until then the two backends differ exactly as in decision 9.
12. **What M11.2 does with the FTS call sites (seen at HEAD, 2026-12-09).** One interface (plan 5.2: `indexReading`,
    `removeReading`, `indexEntity`, `removeEntity`, `matchReadings`, `matchEntities`, `rebuild`, `eraseDeleted`), one
    function that builds the six reading fields and the four entity fields for both backends (P10: accepted,
    non-deleted interpretation bodies in `created_at` order; live entity names and aliases; card names in every locale
    plus the cast search text; live stories), each backend storing them its way. Call sites:
    - query side: `readings/list.ts` (join on `rowid`, `f.rank` order, reads `readings_fts` back for snippets at :218),
      `entities/list.ts` (`ftsRowids('entities_fts')`), `llm/bundle.ts` and `mcp/tools-readings.ts`
      (`matchingRowids`, `r.seq IN (SELECT rowid ...)`; the MCP tool also lower-cases `tokenize()` output itself at
      :112 for its highlights, which becomes `foldTokens`), `search/routes.ts` (tag filter with `instr()` and its own
      `fold` = NFKC plus `toLocaleLowerCase`, which depends on the server locale: a candidate for `foldForSearch`);
    - write side: `readings/store.ts` (`reindexReading`), `entities/store.ts` (`reindexEntity`, `reindexReadingsOf`),
      `readings/purge.ts` (`dropReadingIndex`), `people/purge.ts` (`dropEntityIndex`), `entities/purge.ts` (raw
      `DELETE FROM entities_fts` at :548), and the reindex callers in `entities/routes.ts`, `entities/transfer/commit.ts`,
      `annotations/routes.ts`, `llm/routes.ts`, `mcp/queue.ts`, `mirror/import.ts`, `perf/seed.ts`;
    - setup: FTS5 `secure-delete` in `db/open.ts` and `db/sqlite.ts`, migrations `0001_fts.sql` and
      `0003_entities_fts.sql`; `schema-pg-catalog.test.ts` leaves the FTS tables out of the parity check;
    - tests that touch the FTS tables directly: `search/search.test.ts`, `search/mu6-fts-scope.test.ts`,
      `readings/purge.test.ts`, `account/*.test.ts`, `db/migrate.test.ts`, `mirror/mirror.test.ts`,
      `entities/{privacy,property,spellings}.test.ts`, `mcp/p10.test.ts`, `test/cross-user/testing.ts`,
      `entities/transfer/testing.ts`.

## Not done (owned elsewhere)
The PostgreSQL search adapter, its schema entries and migration, `rebuild()` and the boot check (M11.2); the switch of
`snippet()` to `matchRanges`; relevance cost on a large journal; NUL validation of the records (M11.3, M11.4); SQLite
adopting the fold (decision 11, after M11, needs the orchestrator's or owner's go).

## Tests
`packages/core/src/search/fold.test.ts` (51 tests): examples per script and trap; over every code point (U+0000 to
U+10FFFF): idempotent, lower case, no NUL, control or lone surrogate in the output, and case-insensitive except the
iota subscript; concatenation keeps every part except after a joining character; `foldWithOffsets` equals
`foldForSearch` around every code point that can join a neighbour and for all three-character strings of tricky
characters; offsets map back to runs; `matchRanges`, `foldTokens` (16-token cap before duplicates, re-split, empties),
`likePattern`, `searchScore`. `apps/server/src/search/fold.diff.test.ts`: decision 9 (SQLite always; PostgreSQL when
`SESHATLAS_TEST_DATABASE_URL` is set, in its own scratch database).
