> Copied from the 2026-12-10 session scratchpad when Tier 3 landed. The proof files, mutation logs, probe files and the throwaway copy of the clone that it names are not kept; the committed tests (`fragments.test.ts`, `fragments-sites.test.ts`, `pg-codecs.test.ts`, `json-isolation.test.ts`, `well-formed.test.ts` and the `m11-claims.test.ts` files) are the standing proof.

# Review: the PostgreSQL port of the raw SQL that is not search (T3-C), R-port, 2026-12-10

Reviewer: Opus, read-only. Brief: `docs/handoffs/m11-notes/briefs/T3-review-port.md`. I judged commits `3a7f04a1 7f0f62b1 2b700e9c a5a31a55 348ba98c 8001b3d7 8a306c8e af2a2b4a a3301dd0`
on branch `m11-t3`. Every mutation and probe ran in an APFS copy at `review-t3/port-copy`, reset to `ac29ab1e`. **I never touched the clone itself.**
Between `ac29ab1e` and the clone's HEAD at the end (`962db375`), no product file I reviewed changed; only tests did. The probes ran on the shared
`seshatlas-pg-test` (PostgreSQL 19) with the prefix `m11rp_`, `--maxWorkers` 1 or 2, and each scratch database was dropped by the harness.
The probe files I wrote are kept under `review-t3/probes/` (`zz-review-poison.test.ts`, `zz-review-probe2.test.ts`,
`zz-review-cost.test.ts`), with their outputs in `review-t3/probe-*.json`, `probe2-*.json`, `cost-*.json` and `mut-*.txt`. All proof values
are my own throwaway strings.

Count: **1 blocker, 2 should fix, 6 notes.**

## Findings

### B1 (blocker, proved): one person's reading makes the entity pages of every other account fail on PostgreSQL
- **Where:** `apps/server/src/entities/store.ts:310-313` (`readingIdsOf`) and `:622-626` (`readingCounts`, the reader branch). Neither query has
  a `user_id` condition (`// scope: readings naming an entity the caller owns`), so PostgreSQL casts `r.reader::jsonb` for every reading of
  every account.
- **Who can write the poison:** `readings.reader` is not "a document of ids". `Reader` (`packages/core/src/domain/reading.ts:28-39`) accepts
  `{type:'anonymous', label: z.string().trim().min(1).max(100)}`, a person's text, through `POST /api/readings`. The same holds for `querent`.
- **Proof (PostgreSQL 19, `probes/zz-review-poison.test.ts`):**
  - Account A posts a reading whose reader label holds a lone `\ud800`, or a U+0000. The answer is 201, and the stored `reader` text holds the
    `\uXXXX` escape.
  - After that, account B, which has one entity, gets 500 on `GET /api/entities`, `GET /api/entities/:id`, `GET /api/entities/:id/export` and
    `DELETE /api/entities/:id`. The server log says `22P02` (or `22P05`) at `entities/store.ts:310`, and direct calls of `readingIdsOf` and
    `readingCounts` fail the same way.
  - On SQLite, every one of those calls answers 200.
  - A's own `GET /api/entities` answered 200 only because A had no entity: `readingCounts` returns early on an empty list. Any account with an
    entity fails, A included.
  - Read, not run: the other callers of `readingIdsOf` fail the same way. These are `entities/transfer/related.ts:28` and `reindexReadingsOf`,
    which runs after an entity's names change.
- **Failure mode:** the failure is loud (500, nothing written). The log line holds no value: `DbError` keeps "PostgreSQL error 22P02" and the
  serializer drops the driver text (`log.ts:70-81`).
- **What the header gets wrong:** the header of `db/fragments.ts` ("Documents of ids and fixed words cannot hold one") and T3-C's "Found, not
  fixed 1" both miss this column. T3-J's brief excludes "the person's own text", so nobody is fixing it.
- **Smallest fix (proved):** scope both queries to the entity's owner.
  - Recommended: pass the `userId` and add `r.user_id = ${userId}`. Every caller has `row.user_id` or `userId`:
    `entities/routes.ts:61`, `store.ts:577`, `transfer/commit.ts:223`, `export.ts:33`, `transfer/related.ts:28`, `page.ts:227` and
    `list.ts:82`. The ids passed to `readingCounts` all belong to one account.
  - What I ran in the copy was the form that keeps the signature: `r.user_id = (SELECT e.user_id FROM entities e WHERE e.id = ${entityId})`,
    with `${ids[0]}` for `readingCounts`.
  - The subquery form finds nothing when the entity row is missing, and the reindex would then silently skip, on both backends. Every current
    caller holds a live row, so it is safe today, but the explicit parameter is the more robust choice.
  - With the subquery form, every route above answered 200 on PostgreSQL with the poison present (`probe-pg.json`, `probe2-pg.json`). On
    SQLite, with this fix and S1's together, `entities/purge`, `purge-json`, `export`, `privacy`, `transfer/*` and `db/fragments-sites` all
    passed: 19 files, 181 tests (`fixes-sqlite.txt`).
  - The semi-join form `r.user_id IN (SELECT e.user_id ... WHERE e.id IN (...))` did NOT fix `readingCounts`: it still failed with 22P02.
    Use an equality.
