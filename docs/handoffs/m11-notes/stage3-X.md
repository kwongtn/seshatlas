# Stage 3, fixer X: last-admin flows and the purge transaction (clone branch m11-integ)

Commit: `78394c0` fix(server): the last-admin check, the disabled precondition and the photo read run inside the purge transaction.
Base: 542ed6a. Line numbers before the fix are from the clone at 542ed6a.

## Shared fix (all flows below)
`apps/server/src/people/purge.ts` `purgeAccount`: before the fix, the code read the account at :75 (`app.db.row`) and the attachment
files at :78-87 (`app.db.rows`), both outside the transaction at :90. Each caller ran `assertNotLastAdmin(app.db, ...)` before calling it.
After the fix, the first statements inside `app.db.tx` (purge.ts:80-96) are, in order:
1. the account read (NOT_FOUND),
2. `o.requireDisabled && status !== 'disabled'`, which throws VALIDATION_FAILED with the route's own detail text,
3. `assertNotLastAdmin(tx, userId)`,
4. the files read.

The tx returns `{ account, files, purged }`. The folder, the file removal, the mirror removal and the checkpoint run after the tx, as before.
The AppError thrown in the body comes out unchanged (contract 4.1 rule 7), so the HTTP answers stay 409 LAST_ADMIN and 422
VALIDATION_FAILED. Nothing is written before the checks, so a refusal leaves no WAL frames, and the existing digest test stays green.

I removed the three outside `assertNotLastAdmin(app.db, ...)` calls instead of keeping them as an "early refusal". Between each of
them and `purgeAccount` nothing has a side effect (the stepUp and the typed confirm come before them), and the in-tx check is the
first thing `purgeAccount` does. The same error therefore comes at the same point, and the outside call would only duplicate it.
The false comment at account/routes.ts:24 went with it. The route's outside `status !== 'disabled'` check (people/routes.ts:210) stays,
so an active target is refused before the passphrase is asked.

## H-H1-01 `DELETE /api/me` (account/routes.ts)
- R/W sequence before the fix:
  - account/routes.ts:18 R username
  - :23 stepUp (argon2)
  - :24 `assertNotLastAdmin(app.db)`: R role/status (auth/accounts.ts:125), R count of other active admins (:131)
  - :25 purgeAccount: R account (purge.ts:75), R files (:80), then the tx (:90) writes. The tx never re-checked.
- Verdict: RACY. Two last admins whose step-ups end in one tick interleave statement by statement (on SQLite only in one tick; on
  PostgreSQL any await is enough). Both see "one other admin", both purge, and zero admins are left.
- Test: `people/m11-claims.test.ts` "H-H1-01: the last two administrators delete themselves at once". `vi.mock('./step-up.js')`
  wraps the real stepUp with a barrier, and both requests resume in one tick.
  Red: `AssertionError: expected [ 200, 200 ] to deeply equal [ 200, 409 ]`.
- Fix: account/routes.ts:23 `await purgeAccount(app, id); // refuses LAST_ADMIN inside its transaction`. The outside check and
  the false comment are gone. Green.

## H-H1-02 + H-H1-10 `DELETE /api/people/:id` (people/routes.ts)
- R/W sequence before the fix:
  - people/routes.ts:208 R target
  - :210 `status !== 'disabled'`
  - :214 confirm
  - :216 stepUp (argon2)
  - :217 `assertNotLastAdmin(app.db)`
  - :218 purgeAccount, as above. Its tx never re-read the status.
- Verdict: RACY.
  - H-H1-10 is pre-existing (argon2 sits between :210 and :218). It is now reachable without any tick trick: an admin re-enables
    the target during the step-up, and the target is purged while active.
  - H-H1-02's last-admin hole needs that re-enable, because the guard bites only on an active target.
  - Once `requireDisabled` is checked inside the purge tx, the self-demote variant (DELETE T against X demoting itself) cannot
    happen. A target that is still disabled makes `assertNotLastAdmin` return early, and a re-enabled one is refused first.
- Test: "H-H1-10/-02: an account re-enabled while its removal waits on the step-up is not removed". DELETE is held in stepUp, a
  status-only PATCH re-enables Tia (it asks no step-up), then the barrier opens. This order is deterministic, not a race of
  microtask hops. Red: `AssertionError: expected 200 to be 422`, and Tia was purged while active.
- Fix: people/routes.ts:217-218 `purgeAccount(app, target.id, { by: uid(req), requireDisabled: true })`, with a one-line comment.
  The outside last-admin call is gone. Green: 422 VALIDATION_FAILED, and Tia is still there and active.

## H-H1-03 `seshatctl users delete` (people/cli.ts `deleteAccount`)
- R/W sequence before the fix:
  - cli.ts:135 R `named`
  - :136 confirm
  - :137 `assertNotLastAdmin(app.db)`
  - :138 purgeAccount, as above.
- Verdict: RACY. In process this needs one tick. Across processes (the CLI beside a running server, packages/cli/src/users.ts does
  not refuse) the race was real on SQLite before M11 too.
- Test: "H-H1-03: two operator deletes of the last two administrators at once". `Promise.allSettled` of two `deleteAccount` calls
  on one ctx. Red: `expected [ 'fulfilled', 'fulfilled' ] to deeply equal [ 'fulfilled', 'rejected' ]`.
