> Copied from the 2026-12-09 session scratchpad when Tier 2 landed. The proof files and the throwaway copy of the clone that it names are not kept; the committed `m11-claims.test.ts` files are the standing proof.

# R1 review: authorization, revocation and the upload quota (M11 Tier 2)

Reviewer R1 (Opus, read-only), 2026-12-09. Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-t2`, HEAD 0305d63.
Commits: b90b774, ea3b5fe, b0d9686, 868c870, 2567fa0, 923ec7e, 0af212a (T2-D); 624fc37, 6b0eb06 (T2-C2).
All paths are under `apps/server/src` unless the path says otherwise. Line numbers are at HEAD.
Proof files are under `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review-t2/`: `cookie-on-error.mjs`, and `copy/`, a `git archive HEAD` of the clone with its `node_modules` symlinked in.

Count: 0 blockers, 1 should fix, 4 notes.

## Blocker

None. No commit regresses a check, an answer, an audit row or P7, and every new test I spot-checked fails on the old code (see "Test strength").

## Should fix

### S1. An administrator demoted or disabled during their own step-up still completes the request (proved; predates M11; not a regression of these commits)

- **Where:**
  - `people/routes.ts:130-170`, `PATCH /api/people/:id`: step-up at :136, transaction at :137.
  - `people/routes.ts:173-200`, `POST /api/people/:id/reset-link`: step-up at :187, transaction at :188.
  - `people/routes.ts:51-57`, `POST /api/people/invites`: step-up at :56.
- **The gap:**
  - The caller's role and status are read once, by `readSession` in dispatch (`http/dispatch.ts:88-93`), before the argon2 step-up.
  - The transaction after the step-up re-checks the target. 2567fa0 and 923ec7e added exactly that. It never re-checks the caller.
  - This is the same class as R4/R8 (a link dies with its maker's authority), which ea3b5fe closed for links. It is also what b90b774 does for the passphrase change: the request's own session is re-read inside the transaction.
- **Concrete failure:**
  - Admin Bea, whose account is compromised, sends `PATCH /api/people/<tia> {role:'admin', passphrase}`.
  - While its step-up hashes, Ada demotes or disables Bea.
  - Bea's request resumes and commits: Tia becomes an administrator, with 200 and an `account.role_changed` row.
  - Serial order with Ada first refuses Bea at dispatch: 403 `ADMIN_ONLY` after a demotion, 401 `UNAUTHENTICATED` after a disable.
  - The holder of a compromised admin account can time a burst of such requests to the disable.
- **Proof:** `copy/apps/server/src/people/r1-proof.test.ts`, scratch copy only. Both cases are red at HEAD:
  - `expected { status: 200, tia: 'admin' } to deeply equal { status: 403, tia: 'member' }` (demoted);
  - the same with 401 (disabled).
- **The two other routes:**
  - **Reset link:** the link itself is dead at accept (`makerHolds`). But `issueReset` first revokes every open reset link for the target, including a valid one another admin made (`auth/reset.ts:33-40`). So the demoted admin's in-flight request destroys a usable link and writes `account.reset_issued`.
  - **Invite create:** this only makes a dead link. It counts in `openInvites` (and so in `assertRoom` and the open-invite slot) until it expires.
- **Smallest fix:** make the first statement of each of the three transactions the caller's row, `accountById(tx, adminId)`:
  - `status !== 'active'` throws `UNAUTHENTICATED`;
  - `role !== 'admin'` throws `ADMIN_ONLY`.
  These are dispatch's serial answers. The same line also closes the purge route (`people/routes.ts:226`). Tier 1's `review-fixes.md` lists that one as "found, not fixed".
- **When:** I recommend this ride with Tier 2, but the owner decides.
  - The fix is one statement in the three transactions that F6 and F7 already touched.
  - It is the same severity class as R4, which Tier 2 fixed although R4 also predated M11.
- **Why not a blocker:** argon2 always yielded, so this predates M11. It was outside T2-D's task list (F6 and F7 were about the target), and these commits do not widen it.

## Notes

### N1. T14: the upload's refusal path now times differently for a photo another account holds (read)

- **Where:** `attachments/routes.ts:129-133`.
  - The cleanup is awaited before the 404 or 413 goes out.
  - It runs a SELECT, then two `rm` calls only when no row holds the bytes.
  - So a refused upload of a held photo answers a little sooner.
- **The fixer says** "only reachable through a race". The race is attacker-controlled, though:
  - the attacker can trash their own reading while their upload is in sharp or the file write;
  - or, with a cap set, they can send two parallel uploads near their own cap.
- **The signal is small:** two `rm` calls on a fresh file, sub-millisecond, against network jitter. The old code had no cleanup at all, so it had no such signal.
- **Cheap fix if wanted:** do not hold the answer for the cleanup: `void removeUnreferencedFiles(app, [{ sha, ext: row.ext }]).catch(() => undefined);`. The tests that assert the file is gone would then first wait on `withFileLock(sha, async () => {})`.
- Otherwise record it as an accepted residual next to T14.

### N2. F6 (2567fa0) refuses where serial order would have accepted a correct passphrase (read; safe direction)

- **The case:** a PATCH that carries a passphrase but was not stepped up, because the role was equal at the first read. When another admin changes the target's role meanwhile, it gets 403 `STEP_UP_REQUIRED`.
- **Serial order** would give 200: either through a step-up, or as a no-op role.
- **Impact:** nothing is written and the client re-asks. This is not a security or availability problem. Every cheaper alternative changes another serial answer, such as `AUTH_FAILED` for a wrong passphrase on a no-op role. Accept it as documented.

### N3. Login deviations of b0d9686 (read; cosmetic)

- **(a)** The hash comparison includes the salt, so a reset or change to the same passphrase during the verify refuses a login that serial order accepts. It fails in the safe direction and a retry works.
- **(b)** A disable during the verify counts the failure on `acct:<id>` (and the IP), with no global increment. Serial disable-first counts it on `name:<given>` and the global counter.
  - The IP key still counts in both orders.
  - Reaching this path needs the correct passphrase, so it gives an attacker spraying names nothing.
- **Question 3:** a wrong passphrase or an unknown name never reaches the transaction (`!!user && ok && ...`, `auth/routes.ts:192-196`). Failed logins do not queue on the write gate; only the root `loginAccounts` read does, as before the fix.

### N4. Throttle bucket after a correct verify in R12 (b90b774) and F7 (923ec7e) (read; cosmetic)

- **What happens:** `throttle.succeed` deletes the IP and account keys outright (`auth/throttle.ts:88-91`). It runs after the correct verify, before the transaction then answers 401 `UNAUTHENTICATED` or 422/404.
- **Serial order** with the competing write first never touches the throttle.
- **Why it is cosmetic:**
  - it needs the correct passphrase;
  - the final throttle state is the one the other serial order gives;
  - no failure an attacker caused is erased that a correct passphrase would not erase anyway.

## Looked at and found sound

- **Fixer point 1: cookies set before COMMIT (proved for Hono 4.13.14; the wiring read).**
  - `setCookie`/`deleteCookie` write to the context's prepared headers.
  - Every error leaves the dispatcher as a fresh `new Response` (`http/dispatch.ts:52-72`, `toProblem` → `problemResponse`). Hono merges prepared headers into a returned Response only if `c.res` was materialised earlier (`node_modules/hono/dist/context.js:103-124`).
  - The only `c.res` read in the server is the logging middleware after `next()` (`app.ts:98`).
  - `cookie-on-error.mjs` shows it:
    - error path: `500 set-cookie: []`;
    - success path: `200 set-cookie: ["seshatlas=NEWTOKEN; Path=/"]`.
  - So a failed COMMIT answers 500 with no Set-Cookie. The browser keeps its old cookie, and the rollback restored that cookie's session row.
  - The order is already the correct one, and better than before the fix: the old code deleted the session and then could fail.
  - `req.session` is left pointing at the rolled-back session, but nothing reads it after the throw.
- **b90b774 (R12), `auth/routes.ts:218-268`.**
  - argon2 stays outside.
  - Inside the transaction, in order:
    - the session-exists check by the request's own token hash (`// scope:` present); every disable or reset path deletes sessions through `revokeAccess` (`people/revoke.ts:20`);
    - the conditional `UPDATE ... WHERE id AND passphrase_hash = verified` with `changes !== 1`;
    - revoke, end, start and audit, all on `tx`.
  - `session.ts`: the defaults `db = req.app.db` keep every other caller unchanged.
  - Two concurrent changes from one or two sessions resolve to the serial answers (the loser's session is gone, so 401).
- **ea3b5fe (R4, R8), `auth/invites.ts:78-116`.**
  - `makerHolds` runs inside `claimLink`, in the claiming transaction.
  - The only callers (`invites.ts:182`, `reset.ts:70`) are both inside the transaction.
  - The refusal is `INVITE_INVALID`, the same answer and order as `openLink`'s, and the throttle is kept.
- **868c870: the accept routes.**
  - `endSession`/`startSession` sit at the end of the existing transaction. The reset path keeps them after `revokeAccess`, so the new session survives.
  - The cookie calls are synchronous header writes; there are no non-statement awaits.
- **b0d9686 (R11): login.**
  - A re-read of the hash and status, then `last_login_ms`, end and start, all in one transaction.
  - `throttle.succeed` runs after the commit.
  - Other `startSession` callers: setup is single-account.
- **2567fa0 (F6).** `steppedUp` is computed from `before`, and the check inside the transaction comes right after `notFound`, before the last-admin and room checks (the serial order of answers). With binary roles the case "a step-up ran but the role moved" collapses to a no-op.
- **923ec7e (F7).** `resettable(tx)` is the same predicate as the early check, run as the first statement of the issuing transaction. A removed target now gives 404 instead of an FK 500.
- **0af212a: the CLI.**
  - `again()` re-reads by id inside the transaction. `enableAccount` decides on that row, and `resetAccount` decides `promote` and the audit's `from` on it and returns it.
  - `packages/cli/src/users.ts:156-161` consumes `{ promoted }` unchanged.
  - The error text matches the existing `named()` text and reaches only the operator's stderr.
- **624fc37 (R27, C-6).**
  - **The reading check:** `readingRow(tx)` plus the `user_id` and `deleted_at` compare is exactly `ownReading(…, true)` (`readings/routes.ts:19-24`); P7 holds.
  - **The quota:** `assertQuota(…, tx)` sums by `uid(req)`. `instanceDoc` is one statement through the root handle, which joins the transaction.
  - **The second caller of `assertQuota`:** `entities/transfer/commit.ts:316` already passes `tx` (c3b7472, T2-B2). `plan.ts:685` keeps the early 3-argument call.
  - **Fixer point 4, the cleanup:** it cannot delete a file another in-process upload just referenced.
    - It re-takes the per-sha lock and re-checks for any row under it.
    - Every in-process writer of a file plus its row holds that lock across the write and the insert: the upload, and the transfer commit's `withLocks` (`entities/transfer/commit.ts:60-63, 300`).
    - Mirror import (`mirror/import.ts:510-520`) writes files without the lock. It is CLI-only and therefore cross-process; see "Could not check".
  - **Deadlock:** none. The order is always file lock, then gate, and no transaction body awaits a file lock (strict mode).
- **6b0eb06 (C-3): the personal prompts.**
  - `edit()` is one transaction holding `reqNow`, `loadPersonal(tx)`, the synchronous `change`, the size check, the upsert and `recordAudit`.
  - Fixer point 5:
    - `reqNow` is `reqTz` (a memo plus one statement) plus `serverNow` (`time.ts:34-54`);
    - `recordAudit`/`userNow` are statements only;
    - `builtinBlockIds` is in-memory.
    So there are no non-statement awaits, and `SESHATLAS_TX_STRICT=1` (`apps/server/vitest.config.ts:10`) would catch one.
  - The only other writer of `user_prompts` is the mirror import's insert into a new account (`mirror/import.ts:866`).
- **Fixer point 6, P7:** every statement moved into a transaction filters by the caller or the target the route authorises: the session by its own token hash, `users` by the account id, attachments by `uid(req)`, `user_prompts` by `uid(req)`.
- **Guards:**
  - `node scripts/check-user-scope.mjs`: 303 statements;
  - `check-async-misuse.mjs`: ok, 0 escapes;
  - `check-sql-portability.mjs`: ok.
  - All new SQL is builder code.
  - Where each piece of evidence ran:
    - these guards ran over the clone's working tree, which held another agent's uncommitted edits in `settings/` and `llm/`;
    - the red spot-checks, the 29-test HEAD run and the S1 proof all ran in the clean `copy/` (`git archive HEAD`).
- **Mutation anchors (`scripts/mutation-user-scope.mjs`):** `attachment-by-id` still matches once (grep). No anchor lies in a changed line of `auth/`, `people/` or `packs/`.
  - Side remark: the in-transaction reading check (`attachments/routes.ts:119-121`) is an inline copy of `ownReading`. The `reading-by-id` mutation therefore does not reach it, but the early `ownReading` at :82 still guards the route.
- **The rest:** `mcp/**` and `mcp/architecture.test.ts` are untouched. No existing test was weakened: only the `m11-claims` test files changed, and the only removed lines are import lines.

## Test strength

- **Spot-check 1, attachments:** I reverted `attachments/routes.ts` and `files.ts` to e06d6fe in `copy/` and ran `attachments/m11-claims.test.ts`.
  - Result: 6 failed, 1 passed, exactly as the fixer's notes say. The one that passes is the reencode-arithmetic guard.
  - Failures:
    - `expected 201 to be '413 QUOTA_EXCEEDED'` (×2);
    - `expected [ 201, 201, 201, 201, 201, 201 ] to have a length of 1 but got 6`;
    - `expected 201 to be '404 NOT_FOUND'` (×3).
- **Spot-check 2, auth:** I reverted `auth/{routes,session,invites,reset}.ts` to e06d6fe in `copy/` and ran `auth/m11-claims.test.ts`.
  - Result: 9 of 9 failed, including the two `afterNextTx` accept-session tests (`expected [ {…} ] to have a length of +0 but got 1`).
- **HEAD:** `auth`, `people`, `attachments` and `packs` `m11-claims` tests: 4 files, 29 passed.
- **Hooks:** every hook asserts that it fired (`held.g.fired`, `fired.yes`, `expect(fired)` inside `before`).
  - The one-shot `db.tx` spies land on the intended transaction; I checked that no earlier `db.tx` sits in those request paths.
  - The tests assert state as well as status: rows, audit counts, sessions, files on disk.

## Could not check

- PostgreSQL itself: no database here. Each fix rests on contract 4.1 (one `db.tx` is atomic in one process).
- Cross-process interleavings (Tier 3):
  - `seshatctl users` beside a running server;
  - the mirror import's unlocked attachment writes against the upload cleanup.
- The web client's handling of `STEP_UP_REQUIRED` after it already sent a passphrase (N2), and e2e.
- `scripts/mutation-user-scope.mjs` was not run, because it rewrites production files; I grepped the anchors instead. `packages/cli/src/users.test.ts` was not run.
