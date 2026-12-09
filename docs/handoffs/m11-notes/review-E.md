# Review E: mirror (apps/server/src/mirror) and rectify (apps/server/src/rectify), M11.0 async conversion

Reviewer: E (Sonnet), 2026-12-09. READ-ONLY on every git tree; nothing changed, staged or committed.

Code reviewed: scratch clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-integ`. The brief named HEAD 542ed6a;
the fixers moved it while I worked (78394c0, 548f59b, a840cab). **None of my 32 files changed in those commits**
(`git diff 542ed6a..HEAD -- apps/server/src/rectify apps/server/src/mirror` = one new file, `rectify/m11-claims.test.ts`, the fixer's test for
the H-H5-02 follow-up). A working-tree mutation of `rectify/derive.ts` (`used + running` weakened to `used`) appeared for a while and was gone before
the next commit (the fixer's teeth check); I reviewed committed text only.

Read-only check at the end: `git -C <clone> status --short` printed nothing (clean); my scratch files are only under `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/E-work/` and `E.md`.

Order of the findings: consequence first, certainty stated per finding.

Counts by class: C1 0, C2 0, **C3 7**, C4 0, C5 0, C6 0, C7 0, C8 0. (Proved by a failing test: E-1, E-2 and E-6. Read from code: the rest.)

Proof material (scratch, outside the repo):
- test: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/E-work/tests/trash-race.test.ts`
- config: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/E-work/vitest.config.ts` (root = the clone's `apps/server`, `dir` = the scratch tests,
  symlinks `E-work/node_modules/{vitest,drizzle-orm,@seshatlas/core}` into the clone)
- also `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/E-work/tests/h13-log.test.ts` (log of the 500 of E-6, output `h13-log.txt`)
- re-run: `cd /private/tmp/claude-501/s/361461587217/scratchpad/m11/clone && rm -f ../review/E-work/outcomes.jsonl && corepack pnpm exec vitest run --config /private/tmp/claude-501/s/361461587217/scratchpad/m11/review/E-work/vitest.config.ts --maxWorkers=1`
- raw outcomes of the hop sweep: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/E-work/outcomes.jsonl` (kept as written by the last sweep)
- the focused run of the directories (clone, `--maxWorkers=2`, `--exclude '**/m11-claims.test.ts'`): 26 files, 226 tests passed,
  log `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/E-work/focused-run.log`.

## Findings, most severe first

### E-1. H-H5-03 purge races restore: a live case loses its saved versions, gets a tombstone, and the mirror becomes unimportable. C3. PROVED.
- Where: `rectify/case-trash.ts:44-97` (`POST /api/rectify/cases/:id/purge`): `ownCase` L46 and `deleted_at === null` L47 run outside the transaction, then
  `await reqNow(req)` L59, then `app.db.tx` L60. In the tx: revision count L61-66, **unconditional** `DELETE revisions` L68, `DELETE cases WHERE id AND deleted_at IS NOT NULL`
  L70 with its `changes` never checked, tombstone L71-79, purge audit L81-93.
- Failure (new on SQLite: the old code ran L46 to L60 in one synchronous stretch): A = purge of a trashed case, B = `POST .../restore` started 1 to 6 microtask hops later.
  A passes L46-47, B's UPDATE (`setTrashed`, L26) un-trashes the case, then A's tx runs. Both answer 200. Final rows (outcomes.jsonl, `first:"purge", n:1..6`):
  `live=1, any=1, revs=0, stones=1, audPurge=1, audRestore=1`: a **live case whose saved versions are gone, with a tombstone for it**.
  Consequence chain: the race is proved by the sweep; "the mirror becomes unimportable" is shown by the existing importer test plus the export code, not by a new run.
  `renderCaseFiles` (`rectify/mirror.ts:57-80`) writes every case of the user, live ones included, and the tombstones select of `renderMirror` takes the rows with the purge's `user_id`
  (`case-trash.ts:77`, the tombstone insert), so one export carries the case file and the tombstone for the same id. `parseCases` (`rectify/mirror.ts`, "was purged (index.yaml tombstones)") refuses that, and
  `rectify/mirror.test.ts:316-346` ("a stale copy of a purged case does not come back", L340) already shows `importMirror` rejecting a case file whose tombstone is present with `/was purged/`.
  An unimportable backup is the worst outcome in this group.
- Fix (smallest, statement order kept): check `changes` of the existing `DELETE cases ... AND deleted_at IS NOT NULL` (L70), and throw `CASE_NOT_DELETED` (422) unless it is 1.
  The throw rolls the tx back, which restores the revisions deleted at L68 just before it. Do not reorder to delete the case first: the comment at L67 says the code must not rely on the FK cascade
  and the PostgreSQL schema may differ. (Optional: add `eq(cases.user_id, row.user_id)` to that DELETE.)
