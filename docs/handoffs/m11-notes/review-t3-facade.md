> Copied from the 2026-12-10 session scratchpad when Tier 3 landed. The proof files, mutation logs and the throwaway copy of the clone that it names are not kept; the committed tests (`m11-claims.test.ts`, `tx-options.test.ts`, the dbtool and boot tests) are the standing proof.

# R-facade: review of the `db.tx` options (readOnly, named locks) and their call sites

Reviewer: R-facade (Opus, read-only), 2026-12-10. Judged the committed state of `m11-t3` at `903d916` (the facade files and the
call sites are unchanged since `3d11a5b`, which is what I started reading; the two later commits touch `main.ts`, the
`fragments` work and `entities/store.ts`). T3-F commits reviewed: `abff7df` (facade), `592910d` (read-only sites),
`e1400fd` (`admins`), `fcd697d` (`setup`). I read whole files at HEAD, not only the hunks. Mutations and proofs ran in a
throwaway APFS copy, `review-t3/facade-copy` (reset to HEAD, every mutation restored). PostgreSQL 19 is the shared container.
My scratch databases use the prefix `m11rf_`, except the facade tests, whose `pgScratch` hard-codes `m11f_` and drops its
databases itself. At the end no `m11rf_` or `m11f_` database was left (checked). Logs are in `review-t3/` as `mut-F*.txt`, `proof-*.txt` and `guards.txt`.

Counts: **0 blockers, 3 should fix, 6 notes.**

No run showed two administrators disabled, two first accounts, a deadlock or a broken connection with the committed code. Every
`admins` and `setup` site takes its lock on the outermost transaction, and its check is the first statement after the lock.

---

## Should fix

### S1. A lock wait has no bound. It holds the whole process's gate, and the watchdog does not end it (contrary to ADR-0149)
- **Where:** `apps/server/src/db/pg.ts:171-174` (`SELECT pg_advisory_xact_lock($1)`, no `lock_timeout`), `db/mutex.ts:233-251`
  (the lock runs inside `entered`, which races the watchdog), `db/mutex.ts:275-285` (the abort path awaits `rollback()` before
  it frees the gate). ADR-0149, decision 3, line 38 says: "the watchdog covers the wait and a failure rolls back and frees the
  gate as for any other statement".
- **Failure:** another session holds `admins` (for example a `seshatctl users delete` of a large account, or a `seshatctl`
  that was suspended with Ctrl-Z inside its transaction). A server request then takes the same lock: `PATCH /api/people/:id`
  (every PATCH, quota-only ones too), `DELETE /api/me`, or `DELETE /api/people/:id`.
  - That request waits on `pg_advisory_xact_lock` while it holds the server's root gate.
  - Meanwhile every other statement of the server queues behind it: all requests, `db.ping()` and so `/readyz`, and
    `close()` at shutdown. No limit applies.
  - On SQLite the same situation is bounded: `busy_timeout` 5 s, then `SQLITE_BUSY`, then a 503.
  - The watchdog does not help, even in tests. `ROLLBACK` is queued on the same `pg` client behind the pending lock query, so
    `TX_HELD_TOO_LONG` surfaces and the gate is freed only when the other holder ends. The body also starts after the
    watchdog has fired. Its first statement is refused with `TX_FINISHED`, so no SQL runs, but code before that statement
    would run.
- **Proved** (`proof-stall.txt`):
  - Setup: a raw client held `admins` for 3 s, and `openPgDb(..., { txFailMs: 500 })` ran
    `db.tx(..., { lock: 'admins' })`, then `db.ping()`.
  - Result: `body ran at 3055`, `tx rejected TX_HELD_TOO_LONG at 3056`, `ping (root statement, /readyz) resolved at 3056`.
  - Expected: a rejection at about 500 ms, and the ping right after it.
