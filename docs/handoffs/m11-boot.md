# M11.1 track: the server and seshatctl boot on SQLite or PostgreSQL (2026-12-10)

Decision record: [ADR-0148](../adr/0148-boot-and-storage-guards.md), and for what Tier 4 added to the boot (the encoding and collation
refusal, the trigram and MAINTAIN warnings, the per-table grants sweep, the wait on a lost COMMIT, and what a log or an error may carry)
[ADR-0154](../adr/0154-pg-leaks-and-boot-checks.md). Index of M11: [m11-status.md](m11-status.md). Working notes of the agents:
[m11-notes/t3-N2.md](m11-notes/t3-N2.md), [m11-notes/t4-H1b.md](m11-notes/t4-H1b.md).

## What exists
| Path | What |
|---|---|
| `apps/server/src/db/open.ts` | `openDb(config, paths, log, options?)`: the one opener (`assertBackend`, the guards, then SQLite or `db/boot-pg.ts`); `openDb(file)` is unchanged |
| `apps/server/src/db/storage-guards.ts` | the marker (`.storage-backend`), guards (a), (b) and (f), `StorageGuardError` (exit 78), `StorageUnavailableError` (exit 1), `StorageOptions`; imports no driver |
| `apps/server/src/db/boot-pg.ts` | the PostgreSQL boot: wait (d), the one-server lock (session settings, keepalive, heartbeat) and its re-take loop (c), inspect (a `pg_locks` read too), guards (f) and (a), seshatctl's refusal to migrate under a server, bounded migration wait, migrate, the runtime login's grant check (every table, four privileges, `has_table_privilege`), pool, marker (the server only), the trigram and the MAINTAIN warning (the server only). The first connection of each attempt also refuses a database that is not UTF8 or not in byte order (`localeProblem`), and `waitForPg` waits on an outage, a busy pool, an `outcome_unknown` COMMIT and a migration that failed with no code (ADR-0154) |
| `apps/server/src/context.ts` | the logger is made before the database; `ContextOverrides.storage` carries the options (`db` and `dbFile` overrides are kept); a database it opened is closed when a later step fails |
| `apps/server/src/main.ts` | exit 78 / 1 with a message only, `onLockLost`, one idempotent shutdown (a second SIGINT or SIGTERM exits 1 at once), `storage` in the `listening` line |
| `apps/server/src/http/dispatch.ts`, `app.ts` | `toProblem` is the one boundary for a busy or unreachable database; `/readyz` uses it; `storageUnavailable()`, `loggedPath()` |
| `apps/server/src/log.ts` | the `err` serializer (a `SyntaxError` by its type, a thrown non-Error by its `typeof`) and the four extra secrets; `REDACT_PATHS` names every secret of `Config` and the context (ADR-0154) |
| `apps/server/src/config.ts` | one fix: a database name with a literal `@` is refused (an unencoded `/` in a password ends up there) |
| `apps/server/src/lib.ts` | unchanged: `openDataDir` reaches the opener through `createContext` (the guards, never the server lock, never the marker) |
| `apps/server/src/test/open-data-dir.ts`, `pg-cluster.ts` | test support: seshatctl's way in as a process, scratch databases (named with `SESHATLAS_TEST_DB_PREFIX`) on the shared container or on the container of the test's own (`Cluster`, `outageCluster`) |
| `apps/server/src/db/leak-pg.test.ts`, `leak-http.test.ts` | the sentinel tests (ADR-0154): what a real PostgreSQL says, and a driver error injected under a running server, in the Problem, JSON-RPC and OAuth forms; PostgreSQL only (skipped on SQLite) |
| `scripts/check-sql-portability.mjs` (+ its test) | `boot-pg` joins the PostgreSQL adapters (the one entry the brief allowed) |

