# T3-C working notes: the raw SQL that is not search, on SQLite and PostgreSQL 19 (2026-12-10)

Agent: Sonnet 5.5 with the advisor (limit three calls: the first answered "overloaded" and gave nothing, the second was answered, the third is the check before the hand-back).
Branch `m11-t3` of the scratch clone; nothing was pushed. Brief: [briefs/T3-C.md](briefs/T3-C.md). Section 10 of [m11-pg-triage.md](../m11-pg-triage.md) is mine.

## What I built
1. `apps/server/src/db/fragments.ts`: the one place that writes SQLite's `json_extract`, `json_each` and `instr` beside their PostgreSQL spellings. Three fragments, rendered for
   the backend the process loaded (`db/backend.ts`, the switch that hands out the tables): `jsonAt(doc, ...path)` (the text at a path of a JSON document in a text column),
   `jsonArrayHas(doc, value)` (this JSON array holds this string), `textContains(text, needle)` (a case-sensitive substring). `fragmentsFor(kind)` gives either rendering to a test.
   The SQLite text at every call site is what it was, byte for byte (the SQLite suites are the proof; `fragments.test.ts` pins the text).
2. The ports (the brief's 12 `json_extract`, 4 `json_each`, the `json_group_array` statement, 1 `instr`, 1 `GROUP BY`; a grep of `apps/server/src` now finds `json_extract`,
   `json_each`, `json_group_array` and `instr(` only in `db/fragments.ts`, tests, migrations and two comments):
   `readings/list.ts` `involves`; `mcp/visibility.ts` `hiddenSql`; `llm/bundle.ts` `relatedFilterSql` and `namesNone`; `entities/store.ts` `readingIdsOf` and `readingCounts`;
   `entities/page.ts` `leftSystem`; `entities/purge.ts` the `refers` condition and the idle revision filter; `jobs/run.ts` `latest` (the scheduler's slot lookup);
   `mcp/queue.ts`, `mcp/tools-readings.ts` (the per-app cap) and `oauth/clients.ts` (`appView`) for `author.client_id`; `search/routes.ts` `tagCounts`.
3. The purge's `UPDATE export_records ... json_group_array`: now a select of the records that name the id (user-scoped, `jsonArrayHas`) and one `UPDATE` per record by
   `export_records.id` (and `user_id`) with `rec.ids.filter(...)`, inside the purge's own `db.tx`. The column writes `JSON.stringify`, the compact text the app always writes.
4. `tagCounts`: `textContains` and `.groupBy(tags.user_id, tags.name)` (the primary key, so `color` and `description` follow; PostgreSQL refuses the old `GROUP BY name`). It is
   exported, only so that a portable test can call it (`/api/search` needs full text).
5. Tests, all portable (one file runs on `server` and `server-pg`), 33 in six files, all green on both backends:
   `db/fragments.test.ts` (18: the two renderings pinned as text, and one shared fixture run on SQLite and on PostgreSQL 19: missing key, NULL column, JSON `null`, array, scalar,
   unicode, a bound-parameter injection check, the corrupt document), `db/fragments-sites.test.ts` (6: one test per privacy site, see Evidence), `jobs/scheduled-slot.test.ts` (3:
   `lastScheduledSlot`, and `Scheduler.start()` plus a tick at the slot, a restart and a catch-up after missed nights), `entities/purge-json.test.ts` (3: what the idle purge finds,
   the exact stored text of every rewritten export record, the entity page's list), `oauth/pending-count.test.ts` (1: an app's waiting count, which had no test),
   `search/tag-counts.test.ts` (2: the tag list and the literal substring filter).
6. `scripts/sql-portability-baseline.json`: 30 entries to 19 (the 10 `json-fn` and the one `string-fn` entry are gone; what is left is FTS, `rowid`, one `like` and the
   migrations), and one adapter entry added for `db/fragments.ts` (Decisions 4).
7. `test/no-scheduler.mjs` and its preload in `db/boot-process.test.ts` are gone (Decisions 9); `test/pg-probe-shims.sql` is gone (Decisions 10).
8. `docs/handoffs/m11-pg-triage.md` section 10, "After T3-C".

## Decisions
1. **The module reads `backend` (the switch of `db/backend.ts`), not the `kind` of an `Exec`.** `hiddenSql`, `namesNone` and `involves` build SQL with no `db` in hand, and the
   switch is the same one that picks the tables, so a fragment and its table can never disagree.
2. **"Array contains" on PostgreSQL is `coalesce(doc::jsonb @> to_jsonb(value::text), false)`, not the brief's `EXISTS (... jsonb_array_elements_text(...))`** (deviation 1). The
   brief's form raises 22023 ("cannot extract elements from a scalar / an object") on a JSON `null`, a scalar or an object document, which breaks the rule "never an error"; and it
   compares a numeric element as text (`5` matches `'5'`) where SQLite's `json_each` yields the number and `5 = '5'` is false. `@>` is false for a number, false for an object, true
   for an equal string document (as `json_each`, which yields a scalar as one row), and `coalesce` turns a NULL column into "no". Measured on 19, pinned per backend in
   `fragments.test.ts`. The one difference left: an OBJECT document, where `json_each` walks the member values (false here); `mentions` and `entity_ids` are arrays of ids.
3. **The path is the only thing written into the SQL text, and only if it is plain identifiers** (`[A-Za-z_][A-Za-z0-9_]*`, checked, else an `Error` before any SQL); every value is a
   bound parameter. A number at a `jsonAt` path is `5` on SQLite and `'5'` on PostgreSQL: said in the header; no column of ours holds one at these paths (ids, `trigger`).
4. **One adapter entry was added to the baseline (deviation 2).** The brief says add none, but the guard counts `json_extract`, `json_each` and `instr` in `db/fragments.ts` itself
   (it fails the run otherwise). The alternative, building the names from pieces so the guard cannot see them, would hide the only place that is allowed to have them. The entry is
   one `adapters` object like `search/fts.ts`'s, with its reason.
5. **A bad document fails loudly, on both backends, and `jsonAt` is not made tolerant.** PostgreSQL 19 has `pg_input_is_valid`, which would turn a document that jsonb refuses into
   NULL. I did not: `hiddenSql` is `coalesce(jsonAt(reader, 'id'), '') IN ids` under a `NOT`, and a NULL there keeps a reading that names a hidden person (fails open, a P7 leak). An
   error is the safe answer. The cost is under Found, not fixed 1.
6. **The export-record rewrite stays inside the purge's one `db.tx` (ADR-0147 decision 2) and is user-scoped on the read and on the write.** Read-modify-write per record is safe
   there: the facade's gate serialises the process's writers and the transaction is the purge's own, as it already is for `readings.mentions` (`set.mentions = r.mentions.filter`).
   No ADR-0149 lock: no other process writes export records during a purge (the CLI has no such flow; I did not test a second process). The test proves that each rewritten
   record holds `JSON.stringify` of the rest (`[]` when nothing is left; an id listed twice goes both times), in the old order; that a record that does not name the id is byte
   for byte unchanged (it is stored with spaces on purpose, so a rewrite would show); and that no record is lost or made.
7. **`GROUP BY (user_id, name)`**: the groups are the same, because the `WHERE` already restricts `tags.user_id`; SQLite's text changes by one column. Without it PostgreSQL stops
   (42803, "must appear in the GROUP BY clause"; checked by mutation: with `groupBy(tags.name)` both tag tests fail on PostgreSQL).
8. **Where the tests sit.** Next to the code they prove where a file for it fits (`jobs/`, `entities/`, `oauth/`, `search/`); the four privacy sites share one fixture (one blocked
   entity, one ordinary one, readings in every role), so they are one file in `db/`. Each test was mutation-checked (Evidence). Titles name behaviour, never data.
9. **The `NO_SCHEDULER` stub.** `jobs/run.ts` is ported, so the stub only hid work. I removed it when the tree had no uncommitted hunks of T3-N2 in `db/boot-process.test.ts` and no
   T3-N2 run of that file was in flight (the preload file is read when a child is spawned: deleting it mid-run would have broken their run; I waited with `ps` until no
   `boot-process` run was left, then edited, ran the file once with the PostgreSQL URL set, and committed). Only the stub lines changed. T3-N2 then took the stub out of
   ADR-0148 and `m11-boot.md` (`eda3341`) and says in `t3-N2.md:123,153` that it was deleted; `t3-L4.md:199` still names the file, which is history.
10. **`pg-probe-shims.sql` is deleted** because the whole `server-pg` run went without it (`SESHATLAS_TEST_PG_TEMPLATE_SQL` unset for that run) and no failure names a missing
    function (42883). The hook stays; its comment in `test/pg-scratch.ts` now says what the probe was.

## Evidence
Commands from the clone root; `export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url) SESHATLAS_TEST_DB_PREFIX=m11c_` for PostgreSQL.
- **The new tests**: PostgreSQL 33 passed (six files); SQLite 26 passed and 7 skipped (the PostgreSQL half of `fragments.test.ts`, gated on the URL).
- **Mutations** (a script patches one line of the product, runs the file's tests, restores the file; every mutation below made at least one test of the file named fail; the
  scripts and their output are in my scratch directory and are not kept). Privacy sites, on SQLite, `db/fragments-sites.test.ts` (1 or 2 of its 6 tests fail each time): `involves`
  dropped and inverted; `readingIdsOf` reader term inverted; `readingCounts` reader branch `NOT IN`; `hiddenSql` `NOT` dropped and its reader term dropped; `namesNone` `NOT` dropped
  and its reader term dropped; the bundle's mentions fragment inverted. The fragments on PostgreSQL, `db/fragments.test.ts`: `coalesce` dropped (2 fail, among them the "never NULL"
  test, not only the rendering test), `strpos(...) >= 0` (3), a wrong key in the path (9). Purge, on SQLite, `entities/purge-json.test.ts`: reader term off, mentions term off, revision
  filter off, export select unfiltered, export list kept (1 each); entity page list unfiltered and inverted (1 each). Scheduler, `jobs/scheduled-slot.test.ts`: slot filter dropped and
  inverted (2 of 3 each). Connected apps, `oauth/pending-count.test.ts`: client filter dropped and inverted, and dropped on PostgreSQL. Tags, `search/tag-counts.test.ts`: `contains`
  ignored and `contains` as `LIKE` (1 each, SQLite), `groupBy(tags.name)` (2 of 2, PostgreSQL).
