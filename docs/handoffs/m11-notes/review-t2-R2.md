> Copied from the 2026-12-09 session scratchpad when Tier 2 landed. The proof files and the throwaway copy of the clone that it names are not kept; the committed `m11-claims.test.ts` files are the standing proof.

# R2: independent review of the M11 Tier 2 fixes (entities, entity transfer import, reports and exports, snapshots, rectify cases, mirror render)

Reviewer: R2 (Opus, read only). Written 2026-12-09. Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-t2`.
I made a throwaway copy of the committed tree at `00bf0d0` (`git archive`, with the clone's `node_modules` symlinked) at
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/review-t2/copy`. Every proof ran there, never in the clone.

Commits reviewed (`git show`, plus the whole function around each hunk):
- T2-B1: 635a799, 3d2b5bf, c59f6fe, 42ceffb, c8ba1a6, 60bcdda
- T2-B2: c3b7472
- T2-F: 8d57bcd, 1f703fa, b5abd42, 9d0b9e7, 5b7b9b2
- T2-E: d37bdfb, 684f2ff, 8d3c8df, f2e3c26, 020f750

I also read the fixers' notes `t2-B1.md`, `t2-B2.md`, `t2-F.md` and `t2-E.md`.

Evidence collected in this review:
- `review-t2/focused-run.log`: the six `m11-claims.test.ts` files of my group, run in the copy under the project's `SESHATLAS_TX_STRICT=1`, two workers. 6 files, 59 tests, green.
- `review-t2/proof-p1b-oldpurge.log`: a test-strength spot check, under item 4 of "Looked at and found sound".
- `review-t2/proof-linknotes.log` and `review-t2/proof-preview.log`: proof of finding S1. The test is
  `review-t2/copy/apps/server/src/entities/r2-proof.test.ts`.

Count: 0 blockers, 1 should fix (it predates T2 and is not a T2 regression), 5 notes.

## Blocker
None. I found no hole in the T2 hunks that breaks serial equivalence, user scope (P7) or P1/P2 privacy.

## Should fix

### S1. An entity purge with scrub on rewrites ANOTHER account's link notes, and its preview counts them (P7). Proved.

**Where.** `apps/server/src/entities/purge.ts`, in `plan()`.
- The select at :456-468 (`.from(entityLinks)` at :459) has no user clause. Its WHERE is only
  `ne(entityLinks.entity_id, id), ne(entityLinks.target_id, id), isNotNull(entityLinks.note)`.
- So the plan scrubs every link note in the instance.
- The apply loop at :580-592 then writes each planned note back, keyed by `(entity_id, target_id, relation)` only.

**Effect.**
- Account A creates a person "Quillon Vex", trashes the person and purges with `scrub: { mentions: true, plain_names: true }`.
  Account B's note "Met Quillon Vex at the market." on B's own link becomes "Met 66c1c820 at the market.":
  - A's placeholder is written into B's data.
  - B's entity is re-indexed.
  - A's answer and A's audit row count it in `changed.other_entities`.
- `POST /api/entities/:id/purge-preview` writes nothing, but it already returns `changes.other_entities: 1` for B's entry.
  - Any member can therefore ask whether any other account's link notes contain a chosen string: create, trash, preview.
  - That is a read oracle across accounts on a multi-user instance.

**Proof.** In the copy, `apps/server/src/entities/r2-proof.test.ts`.
- `proof-linknotes.log`: `- "note": "Met Quillon Vex at the market.", "other_entities": 0` against `+ "note": "Met 66c1c820 at the market.", "other_entities": 1`.
- `proof-preview.log`: `preview counts another account: expected 1 to be +0`.

**Why the guards miss it.**
- `entity_links` has no `user_id` column, so `scripts/check-user-scope.mjs` has nothing to require.
- No cross-user recipe purges with scrub on while another account holds a link note.

**History.**
- It predates T2: the same unscoped select is at e06d6fe `purge.ts:455`, and T2 did not change these lines.
- 635a799 now runs this read inside the purge transaction, which is why it falls under brief item 5 ("a statement moved into a transaction keeps its `user_id` filter").
- It is not in `review-B.md`, `t2-B1.md` or the stage 3 backlog.

**Smallest fix.**
- Scope the select to the caller's entries: add `inArray(entityLinks.entity_id, db.select({ id: entities.id }).from(entities).where(eq(entities.user_id, user)))` to its WHERE.
- Optionally add the same subquery to the UPDATE at :585 as belt and braces.
- Add a `// scope:` comment, and turn the proof test into a cross-user test in `entities/` or `test/cross-user/`.
- The other scrub selects of `plan()` are already scoped: readings and captions by `user_id`, placements, revisions, interpretations, predictions and follow-ups through `mine`, entities, reports and stories by user. Links were the only one missed.

