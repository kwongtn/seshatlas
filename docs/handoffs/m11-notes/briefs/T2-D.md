# Task T2-D (Opus): auth, people and account claim flows

Read `T2-common.md` (same folder) first: the method, the rules and the output format bind you. This file is your task.
Model: Opus (authorization and revocation are security-sensitive, concurrency-sensitive code). Advisor: at most three calls, as the common brief says.
Notes file: `docs/handoffs/m11-notes/t2-D.md`.

## You own (nobody else writes these)
`apps/server/src/auth/**`, `apps/server/src/people/**`, `apps/server/src/account/**`, `packages/cli/src/users.ts` (only if a CLI flow needs it).
Tier 1 already changed `people/purge.ts`, `people/routes.ts`, `people/cli.ts`, `account/routes.ts` (last admin, purge: commit 78394c0) and added
`people/m11-claims.test.ts`; extend that file, put the auth tests in a new `auth/m11-claims.test.ts`.

## Flows (all five of the first group PREDATE the conversion and are reachable on SQLite today, because argon2 sits between check and write)
Sources: `docs/handoffs/m11-notes/review-claims.md` ("RACY details" R4, R8, R11, R12, and "Pitfalls for the fixers"), `review-D.md` (F1 to F9), the c3 ids
(`grep -n "H-H1-07" docs/handoffs/m11-notes/c3-raw-sql.md`). Seeds (written against the old tree, adapt): the scratchpad file
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/claims-proof/claims-proof.test.ts` (R4, R11, R12) and `.../review/D-proofs/h-h1-07.mts`.

1. **R4 invite accept (H-H1-07).** `openLink` checks that the maker is still an active administrator (the MU.6b rule) before argon2; the claim in the
   transaction (`claimLink`) re-checks used/revoked/expiry but not the maker, so a link from an administrator disabled or demoted during the hash still creates
   an account with the invite's role (possibly `admin`). Make the maker test part of the claim: the same rule in the same transaction (the review offers: call
   the open-link check again inside the tx before `claimLink`, or an `exists(...)` on the maker in `claimLink`'s `WHERE`). Whichever you choose, the rule must be
   written ONCE and used by both `openLink` and the claim, so they can never drift. The refusal must be the answer `openLink` gives for a dead link.
2. **R8 reset accept.** Same shape in `auth/reset.ts` (`openLink`, then `hashPassphrase`, then the tx). Same fix, same one rule.
3. **R11 login against a concurrent passphrase change or reset (H-H1-08).** `loginAccounts` reads the hash and status, verifies with argon2, then writes
   `last_login_ms`, ends the old session and starts a new one. A change or a reset that commits during the verify (and revokes every session) is followed by a
   session insert that survives it. Fix: insert the session only if the stored hash and status are still the ones that were verified (a transaction that re-reads
   `users.passphrase_hash` and `status`, compares, and inserts; argon2 stays outside). If they differ, answer exactly as a wrong passphrase would (the generic
   login failure; do not reveal that the hash changed). Check every other caller of `startSession` (setup, invite accept, reset accept, passphrase change) and say in
   the notes why each is or is not covered.
4. **R12 passphrase change against a reset or a second change (H-H1-09).** `POST /api/session/passphrase` verifies the old passphrase, hashes the new one,
   then runs six unconditional statements: an intruder's change that was in flight during a reset writes its hash over the reset one, deletes the owner's fresh
   sessions and gives the intruder a new one. The strongest finding of the set. Fix: `UPDATE users SET passphrase_hash = :new WHERE id = :id AND passphrase_hash = :verified`,
   check `changes === 1`, in one transaction together with `revokeOtherSessions`, and only while the request's own session row still exists, then the new session.
   The refusal must be what serial order gives: a request whose session a reset already deleted is unauthenticated (read the code for the exact answer); a second change
   made with an old passphrase fails like a wrong passphrase. Argon2 (verify and hash) stays outside the transaction.
5. **F6 (H-H1-15, LOW)**: `PATCH /api/people/:id` decides the step-up on the role read before its transaction (`before.role`); decide it inside the tx from the row read there
   (the fix X proposed: inside the tx, `if (body.role !== undefined && body.role !== u.role && !steppedUp) throw STEP_UP_REQUIRED`). Keep the order of checks and the answers.
6. **F7 (H-H1-11, LOW)**: a reset link issued for a target that changed (disabled, role) during the step-up; re-check the target inside the issuing transaction.
7. **F8 (H-H1-12 and H-H1-16, LOW)**: the CLI (`people/cli.ts`, `packages/cli/src/users.ts`) decides on a stale row; decide inside the transaction.
8. Not yours: F9 (info, `reqTz` fan-out); the last-admin and purge flows (Tier 1, commit 78394c0, do not redo; but if your change interacts with them, say so);
   PostgreSQL across processes (the setup claim H-H5-01, the CLI taking the server lock, the last admin across processes): Tier 3, boot wiring, owner decision.

## Pitfalls specific to this area
- A transaction body may await only statements: hash and verify BEFORE the tx, compare stored values INSIDE it (the facade's strict mode fails an argon2 await inside a body).
- Do not add a timing or message difference between "wrong passphrase" and "passphrase changed meanwhile"; both are the same refusal, and the audit rows (login failure,
  rate-limit counters, if any) must be the same as serial order gives.
- Audit rows: the invite and reset audit rows written today must be written exactly once, for the winner only.
- The in-claim maker check must match `openLink`'s rule for BOTH a disabled maker and a demoted maker, and for a maker who was deleted (the invite row's `created_by` may dangle or cascade: read the schema).
- Tests start the competing request at a deterministic point: hold the claimer inside the argon2 helper (spy that awaits a gate), run the competing admin action to completion, release. The test must assert the hook fired.
- `scripts/mutation-user-scope.mjs` anchors `sessions-list` (`auth/sessions.ts`) and others: report if you change an anchored line, do not edit the script.