- **The 16 `m11-claims.test.ts` files.** PostgreSQL (`corepack pnpm test:pg --maxWorkers=2 m11-claims`): before my work 123 passed, 44 failed (167 tests); after, **157 passed, 10
  failed**; at the final tree, which holds one more test than I measured (it is not mine; skipped on SQLite, passing on PostgreSQL), 158 passed, 10 failed (168). Thirteen files
  are green; `entities` (1), `llm` (2) and `readings` (7) fail only at `MATCH` (`entities/list.ts:66`, `readings/list.ts:189`). SQLite (`--project server`): **163 passed, 0 failed**, 4
  skipped (5 at the final tree). The brief asked for all 16 green on both: on PostgreSQL that waits for the search twin. **No race and no failure of the "interesting kind"
  showed**; nothing in the claims files needed a change.
- **The scheduler on PostgreSQL**: `jobs/scheduled-slot.test.ts` passes on `server-pg` (it runs `Scheduler.start()`, a tick at the slot, a restart and a catch-up); before
  `jobs/run.ts` was ported its 3 tests failed there with `function json_extract(text, unknown) does not exist`. A throwaway probe (not kept) listed what the tick writes: SQLite
  `backup.created`, `mirror.export`; PostgreSQL `backup.failed` ("backupTo() is SQLite only ..."), `mirror.export`. One run of `db/boot-process.test.ts` without the stub, with the
  PostgreSQL URL set (its SQLite cases always run, its PostgreSQL cases then): 15 passed, 2 skipped (the outage cases need a container of their own). `main.ts` awaits
  `Scheduler.start()` before it logs `listening`.
