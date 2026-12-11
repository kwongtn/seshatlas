# ADR-0149: Transaction options: `readOnly` and the named locks `setup` and `admins`

Status: accepted, 2026-12-10 (M11 Tier 3, agent T3-F); amended the same day by [ADR-0155](0155-facade-items-after-tier-3.md)
(M11.4): a third name, `room`, for the `SESHATLAS_MAX_USERS` cap. Builds on [ADR-0138](0138-db-facade.md) (the `Db` facade), [ADR-0143](0143-pg-migration-runner.md)
(the advisory-lock keys), [ADR-0147](0147-claims-after-async-conversion.md) (claims) and [ADR-0148](0148-boot-and-storage-guards.md) (the
one-server lock). Contract: [m11-contracts.md](../handoffs/m11-contracts.md) sections 2, 4.5 and 5.

## Context
The facade's gate orders the statements of ONE process. Two things it cannot do:
- **A long read takes the writer's place.** On SQLite every transaction is `BEGIN IMMEDIATE`, so a mirror render holds the write lock
  of the file and a second process (`seshatctl`) that writes meanwhile waits `busy_timeout` and fails with `SQLITE_BUSY` (backlog 1c).
  On PostgreSQL (READ COMMITTED) a read made of many statements is not one snapshot against another process.