- Certainty: race proved. The sweep ran 22 cases (first request restore or purge, the other started 0 to 32 hops later): all 11 restore-first cases are consistent; purge-first fails at hops 1, 2, 3, 4 and 6 (5 failures: live case, 0 versions, tombstone), hop 0 and 12+ are consistent (restore sees the purge and answers 404 or 422), hop 8 shows the E-2(b) shape. The band depends on timing on this machine but is stable across two runs.

### E-2. H-H5-07 `setTrashed` is no longer idempotent or single-audited. C3. PROVED twice.
- Where: `rectify/case-trash.ts:21-37`. `ownCase` L22, `deleted_at` computed with `await reqNow` L23, UPDATE L26 (no state predicate), audit L27.
- (a) Two `DELETE /api/rectify/cases/:id` in one tick on a live case: both read `deleted_at = null`, both UPDATE, both audit. Test "H-H5-07": 2 `rectify.case.delete`
  rows (the comment at L20 says "neither is audited twice"); the second timestamp wins (the comment says it keeps its first time).
- (b) Purge then restore (outcomes.jsonl `first:"purge", n:8`: status `[200,200]`, `any=0`, `audRestore=1`): restore answers 200 with `deleted_at: null` and writes
  `rectify.case.restore` for a case that is gone (its UPDATE matched 0 rows).
- Fix: one conditional UPDATE per direction (`SET deleted_at = ? WHERE id AND user_id AND deleted_at IS NULL`, and `SET deleted_at = NULL WHERE ... AND deleted_at IS NOT NULL`), audit only when
  `changes === 1`, in the same `db.tx`; on 0 changes re-read and return the stored state, or 404 when the row is gone.
- Certainty: proved by test.

### E-3. H-H5-08 `settle` can write a summary computed for answers the case no longer holds. C3. Read from code (timing dependent, not proved).
- Where: `rectify/derive.ts:229-302`. `caseRow` L265, answers/settings/packs compare L267-271, `await userNow` L282 (one or two root statements), UPDATE L290-295.
  The conversion made L282 a real await; before it, L265 to L290 was one stretch (the comment at the top of `settle` still says an edit "that happened meanwhile leaves it unwritten").
- Interleaving: a `PATCH` of the answers (clears `summary`, bumps `updated_ms`) is queued at the gate when A's `userNow` statement is issued; FIFO runs the PATCH first, then A's UPDATE
  writes the summary of the old answers. `staleOf` (`rectify/store.ts:82-93`) flags only engine, pack and no_summary, so nothing marks it.
- Fix: read `userNow` before the case read, then do read, compare and UPDATE in **one `db.tx`**. Hoisting `userNow` alone leaves two root statements (still a window).
  Do not make the UPDATE conditional on `updated_ms`: a title or notes edit also bumps it and would suppress a valid summary.
- Certainty: read from code; the window is real on SQLite, small.

### E-4. H-H5-06 the mirror render is no longer one consistent read. C3. Read from code.
- Where: `mirror/export.ts` `renderMirror` (about 40 root selects, from L433) and `rectify/mirror.ts:57-80` `renderCaseFiles` (cases select L63, versions select L71).
- Interleavings now possible on SQLite: (1) a saved version or an autosave `upgrade` revision committed between the cases select and the versions select gives a file with a version newer than
  the case's `revision`; `parseCases` refuses the whole mirror ("a version is newer than the case's revision"). (2) A reading purge between the journal read and the tombstones read puts the
  reading file and its tombstone in one mirror; the importer refuses it as purged. Before the conversion `renderMirror` was one synchronous stretch.
- Fix: the cheap, local part is `renderCaseFiles`' two selects in one `db.tx` (or one join). Closing every case needs the whole render in a read-only `db.tx`
  (reads and CPU only, no file I/O; `copyAttachment` only fills a map), which holds the process gate for the whole render: a trade-off (a long export blocks every request) for the orchestrator to choose.
  On PostgreSQL a READ COMMITTED tx is no snapshot either (needs REPEATABLE READ).
- Certainty: read from code. Likelihood low (needs a write inside an export run), consequence high (unimportable mirror).

### E-5. H-H5-09 entity purge builds its case plan outside the transaction that applies it. C3. Read from code. Fix is in another group's file.
- Where: `rectify/purge.ts:50-93` `planCasePurge` (reads cases and versions) is called from `entities/purge.ts:193` inside `plan()` (L114), run at L512, before `app.db.tx` at L515;
  `applyCasePurge` (`rectify/purge.ts:105`) runs inside the tx (`entities/purge.ts:601`).
