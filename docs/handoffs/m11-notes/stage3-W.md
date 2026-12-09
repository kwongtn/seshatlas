# Stage 3, task W (fixer W, Sonnet): small SQLite-visible defects the reviews found

Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-integ` (started at a840cab). One commit per item, explicit paths, Kwong Tung Nan identity.
Method: for items 1 to 3 the new `m11-claims.test.ts` of the owning directory was written first and run on the unchanged code (red), then the fix, then green;
item 4 got its red test the same way; item 5 is proved by reading. Logs of every run: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/W-work/` (`red.log`, `item4-red.log`, `item*-green.log`, `item2-focused.log`, `extra-callers.log`).
All tests ran with the project's `SESHATLAS_TX_STRICT=1`; the test file of each item starts requests in one tick (`Promise.all`), the one interleaving SQLite shows.

## Red run on the unchanged code (4 of 4 failed)

- `context/m11-claims.test.ts` entity page: `expected [ 200, 500, 500, 500, 200 ] to deeply equal [ 200, 200, 200, 200, 200 ]` (4 x `GET /api/entities/:id` + 1 recompute; snapshots wiped through the facade first)
- `context/m11-claims.test.ts` reading context: `expected [ 200, 500, 500, 500, 500 ] to deeply equal [ 200, 200, 200, 200, 200 ]` (4 x `GET /api/readings/:id/context` + 1 recompute)
- `packs/m11-claims.test.ts` overlay: `expected [ 200, 500, 500, 500, 500, 500 ] to deeply equal [ 200, 200, 200, 200, 200, 200 ]` (6 x `PUT /api/overlays/personal/rws-1909`)
- `readings/m11-claims.test.ts` reindex: `expected [ 200, 500, 500, 500, 500, 500 ] to deeply equal [ 200, 200, 200, 200, 200, 200 ]` (6 x `DELETE /api/interpretations/:id` of one reading)
- `packs/m11-claims.test.ts` C-5 (item 4): `Error: ENOENT: no such file or directory, stat '.../packs/overlay/kwongtn/rws-personal@0.3.0/overlay.yaml'`, reached after `row?.version === '0.3.0'` passed: the row is committed, the files are gone.

## 1. Context snapshots (review B F2, c3 H-H4a-06), commit 1524f64
- R/W sequence: `context/charts.ts` `ensureEntitySnapshots` (stored read, compute `entitySnapshots`, alive read, then `writeSnapshots(app.db, ...)`) and `context/snapshots.ts` `ensureSnapshots` (stored read, `freshSnapshots`, `writeSnapshots(app.db, ...)`); `writeSnapshots` = root DELETE (`deleteSnapshots`) then root INSERT, unique index `context_snapshots_owner`.
- Verdict: racy. A.DELETE, B.DELETE, A.INSERT, B.INSERT: B answers 500 (unique). Reachable on the entity page, the recompute route, the reading context route and `llm/bundle.ts` (`ensureSnapshots`).
- Test: `context/m11-claims.test.ts`, two tests (entity page + recompute; reading context + recompute). Both red above, green after. Asserts all 200 and one row per provider (provider ids distinct, more than zero).
- Fix: `charts.ts:493` the alive check (`tx.row(...)`, the `// scope:` line kept directly above it) and `writeSnapshots(tx, ...)` are one `app.db.tx`, opened only when `fresh.changed` (the old code ran the alive read always; it only mattered with `changed`); `snapshots.ts:187` `await app.db.tx(async (tx) => writeSnapshots(tx, owner, fresh.snapshots))`. The compute stays outside. `writeSnapshots` itself is untouched (every other caller already passes `tx`).
- Green: `context/m11-claims.test.ts` + `review/m6-review.test.ts` 2 files 14 tests; whole `context/` 75 files 1905 tests; `llm`, `entities`, `readings`, `annotations`, `search` (below) and `rectify` (uses `ensureEntitySnapshots` in `adopt.ts`) all pass.

