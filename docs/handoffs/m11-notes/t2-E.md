# T2-E (Sonnet + advisor): rectify case races (E-1, E-2, E-3, E-6) and the mirror render (E-4)

Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-t2`. Owned paths: `apps/server/src/rectify/**` and `apps/server/src/mirror/**`; tests in `rectify/m11-claims.test.ts`
(extended: the Tier 1 daily-limit test stays) and the new `mirror/m11-claims.test.ts`. All new tests are portable: facade (`app.db`) only, no `sqlite-only` marker. Method: for every flow the test was
written first and run on the unchanged code (red), then the smallest fix, then green. Logs of every red and green run: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/t2e/`
(`flow12-red.log`, `flow6-red.log`, `flow3-red.log`, `flow4-red.log`, the `*-green.log` files, `flow4-regress.log`, `final-areas.log`, `measure-300.log`, `measure-out-300.json`,
`measure-out-1000.json`). All runs used the project's `SESHATLAS_TX_STRICT=1` and two workers (the measurement: one). "Before" line numbers are the clone at e06d6fe, "after" are the commits below.

Serial order of the old synchronous code, which every fix keeps (the tests assert state: rows and audit counts, not only statuses):
- restore then purge of a trashed case: restore 200, purge `422 VALIDATION_FAILED CASE_NOT_DELETED`, the case is live with its versions, 0 tombstones, 1 restore audit, 0 purge audits;
- purge then restore: purge 200, restore `404 NOT_FOUND`, the case and its versions are gone, 1 tombstone, 0 restore audits, 1 purge audit;
- a second trash keeps the first time and is not audited again; a second restore changes nothing and is not audited again; trash or restore of a case that is gone, or of another person's, is 404.

How the windows were opened (every hook asserts that it fired): same-tick `Promise.all` and a sweep of microtask hops (a second request started n = 0..32 hops after the first); a one-shot wrapper of
the root `db.tx` or `exec` that awaits `during()` before calling the real one (fires outside any transaction frame, so the competing request does not join a transaction); a `vi.mock('../time.js')`
wrapper of `userNow` for the summary; for the mirror a wrapper of the root `rows` that fires on the first matching SQL. Rule learned the hard way (advisor): a request started or awaited from code
that runs inside a transaction inherits that frame (it joins it, or dies with `TX_FINISHED`), so a hook inside a transaction can only record the request and run it after the outer call resolved.

## E-1 / H-H5-03 and E-2 / H-H5-07: case purge, restore and trash (commit d37bdfb)
- R/W before (`rectify/case-trash.ts`): `setTrashed`: `ownCase` :22 (root read), `reqNow` :23, `UPDATE cases ... WHERE id` :26 (no state clause, `changes` unread), `audit` :27 (own statement).
  Purge: `ownCase` :46, `deleted_at === null` check :47, confirm :57, `reqNow` :59, then `app.db.tx` :60 with count :61, `DELETE revisions` :68, `DELETE cases ... AND deleted_at IS NOT NULL` :70
  (`changes` unread), tombstone :71, audit :81. The checks ran before the transaction; nothing in it re-read them.
- Verdict: racy, proved. Two trashes (or restores) in one tick audited twice and the second timestamp won; a purge that had seen the case trashed, running after a restore, deleted the versions of a
  live case and wrote a tombstone for it (a LIVE case, 0 versions, 1 tombstone, restore audit and purge audit both written); a restore after a purge answered 200 and audited a restore of a case that is gone.
- Tests (`describe('trash, restore and purge of one case (H-H5-03, H-H5-07)')`, 7 tests: the five below, the restore-first sweep and the ownership test), red on the unchanged code (5 of 7 tests in the file failed):
  - `E-2a: two trashes ...`: `"trashes": 2` where 1 was expected (diff of `toMatchObject({ case: 'trashed', trashes: 1, restores: 0 })`);
  - `E-2a: two restores ...`: `"restores": 2` where 1 was expected;
  - `E-1: a purge that saw the case trashed, while a restore commits first, is refused and the saved version stays` (hook `beforeWrite` on the purge transaction): got
    `{ case: 'live', purge: '200', purges: 1, tombstones: 1, versions: 0, restore: '200', restores: 1, trashes: 1 }`, expected `purge: '422 CASE_NOT_DELETED'`, `purges: 0`, `tombstones: 0`, `versions: 1`;
  - `E-2b: a restore that reaches the case after a purge answers 404 and audits nothing` (hook on the restore UPDATE): got `restore: '200'`, `restores: 1` where `'404 NOT_FOUND'` and 0 were expected;
  - `... purge first and the other n hops later, end as one serial order` (sweep n = 0..32): n = 1..9 ended in `{ case: 'live', purge: '200', restore: '200', tombstones: 1, versions: 0 }`, a state no serial order gives
    (the sweep with the restore first passed on the old code: kept as a guard).
- Fix (after, `rectify/case-trash.ts`): `setTrashed` :37-68 is one `db.tx`: `reqNow` then one conditional `UPDATE cases SET deleted_at WHERE id AND user_id AND deleted_at IS NULL` (trash) or `IS NOT NULL` (restore),
  `hit.changes === 1` audits (inside the same transaction) and returns; otherwise the case is read again in the transaction: missing or another person's is `notFound('Case')`, else the stored state is returned
  (the idempotent answer). Purge :75-129 is one `db.tx` whose first statements are the old checks in the old order (`caseRow(tx, id)` 404, `deleted_at === null` -> `notDeleted()`, confirm mismatch), then `reqNow`,
  count, `DELETE revisions`, and `DELETE cases ... AND user_id AND deleted_at IS NOT NULL` as a claim: `gone.changes !== 1` throws `notDeleted()` (:101), which rolls the revisions delete back. In one process the claim
  cannot miss (the checks ran in this transaction); it is the guard for a second writer on PostgreSQL (READ COMMITTED: the restore's row lock makes the purge's delete re-evaluate its `WHERE`). `checkpoint` stays after the commit.
- Ownership (commit 020f750, added after the advisor's review): `ownCase`, whose lookup is the mutation anchor `case-by-id` (`scripts/mutation-user-scope.mjs`, catches `GET /api/rectify/cases/:id`), no longer stands in front
  of trash, restore and purge: they scope with their own `user_id` clauses (`case-trash.ts:48` the UPDATE, `:82` the purge check, `:98` the purge claim), which no anchor mutates. The anchored line itself is unchanged and the
  other routes still use it. Coverage that already existed: `rectify/z1-review.test.ts` (every route that names a case, against another person's LIVE case: 404, row, versions, tombstones and audit unchanged) and
  `test/cross-user/mu6-attacks.test.ts` (purge of another person's trashed case). The branch they miss is another person's TRASHED case through restore. New test `restore, trash and purge of another person's trashed
  case answer 404 and change nothing` (the case is handed to a second user row; row, versions, tombstones and audit counts compared before and after). Shown to fail with the code mutated (`mut-b1.log`: without
  `eq(cases.user_id, userId)` in the UPDATE restore and trash answer `200`; `mut-b2.log`: without `row.user_id !== userId` in the purge the answer is `422 CASE_NOT_DELETED` from the claim, not `404`); both mutations reverted
  (`git diff` clean).
- Green: focused runs of the files that touch cases: 4 files, 38 tests (`flow12-green.log`), then 19 files, 177 tests (`flow12-green2.log`).

## E-6 / H-H5-13: the person of a case on create and patch (commit 684f2ff)
- R/W before (`rectify/store.ts`): `createCase`: `entityProblems(app.db, ...)` :417 (root read), range, pack and answers checks :418-422, `userNow` :423, then a transaction :445-448 that only inserted the case, and
  `audit` :449 after it. `patchCase`: `entityProblems(app.db, ...)` :483, then the transaction :485 that re-read the case but not the person.
- Verdict: racy, proved. A person purged between the check and the write made the foreign key fail: `500 INTERNAL` instead of the serial `422 REFERENCE_INVALID`.
- Tests (`describe('the person of a case, purged between the check and the write (H-H5-13)')`, 3 tests), red before: `create: '500 INTERNAL'` where `'422 REFERENCE_INVALID ENTITY_UNKNOWN'` was expected;
  `patch: '500 INTERNAL'`, same expectation; the third (a body with an unknown person and a range outside the span still reports the person first) guards the order of the errors that the fix keeps (its red in
  `flow6-red.log` is a wrong fixture id of mine, `INVALID_FORMAT`, corrected before the fix).
- Fix (after): the early checks stay (so the order of the errors of a multi-fault body is unchanged); the write transactions check again where the row is written: `createCase` :445-458
  (`refused('REFERENCE_INVALID', await entityProblems(tx, ...))` first, then the insert, then the audit, all in the one transaction) and `patchCase` :487-489 (the same re-check as the first statement of its transaction).
- Green: focused run, 3 files, 41 tests (`flow6-green.log`).

## E-3 / H-H5-08: the summary a finished search writes (commit 8d3c8df)
- R/W before (`rectify/derive.ts` `settle`): `caseRow(app.db, ...)` :265, the comparison of answers, settings and packs with the case as it was at the start :267-271, `userNow` :282 (a root statement between the
  read and the write: the window), then a root `UPDATE ... SET summary, input_hash WHERE id AND deleted_at IS NULL` :290 that did not depend on what was read.
- Verdict: racy, proved. An edit that committed after the comparison left a summary and `input_hash` of answers the case no longer held (the stale cache the comment of `settle` promises never to write).
- Tests (`describe('the summary a finished search writes (H-H5-08)')`, 2 tests sharing the helper `searchedWhile`; `userNow` held on its call from `settle`, the edit sent meanwhile), red before:
  `expected { input_hash: '5189446373e8...', stage: 'hard', best: [...], ... } to be null` (`after.summary` of the edited case); `after.input_hash` null was the second assertion.
  The second test is the control (commit 020f750, the advisor's point): `settle` swallows every error (`SETTLE_FAILED`), so the first test alone would also pass if the write never happened. The control renames the
  case meanwhile (an edit that leaves the answers alone) and requires the summary (`input_hash` of the search, `stage: 'hard'`). Mutation check: with `throw new Error('mutation')` as the first line of the settle
  transaction the first test passes and the control fails with `expected null to match object` (`mut-a.log`); reverted (`git diff` clean). `rectify/derive.test.ts:128-133` (a small search writes its summary) is the other positive case.
- Fix (after, :264-300): `userNow` is read before the transaction; then one `app.db.tx` reads the case (`caseRow(tx, ...)`), compares, builds and validates the summary and writes it. The UPDATE is deliberately not
  conditional on `updated_ms`: the comparison and the write are one transaction, so an edit cannot land between them (and the next edit clears the cache anyway). `audit` and the log line stay before it, as they were.
- Green: focused run, 4 files, 46 tests (`flow3-green.log`); the claims file with the control: 13 tests (`extra-green.log`).

## E-4 / H-H5-06: the mirror render is one read (commit f2e3c26)
- R/W before (`mirror/export.ts` `renderMirror` at e06d6fe :433): about 45 root statements one after the other, the event loop free between them: journal `renderJournal` :160-330 (4 statements per reading through
  `toReading`, `readings/store.ts:59`), entities :336, `renderCaseFiles` (`rectify/mirror.ts:63` cases, then `:71` versions), settings, tombstones :482 (late), audit events.
- Verdict: racy, proved. A version saved between the two case selects gave a case file with `revision: 1` and two version blocks (the importer refuses it: `rectify/mirror.ts:249`, "a version is newer than the
  case's revision"); a reading purged between the journal read and the tombstones read was in the mirror in `trash/` and also in `index.yaml` `tombstones` (the importer refuses it: `mirror/import.ts:371`, "was purged").
- Tests (`mirror/m11-claims.test.ts`, 2 tests: export through `POST /api/mirror/export`, import the written folder into an empty server; `holdRows` fires the competing request just before the first `rows` that
  matches `from "rectification_case_revisions"` / `from "tombstones"`), red before: `expected 2 to be 1` (version blocks in a case file of `revision: 1`); `expected [ Array(1) ] to not include '<reading id>'`
  (`index.yaml` tombstones). With the render in a transaction the hook only records the request and `later()` runs it after the export; the files are then the state before it.
- Fix (after, `mirror/export.ts:438-446`): `renderMirror` is `app.db.tx(() => readMirror(app, forUser, exportedAt))`, `readMirror` being the old body unchanged. The body reads and computes only: no file is read or
  written in it (`copyAttachment` fills a map, `app.packs.all()` is in memory); every copy, write and rename of `exportNow` (:766) comes after the commit. Header and doc comments say so.
  Orchestrator's decision followed; callers all go through this one function: `POST /api/mirror/export` (`mirror/routes.ts:9`) -> `runMirror` (`jobs/run.ts:110`) -> `exportMirror` (:679, queue) -> `exportNow` (:779)
  -> `renderMirror`; the scheduler (`jobs/scheduler.ts:122`) -> `runMirror`; the account export (`me/export.ts:35`, also `seshatctl users export`) -> `renderMirror`. `renderCaseFiles` is called only from `readMirror` (:467).
  `renderJournal` and `entityDocs` and the mutation-anchored lines (`mirror-readings`, `mirror-attachments`) are untouched.
- Measured gate hold (scratch test, `t2e/tests/measure.test.ts`, SQLite on this Mac under a load average of about 5.8 from other agents, 7 renders after a warm-up, strict mode):

  | diary | statements | files | render (gate held) min / median / max | a write arriving meanwhile | whole export route |
  |---|---|---|---|---|---|
  | 300 readings (30 trashed), 20 people, 30 cases with 2 versions | 1229 | 353 | 152 / 160 / 176 ms | 176 ms (5 ms alone) | 553 ms |
  | 1000 readings (100 trashed), same people and cases | 4029 | 1053 | 402 / 417 / 446 ms | 446 ms (5 ms alone) | 1163 ms |

  The seeded diary had no interpretations, predictions, follow-ups, photos or context-snapshot rows (those are one grouped select each, so the statement count and the verdict stand; the CPU part grows with them).
  It is linear (about 0.4 ms per reading on SQLite, 4 statements per reading). Projection for PostgreSQL (not measured: not available here): statements x round trip on top of the CPU part, at 0.1-0.2 ms per
  statement on localhost about 0.3-0.4 s for 300 readings and 0.8-1.2 s for 1000; a remote database (1 ms) would be about 1.3 s for 300. Under the 1 s limit of the brief for "a few hundred readings", so shipped;
  the production watchdog (`txSlowMs`, 500 ms) would probably report a slow transaction for a diary of about 500 readings on PostgreSQL. Everything else waits for the render (as it did in the synchronous days); on SQLite the
  transaction is `BEGIN IMMEDIATE`, so a second process (`seshatctl`) writing meanwhile waits for it as well.
- Green: both tests (`flow4-green.log`); regression: the 53 test files that export a mirror or read the account export (list in `mirror-users.txt`): 53 files, 563 tests, exit 0, no `TX_YIELDED`
  (`flow4-regress.log`, 217 s); final focused run of the two directories (`apps/server/src/rectify/`, `apps/server/src/mirror/`, after all four fixes): 28 files, 239 tests, exit 0 (`final-areas.log`); and again after the control and the ownership test were added: 28 files, 241 tests, exit 0 (`final-areas2.log`).

## Found, not fixed
1. The render holds the gate for N x 4 statements because `renderJournal` calls `toReading` per reading (`mirror/export.ts:273`, `readings/store.ts:59`: placements, tags, attachments, context snapshots). Grouped selects (like
   the `...By` maps above it in `renderJournal`) would remove 4N statements and make the PostgreSQL hold about CPU time alone (about 0.4 s per 1000 readings). Not done: it touches `readings/store.ts` (not mine) and the lines
   behind the mutation anchors `mirror-readings` and `mirror-attachments` (`scripts/mutation-user-scope.mjs`). Worth doing before Tier 3 if diaries of thousands of readings matter on PostgreSQL.
2. PostgreSQL is READ COMMITTED, not a snapshot: inside one process the writer gate makes the render one state; a second process writing during it (a second server, an import by `seshatctl`) can still interleave. A read-only
   `REPEATABLE READ` transaction would fix it, but the facade (`db/**`, not mine) has no isolation option. Tier 3.
3. The claims written for PostgreSQL (`gone.changes !== 1` in the purge, the conditional UPDATEs of `setTrashed`) cannot be proved on SQLite (one process, one gate: their branch is unreachable); they are checked by reading
   only. A PostgreSQL run with two connections would prove them.
4. After the commit of the render, `writeTree` copies attachment files by path (`mirror/export.ts:648-652`): an attachment purged between the commit and the copy makes that export fail with a file error (as before: the
   window is now the time between the commit and the copy). Not changed; the failure leaves the old mirror in place (`exportNow` swaps only a complete tree).

5. The mutation harness has no anchor for the user clauses of `case-trash.ts` (see Ownership above; `scripts/**` is not mine). A test now catches their removal; an anchor for `eq(cases.user_id, userId)` in
   `setTrashed` would make the harness check it too.

## Not checked
- PostgreSQL itself (not available to me), and any interleaving between two processes.
- The full suite and `corepack pnpm check` (not allowed); the browser tests (`e2e`); the web pages for the case trash (statuses and bodies of every answer are unchanged).
- `seshatctl users export` end to end (the account export tests cover `accountFiles`).

## Files changed
- `apps/server/src/rectify/case-trash.ts`, `apps/server/src/rectify/store.ts`, `apps/server/src/rectify/derive.ts`, `apps/server/src/rectify/m11-claims.test.ts` (extended)
- `apps/server/src/mirror/export.ts`, `apps/server/src/mirror/m11-claims.test.ts` (new)
- `docs/handoffs/m11-notes/t2-E.md` (this file)
- Checked after every flow: Biome on my files, `scripts/check-async-misuse.mjs`, `check-db-access.mjs`, `check-user-scope.mjs`, `check-sql-portability.mjs`, `tsc --noEmit -p apps/server`: all clean.

## Commits
- d37bdfb fix(server): trash, restore and purge of a case are claims inside one transaction (H-H5-03, H-H5-07)
- 684f2ff fix(server): a case is written only after its person is checked in the same transaction (H-H5-13)
- 8d3c8df fix(server): a finished search reads, compares and writes its summary in one transaction (H-H5-08)
- f2e3c26 fix(server): the mirror render reads one state of the database (H-H5-06)
- 020f750 test(server): the summary settle has a positive control, and a stranger cannot restore, trash or purge a trashed case
- 19c76f6 docs: T2-E notes (first version of this file)
- the commit after 020f750 that carries the corrections of this file (the control, the ownership test, the caveats)
