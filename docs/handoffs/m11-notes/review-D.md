# Review D: M11.0 async conversion, group D

Group D = auth, people, account, me, review, perf, time, main/context, db, test harness, packages/cli, scripts (59 files).
Reviewer D, 2026-12-09. Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-integ` at 542ed6a, diff base 565ffea.
Read-only: nothing in any git tree was changed; scratch files only under `.../scratchpad/m11/review/` (`D-*`).

## 0. Summary and counts

| Class | Findings | Notes |
|---|---|---|
| C1 dropped or hidden promise | 0 | AST scan of the 53 server files, see section 2 |
| C2 transaction bodies | 0 | 12 `db.tx` call sites in group D production code, all bodies DB-only |
| C3 atomicity | 9 | F1 to F8 below (F8 is two c3 ids). 2 are opened by the conversion (F2, F6: bite on PostgreSQL once it is wired in, SQLite only in one tick); 7 were already on main (an argon2 await sits between read and write) and the conversion neither adds nor removes them, among them F1, PROVED on real SQLite. One more latent PostgreSQL design point is a note, not counted (section 1, notes) |
| C4 collection callbacks | 0 | two `Promise.all`, both over pure reads; every loop with a write is still sequential |
| C5 error semantics | 0 | no try/catch around a statement inside a tx body; `me/export.ts` and `main.ts` handlers unchanged in meaning |
| C6 test weakening | 0 | 28 test files and 4 support files compared with their originals; 0 `expect(() => promise)` forms |
| C7 behaviour drift | 1 (+1 note) | F9, harmless; `serverNow` clock order is a note |
| C8 anything else | 0 (+3 notes) | stale comment; CLI still needs `db.sqlite`; a latent cross-process point for PostgreSQL. Also a design caution for the fix of the known critical flows (inside F3) |

Legend. Backend = where the failure bites. "pre-existing" = a real await (argon2) already sat between read and write on main. "conversion-opened" = the read-to-write stretch was synchronous on main and now has an await.
Certainty: PROVED (run against real SQLite in scratch), READ (from the code, interleaving written out), SUSPECTED.

Why SQLite shows little: an awaited SQLite statement resolves in microtasks, so a chain of DB-only awaits cannot be interleaved by another HTTP request (a macrotask). A window needs real I/O (argon2, fs) or two requests started in one tick.
On PostgreSQL every statement is a round trip. In one process an open `db.tx` holds the root gate (`db/mutex.ts:2-3`, `:130-131`), so transactions are serialised and root statements wait behind them: read-then-write outside one `tx` is a real race on PostgreSQL, inside one `tx` it is not (one process only, see the cross-process note). At this commit `db/open.ts` still opens SQLite only (`openDb` returns `openSqliteDb`), so every PostgreSQL statement below is about the backend M11 wires in next.

## 1. Ranked findings

### F1 [C3, pre-existing, SQLite and PostgreSQL, PROVED] c3 H-H1-07: a link made by an administrator who lost authority during the argon2 wait is still claimed
Where (now): `apps/server/src/auth/invites.ts` `acceptInvite` L159-214 (`openLink` L162, `await hashPassphrase` L167, tx L172, `claimLink` L175); `openLink` L60-83 (maker test L74-79); `claimLink` L86-110.
Same shape in `apps/server/src/auth/reset.ts` `acceptReset` L52-91 (`openLink` L55, `active(app.db)` L65, hash L66, tx L67-85 re-checks only the target and `claimLink` at L70).
Failure: a stranger posts a token made by administrator Bea. `openLink` passes (Bea is an active admin), then argon2 yields. Ada (or `seshatctl users disable Bea`) disables or demotes Bea; that does not touch Bea's links (`revokeAccess` ends sessions, tokens, grants and the calendar link only). The accept resumes; `claimLink` checks only id, unused, unrevoked, unexpired, so it matches. Result: an account is created (an administrator if the invitation was for one), or on the reset route the target's passphrase is replaced and the caller is signed in as the target. `invites.ts:73` says such links must be dead (MU.6b).
Proof (real SQLite, strict tx mode, scratch script `.../review/D-proofs/h-h1-07.mts`; run from `clone/apps/server`: `TMPDIR=.../review/D-tmp SESHATLAS_TX_STRICT=1 SESHATLAS_TX_FAIL_MS=10000 ../../node_modules/.bin/tsx .../review/D-proofs/h-h1-07.mts`). Bea makes an admin invitation; the stranger posts it with `ctx.argon` raised to widen the window; 40 ms later Ada PATCHes Bea to `disabled`. Output: `{"disableStatus":200,"acceptStatus":201,"malloryRole":"admin","malloryStatus":"active","beaStatus":"disabled","ms":341}` then `CONFIRMED`. The reset route has the same two calls and was not run separately.
Not affected: a maker who was purged (`purgeAccount` deletes the maker's links, `people/purge.ts` ~L147); a maker who lost authority before the request began (`openLink` refuses).
Fix (once, both routes): add to `claimLink`'s WHERE `exists(select 1 from users where id = invites.created_by and role = 'admin' and status = 'active')`; `changes === 1` stays the arbiter. Alternative: call `openLink(tx, ...)` inside the transaction before `claimLink`. Turn the proof into a vitest case (raise `ctx.argon`, same steps).
Rank: first. The impact is authorization (a new administrator, or an account takeover). The likelihood is low: the window is one argon2 hash, and it needs a link holder plus a maker who loses authority inside it.

### F2 [C3, conversion-opened on PostgreSQL (SQLite: same tick only), READ] c3 H-H1-04: `purgeAccount` reads outside its transaction
Where: `apps/server/src/people/purge.ts`: `account` read L75; `files` Map read L78-87; `folder` L88; tx L90; `attachments: files.size` L103; `delete attachments` L141; `removeUnreferencedFiles(app, [...files.values()])` L163; `removeMirrorOf` L165; `checkpointWal` L167.
Failure: `DELETE /api/me` (or the CLI on an active account) while the same person uploads a photo from another session. The INSERT into `attachments` lands after the L78 read and before the tx. The tx deletes the row (L141), but the sha is not in `files`, so the file and its thumbs stay in the data directory with no row naming them. No sweep exists (only purge and transfer paths call `removeUnreferencedFiles`; grep of `orphan` finds no sweeper). The photo outlives "erase the account and everything it holds", enters later backups, and the audit count is stale. On main L75-88 had no await, so it was atomic.
Fix: make the `account` and `files` reads the first statements inside the tx body and return them with `purged`; run `removeUnreferencedFiles` and `removeMirrorOf` with the returned values.
Not affected: `DELETE /api/people/:id` of a disabled account (its sessions and tokens are revoked), except the stale-status variant in F3.

### F3 [C3, pre-existing, both backends, READ] c3 H-H1-10: `DELETE /api/people/:id` purges an account that was re-enabled during step-up
Where: `apps/server/src/people/routes.ts` L206-220: `status !== 'disabled'` L210, typed confirm L214, `await stepUp` (argon2) L216, `assertNotLastAdmin(app.db, ...)` L217, `purgeAccount` L218. The purge re-reads the account (`purge.ts:75`) but never its status.
Failure: admin X deletes disabled T and passes L210; X yields in `stepUp`. Admin Y re-enables T. X resumes and permanently purges an active account its owner may be using (irreversible; only backups keep a copy).
Fix: `purgeAccount(app, id, { by, requireDisabled: true })` re-reads `users.status` inside its tx and throws `VALIDATION_FAILED` unless `disabled`. Fix it together with the known H-H1-02 (same handler).
Caution for the fix of the known H-H1-01, -02, -03 (not counted): put `assertNotLastAdmin(tx, id)` inside the tx body that already exists at `purge.ts:90`. Do not wrap `purgeAccount` in an outer `db.tx`: its tail awaits fs work (`removeUnreferencedFiles`, `removeMirrorOf` through `inQueue`), which raises `TX_YIELDED` in strict mode and holds the gate on PostgreSQL, and `checkpointWal` calls `app.db.checkpoint()`, which is refused inside a tx (`IN_TX`).

### F4 [C3, pre-existing, both backends, READ] c3 H-H1-08: a login verified against an old hash still opens a session after the passphrase changed, was reset, or the account was disabled
Where: `apps/server/src/auth/routes.ts` `POST /api/login` L170-201: `loginAccounts` L172 (reads the hash), `await verifyPassphrase` L187-189 (argon2), `update last_login_ms` L195, `endSession` L198, `startSession` L199 (plain INSERT, `session.ts:84-109`). Neither the hash nor the status is re-read after the verify.
Failure: an attacker's login with the old passphrase starts; the person changes the passphrase (F5) and `revokeOtherSessions` runs; the login then verifies against the hash it read earlier and inserts its session after the revoke: a valid session on an account that was just rotated. Same with a reset link (`acceptReset`'s `revokeAccess`) and with a disable (inert while disabled because `readSession` tests status at `session.ts:61`, valid again after an enable). A purge between verify and insert gives an FK error (500).
Fix: after the verify, one `db.tx`: re-read the user, compare its `passphrase_hash` with the one verified and require status `active` (else `AUTH_FAILED`), then update `last_login_ms`, delete the old session and insert the new one in the same tx (argon2 stays outside).

### F5 [C3, (a) pre-existing, (b) wider on PostgreSQL, READ] c3 H-H1-09: `POST /api/session/passphrase` is six unconditional statements
Where: `apps/server/src/auth/routes.ts` L203-237: user read L209, verify L210 (argon2), hash L213 (argon2), `reqNow` L214, UPDATE L215-220 (not conditional on the verified hash), `revokeOtherSessions` L221, `endSession` L222, `startSession` L223, audit INSERT L224-235. No transaction.
Failure: (a) two tabs with the same current passphrase: both verify against the old hash, both UPDATE, the second silently overwrites the first, both answer 200, each `revokeOtherSessions` may delete the other's new session. (b) a failure after L215 (a lost connection on PostgreSQL, a crash on SQLite) leaves the new hash live, other sessions alive and no audit line, while the person saw an error.
Fix: `UPDATE users SET passphrase_hash = ?, updated_at = ? WHERE id = ? AND passphrase_hash = <hash verified>` with `changes === 1` (else `AUTH_FAILED` or 409); run L215-235 in one `db.tx` (the hash is computed before it).

### F6 [C3, LOW, conversion-opened (PostgreSQL; SQLite same tick only), READ] c3 H-H1-15: PATCH decides the step-up on a stale row
Where: `apps/server/src/people/routes.ts` `PATCH /api/people/:id` L129-166: `before` read L132, step-up decided on `before.role` L134, tx L135 re-reads `u` L136 and decides `role` from `u`.
Failure: when the body's role equals `before.role` no step-up is asked and, on main, no await sat between L132 and L136. Now a second admin can change T's role in between (T member, body `{role:'member', status:'disabled'}`, Y promotes T to admin in the gap): inside the tx `u.role` is `admin`, so the request performs a role change the route promises to guard with the passphrase, without it. Needs a second admin acting at that instant.
Fix: remember whether a step-up ran at L134; inside the tx, if `body.role !== undefined && body.role !== u.role` and none ran, throw `STEP_UP_REQUIRED`.

### F7 [C3, LOW, pre-existing, READ] c3 H-H1-11: reset link issued for a target that changed during step-up
Where: `apps/server/src/people/routes.ts` L168-194: target read L171, active/self test L173, `await stepUp` L178, tx L179 (`issueReset` + audit) with no re-read of the target.
Failure: T is disabled meanwhile: a link is issued for a disabled account (dead on use; `acceptReset` tests active). T is purged meanwhile: the audit INSERT can fail on its FK (a 500). No wrong grant.
Fix: first statement of the tx `accountById(tx, id)`; `VALIDATION_FAILED` unless active.

### F8 [C3, LOW, pre-existing, READ] c3 H-H1-12 and H-H1-16: CLI decides on a stale row
Where: `apps/server/src/people/cli.ts`. `resetAccount` L99-127: `named` L107, argon2 L108, `promote` from the stale role L109, tx L110. `enableAccount` L79-92: `a.status === 'active'` tested at L82 inside the tx but on the row read at L80.
Failure: `users reset T --make-admin` while a web admin changes T's role during the argon2 wait: the promotion is skipped, or the `account.role_changed` audit line says `from: member` wrongly; T purged meanwhile: the UPDATE matches 0 rows and the audit INSERT fails on its FK. `enableAccount` (cross-process only, CLI beside a server): a no-op is refused with `MAX_USERS_REACHED`, or a duplicate `account.enabled` line is written. A clean error or an extra audit line, never a bad state. The `enableAccount` case does not depend on PostgreSQL: on SQLite the window is the gap between the CLI's two statements while the server process writes; the `resetAccount` case has the real argon2 gap.
Fix: read the account inside the tx (`accountById(tx, a.id)`), derive `promote` and the status test from it, require `changes === 1` on the UPDATE.

### F9 [C7, note-level, no wrong output found] `GET /api/people/invites` fans `reqTz` out
Where: `apps/server/src/people/routes.ts` L87-98 and `inviteView` L37-44; `apps/server/src/time.ts:35` (`req.tz ??= await userTz(...)`).
Failure: `Promise.all(rows.map((r) => inviteView(req, r)))` makes up to 50 calls to `reqTz` in one tick. The memo is set only after the first read resolves, so every call misses it and runs the same read (up to 50 reads instead of one). Same value, so no wrong output; on PostgreSQL up to 50 round trips on the root gate.
Fix: `const tz = await reqTz(req)` before the map, pass it to `inviteView`.

### Notes that are not counted
- C3 note, latent, PostgreSQL only, cross-process (read from the code, not run): the SAFE-TX label of the admin-count and room guards holds inside one process only. `assertNotLastAdmin` (defined `auth/accounts.ts:123`) and `assertRoom` (`auth/invites.ts:129`) run inside tx bodies at `people/cli.ts:63` and `:83`, `people/routes.ts:57` (with `assertInviteSlot` at `:58`), `:142` and `:143`, and `auth/invites.ts:177`; the calls outside a tx (`people/routes.ts:54`, `auth/invites.ts:166`) are advisory pre-checks repeated inside. The root gate (`db/mutex.ts:130-131`) serialises transactions inside one process, and SQLite's file write lock also serialised the CLI process against the server. On PostgreSQL a transaction is a plain `BEGIN` at READ COMMITTED (`db/pg.ts:147`), so two such guards in two processes do not see each other's uncommitted writes: `seshatctl users disable A1` and a web PATCH disabling A2 at the same instant would both pass and leave zero active administrators; `enable` against an accepted invitation could pass MAX_USERS by one. It cannot happen at this commit: `openDb` opens SQLite only, and `packages/cli/src/users.ts:23` and `data.ts:22` throw `no database in <dir>` unless `db.sqlite` exists in the data directory (a leftover `db.sqlite` after a dbtool migration would pass that test, so check it when the backend is wired). When it is wired: a PostgreSQL-only `pg_advisory_xact_lock(<fixed key>)` as the first statement of these guard transactions (ADR-0143 lists the lock keys), or document the admin-changing commands as for a stopped server. An owner decision. The server itself is safe: `SERVER_LOCK_KEY` refuses a second server on the same database.
- C7 note: `serverNow` (`time.ts:39-41`) reads `app.clock()` before it awaits `instanceTz`, so with no zone given the stamp can be one DB round trip older than a later clock read of the same request. No caller in group D compares the two (`acceptInvite` passes a zone, so it never awaits there). No fix needed; if wanted, await the zone first, then read the clock.
- C8 note: `apps/server/src/account/routes.ts:24`, the comment "no await between this check and the transaction in purgeAccount", is false now. Attach it to the known H-H1-01 fix.
- C8 note: `packages/cli/src/data.ts:22` and `users.ts:23` still look for `db.sqlite` (c3 item 11); that is the backend option, not the conversion, and c3 already lists it.

## 2. Looked at and found sound

All read as whole functions, not only hunks, in the clone.

Checks I ran over the whole group:
- Promise-context scan (TypeScript checker over the 53 server files of the group, `D-scan/promise-contexts.mjs`): 735 hits. 532 are promises passed as an argument (`app.db.row(builder)` and the like), 152 are Drizzle builder chains (`.where`, `.orderBy` on a thenable builder), 28 are promises stored in a variable, 16 `.then` chains, 7 outliers. All 7 are deliberate: `main.ts:54` (`db.close().then(exit 0, exit 1)`) and `main.ts:71` (`main().catch(...)`), and five constructions inside `db/sqlite.test.ts` that test the gate. All 28 stored promises are in `db/pg.test.ts` and `db/sqlite.test.ts`, written to hold a transaction open. No dropped, compared, spread or condition-position promise.
- `expect(() => promise)` (the form that cannot fail): 0 hits across the whole server and CLI test trees (`D-scan/expect-fn.mjs`).
- Mutation anchors: all 16 mutations of `scripts/mutation-user-scope.mjs` have a `find` that occurs exactly once in its target file and changes the text (0 bad of 16; `D-anchor-check.mjs`). The six whitespace re-anchors and the `interpretation-accept` anchor ending `)?.i;` are well formed. I did not run the script (section 3).
- Focused tests, all with `--maxWorkers=2`: server test directories of the group, 36 files, 376 tests passed (206 s); `@seshatlas/cli`, 4 files, 26 tests passed; cross-user `admin-attacker` and `oauth-matrix`, 2 files, 174 tests passed. Logs: `D-tests-1.log`, `D-tests-cli.log`, `D-tests-xuser.log`.
- c3 items in group D files: nine H-H1 ids (04, 07, 08, 09, 10, 11, 12, 15, 16) re-read against the converted code, all still present (F1 to F8); none refuted. Their SAFE-TX and BENIGN labels in group D files held wherever I re-read them, listed below.

Production code traced (verdict sound unless named in section 1):
- Claims and guards, all one conditional statement or inside one `db.tx`: first-run setup claim (`createUser` in `auth/routes.ts`, `hasPassphrase(tx)` inside the tx at L85, hash computed before it); `claimLink` (one conditional UPDATE, `changes === 1`; the only gap is the maker, F1); `issueLink`/`assertRoom` at the invite creation route (tx L56) and at the in-tx callers; invite withdraw (tx L103); `PATCH /api/people/:id` last-admin, room and quota checks, all inside the tx (L142-145); `bootAccounts` (tx at `auth/accounts.ts:178`); `disableAccount`; `issueReset` (read-then-revoke loop is sequential and runs inside the route's tx). `assertNotLastAdmin` is unprotected only at the three known outside callers.
- Sessions: `readSession` (read, then delete or touch by token hash: idempotent, and a revoke in between matches 0 rows), `startSession`, `endSession`, `revokeOtherSessions`, `auth/sessions.ts` handlers. `readSession` re-reads role and status on every request (`session.ts:61`), which keeps a stale session inert.
- Transaction bodies: all 12 `db.tx` call sites in group D production code (`auth/accounts.ts:178`, `auth/invites.ts:172`, `auth/routes.ts:85`, `auth/reset.ts:67`, `people/cli.ts:62,81,110`, `people/purge.ts:90`, `people/routes.ts:56,103,135,179`) contain only awaited DB statements and pure helpers. No argon2, fs, timer or fetch inside a body. `reqNow` and `userNow` called inside bodies (`PATCH` L149, CLI L67 and L87, `issueReset` L32) run DB reads through the root handle, which joins the transaction (AsyncLocalStorage), so strict mode is not tripped and the intent is clear.
- Error semantics: no try/catch around a statement inside any tx body. The only catches in group D production code are `db/sqlite.ts:183` (driver), `main.ts:19` and `:71` (boot), `me/export.ts:123` (the zip stream; `report` is awaited before `controller.close()`, error behaviour equal to before), and an fs fallback `.catch(() => '')` at `people/purge.ts:59`. Unique-index races use `checkUsername` (the index is the last word, 409 not 500).
- Collections: two `Promise.all` (`people/list.ts`, pure reads; `GET /api/people/invites`, F9). Every loop that writes awaits each iteration in order (`issueReset`, purge deletes, audit loop in `acceptInvite`), so audit and `created_at` ordering are unchanged.
- Time: `instanceTz`, `userTz`, `reqTz`, `serverNow`, `userNow`, `reqNow` are awaited at every call site in group D (typecheck 8 of 8 plus the scan). `reqTz` memoises a value (`req.tz`), not a promise.
- `context.ts` `createContext` (async; `await packs.load()` after `openDb`) and `main.ts` order (`createContext`, `bootAccounts`, `prepareSetup`, `scheduler.start()`); the shutdown path closes the database once and sets the exit code.
- `jobs/scheduler.ts` `start()` (followed one level): reads the schedule through `settle()` only; jobs run in `tick()`. Sound. `packs/registry.ts` snapshot: the only non-test writers of `packs` are `packs/install.ts:427-453` and `mirror/import.ts:567,916`, each followed by `reload()` after its tx. Sound.
- `db/open.ts` and `db/sqlite.ts` (one-line import of `schema.sqlite.js`): the import cycle between them is harmless, the functions are used at call time only. `http/dispatch.ts` awaits `readSession`.
- `me/export.ts`, `perf/seed.ts`, `lib.ts` (the `sqliteClient` uses), `people/audit.ts`, `notice.ts`, `revoke.ts`, `step-up.ts`, `list.ts`, `auth/setup.ts` (`prepareSetup` async), `packages/cli/src/data.ts` and `users.ts` (every library call awaited).

Tests and support (compared with the originals):
- 28 test files and 4 support files (`test/harness.ts`, `test/cross-user/{testing,run,seed}.ts`): assertions preserved; `.resolves` and `.rejects` forms are real, none can pass without the promise settling.
- `test/cross-user/testing.ts` `rolledBack`: `await srv.ctx.db.tx(async () => { out = { value: await fn() }; throw UNDO; })` with `if (e !== UNDO) throw e;`. Sound: the body rolls back, the value survives, any other error propagates. `run.ts` still treats `status >= 500` as a failure. `harness.ts`: `addUser` uses `ctx.db.tx`, `addSession` is async, `close` awaits `ctx.db.close()`.
- `scripts/sql-portability-baseline.json`: eleven entries removed, all for files whose raw SQL the conversion rewrote (`backup/backup.ts`, `entities/purge.ts`, `lib.ts`, `main.ts`, `readings/purge.ts`, `rectify/case-trash.ts`). The portability guard is green per the brief; I did not re-run it.

## 3. Could not check

- Clone state. My test runs ended 14:24:49 and my proof ran at 14:26. At 14:37 `git status` in the clone shows uncommitted edits by another agent to `apps/server/src/oauth/routes.ts` and `oauth/store.ts` (modified 14:36) and a new `oauth/m11-claims.test.ts` (14:37). None is a group D file and none is mine. I believe my runs saw committed code (542ed6a), but I did not run `git status` before them, so the 174-test cross-user result (it exercises oauth code) is the one to treat with care.
- PostgreSQL behaviour. There is no PostgreSQL server here and `SESHATLAS_TEST_DATABASE_URL` is unset, so F2, F6, the cross-process note and the PostgreSQL side of F5(b) are argued from the facade code (`db/mutex.ts`, `db/facade.ts`, `db/pg.ts`), not run. The PostgreSQL half of `db/pg.test.ts` did not run.
- `scripts/mutation-user-scope.mjs` itself (16 mutations, each a full run of the user-scope tests) was not run. I checked only that the anchors apply (section 2), so whether every mutation still turns a test red is unverified.
- No scratch proof for F2 to F8; each is read from the code with the interleaving written out. F3, F4, F5(a), F7 and F8 have the argon2 gap and could be proved with the F1 trick (raise `ctx.argon`, start two requests); I did not, to stay inside the token budget. F1 was proved because c3 marked it CRITICAL-grade.
- The reset route of F1 was not run on its own (same `openLink` and `claimLink` calls as the proved invite route).
- Not run: the whole suite, `packages/mcp`, the web app, e2e, the Docker image, `perf/perf.test.ts` (opt-in; `perf/seed.ts` only read), and the `db/` and `dbtool/` tests (the brief says they are green).
- Other groups' files, followed one level only: `http/dispatch.ts` (c3 H-H1-13), `attachments/files.ts` (a file-versus-upload race on a shared sha, other group), `mirror/export.ts` `renderMirror` torn snapshot (H-H5-06), `backup/backup.ts` (H-H1-14).
- The web client's behaviour against the converted server.
