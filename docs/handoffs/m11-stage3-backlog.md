# M11 Stage 3 backlog: check-then-write flows after the Tier 1 review (2026-12-09)

Status: written by the orchestrator after the independent review of the M11.0 async conversion. The raw notes (the review of every
directory group, the claim-flow review, the fix notes and the static inventory c3) are in `docs/handoffs/m11-notes/`; this file is the index.
Why it exists: the conversion made every statement an `await`, so a read followed by a dependent write that used to run in one synchronous
stretch can now interleave with another request. On SQLite most of these stay dormant over real HTTP (the awaits resolve in microtasks);
on PostgreSQL every statement yields, so they are live. They must be closed before PostgreSQL is offered (M11.1 exit).
Updated 2026-12-09 after Tier 2: sections 2 and 3 below are closed (the table in 1b says where); what is still open is 1c and section 4 (Tier 3).

## 1. Fixed in Tier 1 (on the conversion branch; every fix has a red-first same-tick test in an `m11-claims.test.ts` beside the code)

| Flow (c3 id) | Fix | Commit |
|---|---|---|
| H-H1-01, -02, -03, -04, -10 last-admin and purge | `purgeAccount` reads the account, checks `requireDisabled`, runs `assertNotLastAdmin(tx)` and reads the photo files inside its transaction | 78394c0 |
| H-H2-01 refresh rotation | one transaction re-reads token, grant, account and client; the claim also needs `revoked_ms IS NULL`; reuse revoke and audit commit with it | 151b98a |
| H-H2-02, H-H2-10 client registration cap | count, insert and audit in one transaction | 151b98a |
| H-H3-01 `add_interpretation` cap | count, cap check and the one write in one `db.tx` through `atomically(ctx, body)` (P10 test untouched) | 5369656 |
| H-H5-02 derive quota | the author's fix (conversion doc 5a) confirmed; a test for the daily limit added | 548f59b |
| H-H4a-06 snapshot writes (B F2, F F4) | alive check and `writeSnapshots(tx)` in one transaction | 1524f64 |
| C-1 `reindexReading` | the search row is rewritten in one transaction | dbdb1d1 |
| C-2 personal overlay PUT | one upsert | 0ce01a3 |
| C-5 pack install after COMMIT | a failure after the COMMIT no longer removes the pack files | 85a5b1e |
| A F4 `runMirror` | active accounts read once | 31bb337 |

## 1b. Fixed in Tier 2 (2026-12-09, landed on main by fast-forward of the scratch branch `m11-t2`; every fix has a parallel-claim test, red on the old code first, in an `m11-claims.test.ts` beside the code)