- **SQLite, directories** (`--project server --maxWorkers=3`): `src/readings src/llm src/mcp src/entities src/search` 69 files, 1151 passed, 1 skipped, after the four privacy sites;
  `src/entities src/jobs src/oauth src/mcp src/search src/readings` 81 files, 1517 passed, 1 skipped, after the rest.
- **The whole `server-pg` run**, once: 234 files, 4554 passed, 43 failed, 6 skipped (triage section 10 has the table and the cause of every failure: search and its consequences).
- **Guards and types** (at the final tree): `check-async-misuse`, `check-db-access`, `check-user-scope`, `check-sql-portability`, `check-no-randomness` ok; `tsc --noEmit -p apps/server`
  exits 0 with no error (a run earlier in the day reported three in `oauth/storage-unavailable.test.ts`, an untracked file of another agent, since fixed).
- **Anchors of `scripts/mutation-user-scope.mjs`**: all 19 checked with its own `staleness()` at the final tree: none stale, **none moved**.

## Found, not fixed
1. **A jsonb cast fails on a NUL or unpaired-surrogate escape, and one such row can fail queries for every account (PostgreSQL only).** PostgreSQL's jsonb refuses `\u0000` (22P05)
   and an unpaired `\ud800` (22P02) anywhere in a document, where SQLite answers; verified on 19 with a `VALUES` table (a poisoned pending row makes `... WHERE status = 'pending' AND
   (author::jsonb #>> '{client_id}') = 'b'` fail for the other client too). Who can write one: `interpretations.author.name` goes through `cleanName` (`oauth/clients.ts:47`), which
   replaces control characters, U+0000 included, but keeps unpaired surrogates, so an approved app can send `"\ud800"`. `revisions.snapshot` holds the person's text; I read no schema in
   `core` that refuses U+0000 or a lone surrogate there (a grep for `u0000` in `packages/core/src` finds only glyph, pack and annotation-name code), but I did not send one through
   the API, so that half is not shown. What fails: the per-app cap in `mcp/tools-readings.ts:526` and the count in `oauth/clients.ts:263` (`appView`) read every pending row of every
   account (no `user_id` in the filter), so one pending poisoned row stops `add_interpretation` for all apps and `GET /api/connected-apps` for every account with an app; the idle entity
   purge (`revisions.snapshot`) stops for the account whose snapshot holds one. The failures are loud (500, no data changed), by Decision 5. A `dbtool` copy from SQLite would carry such
   rows into PostgreSQL (not tested). Recommended fix, at the write boundary: `String.prototype.toWellFormed()` in `cleanName` and on the person's text (and a refusal or a replacement
   of U+0000 there), or `jsonb` columns, which would refuse such a document when it is written instead of when it is read. Not done: it is outside the ports and a validation change in
   `core`. This is the one availability risk of the work.