## Run the tests
```
cd apps/server
corepack pnpm exec vitest run --project server --maxWorkers=2 src/db/storage-guards.test.ts src/db/open.test.ts src/log.test.ts \
  src/http/storage-unavailable.test.ts src/db/boot-pg.test.ts src/db/boot-process.test.ts src/db/error-log.test.ts src/context.test.ts src/config.test.ts
```
That runs everything that needs no database, and on SQLite the process tests. Add PostgreSQL on the shared container (nothing here stops it,
every case makes a scratch database named with `SESHATLAS_TEST_DB_PREFIX` and drops it; advisory locks are per database):
```
export SESHATLAS_TEST_DATABASE_URL="$(corepack pnpm --silent pg:url)"   # from the repository root
export SESHATLAS_TEST_DB_PREFIX=m11n2_                                   # your own prefix, so a killed run is swept by yours only
```
The cases that end the lock's backend (the retake, the thief in the gap) run on the shared container too: each ends ONE session, named by
its pid, its database and the application name `seshatlas-lock`, in the test's own scratch database. Only the **destructive** cases (they stop
and start a container, and one waits a minute: 2 in `boot-process.test.ts`) run when `SESHATLAS_TEST_OUTAGE_CONTAINER` names a container of the
test's own; the login and port are read from it. Without the variable they are skipped everywhere, the `server-pg` project included. Never name
`seshatlas-pg-test` or a container somebody else uses. Unlike the `pg:up` container this one must keep its data over a stop, so it has no tmpfs:
```
docker run -d --name seshatlas-m11-n2 --label seshatlas.m11-n2=1 -p 127.0.0.1:55452:5432 --shm-size 256m \
  -e POSTGRES_USER=seshatlas -e POSTGRES_PASSWORD=seshatlas-test -e POSTGRES_DB=postgres \
  -e 'POSTGRES_INITDB_ARGS=--locale-provider=builtin --builtin-locale=C.UTF-8 --encoding=UTF8' \
  postgres:19 -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c max_connections=200
SESHATLAS_TEST_OUTAGE_CONTAINER=seshatlas-m11-n2 corepack pnpm exec vitest run --project server src/db/boot-process.test.ts
docker rm -f -v seshatlas-m11-n2
```
The files carry no `sqlite-only` marker (they run in the `server-pg` project too: the server processes take their own environment).

Tier 4 (H1b) added `leak-pg.test.ts`, `leak-http.test.ts` and the boot cases of ADR-0154 to `boot-pg.test.ts`. They need PostgreSQL and are skipped on
SQLite. `leak-http.test.ts` runs only in the `server-pg` project (`vitest.pg.config.ts`), where the app is built on PostgreSQL:
```
cd apps/server
export SESHATLAS_TEST_DATABASE_URL="$(cd ../.. && corepack pnpm --silent pg:url)" SESHATLAS_TEST_DB_PREFIX=m11h1b_
corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=1 src/db/leak-pg.test.ts src/db/leak-http.test.ts src/db/boot-pg.test.ts src/log.test.ts src/db/pg.test.ts
```
The outage case with no partial write (`writes nothing when PostgreSQL stops in the middle of a request that writes`) and the SQL_ASCII refusal
as a process run in `boot-process.test.ts`; the first needs the container of the test's own (above), the second only a PostgreSQL.
`db/open.test.ts` is `sqlite-only` (`assertBackend` refuses a SQLite configuration in the PostgreSQL project).