Notes of each fixer: `m11-notes/t2-<id>.md`; independent reviews (Opus, read-only): `m11-notes/review-t2-R1.md` (auth, attachments), `review-t2-R2.md` (entities, transfer, reports, rectify, mirror), `review-t2-R3.md` (readings, llm, settings, oauth), all with 0 blockers; the findings that were fixes (R1 S1, R1 N1, R2 S1, R2 N2) are in the table. The agent briefs are `m11-notes/briefs/T2-*.md`. Paths under `/private/tmp/.../scratchpad` that these notes and briefs name (proof tests, red and green logs, the reviewers' throwaway copies) were session scratch space and are not kept: the committed `m11-claims.test.ts` files are the standing proof (each was written red on the old code first).

| Flow (ids) | Fix | Commit |
|---|---|---|
| R12 passphrase change against a reset or a second change (H-H1-09) | one tx: the request's own session row, `UPDATE ... WHERE passphrase_hash = <verified>`, revoke, end, start, audit; argon2 stays outside | ed8fb1b |
| R4, R8 invite and reset accept against a maker who lost authority (H-H1-07) | one rule `makerHolds`, used by `openLink` and inside `claimLink` (the accept transaction) | 10d268f |
| R11 login against a concurrent change, reset or disable (H-H1-08) | the session opens only while the verified hash and status still stand; refusal is the wrong-passphrase answer | 0b36334 |
| invite and reset accept start their session inside the claiming tx | no window for a disable between the commit and the session | 2a84f69 |
| F6 (H-H1-15), F7 (H-H1-11), F8 (H-H1-12, H-H1-16) | step-up, reset-link target and CLI decide on the row read inside the tx | 91556ef, ac457ba, 0fb7a0e |
| R1 S1: an administrator demoted or disabled during their own step-up still completed the request | `assertStillAdmin` (dispatch's check) is the first statement of the invite, role, reset-link and admin purge transactions | ce7fa2d |
| entity purge (H-H4a-01, E-5 H-H5-09) | checks, plan and writes in one tx; the entity DELETE is a claim; files from `RETURNING` | 2759364 |
| `patchEntity` (H-H4a-02), stories (H-H4a-03), links and consent (H-H4a-11, -12, -13), trash and restore (H-H4a-14) | re-read or claim inside the tx; consent stamps taken inside it | 8a9c825, 1ac1b0a, 343f9c1, 050bd24 |
| R2 S1: an entity purge with scrub rewrote other accounts' link notes and its preview counted them (P7) | the link-note select and its UPDATE require both ends to be the caller's entries | 3561699 |
| entity transfer import (H-H4a-07) | `planHolds` in the commit tx; a plan that no longer holds answers the existing 422 `TRANSFER_BLOCKED` ("check again"); the story state is read in a fixed order | 6c5a5ad, fffb9f2 |
| session report (H-H3-10), report delete (H-H3-11), subject export (H-H3-07) | built and inserted in one tx; conditional delete; the export's DB half in one tx | d40d405, 20bb785, f19ea97 |
| snapshots of a reading purged meanwhile; `chartsAsOf` epoch (F3, F4, F6) | alive check in the tx; epoch read before the first await; the entity path was already closed by 1524f64 | 1181844, 547f87c |
| R27 attachment quota and live check (H-H4a-04, -08) | reading and quota re-checked inside the insert tx; a refused upload's file removed only if no row holds it | 0cbec96 |
| R1 N1 (T14): the refused upload's answer waited for the file cleanup | the cleanup no longer holds the answer | 3612442 |
| personal prompts edit (H-H3-03) | read, change, size check, upsert and audit in one tx | af0d465 |
| rectify case trash, restore, purge (H-H5-03, H-H5-07) | conditional UPDATE per direction, purge is a claim, audit only for the winner | 6ef1b88 |
| case person check (H-H5-13), summary settle (H-H5-08) | checked and written in one tx | 15ff3ff, d15b7c1 |
| mirror render (H-H5-06) | one read-only `db.tx` for the whole render (measured 160 ms for 300 readings, 417 ms for 1,000 on SQLite) | c565402 |
| user-scope mutations for the case claims | `case-trash-claim`, `case-trash-owner`, `case-purge-owner`, all caught | be4ee9f, f254b6b |
| predictions and follow-ups PATCH (H-H4b-08, -09) | write only the fields sent, on a live row, `RETURNING` | 5c15ad6 |
| follow-up and interpretation trash and restore (H-H4b-06, -07) | claim plus the status sync or reindex in one tx | bc597a3 |
| reading purge (H-H4b-01), `rederivePlacements` (H-H4b-11) | re-check, plan and delete in one tx; the SELECT inside the tx | 9ad47a4, b4e0cc8 |
| `patchReading` (H-H4b-02, found by the fixer; review C had called it sound) | the tx reloads the reading: a trash is a 404 (it was silently undone), a moved revision a 409, a non-core edit that landed meanwhile a retry from a fresh read (3 tries, then 409) | eeee24b |
| `POST /api/readings/:id/followups` | the live checks are the first statements of the tx | c8415e6 |
| `saveInstance` (H-H1-05) | the conflict branch writes only the keys the caller named (it could undo "MCP off") | 1e50621 |
| PUT /api/settings against PATCH charts (H-H1-06) | one tx each | e5fed50 |
| connected apps PATCH, revoke, DELETE (H-H2-07, -08, -09); oauth H-H2-03 (revoked half), -04, -05, -06 | the `own` read inside the tx; requests that meet a deleted or revoked app answer what serial order gives | 89ce2e4, 0c435d7, 23aa184 |
| `Scheduler.start()` and `stop()` (A F3) | a generation counter | 0c7ec13 |

Decisions of the wave are in [ADR-0147](../adr/0147-claims-after-async-conversion.md).

## 1c. Open after Tier 2 (found by the fixers and reviewers, none is a blocker; the owner decides the first group)

Owner's call:
- Entity import: a plan that no longer holds is refused with the existing 422 `TRANSFER_BLOCKED` (also when a merge target changed in a way the merge would not write from, because `planHolds` compares the whole row and state). The alternative is to recompute the merge in the tx and answer 200. B2 and the orchestrator recommend keeping the refusal. ADR-0117 decision 15 could name this case (not edited: an accepted ADR). **Stands (2026-12-10, Tier 3 kept the default; the owner can still ask for the recompute).**
- `patchReading`: four or more overlapping non-core patches in one tick answer 409 for the later ones (retry cap 3); the third-try 409 carries no `detail`. **Stands (three retries, then 409).**
- **Closed in Tier 3:** the mirror render held the SQLite write lock for the whole render, so a second process that wrote during a render longer than the 5 s busy timeout (about 12,000 readings) met `SQLITE_BUSY`. `db.tx(fn, { readOnly: true })` (ADR-0149: a deferred `BEGIN` plus `PRAGMA query_only` on SQLite, `REPEATABLE READ READ ONLY` on PostgreSQL) is used by the mirror render, the account export, the scheduled export, the subject export and the entity purge preview (`ab24c94`). **Still open:** `GET /api/entities/:id/subject-export` has no per-person concurrency cap (`exportMe` has one).

Low, not fixed (reason and proposed fix in the notes):
- `Scheduler`: `stop(); start()` while a tick is in flight leaves two timer chains (`arm()` should re-arm only when the epoch is unchanged); production starts once and stops at shutdown (R3 N1).
- OAuth: the granted half of H-H2-03 (a late record can re-open a request the owner just granted; needs the principal's verification time from `mcp/**`); `exchangeCode` issues from the pre-transaction client snapshot, so a scope narrowed in the window is audited with the snapshot's scopes (a revoke in the window is already refused with 400 `invalid_grant`, R3 N3: the sentence in `t2-A.md` says otherwise and is wrong).
- Read-backs after a commit answer 500 or 404 when a trash and a purge both land in the gap: the reading PATCH (R3 N5), the entity purge's `reloaded()` (B1), the connected-apps read-back.
- `canonical` of a placement is not in the compared view of `patchReading`, so a patch prepared before a deck replace can write a stale derived `canonical` (R3 N4; derived cache).
- `chartsAsOf` epoch: narrowed, not closed; the caller should take the epoch before its row read (R2 N1). The LLM bundle builds its stranger-redaction set after its texts (R2 N4, suspected; the window includes the chart computation).
- Interpretation PATCH and `POST .../predictions` answers are built from a stale read; `deleteReadingRows` ends with a DELETE whose `changes` is not read (a second writer on PostgreSQL); `people/purge.ts` could take its photo list from the new return value of `deleteReadingRows`; `purgeReading` and the entity purge now hold the gate for their plan (C1 items 3 to 7).
- Pack install: `PackRegistry` stale window between COMMIT and the end of `reload()` (C-10, serial-equivalent; on PostgreSQL swap in the rows the tx produced); the `.trash` directories after a post-COMMIT failure.
- `tombstones` has no unique index (a double purge now answers 404 through the claim; an index needs the schema lock).
- Guard blind spot: `check-user-scope.mjs` cannot see tables without a `user_id` column (`entity_links`); a statement on such a table needs a `// scope:` comment and a cross-user test. A cross-user recipe for "purge with scrub while another account holds a link note" could live in `test/cross-user/mu6-attacks.test.ts` (B1's test is in `entities/m11-claims.test.ts`).
- Serial-order deviations in login, throttle and step-up bookkeeping (R1 N2 to N4; see ADR-0147 decision 5).
- `mcp/privacy.test.ts` has a flake that is not from M11: its `/1990|female|transfer/` regex can match a random id.

## 2. (Closed in Tier 2, see 1b) Pre-existing on BOTH backends (reachable on SQLite; found by the claim-flow review, not caused by the conversion)
- Invite accept (H-H1-07, claims R4, PROVED): the maker's authority is checked before argon2 and never inside the claim, so a link from an administrator disabled mid-accept still creates an administrator.
- Reset accept (claims R8): same shape for reset links.
- Login against a concurrent passphrase change or reset (H-H1-08, claims R11, PROVED): a session from the old passphrase survives the revocation.
- Passphrase change against a reset link (H-H1-09, claims R12, PROVED): the intruder's passphrase replaces the reset one and the owner is logged out.
- Attachment quota (H-H4a-04 and -08, claims R27): N uploads in flight overshoot the cap by up to N-1 photos; the code comment says "one".

## 3. (Closed in Tier 2 except what 1c lists) Dormant on SQLite, live on PostgreSQL (each review group's headlines; details and proof tests in `m11-notes/review-<group>.md`)
### Group A (oauth, mcp, jobs, settings)
- F1. C3, MEDIUM, proved by test. `saveInstance` loses a concurrent write, and can undo "MCP off"
- F2. C3, LOW to MEDIUM, proved by test. PUT /api/settings and PATCH /api/settings/charts overwrite each other
- F3. C3, LOW, proved by test. `Scheduler.start()` is not re-entrant and `stop()` during it is undone
- F4. C7, LOW, read from code. `runMirror` reads the active accounts twice across an await
- N1. Note, not counted (C2 intent only, no failure shown). Root-handle helpers called inside transaction bodies
### Group B (entities)
- F1. Entity purge: the checks and the plan are read outside the transaction that applies them (H-H4a-01). C3. PROVED (2 of 3 sub-cases), reachable: PG; tests
- F2 (CROSS-GROUP: fix lives in `context/`). The entity page GET can answer 500 when two snapshot writes meet (H-H4a-06, seen from group B). C3. PROVED, reachable: PG; tests; SQLite prod only in the cold window after boot (reasoned, see belo…
- F3. `patchEntity` decides from a row read before its transaction (H-H4a-02). C3. PROVED (c), reachable: PG; tests
- F4. Entity transfer import: the plan is a torn read and the commit writes it back (H-H4a-07). C3. PROVED (with the author's own hook), reachable: PG; SQLite prod for zips with photos or on the first chart computation after boot (real I/O b…
- F5. `PATCH /api/stories/:id` writes all three fields from a stale story (H-H4a-03). C3. PROVED, reachable: PG; tests
- F6. A purge between a check and its insert turns a clean 404/422 into a 500 (H-H4a-11, H-H4a-12, H-H4a-13c). C3. PROVED for 11 and 12, reachable: PG; tests
- F7. Consent records: stamps are taken before the transaction (H-H4a-13 a, b). C3. READ from code, reachable: PG only
- F8. `setDeleted` and `setStoryDeleted` update by id with no state clause (H-H4a-14). C3. READ from code, reachable: PG; tests
- F9 (info, C8). Multi-statement reads are no longer one snapshot. No fix asked.
### Group C (readings, llm, search, misc)
- C-1. `reindexReading` at the root handle: DELETE then INSERT of the FTS5 row as two separate root statements. 500 under same-tick requests. [C3] PROVED
- C-2. `PUT /api/overlays/personal/:deck_id`: delete then insert as two root statements. 500 under same-tick requests. [C3] PROVED (c3 H-H3-02)
- C-3. Personal prompts `edit()`: whole-document read-modify-write with the read outside the transaction. Silent lost update. [C3] PROVED (c3 H-H3-03)
- C-4. `PATCH /api/predictions/:id` and `PATCH /api/followups/:id` write the whole row built from an earlier read. Lost update. [C3] PROVED for predictions (**H-H4b-09**), read from code for follow-ups (**H-H4b-08**)
- C-5. `commit()` of a pack install: `await app.packs.reload()` now sits inside the `try` whose `catch` restores the old files. [C5] read from code
- C-6. Attachment upload: the live check is outside the insert transaction, and its comment is now false. [C3 / C8] read from code (c3 H-H4a-04, H-H4a-08)
- C-7. `purgeReading`: plan read outside the transaction; the route's trashed check also outside. [C3] read from code (c3 H-H4b-01)
- C-8. `rederivePlacements`: SELECT outside the transaction, writes derived from it. [C3] read from code (c3 H-H4b-11)
- C-9. Follow-up delete/restore: `softDelete` and `syncPredictionStatus` are two root writes. [C3] read from code (c3 H-H4b-06, H-H4b-07)
- C-10. `PackRegistry` is stale between COMMIT and the end of `reload()`. [C7] low, read from code (c3 **H-H3-13**)
### Group D (auth, people, account, plumbing)
- F1 [C3, pre-existing, SQLite and PostgreSQL, PROVED] c3 H-H1-07: a link made by an administrator who lost authority during the argon2 wait is still claimed
- F2 [C3, conversion-opened on PostgreSQL (SQLite: same tick only), READ] c3 H-H1-04: `purgeAccount` reads outside its transaction
- F3 [C3, pre-existing, both backends, READ] c3 H-H1-10: `DELETE /api/people/:id` purges an account that was re-enabled during step-up
- F4 [C3, pre-existing, both backends, READ] c3 H-H1-08: a login verified against an old hash still opens a session after the passphrase changed, was reset, or the account was disabled
- F5 [C3, (a) pre-existing, (b) wider on PostgreSQL, READ] c3 H-H1-09: `POST /api/session/passphrase` is six unconditional statements
- F6 [C3, LOW, conversion-opened (PostgreSQL; SQLite same tick only), READ] c3 H-H1-15: PATCH decides the step-up on a stale row
- F7 [C3, LOW, pre-existing, READ] c3 H-H1-11: reset link issued for a target that changed during step-up
- F8 [C3, LOW, pre-existing, READ] c3 H-H1-12 and H-H1-16: CLI decides on a stale row
- F9 [C7, note-level, no wrong output found] `GET /api/people/invites` fans `reqTz` out
- Notes that are not counted
### Group E (mirror, rectify)
- E-1. H-H5-03 purge races restore: a live case loses its saved versions, gets a tombstone, and the mirror becomes unimportable. C3. PROVED.
- E-2. H-H5-07 `setTrashed` is no longer idempotent or single-audited. C3. PROVED twice.
- E-3. H-H5-08 `settle` can write a summary computed for answers the case no longer holds. C3. Read from code (timing dependent, not proved).
- E-4. H-H5-06 the mirror render is no longer one consistent read. C3. Read from code.
- E-5. H-H5-09 entity purge builds its case plan outside the transaction that applies it. C3. Read from code. Fix is in another group's file.
- E-6. H-H5-13 `entityProblems` check is outside the write transaction: a 500 where the old code answered 422. C3. PROVED.
- E-7. Daily-quota undercount window in derive. C3. Suspected, LOW, no fix needed on its own.
- Not counted (kept as one line each)
### Group F (professional, context)
- F1. A session report is built from many awaited reads and inserted by a transaction that re-checks nothing: a purge in the gap leaves the purged name, or a whole orphan report. C3 (privacy), MEDIUM. PROVED with a hook (`F-work/proof/f-proo…
- F2. `subjectExport` reads its whole subject in a dozen-plus separate statements; a write in between gives a torn export, and a stranger's real name can reach the client. C3 (privacy), MEDIUM. PROVED with a hook (`f-proof3.test.ts`); PG + t…
- F3. The purge-race guard of `ensureEntitySnapshots` is no longer atomic with the write; a purge in the gap leaves the purged person's chart data. C3 (privacy), MEDIUM. PROVED with a hook (`f-proof2.test.ts`); PG + tests; SQLite prod closed…
- F4. `writeSnapshots` is two root statements, so concurrent snapshot writes answer 500. C3, MEDIUM. PROVED (re-ran B's proof); PG + tests; SQLite prod CLOSED (measured). SAME FINDING as B.md F2: count once. Leads H-H4a-06, H-H5-05, H-H4b-10.
- F5. `DELETE /api/reports/:id` answers 200 twice and writes two audit rows. C3, LOW. PROVED (`f-proof1` P3); PG + tests; SQLite prod closed (verified by reading). Lead H-H3-11.
- F6. `chartsAsOf` captures the cache epoch after its first await. C7, LOW/info; PG + tests; SQLite prod closed (reasoned).
- F7. (info) A stale compute can be stored last (H-H5-04, H-H4a-06 part c). C3, LOW, self-healing; PG + tests; read from code.
The oauth fixer also lists H-H2-03 to H-H2-09 (`m11-notes/stage3-Y.md`); the people fixer lists H-H1-15 (`stage3-X.md`).
Items already fixed in section 1 appear again in these headlines (B F2 = F F4 = H-H4a-06; C-1; C-2; C-5; A F4).

## 4. Closed in Tier 3 (they needed the PostgreSQL boot wiring (N2), the PostgreSQL test project (N3) or the facade's transaction options)
- H-H5-01 (import into an empty instance) and the setup claim: closed by the `setup` lock, `db.tx(fn, { lock: 'setup' })` (ADR-0149). The owner chose it on 2026-12-10 over "the CLI refuses while a server holds the lock" and over a unique "instance claimed" row. Facade `a4f66a4`, call sites `542669c` (`createUser`, the import into an empty instance); two-process tests in `people/m11-claims.test.ts` and `mirror/m11-claims.test.ts` on both backends.
- Last-admin check across processes on PostgreSQL (H-H1-03, PG part): closed by the `admins` lock, `51b9fb8` (`PATCH /api/people/:id`, `disableAccount`, `purgeAccount`; the check is the first statement after the lock). On SQLite `BEGIN IMMEDIATE` already serialised processes.
- `mcp/m11-claims.test.ts` and its `json_extract`: closed by T3-C's portable fragments (`db/fragments.ts`). Every `m11-claims.test.ts` runs on PostgreSQL: 158 of 168 tests pass, and the 10 that fail need full-text `MATCH` (Tier 4).
- Still open from this list (all low): refresh, when a CLI revoke races a refresh on PostgreSQL the person's audit page gets a false "refresh token reused" line (the old code issued tokens, so this is the better failure); the derive daily limit on PostgreSQL only (a job leaves `running()` before its audit row commits, so one extra search per day is possible); `writeSnapshots` is still two statements for a caller that passes the root handle, and `ensureSnapshots` has no alive check for readings; `atomically(ctx, body)` is not pinned to one call site by P10, the registration test does not exercise H-H2-10 on its own, and the derive daily-limit test asserts `running() === 2` while real jobs run and may flake.


## 5. How to continue
*(Amended 2026-12-12: Tier 4 has run; see `m11-status.md`, "Tier 4" and "Open at the end of Tier 4". The paragraph below is as of 2026-12-10.)*
Tier 3 is done (`m11-status.md`, "Paused after Tier 3"); what it left is section 6. Tier 4 (`m11-status.md`) starts on the owner's word. A new check-then-write flow follows ADR-0147: one conditional
statement or one `db.tx` whose first statements re-read what decides the write, a parallel-claim test beside the code that fails on the unfixed code first, and the
answers of serial order. The method and the worked examples are in `m11-notes/` (`briefs/T2-common.md`, `t2-<id>.md`, `stage3-{W,X,Y,Z}.md`).

## 6. Open after Tier 3 (none blocks it; each item has a note with the reasoning, named in brackets)
*(Banner, 2026-12-12: this section is the list as of 2026-12-10 and is kept as written. Section 6a says what Tier 4 did with each item.)*
Needs Tier 4 or a decision:
- **Saving anything that is indexed fails on a real PostgreSQL database (M11.2).** `reindexReading` (`readings/store.ts`), `entities/store.ts`, the purges, the imports (`mirror/import.ts`, `entities/transfer/commit.ts`), `llm/routes.ts`, `mcp/queue.ts` and `annotations/routes.ts` write to `readings_fts` or `entities_fts`, which exist only as SQLite FTS5 tables. A new reading, an interpretation or a person answers 500 (`42P01`, `relation "readings_fts" does not exist`; seen in the Docker image, `scripts/docker-pg-smoke.mjs --reading`). The `server-pg` project passes these writes only because its template database has two plain stand-in tables of those names (`SEARCH_STAND_IN` in `test/pg-scratch.ts`; `SESHATLAS_TEST_PG_NO_STAND_IN=1` shows the production behaviour), so a green suite says nothing about the real index: without them 136 of the 240 test files fail (414 tests, and 2,022 more are skipped behind failed hooks; `m11-pg-triage.md` section 10). M11.2's migration creates the tables; delete the stand-ins then ([t3-N3.md](m11-notes/t3-N3.md) item 9).
- Full-text search on PostgreSQL (M11.2): 43 tests of the `server-pg` project fail, all at `MATCH` or because of it (the reading list and `/api/search` with a text query, the people list, history bundles, `search_readings` and `list_entities`). On PostgreSQL those requests answer 500 today (`m11-pg-triage.md` section 10).
- Input rules for NUL and unpaired surrogates (M11.4): PostgreSQL `text` refuses U+0000 (22021), and `jsonb` refuses `\u0000` or an unpaired surrogate escape anywhere in a document, so one such row fails every query that casts it (header of `db/fragments.ts`; [t3-C.md](m11-notes/t3-C.md) "Found, not fixed" 1). The failure is loud on purpose: a NULL there would let a privacy filter keep a hidden reading. T3-J closes the one path that reached across accounts (an app's own strings in `interpretations.author`, which the per-app cap and the connected-apps count read without `user_id`) at the write boundary and in the dump preflight ([t3-J.md](m11-notes/t3-J.md)). The person's own text (`revisions.snapshot`, readings, notes) is still open: on PostgreSQL the idle entity purge of an account whose snapshot holds one fails with a 500 and changes nothing. One rule at the request boundary (replace or refuse) and the same scan in the dump preflight close it.
- `SESHATLAS_MAX_USERS` across processes: `assertRoom` takes no lock, so a server and `seshatctl` at the same instant can end one over (needs a `room` lock; [t3-F.md](m11-notes/t3-F.md) N4, [t3-N2b.md](m11-notes/t3-N2b.md)).
- `bootAccounts` (`auth/accounts.ts`): the `freeUsername` naming of legacy accounts without a username can race between the server and `seshatctl` on PostgreSQL; the outcome is a unique violation at boot, for legacy rows only ([t3-F.md](m11-notes/t3-F.md) N5).
- The nightly backup answers `backup.failed` on PostgreSQL and `seshatctl backup` refuses, until the dump of M11.3 replaces `VACUUM INTO`. `seshatctl db migrate` does not exist yet; the message of boot guard (a) names it ([m11-cli-matrix.md](m11-cli-matrix.md)).
- `mcp/queue.ts:250`: the actor-prefix `like(...)` escapes `\`, `%` and `_` with a backslash and has no `ESCAPE` clause. PostgreSQL honours the backslash, SQLite does not (`'a_b' LIKE 'a\_b%'` is false there), so an actor filter with one of them selects other rows on SQLite. An `ESCAPE '\'` clause written as a `sql` fragment fixes both ([t3-C.md](m11-notes/t3-C.md)).
- `GET /api/entities/:id/subject-export` has no per-person concurrency cap (1c).
- The server does not check the database's collation or encoding when it boots. The compose file and `scripts/pg.mjs` create a UTF8 database with the builtin `C.UTF-8` provider (text compares in byte order, like SQLite); `seshatctl`'s dbtool refuses any other database (`localeProblem` in `dbtool/backend.ts`), but a server pointed at a database made some other way starts. There `tagCounts` (`ORDER BY count DESC, name`) lists names in another order than SQLite; ids (UUIDv7) sort the same under any collation ([review-t3-port.md](m11-notes/review-t3-port.md) N6). A boot check would reuse `localeProblem`.
- Duplicate keys and JSON5 in a stored document: SQLite's `json_extract` takes the first of two equal keys and accepts JSON5, PostgreSQL's `jsonb` keeps the last and refuses JSON5, so a reader written `{"id":<hidden>,"id":<other>}` is hidden on SQLite and shown on PostgreSQL. The app never writes either form (`JSON.stringify`), and only a hand-edited SQLite file carried over by the dbtool could hold one; the dump preflight checks `JSON.parse`, which accepts duplicate keys. Written in the header of `db/fragments.ts` ([review-t3-port.md](m11-notes/review-t3-port.md) N3).
- A legacy row that `jsonb` refuses (a document with `\u0000` or an unpaired surrogate escape, written before the codec cleaned it) still fails the queries that cast it: the idle purge's revision filter can cast another account's snapshots under a hash plan (S1), the scheduler's read of the job rows casts every row at start (S2), and the pending-queue filter casts the authors of every account under a join plan (N1; all in [review-t3-port.md](m11-notes/review-t3-port.md)). New writes are cleaned by the codec, and the dump preflight refuses such a row by default; what the move does with one is the owner's decision at the start of Tier 4 ([m11-notes/t3-J.md](m11-notes/t3-J.md)).

Limits of the boot work (ADR-0148 "Limits", [t3-N2.md](m11-notes/t3-N2.md), review [review-t3-boot.md](m11-notes/review-t3-boot.md)):
- A connection lost exactly at COMMIT answers 503 "try again" with the outcome unknown, so a retry can create a duplicate. `audit()` (`jobs/audit.ts`) writes through the root handle outside the caller's transaction, so an outage between a committed change and its audit row gives a 503 with no audit row (14 call sites). A correct login during an outage has already counted a throttle failure. The web client maps any `SERVICE_UNAVAILABLE` to "took too long" (`charts/export.ts:286`).
- A server that restarts at once after a half-open connection can meet its own old lock session for up to about a minute (exit 1, then 78) until PostgreSQL ends that session.
- Pino's `err` serializer covers errors logged under `err` or `error`; an `Error` logged under another key would write its `detail` and `query`. No call site does it today.
- An MCP tool that fails after the `/mcp` stream has started stays a tool error, not a 503; the OAuth metadata answers 503 during an outage unless `SESHATLAS_MCP_ENABLED` is set (the switch is a database row).
- A purge's `wal_checkpoint` on SQLite that a reader of another process holds back for longer than the retries (about 14 s) leaves the purged text in the write-ahead log until the next checkpoint; the warning is the only report (ADR-0149 "Not done", [t3-F.md](m11-notes/t3-F.md)).
- The compose override connects as a superuser; the boot checks the runtime login's rights (42501 is refused with the grants to give), and a least-privilege role is M11.4.

## 6a. What Tier 4 did with section 6 (2026-12-12)
"Closed" means the code or the text exists at HEAD of `m11-t4` (the commit is named). Whether a test passes on the final tree is main's run: **Verification: pending.**

| Item of section 6 | State after Tier 4 |
|---|---|
| Saving anything that is indexed fails on PostgreSQL | **Closed.** The search tables (`866fbd28`, ADR-0150) and the adapter and write paths (`142f272a`); the stand-in tables are deleted; the Docker smoke saves and searches a reading on a real database (`1bb05877`). |
| Full-text search on PostgreSQL: 43 tests at `MATCH` | **Built** (S1, S2, S3: `e89bb767`, `78e20924`, `cdec59eb`, `e6107da2`, `a526e6ce`, `f45dc86d`, `1341bce4`). Whether all 43 pass on the final tree is main's `test:pg` (pending); each track reports its own files green in its notes. |
| Input rules for NUL and unpaired surrogates | **Closed for new writes on both backends** (ADR-0156; `f6beb5f7`, `7bba403a`, `bfca3fff`; after review R2 the cursors, the transfer zip, the mirror, packs and glyph sets: `887d58e7`, `dd9b15ac`, `4d3c15f7`, `4360fdc9`, `705c3bbf`). A legacy row: the move refuses and names it, `--clean` mends the copy (ADR-0151). Importers clean silently (a decision in `m11-status.md`). |
| `SESHATLAS_MAX_USERS` across processes | **Closed** by the `room` lock (`2fc8b040`, `9a98e6b3`, ADR-0155). |
| `bootAccounts` naming race | **Closed** (`770297d8`, under the `setup` lock). |
| The nightly backup answers `backup.failed`, `seshatctl backup` refuses, `seshatctl db migrate` does not exist | **Closed.** The backup on PostgreSQL is the portable dump of one read-only snapshot (`dad7615c`, ADR-0152), `backup verify` (`af004542`), `seshatctl db export, import, verify and migrate` (`0fb4e908`, ADR-0151). A failed backup's audit row can no longer hide `BACKUP_FAILED` (`706af38f`). |
| `mcp/queue.ts` actor-prefix `like` with no `ESCAPE` | **Still open** (the line is `:254` now). |
| `subject-export` has no per-person cap | **Still open.** |
| No check of the database's collation or encoding at boot | **Closed.** The boot refuses a database that is not UTF8 or not in byte order, names the `CREATE DATABASE` that makes a right one, and warns when `pg_trgm` makes no trigrams of Chinese (`9b4dbd7a`, ADR-0154). |
| Duplicate keys and JSON5 in a stored document | **Still open** (no Tier 4 track touched it; not re-checked). |
| A legacy row that `jsonb` refuses still fails the queries that cast it | **Decided and built, as far as new rows go:** refuse and name, `--clean`, and the input rule (decision 18 in `m11-status.md`). The app does not make such a row any more (ADR-0156 states its limits); one already in a SQLite file is met at the move. |
| A connection lost at COMMIT; `audit()` outside the transaction; a login's throttle; the web maps `SERVICE_UNAVAILABLE` to "took too long" | **COMMIT: closed** (`46fd7127`, `a1196c2e`, and a write outside a transaction `4624592b`; MCP `55265e89`, OAuth `7c4dde5d`; ADR-0155). **`audit()`:** the session, consent-text and annotation rows are in the transaction of their change (`27226d62`, `2b37a981`) and the other sites are listed in ADR-0155. **The throttle in an outage:** unchanged (ADR-0155 says so). **The web:** `OUTCOME_UNKNOWN` has its own sentence (`5dd2b804`); the "took too long" mapping of `SERVICE_UNAVAILABLE` was not changed (not re-checked). |
| A restart onto its own old lock session | **Still open** (unchanged). |
| Pino's `err` serializer covers `err` and `error` only | **Unchanged**; the redaction paths were widened (`a48d53f2`) and the leak tests added (`703de203`, `c4320503`). |
| An MCP tool failing after the stream started; OAuth metadata 503 | **Unchanged.** |
| A purge's `wal_checkpoint` on SQLite held back by a reader | **Unchanged** (SQLite, not touched). |
| The compose override connects as a superuser | **Closed.** The app runs as `seshatlas_app`, the owner migrates (`c951c7e8`, `347bc0c5`, ADR-0153); the Docker smoke checks it (`1bb05877`). |
