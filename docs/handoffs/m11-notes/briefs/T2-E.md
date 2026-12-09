# Task T2-E (Sonnet + advisor): rectify cases, mirror export

Read `T2-common.md` (same folder) first: the method, the rules and the output format bind you. This file is your task.
Model: Sonnet, with the `advisor` tool (at most three calls). Notes file: `docs/handoffs/m11-notes/t2-E.md`.

## You own (nobody else writes these)
`apps/server/src/rectify/**`, `apps/server/src/mirror/**`. Extend `rectify/m11-claims.test.ts` (it exists: the Tier 1 derive daily-limit test); add `mirror/m11-claims.test.ts`.
`runMirror` (Tier 1, 31bb337) and the derive daily-limit test are done: do not redo them.

## Flows
Source: `docs/handoffs/m11-notes/review-E.md` (read all of it), backlog section 3 group E. Seeds (written against the old tree, adapt them):
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/E-work/tests/trash-race.test.ts` (E-1, E-2, E-6 with a hop sweep: a second request started n microtask hops after the first) and `h13-log.test.ts`.

1. **E-1 / H-H5-03: purge races restore** (`rectify/case-trash.ts` ~44-97): `ownCase` and the `deleted_at` check run outside the transaction; inside it `DELETE revisions` is unconditional and the `DELETE cases ... AND deleted_at IS NOT NULL` never checks `changes`.
   Result: a LIVE case with no saved versions plus a tombstone, which makes the mirror export unimportable. Reviewer's fix: check `changes` of the existing case DELETE and throw `CASE_NOT_DELETED` (422) unless it is 1; the throw rolls the transaction back (restoring the revisions deleted just before).
   Do not reorder the deletes (the comment says the code must not rely on the FK cascade). The refusal must be the answer serial order gives for restore-then-purge.
2. **E-2 / H-H5-07: `setTrashed` is no longer idempotent or single-audited** (`rectify/case-trash.ts` ~21-37): two DELETEs in one tick audit twice and the second timestamp wins; purge then restore answers 200 and audits a restore for a case that is gone.
   Fix: one conditional UPDATE per direction (`... WHERE id AND user_id AND deleted_at IS NULL` / `IS NOT NULL`), audit only when `changes === 1`, in the same tx; on 0 changes re-read and return the stored state, or 404 when the row is gone (what serial order gives).
3. **E-3 / H-H5-08: `settle` can write a summary computed for answers the case no longer holds** (`rectify/derive.ts` ~229-302): read `userNow` before the case read, then read, compare and UPDATE in ONE `db.tx`. Do not make the UPDATE conditional on `updated_ms` (a title edit also bumps it and would suppress a valid summary).
4. **E-6 / H-H5-13: the `entityProblems` check of `createCase` and `patchCase` is outside the write transaction** (`rectify/store.ts` ~417 and ~483): a purge of the entity committing in between turns the clean 422 `REFERENCE_INVALID` into a 500 (foreign key). Fix: run `entityProblems(tx, ...)` as the first statement in the transaction in both, and write the create audit in the same tx (it is after the tx today).
5. **E-4 / H-H5-06: the mirror render is no longer one consistent read** (`mirror/export.ts` `renderMirror`, about 40 root selects; `rectify/mirror.ts` `renderCaseFiles`, two selects): a version committed between the cases and versions selects gives a file the importer refuses; a reading purge between the journal read and the tombstones read puts a reading and its tombstone in one mirror.
   DECISION (the orchestrator's, because the old code was one synchronous stretch and blocked the whole event loop for the render): put the whole render in ONE read-only `db.tx` (reads and CPU only; `copyAttachment` only fills a map; every file copy, write and fsync stays after the commit), which restores the old atomicity at no worse a stall than before.
   Measure and report how long the gate is held for a seeded diary of a few hundred readings; if it exceeds one second STOP and report instead of shipping it. Check that the export route, the scheduled mirror (`runMirror`) and `exportNow` all go through the same render.
6. Not yours: E-5 (entity purge builds the case plan outside its transaction; the fix is in `entities/purge.ts`, T2-B1: do not touch `rectify/purge.ts` for it, its functions are fine), E-7 (suspected, no fix), H-H5-01 (setup claim and import into an empty instance: Tier 3), H-H5-12.

## Pitfalls
- `mirror/export.ts` writes files and renames directories after rendering: nothing but statements and CPU in the transaction body; the strict mode (TX_YIELDED) will tell you.
- The mirror files must stay byte-identical to the serial render for the same data (existing `mirror/*.test.ts` compare them).
- Keep user-scope filters; keep audit rows to one per effective action.