## What a person sees
| Situation | Result |
|---|---|
| folder marked `postgres`, the database has no `users` table (made again, or another database) | exit 78 for the server, an error for seshatctl: "... has no tables ... delete `<data>/.storage-backend` if this empty database is meant"; nothing is written to the database. A migrated database without an account starts. |
| PostgreSQL empty, `db.sqlite` has content | exit 78, "run `seshatctl db migrate` to move it, unset SESHATLAS_DATABASE_URL ..., or move db.sqlite away" |
| no URL, folder marked `postgres` | exit 78, "This data folder was last used with PostgreSQL (the file `<data>/.storage-backend` says so) ... delete it if this folder never held a diary on PostgreSQL" |
| seshatctl, a migration is pending, a server holds the lock | refused: "stop the server first" (nothing is migrated) |
| the runtime login may not read the tables | exit 78, the code 42501 and the grants to give; the pool and the marker never happen |
| the database is not UTF8, or does not sort text by bytes | exit 78 before the lock: what is wrong, the `CREATE DATABASE ... TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'` that makes a right one, and the `initdb` arguments; nothing is written |
| a login lacks a privilege on a table (any of SELECT, INSERT, UPDATE, DELETE) | exit 78, the code 42501, up to six tables with what each lacks, "and N more", the grants to give |
| `pg_trgm` makes no trigrams of Chinese text (a database made with the `C` locale), or the extension is missing | the server starts and logs one warning (the SQLSTATE if the extension is missing); search stays right and reads every row |
| the login lacks MAINTAIN on the tables a purge rewrites | the server starts and logs one warning with the table names and `docs/POSTGRES.md`; a purge then cannot rewrite the tables, and says so |
| the connection is lost while a COMMIT is on its way at boot | the start tries again, as for any outage, and finds in the journal what landed |
| the marker cannot be written (the data folder) | exit 1, "could not save .storage-backend in the data folder <path> (EACCES)" |
| a second server on the database | exit 78, "Another Seshatlas server is already running on this PostgreSQL database" |
| PostgreSQL does not answer at boot | a `warn` line per 2 s attempt, then exit 1 after 60 s |
| wrong login (28P01), no `pg_hba.conf` line for it (28000), no such database (3D000) | exit 1 at once, the SQLSTATE and a hint (no user, no password, no server text) |
| TLS refused: the server offers none, a certificate that is not trusted, one for another name or an expired one | exit 78 at once (`refusal()` in `boot-pg.ts`, ADR-0153 decision 6), a message that names `SESHATLAS_DATABASE_SSL` (and `SESHATLAS_DATABASE_CA_FILE` for the certificate cases); no fall back to plain; no user, no password in it. *(Amended 2026-12-12: this row said exit 1 with the wrong login; the code exits 78 for TLS.)* |
| database stops while running | 503 with `Retry-After: 5` (`SERVICE_UNAVAILABLE`, finding `STORAGE_UNAVAILABLE`); `/readyz` 503; the server serves again when the database does and takes its lock again. *(Amended 2026-12-12: this is the answer for a statement or transaction that saved nothing. A connection lost after a change was sent, at `COMMIT` or on a write outside a transaction, is `503 OUTCOME_UNKNOWN` without `Retry-After` (ADR-0155); `/mcp` and `/oauth/*` have their own forms of both. See `docs/POSTGRES.md`, "Outage behaviour".)* |
| another server takes the lock in the gap | the server logs it and exits 1 |

## Facts for the people who build on this
- **The marker.** `<data>/.storage-backend` holds `postgres` and is written after a successful start of the SERVER on PostgreSQL; seshatctl
  never writes it (a URL left in its shell must not turn a SQLite folder away). A tool that moves a diary back to SQLite must remove it, or the
  folder is refused (the message names the file). *(Amended 2026-12-12: `seshatctl db migrate` is built, ADR-0151 decision 10. It never writes
  the marker: that is the server's, at its first start on the database. It removes the marker when it moves a diary back into a SQLite folder and
  says so, and it refuses to copy out of a SQLite folder whose marker says a server last ran there on PostgreSQL, because that `db.sqlite` is an
  older copy. It opens its PostgreSQL end itself (`dbtool/run.ts` `postgresEnd`: `inspect`, the one-server lock, `openPgDb`), not with
  `openDb(config, ...)`, for the reason written here before: guard (a) would refuse an empty target next to the very `db.sqlite` it copies,
  and guard (f) a target without tables in a folder that has the marker.)* The `serverRunning`
  read of `inspect` (a `pg_locks` query, never a try-lock) is the way to ask "is a server running on this database" without disturbing it.
