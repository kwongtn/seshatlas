# T3-K working notes: the entity pages read the owner's readings only, and a NUL in the search text (2026-12-10)

Agent: Sonnet 5.5 with the advisor (called before the code and before the hand-back). Branch `m11-t3` of the scratch clone; nothing was pushed.
Source: the independent review of the PostgreSQL port (B1 and N2; the reviewer's files are scratch, the facts are restated here).
All strings in the tests are throwaway values; no value a person wrote is in a log line, an error text or a test title.

## The problem
PostgreSQL's `jsonb` refuses a JSON document that holds `\u0000` or an unpaired surrogate escape in any string, so `r.reader::jsonb` (the `jsonAt` fragment) fails the whole query that
casts one such row. `readingIdsOf` and `readingCounts` (entities/store.ts) had no `user_id` condition (their `// scope:` comment said "readings naming an entity the caller owns"), so
they cast the `reader` of EVERY reading of EVERY account, and one account's anonymous-reader label (a person's text, up to 100 characters) failed `GET /api/entities`, the entity
page, the entity export, `DELETE`/restore/`PATCH` of an entity (the reindex), the transfer list and `reindexReadingsOf` for every other account that had an entity. It was also a
scan of all accounts' readings. T3-J's codec (`8decd4a7`) now cleans such strings at write time; this work is the isolation, which holds for a row that is already stored.
Second finding (N2): `GET /api/search?q=%00` and `tagCounts(ctx, user, 'b\u0000')` failed on PostgreSQL with 22021 (a NUL in a bound text), where SQLite answered with no rows.

## What I changed
1. `apps/server/src/entities/store.ts`
   - `readingIdsOf(db, userId, entityId)`: `WHERE r.user_id = ${userId} AND (querent OR reader OR mention)`. The OR group is parenthesised.
   - `readingCounts(db, userId, ids)`: `r.user_id = ${userId}` on all three arms of the UNION (only the reader arm casts, the other two are for the scan and the scope).
   - `reindexReadingsOf(app, db, userId, entityId)` passes the owner on. `patchEntity` passes `row.user_id`.
   - The `// scope:` comments are gone: the statements now hold `userId`, which is what `scripts/check-user-scope.mjs` looks for. A one-line comment says why the condition is an
     equality on the readings scan (the review showed that a semi-join `r.user_id IN (SELECT e.user_id ...)` did NOT hold the cast back for `readingCounts`).
2. The callers, each with the owner it already held: `entities/routes.ts` (`setDeleted`, after `ownEntity`: `uid(req)`), `entities/transfer/commit.ts` (`writeEntities`: `userId`),
   `entities/export.ts` (`uid(req)`), `entities/transfer/related.ts` (`travelling`: `userId`, the same variable its next query filters by), `entities/list.ts` (`userId`),
   `entities/page.ts` (`userId`). A grep finds no other caller (tests: only `db/fragments-sites.test.ts`, updated: it reads the account id from `users`).
3. `apps/server/src/entities/json-isolation.test.ts` (new, portable, 8 tests): see Evidence.
4. `apps/server/src/search/routes.ts`: the local `fold` drops U+0000 (`.replaceAll('\u0000', '')`, the string form because Biome flags a control character in a regex).
   `apps/server/src/search/tag-counts.test.ts` (portable): one new test.

## Decisions
- **Parameter order `(db, userId, ...)`**, as `allocatePseudonym`, `missingEntities` and `mentionTargets` in the same file. Both new parameters are strings, so a swapped call compiles:
  I checked each call by hand (the diff is seven one-line changes). The new test would catch a swap in the direct calls, the list, the page and the export. A swapped `reindexReadingsOf`
  call would only skip the reindex (every response stays 200): `readings/entities.test.ts` (rename, trash, restore, then search; ran green on SQLite) catches that for `routes.ts` and `patchEntity`;
  the call in `transfer/commit.ts` has no test that searches after an import that renames an entity, so that one was checked by reading only (`userId` is the third parameter of `writeEntities`).