## Notes

### N1. `chartsAsOf` epoch (5b7b9b2) narrows the window but does not close it. Read, not proved.

**Where.** `context/charts.ts:347` now takes `startedAt` at the start of `chartsAsOf`. Every caller reads the entity row earlier and awaits statements before calling it:
- `context/charts-route.ts` `entityCharts`: the row comes in, then `chartSource` :20, `todayOf` and `storedSnapshots` :32, then `chartsAsOf` :33.
- `entitySnapshots` (`charts.ts` ~:425-436).
- `charts-copy.ts:54`, `charts-export.ts:263` and `mcp/tools-entities.ts:279` (callers).

**Effect.**
- The purge calls `clearChartCache()` inside its transaction (`entities/purge.ts:600`).
- A chart request that read the row before the purge waits at its next statement for the purge's gate, then calls `chartsAsOf` with the epoch after the clear.
- It then stores the purged person's computed chart in the process cache.
- The cache lives in memory only and is keyed by input hash, so it is served only for an identical birth input. That is against ADR-0047's "purge forgets", not a leak to another person.
- The fixer noted the `entitySnapshots` part.

**Smallest fix.** The caller takes the epoch before its row read and passes it in, as `ChartRun.startedAt`, with an exported reader of `epoch`.

### N2. `planHolds` (c3b7472) is stricter than serial order; it misses no state the commit writes from.

**Over-strict.**
- It compares each merge target's whole row and working state (`plan.ts:238-263`). An edit that the merge does not write from still refuses the commit with 422 `TRANSFER_BLOCKED` ("check again"):
  - a consent record (it bumps `entities.consent` and `updated_at`);
  - a trash and restore;
  - any edit of a target whose merge has `changed: false`.
- In those cases serial order gives 200 and 200.
- The answer is the documented ADR-0117 decision 15 answer, and the fixer lists the over-strictness (t2-B2, found 3).
- My addition: this is a departure from the serial-equivalence rule in T2-common. Whether "check again" is acceptable for this rare overlap is the owner's call.
- The `stateOf` story select has no `ORDER BY` (`plan.ts:195`), so on PostgreSQL the comparison depends on physical order (t2-B2, found 4). An `.orderBy(entityStories.id)` costs nothing.

**Nothing missed.** I traced every plan-time fact that a commit write depends on:
- merge target row, aliases, stories, links and positions (`baselines`);
- pseudonyms that appeared since the plan, against the names and aliases written by creates and merges;
- quota (now `assertQuota(..., tx)`);
- purged ids: a tombstone needs an existing row, and a target purged meanwhile is a missing row;
- ids taken meanwhile (primary key violation, caught as CHANGED, `commit.ts:371-373`);
- pseudonyms of new entries (`freshPseudonym`, inside the transaction);
- the `mentionTargets` guard (read inside the transaction).

Two facts are not re-read, the `professional` setting and the consent texts. Both are "the import came first" serial orders. I found no missed state that lets a newer value be overwritten.

A side effect: a purge with scrub that rewrites a merge target's summary, stories or link notes now changes the target's state, so the import is refused. Before, the commit wrote back what the plan computed: the patched fields, the whole alias list, story edits and link notes. A merged field or story edit could therefore carry a stale plan-time value. I did not trace whether `mergeInto` with `prefer: 'mine'` ever copies a scrubbed text into the patch.

### N3. Cost of holding the gate for the new long bodies. Read; I relied on the fixers' measurements.

**What now holds the gate.**
- The entity purge plan: about 30 grouped selects. With scrub on, every reading, revision, interpretation, prediction, follow-up, report, story and link of the account is read and scrubbed. This is not measured; the reindex loop was already inside the old transaction.
- The mirror render: about 4 statements per reading. Measured at 0.4 ms per reading on SQLite; about 1 s per 1000 readings projected on PostgreSQL.
- The subject export: about 0.1 s per 1500 readings on SQLite.
- The session report: about 15 statements.

**Why this is acceptable.**
- Each body awaits statements and synchronous CPU only. I checked `readingDetail`, `readingMethodView`, `methodDataFor`, `personalNames`, `settingsDoc`, `reqNow`, `userNow`, `planCasePurge`, `renderCaseFiles`, `copyAttachment`, `placeholderFor`/`hmac`, `assertQuota` and `instanceDoc`. Strict mode is green on all six claim files.
- No body waits for anything that itself needs the gate.
- File locks are always taken before the gate, never inside a body: `withLocks` in the transfer commit, `removeUnreferencedFiles` after commits, the upload route. So there is no lock-order deadlock.
- `/healthz` touches no database, so the Kubernetes liveness probe is safe. `/readyz` queues behind the gate (5 s timeout, 3 failures).

