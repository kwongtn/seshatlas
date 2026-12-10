# Review T4-R1: search on PostgreSQL (S1, S2, S3)

Reviewer R1, Opus, 2026-12-11. Read-only review of the committed state of branch `m11-t4` at `1e21cfa6` (base `24da079c`). Two throwaway
tests were written, run and deleted: `zz-r1-explain` (PostgreSQL, 10,000 seeded readings) and `zz-r1-probe` (both backends). Scratch
databases used the prefix `m11r1_`; none remain.

## Findings

### Blocker (by the brief's rule "SQLite behaviour must not change"; the impact is cosmetic and limited to the account's own data)
1. **A query that folds to nothing lists ten cards and every tag, on both backends.**
   - Where: `search/routes.ts:49-56` (`tagCounts`: `needle = fold(contains)`, then `fold(n).includes(needle)`) and `:89` (`cardHits`: `needle = fold(q.trim())`).
   - Input: `GET /api/search?q=%CC%81` (a lone combining acute) or `q=%E2%80%8B` (a zero-width space). Neither is removed by `trim()`, so `min(1)` passes.
   - Wrong result: the readings are empty, which is right, but `cards` has 10 entries and `tags` is `["family","work"]`, which is every tag of the account. On SQLite the same query used to give 0 cards and 0 tags.
   - How I know:
     - Ran: `zz-r1-probe`, on SQLite and on PostgreSQL. Both printed `readings 0 cards 10 tags ["family","work"]`. The control query `zzqq` gave `0 / 0 / []`.
     - The old SQLite result is reasoned from the old function, not run against the base. I ran the old fold in node: `NFKC + toLocaleLowerCase` keeps `́` and `​`, and `'work'.includes(...)` is `false`.
   - Why it is a regression: `foldForSearch` turns these characters into `''`, and every string includes `''`. S2's brief authorised the tag fold, not this edge.
   - Fix: return `[]` from `tagCounts` and `cardHits` when the folded needle is empty, as `foldTokens` already does for readings.

