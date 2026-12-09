# M11.1 track: the server and seshatctl boot on SQLite or PostgreSQL (2026-12-10)

Decision record: [ADR-0148](../adr/0148-boot-and-storage-guards.md). Index of M11: [m11-status.md](m11-status.md). Working notes of
the agent: [m11-notes/t3-N2.md](m11-notes/t3-N2.md).

## What exists
| Path | What |
|---|---|
| `apps/server/src/db/open.ts` | `openDb(config, paths, log, options?)`: the one opener (`assertBackend`, the guards, then SQLite or `db/boot-pg.ts`); `openDb(file)` is unchanged |
| `apps/server/src/db/storage-guards.ts` | the marker (`.storage-backend`), guards (a) and (b), `StorageGuardError` (exit 78), `StorageUnavailableError` (exit 1), `StorageOptions`; imports no driver |
| `apps/server/src/db/boot-pg.ts` | the PostgreSQL boot: wait (d), the one-server lock and its re-take loop (c), inspect, bounded migration wait, migrate, pool, marker |
| `apps/server/src/context.ts` | the logger is made before the database; `ContextOverrides.storage` carries the options (`db` and `dbFile` overrides are kept) |
| `apps/server/src/main.ts` | exit 78 / 1 with a message only, `onLockLost`, one idempotent shutdown, `storage` in the `listening` line |
| `apps/server/src/http/dispatch.ts`, `app.ts` | `toProblem` is the one boundary for a busy or unreachable database; `/readyz` uses it; `storageUnavailable()`, `loggedPath()` |
| `apps/server/src/log.ts` | the `err` serializer and the four extra secrets |
| `apps/server/src/lib.ts` | unchanged: `openDataDir` reaches the opener through `createContext` (guards a and b, never the server lock) |
| `apps/server/src/test/no-scheduler.mjs`, `open-data-dir.ts`, `pg-cluster.ts` | test support: the scheduler stub, seshatctl's way in as a process, scratch databases on the shared container or on the container of the test's own (`Cluster`, `outageCluster`) |
| `scripts/check-sql-portability.mjs` (+ its test) | `boot-pg` joins the PostgreSQL adapters (the one entry the brief allowed) |

## Run the tests
```
cd apps/server
corepack pnpm exec vitest run --project server src/db/storage-guards.test.ts src/db/open.test.ts src/log.test.ts \
  src/http/storage-unavailable.test.ts src/db/boot-pg.test.ts src/db/boot-pg-lock.test.ts src/db/boot-process.test.ts src/db/error-log.test.ts
```
That runs everything that needs no database, and on SQLite the process tests. Add PostgreSQL on the shared container (nothing here stops it,
every case makes a scratch database and drops it; advisory locks are per database):
```
export SESHATLAS_TEST_DATABASE_URL="$(corepack pnpm --silent pg:url)"   # from the repository root
```
The **destructive** cases (they stop and start a container, end the backend that holds the lock, and wait a minute: 4 in
`boot-process.test.ts`, 2 in `boot-pg-lock.test.ts`) run only when `SESHATLAS_TEST_OUTAGE_CONTAINER` names a container of the test's own;
the login and port are read from it. Without the variable they are skipped everywhere, the `server-pg` project included. Never name `seshatlas-pg-test` or a container somebody else uses. Unlike
the `pg:up` container this one must keep its data over a stop, so it has no tmpfs:
```
docker run -d --name seshatlas-m11-n2 --label seshatlas.m11-n2=1 -p 127.0.0.1:55452:5432 --shm-size 256m \
  -e POSTGRES_USER=seshatlas -e POSTGRES_PASSWORD=seshatlas-test -e POSTGRES_DB=postgres \
  -e 'POSTGRES_INITDB_ARGS=--locale-provider=builtin --builtin-locale=C.UTF-8 --encoding=UTF8' \
  postgres:19 -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c max_connections=200
SESHATLAS_TEST_OUTAGE_CONTAINER=seshatlas-m11-n2 corepack pnpm exec vitest run --project server src/db/boot-process.test.ts src/db/boot-pg-lock.test.ts
docker rm -f -v seshatlas-m11-n2
```
The files carry no `sqlite-only` marker (they run in the `server-pg` project too: the server processes take their own environment).
`db/open.test.ts` is `sqlite-only` (`assertBackend` refuses a SQLite configuration in the PostgreSQL project).

