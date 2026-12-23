# T2-D: auth, people and account claim flows (M11 Tier 2)

Fixer T2-D (Opus), 2026-12-09, clone branch `m11-t2`. Paths under `apps/server/src`. Line numbers are the code after the fixes.
Tests: `auth/m11-claims.test.ts` (new, 9 tests) and `people/m11-claims.test.ts` (extended, 4 new tests, 8 in all). Hooks: a one-shot gate
around the exported `hashPassphrase` / `verifyPassphrase` (outside the argon2 semaphore, so a held request keeps no slot), the existing
step-up hold, and a one-shot `vi.spyOn(db, 'tx')` that runs the competing request just before (or just after) the next transaction.
Every test asserts its hook fired. All tests are portable (facade only, no `sqlite-only` marker).

## R12 / H-H1-09: passphrase change against a reset or a second change
- R/W before: `auth/routes.ts` R user row, argon2 verify, argon2 hash, `reqNow`, then six unconditional statements (UPDATE hash, `revokeOtherSessions`,
  `endSession`, `startSession`, audit INSERT), no transaction.
- Verdict: racy (pre-M11, two argon2 awaits). Proved.
- Test `R12: a passphrase change still in flight when the account is reset is refused, and the reset holds`: red on the old code,
  `AssertionError: expected 200 to be 401`. Asserts 401 UNAUTHENTICATED, one session left (the owner's), owner logged in, intruder out, one
  `account.reset`, no `session.passphrase_change`, the reset passphrase logs in, the intruder's does not.
- Guard test `R12 guard: a change whose verified passphrase was replaced meanwhile fails like a wrong passphrase` (a direct hash write in the hold):
  run against the old `routes.ts`, `expected 200 to be 401`; green now. This branch is not reachable in one process (every hash writer revokes
  every session in the same transaction, so the session check answers first); it is a guard for a writer in another process.
- Fix `auth/routes.ts:232-267`: one `app.db.tx`: the request's own session row must exist, else UNAUTHENTICATED (what dispatch answers in serial
  order once a reset, disable or other change deleted it); `UPDATE ... WHERE id = ? AND passphrase_hash = <verified>`, `changes !== 1` gives AUTH_FAILED;
  then `revokeOtherSessions`, `endSession`, `startSession` and the audit row, all on `tx`. Argon2 stays outside. `auth/session.ts`: `startSession`,
  `endSession` and `revokeOtherSessions` take an optional `db: Exec = req.app.db` (no caller had to change).
- Throttle: `succeed` stays after the verify (unchanged). Neither placement reproduces serial reset-first exactly (there dispatch refuses before
  the throttle is touched); this one matches serial change-first (bucket cleared after a correct verify).

## R4 and R8 / H-H1-07: invite and reset accept against a maker who loses authority
- R/W before: `openLink` (R link, R maker, MU.6b test) -> argon2 hash -> tx `claimLink` (used/revoked/expiry only) -> insert account / set passphrase.
- Verdict: racy (pre-M11, argon2). Proved for both routes.
- Tests `R4: an invitation whose maker is disabled|demoted while the invitee's passphrase hashes is refused` and
  `R8: a reset link whose maker is disabled while the new passphrase hashes is refused`: red, `expected 201 to be 404` (both R4) and
  `expected 200 to be 404` (R8). Assert 404 INVITE_INVALID, no account, link unused, no `invite.accepted` / `account.reset`, the target's
  sessions untouched, the old passphrase still logs in.
- Fix `auth/invites.ts:78-85`: the rule is one helper `makerHolds(db, row)` (maker exists, `role = 'admin'`, `status = 'active'`); `openLink` (:74)
  uses it, and `claimLink` (:99) calls it first, in the accept transaction of both routes. Refusal: `claimLink` returns false, the callers throw
  INVITE_INVALID (the dead-link answer), the transaction rolls back, the throttle keeps the attempt as for any dead link.
- Deleted maker: `invites.created_by` has no cascade; `purgeAccount` deletes the maker's links in its transaction (`people/purge.ts:153-156`), so the
  claim finds nothing; a dangling id is refused by `makerHolds` (undefined maker).

## R11 / H-H1-08: login against a concurrent passphrase change, reset or disable
- R/W before: `loginAccounts` (hash, status) -> argon2 verify -> `throttle.succeed` -> UPDATE `last_login_ms` -> `endSession` -> `startSession`.
- Verdict: racy (pre-M11, argon2). Proved for a change and for a disable.
- Tests `R11: a login verified against the old passphrase while the account changes the passphrase|is disabled opens no session`: red,
  `expected 200 to be 401` (both). Assert 401 AUTH_FAILED, the intruder logged out (also after a re-enable), only the owner's session left.
- Fix `auth/routes.ts:193-214`: after the verify, one `app.db.tx` re-reads `passphrase_hash` and `status`; only while both are the ones verified
  does it write `last_login_ms`, end the old session and start the new one. Otherwise the same `log.warn('login failed')` and AUTH_FAILED as a wrong
  passphrase. `throttle.succeed` moved after the transaction, so a refused login keeps its counted attempt (as serial change-first gives).
