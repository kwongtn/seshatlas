# T3-F working notes: `db.tx` options `readOnly` and `lock`, and their call sites (2026-12-10)

Agent: Sonnet 5.5 with the advisor (3 calls: two for the first pass, one before the report on the review fixes). Decision record: [ADR-0149](../../adr/0149-transaction-options.md). Contract:
[m11-contracts.md](../m11-contracts.md) sections 2, 4.5, 5 and 9. Branch `m11-t3` of the scratch clone; nothing was pushed.

## What I built
1. **Facade** (`db/exec.ts`, `facade.ts`, `mutex.ts`, `sqlite.ts`, `pg.ts`, `pg-locks.ts`): `tx(fn, opts?: TxOptions)` with
   `readOnly` and `lock`; `TX_LOCKS = ['setup', 'admins']` (its order is the global acquisition order); `TX_LOCK_KEYS` (8 ASCII bytes as a
   big-endian int64: `SeshSetp`, `SeshAdmn`); new `misuse` codes `TX_READ_ONLY` (dooms the transaction) and `TX_LOCK_READONLY`.
   SQLite read-only = `PRAGMA query_only = ON` plus a deferred `BEGIN`; PostgreSQL read-only = `REPEATABLE READ READ ONLY`; PostgreSQL
   write transactions now say `READ COMMITTED` explicitly.
2. **Call sites**, one commit per group: `readOnly` on the mirror render (also the account export, `exportMirror`, the scheduled export),
   the subject export and the entity purge preview; `lock: 'admins'` on `PATCH /api/people/:id`, `disableAccount`, `purgeAccount` (so
   `deleteAccount`, `DELETE /api/me`, `DELETE /api/people/:id`); `lock: 'setup'` on `createUser` and on the import into an empty instance.
3. **Test support** `db/fixtures-tx.ts` (new, a `fixtures-*` file, so the guards treat it as test code): `otherProcess(ctx)` (a second
   context on the same database, as `seshatctl` opens it; short busy wait on SQLite), `probeTx(db)` (after each outermost body, tries a
   write on that transaction inside a savepoint that is never kept), `bothChecked(dbs, lock, capMs)` (holds each flow before its first write until
   the race is proved: the other flow has checked too, or a waiter on `lock` shows in `pg_locks`; a hold that ends by the cap fails `raced()`),
   `lockState(exec, key)` (what `pg_locks` shows of a key).

## After the Opus review (R-facade, 2026-12-10: 0 blockers, 3 should fix, 6 notes)
Five fixes, one commit each (S3 has a second one, below). For N1, S1, S2 and S3 the tests were written first and run on the old code (red), then the fix, then a
mutation per piece. N3 is test hygiene: no flow under those spies takes an option today, so no test could go red. N2, N4, N5 and N6 need no
code and are recorded under "Found, not fixed".
| item | what changed | commit |
|---|---|---|
| N3 | the five `db.tx` spies and wrappers that dropped the second argument forward `opts` (`professional`, `context`, `oauth`, `auth` `m11-claims`, `dbtool/fixtures-dbtool.ts`) | `d117e1cc` |
| N1 | `lock` on a nested `tx` is `misuse` `IN_TX`, before any SQL, the parent is not doomed (`TxScope.options`); the two nested-lock tests became the refusal; ADR-0149 and contracts 4.5 say "outermost only" | `019cae02` |
| S1 | a PostgreSQL lock wait is bounded: the driver sets `lock_timeout` to `lockWaitMs` (default 5000, an `openPgDb` option like `txFailMs`) with `set_config(.., true)`, takes the locks, and puts the previous value back before the body; `55P03` is already `busy` (503). A body does not start on a transaction the watchdog ended during the wait (`this.check(f)` in `entered`). ADR-0149 and contracts 4.5 no longer say the watchdog covers the wait: it reports it, it cannot end it (its `ROLLBACK` queues behind the lock query on the same client) | `6c14bc1b` |
| S2 | `bothChecked(dbs, lock, capMs = 8000)` ends the hold when `pg_locks` shows a waiter on the key (polled with the held transaction's own `tx.rawRows`, so it joins the frame and does not queue on that process's root gate), records how it ended (`heldUntil()`: `arrived`, `waiter` or `cap`) and offers `raced()`; the four callers assert `raced()`. `lockState` moved to `db/fixtures-tx.ts` (the facade test reaches it through a handle of its own, `Scratch.observer`). A case with the second operator 1.2 s late was added | `e4d19f0f` |
| S3 | `db.checkpoint()` returns a boolean; SQLite waits 100 ms for a reader, not the handle's 5 s; on `false` the facade retries by itself; PostgreSQL answers `true`; `checkpointWal` (now called by all four purges) warns without a value; second commit: the reader empties the log when its read-only transaction ends | `07e25c7b`, `430affc1` |