2. **One unhandled error in the whole `server-pg` run** (`terminating connection due to administrator command`, 57P01), attributed to `db/schema-pg-catalog.test.ts`; it makes
   `test:pg` exit 1 even when every test passes. Likely cause, read from the code and from the error's own state, not proven: `withScratchDatabase` in `apps/server/scripts/pg-parity.ts`
   (lines 451-472, used by that test) opens a raw `pg.Pool` with no `'error'` listener, calls `pool.end()` and then `DROP DATABASE ... WITH (FORCE)`; a client that is still closing
   (the serialized error shows `_ending: true`, `_ended: false` on the `seshatlas_schema_<pid>_<time>` database that function creates) is terminated by the drop and the FATAL is
   emitted on a pool nobody listens to. The product's pool ignores that event (`db/pg.ts:233`); this script's does not. One line would fix it: `pool.on('error', () => {})` after the
   `new pg.Pool`. The race needs load. Counts, `src/db` as a directory with 4 workers on PostgreSQL: 5 runs with my two fragment files in the set (22 files): one ended with the 57P01
   error (in the log the client's database is `seshatlas_schema_...`, not one of mine), two were clean, and two failed 3 tests of `db/tx-options.test.ts` (below); 5 runs without my two
   files (20 files): all clean; 12 runs of 3-file sets that pair `tx-options` with my two files, or with `pg` and `migrate-pg`: all clean. One in five is too few to say that my files
   raise its chance, and they open their database through the product's pool (which ignores the event) and drop only their own; I did not run the loop that would settle it.
   The three `tx-options` failures (T3-F's lock-timeout tests; they expected `55P03` and got `TX_HELD_TOO_LONG`, with that error unhandled as well) came while the tree held other agents'
   uncommitted edits to `db/tx-options.test.ts` and `db/fixtures-tx.ts`; the same file passed in the other two directory runs and in every small set, and `6c14bc1b` ("a PostgreSQL
   lock wait ends at lock_timeout") landed soon after. I read them as that work in flight, not as mine.
3. **On PostgreSQL the nightly backup answers every slot as `backup.failed`** (`backupTo()` refuses; M11.3 replaces it with the dump). The scheduler swallows it and the mirror runs. Not
   asserted in `jobs/scheduled-slot.test.ts` on purpose (it would tie the test to M11.3).
4. **`mcp/queue.ts:250`: the actor-prefix `like(...)` escapes `\`, `%` and `_` with a backslash and has no `ESCAPE` clause.** PostgreSQL honours the backslash,
   SQLite does not (measured: `'a_b' LIKE 'a\_b%'` is false on SQLite and true on PostgreSQL), so an actor filter with `_`, `%` or `\` selects different rows, and SQLite is the one
   that is wrong (it looks for a backslash that is not there). Not in the brief's list, and the SQLite text may not change; the baseline keeps its `like` entry. An `ESCAPE '\'`
   clause (written as a `sql` fragment, Drizzle's `like()` has none) fixes both.
5. **Two documented divergences of the fragments** (none reachable by our columns): a number at a `jsonAt` path (`5` against `'5'`), and an object document in `jsonArrayHas`.
6. The brief's "the 16 `m11-claims.test.ts` files green on both backends" is met on SQLite and not yet on PostgreSQL: 10 tests of three files need search.

## Not checked
- Speed: `::jsonb` casts scan the whole column on every query (no expression index); SQLite's `json_extract` scans too. Not measured on a large account.
- The cost of one `UPDATE` per export record that names a purged entity on a large account.
- Another process writing `export_records` during a purge (no such flow exists; not tested).
- The Docker image (no built-in assets changed), the browser tests, and `corepack pnpm check` and the whole SQLite suite (not allowed to this task): I ran the directories listed above.
- The search twin: out of scope; the 43 failures wait for it.
- A `dbtool` migration of a database that holds a poisoned row (Found, not fixed 1).

## Files changed
New: `apps/server/src/db/fragments.ts`, `db/fragments.test.ts`, `db/fragments-sites.test.ts`, `jobs/scheduled-slot.test.ts`, `entities/purge-json.test.ts`,
`oauth/pending-count.test.ts`, `search/tag-counts.test.ts`, this file.
Edited: `readings/list.ts`, `mcp/visibility.ts`, `llm/bundle.ts`, `entities/store.ts`, `entities/page.ts`, `entities/purge.ts`, `jobs/run.ts`, `mcp/queue.ts`, `mcp/tools-readings.ts`,
`oauth/clients.ts`, `search/routes.ts` (all under `apps/server/src/`), `db/boot-process.test.ts` (the stub only), `test/pg-scratch.ts` (one comment), `scripts/sql-portability-baseline.json`,
`docs/handoffs/m11-pg-triage.md` (section 10).
Deleted: `apps/server/src/test/no-scheduler.mjs`, `apps/server/src/test/pg-probe-shims.sql`.

## Commits
In order (`git log` of branch `m11-t3`; the baseline lost 4 entries in the first and 7 in the fifth, and gained its one adapter entry in the first):
- `3a7f04a1` feat(server): portable JSON and substring fragments (jsonAt, jsonArrayHas, textContains); the four privacy filters use them (M11.2)
- `7f0f62b1` feat(server): the scheduler's slot lookup reads the audit log through the portable JSON fragment (M11.2)
- `2b700e9c` feat(server): the entity purge and the entity page read JSON columns through the portable fragments; the export-record rewrite is TypeScript (M11.2)
- `a5a31a55` feat(server): the three client_id filters on interpretation authors use the portable JSON fragment (M11.2)
- `348ba98c` feat(server): the tag query runs on PostgreSQL: a literal substring test and a GROUP BY on the whole key (M11.2)
- `8001b3d7` test(server): the child-process boot tests start the real scheduler on PostgreSQL; the NO_SCHEDULER stub is gone (M11.2)
- `8a306c8e` test(server): the probe's stand-in functions (json_extract, json_each, instr as PostgreSQL functions) are deleted: no test needs them any more (M11.2)
- `af2a2b4a` docs(server): fragments.ts says who can make a jsonb cast fail, and that it fails rather than answers NULL (M11.2)
- the last one: section 10 of `docs/handoffs/m11-pg-triage.md` and this file (`git log -1 -- docs/handoffs/m11-notes/t3-C.md`)

## Commands to re-run
The first four commands, the guards and `tsc` were run as written at the final tree (zsh and bash both take the array `T`); the whole run was made once, at the tree of the triage's section 10.
```sh
export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url) SESHATLAS_TEST_DB_PREFIX=m11c_
T=(src/db/fragments.test.ts src/db/fragments-sites.test.ts src/jobs/scheduled-slot.test.ts src/entities/purge-json.test.ts src/oauth/pending-count.test.ts src/search/tag-counts.test.ts)
(cd apps/server && corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=2 "${T[@]}")                           # PostgreSQL: 33 passed
(cd apps/server && unset SESHATLAS_TEST_DATABASE_URL && corepack pnpm exec vitest run --project server --maxWorkers=2 "${T[@]}")  # SQLite: 26 passed, 7 skipped
corepack pnpm test:pg --maxWorkers=2 m11-claims                                                                                   # 158 passed, 10 failed (all at MATCH)
(cd apps/server && unset SESHATLAS_TEST_DATABASE_URL && corepack pnpm exec vitest run --project server --maxWorkers=2 m11-claims)  # 163 passed, 5 skipped
for g in async-misuse db-access user-scope sql-portability no-randomness; do node scripts/check-$g.mjs; done                      # five guards ok
(cd apps/server && corepack pnpm exec tsc --noEmit -p .)                                                                          # exit 0
corepack pnpm test:pg --maxWorkers=40%      # the whole run, once, when nobody else runs it: 4554 passed, 43 failed, 6 skipped (at the tree of section 10 of the triage)
```