- Failure: a `PATCH` of a linked case commits between plan and tx: apply writes `answers`/`title`/`notes` scrubbed from the OLD read and nulls the summary, so the edit is lost; a case linked
  after the plan is detached by `ON DELETE SET NULL` without being scrubbed.
- Fix: build the plan inside the same `db.tx` that applies it (reads plus pure computation), in `entities/purge.ts`. Do not "fix" `rectify/purge.ts`: its functions are fine as they are.

### E-6. H-H5-13 `entityProblems` check is outside the write transaction: a 500 where the old code answered 422. C3. PROVED.
- Where: `rectify/store.ts:417` (`createCase`) and `:483` (`patchCase`) check the entity (a trashed person is accepted), then `app.db.tx` at L445 / L485.
  A purge of that entity committing in between makes the INSERT/UPDATE violate the FK `rectification_cases.entity_id`: `DbError: FOREIGN KEY constraint failed`, answered as 500 INTERNAL
  instead of 422 `REFERENCE_INVALID` (`createCase` also audits after its tx, L450ff, so a crash between leaves a case without its audit row).
- Proof: scratch `H-H5-13` sweep (trash a person, then in one tick `POST /api/entities/:id/purge` and `PATCH /api/rectify/cases/:id {entity_id}` started n hops later): n = 19 and 20 give
  `patch: 500` with the log line `DbError: FOREIGN KEY constraint failed` (`h13-log.txt` beside the outcomes); n <= 18 give 200 (the link is cut by the purge afterwards), n >= 21 give 422.
  A narrow band (2 of 21 offsets) because the window is one gate hand-off, but it is exactly the case the old synchronous code could not produce.
- Fix: run `entityProblems(tx, ...)` as the first statement inside the tx in both functions (`createCase` and `patchCase`), and write the create audit in the same tx.

### E-7. Daily-quota undercount window in derive. C3. Suspected, LOW, no fix needed on its own.
- `rectify/derive.ts:119-161`: `used` (audit count) is read before an await, `running` synchronously after it. A job that finishes between the two (state `done`, so not running) whose
  `settle` has not yet written its audit row (L237, async now) is counted in neither: one extra search is admitted. Before, `used` and `running` were read at one instant and `settle` ran in the
  next microtask. A sub-millisecond window per job; mentioned for completeness.

### Not counted (kept as one line each)
- H-H5-12 (`mirror/export.ts` `exportNow`, audit insert FK after the file swap): the awaits were real fs awaits before the conversion; unchanged by it.
- H-H5-04 (`context/charts.ts` `ensureEntitySnapshots`): the root fix is in `context/charts.ts` (another group); `rectify/adopt.ts:77-81` `refreshCharts` is only a caller (it runs after the adopt tx, as before).
- H-H5-01 (`mirror/import.ts` `assertEmpty`/`assertNewAccount`): known, not reported.

## H-H5-02 (the eight critical flows, the one that was already fixed): the fix holds
`rectify/derive.ts:388` `checkQuotas(app, userId, jobs, await usedToday(app, userId))` then `jobs.start(...)` at L389. The `await` is an argument evaluated before the call, `checkQuotas` (L143-161) is
synchronous and reads `jobs.running(userId)` itself, and nothing awaits between it and `jobs.start`: the in-process claim is one synchronous stretch, so two requests cannot both pass with one free slot.
Both limits are decided there (`running >= concurrent`, then `used + running >= jobs_per_day`). The order of the checks (own, gate, pack, body, quotas, estimate, tz input, quotas again, start) is unchanged.
The fixer's `rectify/m11-claims.test.ts` (committed 548f59b, 8 searches in one tick against a limit of 2) covers the daily limit; `z1-review.test.ts` covers the concurrent limit. Only the L119-161 undercount
window of E-7 remains.

## Looked at and found sound
Production, each read as a whole function with its callers one level out:
- `rectify/store.ts`: `caseRow`, `ownCase`, `entityProblems`, `writeRevision` (DB statements only; `userNow` inside is two settings reads through the root handle, which joins the tx, so no non-DB await in a body),
  `ensureUpgradeRevision`, `listCases`, `createCase`, `patchCase` (the body re-reads the case in the tx; `activePackRef`/`loadQuestionPack` are registry snapshot reads), `undoAnswer`.