- **Check-then-write across processes.** On PostgreSQL two processes (the server and `seshatctl`) can each pass a check ("is the
  instance empty", "is there another administrator") before either writes. SQLite is safe: `BEGIN IMMEDIATE` is the file's write
  lock. The owner decided on 2026-12-09 that this is closed by **a transaction lock in the facade**, not by making the CLI refuse
  while a server runs and not by a unique "claimed" row per flow.

## Decisions
1. **`tx(fn, opts?: TxOptions)`**, `TxOptions = { readOnly?: boolean; lock?: TxLock | readonly TxLock[] }`, `TxLock = 'setup' | 'admins' | 'room'`
   (the closed list `TX_LOCKS` in `db/exec.ts`; an unknown name is a plain `Error` before any SQL). Everything else about `tx` is
   unchanged: the gate, the watchdog (`TX_HELD_TOO_LONG`, strict `TX_YIELDED`), the doom rule, `DbError` (no query, no parameters).
2. **`readOnly`: one snapshot that takes no write lock.**
   - SQLite: `PRAGMA query_only = ON`, then a deferred `BEGIN`. In WAL mode another process can write while this one reads one
     snapshot. `query_only` goes back OFF on every way out (commit, rollback, a failed `BEGIN`); `COMMIT` and `ROLLBACK TO` work under it
     (measured). A write fails with `SQLITE_READONLY`, which is mapped while a read-only transaction is open.
   - PostgreSQL: `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`. A write is SQLSTATE `25006` (a server that is itself read-only, a
     standby, gives the same code and the same answer: 500, as it did).
   - Both: a write is `DbError` kind `misuse`, code `TX_READ_ONLY`, and **dooms the transaction** like any failed statement (the one
     `misuse` that does; the facade's own refusals do not). To tolerate it, run the write in a nested `tx`.
   - A nested `tx` inherits read-only. `readOnly: false` inside a read-only transaction is refused (`TX_READ_ONLY`, before any SQL, the
     parent is not doomed). `readOnly: true` inside a write transaction is **ignored**: a savepoint cannot be downgraded, so the
     transaction stays what it was (the account export, if it were ever called inside a write transaction, would render in it).
   - **In-process writers still queue behind it**: one gate and one connection per database, so every other request of this server
     waits for a read-only transaction exactly as it waited for the old one. What changes is the OTHER process.
   - **A long reader holds a purge's checkpoint back (SQLite).** A read-only transaction takes no write lock, so a purge in the other
     process commits during a render, and its `wal_checkpoint(TRUNCATE)` then cannot empty the log: it waits out the handle's
     `busy_timeout` (5 s of a frozen event loop) and answers `busy = 1` with no exception, and the purged text stays readable in the
     `-wal` file until the reader ends (found by the facade review of 2026-12-10, S3, measured with two handles on one file). So
     `db.checkpoint()` returns a boolean, **never throws for this** (the purge has committed: a throw would turn it into a 5xx and
     the client's retry into a 404), waits 100 ms instead of 5 s, and on `false` the facade retries by itself, in the background,
     after 1 s, 3 s and 10 s: one chain at a time, from a timer that does not keep the process alive and that `close()` ends, with no
     caller waiting. Two cases are beyond the purger's own retries: `seshatctl users delete` purges and closes its database (the
     timer with it) while the server is still rendering, and a render can outlive the schedule. So the facade also asks for a
     checkpoint after every outermost `readOnly` transaction settles, whether it ended or failed: the reader that held the log back
     empties it when it ends, whichever process purged and whether or not that process is still there. That checkpoint is not
     deferred, and nobody is told of it: when the root gate is free it reaches the driver before `Root.tx` resolves, so a read-only
     call takes up to `CHECKPOINT_BUSY_MS` (100 ms) longer while another process still reads, and the event loop is frozen for that
     time (with no other reader it costs well under a millisecond); nothing is logged and its errors are swallowed. A `readOnly`
     transaction inside another one is a savepoint and asks for nothing. The last attempt is `close()`'s: with a retry pending it
     checkpoints once more as the last thing it does, waiting the handle's whole `busy_timeout` (5 s, with the event loop frozen for
     it; the CLI can afford that, and a server's shutdown has its own bound of 10 s), because the CLI's retries die with it.
     `checkpointWal` (the reading, account, entity and rectification-case purges all call it) logs one warning without a value of what
     was purged. PostgreSQL has no such log of ours: `true`, and neither the retries nor the reader-side checkpoint exist there.
3. **`lock`: named locks that make a check-then-write exact across processes.**
   - PostgreSQL: right after `BEGIN` and before `fn`, `SELECT pg_advisory_xact_lock($1)` for
     each name, in the order of `TX_LOCKS` whatever order the caller wrote, once each. One global order means two processes that
     take two names cannot deadlock. The lock is released by the end of the transaction, never by the caller. It is taken inside the body's
     scope, so a failure (including a timeout, below) rolls back and frees the gate as for any other statement.
   - **Why it closes the race.** A write transaction is `BEGIN ISOLATION LEVEL READ COMMITTED` (said explicitly, so a server whose default
     is another level cannot change it; tested by setting the database default to REPEATABLE READ). Each statement then sees every commit
     that finished before it started, so a check that is the first statement after the lock sees what the previous holder committed.
   - SQLite: nothing to take. `BEGIN IMMEDIATE` holds the file's write lock from the first statement, so another process's
     transaction cannot begin until this one ends (tested with two handles on one file).
   - **A lock on a read-only transaction is `misuse` (`TX_LOCK_READONLY`)**, written there or inherited. PostgreSQL would accept it, but
     the snapshot of a REPEATABLE READ transaction is taken by its first statement, which is the lock call itself, before the wait: after
     the wait it does not see what the previous holder committed (measured). The lock would look like a guarantee and be none.
   - **Only the outermost transaction takes locks.** A nested `tx` with `lock` is refused: `misuse`, `IN_TX`, before any SQL, and the
     parent is not doomed. The global order of `TX_LOCKS` holds for the names ONE call takes; a lock taken later, under locks or row
     locks already held, would escape it and two processes could deadlock (PostgreSQL would detect it, `40P01`, a 503, but nothing should
     rely on that). A lock taken in a savepoint also goes back with it when the savepoint is rolled back to (measured on PostgreSQL 19).
     No call site nests a lock; the facade review of 2026-12-10 (N1) asked for the refusal.
   - **Waiting holds the process's gate** and one connection (the transaction has begun): every other request of that process,
     `/readyz` and `close()` wait too. So the wait is **bounded**, as SQLite's `busy_timeout` bounds its own (5 s). Before the locks the
     driver sets `lock_timeout` to the smaller of `lockWaitMs` (default 5000 ms; an option of `openPgDb`, so a test can shorten it) and
     the operator's own `lock_timeout` when that is not 0 (a tighter setting is never loosened), per lock name (a transaction that names
     two can wait twice), with `set_config(..., true)`, which is local to the transaction, and puts the previous value back after the
     locks, so the transaction's own row-lock waits keep the server's setting. A lock not granted in time is SQLSTATE `55P03`, mapped to `busy` (retryable, a 503 with
     Retry-After); the transaction is rolled back and the gate freed.
   - **The watchdog does not bound it.** It reports a transaction held too long (`TX_HELD_TOO_LONG`, tests only), but its `ROLLBACK` queues
     behind the pending lock query on the same client, so the gate is freed only when that query ends: `lock_timeout` is what ends it.
     The body does not start on a transaction the watchdog ended while the lock was awaited. The first version of this ADR said the watchdog
     covered the wait; the facade review of 2026-12-10 (S1) measured a holder that kept `admins` for 3 s holding the whole server for 3 s.
4. **The lock table.** The key of a name is its 8 ASCII bytes as a big-endian int64 (the scheme of `SERVER_LOCK_KEY` and `MIGRATE_LOCK_KEY`),
   in `db/pg-locks.ts` (`TX_LOCK_KEYS`); a test pins the text, the decimal value and `pg_locks`' halves, and that all keys are distinct.

   | name | text | key | `classid` / `objid` in `pg_locks` | taken by | the check, as the first statement after the lock |
   |---|---|---|---|---|---|
   | `setup` | `SeshSetp` | 6009336169708745840 | 1399157608 / 1399157872 | `createUser` (`POST /api/setup`): `SETUP_LOCKED`; `mirror/import.ts` `writeRows` when there is no `--as` | `hasPassphrase` (setup), `assertEmpty` (import) |
   | `admins` | `SeshAdmn` | 6009336169406688622 | 1399157608 / 1097100654 | `PATCH /api/people/:id`, `disableAccount` (CLI), `purgeAccount` (so also `deleteAccount`, `DELETE /api/me`, `DELETE /api/people/:id`): `ADMINS_LOCKED` | `assertStillAdmin`, `assertNotLastAdmin` |

   | `room` | `SeshRoom` | 6009336169692622701 | 1399157608 / 1383034733 | `acceptInvite`, `POST /api/people/invites`, `PATCH /api/people/:id` with `status: 'active'` (with `admins`), `enableAccount` (CLI), `mirror/import.ts` `writeRows` with `--as`: `ROOM_LOCKED` (ADR-0155) | `assertRoom` |

   The constants `SETUP_LOCKED` and `ADMINS_LOCKED` are in `auth/accounts.ts` beside the checks they belong to, `ROOM_LOCKED` in `auth/invites.ts` beside `assertRoom`. Adding a name needs a row
   here, a key in `pg-locks.ts`, and its place at the end of `TX_LOCKS`.
5. **The read-only sites**: `renderMirror` (so also `exportMirror`: the route, `seshatctl` and the scheduled export; and `accountFiles`, the account export),
   `subjectExport` (its database half), `previewPurge` of entities (which ran as separate statements; it is now one transaction).
   `readings/purge.ts` has no preview. Each site's body was checked for writes (none, transitively) and each has a test that a write on
   its transaction is refused as `TX_READ_ONLY`.

## What is proved, and how
- `db/mutex.test.ts` (fake driver): lock order, once each, after `BEGIN`/`SAVEPOINT` and before the body, failure rolls back and frees
  the gate, the option rules. `db/tx-options.test.ts` (real SQLite and PostgreSQL 19): read-only refusal on both and a usable
  connection afterwards, one snapshot, the SQLite cross-process proof (a long read-only transaction leaves the file to a second handle,
  a plain one makes it wait and fail), the lost update without the lock and the serial result with it, release by commit and rollback, the
  order read from `pg_locks` (and that a caller's opposite orders do not deadlock), a lock on a nested transaction is refused and takes
  nothing, a lock that times out (busy at about the timeout, the process free again at once, also with a watchdog shorter than the
  timeout, and at the database's own `lock_timeout` when that is the tighter), `lock_timeout` back to the server's setting before the
  body, READ COMMITTED whatever the database default. Mutations: acquiring in the caller's order fails three tests; leaving out the
  `lock_timeout` fails three; not putting it back fails one (three with the operator's-value cases); `lockWaitMs` over a tighter
  database value, or the database value over a tighter `lockWaitMs`, fails one each.
- The call sites: `m11-claims.test.ts` of `mirror/`, `professional/`, `entities/` (probe on the transaction, and for the render a second
  process that writes during it), `people/` (three flows, two processes, each flow held before its first write; also with the second
  operator 1.2 s late), `mirror/` (setup against import). The hold ends when the window is proved open (both flows checked, or a waiter
  on the key in `pg_locks`) and each test asserts that it did (`raced()`): a second flow that comes too late fails the test, with or
  without the lock, instead of passing for want of a race. Each failed on the old code; removing the lock from any one site fails its
  test, also with the late second operator.

## Not done, and what a reader must not assume
- **A lock that is not taken is not a guarantee.** The list above is the list of flows that apply the rule today. A new flow that applies
  `assertNotLastAdmin` or claims the first account must open its transaction with the constant; nothing enforces it.
- **The `SESHATLAS_MAX_USERS` cap** (`assertRoom`) was a count of the same shape that this ADR left open; ADR-0155 adds the third name
  `room` and the flows that take it.
- **The wait is bounded, not short.** For up to 5 s per lock name the whole process of the waiter is stuck behind it (one gate): a long
  `seshatctl users delete` makes a server `PATCH /api/people/:id` answer 503 after 5 s. `admins` is also wider than its rule:
  `purgeAccount` takes it for every account purge (a member's, an already disabled one's) and every PATCH takes it, quota-only ones
  too, where the rule needs it only for a change to an active administrator. Narrowing it takes a read before the lock; accepted,
  because the wait is bounded and in one process nothing changes (the gate already serialised these flows). The same holds for the
  other long holders: `seshatctl import mirror` holds `setup` for its whole import transaction, and with `--as` it holds `room`
  instead (ADR-0155), so while it runs the server's invite, invitation accept and PATCH-enable answer 503 busy after 5 s. Bounded
  is the wait of each request, not how long such a holder keeps the lock. Since review T4-R4 that busy answer no longer counts
  against the accept's link throttle (ADR-0155 decision 1).
- On PostgreSQL `renderMirror` etc. read one snapshot of the database; the files and photos copied afterwards are not part of it.
- **A checkpoint that a reader holds back** is emptied when that reader ends if it is a facade `readOnly` transaction (a render, a
  subject export, a preview: the reader-side checkpoint), and by the purger's own retries when the read ends within 14 s. A writer
  of another process (a `BEGIN IMMEDIATE` with a write) or its `backupTo` (`VACUUM INTO`) holds `TRUNCATE` back as well, and nothing
  sweeps when they end (only outermost `readOnly` transactions do): the CLI's single attempt fails and its retries die with its
  `close()`. So `close()` makes one last attempt when a retry is pending, with the handle's whole `busy_timeout` (decision 2), which
  closes the case when that process lets go within 5 s. What is left: a writer or a backup that outlasts it, and a reader that is
  none of the above (another tool holding the file open, `sqlite3` by hand) that ends after the purging process has closed. The
  purged text then stays in the `-wal` file until the next checkpoint of any handle (a later purge's, a read-only transaction's, or
  the last handle's close); the warning is the only report. A job tick would close it and was not built. The price of the
  reader-side checkpoint is stated in decision 2: one `wal_checkpoint(TRUNCATE)` after each outermost read-only transaction.