**What I chose for S3, and why.** The facts: a read-only transaction holds no write lock, so a purge in the other process commits during
a render, and `wal_checkpoint(TRUNCATE)` then returns `busy = 1` with no exception after waiting the whole `busy_timeout`; the purged text
stays in the `-wal` file. Choices:
- **Never throw for `busy = 1`.** Every caller runs after the purge committed. A throw would be a 5xx for a purge that happened, and the
  client's retry would be a 404. The result is a boolean.
- **The retry lives in the facade (`Root`), not in the four callers.** One chain at a time (a second `false` while one is pending starts
  none), after 1 s, 3 s and 10 s, from a timer made with the real `setTimeout` held at module load (fake timers do not reach it, as in
  `mutex.ts`), `unref()`ed so it never keeps the process alive, cancelled when `close()` really closes (not when `close()` is refused
  inside a transaction), nobody awaits it. The schedule is the driver's (`checkpointRetryMs`, an `openSqliteDb` option, so tests use
  tens of milliseconds). Each retry goes through the root gate (`whole`), so it never runs inside a transaction.
- **100 ms of busy wait, not the 1 s the brief offered.** A reader that ends within tens of milliseconds is a short read and 100 ms catches
  it; a longer one is what the retries are for, and each millisecond waited here is a millisecond in which the server's event loop does
  nothing (a retry waits the same 100 ms again). The pragma is set and restored inside the same synchronous driver call (so inside the
  root gate), and it is `min(the handle's value, 100)`: never longer than the handle's own.
- **One warning, in one place.** `checkpointWal(app)` in `readings/purge.ts` (already the helper of the reading and account purges) now
  also serves the entity purge and the rectification-case purge, which called `app.db.checkpoint()` directly. The line is a constant: no id,
  no name, no count. It says the log holds purged text and that the first checkpoint after the read ends empties it.