- Deviations, all harmless: (a) the hash comparison sees the salt, so a reset or change TO THE SAME passphrase during the verify refuses a login that
  serial order would accept; a retry works. (b) A disable during the verify counts the attempt on `acct:<id>`, where serial disable-first counts it
  on `name:<given>` and the global counter. (c) The race path costs one extra transaction (one indexed read) after the verify; negligible beside
  argon2's jitter. Giving every failed login a transaction to equalise it would queue brute-force attempts on the write gate, so it was not done.
- Other `startSession` callers: setup (`auth/routes.ts:165`) is not reachable (no other session or administrator exists for the new account; the
  CLI is cross-process, Tier 3). Passphrase change: inside its transaction (R12). Invite accept and reset accept: see the next section.

## Invite and reset accept: the session started after the claiming transaction
- R/W before: tx (create account / reset and `revokeAccess`) commits -> `endSession` -> `startSession` outside it. A disable landing in between
  (SQLite: same tick only; PostgreSQL: any await) left a session that came alive again at the next enable.
- Tests `invite accept: an account disabled as soon as it exists keeps no session from the accept` and
  `reset accept: an account disabled right after the reset commits keeps no session from it` (hook: run the disable right after the real
  transaction resolves): red, `expected [ { ...(7) } ] to have a length of +0 but got 1` (both).
- Fix `auth/invites.ts:215-217`, `auth/reset.ts:85-87`: `endSession(req, tx)` and `startSession(req, id, tx)` run at the end of the existing
  transaction (after `revokeAccess` in the reset, so the comment there stays true). Answers unchanged (201 / 200).