- **Smallest fix:**
  - In `lock` (pg.ts), before the loop, run `SELECT set_config('lock_timeout', '5s', true)` (parity with SQLite's
    `busy_timeout = 5000`). After the loop, run `SELECT set_config('lock_timeout', <the previous value>, true)`, so the
    transaction's own row-lock waits keep the server default.
  - `55P03` is already mapped to `busy`, which is a 503 with Retry-After (`tx-options.test.ts` "a lock that times out" proves
    the mapping and the clean rollback).
  - Correct the ADR sentence: the watchdog reports a lock wait but cannot end it.
- **Note:** contracts 4.5 and ADR-0149 "Not done" do record "no `lock_timeout`". What they get wrong is that the watchdog
  bounds the wait, and they do not say that the whole server, not only the one flow, waits with no limit.
- **Why it is not a blocker:**
  - The wait lasts as long as the other holder's transaction. It has no limit only when that holder is suspended or hung.
  - The same stall of the whole server existed before T3-F: a row-lock wait under the root gate does the same. T3-F widens
    what can start it, from the same rows to any flow that takes the same lock name.
  - The absence of a `lock_timeout` is a recorded decision.
  - The proof is the reason to fix it, not to block on it.

### S2. The two-process call-site tests can pass without the lock (vacuous under load)
- **Where:**
  - `apps/server/src/db/fixtures-tx.ts:92-146` (`bothChecked`: the first flow waits for the second flow's first write, at most
    `ms`, then goes on alone).
  - The assertions are only `expect(hook.arrivals()).toBeGreaterThanOrEqual(1)`: `people/m11-claims.test.ts:375, 396, 416`
    and `mirror/m11-claims.test.ts:285` (cap 4000 ms).
- **Failure:** with the lock removed, the test still passes if the second process reaches its check later than the cap, for
  example on a loaded machine. The first flow then commits alone, and the second sees its commit. The test cannot tell "the
  second waited for the lock" from "the second came late". It is not flaky on correct code, but it does not guard the lock.
  `tx-options.test.ts` `race()` does this right: it waits until `lockState(...).waiting > 0` or the second has read.
- **Proved:**
  - Lock removed from `disableAccount`: the first two-process test fails with `['fulfilled','fulfilled']`
    (`mut-F3a-admins.txt`).
  - Same mutation, with the second `disableAccount` started 1.2 s later (past the 1000 ms cap): the test **passes**
    (`mut-F3b-admins-delayed.txt`).
- **Smallest fix:**
  - In `bothChecked`, also end the hold when `pg_locks` shows a waiter on the key (`granted = false`; the query is
    `lockState`, which could move into `fixtures-tx.ts`).
  - Poll from inside the held transaction with its own `tx.rawRows`: it joins the frame by async context, so it does not
    queue on that process's root gate.
  - Record which of the two happened, and assert `arrivals() === dbs.length || waiterSeen`.
  - Without the lock, the hold then ends only when both arrive.
  - A late second flow now fails the assertion, with or without the lock, instead of passing silently. That is the honest
    result, because the race was never set up.
  - Pair the change with a larger cap, about 8 s (the `until()` limit of `tx-options.test.ts`), so that only a loaded
    machine fails it, and it fails loudly.

### S3. A purge in one process during a read-only render in another leaves the purged text in the WAL, and nothing reports it
- **Where:** `apps/server/src/db/sqlite.ts:180-182`: `checkpoint()` runs `wal_checkpoint(TRUNCATE)` and drops the result row.
  Its contract in `db/exec.ts:91` is "so purged text does not stay in the write-ahead log". Callers: `people/purge.ts:177`,
  `readings/purge.ts:155` (`checkpointWal`), `entities/purge.ts:675` and `rectify/case-trash.ts:127`.
- **Why it is new:** before `592910d` a render held `BEGIN IMMEDIATE`, so another process's purge could not even begin
  (`SQLITE_BUSY`). Now the render is a long WAL reader that does not block writers, by design. The purge therefore commits.
  Its `TRUNCATE` checkpoint then runs the busy handler for the whole `busy_timeout`: 5 s, synchronously, which freezes the
  purging process's event loop. It then returns `busy = 1` without an exception, and the purged rows stay readable in the
  `-wal` file.
