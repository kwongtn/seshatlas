# M11 Stage 3 backlog: check-then-write flows after the Tier 1 review (2026-12-09)

Status: written by the orchestrator after the independent review of the M11.0 async conversion. The raw notes (the review of every
directory group, the claim-flow review, the fix notes and the static inventory c3) are in `docs/handoffs/m11-notes/`; this file is the index.
Why it exists: the conversion made every statement an `await`, so a read followed by a dependent write that used to run in one synchronous
stretch can now interleave with another request. On SQLite most of these stay dormant over real HTTP (the awaits resolve in microtasks);
on PostgreSQL every statement yields, so they are live. They must be closed before PostgreSQL is offered (M11.1 exit).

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

## 2. Open, pre-existing on BOTH backends (reachable on SQLite; found by the claim-flow review, not caused by the conversion)
- Invite accept (H-H1-07, claims R4, PROVED): the maker's authority is checked before argon2 and never inside the claim, so a link from an administrator disabled mid-accept still creates an administrator.
- Reset accept (claims R8): same shape for reset links.
- Login against a concurrent passphrase change or reset (H-H1-08, claims R11, PROVED): a session from the old passphrase survives the revocation.
- Passphrase change against a reset link (H-H1-09, claims R12, PROVED): the intruder's passphrase replaces the reset one and the owner is logged out.
- Attachment quota (H-H4a-04 and -08, claims R27): N uploads in flight overshoot the cap by up to N-1 photos; the code comment says "one".

## 3. Open, dormant on SQLite, live on PostgreSQL (each review group's headlines; details and proof tests in `m11-notes/review-<group>.md`)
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

## 4. Needs the PostgreSQL boot wiring (N2) or the PostgreSQL test project (N3), not the SQLite conversion
- H-H5-01 (import into an empty instance) and the setup claim: on PostgreSQL READ COMMITTED two processes can both pass; the CLI's data-directory open must take the server advisory lock (`SERVER_LOCK_KEY`) and refuse when it is held, or a transaction-level advisory lock / a unique "instance claimed" row. The owner decides.
- Last-admin check across processes on PostgreSQL (H-H1-03, PG part): same lock, or `SELECT ... FOR UPDATE` on the admin rows. On SQLite `BEGIN IMMEDIATE` already serialises processes.
- Refresh: when a CLI revoke races a refresh on PostgreSQL the person's audit page gets a false "refresh token reused" line (fix review N1; the old code issued tokens, so this is the better failure).
- Derive daily limit on PostgreSQL only: a job leaves `running()` before its audit row commits, so one extra search per day is possible (claims, H-H5-02 residual).
- `mcp/m11-claims.test.ts` has no sqlite-only marker (a missing marker means "portable test") but the `add_interpretation` count still uses `json_extract`: it fails on the PostgreSQL project until that predicate is ported, like `mcp/tools.test.ts`.
- `writeSnapshots` is still two statements for any caller that passes the root handle; `ensureSnapshots` has no alive check for readings (fix W notes).
- `atomically(ctx, body)` is not pinned to one call site by P10 (fix review N3); the registration test does not exercise H-H2-10 on its own (N5); the derive daily-limit test asserts `running() === 2` while real jobs run and may flake (N6).

## 5. How to continue
Each remaining flow becomes one SQL statement or sits in one `db.tx`, with a parallel-claim test (method: `m11-notes/` has the Stage 3 brief text in `docs/handoffs/m11-conversion.md` section 11 and the fixers' notes as worked examples). Groups B, C, E, F are mostly independent directories, so they can be fixed one directory per agent.
