# ADR-0154: What a log or an error may carry on PostgreSQL, and what the boot checks of the database

Status: accepted, 2026-12-11 (M11.4, Tier 4, agent T4-H1b). Plan: `docs/ideas/m11-postgres.md` 6.2 and 6.3. Builds on
[ADR-0148](0148-boot-and-storage-guards.md) (the boot, the exit codes, the guards), [ADR-0138](0138-db-facade.md) (`DbError`),
[ADR-0140](0140-search-fold-and-pg-search.md) decision 4 (text in byte order, trigrams), [ADR-0143](0143-pg-migration-runner.md) (the
runner and its journal), [ADR-0155](0155-facade-items-after-tier-3.md) (`outcome_unknown`), [ADR-0153](0153-tls-modes-and-roles.md) (the
roles) and [ADR-0157](0157-purge-on-postgresql.md) (the purge rewrite). It amends ADR-0148 decision 2, step 7 (the grants check, below).
Proof: `apps/server/src/db/leak-pg.test.ts`, `leak-http.test.ts`, `boot-pg.test.ts`, `boot-process.test.ts`, `log.test.ts`, `pg.test.ts`.
Notes and the evidence: `docs/handoffs/m11-notes/t4-H1b.md`. How to run it: [m11-boot.md](../handoffs/m11-boot.md).