- **No honest row is lost (proved, both backends):** account A cannot name B's entity as reader, querent or mention (422 for each), so no
  reading of another account can name B's entity.
- **What the fix leaves:** a person's poisoned reading still fails their own entity pages. That is the M11.4 input rule (`wellFormed` on the
  person's text at the write boundary, as T3-J did for author names in `962db375`).

### S1 (should fix, proved under a hash plan): the idle purge's revision filter can cast another account's snapshots
- **Where:** `entities/purge.ts:274-281`. `revisions` has no `user_id`. The account scope is the semi-join `reading_id IN (SELECT id FROM
  readings WHERE user_id = ?)`, and the cast `snapshot::jsonb #>> '{querent,id}'` sits on the `revisions` scan.
- **Default plan:** on the probe's small data PostgreSQL chose a Nested Loop (index probe per reading of B), and the purge answered 200.
- **Hash plan:** with `SET LOCAL enable_nestloop = off`, the plan is `Hash Join -> Seq Scan on revisions, Filter: snapshot::jsonb ...`, and
  B's query failed with 22P02 because of A's snapshot (`probe2-pg.json`). The planner picks the hash join by itself once B has enough readings,
  so this is likely at realistic sizes. It is not proved on real statistics.
- **Who can write the poison (proved):** any person.
  - A question or a querent label holding a lone surrogate is stored in `revisions.snapshot` as the `\ud800` escape. This happens even though
    `readings.question` itself ends up as U+FFFD (node-pg re-encodes plain text).
  - U+0000 cannot come through the question (PostgreSQL refuses it in `text`: 22021), but it can come through the querent label.