- **The reader cleans up too (added after the advisor's look at this very fix).** The retries live in the purging process. For
  `seshatctl users delete` while the server renders, that process is the CLI, which closes its database right after the purge and takes
  the timer with it; the server's read ends later and nothing emptied the log. So `Root.tx` asks for a checkpoint, in the background and
  unawaited, after an outermost `readOnly` transaction settles (ended or failed: a `finally`): the server's render, subject export and
  purge preview empty the log they held back, whichever process purged. A `readOnly` transaction inside another one is a savepoint and
  asks for nothing (`scope.peek(undefined)`; `whole()` would refuse it anyway). The price is one `wal_checkpoint(TRUNCATE)` after each
  outermost read-only transaction: cheap when the log is already empty, up to 100 ms of a frozen event loop when another process still
  reads. PostgreSQL has neither the retries nor this (`checkpointRetryMs` is unset there).
- **Not built:** retries beyond 14 s, a job tick, or a `PASSIVE`-then-restart dance. What is left is a reader that is not a facade
  `readOnly` transaction (another tool holding the file, a `sqlite3` shell) and that ends after the purging process has closed: the text
  stays in the log until the next checkpoint of any handle. The warning is the only report of that case (ADR-0149, Not done).

## After the second review pass (R-facade, 2026-12-10: 0 blockers, 0 should fix, 7 notes)
N-a to N-e done, one commit each; N-f (a second flow later than the 8 s cap fails `raced()` loudly, by design) and N-g (the PostgreSQL
`entities/m11-claims` P7 failure, `entities/list.ts:66`, FTS `MATCH`) need nothing from the facade.
| note | what changed | commit |
|---|---|---|
| N-c | the last two `db.tx` spies that dropped `opts` forward it (`readings/m11-claims.test.ts` `hooked`, the boom wrapper of `entities/transfer/import-merge.test.ts`); `grep "tx = async\|\.tx ="` finds no other that drops it | `87e73c42` |
| N-e | the comment of `bothChecked` says it is for PostgreSQL tests only (on SQLite the second flow fails busy at `BEGIN IMMEDIATE` and the cap ends the hold) | `9e1d53a8` |
| N-d | the lock driver reads the operator's `lock_timeout` from `pg_settings` (milliseconds, any unit) and sets the smaller of it (when not 0) and `lockWaitMs` for the lock wait, then puts the operator's value back; the `PgOptions` doc says per lock name. Tests: a database at `300ms` with `lockWaitMs` 3000, and `3s` with 300 | `a433cc98` |
| N-b | `close()` with a retry chain pending makes one last attempt, as the last thing it does: `driver.checkpoint(true)` waits the handle's whole `busy_timeout` (5 s) instead of 100 ms, and an error in it never fails the close. 11 lines of code (`facade.ts`, `sqlite.ts`); ADR-0149 names the writer and `backupTo` case | `5865b5f0` |
| N-a, N-b | ADR-0149 decision 2 and "Not done", contracts 4.5 say what the reader-side sweep does (not deferred: with the root gate free it reaches the driver before `Root.tx` resolves, so a read-only call takes up to 100 ms longer while another process reads, the event loop frozen for that time; nothing logged), what the last attempt does and what is still left (a writer or backup that outlasts 5 s; a foreign reader after the purger closed) | the docs commit that holds this section |

Mutations (each restored byte for byte, logs in the scratchpad `m11f/logs4/mut-*.txt`):
- N-d: `lockWaitMs` alone (the old code) fails the `300ms`-database case; the operator's value alone fails the `3s`-database case; not
  putting the value back fails three (the two new cases and the earlier body-sees-the-server's-setting test).
- N-b: no last attempt fails three (the pending-retry test, the whole-`busy_timeout` test, the log-emptied test); a last attempt with the
  100 ms wait fails the whole-`busy_timeout` test; a last attempt without the "retry pending" condition fails the "nothing held back asks
  nothing" test. The `catch` around it is not covered by a test (a driver `checkpoint` that throws at close).
- N-c, N-e: none (a hygiene fix and a comment).

Tests: `db/sqlite.test.ts` 46 to 49 (the pending-retry test now expects the last attempt, 2 calls; three new `close()` tests, two handles,
`busy_timeout` set to 200 or 600 ms so that nothing waits 5 s) and `db/tx-options.test.ts` 27 to 29, on both projects. The last attempt
cannot be shown to catch a reader that ends during its wait: the wait is one synchronous call, so a second handle of the same process
cannot let go meanwhile; the tests show that it waits the whole `busy_timeout`, and that it empties the log when the reader is gone.

Not done: the reviewer's other option for N-b, a sweep after `backupTo()` and `integrityCheck()` (a writer of the server's own process
is not the problem, and the last attempt covers the CLI). The last attempt freezes the CLI's event loop for up to 5 s at exit when a
holder stays; the server's shutdown has its own 10 s bound.

## Decisions
- **Lock in the body's scope, after BEGIN.** A failed lock rolls back and frees the gate like any statement. The wait is bounded by
  `lock_timeout` (S1), not by the watchdog, which only reports it. One order for all callers (`TX_LOCKS`), duplicates dropped.
- **Lock plus `readOnly` is `misuse`** (`TX_LOCK_READONLY`), also when inherited: a REPEATABLE READ snapshot is taken by the lock call itself,
  before the wait, so it would not see what the previous holder committed (measured on PostgreSQL 19). The brief said PostgreSQL has no
  problem with it; it accepts it, and the snapshot is stale, so the facade refuses.
- **The brief's "held until the outermost ends" is true only when the savepoint is released.** A lock taken in a savepoint that is rolled
  back to goes with it (measured). The first version allowed a nested lock and pinned that; since N1 a nested `lock` is refused
  (`IN_TX`): the global order of `TX_LOCKS` holds only for the names one call takes, and no call site nested one.
- **Explicit `BEGIN ISOLATION LEVEL READ COMMITTED`.** The lock guarantee depends on READ COMMITTED; a database whose default is another
  level would silently break it. Pinned by a test that sets the database default to REPEATABLE READ.
- **`readOnly` on SQLite sets `query_only` only for the length of the transaction**, reset on commit, rollback, a failed `BEGIN`. The one
  flag in the driver is safe because the connection runs one top-level transaction at a time (the gate). `SQLITE_READONLY` is mapped to
  `TX_READ_ONLY` only while that flag is set.
- **`ADMINS_LOCKED` and `SETUP_LOCKED`** are two constants in `auth/accounts.ts`, beside `assertNotLastAdmin` and `hasPassphrase`: one
  place names the rule, and `fn, CONSTANT` keeps Biome from re-indenting the 30 to 100 line bodies (the diffs are 3 to 10 lines each).
- **`previewPurge` had no transaction** (separate statements). It is now one read-only transaction, so its counts come from one snapshot.
- Test spies on `db.tx` that dropped the second argument (`holdRows` in `mirror/m11-claims.test.ts`, the subject-export spy and the three
  spies of `people/m11-claims.test.ts`) now forward `opts`, or the converted sites would have run as write transactions in those tests.

## Evidence
Every site's test was written first and run on the unchanged code (logs in the scratchpad `m11f/logs/`):
| group | test | on the old code |
|---|---|---|
| facade | `db/mutex.test.ts` (fake driver) | 9 failed, 4 passed |
| facade | `db/tx-options.test.ts` (both backends) | 28 failed, 9 passed (after the data-only stubs; the first run failed on missing exports) |
| render | probe write on the render's transaction | write allowed (SQLite and PG) |
| render | another process writes during the render | SQLite: 503 `STORAGE_UNAVAILABLE` (busy, the 1c bug); PG: the mirror holds the other process's row |
| subject export, preview | probe write | write allowed; the preview opened no transaction |
| `admins` | three flows, two processes | `fulfilled, fulfilled`: no administrator left (PG) |
| `setup` | `createUser` against `importMirror` | two accounts (PG) |
Mutations (restored afterwards): lock taken in the caller's order fails 3 facade tests; lock removed from `PATCH /api/people/:id` fails the
route test, from `disableAccount` fails two, from `purgeAccount` fails one, from `createUser` or from the import fails the setup test.
Mutations of the review fixes (each restored byte for byte, logs in the scratchpad `m11f/logs2/mut-*.txt`):
- S1: leave out the `set_config` before the locks: 3 tests fail (the old timeout test, the new stall test, the watchdog test); leave out the
  restore after the locks: 1 fails (`lock_timeout` is `400ms` in the body, not the database's `1500ms`); leave out `this.check(f)`: the
  fake-driver test fails (the body ran on a transaction the watchdog had ended).
- S2: lock removed from `disableAccount`: the two `disableAccount` tests and the route-against-operator test fail, **the 1.2 s late one
  too** (the reviewer's mutation passed before); the same with the cap lowered to 500 ms fails `raced()` with "the hold ended by cap"
  while the main assertions would have passed (the vacuous case, now loud); the lock kept, the cap lowered and the second operator late:
  `raced()` fails (nothing was raced); `setup` lock removed from the import: two accounts, the test fails.
- S3: busy flag ignored (`return true`): 4 tests fail; no retry scheduled: 3 fail; no short busy wait: 2 fail (5 s per call); a second
  chain allowed: 1 fails; no warning in `checkpointWal`: the end-to-end purge test fails. Not observable by a test: cancelling the timer at
  `close()` (a retry that ran after the close would be refused `DB_CLOSED` anyway); the line is there so nothing dangles.
- S3, the reader's side (logs `m11f/logs3/mut-S3*.txt`): the sweep never asked: 3 tests fail (the reader empties the log, the failing read,
  the one checkpoint at top level); the sweep only after a success: the failing-read test fails (the log is not emptied in 8 s); the
  savepoint guard (`scope.peek`) removed: the savepoint test fails, because a spy on the handle's `checkpoint` sees the call that `whole()`
  then refuses (the pragma count alone could not tell); no retry after a `false`, re-run now that the two retry tests hold their reader by
  hand (a facade reader would sweep and hide the missing retry): the retry test and the schedule test fail.
- N1: the two new tests failed on the old code (the nested lock was accepted).
Final focused runs (HEAD of this work), passed / skipped, SQLite project `--project server` (with `SESHATLAS_TEST_DATABASE_URL` set, so the
PostgreSQL parts of the facade files ran) and the PostgreSQL project (`vitest.pg.config.ts`, `m11f_`); no failures in any file below:
| file | SQLite | PostgreSQL project |
|---|---|---|
| `db/mutex.test.ts` | 14 / 0 | 14 / 0 |
| `db/tx-options.test.ts` | 27 / 3 (3 backend-specific cases of a loop) | 27 / 3 |
| `db/exec.types.test.ts` | 7 / 0 | 7 / 0 |
| `db/sqlite.test.ts` | 46 / 0 | 46 / 0 |
| `db/pg.test.ts` | 32 / 0 | 32 / 0 |
| `people/m11-claims.test.ts` | 14 / 4 (PG-only) | 18 / 0 |
| `mirror/m11-claims.test.ts` | 4 / 1 | 5 / 0 |
| `professional`, `context`, `oauth`, `auth` `m11-claims.test.ts` | 8, 5, 16, 9 / 0 | 8, 5, 16, 9 / 0 |
| `readings/purge.test.ts` (sqlite-only file) | 3 / 0 | not run there |
| `entities/purge.test.ts`, `purge-client`, `purge-json` | 13, 3, 3 / 0 | `purge-json` 3 / 0 (the others are sqlite-only) |
| `rectify/purge.test.ts`, `rectify/m11-claims.test.ts` | 4, 13 / 0 | `m11-claims` 13 / 0 |
| `dbtool/copy.test.ts`, `dbtool/pg.copy.test.ts` (use `fixtures-dbtool.ts`) | 19, 18 / 0 | `pg.copy` 18 / 0 |
| `entities/m11-claims.test.ts` | 25 / 0 | 24 / 0, **1 fails**: `entities/list.ts:66`, an FTS `MATCH` (syntax error 42601), the raw-SQL port that is still to do (not this work) |
The first pass counted 20 failures of the entities and professional claims on PostgreSQL, all at `entities/store.ts:309` (`json_extract`);
the port of `3a7f04a` removed them, and the preview and subject-export probe tests pass (the reviewer's `proof-preview-pg.txt`, mine above).
Earlier runs of the first pass (history): `src/db` 346 passed, `mirror professional entities me` 772, `people` 119, `auth mirror account` 284.

## Found, not fixed
- **`SESHATLAS_MAX_USERS` across processes** (`assertRoom`: invite accept, `enableAccount`, PATCH enabling an account, `import --as`) is a
  check-then-write of the same shape and can be exceeded by one with two processes. It needs a third lock name (`room`); the brief says
  not to add one. Backlog H-H1-16.
- **The lock wait is bounded, not short (S1).** The first version had no `lock_timeout` and said the watchdog covered the wait; the review
  measured a holder that kept `admins` for 3 s holding the whole server for 3 s. The wait now ends at 5 s as a 503; for those 5 s the
  waiter's process still queues behind it (one gate).
- **N2, accepted: `admins` is wider than its rule.** `purgeAccount` takes it for every account purge (a member's self-delete, an already
  disabled account) and every `PATCH /api/people/:id` takes it, quota-only ones too, where the rule needs it only for a change to an active
  administrator. Across processes, a `seshatctl users delete` of any member makes a server PATCH wait for the whole purge transaction, now at
  most 5 s and then a 503. Narrowing it takes a read before the lock; not worth it while the wait is bounded, and in one process nothing
  changes (the gate already serialised these flows). `setup` is taken by `createUser` and the import into an empty instance only.
- **N4, acceptable as left: `SESHATLAS_MAX_USERS` across processes** can be exceeded by one, only by two processes at the same instant
  (`assertRoom`: invite accept, `enableAccount`, PATCH enable, `import --as`); `import --as` against setup is not a double claim (setup claims
  the oldest account without a passphrase and `--as` needs an existing account). Needs a `room` name; recorded in ADR-0149.
- **N5, a candidate for the stage 3 backlog: `bootAccounts` (`auth/accounts.ts`) is not a first-account claim.** The instance row is
  `onConflictDoNothing`, but its `freeUsername` naming of accounts without a name can still race between the server and `seshatctl` on
  PostgreSQL: a unique violation at boot, only for legacy rows with no username. Outside this task. The dev-passphrase path in `main.ts`
  goes through `createUser`, so it holds the `setup` lock and rechecks.
- **N6, acceptable: the purge preview is now one read-only transaction.** What it shows is unchanged (the same `ownEntity` and `plan`, on one
  snapshot); the cost is the root gate held for the whole plan, where other requests could interleave between its statements before. The
  plan is the work the purge itself does in one transaction.
- **A held-back checkpoint that no facade reader ends (S3).** A reader that is not a facade `readOnly` transaction (another tool holding
  the file, a `sqlite3` shell) and that ends after the purging process has closed leaves the purged text in the `-wal` file until the next
  checkpoint of any handle (a later purge's, or the last handle's close); the warning is the only report. A job tick would close it.
  Facade readers (render, subject export, preview) and a purger that stays up for 14 s are covered.
- **A lock that is not taken is not a guarantee**: nothing enforces that a new flow applying `assertNotLastAdmin` opens its transaction
  with `ADMINS_LOCKED` (the doc comment of `assertNotLastAdmin` says so).
- **`readOnly: true` is ignored inside a write transaction** (a savepoint cannot be downgraded). Every caller of the three read-only sites
  runs at top level today; one that wrapped a render in a write transaction would render with the write lock.
- **Test hooks that drop `opts`** and would silently turn an option into nothing. The five the review named are fixed (N3). Four more of
  the form `holder.tx = async (fn: never) => { holder.tx = original; ...; return original(fn) }` remain, each used once per test and none
  wrapping a flow with options: `llm/m11-claims.test.ts:330`, `packs/m11-claims.test.ts:86`, `readings/m11-claims.test.ts:~158` (`hooked`),
  `entities/transfer/m11-claims.test.ts:48`. They were outside the review's list and in files that the raw-SQL port also edits, so I left them.
- **The preview and subject-export probe tests pass on the `server-pg` project.** The first pass recorded them as failing at
  `entities/store.ts:309` (`json_extract`); `3a7f04a` ported it and the review re-ran them (`proof-preview-pg.txt`, 2 passed), as did I
  (`professional/m11-claims` 8 passed, `entities/m11-claims` 24 of 25). The one failure left there is `entities/list.ts:66`, an FTS `MATCH`
  (the same port, still to do), in the P7 test, not in the preview.
- `readings/purge.ts` has no preview, so there was nothing to convert there.
- Read-only candidates: every `db.tx` of `apps/server/src` was listed, block bodies and the expression or function-reference forms
  (`readings/store.ts:227` reindexes, `mcp/ctx.ts:172` `atomically` is `add_interpretation`'s write, `dbtool/copy.ts` loads a target):
  none is a pure read besides the three converted. The scanner of the first pass missed the expression bodies; the second grep did not.
- The subject export still has no per-person concurrency cap (backlog 1c, not part of this task).

## Not checked
- The whole suite and `corepack pnpm check` (the brief forbids them here): focused folders only, SQLite for `db`, `mirror`, `professional`,
  `entities`, `me`, `people`, `auth`, `account`; PostgreSQL for the claims files and `db`.
- A second PostgreSQL server version, a pooler (PgBouncer in transaction mode would break session-level assumptions; advisory
  transaction locks are fine with it, but nothing was tried).
- The web app and the Docker image (no UI string or built-in asset changed).
- `packages/cli` runs the same functions through `lib.ts`; its own tests were not run.
- The review fixes were checked on the focused files of the table above, not on the whole suite or `corepack pnpm check`.
- S3 with a real second process: the tests use a second handle on the same file (a second `openSqliteDb` or the second context of
  `otherProcess`), and a hand-held `BEGIN` on it, which is what SQLite sees of another process. The CLI-purges-then-closes pair is built
  from a purger opened with no retries and a facade `readOnly` reader on the other handle; no real `seshatctl` ran against a rendering
  server, and the cost of the reader-side checkpoint (one after each outermost read-only transaction) was not measured on a large log. The warning text was not
  read in a real server log, and the entity, account and rectification-case purges were not run against a held-back log (they call the
  one helper that the reading purge test covers).
- S1 and S2 against a hung or suspended `seshatctl` (Ctrl-Z inside its transaction): the holder in the tests is a session of the test's own.
- N-d with a `lock_timeout` set on the role or in the connection options (only `ALTER DATABASE` was tried; `pg_settings` reads the
  session's own value, so those should behave the same). N-b with a real `seshatctl` that exits while a server holds a writer or runs
  `backupTo`: the tests use two handles of one process.

## Files changed
`db/{exec,facade,mutex,sqlite,pg,pg-locks}.ts`, `db/{mutex,tx-options,exec.types,sqlite,pg}.test.ts`, `db/fixtures-tx.ts` (new);
review fixes: `readings/purge.ts` (`checkpointWal` warns), `entities/purge.ts` and `rectify/case-trash.ts` (use it), `readings/purge.test.ts`,
the five spies of N3;
`mirror/export.ts`, `mirror/import.ts`, `professional/subject-export.ts`, `entities/purge.ts`, `people/{routes,cli,purge}.ts`,
`auth/accounts.ts`, `auth/routes.ts`; `mirror/`, `professional/`, `entities/`, `people/` `m11-claims.test.ts`;
`docs/adr/0149-transaction-options.md`, `docs/handoffs/m11-contracts.md`, this file. Mutation anchors of
`scripts/mutation-user-scope.mjs`: all 19 still match once, none moved.

## Commits
1. `a4f66a4` feat(server): db.tx takes readOnly and lock options (facade, drivers, keys, tests)
2. `ab24c94` feat(server): the mirror render, the subject export and the purge preview are read-only transactions (+ `db/fixtures-tx.ts`)
3. `51b9fb8` fix(server): the last administrator holds across processes: every transaction that applies the rule takes the admins lock
4. `542669c` fix(server): the first account is claimed once across processes: setup and the import into an empty instance take the setup lock
5. the docs commit that holds this file: ADR-0149, contracts 2/4.5/5/9, the type pin in `db/exec.types.test.ts`, a comment in `entities/purge.ts`

After the review (the same branch, in this order):
6. `d117e1c` test(server): the five db.tx spies that dropped the options argument forward it (N3)
7. `019cae0` fix(server): a lock on a nested db.tx is refused (IN_TX): only the outermost transaction takes locks (N1)
8. `6c14bc1` fix(server): a PostgreSQL lock wait ends at lock_timeout (5 s), as a retryable busy, and the gate is free again (S1)
9. `e4d19f0` test(server): the two-process lock tests fail when the race was never set up (a late second flow no longer passes) (S2)
10. `07e25c7` fix(server): a purge's checkpoint that a reader holds back answers false, waits 100 ms not 5 s, retries in the background and warns (S3)
11. `21f4d82` docs: the notes of T3-F after the facade review
12. `dba06ba` test(server): type pin: Db.checkpoint() answers a boolean, never void
13. `430affc` fix(server): a read-only transaction that ends empties the log a reader held back, whichever process purged (S3, the reader's side)
14. the docs commit that holds this update (ADR-0149, contracts 4.5, this file)

## For the orchestrator: what to tick in `m11-stage3-backlog.md`
- Section 4, "H-H5-01 (import into an empty instance) and the setup claim": closed by the `setup` lock, commit 542669c (facade a4f66a4). The owner's choice was a
  transaction lock; the "CLI refuses when the server lock is held" alternative was not built.
- Section 4, "Last-admin check across processes on PostgreSQL (H-H1-03, PG part)": closed by the `admins` lock, commit 51b9fb8.
- Section 1c, "The mirror render holds the SQLite write lock for the whole render": closed by commit ab24c94 (the subject export and the
  entity purge preview are read-only too). The sentence "also: the subject export has no per-person concurrency cap" stays open.
- Stays open and should be written down: `SESHATLAS_MAX_USERS` across processes (needs a `room` lock); the raw-SQL port that is still to do
  (`entities/list.ts:66` FTS `MATCH`; `entities/store.ts:309` is done); the `bootAccounts` `freeUsername` race on legacy rows (N5, PostgreSQL
  only, a unique violation at boot); a held-back checkpoint that no facade reader ends and the last attempt of `close()` misses (S3: a foreign reader that outlives the purging process, or a writer or backup that outlasts the 5 s of that attempt; the warning is the only report).

## Commands to re-run
```
export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url)
cd apps/server
corepack pnpm exec vitest run --project server --maxWorkers=2 src/db/mutex.test.ts src/db/tx-options.test.ts src/db/exec.types.test.ts
corepack pnpm exec vitest run --project server --maxWorkers=2 src/mirror/m11-claims.test.ts src/professional/m11-claims.test.ts src/entities/m11-claims.test.ts src/people/m11-claims.test.ts
SESHATLAS_TEST_DB_PREFIX=m11f_ corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=2 src/mirror/m11-claims.test.ts src/people/m11-claims.test.ts
# the review fixes
corepack pnpm exec vitest run --project server --maxWorkers=2 src/db/sqlite.test.ts src/readings/purge.test.ts
SESHATLAS_TEST_DB_PREFIX=m11f_ corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=2 src/db/mutex.test.ts src/db/tx-options.test.ts src/db/pg.test.ts src/people/m11-claims.test.ts src/mirror/m11-claims.test.ts
```