## What a person sees
| Situation | Result |
|---|---|
| PostgreSQL empty, `db.sqlite` has content | exit 78, "run `seshatctl db migrate` to move it, unset SESHATLAS_DATABASE_URL ..., or move db.sqlite away" |
| no URL, folder marked `postgres` | exit 78, "This data folder was last used with PostgreSQL ..." |
| a second server on the database | exit 78, "Another Seshatlas server is already running on this PostgreSQL database" |
| PostgreSQL does not answer at boot | a `warn` line per 2 s attempt, then exit 1 after 60 s |
| wrong login, no such database, TLS refused | exit 1 at once, the SQLSTATE and a hint (no user, no password, no server text) |
| database stops while running | 503 with `Retry-After: 5` (`SERVICE_UNAVAILABLE`, finding `STORAGE_UNAVAILABLE`); `/readyz` 503; the server serves again when the database does and takes its lock again |
| another server takes the lock in the gap | the server logs it and exits 1 |

## Facts for the people who build on this
- **The marker.** `<data>/.storage-backend` holds `postgres` and is written after a successful start on PostgreSQL, by the server and by
  seshatctl alike. A tool that moves a diary back to SQLite must remove it, or the folder is refused. `seshatctl db migrate` (not built
  here) should write it when the copy succeeds, and must open its PostgreSQL target with `migratePg`/`openPgDb`, not with `openDb(config, ...)`:
  guard (a) refuses an empty target next to the very `db.sqlite` it is about to copy.
- **`packages/cli/src/data.ts:20` and `users.ts:28`** refuse with "no database in <dir>" when `db.sqlite` is missing. On a PostgreSQL
  deployment the data folder has none: the check must become "the configuration names PostgreSQL, or `db.sqlite` exists". Not changed (not this task's path).
- **Commands that must not run beside a server** (reported, not decided). The code already says it for two groups: `seshatctl import mirror`, both
  modes (`lib.ts`: "Stop the server before an import"), and `seshatctl users disable|enable|reset|delete` (`users.ts`: "Stop the server first, or
  restart it afterwards": the charts and the login throttle live in the server's memory; `delete` and `import` write many tables in several
  transactions). Read-only, fine beside a server: `pack validate` (no database), `export mirror`, `users export`, `users list`. `backup` reads, but on
  PostgreSQL the facade refuses `VACUUM INTO` (`db/exec.ts`: the dump is the backup) and nothing calls `pg_dump` yet. Every command opens through
  `openDataDir`, which runs `installBuiltins` and `bootAccounts` (idempotent writes, as the server's start does), so two opens at once are the
  claims question of ADR-0147, not a lock question.
- **The scheduler.** `Scheduler.start()` reads the audit log with `json_extract` (`jobs/run.ts:220`): on PostgreSQL the server stops at
  "function json_extract(text, unknown) does not exist" right after the packs and the ephemeris. Everything before it is proved; the process tests
  stub `Scheduler.start` with `test/no-scheduler.mjs` on PostgreSQL. Delete the stub when that statement is portable.
- **The compose file** (`deploy/docker-compose.postgres.yml`): `restart: unless-stopped` restarts a refusal (exit 78) too, with the message in
  `docker compose logs` each time. The app waits for PostgreSQL by itself (60 s) besides the healthcheck.
- **Pooler.** The one-server lock is a session advisory lock: use a direct connection or a session-mode pooler, never transaction mode.

## Evidence
See the notes file. Counts of the focused tests, SQLite and PostgreSQL, and the commands above reproduce them.
