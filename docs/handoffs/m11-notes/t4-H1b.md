# T4-H1b notes: what a log or an error may carry on PostgreSQL, the boot's checks of the database, the wait on a lost COMMIT, an outage without a partial write (M11.4)

Agent T4-H1b (Sonnet, advisor). 2026-12-10 and 2026-12-11. ADR-0154. Clone branch `m11-t4`.

## What I built
- **Leak tests, a real server** (`apps/server/src/db/leak-pg.test.ts`, 8 tests, PostgreSQL only). Each statement runs twice: on a bare `pg` client, to
  prove that the server's own error carries the sentinel in its message, `DETAIL`, `HINT` or `CONTEXT` (so an empty search cannot pass), and
  through the facade, `mapPgError`, the `err` serializer and `toProblem`. Cases: 23505, 23502, 23514, 23503, 22P02, a trigger's `RAISE` (P0001),
  55P03 (busy, 503, retry in 1 s) and a stored JSON text that will not parse. What is searched: every own property (hidden ones too), `cause`,
  `stack` and the `util.inspect` form of every error, the logger's output, the Problem body.
- **Leak tests, an injected driver error** (`leak-http.test.ts`, 25 tests, `server-pg` project only). A running app, five requests (a name, a
  question, a passphrase, an MCP token, an OAuth code) times five faults (23505, 22P02, P0001, 40001, 57P01) whose message, `DETAIL`, `HINT`,
  `CONTEXT`, statement and bound parameters all hold the sentinel; checks the Problem, JSON-RPC and OAuth wire forms, the headers, `Retry-After`,
  the `STORAGE_UNAVAILABLE` finding and every log line, and that the log does hold the failure. One documented exception (found, below).
- **`log.ts`** (`25b5425a`): `REDACT_PATHS` names `secret` (the HMAC key, a Buffer) and `setupCode` and reaches four levels for `password`
  (`config.database.migrate.password` sits two levels under a context). `log.test.ts` +3 tests: a Config-shaped object logged whole, as a field
  and inside a context, and a whole context one level down.
- **`db/pg.ts`** (`6b00e6ae`, one hunk, told to main): `mapPgError` hands on a `SyntaxError` as a fresh one with a fixed message. V8's `JSON.parse`
  message quotes a piece of the text, and the codec of `pg-codecs.ts` parses every JSON column.
- **Boot, `db/boot-pg.ts`** (`354dbacb`, `395fbff4`): the locale and encoding refusal (exit 78, `localeProblem`, the `CREATE DATABASE` and `initdb`
  text), the trigram warning (server only), the per-table grants sweep (`has_table_privilege`, four privileges, `pg_class`, named tables and
  privileges, exit 78), the MAINTAIN warning over `PURGE_TABLE_NAMES` (server only, never a refusal), and `waitForPg` waiting on an
  `outcome_unknown` `DbError` and on a migration that failed with no code. The commit `354dbacb` also carries H1a's `boot-pg.ts` hunks (TLS), as main said.
- **Outage test** (`boot-process.test.ts`, `354dbacb`): with the container of my own, a first-account setup writes the user,
  waits for a lock held on `settings`, PostgreSQL is stopped there; 503, `Retry-After: 5`, `STORAGE_UNAVAILABLE`, the server keeps running, no
  row in `users`, `settings`, `instance_settings`, `sessions` or `audit_events` after the restart, the same request then returns 201, and no
  secret is in the answer, the log or the output. A second process test: a SQL_ASCII database is refused with exit 78 by the real binary.
- **Docs**: `docs/adr/0154-pg-leaks-and-boot-checks.md` (new), a pointer in ADR-0148 decision 2 step 7, `docs/handoffs/m11-boot.md`, this file.

## Decisions (reasons are in ADR-0154)
- The proof of a leak is a sentinel that must be in the server's own error first. A test that only looks for the sentinel after a facade that
  never saw it would pass for the wrong reason.