- **Consequence:** B cannot purge a person (P7 erasure), and the preview fails too (same `plan()`).
- **Smallest fix (SQLite-equivalent proved; the PostgreSQL hash-plan case not re-run):** drop the `fix.idle` SQL condition.
  - For an idle purge the loop below already skips every snapshot it would not change (`JSON.stringify(snapshot) === JSON.stringify(s) &&
    reason === v.reason` → `continue`, with `text` the identity), so the result is the same.
  - With the condition dropped (and B1's fix), the SQLite entity purge suites stay green: 19 files, 181 tests, among them `purge.test.ts` and
    `purge-json.test.ts`, which count the revisions.
  - The cost is reading every revision of the account during the purge.
- **Longer fix:** the M11.4 write-boundary rule.

### S2 (should fix; the consequence is proved, the trigger is suspected): one job row can stop the server from starting on PostgreSQL
- **Where:** `jobs/run.ts:217` (`latest`, scheduled-only).
- **Proof:** the cast runs on every row of the job's two actions, whatever its trigger. One `mirror.failed` row with `trigger: 'manual'` whose
  `error` holds a lone surrogate makes `lastScheduledSlot` fail with 22P02 (`probe-pg.json`; SQLite answers).
- **Consequence (read):** `Scheduler.start()` awaits it (`jobs/scheduler.ts:68`), and `main.ts:86-87` awaits `start()` before `serve`. On
  PostgreSQL the server would not boot until the row is deleted.
- **Possible trigger (suspected, not reproduced):** `safeError` (`jobs/run.ts:45-49`) cuts the message at 200 UTF-16 units, which can split a
  surrogate pair. Mirror file names are ASCII slugs, so only a message with astral characters near position 200 does it.
- **Smallest fix:** pass `safeError`'s result through T3-J's `wellFormed`.

### N1 (note, read): the pending-queue filter casts the authors of every account under a join plan
`mcp/queue.ts:132` casts `interpretations.author`, but the account condition sits on the joined `readings` (`waiting()`, `queue.ts:26-33`).
Under a hash join, the cast runs on every pending interpretation of every account. The column is `interpretations.author`, which T3-J now
cleans at the write boundary (`962db375`). I list it so that the list of cross-account sites below is complete.

### N2 (note, proved): a NUL in the tag substring fails on PostgreSQL only
- **Proof:** `tagCounts(ctx, user, 'b\u0000')` gives 22021 on PostgreSQL and 0 rows on SQLite. A `%` or `_` in the needle is literal on both
  (proved).
- **How it is reached:** `GET /api/search?q=%00`. `SearchQuery.q` is `z.string().trim()` and keeps a NUL. The local `fold` in
  `search/routes.ts:33` does not drop it, unlike `foldForSearch`.
- **Impact:** it fails only the asker's own request with a 500, and today `/api/search` fails on PostgreSQL at `MATCH` anyway.
- **Fix:** drop U+0000 in that `fold`.

### N3 (note, proved by literal): duplicate keys and JSON5 read differently
- SQLite's `json_extract` takes the FIRST of two equal keys and accepts JSON5 (`{id:"x"}`). PostgreSQL's `jsonb` keeps the LAST and refuses
  JSON5.
- For `hiddenSql`, `namesNone` and `involves`, a reader like `{"id":<hidden>,"id":<other>}` is hidden on SQLite and shown on PostgreSQL (fails
  open).
- It cannot be reached through the app: `JSON.stringify` never writes either form. Only a hand-edited SQLite file carried over by the dbtool
  could hold one, and the dump preflight checks `JSON.parse`, which accepts duplicate keys.
- A line in the `fragments.ts` header, or a preflight finding, would close it.

### N4 (note, read): a non-array export record behaves differently in the purge rewrite
- For a record that is an OBJECT document, SQLite's `json_each` selects it and then `rec.ids.filter` throws a TypeError, so the purge fails and
  rolls back. The old SQL rewrote such a record into an array. On PostgreSQL `@>` does not select it.
- It cannot be reached: the only writers use `JSON.stringify(string[])`.
- Everything reachable is identical; see "Looked at and found sound".

### N5 (note, read): the portability baseline entry is not the narrowest form
- The `adapters` entry for `db/fragments.ts` exempts `json-fn` and `string-fn` with no limit.
- The guard also supports counted entries (`{file, pattern, max}`, `check-sql-portability.mjs:277-305`). The file holds `json-fn` ×2 and
  `string-fn` ×1 (`--report`).
- Two counted entries would make a new SQLite-only spelling in that file a visible baseline change. The adapters form matches the module's
  stated role ("a fourth expression is added here"), so this is a choice, not an error.

### N6 (note, read): text order matches SQLite only on a byte-order database
- `tagCounts`' `ORDER BY count DESC, name` equals SQLite's BINARY order only on a builtin C, C.UTF-8 or PG_UNICODE_FAST database. On C.UTF-8
  it is the same; proved with eight tags differing by punctuation and an accent.
- `dbtool/backend.ts:198-221` refuses any other database. I found no such check on the server's own start, but I did not review the boot.
- `ORDER BY auditEvents.id` (UUIDv7, lowercase hex at fixed hyphen positions) gives the same order under any collation.

## Looked at and found sound
- **The fragments** (`db/fragments.ts`). I re-ran T3-C's fixture: 33 passed on PostgreSQL; 26 passed and 7 skipped on SQLite, as T3-C
  reported.
  - Every value is a bound parameter; only the path is `sql.raw`, after `keys()`.
  - `KEY` refuses `''`, `'1'`, `'a\n'` (JS `$` has no trailing-newline allowance), `'é'`, `'ı'`, a zero-width space and a full-width letter
    (checked with `node -e`), as well as dots, commas, braces and quotes (T3-C's test). It cannot be bypassed.
  - Ids with `%`, `_`, `\` or quotes are compared exactly (`=`, `@>`, `strpos`; no `LIKE`).
  - The remaining differences are documented or listed above: a number or boolean at a path, an object or nested-array document in
    `jsonArrayHas`, and N3.
- **Privacy truth tables** for `hiddenSql` (`mcp/visibility.ts:10`) and `namesNone` (`llm/bundle.ts:164`), `NOT (A OR B OR C)`:
  - `A = querent_key IN ids`. `querent_key` is NOT NULL, so A is never NULL.
  - `B = coalesce(J,'') IN ids`. B is never NULL, and `reader` is NOT NULL.
  - `C = EXISTS`. C is never NULL.
  - So the predicate is two-valued on both backends and `NOT` is exact. A failing cast raises an error and never yields NULL, so no NULL can
    turn "hide" into "show".
  - `involves`, `relatedFilterSql` and `readingIdsOf`/`readingCounts` are positive filters: a NULL or a false leaves the row out.
  - Each of these sits in the same scan as `r.user_id = ?` (`filterConditions`, `statsReadings`, `relatedReadings`). With the poison present,
    B's `GET /api/readings?entity_id` answered 200 on PostgreSQL. B1 is about the two queries that have no `user_id`.
- **Cross-account call sites of a fragment.** I checked them all.
  - With `user_id` in the same scan: `involves`, `hiddenSql` (`tools-readings.ts:107`, `tools-entities.ts:334`), `namesNone` and
    `relatedFilterSql`, `leftSystem` (`page.ts:142`), the purge's `refers` (`purge.ts:226`) and its export select (`:620-627`).
  - Without it: `readingIdsOf` and `readingCounts` (B1), the revision filter (S1), `latest` (S2), `queue.ts` (N1), and the per-app cap and
    `appView` (excluded, T3-J).
  - `tagCounts` has no cast.
- **The export-record rewrite** (`purge.ts:615-634`) for every reachable value: the order is kept, every copy of the id is removed, the text is
  compact, an empty list becomes `[]`, and a record that does not name the id is byte for byte unchanged (`purge-json.test.ts`, re-run green).
  - It is user-scoped on the read and on the write, and runs inside the purge's one `db.tx`.
  - The preview never counted export records, before or after the port, so nothing changed there.
  - Cost with 10,000 records that name the entity: the whole purge took 1.5 s on PostgreSQL and 0.28 s on SQLite, all rewritten
    (`cost-*.json`).
- **`latest` and the slot:** `ORDER BY id DESC` is a total order (primary key, UUIDv7). The slot is a number read in JS, with no SQL time
  arithmetic, no NULL ordering and no collation in play. `jobs/scheduled-slot.test.ts` passes on both backends.
- **`tagCounts`:** `GROUP BY (user_id, name)` gives the same groups under `WHERE tags.user_id = ?`, and the order is total within one account.
  `instr` and `strpos` agree on an empty needle (unreachable anyway: `contains ? … : undefined`) and on combining characters (both compare code
  points, with no normalization).
- **The `m11-claims` files:** PostgreSQL 158 passed and 10 failed (168), SQLite 163 passed and 5 skipped, equal to T3-C's final counts. The two
  failure causes visible in my output were `MATCH` at `readings/list.ts:189`; I did not open the other eight.
- **Mutations in the copy, each restored with `git checkout` and `git status` clean:**
  - M1, `@>` replaced by a text `LIKE`: 3 tests of `fragments.test.ts` fail on PostgreSQL, two of them behaviour tests.
  - M2a, `user_id` dropped from the export-record select: no test fails. It is harmless, because the UPDATE is also scoped.
  - M2b, `user_id` dropped from the select and the UPDATE: no test fails (8 files, 435 tests, SQLite, including `src/test/cross-user`), but
    `check-user-scope` fails on both statements. A guard covers it, so it is not counted as a finding.
  - M3, `coalesce` removed from `jsonArrayHas`: 2 tests fail on PostgreSQL.
  - M4, `coalesce` removed from `hiddenSql`: caught on PostgreSQL (1) and on SQLite (11, `fragments-sites` and `mcp/privacy`, `p10`).
- **Couplings:** on the copy, `check-db-access`, `check-user-scope` and `check-sql-portability` pass and `mcp/architecture.test.ts` passes
  (12). The `mutation-user-scope` anchors in files T3-C touched all ran and were caught: `readings-list` (19 failing), `interpretation-accept`
  (`mcp/queue.ts`, 4) and `mcp-get-reading` (`tools-readings.ts`, 7). None is stale.
- **The diff:** the SQLite text is byte for byte the same (pinned in `fragments.test.ts`), except `GROUP BY` gaining `user_id` (documented).
  No log line, error message or response shape changed. Exporting `tagCounts` is the only change made for a test.

## Could not check
- **S1 under the planner's own choice** at realistic sizes: I forced the hash plan rather than loading thousands of readings.
- **S1's fix on PostgreSQL:** proved on SQLite only (the suites above); not re-run under the forced hash plan.
- **S2's natural trigger:** I did not find a real error text holding an astral character near position 200.
- **Probes stopped early:** in the first probe run, the two reader-poison cases stopped at B's `DELETE` (500), so their purge and scheduler
  lines ran only in the later runs with the B1 fix in place.
- **The other eight `m11-claims` failures** on PostgreSQL: I saw only the counts, not each cause.
- **Not reviewed:** search, the boot (including whether the server checks the collation), the facade, the dbtool, and the browser tests.
- **Not run:** `corepack pnpm check` and the whole suites; I ran focused files only.
