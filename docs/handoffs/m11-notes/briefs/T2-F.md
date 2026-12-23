# Task T2-F (Sonnet + advisor): professional reports and exports, context snapshots

Read `T2-common.md` (same folder) first: the method, the rules and the output format bind you. This file is your task.
Model: Sonnet, with the `advisor` tool (at most three calls). Notes file: `docs/handoffs/m11-notes/t2-F.md`.

## You own (nobody else writes these)
`apps/server/src/professional/**`, `apps/server/src/context/**`. Add tests as `professional/m11-claims.test.ts` and `context/m11-claims.test.ts`.

## Flows
Source: `docs/handoffs/m11-notes/review-F.md` (read all of it), backlog section 3 group F. Seeds (written against the old tree, adapt them) in
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/F-work/proof/f-proof1.test.ts` (P1, P2, P3), `f-proof2.test.ts` (Q1), `f-proof3.test.ts` (S1).
Three of these break a privacy guarantee (purge, redaction): they rank above the rest.

1. **F1 (lead H-H3-10, MEDIUM, privacy): a session report is built from many awaited reads and inserted by a transaction that re-checks nothing**
   (`professional/reports.ts`, `POST /api/readings/:id/reports`). A purge in the gap leaves the purged person's name in a stored report (P1), or leaves a whole orphan
   report with the client's name (P2); a reading purged in the gap trips the foreign key and answers 500 where serial order gives 404 (P2b, read from code). A "still live"
   re-check is NOT enough for P1 (the purge only rewrites text). The reviewer's fix: move the reads that build `content` into the insert `db.tx` (`ownReading`, `loadReading`, the client
   row, `readingDetail`, settings, `reqNow`: statements plus pure CPU are allowed in a body), then insert and audit. DEPENDENCY: P1 is only closed together with the entity purge reading
   its plan inside its own transaction, which T2-B1 fixes in `entities/purge.ts` at the same time (H-H4a-01; you do not own that file and must not edit it). Check
   `git log --oneline -- apps/server/src/entities/purge.ts` and the working tree: until that fix lands your P1 test stays red for a reason that is not yours. Do the rest first; rerun P1 before you
   declare done; if B1's fix is still not in, report P1 as "waiting for T2-B1" with the exact test name.
2. **F2 (lead H-H3-07, MEDIUM, privacy): `subjectExport` reads its whole subject in a dozen-plus separate statements** (`professional/subject-export.ts`, the DB half before the `readFile`
   loop): a person created or linked between the `people` read and the journal render is in the text but not in the redaction set, so a stranger's real name reaches the zip. Reviewer's fix: wrap the DB half
   in one `db.tx` (the `readFile` loop stays outside). State the cost in your notes: the transaction holds the write gate for the whole render, so a large diary stalls other requests for that long, and a test with a
   huge diary can hit `TX_HELD_TOO_LONG`. Measure how long the gate is held for a realistic seeded diary (a few hundred readings) and say so; do not change the fix because of it unless it exceeds a second.
3. **F3 (leads H-H4a-06, H-H5-04, MEDIUM, privacy): the purge-race guard of `ensureEntitySnapshots` and the write are not atomic** (`context/charts.ts`), and **F4 (the same finding as B F2)**:
   `writeSnapshots` is two root statements. Tier 1 commit c19b06e already made the alive check and `writeSnapshots(tx)` one transaction: VERIFY against the seed `f-proof2.test.ts` (Q1) and the
   existing tests; if it is closed, say so in your notes and add the regression test if none exists. If a path is still open (the reviewer found `ensureSnapshots` for readings has no alive check: `context/snapshots.ts`,
   callers `context/routes.ts`, `llm/bundle.ts`), fix that path here.
4. **F5 (lead H-H3-11, LOW): `DELETE /api/reports/:id` answers 200 twice and writes two audit rows** (`professional/reports.ts`): make the delete a conditional statement
   (`WHERE id = ? AND deleted_at IS NULL`, read `changes`, 404 for the loser as serial order does, audit only for the winner).
5. **F6 (C7, LOW/info): `chartsAsOf` captures the cache epoch after its first await** (`context/charts.ts`): fix only if it is a one-line move (read the epoch before the first await); otherwise note it.
6. Not yours: F7 (info, self-healing stale compute stored last: no fix); anything in `entities/**` (T2-B1/B2), `readings/**`, `llm/**` (T2-C1).

## Pitfalls
- A transaction body may await only statements and pure CPU. `readingDetail`/`subjectExport` helpers may call `userNow`/`reqNow` (statements, fine) but check that nothing in the build path touches fs, sharp, fetch or a timer; if something does, keep that part outside and re-check inside.
- Keep the user-scope (P7) filters of every statement you move into the transaction: `scripts/check-user-scope.mjs` must stay green, and so must the cross-user tests of `professional/`.
- Report text and export content must stay byte-identical to serial order for the same inputs: run the existing `professional/` tests (they compare exports) after each change.