- The SyntaxError fix is in `mapPgError` (the one choke point of the data layer), not in the codec: any other place that parses a stored text
  gets it too, and the type stays a `SyntaxError`.
- The two secrets that are not strings are **named** paths in `REDACT_PATHS`: pino's redactor clones what a wildcard crosses, and cloning a
  Buffer or a URL makes `log.info` throw (probes in the scratchpad, pino 10.4.0).
- The locale check runs on the first connection of every attempt, before the lock: a wrong database is refused before anything is written.
- The grants sweep reads `pg_class`, not `information_schema.tables` (that view lists only tables the login has some privilege on). Shortcut:
  every table of `current_schema()` counts, so a shared schema is refused for other applications' tables too.
- The MAINTAIN warning is a warning: the diary works without it. Server only, so `seshatctl` does not repeat it. It names the tables in a field
  (`tables`) and the message names the grant and `docs/POSTGRES.md`. A check that fails is one warning with its code and never ends the start.
- **Lost COMMIT (N2): every step of an attempt can be run again, so boot waits.** Read, then proved. `connectOnce`, `inspect`, the guards,
  `waitForMigrations`, `assertMayRead` and the warnings only read; the one-server lock dies with its session and the failure path releases it;
  the marker has the same content each time; a migration commits with its journal row and the journal is read again under the migration lock.
  `outcome_unknown` is raised by the facade only (`pg.ts` `commit`) and nothing in the attempt used the facade's `tx` before, so for the
  attempt as it is today the first half of N2 is a guard for the next step someone adds; the real case was the second half: `migratePg` has its
  own connection, a lost COMMIT there is a codeless `pg` error, `MigrationError` keeps a code only, and boot refused at once while it waited on
  a graceful stop (57P01). Probe before the change: the start ended with "PostgreSQL migration 0000_baseline failed: the database stays at the
  last migration that completed" and a second run applied the rest. Now a `MigrationError` without a code is waited on (the window, 60 s).
  `bootAccounts` (`main.ts`, the `setup` lock) is idempotent as well (it names accounts with no username, and the instance row is `ON CONFLICT
  DO NOTHING`) but runs after the opener, outside the wait; a lost COMMIT there ends the process with exit 1 and the supervisor's restart runs it again.

## Evidence
- Focused tests, one worker, from `apps/server`:
  - SQLite project (`--project server`): `src/log.test.ts src/db/boot-pg.test.ts src/db/pg.test.ts src/db/leak-pg.test.ts src/db/leak-http.test.ts
    src/db/boot-process.test.ts`: 4 files passed, 2 skipped (the leak files need PostgreSQL), **90 passed, 102 skipped**.
  - The same files, `--config vitest.pg.config.ts`, my container (`seshatlas-m11-h1b`, PostgreSQL 19.0, builtin C.UTF-8, no tmpfs) with
    `SESHATLAS_TEST_OUTAGE_CONTAINER=seshatlas-m11-h1b`: 6 files, **192 passed, 0 skipped** (138 s; the 60 s outage wait is in it).
  - `boot-pg.test.ts` alone on the shared container (prefix `m11h1b_`): 94 passed.
  - Guards over the tree: `check-sql-portability`, `check-async-misuse`, `check-db-access`, `check-no-randomness`, `check-user-scope` all ok.
    `tsc -p tsconfig.json` in `apps/server`: 0 errors. Biome on my `.ts` files: clean.