- Fix: cli.ts:137 `await purgeAccount(app, a.id); // refuses LAST_ADMIN inside its transaction`. Green.
- Cross-process on SQLite: covered once the check is in the tx. `BEGIN IMMEDIATE` takes the write lock, so the in-tx count reads the
  latest committed state (WAL) and the two transactions serialise across processes.
  - Not tested: two `openSqliteDb` handles in one process do not interleave cleanly. better-sqlite3 is synchronous with
    `busy_timeout = 5000` (db/sqlite.ts:172), so the second handle's BEGIN IMMEDIATE blocks the only thread for 5 s and then
    fails SQLITE_BUSY instead of waiting. A real test needs a child process, which is not cheap.
- **PostgreSQL across processes: NOT fixed here, and not mine.** Under READ COMMITTED, two processes each see the other's
  admin row as still active (the uncommitted delete is invisible), so both pass and both delete. This belongs to the boot wiring
  (the CLI takes the server lock), or needs `SELECT ... FOR UPDATE` on the admin rows. Lead: route it there.

## H-H1-04 purge reads outside its transaction (people/purge.ts)
- R/W sequence before the fix:
  - purge.ts:80 R files (sha, ext), outside the tx
  - :90 tx; :103 `attachments: files.size`; :141 DELETE attachments of the user
  - :163 `removeUnreferencedFiles(files)`, which looks only at the stale list
- Verdict: RACY, opened by the conversion. On SQLite it needs one tick; on PostgreSQL any await. An upload that commits between
  :80 and :90 has its row deleted, but its file stays on disk with nothing naming it.
- Test: "H-H1-04: a photo uploaded just before the purge transaction is removed with the account". A one-shot
  `vi.spyOn(s.ctx.db, 'tx')` runs a real HTTP upload by the account, then calls the real tx. It fires at the purge's own `db.tx`, so
  before the fix the upload lands after the files read.
  - Red: `expected +0 to be 1` (the count), and the file
    `1e/1e87516f...140b.webp` stays in `attachments/`. Both were seen with `expect.soft`.
- Fix: the files read is now the 4th statement inside the tx (purge.ts:86-96) and is returned with the counts. Green.

## Other callers checked
- `purgeAccount`: account/routes.ts, people/routes.ts and people/cli.ts (above). Tests that call it directly:
  - `people/purge-mirror.test.ts:43` purged Ada, the only admin, and is now refused LAST_ADMIN. Precondition fix (my path): a
    second admin Cy is added in `beforeAll`. Nothing was weakened.
  - `account/mu6-purge-completeness.test.ts`: Cy is an admin, so it is green.
  - `mirror/mu6-usernames.test.ts` and `entities/transfer/import-xuser.test.ts` (not my paths) purge members and are green.
- `assertNotLastAdmin`: the in-tx callers people/routes.ts:142 (PATCH) and people/cli.ts:63 (disable) are unchanged.

## Green runs
- `vitest run --project server --maxWorkers=2` on: `apps/server/src/people`, `apps/server/src/account`, `auth/accounts.test.ts`,
  `auth/mu6-accounts.test.ts`, `mirror/mu6-usernames.test.ts`, `entities/transfer/import-xuser.test.ts`.
  Result: **14 files, 180 tests passed**.
- After a lint fix: `m11-claims.test.ts` and `purge-mirror.test.ts` gave 2 files, 6 tests passed.
- `packages/cli/src/users.test.ts` (seshatctl users as a real process, incl. delete): 1 file, 4 tests passed (run after the commit).
- Note: the 180-test run was before Biome's formatting of purge.ts and the test's lint fix; only the 6-test run (and the CLI run) are after.
- Biome on my 6 files is clean. check-async-misuse, check-db-access and check-user-scope are ok.
- `tsc --noEmit`: the only error is `src/mcp/m11-claims.test.ts` (another agent's file, mid-edit). None of mine.
- `scripts/mutation-user-scope.mjs`: it has no anchors in people/ or account/, so nothing moved.

## Interaction with R4, R8, R11, R12 (not fixed, next tier)
- R4 and R8 (invite and reset maker authority): no new interaction. The purge still deletes the maker's links inside its tx. A
  concurrent `claimLink` is one conditional UPDATE, so after the purge it matches no row.
- R11 and R12 (login vs passphrase change, passphrase change vs reset): untouched. A login whose session INSERT lands after a purge
  still meets the FK error (500), as before; that is part of F4/H-H1-08.

## Found, not fixed
- F6 = c3 H-H1-15 (LOW, report only): `PATCH /api/people/:id` decides the step-up on `before.role` (people/routes.ts:132-134),
  outside the tx. A role change by another admin in that gap lets a role change through without the passphrase.
  Suggested: inside the tx, `if (body.role !== undefined && body.role !== u.role && !steppedUp) throw STEP_UP_REQUIRED`.
- PostgreSQL across processes for the last-admin guard (see H-H1-03).

## Files changed
- apps/server/src/people/purge.ts
- apps/server/src/people/routes.ts
- apps/server/src/people/cli.ts
- apps/server/src/account/routes.ts
- apps/server/src/people/m11-claims.test.ts (new)
- apps/server/src/people/purge-mirror.test.ts (precondition: a second admin)
