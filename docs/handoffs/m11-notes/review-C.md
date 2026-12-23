# Review C: readings, llm, search, attachments, learn, guides, stats, lookup, annotations, glyphs, diagrams, packs

Clone `m11-integ` (read at 7a2f465, HEAD 25457f3 when I finished; `git log 266e3ac..m11-integ -- <the 12 directories>` is empty, so no file of this group changed under me and every line number below is valid at HEAD; diff base f7a5a32). Read-only. All 53 files of the group read as full diffs (-U6 to -U20), the surrounding functions read where
the hunk hid them. Focused tests of the 12 directories: **44 files, 553 passed, 1 skipped** (`C-tests.log` in this folder, `--maxWorkers=2`, strict tx mode on).
Scratch proofs (outside the repo): `scratch/c-race.test.ts`, `c-race2.test.ts`, `c-race3.test.ts`, `fts5dup.mjs`, config `scratch/vitest.config.ts`.
Run: `cd <clone> && corepack pnpm exec vitest run --config <scratch>/vitest.config.ts --maxWorkers=1`.

## How I judged "live or dormant on SQLite"

I checked the premise in the code, not the document: the SQLite statement path is `Engine.statement` -> `gate.tryTake()` -> synchronous `run` -> `Promise.resolve(out)`
(`db/facade.ts` 55-90, `db/sqlite.ts` `driver`); a contended hand-off is `gate.wait().then(...)`; `Gate.release` resolves the oldest waiter directly. `setTimeout` and
`setImmediate` in `db/mutex.ts` are the watchdog only (lines 200-207), never the statement path. So a chain of awaited statements is pure microtasks:
**two chains interleave at every await only if they start in the same macrotask** (the harness `Promise.all([app.request(..), app.request(..)])`, any in-process
fan-out, or a real I/O await inside the read-to-write span). Real HTTP requests land in separate callbacks, so for the handlers below the SQLite exposure through
HTTP is small today; it is **live in-process (tests, MCP/scheduler fan-out) and fully live on PostgreSQL**, where every statement yields. The old code could not
interleave here at all (one synchronous stretch), so each proved item below is a behaviour change, not a pre-existing weakness.

## Findings, most severe first

### C-1. `reindexReading` at the root handle: DELETE then INSERT of the FTS5 row as two separate root statements. 500 under same-tick requests. [C3] PROVED
- c3 leads settled by this proof: **H-H4b-03** (`reindexReading`), **H-H4b-04** and **H-H4b-05** (interpretation delete and restore), **H-H4a-05** (annotations `reindexFor`); all four were MEDIUM in c3 (H-H4b-04 and H-H4b-05 VERIFIED there; H-H4b-03 and H-H4a-05 were NOT VERIFIED and are now proved).
- `readings/store.ts:221-257` (DELETE at 224, INSERT at 252, with ~10 awaited reads between). Root-handle callers: `llm/routes.ts:285` and `:292`
  (`DELETE /api/interpretations/:id`, `POST .../restore`), `annotations/routes.ts:37` (loop over every reading showing the renamed target), `entities/store.ts:318` when
  handed the root, `perf/seed.ts:100`. Inside a `tx` (create/patch reading, MCP accept) it is atomic.
- Interleaving: A.DELETE, B.DELETE, A.INSERT, B.INSERT. FTS5 refuses a second explicit rowid (`fts5dup.mjs`: `SQLITE_CONSTRAINT_PRIMARYKEY`).
- Proof (`c-race2.test.ts`): two `DELETE /api/interpretations/:id` of two interpretations of one reading started together -> statuses `[200, 500]`.
- Fix (smallest, covers every caller): make the body of `reindexReading` one `await db.tx(async (tx) => { ... })` (a savepoint under callers that already hold a tx).
  Optionally also wrap the `softDelete` + `reindexReading` pair of the two interpretation routes in one `app.db.tx`.

### C-2. `PUT /api/overlays/personal/:deck_id`: delete then insert as two root statements. 500 under same-tick requests. [C3] PROVED (c3 H-H3-02)
- `packs/routes.ts:229` (delete) and `:234` (insert); primary key `(user_id, deck_id)` (`db/schema.sqlite.ts:195-205`).
- Proof (`c-race.test.ts`): two PUTs started together -> `[200, 500]` (second insert hits the primary key).
- Fix: one statement, `insert(...).values(...).onConflictDoUpdate({ target: [packOverlays.user_id, packOverlays.deck_id], set: { doc, updated_at } })`, or both inside one `db.tx`.