- **Mutations** (a throwaway copy of the clone, one change each, the focused files; every one turned something red, and each file was restored):

  | | file | mutation | red |
  |---|---|---|---|
  | M1 | `db/pg.ts` | `mapPgError` keeps the server's message for every class | 10 (leak-pg, leak-http) |
  | M2 | `db/pg.ts` | the `SyntaxError` line removed | 2 (`pg.test.ts`, `leak-pg`) |
  | M3 | `log.ts` | the fourth-level `password` path removed | 3 (`log.test.ts`) |
  | M14 | `log.ts` | driver errors no longer recognised by name | 1 (`log.test.ts`; the leak files stay green because the facade turns a driver error into a `DbError` before the logger sees it) |
  | M4 | `boot-pg.ts` | the locale problem ignored | 2 |
  | M5 | `boot-pg.ts` | the trigram warning not called | 3 |
  | M6 | `boot-pg.ts` | DELETE left out of the grants sweep | 2 |
  | M7 | `boot-pg.ts` | the MAINTAIN predicate inverted | 3 |
  | M8 | `boot-pg.ts` | the MAINTAIN warning not called | 2 |
  | M9 | `boot-pg.ts` | the MAINTAIN warning also for seshatctl | 1 |
  | M10 | `boot-pg.ts` | `outcome_unknown` not waited on | 3 |
  | M11 | `boot-pg.ts` | a codeless migration failure not waited on | 3 |
  | M12 | `boot-pg.ts` | the warning carries a count, not the names | 2 |
  | M13 | `db/pg.ts` | a transaction that sends no BEGIN (each statement commits) | 1 (the outage test: a partial row after the restart) |
- Facts measured on PostgreSQL 19.0: `cardinality(show_trgm('灯塔项目'))` is 5 on the builtin `C.UTF-8` and `PG_UNICODE_FAST` locales and on libc
  `en_US.utf8`, and 0 on the builtin `C` and libc `C`. `has_table_privilege(oid, 'MAINTAIN')` is true for the owner, a superuser, a member of
  `pg_maintain` and a login that was granted it. The official image stops on SIGINT (fast shutdown), so a stop gives clients 57P01.
  `LOCK TABLE settings IN SHARE MODE` blocks an INSERT, not a SELECT. A statement that waits for a table lock in a transaction has no bound
  (`lock_timeout` was meant for the named advisory locks).