- **Pairs that reach it:**
  - `seshatctl export mirror`, or an account export, running while the server purges (`DELETE /api/me`, an entity or
    reading purge, `DELETE /api/people/:id`).
  - The server's scheduled export or subject export running while `seshatctl users delete` purges.
- **Proved with better-sqlite3** (`proof-checkpoint.txt`): two handles on one WAL file. Handle A has `query_only` on, a
  deferred `BEGIN` and one read. Handle B inserts and deletes `SECRET-PURGED-TEXT`, then runs `wal_checkpoint(TRUNCATE)`.
  Results:
  - The checkpoint returned `[{"busy":1,"log":4,"checkpointed":2}]` after 1106 ms (`busy_timeout` 1000), with no exception.
  - The `-wal` file was 16512 bytes and still contained the secret.
  - After A committed, the checkpoint gave `busy 0` and the WAL was 0 bytes.
- **Smallest fix:**
  - In `checkpoint()`, read the row. When `busy` is 1, return false. The caller then logs a warning without values and
    retries later, for example at the next job tick or once the export queue is idle.
  - Do not throw: every caller runs after the purge transaction has committed. A throw would turn a successful purge into a
    5xx, and the client's retry would then get a 404.
  - Separately, a shorter busy wait for the checkpoint would stop a purge from freezing the event loop for 5 s.
- **How sure:** proved for the SQLite mechanism; the call-site pairing is read.

---

## Notes

- **N1. The lock order holds only within one `tx()` call.**
  - `orderedLocks` (`db/mutex.ts:137-143`) sorts the names of one call.
  - A nested `tx` may take `setup` while its outer transaction holds `admins`, or after the outer one took row locks. Two
    processes could then deadlock.
  - PostgreSQL would detect it: `40P01`, which is `busy`, a 503. Nothing hangs. No call site nests a lock today.
  - Cheapest guard: refuse `lock` on a nested `tx` (`misuse`). The ADR's own rule is "outermost" anyway.
- **N2. `admins` is wider than the rule.**
  - `purgeAccount` takes it for every account purge, also a member's self-delete and an already disabled account (where
    `assertNotLastAdmin` returns early). `PATCH /api/people/:id` takes it for quota-only changes too.
  - Across processes, a `seshatctl users delete` of any member therefore makes a server PATCH wait for the whole purge
    transaction, and with S1 the whole server waits too. In-process nothing changes, because the gate already serialised
    these flows.
  - It is acceptable once S1 bounds the wait. Otherwise take the lock only when the target is an active administrator,
    which needs a read before the lock.
  - `setup` is taken only by `createUser` and the import into an empty instance, so it blocks nothing else.
- **N3. Spies on `db.tx` in tests that still drop `opts`.** They are mostly not `Once`, so they stay active for every
  transaction of the test:
  - `professional/m11-claims.test.ts:110` (`atFirstTx`)
  - `context/m11-claims.test.ts:85`
  - `oauth/m11-claims.test.ts:75`
  - `auth/m11-claims.test.ts:243` (`Once`)
  - `dbtool/fixtures-dbtool.ts:160`

  I checked the requests made under each: none runs a flow with options today (the professional ones are entity purges and
  reports; `purgeEntity` has no options; `createUser` is not under the auth spy). The day one does, the option silently
  disappears in that test. Fix: `async (fn, opts) => real(fn, opts)`. No production wrapper of `db.tx` exists (grep).
- **N4. `SESHATLAS_MAX_USERS` across processes is acceptable as left.**
  - `assertRoom` covers invite accept, `enableAccount`, PATCH enable and `import --as`.
  - A soft cap can be exceeded by one, only by two processes at the same instant. It is documented in ADR-0149 "Not done"
    and in the T3-F notes, and needs a `room` name.
  - `import --as` racing setup is not a double claim: setup claims the oldest account without a passphrase, and `--as`
    needs an existing account.