## F6 / H-H1-15: PATCH /api/people/:id decides the step-up on a stale role
- R/W before: R `before` -> step-up only if `body.role !== before.role` -> tx re-reads `u` and applies `body.role` to `u`.
- Verdict: racy, conversion-opened (statements only between; SQLite needs the hook, PostgreSQL any await).
- Test `H-H1-15: a role change that becomes one only after the first read still asks for the step-up` (Bea promotes Tia just before Ada's
  transaction; Ada's body `{ role: 'member', status: 'disabled' }` carries no passphrase): red, `expected 200 to be 403`. Asserts 403
  STEP_UP_REQUIRED, Tia still an active admin, one `account.role_changed`, no `account.disabled`.
- Fix `people/routes.ts:135-142`: `steppedUp` remembers whether the step-up ran; inside the tx, first after `notFound`, a role change that was not
  stepped up throws STEP_UP_REQUIRED (before the last-admin and room checks, the serial order of answers).
- Deviation: a body that carried a correct passphrase but was not stepped up (the role was equal at the first read) now gets STEP_UP_REQUIRED, where
  serial order would have run the step-up and succeeded. Argon2 cannot run inside the transaction; the client asks again.

## F7 / H-H1-11: reset link issued for a target that changed during the step-up
- Verdict: racy (pre-M11, argon2 in the step-up).
- Test `H-H1-11: no reset link is issued for an account disabled while the admin steps up`: red, `expected 201 to be 422`. Asserts 422
  VALIDATION_FAILED, no reset row for the target, no `account.reset_issued`.
- Fix `people/routes.ts:176-189`: the target check is one local function `resettable(db)`, run before the step-up and again as the first statement of
  the issuing transaction (VALIDATION_FAILED for disabled or self, NOT_FOUND for a removed account; before, a removed account gave a 500 from the audit FK).
  Throttle: the step-up's `succeed` already ran (serial disable-first never reaches it).

## F8 / H-H1-12 and H-H1-16: the CLI decides on a stale row
- Verdict: racy (reset: argon2 between read and tx; enable: cross-process only, or the hook).
- Tests `H-H1-12: an operator reset with --make-admin promotes an account demoted after it was read`: red, `expected { promoted: false } to deeply
  equal { promoted: true }`; `H-H1-16: an operator enable of an account the web enabled after it was read writes nothing more`: red,
  `expected [ Array(2) ] to have a length of 1 but got 2` (a duplicate `account.enabled`).
- Fix `people/cli.ts:45-49` helper `again(tx, a, username)` (re-reads by id, `no account named ...` when gone); `enableAccount` decides on its status
  (:92), `resetAccount` decides `promote` and the audit's `from` on its role and returns it from the tx (:120), `disableAccount` calls it first (:72)
  so a removed account answers like `named` instead of a foreign-key error. `packages/cli/src/users.ts` only calls these functions: no change.

## R1 S1: the acting administrator loses the right during their own step-up (orchestrator order after review R1)
- R/W before: dispatch reads the caller's session, role and status (`http/dispatch.ts:88-93`) -> argon2 step-up -> the transaction re-checks the
  target (F6, F7) but never the caller. Routes: `PATCH /api/people/:id`, `POST /api/people/:id/reset-link`, `POST /api/people/invites`,
  `DELETE /api/people/:id` (purge).
- Verdict: racy (pre-M11, argon2). Proved (R1's proof was the seed).
- Tests (`people/m11-claims.test.ts`, the step-up hold; each asserts the hold fired): `R1 S1: an administrator demoted|disabled|reset during their own
  step-up does not change a role`, `... demoted during their step-up issues no reset link and leaves the open one alone`, `... disabled during their
  step-up creates no invitation`, `... demoted during their step-up removes no account`. Red on the old code: `expected [ 200, undefined ] to deeply
  equal [ 403, 'ADMIN_ONLY' ]`, the same with 401 UNAUTHENTICATED, and `[ 201, undefined ]` for the reset link and the invitation. They also assert
  the target keeps its role, the other admin's open reset link stays open with one `account.reset_issued`, no invitation row by the caller (so
  nothing dead is counted among the open invitations), the disabled account is not removed.
- Fix: `people/step-up.ts:29-46` `assertStillAdmin(db, session)` re-runs dispatch's own check (the session row joined with its account, by the
  caller's token hash): no row or not active gives UNAUTHENTICATED, not admin gives ADMIN_ONLY. It is the first statement of the transactions at
  `people/routes.ts:58` (invite create), `:139` (PATCH), `:191` (reset link), and of `purgeAccount` (`people/purge.ts:81`) when the new option
  `caller` is given, which only the admin route passes (`people/routes.ts:230`); `DELETE /api/me` and the CLI are unchanged.
- Deviation from the order: the order said `accountById(tx, uid(req))`; the session join is a superset (the same row plus the session), so a caller
  whose own account was reset during the step-up (sessions revoked, still an active admin) also gets dispatch's 401. Tested (the `reset` case).
- Test change: the file's `vi.mock('./step-up.js')` now spreads the real module (it returned only `stepUp`, so the new export was missing).
- Existing tests changed (my area, they pinned the overlap answer): `auth/mu6-accounts.test.ts` T5 `two administrators demote each other` now
  expects [200, 403 ADMIN_ONLY] (was [200, 409 LAST_ADMIN]) and `two administrators disable each other` [200, 401] (was [200, 409]). Serial order
  refuses the loser at dispatch with exactly these answers; the invariant the tests guard (exactly one administrator stays) is unchanged and
  still asserted. Stable in three runs. LAST_ADMIN itself stays covered (H-H1-01, H-H1-03 and the other T5 cases).
- Throttle: the step-up's `succeed` already ran; serial order (dispatch refuses first) never touches it. Same cosmetic residual as R12 and F7.

## Cookie before COMMIT
- R1 proved that an error response carries no Set-Cookie (the dispatcher answers errors with a fresh Response), so a failed COMMIT after
  `startSession` leaves the browser's old cookie and its rolled-back session row as they were. No behaviour change on the failure path.

## Green runs
- `vitest run --project server --maxWorkers=2 apps/server/src/auth apps/server/src/people`: 23 files, 314 tests passed (after the last change).
- `apps/server/src/people apps/server/src/account packages/cli/src/users.test.ts`: 11 files, 126 passed (after F8).
- After S1: `apps/server/src/people apps/server/src/account` plus cross-user `admin-attacker` and `mu6-attacks`: 12 files, 305 passed.
- Cross-user `admin-attacker`, `oauth-matrix`, `mu6-attacks` after the accept change: 185 passed. No other test hooks `db.tx` on these routes.
- After S1: `apps/server/src/auth` plus cross-user `matrix` and `canaries`: 17 files, 401 tests, 2 red in `auth/mu6-accounts.test.ts` (above),
  then 24 of 24 in that file after the change. No other test mocks `step-up.js`.
- Biome (my files), `check-async-misuse`, `check-db-access`, `check-user-scope`, `check-sql-portability`, server `tsc --noEmit`: green after each commit.
- `scripts/mutation-user-scope.mjs`: no anchor in the files I changed (`sessions-list` is in `auth/sessions.ts`, untouched). P10 not touched.

## Found, not fixed
- Cross-process (Tier 3): the maker check and every guard above are atomic in one process; on PostgreSQL READ COMMITTED a `seshatctl users` in another
  process can still interleave (review-D note on advisory locks).
- The login throttle key for a disable during the verify differs from serial order (R11 deviation b); fixing it needs a throttle API change.

## Not checked
- PostgreSQL itself: no `SESHATLAS_TEST_DATABASE_URL` here; every fix rests on contract 4.1 (one `db.tx` is atomic in one process on both backends).
- The whole suite, `corepack pnpm check`, e2e, the web client. `scripts/mutation-user-scope.mjs` was not run.

## Files changed
`apps/server/src/auth/{routes,session,invites,reset,m11-claims.test}.ts`, `apps/server/src/people/{routes,cli,purge,step-up,m11-claims.test}.ts`, this file.

## Commits
b90b774 (R12), ea3b5fe (R4, R8), b0d9686 (R11), 2567fa0 (F6), 923ec7e (F7), 0af212a (F8), 868c870 (accept sessions), eb86603 (notes),
6f87c36 (R1 S1), and the commit of this update.
