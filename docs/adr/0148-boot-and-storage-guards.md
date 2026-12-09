# ADR-0148: Boot and storage guards: one opener, the one-server lock, a database that goes away

Status: accepted, 2026-12-10 (M11.1, agent T3-N2). Plan: `docs/ideas/m11-postgres.md` 3.2 and 6.3. Builds on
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
      Then exit 1 with "PostgreSQL at host:port did not answer within 60 s". The same window covers the steps below: a server that
      goes away, or has no connection to give (53300), between two of them is waited for too, and the start begins again from the
      probe after the lock of the failed try was given back. Only a refusal waiting cannot mend, or an error of ours, ends it.
   2. The server only: take the one-server lock (guard c). Refused with exit 78: "Another Seshatlas server is already running on
      this PostgreSQL database". seshatctl takes no lock, so it may run beside a server.
   3. Read the state with the migration login (`SESHATLAS_DATABASE_MIGRATE_URL`, else the main one): `empty` is no `users` table
      or no row in it; `pending` is "the code has a migration the journal lacks, or the role may not read the journal".
   4. Guard (a): `empty` and a `db.sqlite` that is not empty in the data folder: exit 78, "run `seshatctl db migrate` ... or move
      db.sqlite away if it holds nothing you need". It runs before anything is written to the database.
   5. If `pending`: wait for a migration somebody else is running, polling the migration lock for 60 s (a bound on the wait, not
      on the migration), read again, and only then `migratePg`. A role that may read and write but not create (no migration login
      given) starts on a migrated database without calling the runner, which it could not: `CREATE SCHEMA IF NOT EXISTS` needs
      CREATE on the database even when the schema is there (42501).
   6. `openPgDb`, then the marker, then `db.close()` is wrapped to release the lock after the pool.
   SQLite checks the marker first (guard b: no URL but `<data>/.storage-backend` says `postgres`: exit 78, "this folder was last
   used with PostgreSQL"), then opens as before. The marker is written once, after the first successful start on PostgreSQL
   (by the server or by seshatctl), mode 0600, and holds the word `postgres`.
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
   - PostgreSQL is down or restarting (a connection error or a SQLSTATE of class 08 or 57): keep trying. The server answers 503
     meanwhile, and nobody else can start against a database that is down.
   - the lock is free: it is held again, a line says so, nothing else happens.
   - another server holds it, or the retry fails for a reason waiting cannot mend: `onLockLost` runs once (main.ts logs it and shuts
     down with exit 1). A second server could have started in the gap; it is the one that keeps the database.
   One loop at a time; `release()` sets its flag before it ends the connection, so a deliberate close never starts a retry; the
   timer is unref'd. The window in which no lock is held is the retry interval plus the outage. Proved with fakes by
   `db/boot-pg.test.ts` (every branch of the loop), and on a real PostgreSQL by `db/boot-pg-lock.test.ts` (the backend ended from
   another session, and the lock taken by a thief in the gap) and by `db/boot-process.test.ts` (the same on a real server process,
   and a stopped container). Ending a backend and stopping PostgreSQL are destructive: those cases run only in a container of their
   own (`SESHATLAS_TEST_OUTAGE_CONTAINER`) and are skipped in the `server-pg` project.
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
   top-level `password` (the database password lives in `database.password`). A marker string put through failing statements on
   both backends never reaches a line (`db/error-log.test.ts`).
7. **Shutdown.** One idempotent sequence (`main.ts`): stop the scheduler, close the HTTP server (requests in flight finish),
   `await app.db.close()` (on PostgreSQL the pool, then the lock), exit with the code of the first reason (0 for a signal, 1 for a
   lost lock); a timer ends the process after 10 s. `closeDataDir` awaits `db.close()` as before.

## Consequences and limits
- A connection that dies without a close (a pulled cable) is noticed by TCP keepalive (set on the lock connection), not at once;
  until then the server believes it holds the lock. The lock needs a direct connection or a session-mode pooler: a pooler in
  transaction mode breaks session advisory locks.
- A 503 means the request did not complete. A connection lost at the very instant of `COMMIT` can leave the outcome unknown (a
  retry may repeat a write that happened); every other failure rolled back.
- Guard (a) judges `db.sqlite` by its size, not by its contents (no driver here): a journal that was only ever opened counts. The
  message names the way out. Guard (a) also fires for a migrated database that holds no account.
- `Scheduler.stop()` does not wait for a tick that is running, so a backup in flight when `db.close()` runs fails with `DB_CLOSED`
  (as before on SQLite).
- The MCP endpoint and the OAuth endpoints catch their own errors and answer 500 during an outage, not 503 (not changed here).
- While `jobs/run.ts` still uses `json_extract`, the server cannot finish its start on PostgreSQL (`Scheduler.start()`); the
  process tests stub the scheduler with a preload.

## Not done here
A transaction lock primitive for cross-process claims; `seshatctl db ...`; a rule that refuses an empty PostgreSQL database when the
marker says the folder used PostgreSQL before (a mistyped database name would start an empty diary: a decision for the owner).
