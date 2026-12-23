# Review B: entities (M11.0 async conversion). Reviewer R-B, 2026-12-09

Code: clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-integ` @ 266e3ac. Nothing in the clone or the main tree was changed by me
(my directory `apps/server/src/entities` is byte-equal to HEAD; the clone's working tree carries someone else's uncommitted `oauth/routes.ts`,
`oauth/store.ts` and `oauth/m11-claims.test.ts`, which I did not touch or review). All line numbers below are the clone's (post-conversion), not c3's.

Summary: the conversion of group B is faithful. No C1, C2, C4, C5, C6, C7 defect found. Every finding is a C3 (check-then-write) or C8 note, and every
C3 is a lead c3 already carried (H-H4a-*): this review **confirms six of them with a failing test on the SQLite facade** (two requests in one tick, or the
author's own "run something just before the commit transaction" hook: F1 to F6), confirms two more from code (F7, F8), and records H-H4a-10 as fixed.
F2 is CROSS-GROUP: the code that must change is in `context/` (the context reviewer may count it too); the handler that breaks is mine. It is also the only finding
whose path on SQLite production (cold window after boot, reasoned) the conversion opened. c3 has no CRITICAL or
HIGH entry in my files (H-H4a-01, 02, 03, 07 are MEDIUM, 11 to 14 LOW), so there is nothing to refute at that level.

Counts per class: C1 0, C2 0, C3 8 (all confirmed c3 leads; 6 proved, 2 read), C4 0, C5 0, C6 0, C7 0, C8 1 (info).

Reachability key (contract 4.4): **PG** = every statement yields, so any of these is reachable by two ordinary requests. **SQLite prod** = closed unless the flow
awaits real I/O between the read and the write (then it was already open before M11, called EXISTING-AWAIT). **tests** = SQLite, only requests started in
one tick (`Promise.all`) or the `db.tx` hook; this is how I proved them.

## Findings, most severe first

### F1. Entity purge: the checks and the plan are read outside the transaction that applies them (H-H4a-01). C3. PROVED (2 of 3 sub-cases), reachable: PG; tests
Where: `apps/server/src/entities/purge.ts:502-648` (`purgeEntity`): `ownEntity` :508, `deleted_at` check :509, `plan(...)` :512 (about 30 statements, all root),
`await reqNow(req)` :513, then `app.db.tx` :515-638. The only state clause is the last statement, `DELETE entities ... AND deleted_at IS NOT NULL` :605-607,
whose `changes` is never read. Before M11 :508 to :515 was one synchronous stretch; now every await is a place another request can run.
Failure (proved, `proof/b-proof.test.ts`, output in `proof/run.log`):
- (b) `Promise.all([POST .../purge, POST .../restore])` on a trashed person who is the querent of a reading: both answer 200, the entity row is LIVE
  (`deleted_at` null), a tombstone and an `entity.purge` audit row exist, and the reading's querent is `{"type":"anonymous","label":"c6a6102e"}` with the
  question text scrubbed to "Does @c6a6102e care?". A live entry half purged (attachments, reports, snapshots, mentions, FTS row also gone) that the
  tombstone says does not exist. Irreversible.
- (c) `Promise.all([purge, purge])` (a double click): both answer 200 (the second used to be 404), `tombstones` has 2 rows for the id and `audit_events` 2 `entity.purge` rows.
- (d) read from code: `tx.delete(attachments).where(owned)` :595 deletes every entity-owned row present at commit, but `removeUnreferencedFiles(app, p.files)` :639
  only gets the plan-time list, so a row added after the plan leaves its file on disk with no row.
Fix (smallest): move the whole body into one `app.db.tx`: first statements `ownEntity(req, id)` and the `deleted_at`/confirm checks (root helpers join the tx,
contract 4.1 rule 3), then `plan(...)` (reads plus CPU only, allowed in a body) and `reqNow`, then the writes; make the final entity DELETE a claim
(`(await tx.exec(...)).changes === 1`, else throw to roll everything back); take the file list from the transaction (`tx.rows(tx.delete(attachments).where(owned).returning({ sha: ..., ext: ... }))`),
not from the plan; keep `removeUnreferencedFiles` and `app.db.checkpoint()` after the commit (checkpoint is refused inside a tx). `previewPurge` keeps its own outside plan (an estimate).

### F2 (CROSS-GROUP: fix lives in `context/`). The entity page GET can answer 500 when two snapshot writes meet (H-H4a-06, seen from group B). C3. PROVED, reachable: PG; tests; SQLite prod only in the cold window after boot (reasoned, see below)
Where: `entities/page.ts:186` (`GET /api/entities/:id`) and `entities/routes.ts:46` (`refreshCharts`: POST create, PATCH, recompute) call
`context/charts.ts:480` `ensureEntitySnapshots`, which ends in `writeSnapshots(app.db, ...)` (`context/snapshots.ts:149-161`): a root DELETE, then a root INSERT,
no transaction, unique index `context_snapshots_owner`. The files that need the fix are in the context group; the handler that breaks is mine.
Failure (proved, `proof/b-proof3.test.ts`, `proof/run3.log`): a person with a birth and no stored snapshots; `Promise.all([GET, GET, POST .../charts/recompute])`
answers `[200, 500, 200]`. The 500's cause, taken from the logged error (`proof/b-proof3-log.test.ts`, `proof/run-log.log` line 30): `unhandled kind=unique code=SQLITE_CONSTRAINT_UNIQUE
msg=UNIQUE constraint failed: context_snapshots.owner_type, context_snapshots.owner_id, context_snapshots.provider_id`. Old code did DELETE and INSERT in one synchronous stretch.
Reachability note (answers c3's open point "does computeSnapshot ever leave the microtask queue"): `context/` has no timer, worker or file read, but the providers load
lazily with `await import('iztro')` inside the compute (`packages/core/src/providers/ziwei.ts:295`, `ziwei-flow.ts:591`; the Swiss backend is loaded once at boot by `initEphemeris`, `main.ts:28`, so it is not a per-request window).
The FIRST such import after boot is real I/O; two requests awaiting the same in-flight import resume in one microtask drain and then run in lockstep, exactly as in the proof.
So on SQLite prod F2 is open in the cold window after boot (first page views of persons with a birth and no stored snapshots), and closed afterwards (a cached module resolves in
the microtask queue; reasoned, not measured). Old code was safe there: delete and insert ran in one synchronous stretch. On PG it is open on every doubled page load.
Fix: write the snapshots in one `db.tx` (alive check on `tx`, then `writeSnapshots(tx, ...)`), keep the compute outside. Same for `ensureSnapshots` (`snapshots.ts:176`).

### F3. `patchEntity` decides from a row read before its transaction (H-H4a-02). C3. PROVED (c), reachable: PG; tests
Where: `entities/store.ts:507-561`; the row comes from `liveRow` in `entities/routes.ts:138` (also `rectify/adopt.ts:150`, `:214`). Stale uses: `checkProperty` :510,
`nextClient(row.client, ...)` :512-518, `row.name` :521, `row.spellings` :525, `row.pseudonym` :530. The transaction :519-560 never re-reads the row.
Failure (proved, `proof/b-proof.test.ts`): `Promise.all([PATCH {pseudonym:'Zed Zane'}, PATCH {name:'Zed Zane'}])` both 200, row ends `name = pseudonym = 'Zed Zane'`
(PSEUDONYM_IS_NAME broken; the redactor then maps the name to itself, so the real name stays in an export). Same shape, read from code: two `client` patches
(`intake_notes` and `referral_source`) both merge against the old JSON and the second erases the first key; `{type:'person', property:null}` against `{property:{...}}` leaves a
person with property facts.
Fix: inside the `db.tx`, `const fresh = await entityRow(tx, row.id)` (refuse when absent or trashed), then compute `checkProperty`, `nextClient` (synchronous crypto, allowed) and the name/pseudonym checks from `fresh`.

### F4. Entity transfer import: the plan is a torn read and the commit writes it back (H-H4a-07). C3. PROVED (with the author's own hook), reachable: PG; SQLite prod for zips with photos or on the first chart computation after boot (real I/O between plan and commit: `assertDiskRoom`, `exists`, `writeAtomic`, and the lazy `import('iztro')` inside `verifiedEntitySnapshots`, `commit.ts:262-266`), already open before M11 in those cases
Where: `entities/transfer/commit.ts:380-414` (`runImport`: `plan()` = 13+ root statements, `plan.ts:225-668`), `commitPlan` :225-377, transaction :306-362. The only re-check in the
transaction is merge-target existence and not-trashed (:308-318).
Failure (proved, `proof/b-proof2.test.ts`, `proof/run2.log`; the hook is the same trick as `import-merge.test.ts` "racing": wrap `db.tx` so a request runs just before the commit):
target "Rowan Pike" has aliases `['Ro']`; a merge import with aliases `['Ro','RP']` is planned; before the commit a `PATCH aliases ['Ro','Meanwhile']` returns 200; the import answers 200 and
the aliases end `['Ro','R. Pike','RP']`: "Meanwhile" is gone, silently. Read from code, same cause: the patch fields (`commit.ts:160-174`), `storyEdits` :184-190, `linkAdds` (`position` from the plan), the `NAME_IS_PSEUDONYM` check (`pseudonymKeys` is plan-time), `PURGED_HERE`, and the attachment quota (`plan.ts:638-644`) are all plan-time.
Fix: after the file copy, inside the `db.tx`, re-read each merge target's state (`stateOf(tx, target)`), recompute `mergeInto` (CPU only) and write that; or re-run `plan()` on `tx` as the first statements and throw `TRANSFER_BLOCKED` with `CHANGED` when the decisions differ.
Note: H-H4a-10 (link primary key violation read as a 500) is FIXED by the conversion: `commit.ts:368` uses `isUniqueViolation(e)`, which also looks through `cause`, so on PG the same race ends in the clean 422 `TRANSFER_BLOCKED` (c3 wrote 409; `import-merge.test.ts` asserts 422).

### F5. `PATCH /api/stories/:id` writes all three fields from a stale story (H-H4a-03). C3. PROVED, reachable: PG; tests
Where: `entities/routes.ts:180-200`: `ownStory` :181, then `next = {...s, text: body.text ?? s.text, ...}` and `UPDATE ... SET date, text, tags` :190-196.
Failure (proved, `proof/b-proof4.test.ts`, `proof/run4.log`): `Promise.all([PATCH {text:'new text'}, PATCH {tags:['kept']}])` both 200, row ends `text = 'old'`, `tags = ["kept"]`: the text edit is lost; the answer of the loser also shows the stale merge.
Fix: `UPDATE ... SET <only the keys present in body>, updated_at WHERE id AND deleted_at IS NULL` and `changes === 1` (else 404) inside the tx, then read the row in the same tx for the answer.

### F6. A purge between a check and its insert turns a clean 404/422 into a 500 (H-H4a-11, H-H4a-12, H-H4a-13c). C3. PROVED for 11 and 12, reachable: PG; tests
Where: `PUT /api/entities/:id/links` `entities/routes.ts:206-254` (`missingEntities` :213 before the tx :236); `POST /api/entities/:id/stories` :160-178 (`liveRow` :161); `POST .../consent` :256-300 (`liveRow` :257, tx :279).
Failure (proved with the `db.tx` hook, `proof/b-proof4.test.ts`): the target (or the entry) is trashed and purged after the check: PUT links answers 500 (expected 422 REFERENCE_INVALID), POST stories answers 500 (expected 404). Cause, from the logged errors (`proof/b-proof4-log.test.ts`, `proof/run-log.log` line 17): two `unhandled kind=foreign_key code=SQLITE_CONSTRAINT_FOREIGNKEY msg=FOREIGN KEY constraint failed`; a `DbError` is not an `AppError`, so `toProblem` logs `unhandled` and answers INTERNAL.
Fix: do the check on `tx` as the first statement of the body, or map `isForeignKeyViolation(e)` (db/exec.ts:134) to the same answers.

### F7. Consent records: stamps are taken before the transaction (H-H4a-13 a, b). C3. READ from code, reachable: PG only
Where: `entities/routes.ts:256-300`: `reqNow` :270 and `recorded_at` :271 are fixed before the tx :279; the gate reads `entities.consent` (UPDATE :295), the history is ordered by `created_at`.
Failure: a refusal and a grant submitted together (double submit, opposite values): the later stamp can commit first, so `entities.consent` (what the gate reads) can say "granted" while the newest history row says "refused". The gate, not the history, decides exports, so a refusal could be overridden by an older grant. Needs sub-millisecond overlap on PG.
Fix: take `now` inside the tx, or make the UPDATE conditional on the stored `recorded_at` being older.

### F8. `setDeleted` and `setStoryDeleted` update by id with no state clause (H-H4a-14). C3. READ from code, reachable: PG; tests
Where: `entities/routes.ts:49-62` and :80-91: state read first (:50, :81), `UPDATE ... WHERE id` :55 / :86, `changes` unread.
Failure: trashing twice in parallel resets `deleted_at` to the later stamp; trash or restore racing a purge updates 0 rows and still answers 200 `{id, deleted_at}` for an entry that is gone, after `reindexReadingsOf`/`reindexEntity` ran on nothing.
Fix: `WHERE id AND user_id` plus the expected state, `changes === 1` or NOT_FOUND, inside the tx.

### F9 (info, C8). Multi-statement reads are no longer one snapshot. No fix asked.
`exportEntity` (`entities/export.ts:27-35`: `entityDocs`, `readingIdsOf`, `renderJournal` are separate root reads), `buildTransfer` (`transfer/export.ts`), `entityDetail` (`page.ts:178-237`) and `listEntities` (`list.ts`) read in several steps outside a transaction. On PG a rename between steps gives an export with one name in `entity.yaml` and another in a reading. Nothing is lost or leaked; the audit row (counts and sha) is still true of the zip written. If a consistent subject-access export is wanted, run the reads in one `db.tx` (reads only, no I/O) before the `readFile` loop.

## Looked at and found sound (traced in full on the clone)

Production, every function of these files was read whole, with its diff against f7a5a32:
- `entities/store.ts` (all): `allocatePseudonym` :340-368 and `pseudonymTaken`: both callers run it inside a `tx` (`createEntity` :468, `freshPseudonym`
  `commit.ts:70` from the tx at :306), the gate serialises transactions, the unique index `entities_pseudonym` is the backstop. **Proved** by `proof/b-proof5.test.ts`:
  30 creates in one tick got 30 distinct generated pseudonyms and no error; 10 creates with one chosen pseudonym gave exactly one 201 and no 500.
  `createEntity` (all validation before the tx, `userNow` read once), `reindexEntity` (delete + insert of the FTS row, every caller passes `tx`), `checkPseudonym`, `writeAliases`, `entityView`, `aliasesOf`, `redactableEntities`, `mentionTargets`, `readingCounts`, `missingEntities`.
- `entities/routes.ts`: every `db.tx` body (:53, :84, :173, :190, :236, :279) awaits statements only; `ownStory` keeps its try/catch around `await liveRow`; handlers that return a promise without `async` (`purge`, `export`) cannot throw synchronously.
- `entities/purge.ts`: the tx body (:515-638) awaits statements only; helpers followed: `deleteSnapshots`, `applyCasePurge` (`rectify/purge.ts:105`), `reindexEntity`, `reindexReading` (`readings/store.ts:221`: `personalNames`, `castSearchText`, `methodDataFor` are database reads; root-handle statements join the tx by contract 4.1 rule 3, intent unchanged). `clearChartCache()` inside the body is synchronous and harmless on rollback. `checkpoint()` and `removeUnreferencedFiles` run after the commit. Every `plan()` read loop is sequential.
- `entities/transfer/commit.ts`: the tx body (:306-362) awaits statements only (`writeEntities`, `insertReading` `mirror/import.ts:690`, `insert*`, `reindexReading`, `writeSnapshots`); all file I/O, chart computation and `providerOptions` happen before it; no try/catch inside the body (no doomed-transaction swallow); the catch :364-370 covers a `return await`-style `await withLocks(...)`; `isUniqueViolation` replaces the message regex correctly (also looks through `cause`; a nested savepoint is not involved).
- Lock order between file locks and the gate is consistent: `commitPlan` holds file locks, then waits for the gate; the upload route does the same; every `removeUnreferencedFiles` caller (`entities/purge.ts:639`, `readings/purge.ts:137`, `people/purge.ts:163`, `commit.ts:366`) runs after its `tx` has closed, and no tx body takes a file lock, so there is no cycle and no deadlock for the facade to break.
- `entities/transfer/plan.ts`: the one `Promise.all` (:313-358) is N independent reads (`entityRow`), the callbacks only push to their own local `issues`, the result order comes from the array, `newId()` and all writes are outside it; `try { await assertQuota } catch` :638-644 is awaited; the rest is sequential.
- `entities/page.ts`, `list.ts`, `export.ts`, `transfer/export.ts`, `transfer/related.ts`, `transfer/routes.ts`: awaits in source order, `reqNow` read once per use at the same logical place as before (the audit stamp is taken after the zip is built, as before), sort and flatMap callbacks are synchronous, `renderJournal`'s `keep` callback stays synchronous.
- `transfer/slot.ts` and `import-routes.ts` (unchanged): the slot is a synchronous check-and-set taken by the dispatcher after the (async) session read and released in its `finally`; `runImport` is awaited inside the handler's try.
- Module state: the only module-level mutable state in the directory is the slot `WeakSet`; `context/charts.ts` `cache`/`epoch` is another group's.

Tests (all 17 changed test files plus `transfer/testing.ts`): assertion counts (`expect(`) and test counts per file are identical before and after; every changed assertion line only gained an `await`/helper call; no `rejects`/`toThrow` conversions exist in this directory; all `dump(s)` uses are awaited; the fault-injection helpers (`import-hardening.test.ts` `failing`, `import-merge.test.ts` the two `tx` wrappers) still wrap `db.tx`, await `before`/`during`, and throw after the last write, so they keep their meaning; `purge.test.ts` "a failure midway leaves nothing half-purged" still uses the SQLite trigger and the raw dump. `testing.ts` `dump` reads the FTS tables through `sqliteClient` (SQLite-only, marked).
Focused tests: `corepack pnpm exec vitest run --project server --maxWorkers=2 apps/server/src/entities` from the clone: 27 files, 587 tests, all passed (25 s). Log: `B-work/entities-tests.log`.

## Could not check

- PostgreSQL itself (no server, no `SESHATLAS_TEST_DATABASE_URL`): all "PG" reachability is inferred from contract 4.4; the proofs run on SQLite with requests started in one tick or the `db.tx` hook.
- The fixes: nothing was applied or tried; the "fix" lines are designs from reading the code, not tested.
- Helpers outside my list were followed one level only (`ensureEntitySnapshots`/`writeSnapshots`, `renderJournal`, `entityDocs`, `insertReading`, `reindexReading`, `applyCasePurge`); `rectify/adopt.ts` calls `patchEntity` (:150, :214) and inherits F3; whether it calls it inside its own tx (nested savepoint) was not read.
- `entities/transfer/zip-read.ts`, `merge.ts`, `scrub.ts`, `mentions.ts` (no database use) and the web app / e2e were not reviewed.
- Reachability on SQLite prod for F1 to F8 was reasoned, not measured: it rests on every awaited statement staying in the microtask queue and on the dispatcher having no real I/O between handler start and the writes. Whether a cached `await import(...)` really stays in the microtask queue on this Node (relevant to the cold-window claim in F2) was not measured.

## Re-run the proofs

Config and tests are in `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/B-work/proof/` (nothing in the repo). From the clone:
`cd /private/tmp/claude-501/s/361461587217/scratchpad/m11/clone/apps/server && corepack pnpm exec vitest run --config /private/tmp/claude-501/s/361461587217/scratchpad/m11/review/B-work/proof/vitest.b.config.ts --maxWorkers=2 [b-proof | b-proof2 | b-proof3 | b-proof4 | b-proof5]`
Expected today: b-proof 3 failing (F1 b, F1 c, F3), b-proof2 1 failing (F4), b-proof3 1 failing (F2), b-proof4 3 failing (F5, F6 twice), b-proof5 2 passing (pseudonym counter sound). Each failing test prints its observed state (`RESTORE-VS-PURGE`, `DOUBLE-PURGE`, `PATCH-RACE`, `MERGE-RACE`, `SNAPSHOT-RACE`, `STORY-RACE`, `LINKS-RACE`, `STORY-ADD-RACE`) in the run logs; after the fixes they become the regression tests.
