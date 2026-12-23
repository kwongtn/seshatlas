# Review R-fixes: the four critical-flow fix commits (M11.0, clone branch m11-integ)

Reviewer: Opus, read-only. Date 2026-12-09. Commits: `7a2f465` (OAuth), `3164786` (purge), `bbc03f1` + `25457f3` (MCP cap,
derive test). HEAD of the clone at review time: `c6b4a93` (touches only scripts/package.json, none of the reviewed files).

Verdict: **0 blockers, 0 should fix, 6 notes.** Each fix does what its notes claim, follows contract 4.1, and keeps the
HTTP and tool answers. The notes are residual edges and suggestions, ranked by how much they matter.

Evidence run (brief's command, from the clone, at c6b4a93, all four areas together):
`vitest run --project server --maxWorkers=2 oauth people account mcp rectify/m11-claims.test.ts` -> **43 files, 808 tests
passed**, no TX_YIELDED (strict mode is on in the server project). Log: `review/fixes-work/focused.log`.
Guards run read-only at c6b4a93: `check-sql-portability` ok, `check-async-misuse` ok, `check-db-access` ok.

## Findings (most severe first)

### N1. Refresh: a claim lost to a concurrent revoke records a false reuse alarm (PG, across processes only). Note. (read)
- `apps/server/src/oauth/store.ts:539-551`. The claim now also requires `isNull(oauthTokens.revoked_ms)`, and a claim that
  changes 0 rows calls `reuse()` (revokes the grant, writes `oauth.refresh_reuse` to the person's audit).
- In one process this branch cannot be reached. The same transaction has just read `used_ms` and `revoked_ms` as null at
  :490-497, and the gate serialises every transaction and root statement (SQLite and PG alike, `db/pg.ts:1-2`).
- On PostgreSQL across processes it can be reached. Under READ COMMITTED, `seshatctl` (disable/reset, `people/cli.ts`
  `revokeAccess`) commits `revoked_ms` on the token row while the refresh waits on the row lock. The UPDATE re-evaluates and
  matches 0 rows. The result is a false "refresh token reused" line on the person's audit page. The grant revoke is a no-op:
  `revokeAccess` (`people/revoke.ts:29-36`) has already revoked the grants.
- Smallest fix: on a lost claim, re-read the token in the tx and call `reuse()` only when `used_ms` is set, else throw
  `invalid()`. Dropping `isNull(revoked_ms)` would be worse (a pair minted under a revoked token).
- This is a deliberate trade, not a narrowing. In this PG cross-process revoke case the old claim (no `revoked_ms`
  condition) minted a pair; the new code writes a false audit line instead, which is the better failure.
- The app-delete false alarm is gone in-process. On PG across processes it can still happen, because the row lock is taken
  and then the row disappears.

### N2. MCP `add_interpretation`: `liveReading` and `gateReading` still decide the write from outside the transaction. Note. (read)
- `apps/server/src/mcp/tools-readings.ts:480-483` read the reading (live, owned) and the consent gate. The insert happens
  at :535 inside `atomically`, and nothing re-checks those reads.
- Before M11 these reads and the insert ran as one synchronous stretch. The conversion opened the window (SQLite: same tick;
  PG: any await).
- Worst case: a pending interpretation is stored on a reading trashed a moment earlier, or after an entity's LLM consent was
  withdrawn. It stays pending for the person to review, and no data leaves.
- The claims review chose to keep these outside the transaction ("unless proved statements-only"). Recorded, not escalated.
  If wanted: re-check `deleted_at` and ownership by id inside the `atomically` body (statements only).

### N3. P10 stays green and meaningful, but nothing pins `atomically` to one call site. Note, for the lead. (read)
- `mcp/architecture.test.ts:393-430` is untouched. Its pins still hold on the new code:
  - one `.insert(interpretations)`;
  - one `.exec(`, wrapping that insert;
  - no `.update(`/`.delete(`/`.tx(`/`rawExec(` in `tools-*.ts`;
  - no write in `ctx.ts`.
- `atomically(ctx, body)` (`mcp/ctx.ts:166-174`) gives the tool files the transaction path that the `.tx(` ban kept out.
  The briefs sanctioned that, and today it has exactly one caller (`tools-readings.ts:514`; grep of non-test sources).
- A future second caller is caught only by the existing write pins (insert/exec/update/delete), as author Z says. An
  `INSERT ... RETURNING` read through `.rows(` still trips the `.insert(` pin.
- Optional hardening, without weakening anything: an added assertion that `atomically(` appears exactly once in the tool
  files. Leaving it out is acceptable.

### N4. Registration: the transaction body relies on rule 3 (the root handle joins by async context). Note, ambiguous intent. (read)
- `apps/server/src/oauth/routes.ts:292-304`. Inside the tx body, `pendingClientTotal(app)`, `registerClient(app, ...)` and
  `serverNow` (`clients.ts:136-147`, `:150-214`, `time.ts:39`) run their statements through `app.db`, not `tx`. Only
  `recordAudit` gets `tx`.
- Per contract 4.1 rule 3 this is correct: those statements join the transaction. The route's comment at :290-291 says so.
- Contract rule 3 also says passing `tx` is the convention ("survives a lost async context"). Adding an `Exec` parameter to
  both helpers would make the intent explicit. That touches `clients.ts`, which the author kept out of scope. No failure.
- All the work inside is statements or synchronous code: `newClientId`, `newSecret`, `parseRedirect`/`redirectAllowed`,
  `new URL`. Strict mode is green.

### N5. Registration test: "one audit row each" also passes on the old code, so H-H2-10 atomicity is not exercised. Note. (read)
- `apps/server/src/oauth/m11-claims.test.ts:141-155`. Old code also wrote one audit row per successful registration, so the
  `audits === 20` assertion passes on the old code. The test is not vacuous: the 201/429 split and the 20 pending rows are
  what failed on the old code (Y's red log: 201 x8).
- The audit-in-the-same-tx part (H-H2-10: no client row without its audit row) is shown only by reading the code. A failure
  injected into `recordAudit` (for example a one-shot spy that throws), followed by "no pending row stored", would prove it.

### N6. Derive daily-limit test asserts `running() === 2` while real jobs run. Note, possible flake, not vacuous. (read)
- `apps/server/src/rectify/m11-claims.test.ts:65`. The two started jobs are real worker searches. If one finished before
  that line, the assertion would fail. It would not pass falsely, and the main assertions are on the 2/6 split and the
  error codes.
- The whole-span range (1900-2030) makes an early finish unlikely; the author's runs took about 3 s. It passed in my run.
- Author Z's mutation B shows this is the only test that catches dropping `running` from `used + running`.

## Looked at and found sound

**OAuth `refreshTokens` (7a2f465), `store.ts:478-556`.**
- Token, grant, account (`accountActive(tx)`) and current client are all read inside one `app.db.tx`. Everything inside is
  statements or synchronous work (`issuePair`'s `newSecret`/`sha256Hex`; `recordAudit` → `userNow` are app.db statements
  that join).
- Check order and answers match the old code:
  - invalid_grant for an unknown token, client mismatch, revoked grant or token, or inactive account;
  - reuse before expiry;
  - invalid_target;
  - invalid_scope.
  The one new branch (`invalid_client` when the client row is no longer approved) gives the same answer as the top check.
- Reuse detection now returns `undefined` from the body, so the grant revoke and the `oauth.refresh_reuse` row COMMIT, and
  `invalid()` is thrown after the tx. Errors thrown in the body (invalid, invalid_target, invalid_scope, invalid_client) come
  before any write, so the rollback loses nothing.
- `issuePair` now gets the in-tx client row: it uses only `client.id`. The scope cap uses the current `client.scopes`.
- `accountActive` changed to take an `Exec`. Both callers were updated (`refreshTokens` passes tx, `verifyBearer` passes
  `app.db`).
- The 8-in-one-tick outcome is 1x200 + 7x400, one reuse row, grant revoked, 0 live tokens, which is what a serial order
  gives. This is the RFC 9700 behaviour the claims review asked to keep.

**Registration cap (7a2f465), `routes.ts:288-313`.**
- Count, insert and audit run in one tx. `sweepClients` and `readLimited` stay outside.
- `requestFacts`/`coarsenIp` moved before the tx. They are pure and cannot throw, so a full server still answers 429 first.
- A `!r.ok` validation answer still comes after the cap check, as before.
- `registerClient` and `pendingClientTotal` have no other non-test caller.

**Purge (3164786), `people/purge.ts:71-177`.**
- The first statements of the tx are, in order: the account read (NOT_FOUND), `requireDisabled` (VALIDATION_FAILED, same
  detail text as `people/routes.ts:210-213`), `assertNotLastAdmin(tx)` (LAST_ADMIN), then the files read.
- Nothing is written before these checks, so a refusal rolls back nothing. The AppError comes out unchanged (rule 7), so the
  answers stay 404 / 422 / 409.
- Order versus the old code: for a missing account the old outside `assertNotLastAdmin` returned early (no row) and
  `purgeAccount` answered NOT_FOUND. That is the same answer.
- The removed outside checks:
  - `account/routes.ts:23`, `people/routes.ts:217-218`, `people/cli.ts:137`: in each, the old check sat directly between
    `stepUp` (or the typed confirm) and `purgeAccount`, with no side effect in between.
  - `stepUp`'s throttle `succeed` happens before either version.
  - The same error therefore comes at the same point.
  - The false "no await" comment is gone.
- `requireDisabled` is passed only by `DELETE /api/people/:id`. The route's outside `status !== 'disabled'` check stays, so
  an active target is still refused before the passphrase is asked.
- Every `purgeAccount` caller (3 production; tests in people/, account/, mirror/, entities/transfer/) was checked. Only
  `purge-mirror.test.ts` purges the sole admin.
- **The `purge-mirror.test.ts` change is legitimate.** `purgeAccount` now enforces LAST_ADMIN for every caller. That test
  purges Ada, the only admin, to test the one-account mirror layout, and that layout is decided by `index.yaml` /
  `settings.yaml`, not by how many accounts exist. Adding admin Cy only restores the precondition.
- The other direct test callers purge members.
- No production path needs to purge the last active admin.
- In-process (SQLite and PG) the in-tx check is atomic. Cross-process SQLite is covered by `BEGIN IMMEDIATE`.

**MCP cap (bbc03f1).**
- `tools-readings.ts:514-565`: count, cap test and the single insert run in one `atomically` tx.
- The `ToolError('UNAVAILABLE')` thrown in the body rolls back and comes out unchanged. `run()` → `toolFromApp` passes it
  through, so the tool answer is unchanged.
- Moving the cap check after the trailer parse and the export lookup changes no answer: `extractTrailer`, `Trailer.safeParse`
  and `inventedCards` do not throw for tool input, and the export lookup and `userNow` are statements.
- The `json_extract` count moved and was not duplicated, so the portability baseline (`tools-readings.ts`, json-fn max 1)
  still holds and the guard is green.
- `detectLanguage` (synchronous, samples at most 50k chars) inside the body is short synchronous work, which rule 2 allows.

**Derive (25457f3).** Test only. No production change; the analysis that `checkQuotas` and `jobs.start` share one synchronous
stretch is right (`derive.ts`).

**Tests would fail on the old production code, and none passes vacuously.**
- OAuth: 5/5 red in `c3-stage3-Y-red.log`.
- MCP: 2/2 red in `c3-stage3-Z-red.log`.
- Derive: red under mutations A and B in `c3-stage3-Z-mutation.log`.
- People: red results are author-reported only; see below.
- Each test asserts state, not only status codes:
  - audit counts, live tokens, grant revoked;
  - pending rows;
  - waiting counts per app;
  - active admins;
  - Tia still active;
  - file gone and `attachments === 1`.
- The spy-based tests assert that the hook fired (`hook.fired`, `sha !== ''`). The one-shot `db.tx` spies land on the right
  transaction: no earlier `db.tx` in the refresh path, and the purge's tx is now its first call.

**Couplings.**
- `mutation-user-scope.mjs` anchors `oauth-request-holder` (`oauth/store.ts`) and `mcp-get-reading` (`tools-readings.ts`)
  each still match exactly once (grep). I did not run the script, because it rewrites production files.
- No anchor lies in `people/`, `account/` or `mcp/ctx.ts`.

## Found, not fixed (pre-existing or routed; not counted against these commits)
- **Requester authority is not re-checked after the step-up** (`people/routes.ts:206-219`). The acting administrator's role
  is checked before the argon2 `stepUp`. An admin demoted or disabled during it still completes the purge. Argon2 always
  yielded, so this predates M11. It is the same class as the claims review's R4/R8 (maker authority). Fix if wanted: in the
  purge tx, re-read `o.by`'s role and status.
- **Orphan photo when an upload straddles a purge** (`attachments/routes.ts:104-111`). The upload writes the file
  (`writeAtomic`) before the purge tx and inserts its row after it. The insert fails (FK or `ownReading` 404) and the file
  stays on disk with no row naming it. Its sha was never in the purge's `files`, so `removeUnreferencedFiles` never looks at
  it. The fs I/O always yielded, so this predates M11. It is a different window from H-H1-04, which the fix closes.
- **Last admin on PostgreSQL across processes** (CLI beside the server, READ COMMITTED). Author X already routed it to the
  boot wiring or `FOR UPDATE`.

## Could not check
- **People red runs are not reproduced.** X's red results for H-H1-01/-10/-03/-04 exist only as text in
  `c3-stage3-X.md`, with no log file: they are author-reported. The test shapes make them plausible: a step-up barrier, a
  deterministic re-enable, two `deleteAccount` calls in one tick, and a one-shot `db.tx` spy.
- PostgreSQL: not run (no test database). No cross-process case was run on either backend.
- `scripts/mutation-user-scope.mjs`: not run (it would edit files in a shared clone). Anchors were checked by grep only.
- The H-H2-10 atomicity (insert without audit) is read from code, not tested (see N5).
- The clone was not quiet during the evidence run.
  - After it, `git status` showed other agents' uncommitted edits: `context/charts.ts` and `context/snapshots.ts`, which
    `purge.ts` imports, and new `m11-claims.test.ts` files in `context/`, `packs/` and `readings/`.
  - The green run may have included their in-progress code. None of it is in the four reviewed commits.
  - I changed nothing: I only ran vitest and the three read-only guards.