- **The equality is on every arm**, not only the arm that casts: it also removes the full scan of all accounts' readings, and a dropped condition on any arm is then a visible failure.
- **`userId`, not `root.user_id`, in `related.ts`**: `travelling` already filters its second query by the same `userId`; the callers hold the entity through `ownEntity`.
- **A third account in the test.** The brief said a removed condition could only fail on PostgreSQL. A third account that owns no reading, asking for the entity's readings, must find none:
  that fails on SQLite as well when ANY arm loses its condition, so the account scope is pinned on both backends, and the poison pins the cast on PostgreSQL.
- **The poison is written raw** (`UPDATE readings SET reader = <text>`, the text holding the six ASCII characters `\ud800` or `\u0000`; never a lone surrogate character, which node-pg
  would turn into U+FFFD and leave the row clean). The test first asserts that the stored text is the escape as written and that the one fragment both queries use REFUSES the row on
  PostgreSQL (22P02 or 22P05) and answers on SQLite, so a later codec or fragment change cannot turn the proof into a vacuous pass.
- **A's reading stays live** (not trashed): the reader arm tests `deleted_at IS NULL` before the cast, so a trashed poisoned row might never be cast and the mutation would not show.
- **The fold: one `.replaceAll`, no `wellFormed`.** Only U+0000 matters for a needle (a lone surrogate becomes U+FFFD in the driver on both backends).
  Behaviour of a needle that holds only NULs: it is the empty needle, which every name holds. `GET /api/search?q=%00` on SQLite was 200 with no cards and no tags; now it is 200
  with the first ten cards and all tags (readings: none, as before). `q=wor%00` is the same answer as `q=wor`. Said here so nobody is surprised; not special-cased (the brief asked for one `.replace`).

## Evidence
Commands (clone root unless noted; PostgreSQL runs set `SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url)` and `SESHATLAS_TEST_DB_PREFIX=m11k_`):
```
cd apps/server && corepack pnpm exec vitest run --project server --maxWorkers=2 src/entities/json-isolation.test.ts src/db/fragments-sites.test.ts src/search/tag-counts.test.ts
corepack pnpm test:pg --maxWorkers=2 json-isolation fragments-sites tag-counts
```
- Biome on my paths (clean); `tsc --noEmit -p apps/server` (clean); the five `node scripts/check-*.mjs` guards (all ok: async-misuse, db-access, user-scope, sql-portability, no-randomness).
- SQLite: `json-isolation` 8 tests, `fragments-sites` 6, `tag-counts` 3, all green. Wider focused run before the fold commit: `src/entities` (31 files), `readings/entities.test.ts`, `search/tag-counts`,
  `search/mu6-fts-scope`, `db/fragments-sites`, `test/cross-user/matrix.test.ts`: 36 files, 845 tests, green. `src/search`: 4 files, 19 passed, 1 skipped.
- PostgreSQL 19: `json-isolation` 8 + `fragments-sites` 6 = 14 green; `tag-counts` 3 green. `src/entities/` + `search/tag-counts` + `db/fragments-sites`: 22 files, 498 passed, 2 failed.
  The two failures are NOT from this change: `entities/entities.test.ts` ("... full text finds live ones only") and `entities/m11-claims.test.ts` ("a purge and its preview with every scrub ...")
  call `GET /api/entities?q=`, which runs the entity full-text search (`MATCH`, `entities/list.ts:66`, 42601), not ported to PostgreSQL yet. With the old code of the seven entity files in the
  scratch copy the same two fail the same way.