### C-3. Personal prompts `edit()`: whole-document read-modify-write with the read outside the transaction. Silent lost update. [C3] PROVED (c3 H-H3-03)
- `packs/personal-prompts.ts:128` reads the document (`loadPersonal`), `:129` applies `change`, `:132` opens the tx that overwrites the whole `doc`. Used by block/template
  create, update, version, trash, restore.
- Proof (`c-race.test.ts`): two `POST /api/prompts/personal/blocks` started together -> `[201, 201]`, **one** block stored. Both transactions committed (both answered 201) and each `edit()` tx inserts its own `prompt.block.create` audit row (`recordAudit`, `packs/personal-prompts.ts:139`), so by reading the code the audit log ends with two rows for one stored block: the log disagrees with the data (audit row count not run).
- Fix: move `loadPersonal(tx, ...)` (give it an `Exec`) and `change(...)` inside the `db.tx` body; `change` is pure and synchronous, so the body stays DB-only.

### C-4. `PATCH /api/predictions/:id` and `PATCH /api/followups/:id` write the whole row built from an earlier read. Lost update. [C3] PROVED for predictions (**H-H4b-09**), read from code for follow-ups (**H-H4b-08**)
- `llm/routes.ts:324-346` (`next = { ...p, ...fields }` at 335, `update(predictions).set(next)` at 345 with no revision check); `llm/routes.ts:390-410` (`next = { ...f, ... }` at 394, `set(next)` at 405).
  The follow-up one sits in a tx, but the read `f` (`ownFollowUp`, line ~392) is outside it, so the tx does not protect it.
- Proof (`c-race3.test.ts`): `PATCH {text}` and `PATCH {status: 'withdrawn'}` started together -> `[200, 200]`, stored `text: "original"`, `status: "withdrawn"` (the text change is lost).
- Fix: `set` only the fields the body carries (the `set` object of `PATCH /api/interpretations/:id`, line 268, already does this and is safe), or read `p`/`f` through `tx` inside the body.

### C-5. `commit()` of a pack install: `await app.packs.reload()` now sits inside the `try` whose `catch` restores the old files. [C5] read from code
- `packs/install.ts:453` (inside the `try` that opens at 366 and catches at 465). The old `reload()` only reset a field and could not throw; `load()` is a database read.
  If it rejects after COMMIT, the `catch` deletes the new pack directories and renames the trash back, while `packs` rows (and audit rows) for the new version are committed:
  the database names a pack whose files are gone. (`rederivePlacements` and `reindexMethodReadings` after it had the same hazard already; c3 H-H3-05.)
- Fix: set `committed = true` right after the `await app.db.tx(...)` and make the `catch` skip the file rollback when it is set (or log and rethrow only).
- Likelihood on SQLite: low (a read of one small table). Tests cannot reach it.

### C-6. Attachment upload: the live check is outside the insert transaction, and its comment is now false. [C3 / C8] read from code (c3 H-H4a-04, H-H4a-08)
- `attachments/routes.ts:106`: `await ownReading(req, params.id, true); // still live after the await; nothing yields from here to the insert`, then `await app.db.tx(...)` at 107.
  The claim held while both were one synchronous stretch; now an awaited statement and a gate hand-off sit between them. A trash of the reading in that gap leaves a photo
  on a trashed (read-only) reading. Dormant on SQLite over HTTP (microtasks only after `writeAtomic`); live on PostgreSQL.
- Fix: re-read the reading with `tx` inside the body and throw `notFound('Reading')` when it is trashed or not the caller's; delete the comment.
- Quota (H-H4a-08): pre-dates the conversion (sharp and `writeAtomic` already sat between check and insert). The shortcut comment at line 82 understates it: N concurrent
  uploads can each pass `assertQuota` and overrun by N-1 photos, not one. Fix when it must be hard: check inside the insert tx with `tx`.

