# Review F (professional, context, backup, app/lib/dispatch, leftovers): M11.0 async conversion

Reviewer F, 2026-12-09. Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-integ` (read-only). 76 files in the brief (57 tests, 15 production files in professional/context/backup, plus app.ts, dispatch.ts, lib.ts, vitest.config.ts).
Production files read in full with their callees one level down; the 57 changed test files compared by token diff (see "found sound").

Counts per class: C1 0, C2 0, C3 5 (F1 to F5; F7 is a sixth, info only), C4 0, C5 0, C6 0, C7 1 (F6, info), C8 0.

Headline: **no finding changes SQLite production behaviour.** All are reachable on PostgreSQL (every statement yields) or in tests that start requests in one tick (or with the `db.tx`/`row`/`rows` hook the suite already uses).
On SQLite prod a handler stretch with no real-I/O await cannot interleave with another request. How sure I am of that, per finding: MEASURED for the snapshot chain (F3, F4: the lazy `import('iztro')` stays in the microtask queue, node probe and esbuild output);
VERIFIED by reading for F2 (the DB reads of `subjectExport` and `renderJournal` come before the first `readFile`) and F5 (`ownReport` then one tx); SCANNED, not fully traced, for F1 (no `fs`, `argon2`, `sharp`, timer, `fetch` or worker in `readings/views.ts`, `readings/store.ts`
(apart from the unrelated reindex slice loop at :696-701), `readings/routes.ts`, `settings/store.ts`, `annotations/names.ts`, `time.ts`; the callees of `readingDetail` beyond those are not traced); REASONED for F6.
F4 is the same finding as B.md F2 (count once) and refutes B's "SQLite prod cold window". Three of the five C3 findings (F1, F2, F3) break a privacy guarantee (purge, redaction) and are proved with a hook; they rank above the 500 of F4.
No c3 entry for group F is marked CRITICAL or HIGH (the brief asked to confirm or refute those): there is nothing at that level to confirm or refute here; the MEDIUM and LOW leads are in the verdicts.
PG note for every fix below: `db/pg.ts:197` builds its handle with the shared `createDb` (same Engine and root gate as SQLite) and a top-level `db.tx` holds the root gate until COMMIT (contract section on `tx`; the root statement "runs on the pool through the root gate"),
so while a `db.tx` is open nothing else in the server runs a statement, and one `db.tx` is an atomic and consistent unit on PG as on SQLite. Only writers outside the server process (dbtool, psql) are not covered (`SERVER_LOCK_KEY` refuses a second server).

Reachability key as in B.md: **PG** = two ordinary requests; **tests** = same-tick `Promise.all` or a hook; **SQLite prod** = needs a real-I/O await between the two statements.

## Findings, most severe first

### F1. A session report is built from many awaited reads and inserted by a transaction that re-checks nothing: a purge in the gap leaves the purged name, or a whole orphan report. C3 (privacy), MEDIUM. PROVED with a hook (`F-work/proof/f-proof1.test.ts` P1, P2); PG + tests; SQLite prod closed (scanned, not fully traced). Lead H-H3-10.
Where: `professional/reports.ts:50-185` (`POST /api/readings/:id/reports`: `ownReading`, `loadReading`, client row, `readingDetail`, settings, `reqNow`, then `app.db.tx` insert + audit at :155-185). Before M11 this was one synchronous stretch.
- P1 (a person named in the reading is purged between the reads and the insert): `P1-REPORT-VS-PURGE-OF-MENTIONED {"purgeStatus":200,"reportStatus":201,"reports":1,"nameSurvives":true}`.
  The purge scrubs the frozen reports it listed in its plan (`entities/purge.ts:381-398`, applied at :561); a report inserted after the plan is not in the list, so the purged person's name stays in a stored report.
- P2 (the client is purged between the reads and the insert): `P2-REPORT-VS-PURGE-OF-CLIENT {"purgeStatus":200,"reportStatus":201,"orphanReports":1,"clientNameInRow":true}`. `reports.entity_id` has no foreign key
  (`db/schema.sqlite.ts:983`, "so a purge can still find the rows") and `entities/purge.ts:598` deleted only the rows that existed, so a report with the client's name and text survives the purge.
- P2b (read from code, not run): a reading purged in the gap trips the FK `reports.reading_id` (cascade, :981): a `DbError`, 500 where the old code answered 404 (same shape as B.md F6).
Fix: a re-check of "still live" is NOT enough for P1 (the client, reading and interpretation all stay live; the purge only rewrites their text). Move the reads that build `content` into the insert `db.tx` (`ownReading`, `loadReading`, the client row, `readingDetail`, settings, `reqNow`;
statements plus synchronous CPU are allowed in a body, `reqNow` and `settingsDoc` are root reads that join the tx), then insert and audit. This needs B.md F1 as well (the entity purge reads its plan inside its own transaction).
With both, the gate serialises the two: either the report reads the scrubbed text (or finds the client gone and answers the usual 422/404), or the purge's plan, read inside its transaction, sees the new report and rewrites or deletes it. Replay P1 and P2 against it.

### F2. `subjectExport` reads its whole subject in a dozen-plus separate statements; a write in between gives a torn export, and a stranger's real name can reach the client. C3 (privacy), MEDIUM. PROVED with a hook (`f-proof3.test.ts`); PG + tests; SQLite prod closed (verified by reading). Lead H-H3-07 (c3 called it EXISTING-AWAIT: it is not, the DB half before the `readFile` loop was one synchronous stretch).
Where: `professional/subject-export.ts:106-250` (client rows, `people` at :189 for the redaction set, links, readings, then `renderJournal`; the `readFile` loop only at :382, after all of them).
Failure: `others` (who is replaced by a pseudonym) comes from `people` read at one moment, the reading text from a later one; a person created or linked in between is in the text and not in the set.
Proof: baseline test S0 passes (the stranger exists first, so the name is replaced); with the stranger created by a hook right after the `people` read `S1-EXPORT-LEAK {"armedLeft":false,"status":200,"nameInExport":true}`: the real name is in the zip handed to the client.
The README and audit counts also come from different moments.
Fix: wrap :106-250 in one `db.tx` (the half is DB-only; `copyAttachment` only computes paths; the `readFile` loop stays outside). Cost to state: the transaction holds the root gate for the whole journal render (`toReading` for every reading), so a large diary stalls every other request for that long,
and in tests it can hit `TX_HELD_TOO_LONG` (10 s). That is a cost, not a reason to change the fix.

### F3. The purge-race guard of `ensureEntitySnapshots` is no longer atomic with the write; a purge in the gap leaves the purged person's chart data. C3 (privacy), MEDIUM. PROVED with a hook (`f-proof2.test.ts`); PG + tests; SQLite prod closed (measured, same chain as F4). Leads H-H4a-06, H-H5-04.
Where: `context/charts.ts:488-496`. The comment says "an entity purged meanwhile must not get its birth data written back"; the old guard (`.get()` then `writeSnapshots`) was one synchronous stretch. Now `await app.db.row(select id from entities ...)`, then `await writeSnapshots(app.db, ...)` (delete, then insert, each awaited).
Failure: a trashed person is viewed (`GET /api/entities/:id`) with no stored snapshots; a purge commits between the alive check and the delete; the write goes ahead.
Proof: `Q1-SNAPSHOTS-AFTER-PURGE {"armedLeft":false,"purgeStatus":200,"pageStatus":200,"entityRows":0,"orphanSnapshots":3}`: the entity row is gone, 3 `context_snapshots` rows with birth-derived `payload` and `rendered_text` remain (no foreign key: `owner_id` is polymorphic).
Fix: one `db.tx`: the alive check on `tx`, then `writeSnapshots(tx, ...)`. Update the comment.

### F4. `writeSnapshots` is two root statements, so concurrent snapshot writes answer 500. C3, MEDIUM. PROVED (re-ran B's proof); PG + tests; SQLite prod CLOSED (measured). SAME FINDING as B.md F2: count once. Leads H-H4a-06, H-H5-05, H-H4b-10.
Where: `context/snapshots.ts:149-161`: `await deleteSnapshots(db, owner)` then `await db.exec(insert ...)`, no transaction; unique index `context_snapshots_owner`.
Non-tx callers: `snapshots.ts:186` `ensureSnapshots` (callers `context/routes.ts:22`, `llm/bundle.ts:482`) and `charts.ts:495` `ensureEntitySnapshots` (callers `entities/page.ts:186`, `entities/routes.ts:46`, `rectify/adopt.ts:80`, `llm/bundle.ts:497`).
The other `writeSnapshots` callers (`readings/store.ts:565,637`, `mirror/import.ts:765,873`, `entities/transfer/commit.ts:218`) pass a `tx` and are fine.
Failure: A deletes, B deletes, A inserts, B inserts: UNIQUE violation, a `DbError` that is not an `AppError`, so INTERNAL 500. Re-run of B's `b-proof3`: `Promise.all([GET, GET, POST recompute])` answers `[200, 500, 200]` (`SNAPSHOT-RACE`). The old code ran delete and insert in one synchronous stretch.
SQLite prod: B.md reasons that the first `import('iztro')` after boot is real I/O (a cold window). I measured that it is not:
- `F-work/import-probe.mjs` (`node --input-type=module` from `packages/core`, Node 24.22.1): two concurrent FIRST `import('iztro')` and a cached one all resume with no `setImmediate` callback run in between (ticks 0 before and after); two workers started together stay in lockstep (`A0 B0 A1 B1 A2 B2`), no macrotask boundary.
- The production image runs the esbuild bundle (`deploy/Dockerfile` CMD `node /app/server/main.js`; `apps/server/scripts/build.mjs`, iztro is not external): esbuild compiles the call to `await Promise.resolve().then(() => __toESM(require_lib2()))` (checked with a one-line `buildSync`), synchronous CPU inside a microtask.
So two HTTP requests cannot overlap in this chain on SQLite prod (each runs to completion inside one macrotask drain); the 500 needs requests that really overlap (PG, or `app.request` in tests).
Fix (smallest): make `writeSnapshots` atomic by itself: `await db.tx(async (tx) => { await deleteSnapshots(tx, owner); if (snapshots.length) await tx.exec(tx.insert(...)) })` (callers that already hold a `tx` get a savepoint; this one change covers `ensureSnapshots`, `ensureEntitySnapshots` and `llm/bundle`).
That is enough on PG too: B's transaction starts only after A has committed, so B's DELETE sees A's rows. No upsert or lock is needed.

### F5. `DELETE /api/reports/:id` answers 200 twice and writes two audit rows. C3, LOW. PROVED (`f-proof1` P3); PG + tests; SQLite prod closed (verified by reading). Lead H-H3-11.
Where: `professional/reports.ts:213-229`: `ownReport` outside the transaction, `tx.delete(reports).where(eq(reports.id, row.id))` with `changes` unread, `recordAudit` always runs.
Output: `P3-DOUBLE-REPORT-DELETE {"statuses":[200,200],"auditRows":2}`; the second request used to be 404.
Fix: inside the tx, `(await tx.exec(delete ...)).changes === 1` else `throw notFound('Report')` before the audit (same as B.md F8).

### F6. `chartsAsOf` captures the cache epoch after its first await. C7, LOW/info; PG + tests; SQLite prod closed (reasoned).
Where: `context/charts.ts:347-352`: `const input = ...; const now = await serverNow(app, s.tz); ... const startedAt = epoch;` (the old code captured `epoch` synchronously at entry).
Effect: a `clearChartCache()` (purge, birth edit) that runs during that hop is not seen, so a chart computed from the old row can be remembered in the process cache after the clear. Memory only, keyed by input hash, so it cannot serve another input.
Honest framing: `entitySnapshots` already awaited `freshSnapshots` (a real compute) before `chartsAsOf` in the old code, so the window existed; the conversion adds one hop in `chartsAsOf` and a few in `entitySnapshots`.
Fix: hoist `const startedAt = epoch;` above the first await (one line); capture it at the top of `entitySnapshots` too if the cache should be protected there.

### F7. (info) A stale compute can be stored last (H-H5-04, H-H4a-06 part c). C3, LOW, self-healing; PG + tests; read from code.
`ensureEntitySnapshots` computes from the row it was given; a slower older computation can replace a newer one. Every reader that matters compares `input_hash` (`entitySnapshots`, `chartsAsOf`; the mirror carries rows and the importer verifies), so the next read recomputes. No action beyond F3/F4.

## Verdicts on the c3 leads of this group (merge key)
- H-H4a-06 / H-H5-04 / H-H5-05 / H-H4b-10 (snapshot writes): F4 (the 500, same as B.md F2), F3 (purge gap), F7 (stale last). C3. PG + tests. Not SQLite prod (measured).
- H-H3-07 `subjectExport`: F2, C3 MEDIUM (privacy), proved; PG + tests. c3's EXISTING-AWAIT label is wrong for the DB half.
- H-H3-10 report create: F1, C3 MEDIUM (privacy), P1 and P2 proved with a hook; PG + tests.
- H-H3-11 report delete: F5, C3 LOW, proved; PG + tests.
- H-H3-12 consent texts: sound (below).
- H-H5-11 `exportEntityChart`/`copyEntityChart`: EXISTING-AWAIT stands (the raster and `within` are the only real waits; the busy slot is checked and set with no await between). Not opened by M11.
- H-H1-13 dispatch (admin role read before the body): unchanged by M11 (the body read is the pre-existing real await; `readSession` only gained microtask hops).
- H-H1-14 `backup`: unchanged (the snapshot is one synchronous `VACUUM INTO` behind the root gate; the archive lists attachments later, as before). The PG dump part of the lead is outside this group.

## Looked at and found sound
- `professional/consent-texts.ts` POST: newest-version read and insert in one `db.tx`; the body awaits DB statements only (`reqNow` runs root statements that join the transaction, contract 4.1 rule 3); the audit runs after the commit as before.
- `context/charts-copy.ts` (insert + audit in one tx; `reqNow` awaited before it) and `context/charts-export.ts` `record()` (same): bodies hold database statements only.
- `charts-export.ts` `exportLimits.busy`: check and set are adjacent with no await; the `release = false` raster-failure path and the `finally` are intact; the new awaits (`todayOf`, `storedSnapshots`, `nameOnlyEntities`) sit inside the existing `try`.
- `http/dispatch.ts`: `readSession` is awaited before `BODY_SLOT` is taken (the slot is taken synchronously after it and released in the `finally`); `const out = await handler(...)` is inside the `try`, so rejections become problem responses.
- `app.ts` `/readyz`: `await app.db.ping()` inside the `try`; a closed database answers 503. `ping()` now queues behind an open transaction (latency, not a defect).
- `backup/backup.ts`: `backupTo` goes through `whole()`: refused inside a transaction (`IN_TX`), waits behind an open one, `VACUUM INTO` stays synchronous; the `try/finally` cleanup is unchanged. `lib.ts`: `createContext`, `installBuiltins`, `bootAccounts`, `closeDataDir` awaited; every caller awaits (`packages/cli/src/data.ts:25-29`, the CLI tests).
- `professional/retention.ts`, `client-audit.ts`, `lifecycle.ts`, `reports.ts` GET handlers: read-only, sequential loops; `retentionOf`'s `nowMs = app.clock()` default is read before the awaits, as before.
- One level down: `time.ts` `serverNow` reads `app.clock()` BEFORE awaiting the instance zone (argument order), and `userNow`/`reqNow` read the zone first: no clock read moved across an await; `reqTz`'s `??=` memo is benign under concurrent first calls.
  `freshSnapshots` reads its stamp at entry like the old default parameter, also when `input` is null. `jobs/audit.ts` and `oauth/audit.ts` `recordAudit`: the insert is built from the handle passed in (`tx` inside a body).
  `entityCharts`, `entityTiming`, `readingContext`, `GET /api/context`, `chart-style-routes` preview: awaits added in place, no state between them.
- Array callbacks, `void`, timers, `async-ok` escapes: none in the production files of this group (grep). `catch` sites test render and chart errors only, never a driver message or code.
- Tests (57 changed files): per file the count of assertion lines (`expect`, `assert`, `toThrow`, `rejects`, `toBe*`, ...) and of `it/test` is identical before and after (`F-work/expdiff.sh`). A token-level diff that ignores formatting, `await/async`, `.all/.get/.run/.rows/.row/.exec`, `$client`/`sqliteClient`
  (`F-work/tokdiff.sh`) is EMPTY for 38 files; the other 19 differ only by the `sqliteClient` import, the `transaction` to `tx` spy name, `findFirst` to `row(select ... where id)` (same predicate, `numerology-wiring`), local variable names and one `as const`. No assertion removed, loosened or made unable to fail.
  Every `.rejects` is awaited; the remaining `toThrow` sites are synchronous pure functions. A missing `await` in front of an assertion argument is what my diff cannot see; `scripts/check-async-misuse.mjs` covers it by type (R4 `expect(promise)`, R3 `JSON.stringify(promise)`, template, comparison), so I did not repeat it.
- `packs` rows written directly by tests (every site in `context/` and `diagrams/`): each is followed by `await s.ctx.packs.reload()`.
- `context/mesoamerican-gate.test.ts` fault injection (`vi.spyOn(db, 'tx')` throwing): no earlier `db.tx` on that request path (`auth/session.ts`, `http/*`, `settings/store.ts`, `time.ts` have none), so the 500 comes from the copy's own insert transaction; the test is not vacuous (not mutation-tested).
- `vitest.config.ts`: the strict hooks are the only change.
- Focused runs (clone, `--project server --maxWorkers=2`): `apps/server/src/professional` 10 files, 61 tests passed; `src/backup` 2 files, 9 passed; `src/context` 74 files, 1903 passed (log `F-work/tests.log`).

## Could not check
- PostgreSQL: no server here; every PG statement above is reasoned from the facade (one shared Engine and root gate, every PG statement yields), not run.
- The SQLite-prod closure rests on the probe plus the esbuild output (no real I/O between the statements of these flows). I did not build `dist` or run the Docker image, and did not check dev mode (`tsx` loader hooks) or the Vite runner used by tests, where `import()` may be asynchronous.
- Callees beyond one level (`readingDetail`, `ownReading`, `redactableEntities`, `nameOnlyEntities`, `aliasesOf`, `toReading`, `settingsDoc`) were skimmed, not traced; the mirror export (`renderJournal`, `entityDocs`) only for ordering and loops.
- No mutation testing of the changed tests; the C6 verdict is a diff verdict.
- Guards were not re-run (as instructed); the web app and e2e not run.

## Re-run
Proofs (nothing in the repo): `cd /private/tmp/claude-501/s/361461587217/scratchpad/m11/clone/apps/server && corepack pnpm exec vitest run --config /private/tmp/claude-501/s/361461587217/scratchpad/m11/review/F-work/proof/vitest.f.config.ts --maxWorkers=2 f-proof1 f-proof2 f-proof3`
(expected today: f-proof1 3 failing = P1, P2, P3; f-proof2 1 failing = Q1; f-proof3 1 failing = S1 and S0 passes; each prints its state line). F4: B's `b-proof3` with `B-work/proof/vitest.b.config.ts`.
Import probe: `cd .../clone/packages/core && node --input-type=module < .../review/F-work/import-probe.mjs`.