- `rectify/revisions.ts` (list, save, read, restore: bodies DB-only, order of `writeRevision` before the UPDATE kept, snapshot read first as the comment requires), `rectify/adopt.ts` (adopt and undo: the
  tx body calls `patchEntity`, which opens a SAVEPOINT; charts are refreshed after the tx; the "is all or nothing" test still injects the failure inside the tx), `rectify/case-trash.ts` tx body (DB-only; `checkpoint()` after it),
  `rectify/purge.ts` (`planCasePurge`, `applyCasePurge`: sequential loops), `rectify/mirror.ts` (`renderCaseFiles` order, `writeCases` sequential, parents before children), `rectify/summary.ts`, `rectify/capabilities.ts`,
  `rectify/pack.ts`, `rectify/pack-choice.ts`, `rectify/derive.ts` (`gate`, `packOf`, `usedToday`, `view`, the handlers; `settle` never throws and its promise never rejects, so the dropped `settled` in the job path is safe).
- `mirror/export.ts`: `renderJournal` (sequential `for...of` with `await toReading`, the `keep`/`bare` predicates stay synchronous), `entityDocs`, `renderMirror`, `mirrorTargets`, `exportNow` (`userNow` before render as before), `inQueue` (the only
  caller inside the account purge is after its tx), `writeTree`.
- `mirror/import.ts`: `assertEmpty`, `newUsername`, `assertNewAccount` (the `catch` re-throws, no swallowed DB error inside the tx), `assertOnlyOwnRecords` (`held` is a sequential loop with the same short circuit as `.some`),
  `writeEntities`, `insertReading` (tags `forEach` became a sequential `for...of`; same order), the `insert*` helpers, `writeRows` (the whole body is DB statements: `saveInstance`, `writeSnapshots`, `reindexEntity`, `reindexReading`,
  `derivePlacement` is synchronous; the snapshot computation and file copies happen before the tx), `importMirror` (`app.packs.reload()` after the commit).
- `idCollision` to `uniqueViolationOn(e, 'id')`: it asks for a unique violation whose columns are exactly `['id']` (the old regex took any `.id` suffix); stricter, harmless for this schema.
- Clock reads (C7): `serverNow(app, tz?)` reads `app.clock()` before awaiting `instanceTz` when `tz` is undefined (drift of microseconds); `tz ?? ...` also catches `null`, which no caller passes.
  `userNow` inside `audit()` and `writeRevision` is read once per row, as before. `req.tz` memo is kept.
- Dropped promises (C1): none in the 15 production files (the async-misuse guard is green and my own grep for `.then(`, `Promise.all`, `forEach`, `.map(async`, `.some(async`, `.catch(` found only the pre-existing `Promise.all` over file reads in `import.ts:426`,
  the `finished.then(async ...)` above, and `.catch(() => null)` on `readFile` calls that were already async).
- Tests (C6): all 19 test files of the group (plus the new `m11-claims.test.ts`) compared hunk by hunk with 565ffea: assertion-bearing line counts equal or +1 from line wrapping, `it(` counts equal, no `skip/todo/only` added, `rejects.toThrow` conversions in
  `mu6-usernames.test.ts` keep the error-code matcher, `vi.waitFor(async () => expect(await ...))` in `derive.test.ts` still fails on timeout, the fake in `mu6-usernames.test.ts` gained `row`. 12 files gained a `// sqlite-only` first line (mirror: clients, import-as, mirror, mu6-usernames, not-shared, per-user, property, sessions, spellings; rectify: case-versions, mirror, purge); they are among the 98 marked files of conversion doc section 7, which the brief lists as known (at least `rectify/purge.test.ts` and `case-versions.test.ts` query `sqlite_master`, so they are genuine SQLite files, not part of the 54 generic ones). I did not re-classify them.
- Focused run: 26 files, 226 tests, all green (clone, `--maxWorkers=2`).

## Could not check
- PostgreSQL (READ COMMITTED semantics, the cross-process CLI beside a server, `pg` behaviour of `row` without `.limit(1)`: the `rev` select of `adopt.ts` undo orders by revision and has no limit; bounded by `max_revisions_per_case`).
- E-3, E-4, E-5 as running failures (read from code; a constructed interleaving would need hooks into the facade, skipped on advice).
- The unchanged parts of `mirror/import.ts` (parse paths, `installPackFiles`, `parseEntities`) and `mirror/format.ts`/`entity-file.ts`; helpers outside my list that I only followed one level (`toReading`, `patchEntity`, `reindexReadingsOf`, `writeSnapshots`, `saveInstance`, `settingsDoc`, `activeMethodPacks`).
- The web app, e2e, Docker image, the full `check`.