- **N5. `bootAccounts` (`auth/accounts.ts:191`) is not a first-account claim.** The instance row is `onConflictDoNothing`.
  Its `freeUsername` naming of accounts without a name can still race between the server and `seshatctl` on PostgreSQL. The
  outcome is a unique violation at boot, only for legacy rows with no username. That is outside T3-F's scope and only a
  candidate for the backlog. The dev-passphrase path in `main.ts` goes through `createUser`, so it holds the lock and rechecks.
- **N6. The purge preview is now one read-only transaction** (`entities/purge.ts:495-514`).
  - What it shows is unchanged: the same `ownEntity` and `plan`, now on one snapshot.
  - Its cost: the root gate is held for the whole plan, where before other requests could interleave between its
    statements.
  - The plan is the same work the purge itself already does in one transaction, so the cost is acceptable.
  - On PostgreSQL the preview and subject-export probe tests now pass at `903d916`, after `32a97ef` ported
    `json_extract` (`proof-preview-pg.txt`: 2 passed). The T3-F notes still record them as failing on `server-pg`.

---

## Looked at and found sound

- **SQLite `query_only` on every way out**
  - `begin` sets it on before a deferred `BEGIN` and resets it if `BEGIN` fails.
  - `commit` and `rollback` reset it in `finally`, so it is also reset when `ROLLBACK` throws, and when SQLite has already
    ended the transaction (`inTransaction` false).
  - `TX_HELD_TOO_LONG` goes through `rollback`. A nested `tx` does not touch it: savepoints do not call `begin`, `commit`
    or `rollback`.
  - `close()` while a read-only transaction is open queues behind it (`whole`, root gate). Called inside, it is refused
    `IN_TX`.
  - Proved by mutation: dropping the reset in `commit` fails 4 tests of `tx-options.test.ts` and 4 of
    `mirror/m11-claims.test.ts` (`mut-F2-queryonly.txt`).
- **Nothing outside the transaction runs while `query_only` is on.**
  - `ping` (root `rawRow`), `checkpoint`, `backupTo` and `integrityCheck` (`whole`) all take the root gate.
  - A root statement inside the body joins the frame by async context. It is then part of the read-only transaction, which
    is correct.
  - No production code calls `sqliteClient` (grep).
  - The one driver flag is safe because the gate allows one top-level transaction per connection, and `mapError` reads it
    while it is still set (`Engine.failed` runs before `commit` or `rollback`).
- **The SQLite snapshot.** In WAL mode a deferred transaction's snapshot is fixed by its first read and kept until it ends.
  `tx-options.test.ts` ro4 and ro6 prove it against a second handle.
  - `:memory:` has one connection, so nothing can interleave.
  - A file where WAL could not be set would fall back to a rollback journal. A long reader then makes the other process's
    commit wait for `busy_timeout`. That is the old behaviour, not a regression.
  - A read-only file system fails at open (`openSync(file, 'a')`), before any of this.
- **Nesting rules**
  - A nested `tx` inherits read-only.
  - `readOnly: false` inside a read-only transaction is refused before any SQL, without dooming the parent.
  - `readOnly: true` inside a write transaction is ignored.
  - Any lock where the transaction is read-only, inherited or asked for, is refused with `TX_LOCK_READONLY` before the gate.
  - `TX_READ_ONLY` from a statement dooms the frame (`Engine.failed`); the facade's own refusals do not.
  - All of this matches ADR-0149 and the tests.
- **PostgreSQL**
  - The explicit `READ COMMITTED` changes nothing on a default server.
  - `REPEATABLE READ READ ONLY` is set per transaction, so a pooled client comes back clean.
  - `25006` maps to `TX_READ_ONLY` (a standby gives a 500, as it did before).
  - A failure while taking the lock (`55P03`, a lost connection) rolls back through `rollback()`, which destroys the client
    if `ROLLBACK` fails. The "lock that times out" test shows no session left idle in a transaction.
  - The lock is the first statement after `BEGIN`, and under `READ COMMITTED` the check after it sees the previous holder's
    commit: PostgreSQL releases the lock after the commit is visible.