## Context
Security review S11 says that nothing a person wrote may reach a log line, an error or an answer. On SQLite that held because the driver's
messages name a table and a column. PostgreSQL's do not: its message, `DETAIL`, `HINT` and `CONTEXT` quote the row (`Key (name)=(...)
already exists`, `Failing row contains (...)`, `invalid input syntax for type integer: "..."`, a trigger's `RAISE` of `NEW`), and `pg`
and Drizzle carry the statement and its bound values on the error. The boot also had four gaps that the plan lists for 6.2 and 6.3: a
database made with the wrong encoding or collation was accepted, the trigram index could not serve Chinese text without anyone being told,
the grants check read one table only, and a purge needs a privilege (MAINTAIN) that the boot never looked at.

## Decisions

### What a log line, an error or a Problem may carry
1. **The proof is a sentinel, run against a real server and against an injected one.** `leak-pg.test.ts` runs each statement twice on a
   PostgreSQL 19: on a bare `pg` client, to show that the server's own error carries the marker (so a leak would be seen), and through
   the facade, `mapPgError`, the `err` serializer and `toProblem`, which must not. Cases: 23505, 23502, 23514, 23503, 22P02, a trigger's
   `RAISE` (P0001), 55P03 and a stored JSON text that will not parse. `leak-http.test.ts` injects a driver error that carries the marker
   in its message, `DETAIL`, `HINT`, `CONTEXT`, the statement and the parameters into a running app: five requests (a name, a question, a
   passphrase, an MCP token, an OAuth code) times five faults (23505, 22P02, P0001, 40001, 57P01), in the Problem, JSON-RPC and OAuth
   wire forms, with `Retry-After`, the `STORAGE_UNAVAILABLE` finding and the log, which must hold the failure and none of the text. The
   places searched are the answer, its headers, every log line, and every own property, `cause` and `inspect` form of every error.
2. **`mapPgError` hands on a `SyntaxError` without V8's message** (`db/pg.ts`, one hunk). The codec of `pg-codecs.ts` runs `JSON.parse` on
   a text column, and V8 quotes a piece of the text in the message. The error is now a fresh `SyntaxError` of a fixed message: same type,
   no text. This was the one leak the sentinel found in the data layer; the rest of `mapPgError` already kept only the server's message for
   classes 23 and 42 (identifiers) and `PostgreSQL error <code>` for the others, and never `detail`, `where` or the statement.
3. **`REDACT_PATHS` names every secret of `Config`.** `secret` (the HMAC key, a Buffer) and `setupCode` were missing, and the migration
   login's password sits two levels down (`config.database.migrate.password`), one more than the wildcards reached. The two secrets are
   named paths, not wildcards: the redactor copies what a wildcard crosses, and a Buffer or a URL copied that way makes `log.info` throw.
   A test logs a Config-shaped object whole, as a field and inside a context, and finds none of them.
4. **The `err` serializer is unchanged** (ADR-0148): a `DbError` keeps its message, kind, code, table, constraint and columns; a driver
   error is reduced to its type, a generated message and code, table, column and constraint; a `SyntaxError` keeps its type; a thrown
   value that is not an `Error` keeps `typeof`. The tests are what changed: they prove it against what a server says.

### What the boot checks of the database
5. **A database that is not UTF8 or does not sort text in byte order is refused (exit 78), before the lock and before anything is
   written.** `connectOnce` (the first connection of each attempt) asks `localeProblem` of `dbtool/backend.ts` (the same check as
   `seshatctl db`): UTF8, and the builtin `C`, `C.UTF-8` or `PG_UNICODE_FAST` locale, or libc `C` or `POSIX`. The message names the problem
   and the database and gives both ways to make a right one: `CREATE DATABASE ... TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin
   BUILTIN_LOCALE 'C.UTF-8'`, and the `initdb` arguments for a new server (the test reads them from `scripts/pg.mjs`, so they cannot drift).
6. **A database whose `pg_trgm` makes no trigrams of Chinese text gets one warning, at the server's start only.** The check is
   `cardinality(show_trgm('灯塔项目')) > 0`. On PostgreSQL 19.0 that is true on the builtin `C.UTF-8` and `PG_UNICODE_FAST` locales and on
   libc `en_US.utf8` (5 trigrams), and false on the builtin `C` and the libc `C` locale (0). Search stays correct either way (it falls
   back to a scan), so this is a warning and never a refusal; a missing extension is one warning with its SQLSTATE. seshatctl does not warn.
7. **The runtime login must be able to use every table: all four privileges, checked per table (amends ADR-0148 decision 2, step 7).**
   `assertMayRead` asks `has_table_privilege` for SELECT, INSERT, UPDATE and DELETE on every ordinary and partitioned table of the current
   schema, read from `pg_class` (`information_schema.tables` lists only tables the login has some privilege on, which is the case to find).
   A missing grant is a refusal (exit 78, the code 42501) that names up to six tables with the privileges each lacks and counts the rest.
   Table and privilege names are identifiers, never values. The old read of `users` stays behind it: it proves that the login finds the
   tables through its own search path. A table that a later migration adds and nobody granted is found by the same sweep, at the start.
8. **A login that may not rewrite the tables of a purge is warned of, once (the server only).** `REPACK` needs MAINTAIN on a table or its
   ownership (ADR-0157), so after the start `warnWithoutMaintain` asks `has_table_privilege(..., 'MAINTAIN')` over the purge lists
   (`PURGE_TABLE_NAMES`) and, if a table lacks it, logs one warning that carries the table names, says that a purge cannot rewrite them
   and the purged text stays in the table files, and points to `docs/POSTGRES.md` (and `roles.sql`, which grants it). It is never a
   refusal: the diary saves, reads and purges without it. An owner, a superuser, a member of `pg_maintain` and a login that was granted it
   are quiet. A check that cannot be made is one warning with its code and never ends the start.

### The start waits on a COMMIT whose reply was lost
9. **`waitForPg` also waits on an `outcome_unknown` `DbError` and on a migration that failed with no code.** The first is the facade's
   COMMIT whose connection was lost (ADR-0155): it is not `isRetryable`, because a retry of a request may write twice. The second is the
   same loss met by `migratePg`'s own connection: `pg` words a connection that went away without a code, and a `MigrationError` keeps a
   code only, so before this a lost COMMIT of a migration ended the start at once ("PostgreSQL migration 0000_baseline failed") while a
   graceful stop (57P01) was waited on. Both are safe because every step of an attempt can be run again from its first line:
   - `connectOnce`, `inspect`, the guards, `waitForMigrations`, `assertMayRead` and the two warnings only read;
   - the one-server lock is a session advisory lock: a connection that is gone has lost it, and the attempt's own failure path releases it;
   - the marker is written with the same content each time;
   - a migration commits with its journal row in one transaction, and a run reads the journal again under the migration lock: if the
     lost COMMIT landed the journal says so and the migration is skipped, if it did not the migration is applied. Either way it is there
     once. Proof: `boot-pg.test.ts` loses the reply of a real COMMIT of a migration (sent first, or withheld), looks at the journal in
     between, and starts the server through `openPostgres`.
   - what is *not* given to `waitForPg` is anything that writes outside those: `bootAccounts` (`main.ts`, under the `setup` lock) is
     idempotent too (it names the accounts that have no username, and the instance row is `ON CONFLICT DO NOTHING`), but it runs after the
     opener and is not waited on; a lost COMMIT there ends the process (exit 1 with the `DbError`), and a supervisor's restart runs it again.
10. **Outage without a partial write.** `boot-process.test.ts`, with a container of the test's own: a first-account setup request writes
    the user, then waits for a lock that another session holds on `settings`; PostgreSQL is stopped at that moment (the test shows that the
    first INSERT ran and the second waits, by `pg_stat_activity` and `pg_locks`). The request answers 503 with `Retry-After: 5` and the
    `STORAGE_UNAVAILABLE` finding, the server keeps running, the log holds the failure (kind `unavailable`) and none of the secrets, and
    after PostgreSQL returns there is no user, settings, instance, session or audit row; the same request then sets the instance up (201).

## Consequences and limits
- **The grants sweep counts every table of the schema.** A schema shared with another application is refused for that application's
  tables as well; the diary has a database of its own (`docs/POSTGRES.md`). `shortcut:` noted in the code; the way out is to name the
  diary's tables from the Drizzle schema, which is a larger change than the sweep and was not needed.
- **A codeless migration failure is retried for the window (60 s).** A bug that throws with no code inside `migratePg` would be retried
  until the window ends and then reported as "did not answer within 60 s". It is narrow because of the order of the attempt: before
  `migratePg` runs, the migration login has connected three times (`inspect`, `waitForMigrations`, `inspect` again), so a refused login, a
  TLS refusal (which `pg` words with no code for a server without TLS) or a SASL failure on that login has already ended the start as a
  raw driver error that `safe()` words. What a codeless `MigrationError` can still be is a lost connection, which is what is waited on, or
  a defect in the runner itself. The log line of each attempt shows that the start is trying again.
- **The warning for MAINTAIN names the tables in a field** (`tables`), not in the message, so a log search finds the message and a
  structured log shows the list. The names are the code's own; nothing that a person wrote is in it.
- **What a log still holds by design:** the request path (`loggedPath`, no query) and the setup code (printed once, on purpose).
- **Found and left to their owners** (details in the notes): a non-retryable database error met by the `/mcp` bearer gate is answered 500
  and never logged (`mcp/http.ts`); `jobs/run.ts` stores a failed job's `e.message` in the job row; `dispatch.ts` puts the zod issues in
  the Problem, and a record key is the one person-written word an issue's `path` can hold; the SQLite JSON mode of `sqlite.ts` has the
  `SyntaxError` problem that decision 2 closes for PostgreSQL.

## Not done here
No fix to `migrate-pg.ts` (the code of a lost connection could be carried by `MigrationError` itself rather than inferred from its absence),
to `mcp/http.ts`, to `jobs/run.ts`, or to `main.ts` (`bootAccounts` inside the wait).