### Should-fix
2. **The relevance candidates have no cap, so one broad query moves the whole diary's text into the process.**
   - Where: `readings/list.ts:171-199` (`relevanceRows`, no `LIMIT`). This builds on S2's "Open for the owner"; I add a measurement and a consequence.
   - Measured on PostgreSQL, 10,000 seeded readings: the query `e` has 10,000 candidates and 7.12 MB of `doc` (`sum(octet_length(doc))`). `工作` has 4,500 candidates and 3.2 MB.
   - Derived, not run: 100,000 readings with documents of 4.7 KB (S2's padded case) come to about 470 MB in one JavaScript array per request. At S2's measured cost of about 3 ms per MB, that is about 1.4 s per request.
   - Reasoned, not run: the fetch is a root statement, and `db/mutex.ts:146-147` serialises "transactions, and root statements against them". So for that whole time no write of any account can start, on a server shared by up to `MAX_USERS` accounts. SQLite does `bm25 ... LIMIT` in SQL and does not have this cost.
   - Fix: S2's option (b), a cap of the newest N candidates in SQL after every filter. Alternatively, bound the total `doc` bytes.
3. **"Never repeats or skips" is claimed for the offset cursor, and it is not true across an edit.**
   - Where the claim appears: `readings/list.ts:168` (the doc comment), the header of `search/relevance.test.ts:3` and the test title at `:78`, and S2's ADR-0150 amendment text, which main has not applied yet.
   - Input: three readings A, B, C hold `wombatx`. Page 1 at `limit=1` shows A. Then C is edited to `wombatx wombatx wombatx`, and pages 2 and 3 are read.
   - Wrong result: the pages give `A,A,B`. C is skipped and A is repeated.
   - How I know: ran `zz-r1-probe`, with the same output on SQLite and on PostgreSQL. This is not a regression, because the offset cursor of bm25 behaves the same way; the problem is the claim.
   - Fix: add "while the matching set and the scores do not change" to the comment, the test header and the amendment before main applies it. Alternatively, document that a relevance cursor can repeat or skip a reading after an edit.
4. **The stale erase claim for PostgreSQL.**
   - Where: `search/fts.ts:157-160` says "On PostgreSQL the DELETE is the erase: the dead row version is reclaimed by (auto)vacuum".
   - Why it is wrong: ADR-0157 measured that a vacuum frees the space of a dead row without overwriting it (facts 5.2). The erase is the REPACK of `readings_search` and `entities_search` after a purge (`db/purge-tables.ts`).
   - ADR-0150 decision 7 ("deleting the row is the erase as far as the application goes", "No `eraseDeleted`") predates that rewrite and does not point to it.
   - How I know: reasoned from ADR-0157. Not run.
   - Fix: change the comment to name the purge rewrite, and add "superseded for purges by ADR-0157" to decision 7.

### Nit
5. **The annotation re-index runs after the commit, one transaction per reading.**
   - Where: `annotations/routes.ts:23-37`, called at `:95`, `:109` and `:122`, outside the transaction of the change.
   - Effect: if the loop dies partway (an `outcome_unknown`, a crash), the renamed or deleted personal card name still finds some readings, and the route answers 500 after its change committed.
   - This is pre-existing on both backends. Reasoned, not run.
   - Fix: re-index inside the transaction, or record the debt in a `shortcut:` comment.
6. **The snippet window can cut a surrogate pair** (`search/fts.ts:208-211`, `text.slice` by UTF-16 units). S2 already found this (Found 2); it is pre-existing, and listed here only for completeness.

## Checked and sound
- **P7: every query of the search tables reaches only the account's own rows before anything is returned, ordered or counted.** Read at HEAD:

  | Site | Where | What keeps it to the account |
  |---|---|---|
  | Readings list | `readings/list.ts:211-213` | `JOIN (ftsRowids) f`, with `where` = `filterConditions(userId)` (`r.user_id` at `:78`) |
  | Relevance candidates | `:181-183` | The same `from` and `where`. The score uses only the row's own `doc` (no idf). |
  | Snippet read-back | `:269`, `search/fts.ts:183-187` | By id of a page item that came from the user-filtered query |
  | Entities list | `entities/list.ts:51-59` | `e.user_id` and `e.seq IN (...)` |
  | LLM bundle history | `llm/bundle.ts:184-190` | `r.seq IN (...)` and `filterConditions` |
  | MCP `search_readings` | `mcp/tools-readings.ts:108-115` | The same |
  | Tags | `search/routes.ts:41-71` | `tags.user_id`, and the readings join carries the user filter |

  The cursors (`{s,f,o}` and the keyset) and the counts expose nothing of another account. On PostgreSQL the order no longer depends on another account at all; on SQLite bm25 still does (T10, pinned).
- **P10.**
  - What is indexed: only accepted interpretations with `deleted_at IS NULL`, in `created_at` order (`readings/store.ts:243-255`). The snippet's interpretation field is that index column, and the MCP redacted check uses `acceptedInterpretations`. Interpretations are the only table with a `pending` status.
  - Every re-index runs in the data write's own transaction: accept (`mcp/queue.ts:191`), human write, edit, delete and restore (`llm/routes.ts:265`, `:293`, `:305`, `:315`), reading create and patch (`readings/store.ts:579`, `:667`), entity trash, restore and stories (`entities/routes.ts:61`, `:100`, `:188`, `:211`), entity purge with scrub (`entities/purge.ts:652`, `:660-661`), account purge (`people/purge.ts:147`, `readings/purge.ts:86`), mirror import (`mirror/import.ts:684`, `:942`), and transfer import and merge (`entities/transfer/commit.ts:222-223`, `:344`).
  - A reject needs no re-index, because a pending item was never indexed.
  - No `catch` near these calls swallows a failed index write. I read every `catch` in those files: they rethrow, or they map errors of other statements.
- **Fold and query.**
  - `strpos` or `LIKE` is chosen by the code points of the folded token (`fts.ts:100-104`), and core `likePattern` escapes `%`, `_` and `\` with no wildcards.
  - `sql.raw` only ever receives the fixed table names (`fts.ts:73`, `:106`, `:128`, `:153-154`, `:177-178`).
  - No statement is prepared by name. Drizzle on node-postgres sends a `name` only through `.prepare(name)` (`drizzle-orm/node-postgres/session.cjs:200`), and product code has no `.prepare(` on PostgreSQL.
  - Reasoned, not run:
    - A query of only a NUL is emptied by the input rule and then refused by `trim().min(1)`.
    - A lone surrogate arrives as U+FFFD, takes the `strpos` path, and matches what the fold stored.
    - The 16-token cap is applied before duplicates are removed, on both backends.
- **Index consistency.**
  - SQLite writes a `DELETE` and an `INSERT` in a savepoint. PostgreSQL writes one upsert that removes U+0000.
  - A failed write rolls back the caller's whole transaction.
  - No foreign key cascades into `readings` or `entities`, and every delete of a reading or an entity drops its search row first.
  - `seq` is an identity column on PostgreSQL and `AUTOINCREMENT` on SQLite, so a value is never reused.
- **EXPLAIN, run on PostgreSQL 19 with 10,000 readings of `perf/seed.ts` after `ANALYZE`:**
  - The GIN index appeared in 4 of the 15 plans of 3+ tokens: the relevance plan of `garden river` (58 hits, 1.4 ms) and all three plans of `zzqxv` (0 hits, 0.26 ms).
  - `lighthouse` (19% of readings) and `压力很大` (10%) got a sequential scan, 8 to 9 ms. That is the right choice at that selectivity.
  - `...` has no trigram and got a sequential scan, 6.5 to 7.2 ms.
  - The date list and bundle plans with `LIMIT` walk `readings_timeline` with a per-row filter. `garden river` scanned 5,265 readings to fill 31 rows in 6 ms.
  - The second join to `readings_search` was removed in every relevance plan.
  - The entities plan on an empty `entities_search` took 0.006 ms.
- **SQLite unchanged except as briefed.**
  - The SQLite branch of `ftsRowids` is unchanged, and `writeIndex` issues the same two statements.
  - The changes that are authorised are: snippet ranges, the tag fold, and the MCP fold.
  - **Main to ratify:** the card hits of `/api/search` also changed fold, because they share the tag `fold` (`routes.ts:35`). The brief named the tag filter only.
- **Tests ran on PostgreSQL** (working tree; other tracks' uncommitted edits were outside these paths): `src/search`, `mcp/p10`, `entities/search-index`, `people/search-purge`, `mirror/search-index`. 11 files passed and 1 was skipped (opt-in perf); 88 tests passed and 3 were skipped.

## Not checked
- A re-index in one process racing a purge in another, on PostgreSQL. Under READ COMMITTED the reads are plain, so an upsert that lands after the purge commits could re-create a purged reading's row (question, notes). Only `rebuildSearch` sweeps orphans. Within one process the root gate serialises transactions, so this needs two processes.
- The upsert under real concurrency.
- A rare Han token through the GIN index.
- A 100,000-reading diary.
- `standard_conforming_strings = off`, under which the `ESCAPE '\'` literal would fail.
- Whether managed PostgreSQL offers `pg_trgm`.
- The SQLite runs of the five portable files (S2 and S3 report them green).
- `rebuildSearch` on a large database. That is R3's.