- The `sql.raw` audit: no call inlines a value a person wrote (the table names come from the code's own lists). The zod `issues` that
  `dispatch.ts` returns carry no input value, only the key path (below).

## Re-run
```
cd apps/server
FILES="src/log.test.ts src/db/boot-pg.test.ts src/db/pg.test.ts src/db/leak-pg.test.ts src/db/leak-http.test.ts src/db/boot-process.test.ts"
corepack pnpm exec vitest run --project server --maxWorkers=1 $FILES                          # SQLite: no database needed
# PostgreSQL: a container of your own (recipe in docs/handoffs/m11-boot.md), then
SESHATLAS_TEST_DATABASE_URL=postgres://seshatlas:seshatlas-test@127.0.0.1:<port>/postgres SESHATLAS_TEST_DB_PREFIX=<yours>_ \
  SESHATLAS_TEST_OUTAGE_CONTAINER=<its name> corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=1 $FILES
```
Without `SESHATLAS_TEST_OUTAGE_CONTAINER` the cases that stop a container are skipped; the rest runs on the shared container
(`$(cd ../.. && corepack pnpm --silent pg:url)`). In zsh, write `FILES=(...)` and `$FILES`.

## Deviations from the brief
- Added by main after the brief: the per-table grants sweep, the MAINTAIN warning (from H5) and the wait on `outcome_unknown` (from H2).
- The commit `354dbacb` carries H1a's `boot-pg.ts` and `boot-pg.test.ts` hunks (TLS), as main asked.
- `http/dispatch.ts` was read and tested, not edited: no leak was found there.

## Found, not fixed
- `mcp/http.ts`: a database error that is not retryable (a bug, a constraint) met by the bearer gate is answered `500 {error:'server_error'}` and the
  server logs nothing. A busy or unreachable database is answered 503 correctly. `leak-http.test.ts` marks it as the one exception.
- `jobs/run.ts` (about line 46, `safeError`) stores a failed job's `e.message` in the job row. A `DbError` message holds identifiers only, so it is
  safe today; an error of another kind is not guaranteed to be.
- `http/dispatch.ts` (about line 179): the zod issues go into the Problem. They carry no input value, but the key `path` of a record can be a word a
  person wrote (a tag map, a custom field name).
- `db/sqlite.ts` `mapSqliteError` passes the `SyntaxError` of Drizzle's JSON column mode through unchanged, as `mapPgError` did: V8's message
  quotes a piece of the stored text. The log serializer reduces a `SyntaxError` to its type, but anything else that prints `e.message` would
  show it (H2's file; the one-line fix is the one in `mapPgError`).
- pino's redactor throws when a wildcard path crosses a `Buffer` or a `URL` that is not named: a new field of that kind in a context that is
  logged whole makes `log.info` throw. The two that exist are named. A test that logs a real context would catch the next one.
- `db/migrate-pg.ts`: `MigrationError` carries a code only, and boot has to infer "the connection was lost" from the code's absence. A flag, or a
  code of the driver's own for a lost connection, would say it. Not changed (not my file). A codeless failure from a bug inside `migratePg` is
  retried for the window and then reported as "did not answer within 60 s".
- `main.ts`: the steps after `openDb` (`bootAccounts` and the others) are not inside the wait; a lost COMMIT or an outage there ends the process
  with exit 1. They are idempotent, so a restart is safe.
- The setup code (printed once at boot) and the request path (`loggedPath`, no query) are in the log by design; nothing a person wrote is.
- `docs/handoffs/m11-status.md` lines 87 and 146 still say the older secrets are not in `REDACT_PATHS` and that the collation check and the
  trigram warning are open: main updates them. `docs/POSTGRES.md` could list the new boot messages (the encoding refusal, the grants refusal, the
  trigram and MAINTAIN warnings); it is not my file.
- The grants sweep refuses a schema shared with another application for that application's tables (the shortcut, in the code and in ADR-0154).

## Not checked
- A managed PostgreSQL service (collation of the database it gives, who may `CREATE EXTENSION pg_trgm`, `pg_maintain`, MAINTAIN).
- The lost COMMIT was made by sending the COMMIT and replacing its reply with the error `pg` raises when the socket ends (and by withholding it),
  not by killing the server at that instant. A `docker kill` of the server (SIGKILL, no 57P01) during a migration was not run.
- The outage test uses `docker stop` (SIGINT, fast shutdown); a crash or a network cut gives other error shapes (`ECONNRESET`, a codeless
  `Connection terminated unexpectedly`), covered by unit tests of the classifier and not by a process test.
- Databases with an ICU collation, or `en_US.utf8` on another libc (musl): the check refuses ICU by design; the trigram counts were measured on the
  official image only.
- A PostgreSQL log with `log_statement = all` (the server's own log would hold statements and values; ours does not).
- The full suite, `corepack pnpm check`, the e2e and the Docker image (the orchestrator's).

## Files changed
`apps/server/src/log.ts`, `log.test.ts`; `apps/server/src/db/pg.ts`, `pg.test.ts` (one hunk, `mapPgError`); `apps/server/src/db/boot-pg.ts`,
`boot-pg.test.ts`, `boot-process.test.ts`; `apps/server/src/db/leak-pg.test.ts`, `leak-http.test.ts` (new); `docs/adr/0154-pg-leaks-and-boot-checks.md`
(new); `docs/adr/0148-boot-and-storage-guards.md` (one sentence); `docs/handoffs/m11-boot.md`; `docs/handoffs/m11-notes/t4-H1b.md`.

## Commits
- `25b5425a` log: the HMAC key, the setup code and the migration login's password are redacted
- `6b00e6ae` `mapPgError`: a `SyntaxError` without V8's message
- `1c574e64` leak-pg.test.ts
- `354dbacb` locale and encoding refusal, trigram warning, grants sweep, the SQL_ASCII and outage process tests (also H1a's TLS hunks)
- `daa8144f` leak-http.test.ts
- `395fbff4` the MAINTAIN warning and the wait on a lost COMMIT
- `d43d320a` docs: ADR-0154, the ADR-0148 pointer, `m11-boot.md`, this file
- `d7456f2e` ADR-0154: why the codeless migration retry is narrow (the migration login has connected three times before the runner)
- the commit that carries this list (docs only)