- **Lock keys and parameters.** The keys `SeshSetp` and `SeshAdmn` differ from `SeshMigr` and `SeshServ`.
  - The value is passed as a BigInt. node-postgres 8.23.1 sends it as `toString()` text, so it is never a JS number and
    cannot overflow.
  - The untyped parameter can resolve only to `pg_advisory_xact_lock(bigint)`, the one-argument overload, which is the
    same pattern as `SERVER_LOCK_KEY` in `boot-pg.ts`.
  - The keys share the bigint key space with the session locks (`objsubid` 1), and all four are distinct.
- **Savepoints.** ADR-0149 says that a lock taken in a savepoint goes with a rollback to it, and a test pins that. No call
  site depends on the opposite: every lock is taken on the outermost transaction.
- **Lock order.** Mutation: keeping the caller's order fails 3 tests (`mut-F1-order.txt`), the PostgreSQL deadlock test with
  `40P01` among them.
- **`admins` sites.** I traced every write to `users.role` and `users.status`, and every `DELETE FROM users`:
  - `PATCH /api/people/:id` (`people/routes.ts:138-171`): lock, then `assertStillAdmin`, then `assertNotLastAdmin`.
  - `disableAccount` (`people/cli.ts:76-91`).
  - `purgeAccount` (`people/purge.ts:80-170`): reached from `DELETE /api/me`, `DELETE /api/people/:id`, `deleteAccount`, and
    `packages/cli/src/users.ts` through `lib`.
  - `resetAccount --make-admin`, `enableAccount` and `createUser` only add administrators. `acceptReset` changes no role or
    status. No job removes an administrator.
- **`setup` sites**
  - `createUser`: the hash is computed before the transaction, and `hasPassphrase(tx)` is the first statement after the lock.
    It covers `POST /api/setup` and the dev passphrase in `main.ts`.
  - `writeRows` without `--as` (`mirror/import.ts:826-927`): `assertEmpty(tx)` is the first statement after the lock.
  - No other path inserts a first account (grep `insert(users)`: invitations, setup, import).
- **The read-only bodies have no writes, followed transitively.**
  - `readMirror`: `instanceDoc`, `settingsDoc` and `userNow` only read. The audit insert of `exportMirror` comes after the
    render.
  - The subject export's database half, including `clientTimeline`: its audit insert comes after the transaction.
  - `plan` with `ownEntity`.
  - No `FOR UPDATE`, `nextval` or temporary table appears in them.
  - Every caller (route, `seshatctl`, scheduled export, account export) calls at top level, so the option is never ignored.
- **Couplings**
  - `check-user-scope`, `check-sql-portability`, `check-db-access` and `check-async-misuse` pass on the copy
    (`guards.txt`).
  - `mcp/architecture.test.ts` and `db/exec.types.test.ts` pass, 19 tests.
  - The mutation anchors in `mirror/export.ts` (two) and `entities/store.ts` (one) each still match exactly once.

## Could not check

- The full suite and `corepack pnpm check`. I ran only the guards and the focused files above.
- A pooler (PgBouncer). A second PostgreSQL version.
- `seshatctl` as a real separate process. I used the test's second context, as T3-F did.
- Whether node-postgres could send `ROLLBACK` while a lock query is pending if the code used `client.query` cancellation.
  The facade does not use it.
- The other two-process tests (`setup` against import) under the same delay mutation. The pattern is identical, so I
  inferred the result and did not run it.
- The exact ordering of lock release against commit visibility inside PostgreSQL is from the PostgreSQL source and docs as
  I know them. `race()` in `tx-options.test.ts` measures it.