## 2. `reindexReading` (review C-1, c3 H-H4b-03/04/05, H-H4a-05), commit dbdb1d1
- R/W sequence: `readings/store.ts` `reindexReading`: `readingRow` read, root `DELETE FROM readings_fts` (old L224), ~10 reads (`toReading`, `liveEntityNames`, `personalNames`, `castSearchText`, interpretation bodies), root `INSERT INTO readings_fts` (old L251). Root-handle callers: `llm/routes.ts` interpretation delete and restore, `annotations/routes.ts` `reindexFor`, `perf/seed.ts`, `entities/store.ts` when handed the root.
- Verdict: racy at the root handle (FTS5 refuses a second explicit rowid: 500); atomic under callers that pass a `tx`.
- Test: `readings/m11-claims.test.ts` (portable: statuses plus the search API, no FTS table named): 6 interpretations of one reading, search for their word finds the reading, then 6 DELETEs in one tick: all 200, the word is gone from the index, the question word still finds the reading (the last reindex read the committed state).
- Fix: `reindexReading` is now `await db.tx(async (tx) => reindexReadingRow(app, tx, readingId))` (a savepoint under a caller's tx, a transaction at the root); the old body is `reindexReadingRow`, unchanged. The whole function is inside, not only the two statements: the reads must belong to the same snapshot the INSERT writes, so the last reindex always wins with the newest state.
- Green: `readings/m11-claims.test.ts` 1 test; focused `readings llm annotations search entities`: 49 files, 816 passed, 1 skipped; `mirror mcp rectify` (other callers): 45 files, 504 passed.

## 3. Personal overlay PUT (review C-2, c3 H-H3-02), commit 0ce01a3
- R/W sequence: `packs/routes.ts` `PUT /api/overlays/personal/:deck_id`: validate, `reqNow`, root DELETE by (user_id, deck_id), root INSERT; primary key (user_id, deck_id).
- Verdict: racy (second insert hits the primary key: 500).
- Test: `packs/m11-claims.test.ts` first test: 6 PUTs in one tick, all 200, exactly one row, the stored note is one of the six, GET shows the stored `updated_at`.
- Fix: the two statements are one `insert(...).onConflictDoUpdate({ target: [user_id, deck_id], set: { doc, updated_at } })`, the form `S3-common.md` prefers (one statement, no gate held, builder only so it runs on PostgreSQL). The brief said "one `db.tx`"; C-2 offers both. The table has only `doc` and `updated_at` besides the key, so the upsert yields the same row as delete plus insert. Same pattern as `personal-prompts.ts:137` (json `doc` column). The now unused `and, eq` import is removed.
- PostgreSQL target checked in the files: `db/schema.pg.ts` `packOverlays` has `primaryKey({ columns: [user_id, deck_id] })` and `drizzle-pg/0000_baseline.sql:293` has `CONSTRAINT "pack_overlays_user_id_deck_id_pk" PRIMARY KEY("user_id","deck_id")`, so `ON CONFLICT (user_id, deck_id)` has its arbiter there (not run on a PostgreSQL server).
- Green: `packs/` 8 files 49 tests (includes `packs.test.ts` PUT-then-GET and the new tests); `mcp/tools.test.ts` + `mcp/review-i.test.ts` (they PUT overlays) with `packs`: 10 files 94 tests; `test/cross-user/matrix.test.ts` 194 tests; `check-user-scope` 301 statements (one fewer, as the two merged).

## 4. `commit()` of a pack install (review C-5), commit 85a5b1e
- R/W sequence: `packs/install.ts` `commit()`: file moves, `await app.db.tx(...)` (COMMIT), then `await app.packs.reload()` (database read), `rederivePlacements`, `reindexMethodReadings`, trash removal, all inside the `try` whose `catch` removes the new directories and renames the trash back.
- Verdict: wrong after COMMIT (C5): a rejection of the reload (or of the re-derive and the reindex, c3 H-H3-05) deleted the files the committed `packs` rows name.
- Test (cheap, so written): `packs/m11-claims.test.ts` "C-5": `vi.spyOn(s.ctx.packs, 'reload').mockRejectedValueOnce(...)`, import the `valid/overlay` fixture, expect 500, then the `packs` row exists AND `overlay.yaml` is on disk, and a real `reload()` makes the registry find the ref. Red (ENOENT) before the fix, green after; the spy is restored in `finally`.
- Fix (3 lines, nothing else in the function): `let committed = false;` before the `try` (L366), `committed = true;` right after the `await app.db.tx(...)` (L454), `if (committed) throw error;` first in the `catch` (L469). Failures before the COMMIT roll back the files as before; after it the error is rethrown with the files in place.
- Green: `packs/` 8 files 49 tests.

## 5. `runMirror` reads the active accounts once (review A F4), commit 31bb337
- R/W sequence: `jobs/run.ts:141` (failure branch of `mirrorTargets`): `(await activeUserIds(app)).length ? await activeUserIds(app) : [null]` read twice across an await.
- Verdict: racy only in a one-await window (an account disabled between the two reads leaves the loop empty and no `mirror.failed` row is written; the `throw e` still fires).
- Test: none new: proof is by reading (the window is one await; a deterministic test needs a mock of `activeUserIds` and of `rename` in a new `jobs/` file, outside the paths this task owns, and the advisor judged it not worth the budget). Regression check: `jobs/mirror-layout-failure.test.ts` (the layout-failure rows) passes.
- Fix: `const active = await activeUserIds(app); for (const userId of active.length ? active : [null]) await failed(userId, e, folders);`.
- Green: `jobs/` 6 files 32 tests.

## Guards after each change (each run green after items 1, 2, 3, 4, 5)
`node scripts/check-async-misuse.mjs` (560 files, 0 escapes), `check-db-access.mjs` (556 files), `check-user-scope.mjs` (302 statements, then 301 after item 3), `check-sql-portability.mjs` (ok), `cd apps/server && corepack pnpm exec tsc --noEmit -p .` (exit 0), `corepack pnpm exec biome check --write <my files>` (clean; it reformatted one test file once). No line of `scripts/mutation-user-scope.mjs` anchors a file I touched (its anchors are in readings/list.ts, readings/routes.ts, entities/store.ts, attachments/routes.ts, mcp/, oauth/, auth/sessions.ts, mirror/export.ts, llm/records.ts, professional/reports.ts, rectify/store.ts).

## Files changed
- `apps/server/src/context/charts.ts`, `apps/server/src/context/snapshots.ts`, `apps/server/src/context/m11-claims.test.ts` (new): 1524f64
- `apps/server/src/readings/store.ts`, `apps/server/src/readings/m11-claims.test.ts` (new): dbdb1d1
- `apps/server/src/packs/routes.ts`, `apps/server/src/packs/m11-claims.test.ts` (new): 0ce01a3
- `apps/server/src/packs/install.ts`, `apps/server/src/packs/m11-claims.test.ts` (second test): 85a5b1e
- `apps/server/src/jobs/run.ts`: 31bb337

## Found, not fixed (on the way; none is in the five items)
- `commit()` after a post-COMMIT failure: the old pack directories that were moved to `<packs>/.trash` are not removed (the success path removes them at the end of the `try`); nothing else sweeps `.trash`. Harmless garbage, not data loss.
- `ensureSnapshots` (reading owner) has no "still alive" check: a reading purged between the compute and the write can get snapshots written back (`context_snapshots` has no foreign key to its owner). Pre-dates the conversion in kind (the compute always awaited), wider now.
- `writeSnapshots(db, ...)` is still DELETE then INSERT for whoever passes a root handle; every caller in the repo now passes a `tx`.
- `llm/routes.ts` interpretation delete and restore still do `softDelete` and `reindexReading` as two steps (C-9 and the optional note of C-1): the index now converges to the committed state, but the pair is not one transaction.
- `reindexReading` at the root now holds the write gate for its ~10 reads (a few ms); callers that loop (`annotations/routes.ts` `reindexFor`, `perf/seed.ts`) take it once per reading.

## Not checked
PostgreSQL itself (no server: the PG reachability is the contract's reasoning, 4.4); the e2e suite and the Docker image; the whole `check` (only focused tests, as told); the web app; the `professional/` directory (no item reached me by message; `grep` finds no call of `reindexReading`, `ensureSnapshots`, `ensureEntitySnapshots` or `renderReadingBundle` there, so its tests were not run); whether real HTTP requests ever start in one macrotask (the tests start requests in one tick in-process).