- **`packages/cli/src/data.ts` and `users.ts`** used to refuse with "no database in <dir>" when `db.sqlite` is missing, which a PostgreSQL
  deployment's data folder never has. Done (T3-N2b, `6c9749a0`): the folder must exist and hold `db.sqlite` or the `.storage-backend` marker, and
  the two commands share one opener.
- **Commands that must not run beside a server.** The code said it for two groups: `seshatctl import mirror`, both modes (`lib.ts`: "Stop the
  server before an import"), and `seshatctl users disable|enable|reset|delete` (`users.ts`: "Stop the server first, or restart it afterwards":
  the charts and the login throttle live in the server's memory; `delete` and `import` write many tables in several transactions). Decided in
  [m11-cli-matrix.md](m11-cli-matrix.md) (T3-N2b, the per-command table for both backends): that is right for `delete` and `import`, and too
  broad for `disable`, `enable` and `reset`, because since ADR-0149 the last-administrator rule and the first-account claim are exact between the
  server and seshatctl (the `admins` and `setup` locks); what is left for `delete` and `import` is the server's memory and its files. Read-only,
  fine beside a server: `pack validate` (no database), `export mirror`, `users export`, `users list`. `backup` reads, and since M11.3 it also works on
  PostgreSQL: the facade still refuses `VACUUM INTO` there (`db/exec.ts`), and the archive holds the portable dump of one read-only snapshot
  instead ([m11-backup.md](m11-backup.md), ADR-0152); nothing calls `pg_dump`. The table of every command, backend and "beside a server" is
  [m11-cli-matrix.md](m11-cli-matrix.md). Every command opens through
  `openDataDir`, which runs `installBuiltins` and `bootAccounts` (idempotent writes, as the server's start does), so two opens at once are the
  claims question of ADR-0147, not a lock question. One more guard, from the review: a newer seshatctl that finds a migration pending while a
  server holds the lock refuses ("stop the server first"). "Beside a server" holds only for a server of the same build: SQLite has no
  counterpart of that refusal, and nothing guards a different build's built-in packs.
- **The scheduler.** `Scheduler.start()` used to stop the server on PostgreSQL (`json_extract` in `jobs/run.ts`); M11.2 ported that statement
  (`7f0f62b`) and the process tests now start the real scheduler on both backends (`8001b3d` deleted the preload stub).
- **The compose file** (`deploy/docker-compose.postgres.yml`): `restart: unless-stopped` restarts a refusal (exit 78) too, with the message in
  `docker compose logs` each time. The app waits for PostgreSQL by itself (60 s) besides the healthcheck.
- **What `waitForPg` may be given.** It reruns the whole attempt, and it waits on an `outcome_unknown` COMMIT and a codeless migration failure
  (ADR-0154 decision 9). That is safe because every step of the attempt reads, takes a session lock, writes the same file, or commits a migration
  with its journal row. Do not give it a step that writes anything else. `bootAccounts` is idempotent too but runs in `main.ts` after the opener,
  outside the wait.
- **The grants sweep reads every table of `current_schema()`.** A schema shared with another application is refused for that application's tables:
  give the diary a database of its own.
- **Pooler.** The one-server lock is a session advisory lock: use a direct connection or a session-mode pooler, never transaction mode.

## Evidence
See the notes files ([t3-N2.md](m11-notes/t3-N2.md), and for Tier 4 [t4-H1b.md](m11-notes/t4-H1b.md)). Counts of the focused tests, SQLite and PostgreSQL, and the commands above reproduce them. After the review fixes: SQLite 181
passed and 34 skipped; shared container 213 passed and 2 skipped (the stop/start pair); with the outage container too, 215 passed, 0 skipped; the
`server-pg` project 191 passed and 2 skipped (8 files: `open.test.ts` and `auth.test.ts` are `sqlite-only`).