**Two consequences worth knowing.**
1. `renderMirror` (f2e3c26) is called read-only, but on SQLite it is `BEGIN IMMEDIATE`.
   - A second process (`seshatctl`) writing during a render waits at most `busy_timeout = 5000` (`db/sqlite.ts:172`). A render longer than that, roughly 12k readings at the measured rate, makes that write fail with `SQLITE_BUSY`.
   - Before f2e3c26 the render took no write lock. The facade has no read-only or deferred option, and `db/**` is not the fixers' to change.
2. `GET /api/entities/:id/subject-export` has no per-person concurrency cap, unlike `exportMe`. Repeated exports of a large diary serialise everyone else behind them.
   - The gate is FIFO, so nothing starves. The caller must be logged in and own a client.

TX_HELD_TOO_LONG (10 s) is a test hook only. It would need diaries far beyond the test fixtures.

### N4. Outside these commits: the LLM bundle builds its stranger-redaction set after the texts. Suspected; read only.

**Where.** `llm/bundle.ts:595-601` calls `nameOnlyEntities(app, userId, ...)` (:395-418, people read by `user_id`, trashed included) after the reading, the related readings and the other texts were read in separate statements.

**Effect.**
- A purge with scrub on that commits between those reads deletes the person and scrubs the texts.
- The bundle then holds the old text with the name, but the person is no longer in the redaction set, so the name goes to the app in clear.
- Serial order gives either redacted (before the purge) or scrubbed (after it).
- This is the class b5abd42 closed for the subject export.
- The bundle awaits chart computation in the middle (`ensureSnapshots`), so the window is wider than a few statements.
- No T2 group owns it: `review-F.md` and `review-C.md` mention `bundle.ts` only for the snapshot write. The orchestrator should decide whether it joins a tier.
- Moving the strangers read before the text reads would not fix it. A person created after the stranger read, plus a text naming them written before the text read, still puts the name in clear. No serial order gives that; it is the corrected S1 seed in t2-F.md.
- Smallest fix, in the shape of b5abd42: compute the snapshots first (that can be real work), then read the reading, the related texts and the strangers in one `db.tx`.

### N5. Second-writer claim branches answer differently from serial order. The fixers noted it.

- `entities/purge.ts` `gone.changes !== 1` -> 404.
- `rectify/case-trash.ts` `gone.changes !== 1` -> `CASE_NOT_DELETED`.

Both are unreachable in one process, because the checks ran in the same transaction. They are reachable only with a second process on PostgreSQL. There the case-purge branch answers 422 for a case another process purged, where serial order would give 404.

## Looked at and found sound

### 1. Entity purge (635a799)
- The checks run inside the transaction, in the old order: `ownEntity(req, id, false, tx)`, `ENTITY_NOT_DELETED`, then the confirm check.
- `plan(tx, ...)` runs on the transaction. The preview keeps the root handle (an estimate).
- Files come from `DELETE ... RETURNING`, and `removeUnreferencedFiles` and `checkpoint` run after the commit.
- The tombstone and the audit row are written once.

### 2. Entity trash and restore (`setDeleted` in 635a799)
- The claim answers 404 after a purge, before the reindex.
- Leaving out a state clause keeps the serial "second trash is 200".

### 3. `patchEntity` (3d2b5bf, c59f6fe)
- The row is re-read in the transaction: 404 when it is trashed or gone.
- The checks run on that fresh row. The error order is property, birth, client.
- Both callers are covered:
  - `entities/routes.ts:150`;
  - `rectify/adopt.ts:150` and `:214`, which run inside their own transaction (`personOf` checks live and owner, and the nested `tx` is a savepoint, so the rollback semantics are unchanged).
- `entityRow` by id is safe because `user_id` never changes.

### 4. Stories (42ceffb)
- The PATCH writes only the keys sent, filters `deleted_at IS NULL`, and answers from the row `RETURNING` gives back.
- Trash and restore carry their state clause, and the loser gets 404.
- Story add checks the person (`ownEntity(..., true, tx)`) inside the transaction.

### 5. Links and consent (c8ba1a6)
- Same check order as before.
- `missingEntities(tx, uid, ...)` keeps the user clause.
- The consent stamps are taken after the gate, so `entities.consent` is the newest history row.
- `citedText` and `settingsDoc` are statements only.

