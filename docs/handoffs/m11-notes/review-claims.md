# R-claims: atomicity review of the claim flows in the converted M11.0 code

Reviewer: independent claim-flow reviewer (read-only), 2026-12-09. Code: scratch clone
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-integ` (HEAD 542ed6a). Lines below are the
converted code's, paths under `apps/server/src`. Nothing in any tree was changed.

## How reachability was judged (read once)

- **SQLite as converted:** an awaited statement resolves in the microtask queue (`db/mutex.ts` Gate fast path, no
  `setImmediate` on the statement path; contract 4.4), and a `db.tx` body may await statements only (strict mode). So a
  check and a write separated only by statements cannot be split by another HTTP request (each request is its own
  macrotask); only two requests started in the same tick (`Promise.all`) can. A window is real on SQLite only when real I/O
  sits between check and write: argon2 (`hashPassphrase`, `verifyPassphrase`), sharp (`reencode`), `fs`, a file lock.
- **PostgreSQL:** every statement is I/O, so every `await` between check and write is a window. One connection is busy at a
  time and `db.tx` holds the root gate for its whole body (m11-status row B), so a check and a write inside ONE `db.tx` are
  atomic within the process on both backends. Across processes: the server holds an advisory lock (cooperative, m11-status
  row P); `seshatctl users` does NOT refuse while a server runs (`packages/cli/src/users.ts:2`, "Stop the server first, or
  restart it afterwards"), so CLI stale reads are cross-process (on SQLite `BEGIN IMMEDIATE` still serialises the
  transactions themselves).
- **Severity test used for every verdict:** does the stale decision outlive the request? A check that only lets one request
  that was already in flight finish with the identity it started with is SOUND (in-flight semantics, as before M11). A
  durable credential, account or over-cap row created after a revocation or past a limit is RACY.

## Table

Known flows (H-H1-01/02/03, H-H2-01, H-H2-02, H-H3-01, H-H5-01, H-H5-02) are not counted; see "Pitfalls for the fixers".

| # | Flow | Verdict | Severity | Exists on | Certainty |
|---|---|---|---|---|---|
| 1 | Setup claim `POST /api/setup` (`auth/routes.ts:159`, `createUser` :71) | SOUND | - | - | read from code |
| 2 | Invite issue `POST /api/people/invites` (`people/routes.ts:50`; `issueLink`, `assertRoom`, `assertInviteSlot`) | SOUND | - | - | read from code |
| 3 | Invite single use: `claimLink` (`auth/invites.ts:86`) | SOUND | - | - | read from code |
| 4 | Invite accept: maker authority (`acceptInvite` :159 with `openLink` :60) | RACY | authorization (MU.6b link outlives a demoted/disabled maker); worst case an admin account | SQLite and PG; pre-M11 (argon2) | **proved** (scratch test, see end) |
| 5 | Invite accept: max users and username (`acceptInvite` :172-177) | SOUND | - | - | read from code |
| 6 | Reset issue `issueReset` (`auth/reset.ts:25`, only caller `people/routes.ts:179`) | SOUND | - | - | read from code |
| 7 | Reset accept: single use and target active (`acceptReset` :52, tx :67-85) | SOUND | - | - | read from code |
| 8 | Reset accept: maker authority (`acceptReset` :55, `openLink`) | RACY | authorization: a demoted/disabled admin's reset link still takes the account over | SQLite and PG; pre-M11 (argon2) | read from code |
| 9 | Max users: `assertRoom` / `assertInviteSlot`, every caller | SOUND | - (CLI `enableAccount` stale `a.status`: wrong refusal or duplicate audit, harmless) | - | read from code |
| 10 | Sessions: `readSession` (`auth/session.ts:39`) | SOUND | - | - | read from code |
| 11 | Login `POST /api/login` (`auth/routes.ts:170`) vs a concurrent passphrase change or reset | RACY | revocation bypass: a session from the OLD passphrase survives `revokeOtherSessions`/`revokeAccess` | SQLite and PG; pre-M11 (argon2) | **proved** (scratch test, see end) |
| 12 | Passphrase change `POST /api/session/passphrase` (`auth/routes.ts:203`) vs a reset link | RACY | revocation bypass: the intruder's passphrase replaces the reset one, the owner is logged out, the intruder keeps a session | SQLite and PG; pre-M11 (argon2) | **proved** (scratch test, see end) |
| 13 | Logout `endSession` (`auth/session.ts:111`) | SOUND | - | - | read from code |
| 14 | Step-up `stepUp` (`people/step-up.ts:12`) | SOUND | - (in-flight only) | - | read from code |
| 15 | Auth-code redemption `exchangeCode` (`oauth/store.ts:390`) | SOUND | - (sweep can turn an hour-dead code into a `code_reuse` audit row: harmless) | - | read from code |
| 16 | `createRequest` (:63) | SOUND | - | - | read from code |
| 17 | `claimRequest` (:96) | SOUND | - | - | read from code |
| 18 | `releaseRequest` (:118) | SOUND | - | - | read from code |
| 19 | `approveRequest` (:189) | SOUND | - | - | read from code |
| 20 | `denyRequest` (:278) | SOUND | - | - | read from code |
| 21 | `revokeToken` (:550) | SOUND | - | - | read from code |
| 22 | `verifyBearer` (:617) | SOUND | - (in-flight only; `last_used_ms` stamp may step back by ms) | - | read from code |
| 23 | `revokeGrant` (:339) | SOUND | - | - | read from code |
| 24 | `revokeClientTokens` (:358) | SOUND | - | - | read from code |
| 25 | `noteRequested` (`oauth/permissions.ts:44`) | SOUND | - | - | read from code |
| 26 | `sweepClients` (`oauth/clients.ts:94`) | SOUND | - | - | read from code |
| 27 | Attachment quota (`attachments/routes.ts:72`, `assertQuota` `attachments/files.ts:85`) | RACY | cap overshoot: N uploads in flight overrun by up to N-1 photos (the code's own shortcut says "one") | SQLite and PG; pre-M11 (sharp, fs) | read from code |
| 28 | Pseudonym counter `allocatePseudonym` (`entities/store.ts:340`) | SOUND | - | - | read from code |
| 29 | Other max()+1 counters: `writeRevision` (`rectify/store.ts:260`), reading revision (`readings/store.ts:618-622`) | SOUND | - | - | read from code |
| 30 | Pending interpretation accept / reject (`mcp/queue.ts:159`, :214) | SOUND | - (an interpretation trashed mid-flight can still be accepted: in-flight, harmless) | - | read from code |
| 31 | Rectify derive quotas, fix 5a (`rectify/derive.ts:352`) | SOUND (fix holds) | residual PG-only off-by-one on the daily cap, see pitfalls (H-H5-02) | PG only | read from code |

Counts over the 31 non-known flows: **SOUND 26, RACY 5, CANNOT TELL 0.** All five RACY flows pre-date M11 (an argon2, sharp or
fs await already sat inside the window); none is reachable only on PostgreSQL. The conversion widened none of them in a way
that matters (it adds statement awaits next to the real I/O).

## Why the SOUND ones are sound (one line each)

1. Setup: `hasPassphrase(tx)` (`auth/routes.ts:86`) is inside the same `db.tx` (:85-153) as the insert/update of the admin;
   the pre-check at :160 is advisory; argon2 (:83) runs before the tx. A second claimer gets `SETUP_ALREADY_DONE` and no session.
   `req.app.setupCode = null` (:163) is after the tx but the tx is the claim.
2. Invite issue: `assertRoom` (:57), `assertInviteSlot` (:58), `issueLink` (:59) and the audit are in one `db.tx` (:56-75);
   :54 is an advisory pre-check; stepUp (argon2, :55) runs before the tx.
3. `claimLink`: one `UPDATE invites ... WHERE id AND used_at IS NULL AND revoked_at IS NULL AND expires_ms > now`,
   `changes === 1` (`auth/invites.ts:95-108`).
5. `acceptInvite` tx (:172-208): `claimLink` (:175), `checkUsername(tx)` (:176, backed by the unique username index),
   `assertRoom(app, tx, row.id)` (:177), then the inserts. The outside calls at :165-166 are advisory.
6. `issueReset` reads open links (:33), revokes this account's (:40), inserts the new one (:41) - all on the `tx` its only
   caller passes (`people/routes.ts:179`). The route's "target active, not self" check (:171-176) is outside, but a link
   issued for an account disabled meanwhile is refused at use (`acceptReset` re-checks `active(tx)` at `reset.ts:70`).
7. `acceptReset` tx (:67-85): `active(tx)` and `claimLink` (:70), then the passphrase update and `revokeAccess` (:78).
   `startSession` after the tx (:88): a session minted for an account disabled meanwhile is refused by `readSession`.
9. Max users: every check that matters runs inside the writing `db.tx` - `people/routes.ts:57` (invite), :143 (enable),
   `auth/invites.ts:177` (accept), `people/cli.ts:83` (CLI enable), `mirror/import.ts:828` (import `--as`). The calls at
   `people/routes.ts:54`, `auth/invites.ts:166`, `mirror/import.ts:438` are advisory pre-checks. `assertInviteSlot` has one
   caller, in a tx (`people/routes.ts:58`). Every write that makes an account active (`grep "status: 'active'"`: auth/routes.ts:110,
   invites.ts:183, people/cli.ts:87, mirror/import.ts:837) is behind an in-tx check or is setup (no passphrase anywhere yet).
   CLI `enableAccount` uses `a.status` read outside its tx (`people/cli.ts:80-82`, H-H1-16): an account enabled by the web
   in between is counted as active by the CLI's `assertRoom` (a wrong `MAX_USERS_REACHED`) or gets a second
   `account.enabled` audit row. Cross-process only, harmless.
10. `readSession`: R :48 (session joined to user status/role), then W :65 (delete expired) or W :70 (touch) - both keyed by the
    token hash; an UPDATE or DELETE of a row a concurrent logout removed changes 0 rows and cannot recreate it. Status and role
    are re-read on every request. In-flight only.
13. `endSession`: one DELETE by token hash (`auth/session.ts:114-116`).
14. `stepUp`: R :20, argon2 :24, no write. A passphrase changed during the verify lets the old one pass once, for a request
    whose session was valid when it started: in-flight only (the gated writes have their own in-tx checks).
15. `exchangeCode`: the claim is one `UPDATE oauth_codes ... WHERE code_hash AND used_ms IS NULL`, `changes === 1`
    (:404-410); the grant is re-read and its revocation checked inside the issuing tx (:448-453). A replay revokes the grant in
    a tx (:413-430). Oddity, harmless: `sweepClients` deletes codes expired over an hour (`clients.ts:99`); if it runs between
    the read (:397) and the claim, the claim finds no row and the request takes the reuse path (revokes a grant that has no
    tokens, writes an `oauth.code_reuse` audit row) instead of plain `invalid_grant`.
16. `createRequest`: prune, insert and `noteRequested` in one tx (:69-87).
17. `claimRequest`: `UPDATE ... SET user_id WHERE id AND user_id IS NULL` then a read filtered by `user_id = userId`, in a tx
    (:101-114); sound even without the tx.
18. `releaseRequest`: one conditional UPDATE (`id`, `user_id`, `status = 'open'`), `changes === 1` (:125-137).
19. `approveRequest`: one tx (:196-275): client re-read and `assertClientUsable` inside; `decideRequest` is a conditional UPDATE
    (`status='open'`, holder, not expired) with `changes === 1` (:147-171); the bind repeats the owner test in its WHERE
    (:221-228). The route's `request` snapshot (`oauth/api.ts:383`) carries only fields that never change.
20. `denyRequest`: `decideRequest` inside a tx (:283-293).
21. `revokeToken`: read and revoke in one tx (:555-582).
22. `verifyBearer`: four reads then a `last_used_ms` stamp (:655). No claim; every later call re-verifies token, client
    status, account and grant, so a revocation committed during a call affects only that call.
23. `revokeGrant`: two UPDATEs (grant, then its tokens); all three callers run it in a tx (`store.ts:414`, :504, :566). Even
    outside a tx the order (grant first) plus `verifyBearer`'s grant check would hold.
24. `revokeClientTokens`: only caller `oauth/api.ts:276`, inside the revoke tx (:268-286); `verifyBearer` checks client status anyway.
25. `noteRequested` is a read-modify-write of `requested_scopes` (R :50, W :60) - a lost update if two ran outside a tx - but both
    callers pass a tx (`store.ts:86` in `createRequest`'s tx, `permissions.ts:80` in `recordPermissionRequest`'s tx).
26. `sweepClients`: four DELETEs each carrying its own expiry predicate (`clients.ts:98-108`); any interleaving leaves the same
    rows a serial order would (approve re-checks a pending client's expiry inside its tx, `store.ts:206`). Code oddity under 15.
28. `allocatePseudonym`: R :346, loop R `pseudonymTaken` :356, upsert :358-366. Both callers pass a tx:
    `createEntity` (`entities/store.ts:468` tx, :475) and `freshPseudonym` (`entities/transfer/commit.ts:63`) called from
    `writeEntities` (:111) inside the tx at :306. The unique index `entities_pseudonym (user_id, pseudonym_key)` is the backstop.
29. `writeRevision`: max+1 read (:268-271) and insert/update (:280-291) on the caller's tx; callers `rectify/revisions.ts:62`
    and :79 (inside `app.db.tx`), `rectify/adopt.ts:147` (tx), `ensureUpgradeRevision` (takes `tx`). Unique index
    `rectification_case_revisions_case (case_id, revision)`. Reading revision: re-checked inside the tx
    (`readings/store.ts:618-622`: tx :618, re-read :620, REVISION_CONFLICT :621, bump :622), unique `revisions_reading`. Sequence numbers (`seq`) are autoincrement.
    Other increments are SQL-side (`permissions.ts:115`, :194).
30. Accept/reject: the claim is `UPDATE interpretations ... WHERE id AND status = 'pending'`, `changes !== 1` ->
    `INTERPRETATION_NOT_PENDING`, inside the tx with the prediction insert and audit (`mcp/queue.ts:179-203`, :219-237).
    `pendingRow` (:100-119) also checks `deleted_at IS NULL` and the reading not trashed; those are not repeated in the claim,
    so an interpretation or reading trashed mid-flight can still be accepted (it stays in the trash; a purge removes it).
    New with M11 (was synchronous), PG or same tick only, harmless. The stale trailer worry (H-H3-09) does not arise:
    `PATCH /api/interpretations/:id` refuses a body edit on a non-manual interpretation (`llm/routes.ts:265-266`).
31. Derive: `checkQuotas(app, userId, jobs, await usedToday(app, userId))` (:388) evaluates `usedToday` first; `checkQuotas`
    (:143) reads `jobs.running(userId)` synchronously and `jobs.start` (:389) follows in the same synchronous stretch, so the
    per-user concurrency cap and a same-tick double submit hold (z1-review test). Residual under pitfalls.

## RACY details

### R4 / R8. Invite and reset accept: the maker's authority is checked before argon2, never inside the claim

- Sequence (invite): `openLink(app.db)` `auth/invites.ts:162` -> R :66 link row, R :75 maker role/status (:81 refuses a
  demoted or disabled maker, MU.6b) -> `checkUsername` :165 -> `assertRoom` :166 -> **`hashPassphrase` :167 (argon2, real I/O)**
  -> `instanceDoc` :168 -> tx :172: `claimLink` :175 (re-checks used/revoked/expiry, NOT the maker) -> insert user with
  `role: row.role` :179-190.
- Sequence (reset): `openLink` `auth/reset.ts:55` -> `active(app.db)` :65 -> **`hashPassphrase` :66** -> tx :67: `active(tx)`,
  `claimLink` :70 -> passphrase update :72-77 -> `revokeAccess` :78.
- Interleaving: the invitee (or the holder of a reset link) posts accept; `openLink` sees the maker as an active admin; while
  argon2 runs, a second admin disables or demotes the maker (`PATCH /api/people/:id`, `people/routes.ts:129-166`;
  `revokeAccess` `people/revoke.ts:15-37` touches sessions, tokens, grants, calendar link - never `invites`). The accept's tx
  then claims the link: an account with the invite's role (possibly `admin`) is created, or the reset sets a new passphrase,
  from a link that MU.6b says died with the maker's authority.
- Needs only an await between them (argon2), not one tick: reachable on SQLite as converted. Pre-M11: the same argon2 await
  existed (c3 H-H1-07, EXISTING-AWAIT). Window = one argon2 hash.
- Severity: authorization. Highest when the link is an admin invitation or a reset link and the maker is being disabled
  because the account is compromised (the holder can time the accept to the disable).
- Smallest fix: make the maker test part of the claim: either call `openLink(tx, token, kind, nowMs)` again inside the tx
  before `claimLink` (statements only, allowed in a body), or add to `claimLink`'s WHERE an
  `exists(select 1 from users where id = invites.created_by and role = 'admin' and status = 'active')` (one statement, portable).
- Certainty: invite half **proved** on SQLite (below); reset half read from code (same `openLink`, same shape).

### R11. Login against a concurrent passphrase change or reset

- Sequence: `loginAccounts` R `auth/routes.ts:172` (hash and status snapshot) -> **`verifyPassphrase` :188 (argon2)** -> W :195
  `last_login_ms` -> `endSession` :198 -> `startSession` :199 (R role `session.ts:78`, W insert session :90-100).
- Interleaving: the person changes the passphrase (`POST /api/session/passphrase`: W hash :215, `revokeOtherSessions` :221), or
  accepts an admin's reset link (`acceptReset` tx: hash, `revokeAccess`), while someone who knows the OLD passphrase is inside
  login's verify. The verify succeeds against the old hash read at :172; the session row is inserted after the revocation ran,
  so it survives it. `readSession` re-checks status and role, not the passphrase, so the session is live for 30 days.
- Reachable on SQLite (argon2). Pre-M11 (c3 H-H1-08). Severity: revocation bypass (the step a person takes when the passphrase
  leaked does not lock out a login racing it). Window = one argon2 verify.
- Smallest fix: insert the session only if the stored hash is still the one verified: a tx that re-reads
  `users.passphrase_hash` and `status` and compares with `user.passphrase_hash`, then inserts (argon2 stays outside).

### R12. Passphrase change against a reset (or a second change)

- Sequence: R `auth/routes.ts:209` -> **`verifyPassphrase` :210** -> **`hashPassphrase` :213** -> W :215
  `UPDATE users SET passphrase_hash WHERE id` (not conditional on the verified hash) -> `revokeOtherSessions` :221 -> `endSession`
  -> `startSession` :223 -> audit :224.
- Interleaving: an intruder holds a session and the old passphrase and posts a change; meanwhile the owner accepts an admin's
  reset link (`acceptReset` tx: new hash, `revokeAccess` deletes every session including the intruder's). The intruder's request
  resumes: writes ITS hash over the reset one (:215); `revokeOtherSessions` (:221) deletes every session of the account except
  the intruder's own (already dead) token, which includes the owner's fresh post-reset session; `startSession` (:223) gives the
  intruder a new one. End state: the intruder's passphrase stored, the owner logged out and locked out, the intruder logged in.
  The strongest finding of this set: the admin's recovery tool hands the account back to the intruder. Two
  concurrent changes from two sessions of one user leave a session whose holder's passphrase is not the stored one (harmless).
- Reachable on SQLite (two argon2 awaits). Pre-M11 (c3 H-H1-09). Severity: account takeover survives a reset (revocation
  bypass), window = the change request's verify plus hash. **Proved** (below).
- Smallest fix: `UPDATE users SET passphrase_hash = :new WHERE id = :id AND passphrase_hash = :verified` with `changes === 1`
  (AUTH_FAILED otherwise), in a tx that also checks the request's session row still exists before `startSession`.

### R27. Attachment quota

- Sequence: `ownReading` `attachments/routes.ts:74` -> `assertDiskRoom` :76 (statfs) -> **`reencode` :78 (sharp)** ->
  `assertQuota` :83 (R `files.ts:86` user quota, R :91 instance default, R :95 `sum(bytes)`) -> `reqNow` :86 ->
  **`withFileLock` :104 (may wait on another upload of the same bytes) -> `writeAtomic` :105 (fs)** -> `ownReading` :106 ->
  tx :107-111 insert.
- Interleaving: N uploads by one account start while it is just under the limit; each passes `assertQuota` before any insert;
  all N insert. Over by up to N-1 photos of at most `LIMITS.attachment_bytes` each. The code's own shortcut (:82) admits the
  race but says "by one photo": wrong for N > 2.
- Reachable on SQLite (fs). Pre-M11. Severity: soft cap overshoot, bounded by parallel uploads. Documented shortcut: fix only if
  the owner wants a hard limit (then: the `sum` and the insert in the tx at :107, after `writeAtomic`).
- Stale comment, same handler: :106 "nothing yields from here to the insert" is no longer true (`ownReading` and the tx
  `BEGIN` are awaits; on PG real I/O). Consequence is negligible (a reading trashed in that window gets the photo in the trash).

## Pitfalls for the fixers (known flows)

**Last admin (H-H1-01 `DELETE /api/me`, H-H1-02 `DELETE /api/people/:id`, H-H1-03 CLI `deleteAccount`)**
- The comment at `account/routes.ts:24` ("no await between this check and the transaction in purgeAccount") is false now:
  `purgeAccount` awaits two reads (`people/purge.ts:75` account, :80 attachment files) before its tx at :90. Delete the comment.
- Put the guard inside `purgeAccount`'s tx (:90), not at each caller: three callers (`account/routes.ts:25`,
  `people/routes.ts:218`, `people/cli.ts:138`). `assertNotLastAdmin(tx, userId)` throws `AppError('LAST_ADMIN')`, which comes
  out of `db.tx` unchanged (contract 4.1 rule 7), so the HTTP answer stays.
- `DELETE /api/people/:id` also checks `target.status !== 'disabled'` outside (`people/routes.ts:210`, c3 H-H1-10): a target
  re-enabled during the step-up's argon2 (:216) is purged while active. Move that precondition into the same tx (e.g. an
  option of `purgeAccount`), or the last-admin fix leaves the second half open.
- Move the attachment files read (`purge.ts:80`) inside the tx too: an upload committing between it and the tx has its row
  deleted by :141 but its file is not in `files`, so `removeUnreferencedFiles` (:163) never looks at it: the photo of a
  deleted account stays on disk (c3 H-H1-04; T14/T18).
- `PATCH /api/people/:id` (:135-164) and CLI `disableAccount` (`people/cli.ts:62-76`) already check inside their tx: leave them.
- Reachability: within one server the check-to-tx stretch is statements only, so on SQLite H-H1-01/02 need two requests in
  one tick (both last admins deleting themselves); on PG an await suffices. H-H1-03 is different: `seshatctl users` does not
  refuse while a server runs (`packages/cli/src/users.ts:2`), so a CLI `deleteAccount` and a server `DELETE /api/me` are two
  event loops and their check-to-tx windows interleave freely on SQLite too. Moving the guard into `purgeAccount`'s tx fixes
  that case as well, because `BEGIN IMMEDIATE` serialises transactions across processes on SQLite (on PG it rests on the
  advisory lock). A one-tick in-process test still proves the fix shape; it is not the only way to reach the bug.

**Refresh rotation (H-H2-01)**
- The claim (`oauth/store.ts:532-540`) ignores `revoked_ms`, and the grant (:495-498) and account (:500) checks are outside the
  rotation tx. Fix: re-read grant (not revoked) and account (active) inside the tx at :530, or put both in the claim's WHERE
  (`revoked_ms IS NULL` plus `EXISTS` on the grant and user).
- `verifyBearer`'s per-call checks of client status (:640), account (:643) and grant (:646-650) are what make a pair minted
  under a revoked grant useless right away, and the next refresh fails on the revoked grant (:498). Keep them; c3's CRITICAL
  looks overstated: the end state is a token response whose tokens are already dead, plus no reuse audit line.
- A claim that fails because a concurrent retry won must keep going to `reuse()` (revoke the grant): that is RFC 9700
  reuse detection, not a bug; do not turn it into a silent success.
- Anchor: `oauth-request-holder` (`scripts/mutation-user-scope.mjs:87-93`) matches `claimRequest`'s read (`store.ts:112`), not
  this code; a fix here does not move it.

**Client registration cap (H-H2-02)**
- `registerClient` writes through `app.db` (`oauth/clients.ts:212`), not a passed `Exec`. Wrapping `pendingClientTotal`
  (`oauth/routes.ts:289`) and `registerClient` (:296) in one `app.db.tx(async () => ...)` works because a root handle inside a
  body joins the tx by async context (contract 4.1 rule 3); everything they await is a statement (`serverNow`). Keep
  `sweepClients` (:288) and the audit (:299) outside or inside, either is fine; `readLimited` (body I/O) must stay outside.
- On SQLite the check-to-insert stretch is statements only, so a proof test must register N clients in one tick.

**Pending-interpretation cap (H-H3-01, `mcp/tools-readings.ts:470`)**
- P10 (`mcp/architecture.test.ts`): exactly one `.exec(` in `mcp/tools-*.ts`, wrapping the one `.insert(interpretations)`, and
  no `.tx(`/`.update(`/`rawExec(` there. A helper outside the tool files (e.g. in `mcp/queue.ts`) that runs the count (:476-490)
  and the cap check in `app.db.tx` and calls back into the tool's single `exec` keeps P10; the root `ctx.app.db` inside the
  callback joins the tx (rule 3). Keep `liveReading`, `gateReading`, the export lookup and `userNow` outside the tx unless they
  are proved statements-only.
- An `INSERT ... SELECT ... WHERE (count) < 100` changes the slice from `.insert(interpretations)` to the closing paren whose
  fields P10 checks: expect P10 to fail. Do not weaken P10.
- The count uses raw `json_extract(author, '$.client_id')` (:486), SQLite-only SQL: do not add a second one; the PG port of
  this predicate is its own item.
- Reachability: statements only between count and insert, so SQLite needs N tool calls in one tick; PG an await.

**Import into an empty instance (H-H5-01, PG only)**
- Setup's claim has the same cross-process shape: `hasPassphrase(tx)` (`auth/routes.ts:86`) is atomic only within the process.
  A `seshatctl import mirror` (empty-instance mode, `mirror/import.ts:827`) in another process can interleave with
  `POST /api/setup` on PG READ COMMITTED. Both rest on the advisory lock, which is cooperative (m11-status row P). Whatever fixes
  H-H5-01 (a transaction-level advisory lock, or a unique "instance claimed" row) should cover setup too.

**Derive quota (H-H5-02; fix 5a holds)**
- Residual, PG only: a job whose state flips to `done`/`failed` (`rectify/jobs.ts:140-146`) leaves `running()` before `settle`
  (`rectify/derive.ts:237`) commits its audit row (`jobs/audit.ts:19`, after awaiting `userNow`). A derive request whose
  `usedToday` count lands in that gap counts the job in neither `running` nor `used`: one job over `jobs_per_day`. On SQLite
  the flip and the audit insert run in one microtask chain after the worker message, so no request lands between. Harmless;
  if fixed, count a job as running until its settle has committed.
- The per-user and process caps live in `jobsOf(app)` memory: per process (fine while one server holds the lock).

**Couplings**
- `scripts/mutation-user-scope.mjs`: `interpretation-accept` anchors `pendingRow` (`mcp/queue.ts:111-116`); adding
  `isNull(interpretations.deleted_at)` to the accept claim (flow 30) would not touch it, but editing `pendingRow` would.
  `sessions-list` anchors `auth/sessions.ts:41-42`, untouched by any fix above.

## Could not check

- Proved: R4 (invite maker), R11 (login vs passphrase change), R12 (passphrase change vs reset). R8, R27 and every SOUND
  verdict are read from code.
- PostgreSQL behaviour was not run (no `SESHATLAS_TEST_DATABASE_URL`); PG verdicts rest on contract 4.4 and m11-status row B.
- Not followed: `gateReading` (`mcp/tools-readings.ts:475`) internals; `instanceDoc`; the web app; the CLI's `resetAccount`
  stale `a.role` (`people/cli.ts:107-109`: a role changed by the web in between decides `promote` wrongly - cross-process,
  harmless) was only skimmed. `oauth/api.ts` PATCH/revoke/delete (H-H2-07..09) and the rest of `c3-hall.txt` are outside this brief.

## Proof (scratch only, nothing in the repo)

Files: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/claims-proof/claims-proof.test.ts` and
`vitest.claims.config.ts` beside it (root = the clone's `apps/server`, strict tx env as the server project). The test
`vi.mock`s the clone's `auth/passphrase.ts` so one `hashPassphrase` (R4) or one `verifyPassphrase` (R11) waits on a gate the
test releases: deterministic, no timing. Run:
`cd <clone>/apps/server && corepack pnpm exec vitest run --config <scratch>/review/claims-proof/vitest.claims.config.ts --maxWorkers=2`.
Result on m11-integ 542ed6a: 3 of 3 FAIL as the race predicts (log `claims-proof/run.log`):
- R4: Bea (admin) makes an admin invitation; the invitee's accept passes `openLink`; Bea is disabled (`PATCH` 200); the hash
  finishes. `expected 201 to be 404`; `created [{"role":"admin","key":"newcomer"}]`: an admin account from a dead link.
- R11: an intruder's login with Bea's passphrase verifies; Bea changes her passphrase (200, `revokeOtherSessions` runs); the
  login finishes (200). `GET /api/session` for the intruder afterwards: `logged_in` (`expected 'logged_in' not to be 'logged_in'`).
- R12: the intruder (Bea's session and passphrase) posts a change; its hash is held; Ada issues a reset link (201) and the
  owner accepts it (200); the change resumes (200). Afterwards the owner's session is `logged_out`, the intruder's is
  `logged_in`, and a login with the reset passphrase gets 401 (`expected 'logged_in' not to be 'logged_in'`).
The serial controls already exist and pass in the suite (`people/mu6-privilege.test.ts:114`, :134: maker demoted or disabled
first, then accept -> 404).
