# ADR-0148: Boot and storage guards: one opener, the one-server lock, a database that goes away

Status: accepted, 2026-12-10 (M11.1, agent T3-N2); amended the same day after an independent review (should-fix S1 to S4, notes N1 to
N12, and guard (f)); the amendments are folded into the text below. Plan: `docs/ideas/m11-postgres.md` 3.2 and 6.3. Builds on
[ADR-0138](0138-db-facade.md) (the `Db` facade and `DbError`), [ADR-0143](0143-pg-migration-runner.md) (the runner and the lock keys)
and [ADR-0146](0146-backend-switch.md) (the backend switch). How to run and test it: [m11-boot.md](../handoffs/m11-boot.md).

## Decisions
1. **One opener.** `openDb(config, paths, log, options?)` in `db/open.ts` opens the database the configuration names, after
   `assertBackend(config)`. `openDb(file)` stays for the tests that pass `dbFile`. `createContext` makes the logger first (the
   opener writes to it), then calls the opener; the server passes `{ server: true, onLockLost }`, `lib.ts` (seshatctl) passes
   nothing. PostgreSQL lives in `db/boot-pg.ts`, imported on demand, so a SQLite deployment never loads `pg`. The guards that
   need no driver live in `db/storage-guards.ts`.
2. **The order on PostgreSQL.** Every refusal is a named check with a plain message that holds no value.
   1. Wait until the server answers (guard d): an outage is retried every 2 s for 60 s with one log line per attempt (the SQLSTATE
      or socket code, nothing else); a refusal that waiting cannot mend (wrong login, no such database, TLS) fails at once.
      Then exit 1 with "PostgreSQL at host:port did not answer within 60 s". What is waited on: a socket error, a SQLSTATE of class
      08, of class 53 (no connection, memory or disk left) or 57P01 to 57P05, and the driver's own codeless texts for a connect
      timeout or a connection that went away (matched whole, so a bug whose message holds the word "ended" is not an outage). The
      same window covers the steps below: a server that goes away, or has no connection to give, between two of them is waited for
      too, and the start begins again from the probe after the lock of the failed try was given back. A refusal waiting cannot
      mend, a file error, a bug and any error of ours end it at once. The one error of ours that is waited on is a `DbError` of kind
      `busy` or `unavailable` (`isRetryable`): the pool step, `openPgDb`'s ping, makes one of an unreachable server. A driver error is
      only what the server sent (`pg.DatabaseError`), an outage, or a TLS refusal: an `EACCES` of a file is not "PostgreSQL could not
      be used".
   2. The server only: take the one-server lock (guard c). Refused with exit 78: "Another Seshatlas server is already running on
      this PostgreSQL database". seshatctl takes no lock, so it may run beside a server.
   3. Read the state with the migration login (`SESHATLAS_DATABASE_MIGRATE_URL`, else the main one): `empty` is no `users` table
      or no row in it; `noUsersTable` is no `users` table at all; `pending` is "the code has a migration the journal lacks, or the
      role may not read the journal"; `serverRunning` is "a session holds the one-server lock", read from `pg_locks` (a read: a
      try-lock would hold the lock for an instant and a server starting in that instant would be refused).
   4. Guard (f): `<data>/.storage-backend` says `postgres` and there is no `users` table: the database was dropped and made again, or
      the URL names another one. Exit 78 for the server, an error for seshatctl, before anything is written, with a message that
      names `<data>/.storage-backend` as the file to delete if the empty database is meant. **Deviation from the first spec,** which
      said "empty" (no table or no row): the guard fires only when the table is ABSENT, because the marker is written at the first
      start and the first `users` row only comes with `POST /api/setup`, so "empty" would refuse a plain restart before the first
      account (a trap found before it was built; the process test `guard (f) does not fire on a restart before the first
      account` keeps it open). A migrated database without an account starts; a typo that names another migrated database also
      starts (the table is there), which no guard can tell from a restart. It runs before guard (a): its advice, restore the
      database, is the safer one when a folder that was PostgreSQL's also holds an old `db.sqlite`.
   5. Guard (a): `empty` and a `db.sqlite` that is not empty in the data folder: exit 78, "run `seshatctl db migrate` ... or move
      db.sqlite away if it holds nothing you need". It runs before anything is written to the database.
   6. If `pending`: seshatctl (not the server) refuses when a server holds the lock, "stop the server first": a newer seshatctl would
      otherwise migrate the schema under an older running server. Then wait for a migration somebody else is running, polling the
      migration lock for 60 s (a bound on the wait, not on the migration), read again, and only then `migratePg`. A role that may
      read and write but not create (no migration login given) starts on a migrated database without calling the runner, which it
      could not: `CREATE SCHEMA IF NOT EXISTS` needs CREATE on the database even when the schema is there (42501).
   7. The runtime login reads one table (`SELECT 1 FROM users LIMIT 0`) before the pool opens. A role that was never granted the tables
      the migration role made would otherwise start and answer 500 to everything; it is refused with exit 78, the code 42501 and the
      grants to give. (Amended by [ADR-0154](0154-pg-leaks-and-boot-checks.md), 2026-12-11: the sweep covers every table of the schema,
      SELECT, INSERT, UPDATE and DELETE, and the refusal names the tables; the read of `users` stays behind it. The start also refuses a
      database that is not UTF8 or not in byte order, and `waitForPg` waits on a COMMIT whose reply was lost.)
   8. `openPgDb`; then, for the server only, the marker; then `db.close()` is wrapped to release the lock after the pool. A marker
      that cannot be written (EACCES, ENOSPC) ends the start with a message that names the data folder, after the pool is closed.
   SQLite checks the marker first (guard b: no URL but `<data>/.storage-backend` says `postgres`: exit 78, "this folder was last
   used with PostgreSQL", naming the file and saying it may be deleted if the folder never held a diary on PostgreSQL), then opens as
   before. The marker is written once, after the first successful start of the SERVER on PostgreSQL, mode 0600, and holds the word
   `postgres`. seshatctl never writes it: it takes `SESHATLAS_DATABASE_URL` from its shell, and a stray URL must not turn the SQLite
   folder it was pointed at away from the next start.
   Guard (e): a database newer than the code is accepted, as SQLite accepts one. `pending` uses the runner's own skip rule
   (`lastMillis >= folderMillis`), so a journal that is ahead needs nothing.
3. **Exit codes of the server.** 78 (EX_CONFIG): a `ConfigError` or a `StorageGuardError` (a refused start). 1: storage that
   cannot be used (`StorageUnavailableError`: unreachable, wrong login, a migration that failed), the lock lost for good, or a bug.
   Both kinds print their message only, never the error object; a driver error is reduced to its code and a fixed hint, so no
   connection string, user or server text reaches the console. A migration failure keeps `MigrationError`'s own message.
4. **The one-server lock, and what happens when its connection drops.** The lock is `pg_try_advisory_lock(SERVER_LOCK_KEY)` on a
   `pg.Client` of its own (a pool closes an idle client after 10 s and the session lock goes with it). A restart of PostgreSQL or a
   dropped network drops that connection and with it the lock. The brief's safe default, "exit 1", would turn every routine
   PostgreSQL restart into a restart of the server, and the pool recovers from such a restart by itself (decision 5). So the lock is
   **taken again**, once a second, for as long as it takes:
   - PostgreSQL is down or restarting (a connection error or a SQLSTATE of class 08, 53 or 57): keep trying. The server answers 503
     meanwhile, and nobody else can start against a database that is down.
   - the lock is free: it is held again, a line says so, nothing else happens.
   - another server holds it, or the retry fails for a reason waiting cannot mend, or the retake itself breaks: `onLost` runs once
     (main.ts logs it and shuts down with exit 1). A server must not go on without the lock. A second server could have started in
     the gap; it is the one that keeps the database.
   One loop at a time; `release()` sets its flag before it ends the connection, so a deliberate close never starts a retry, and a
   `release()` that lands while a retake is connecting gives the lock back when the connection comes up; the timers are unref'd. The
   window in which no lock is held is the retry interval plus the outage.
   **A connection that nobody talks to.** Nothing else uses the lock's connection, so it would be the first to go unnoticed: a
   database or a provider that sets `idle_session_timeout` ends it on a schedule, and a half-open socket (a failover, a NAT that
   dropped its mapping) is not noticed for the operating system's two hours. The lock session therefore sets
   `idle_session_timeout = 0` and `tcp_keepalives_idle/interval/count = 30/10/3` on itself (any login may; a setting the platform
   refuses is skipped with a warning), the client asks for TCP keepalive after 30 s and gives no query more than 10 s
   (`query_timeout`), and a `SELECT 1` heartbeat every 15 s (unref'd, never overlapping, stopped by `release()`) ends a connection
   that does not answer within 10 s, which starts the retake. Proved on PostgreSQL 19 with a database that ends idle sessions after
   2 s.
   Proved with fakes by `db/boot-pg.test.ts` (every branch of the loop, the heartbeat, a release during a retake's connect), and on a
   real PostgreSQL by the same file and by `db/boot-process.test.ts` (the lock's backend ended from another session, and the lock
   taken by a thief in the gap, on a real server process). Ending the lock's backend is **not** destructive when it is done as the
   tests do it: one `pg_terminate_backend` whose statement names the pid, the database and the application `seshatlas-lock` of that
   session, inside the test's own scratch database, on the shared container. Only stopping and starting PostgreSQL is destructive:
   those two cases run only in a container of their own (`SESHATLAS_TEST_OUTAGE_CONTAINER`) and are skipped in the `server-pg`
   project.
5. **A database that goes away while the server runs.** One error boundary, `toProblem` in `http/dispatch.ts`: a `DbError` of kind
   `busy` or `unavailable` becomes HTTP 503 with `Retry-After` (1 s for contention, 5 s for an outage) and the problem
   `SERVICE_UNAVAILABLE` with the finding `STORAGE_UNAVAILABLE`. A `DbError` of kind `misuse`, a constraint nobody caught and an
   unknown error stay 500 `INTERNAL`. `/readyz` pings the database and gives the same problem; its other 503 (no decks) keeps its
   short body. The pool reconnects by itself, so the server answers again the moment the database does (tested with a stopped and
   restarted container). SQLite's `SQLITE_BUSY`, a 500 until now, is a 503 too. The log gets one line per five seconds of outage.
   **Wire form, a deviation from the brief:** the brief names the code `STORAGE_UNAVAILABLE`. The core error table
   (`packages/core/src/errors.ts`) has no such code and `packages/core` and `apps/web` were not this task's paths, so the answer uses
   the existing `SERVICE_UNAVAILABLE` (503, already in `COMMON_ERRORS`, already retried and translated by the web client) plus a
   finding. To make it a code of its own later: add `STORAGE_UNAVAILABLE: [503, '...']` to `ERRORS` and to `COMMON_ERRORS` in
   `packages/core/src/api/spec.ts`, add `error.STORAGE_UNAVAILABLE` to `apps/web/src/lib/i18n/{en,zh-CN}/common.ts` (then
   `corepack pnpm i18n:zh-tw`) and to `KNOWN` in `apps/web/src/lib/errors.ts`, and change `storageUnavailable()` in
   `http/dispatch.ts` to `new AppError('STORAGE_UNAVAILABLE')` without the finding. One function builds the answer.
6. **The log.** `log.ts` gets an `err` serializer (also for `error`): a `DbError` keeps kind, code, backend, table, constraint and
   columns; an error from Drizzle, `pg` or better-sqlite3 is reduced to its code and the names of the table, column and
   constraint (statement, bound values, `detail`, `where` and `cause` never reach a line); any other error keeps its message,
   code and a shallow cause. `sessionSecret`, `setupToken`, `devPassphrase` and `fieldKey` join the redacted paths, and a
   top-level `password` (the database password lives in `database.password`). A `SyntaxError` keeps its type only (V8 quotes the
   text that failed to parse in its message and stack) and a thrown value that is not an `Error` logs its `typeof` only. A marker
   string put through failing statements on both backends never reaches a line (`db/error-log.test.ts`, `log.test.ts`).
7. **Shutdown.** One idempotent sequence (`main.ts`): stop the scheduler, close the HTTP server (requests in flight finish),
   `await app.db.close()` (on PostgreSQL the pool, then the lock), exit with the code of the first reason (0 for a signal, 1 for a
   lost lock); a timer ends the process after 10 s, and a second SIGINT or SIGTERM ends it at once (exit 1). `closeDataDir` awaits
   `db.close()` as before. `createContext` closes a database it opened when a later step of it fails (the pool and, for the server,
   the lock would otherwise outlive the failure); a database it was handed stays its owner's.

## Consequences and limits
- **Detection bounds of a dead lock connection** (decision 4): the client notices within about 25 s (the 15 s heartbeat plus the
  10 s limit), and the server ends a backend whose peer has gone by keepalive in about 60 s (30 + 3 x 10 s). A backend that this
  process left behind (its client dropped the connection on a heartbeat failure, the network is still cut) can keep holding the
  lock for up to that minute: the retake then finds the lock held, calls it another server and the process exits 1, and the
  supervisor's restart meets the same held lock (exit 78, "already running") until the old backend is gone. That is under a
  minute of refusals, not hours, and it ends by itself. A retake that recognises its own zombie (by the application name and the
  pid it saw) was not built: it would have to tell its own backend from a second server's, and it is a refinement of a rare case.
  The lock needs a direct connection or a session-mode pooler: a pooler in transaction mode breaks session advisory locks.
- A 503 means the request did not complete, with one exception: a connection lost at the very instant of `COMMIT` can leave the
  outcome unknown, and the answer still says "try again in a moment" (a retry may repeat a write that happened; mapping a
  connection error raised by `commit` to a 500 or a distinct finding would be the fix; not done, review N5). Also from review N5:
  on SQLite a handler that writes outside a transaction and meets `SQLITE_BUSY` on its second statement now answers 503 after a
  partial write (a 500 before); `jobs/audit.ts` `audit()` writes through `app.db` outside the caller's transaction, so an outage
  between a committed change and its audit row gives a 503 after a committed change and no audit row; a correct passphrase whose
  transaction fails during an outage has counted a throttle attempt already, so retrying through an outage piles up failures; and
  `apps/web/src/lib/charts/export.ts` maps any `SERVICE_UNAVAILABLE` to "took too long". (Closed by ADR-0155, 2026-12-11: a
  connection lost at `COMMIT` is the `DbError` kind `outcome_unknown` and the answer `503 OUTCOME_UNKNOWN` without Retry-After; the
  session, consent-text and annotation audit rows are written in the transaction of their change; the other `audit()` sites are
  listed there.)
- Guard (a) judges `db.sqlite` by its size, not by its contents (no driver here): a journal that was only ever opened counts. The
  message names the way out. Guard (a) also fires for a migrated database that holds no account. Guard (f) fires only for a database
  with no `users` table at all (decision 2, item 4); the first start of a folder, and a start after the marker was deleted, are
  never refused by it.
- The marker is the only memory a folder has of PostgreSQL. A folder whose diary was copied to PostgreSQL by a tool that does not
  write it (`dbtool`, and the `seshatctl db migrate` built in Tier 4: ADR-0151 decision 10, the tool never writes the marker) has none until the server first starts on it; a rule "a non-empty
  `db.sqlite` and no marker is refused" would refuse that legitimate start, so there is none.
- `Scheduler.stop()` does not wait for a tick that is running, so a backup in flight when `db.close()` runs fails with `DB_CLOSED`
  (as before on SQLite).
- The MCP endpoint and the OAuth endpoints answer a busy or unreachable database with 503 and `Retry-After` in their own wire forms
  (a JSON-RPC internal error with HTTP 503 on `/mcp`; the OAuth error `temporarily_unavailable` on authorize, token, register and revoke;
  T3-N2b, `da3a4222`). Two limits remain: a tool that fails after the `/mcp` stream has started stays a tool error, and the OAuth
  metadata answers 503 during an outage unless `SESHATLAS_MCP_ENABLED` is set (the switch is a database row).
- A database name with a literal `@` in it is refused by `config.ts`: a password with an unencoded `/` makes `URL` read part of it as
  the port and the database name, and the opening line and the messages then printed it.

## Not done here
The boot does not look for the search tables: PostgreSQL has none until M11.2 (they are SQLite FTS5 tables today). The server starts, and
everything that writes to the search index (a new or edited reading, an interpretation, a person, an import, a purge) and every text
search answers 500 (`42P01`, `relation "readings_fts" does not exist`; seen in the Docker image, `scripts/docker-pg-smoke.mjs --reading`).
The `server-pg` project does not show it: its template database has two plain stand-in tables of those names. M11.2's migration creates
the real tables; a boot check would only be useful if the tables could be missing after that.
A transaction lock primitive for cross-process claims is ADR-0149 (`db.tx(fn, { lock })`); `seshatctl db ...` (migrate, dump, restore) is
not built; an error that is not an `Error` and sits under a log key other than `err` or `error` is written by pino with its own fields
(no call site does it).

*Amended 2026-12-12 (end of Tier 4).* What the paragraph above listed, and what became of it:
- **Closed.** The search tables exist (migration `0001_search`, commit 263ffcca, [ADR-0150](0150-pg-search-tables-and-adapter.md)); the write paths use
  them and the stand-in tables of the `server-pg` project are deleted (b8ac74fa), so saving and searching work on a real database (the Docker
  smoke saves and searches a reading: 209e46dd); `seshatctl db export|import|verify|migrate` is built ([ADR-0151](0151-seshatctl-db-commands.md)).
  The lost-COMMIT gap is closed by [ADR-0155](0155-facade-items-after-tier-3.md), as noted under "Consequences and limits".
- **Still open.** The boot does not look for the search tables. The migration makes them, so only a database that someone changed by hand could
  lack them; no check was added. Nothing of the pooler and zombie-backend limits above changed.