### C-7. `purgeReading`: plan read outside the transaction; the route's trashed check also outside. [C3] read from code (c3 H-H4b-01)
- `readings/purge.ts:112` reads counts and the file list, `:113` opens the tx; `readings/routes.ts:90` checks `row.deleted_at === null` before both.
  A restore in the gap: `deleteReadingRows(..., { trashedOnly: true })` keeps the reading row but still drops its FTS row, photos and snapshots, and a tombstone plus
  `reading.purge` audit row are written for a reading that still exists. A photo added in the gap is deleted from the table but its file is not in `files`, so it stays on disk.
- Fix: read the plan with `tx` inside the body and re-check `deleted_at` there (throw `READING_NOT_DELETED`).

### C-8. `rederivePlacements`: SELECT outside the transaction, writes derived from it. [C3] read from code (c3 H-H4b-11)
- `readings/store.ts:646-672`: `rows` (card_ref, rotation) read at root, then the tx writes `orientation_key`/`canonical` computed from those rows. A patch of the same reading in the
  gap is overwritten with derived values of the old card. Dormant on SQLite; derived cache only (no revision).
- Fix: run the SELECT through `tx` inside the body.

### C-9. Follow-up delete/restore: `softDelete` and `syncPredictionStatus` are two root writes. [C3] read from code (c3 H-H4b-06, H-H4b-07)
- `llm/routes.ts:414-427`. Two overlapping deletes can leave the prediction status computed from a half state (A reads the latest live follow-up, B trashes it and writes `open`, A then writes its
  stale status). The PATCH route already does the sync inside a tx.
- Fix: one `app.db.tx` around both.

### C-10. `PackRegistry` is stale between COMMIT and the end of `reload()`. [C7] low, read from code (c3 **H-H3-13**)
- `packs/install.ts:453` after the tx at ~412. The old `reload()` invalidated synchronously after `transaction()` returned; now another chain can read `app.packs.*` between the commit and
  the swap (a few microtasks on SQLite, one round trip on PostgreSQL). The held `rows` are self-consistent (whole-array swap, `load()` sorts before assigning), so the effect is a stale read, not a torn one.
  No fix needed on SQLite; on PG consider swapping in the new rows from the transaction's own result.

## The group's other c3 leads (verdicts from functions I read)
- H-H4b-02 (`patchReading`): sound, the revision is re-checked with `tx` inside the transaction. H-H4b-12 (`reindexMethodReadings`): sound, each slice re-reads the row through `reindexReading` inside its own tx.
- H-H4b-13, H-H4a-15, H-H4a-16 (`setDeleted`, annotation delete, attachment `setDeleted`): a check followed by one update; worst case last writer wins.
- H-H4b-14 to H-H4b-19: no new failure (inserts only, or inside a transaction); H-H4b-17 (`PATCH /api/interpretations/:id`) sets only the changed fields. H-H4b-14 `createReading` re-checks placement ids inside its tx.
- H-H4a-09 (thumbnail GET): two concurrent renders write identical bytes through `writeAtomic`; benign.
- H-H3-06 (`install` conflict check, then I/O, then `commit`): pre-existing (the awaits on `mkdir`/`writeFile` were already there); serialised by the `installing` queue.
- H-H4b-10 (`renderReadingBundle` write path): the write is `ensureSnapshots`/`writeSnapshots` in `context/snapshots.ts`, which is the other group's (H-H5-05); my side only awaits it.
- H-H4a-04/08, H-H4b-01, H-H4b-11, H-H4b-06/07: see C-6, C-7, C-8, C-9. H-H3-02, H-H3-03: see C-2, C-3.

## Counts by class (this group)
C1 0, C2 0, C3 8 (C-1, C-2, C-3, C-4 proved; C-6, C-7, C-8, C-9 read from code), C4 0, C5 1 (C-5), C6 0, C7 1 (C-10), C8 1 (the false comment, inside C-6).

## Looked at and found sound
- **Facade premise**: statement path and gate read in `db/facade.ts`, `db/mutex.ts`, `db/sqlite.ts` (microtask only; timers belong to the watchdog).
- **Transactions (C2)**: every `.tx(` body of the group is DB-only: `readings/store.ts` (createReading, patchReading, rederivePlacements, reindexMethodReadings slices),
  `readings/purge.ts`, `llm/routes.ts` (exports, interpretation create/patch, follow-up create/patch), `packs/install.ts` commit, `packs/personal-prompts.ts` edit,
  `attachments/routes.ts` setDeleted and upload, `annotations/store.ts` saveAnnotation. `glyphs/install.ts` install and delete use only synchronous fs (`lstatSync`, `renameSync`, `rmSync`) inside the
  body, which the contract allows; the awaited staging writes happen before the tx. No `try/catch` around a statement inside a body (no doomed-tx swallow). No nested `tx` anywhere.
  `reindexReading(app, tx, ...)` reads settings and names through `app.db` inside the body: they join the transaction (rule 3); intent is mixed but harmless.