### 6. Report create (8d57bcd)
- The whole build is one transaction.
- The client is checked live, as a client and in this account, on the transaction.
- The P10 accepted-only set comes from `readingDetail`.
- The read-back is inside the transaction.
- The purge in either order is serial, which closes P1 and P2.
- P1b is a real cross-area guard. With `purge.ts` swapped back to 635a799^ in the copy, it goes red: `expected '{"title":"Yara Client B …' not to contain 'Qzxjvmom Lina'` (`proof-p1b-oldpurge.log`).

### 7. Report delete (1f703fa)
- The claim filters id, `user_id` and `deleted_at IS NULL`.
- The loser gets 404 with no audit row.
- The mutation anchor `report-by-id` is untouched.

### 8. Subject export (b5abd42)
- In one transaction: the client's rows, the linked set (both directions), all people including trashed ones, the readings, `renderJournal`, and the audit timeline.
- The redaction set and every text it is applied to come from the same snapshot.
- File reads and the zip come after the commit. A photo purged meanwhile is counted as missing, not as a 500.
- No other caller of `subjectExport`.
- `entities/export.ts` (per-entity export, no redaction) still reads in steps. Review F9 lists it as info, and it has no privacy effect.

### 9. Snapshot write (9d0b9e7)
- The existence check and the write are one transaction. A trashed owner still gets its snapshots, which matches serial "read, then purge".

### 10. Case trash, restore and purge (d37bdfb, 020f750)
- Every statement carries the caller: the UPDATE has `user_id`; the re-read and the purge check compare `user_id`; the purge DELETE has `user_id`.
- Answers match serial order:
  - second trash: 200 with the first stamp, no audit;
  - restore of a live case: 200, no audit;
  - trash or restore after a purge: 404;
  - purge after a restore: 422 `CASE_NOT_DELETED`;
  - another person's case: 404.
- Audit rows are written only on `changes === 1`.
- `115a4e3` (another agent) added user-scope mutation anchors for these clauses.

### 11. Case create and patch (684f2ff)
- The person is re-checked as the first statement of the write transaction. The early check stays, so the error order is kept.
- The new in-transaction order (person 422 before case 404) is the serial answer when both were purged first.
- The create audit row now commits with the row.

### 12. Summary settle (8d3c8df)
- Read, compare and write are one transaction, with the stamp taken before it.
- The control test (020f750) proves the write still happens.

### 13. Mirror render (f2e3c26)
- One transaction. The body reads and computes only; copies and writes come after the commit.
- Callers: `exportNow` (in `inQueue`) and `accountFiles` (`me/export.ts:35`, from `exportMe` and `exportAccountToDir`). None of them runs inside a transaction or holds the gate.

### 14. Refusals that now queue on the gate (brief item 6)
These now take the write gate for a few statements before they refuse:
- purge confirm mismatch, entity and case;
- report create 404 and 422;
- subject export 404 and `NOT_A_CLIENT`;
- links and consent 404 and 422.

None of them is a login or token path, so queueing them is not a brute-force concern.

### 15. Privacy in logs and test titles (brief item 7)
- The commits add no log line. The transfer commit's `app.log.info(result, ...)` logs counts only, as before.
- Error details are ids or fixed text.
- New test titles name no person; the fixtures use invented names inside bodies only.

### 16. Couplings (brief item 5)
- No commit touches `mcp/**`, `scripts/**`, the schema or migrations.
- All new SQL is builder code: `planHolds`, the claims, the `RETURNING` deletes, the snapshot existence check.
- The purge's `json_group_array`/`json_each` UPDATE of `export_records` is a pre-existing baseline entry, not new.
- Mutation anchors: `entity-by-id`, `report-by-id` and `case-by-id` keep their lines, per the fixers and spot-checked by me.

### 17. Tests and guards
- No existing test outside the `m11-claims.test.ts` files was changed by these commits.
- The `rectify/m11-claims.test.ts` deletions in 684f2ff only moved helpers that d37bdfb had added.
- New tests assert state as well as status.
- Every hook asserts that it fired.
- No `$client`, no `sqlite-only` marker.

## Could not check
- PostgreSQL 19 (none available): the READ COMMITTED behaviour of the claims with a second process, and the real gate hold of the long bodies.
- Two server processes, or a server and `seshatctl`, writing at once: the `SQLITE_BUSY` case in N3.
- The e2e suite, the web dialogs for "check again", the Docker image.
- The whole server suite, `corepack pnpm check`, and `mutation:user-scope`.
- Gate-hold time of the entity purge plan on a large diary (not measured).
- N4 is reasoned, not run.