- Mutations, run in an APFS copy of the clone (`scratchpad/m11/k-copy`, never in the clone; each result is the whole `json-isolation` or `tag-counts` file):

  | Mutation | SQLite | PostgreSQL 19 |
  |---|---|---|
  | none (baseline in the copy) | 8 passed | 8 passed |
  | M1 `readingIdsOf` without `r.user_id` | 2 failed (the third account finds the entity's readings) | 8 failed: 22P02 and 22P05 at `entities/store.ts:311` (list, page, export, transfer list, reindex, counts) |
  | M2 `readingCounts` reader arm without `r.user_id` | 2 failed (counts 1, expected 0) | 6 failed: 22P02 and 22P05 at `entities/store.ts:624` |
  | M3 `readingCounts` querent arm without `r.user_id` | 2 failed (third account) | 2 failed (third account; this arm does not cast) |
  | M4 `readingCounts` mention arm without `r.user_id` | 2 failed (third account) | 2 failed (third account) |
  | F1 `fold` keeps U+0000 | 1 failed (`[]`, expected the tags of `wor`) | 1 failed: 22021 |

- Query plans on PostgreSQL 19 (41 readings, `ANALYZE`d; the same statements as `store.ts`): `readingIdsOf` is a Seq Scan with `Filter: ((user_id = $) AND ((querent_key = $) OR ((reader)::jsonb #>> '{id}') = $ OR (ANY (id = hashed SubPlan))))`,
  and the same with index and bitmap scans switched off; `readingCounts` reader arm is `Filter: ((deleted_at IS NULL) AND (user_id = $) AND (((reader)::jsonb #>> '{id}') = $))`. In both the equality is
  evaluated before the cast (the planner orders the cheap quals first, and with an index on `(user_id, ...)` the other accounts' rows are not fetched at all).

## Found, not fixed
1. **A row that is already poisoned still fails its OWN account's entity pages on PostgreSQL** (`readingIdsOf(A)` casts A's own rows). That is the write boundary (T3-J's codec, for new rows)
   and the dump preflight (for rows carried over); nothing rewrites a poisoned row that is already in a PostgreSQL database.
2. **The equality-before-cast order is the planner's, not a SQL guarantee** (the PostgreSQL manual says the order of evaluation of subexpressions is not defined). The plans above and the
   probes show it holds; a `CASE WHEN r.user_id = $ THEN ... END` would force it. Not done: the reviewer proved the plain equality, and the `user_id` index makes it the first filter in practice.
3. **Other places that cast documents across accounts, named by the review, not mine:** S1 `entities/purge.ts:274-281` (the idle revision filter casts `revisions.snapshot`, scoped only by a semi-join),
   S2 `jobs/run.ts:217` (`latest` casts every `mirror.*` job row), N1 `mcp/queue.ts:132` (`interpretations.author` under a join plan). I did not probe `hiddenSql` (`mcp/visibility.ts`), `llm/bundle.ts`
   `relatedFilterSql`/`namesNone` or `readings/list.ts` `involves`, which cast `r.reader` in statements that carry `r.user_id =` from their callers; the reviewer's probe passed `GET /api/readings?entity_id`.
4. The header of `db/fragments.ts` says "Documents of ids and fixed words cannot hold one": not true of `readings.reader` (an anonymous reader's label). The orchestrator corrects it (not mine to edit).
5. `GET /api/search` on PostgreSQL still fails at `MATCH` (full text); only `tagCounts` was proved directly, and the card hits (`cardHits` uses the same `fold`) are in-memory.

## Not checked
- The full `corepack pnpm check`, `pnpm e2e`, the Docker image; the orchestrator runs the first.
- `corepack pnpm mutation:user-scope` was not run: the one anchor in `entities/store.ts` is the text of `ownEntity`'s comparison (`if (!row || row.user_id !== uid(req) || ...`), which I did not touch (it is still there once);
  none of the other anchors is in a file I edited.
- The `reindexReadingsOf` call of `transfer/commit.ts` has no test that proves the reindex (see Decisions); read, not run.
- The plans are from a tiny table (41 readings of one account, one of another); no realistic volume. No timing was measured.
- The web UI and the other entity routes that do not call these three functions.

## Files changed
`apps/server/src/entities/store.ts`, `entities/routes.ts`, `entities/export.ts`, `entities/list.ts`, `entities/page.ts`, `entities/transfer/commit.ts`, `entities/transfer/related.ts`,
`apps/server/src/db/fragments-sites.test.ts`, `apps/server/src/entities/json-isolation.test.ts` (new), `apps/server/src/search/routes.ts`, `apps/server/src/search/tag-counts.test.ts`,
`docs/handoffs/m11-notes/t3-K.md` (this file).

## Commits
- `be201533` fix(server): the entity pages read the entity owner's readings only: another account's reader that jsonb refuses no longer fails them on PostgreSQL (M11)
- `ad0414d9` fix(server): a NUL in the tag or card search text no longer fails the tag count on PostgreSQL (M11)
- the commit of this file (docs).