- **Re-checks that are inside the tx**: `patchReading` re-reads the revision with `tx` and throws `REVISION_CONFLICT`; `createReading` `assertFreshIds` with `tx`; `saveAnnotation` read and write in one tx.
- **Promise handling (C1)**: `asChild` uses `return await` inside its `try`; `skyWindow(...).catch(...)` is a handled chain; `installPackFiles` queue and `withFileLock` are promise chains kept correct;
  no async function passed where a `void` callback is expected; no function reference handed to an array method that is now async (checked every `.map(f)`, `.filter(f)` site).
- **Array callbacks (C4)**: only two `Promise.all` sites exist in the group, `llm/bundle.ts placementsOf` and `readings/list.ts` `toReading`; both are pure reads and the result order comes from the array.
  `relatedReadings` became a sequential loop, so `entityIds` keeps reading order; `packs/install.ts` rows loop is sequential inside the tx. No `forEach(async)`, `filter(async)`, `sort(async)`, `reduce(async)`.
- **Errors (C5)**: no code in the group tests a driver message or code (`grep UNIQUE|SQLITE_|constraint failed` is empty). The one `try` that matters (`commit`) is C-5. `learn/routes.ts` `chartSource` awaits sit
  inside the same async functions as before, so their rejections reach the same `.catch`/`refuse`.
- **Clock (C7)**: `serverNow(app, tz?)` reads `app.clock()` first, then awaits only the instance zone when `tz` is absent: same single read per call. `createReading` and `patchReading` keep the old order
  (`userNow` as the snapshot stamp, `serverNow` after `freshSnapshots`); `freshSnapshots` takes `now ?? await serverNow(app)` once at entry; `DELETE/restore followups` keep two `reqNow` reads as before;
  `reqTz` keeps its per-request memo. No place reads the clock once and now twice.
- **Caches (C7)**: `PackRegistry` is constructed once (`context.ts:86`), loaded before first use (`:87`), reloaded after the only two production writers of `packs` (`packs/install.ts:453`,
  `mirror/import.ts:567`); `load()` sorts before assigning, so readers never see half a snapshot. `stats` `cardOf = cached(async ...)` memoises the promise (one read per key).
  `method-context.ts` WeakMap keys on row objects, which a reload replaces.
- **Tests (C6)**: all 23 changed test files read as diffs. The changes are mechanical: `.get()/.all()/.run()` -> `row/rows/exec`, `$client` -> `sqliteClient(...)` with a `sqlite-only` header, helpers
  made async and awaited at every use (grep for un-awaited `rows()/audits()/diagramAudits()/audit()/rowCounts()/owner()/fts()/overlap()` is empty), `reload()` awaited where tests write `packs` directly,
  `expect(await x()).toEqual(...)` keeps the same comparisons. No assertion removed or loosened. `diagrams.test.ts` "the gate of the import" calls `diagramGate`, which is still synchronous.
  The existing concurrency test (`packs.test.ts:305`, two imports of one pack) passes through the `installing` queue.
- **No SQL text or error text inspected**; `rawRow` results read with `?.` (`search/routes.ts`, `readings/list.ts` snippet, `readingPurgePlan`, `assertQuota`).
- Production code of `search/`, `stats/`, `lookup/`, `learn/`, `guides/`, `glyphs/routes.ts`, `diagrams/`: converted mechanically, no finding.

## Could not check
- PostgreSQL behaviour (no server); the e2e suite; the Docker image.
- Whether real HTTP requests ever start in one macrotask (pipelining, HTTP/2 behind a proxy): I relied on the gate code, not on a socket test.
- MCP, scheduler and other-group callers that may run these functions inside a transaction (`renderReadingBundle`, `statsReadings`, `listReadings`, `reindexReading` are called from `mcp/`, `entities/`, `mirror/`).
- No baseline run of the old code (the old handlers are visibly one synchronous stretch in the diff); the quota overrun (C-6) is argued, not run.
