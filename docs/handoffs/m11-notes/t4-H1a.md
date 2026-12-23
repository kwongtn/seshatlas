# T4-H1a notes: TLS that fails closed, a least-privilege runtime role, the compose override, the operator guide (M11.4)

Agent T4-H1a (Sonnet, advisor). 2026-12-10 and 2026-12-11. ADR-0153. Clone branch `m11-t4`.

## What I built
- **TLS modes.** `apps/server/src/config.ts`: `SESHATLAS_DATABASE_SSL` is `off`, `require` or `verify-full`; a host that is not this machine
  defaults to `verify-full` (blank counts as unset), loopback and sockets to `off`; libpq's other words and a wrong case are a refused
  start that names the setting; `SESHATLAS_DATABASE_CA_FILE` only with `verify-full`. `config.test.ts` covers it.
- **The pg side (committed by H1b inside b5503b27, my four hunks):** `db/boot-pg.ts` `clientConfig` maps the mode to `rejectUnauthorized`,
  `TLS_CODE` gets `UNSPECIFIED`, `isTlsFailure`, `hintFor` (28P01, a separate 28000 hint, a TLS hint that names the setting, the host
  name and the CA file), `refusal()` returns a `StorageGuardError` (exit 78) for a TLS failure. One expectation of `boot-pg.test.ts`
  changed (the TLS-no-support case is now a `StorageGuardError`).
- **Tests:** `db/tls-refusal.test.ts` (16, no server: the mapping, the environment cannot weaken it, every TLS code is a refused start with
  no password, user, URL or driver text) and `db/tls-roles.test.ts` (30, a PostgreSQL 19 container that the test makes and removes).
- **Roles:** `deploy/postgres-init/roles.sql` (idempotent; owner and app role; MAINTAIN since H5's request), `apply-roles.sh`.
- **Compose:** `deploy/docker-compose.postgres.yml`: header fixed (the app is no superuser), the one-shot service `postgres-roles`, the app
  runs as `seshatlas_app` and migrates through `seshatlas_owner` (`SESHATLAS_DATABASE_MIGRATE_URL_FILE`), four secret files, no new setting.
  The REPACK comment is in operator terms (free disk of at least table plus indexes; ACCESS EXCLUSIVE on the table meanwhile). The header
  paragraph "RUNS, BUT NOT FOR A REAL DIARY YET ..." is the original, for main to rewrite at the end of Tier 4.
- **Docs:** ADR-0153; `docs/POSTGRES.md` (Setup, Secrets, TLS, Roles, What is not supported yet; the other four headings are untouched);
  the three rows of `apps/server/README.md` and its stale "does not connect to PostgreSQL yet" sentence.

## Decisions (reasons are in ADR-0153)
- No `verify-ca`; `require` is TLS without authentication and says so; a CA file with `require` is refused.
- "A non-loopback host without an explicit choice" is answered by the default, `verify-full`, not by a refusal at configuration time.
- A TLS refusal is exit 78 (the configuration does not fit the server), not a 60 s wait. A server that takes TLS only answers `off` with
  28000: a hint that names `pg_hba.conf` and the setting, still exit 1.
- A one-shot compose service instead of `docker-entrypoint-initdb.d` (approved by main). Probe on kiri: the scripts run as uid 999; a
  root-owned 0600 secret gave `cat: Permission denied`, an empty psql variable and exit 0; on kiri's bind mounts the same files showed as
  owned by `postgres` and were readable, so it works or fails by host. initdb.d also runs once only.
- The `drizzle` schema is pre-created by the roles script (owner, USAGE and SELECT for the app role), so a server with no migration login
  starts on a migrated database. `ALTER DEFAULT PRIVILEGES FOR ROLE owner` covers tables and sequences that later migrations make.
- MAINTAIN for the app role (track H5): REPACK needs it; without it the rewrite of a purge fails with 42501 and the purge answers success.

## Evidence
- `cd apps/server && SESHATLAS_TEST_TLS_CONTAINER=seshatlas-m11-h1a corepack pnpm exec vitest run --project server --maxWorkers=1 src/config.test.ts src/db/boot-pg.test.ts src/db/tls-refusal.test.ts src/db/tls-roles.test.ts`
  gave **4 files, 176 passed, 29 skipped** (the skips are the PostgreSQL cases of `boot-pg.test.ts`, which need the shared container). The container
  test alone is 31 tests in 6 to 20 s. Without the variable it is skipped (145 passed, 60 skipped for the four files).
- PostgreSQL project: `SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url)` (run from the repo root) `SESHATLAS_TEST_DB_PREFIX=m11h1a_ corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=1 src/config.test.ts src/db/boot-pg.test.ts src/db/tls-refusal.test.ts`: **3 files, 174 passed**.
  `tls-roles.test.ts` is marked `// sqlite-only:` (it makes its own container), so the PostgreSQL project skips it.
- What the container test shows (hostssl-only server, a throwaway CA made by `openssl` in a temp folder): `require` works; `verify-full` with the CA
  works and every session of the app is TLS; a host the certificate does not name, another CA and the system roots are refused as `StorageGuardError`
  naming `SESHATLAS_DATABASE_SSL` and `_CA_FILE`; `off` is refused with 28000; `NODE_TLS_REJECT_UNAUTHORIZED=0`, `PGSSLMODE=disable` and
  `PGSSLROOTCERT` change nothing; a server with `ssl = off` is refused by `require` and by `verify-full`; the server process with a wrong CA exits 78,
  stderr names the setting, no password or URL anywhere. Roles: not superusers, the database is the owner's, PUBLIC cannot connect; the server
  migrates through the owner login (every table owned by `seshatlas_owner`, `pg_trgm` too) and afterwards only the runtime role has sessions;
  CREATE TABLE, CREATE TEMP TABLE, CREATE SCHEMA, CREATE EXTENSION, ALTER, DROP, TRUNCATE, CREATE INDEX, CREATE and ALTER ROLE, a write to the
  journal: all 42501; the privileges are pinned exactly (four DML rights and MAINTAIN, no TRUNCATE, REFERENCES or TRIGGER; sequences USAGE
  and SELECT); `readings_search` (made by `0001_search.sql` after the job) is written, searched and REPACKed by the app role; a table made later
  (serial column) is granted by itself, MAINTAIN too; REPACK fails with 42501 once MAINTAIN is revoked and works again after the grant; a revoked
  SELECT on `users` is a refused start with the grants to give (42501) and starts again after the grant; a start with no migration login works;
  a pending migration is refused for a start with the runtime login only (`PostgreSQL migration failed (42501): set SESHATLAS_DATABASE_MIGRATE_URL to a role that may create tables`),
  changes nothing, and applies with the migration login; the job runs again, rotates a password (old refused 28P01, new accepted), and an empty password file fails and changes nothing;
  `main.ts` as a process on the runtime role over `verify-full`, with the password and migration URL from files: `/readyz` 200, the first
  account, a reading saved and found by `GET /api/search`, exit 0 on SIGTERM.
- **The compose files with a real image** (`seshatlas:m11`, which predates S1, in a scratch copy of `deploy/`, project `seshatlas-m11-h1a`,
  `up -d --no-build seshatlas`): `postgres` healthy, `postgres-roles` exit 0, `seshatlas` healthy; `applied the PostgreSQL migrations`
  (0000_baseline) through the owner; 42 tables owned by `seshatlas_owner`; the lock session is `seshatlas_app`; DDL as `seshatlas_app`:
  "permission denied for schema public", "must be owner of table users" (ALTER, DROP), "permission denied to create temporary tables";
  `/readyz` 200. A changed `database_app_password` plus `up -d` started the job again (its `StartedAt` changed) and `restart seshatlas` served
  with the new password. A changed `database_admin_password` after the volume was made: the job exits 2 (`password authentication failed for
  user "postgres"`), so the app would not start (documented). `down -v` removed everything of the project.
- `corepack pnpm exec tsc --noEmit -p .` in `apps/server`: no output. Guards: no-randomness, async-misuse, db-access, sql-portability, user-scope,
  `db-generate --check`, `extract-schemas --check` all ok on the final tree. Biome clean on my four `.ts` files.
- Findings on the way: Node words a chain that OpenSSL refuses without a name (CA signed with SHA-1, key with explicit EC parameters, the defaults of
  the LibreSSL on this Mac) as `UNSPECIFIED`: it was not a TLS code, so it would have been waited on as an outage. `ALTER SYSTEM SET ssl = off` does
  nothing when the container was started with `-c ssl=on`; the test turns TLS on and off by `ALTER SYSTEM` and a reload.

## Re-run
`cd apps/server && SESHATLAS_TEST_TLS_CONTAINER=seshatlas-m11-h1a SESHATLAS_TEST_TLS_PORT=55461 corepack pnpm exec vitest run --project server --maxWorkers=1 src/db/tls-roles.test.ts`
(needs docker and `openssl`; the name must not exist; the test removes its container; without the port variable Docker picks the port). The unit files run without it. The compose proof needs
a scratch copy of `deploy/` with the four secret files, an `override.yml` that sets `image: seshatlas:<tag>` for `seshatlas` and
`SESHATLAS_SETUP_TOKEN`, and `SESHATLAS_DOMAIN=localhost docker compose -p <name> -f docker-compose.yml -f docker-compose.postgres.yml -f override.yml up -d --no-build seshatlas`.

## Deviations from the brief
- The `require` mode: plan 6.2 names `verify-full` and `off`; the brief's own test list says "`require` works", and main approved the three values.
- A one-shot compose service instead of SQL in `deploy/postgres-init/` for the image's initdb.d (approved by main; the probe is in ADR-0153).
- My boot-pg.ts and boot-pg.test.ts hunks were committed by H1b inside b5503b27 (main's message), not by me.
- The compose proof ran containers named `seshatlas-m11-h1a-postgres-1`, `-postgres-roles-1` and `-seshatlas-1` (project `seshatlas-m11-h1a`, no
  published port), removed with `down -v`. The container test takes a Docker-picked port unless `SESHATLAS_TEST_TLS_PORT` is set (I ran it on 55461).

## Found, not fixed
- H5's ADR-0157 decision 7 still says the bundled runtime role has no MAINTAIN: it has since f6a45bcb (H5 to update its text).
- `scripts/docker-pg-smoke.mjs` still runs the app as a superuser against a container of its own. A variant on the compose files and the roles
  (build the image from this branch, `up`, setup, save, search, restart, outage) is the orchestrator's to add.
- The paragraph "RUNS, BUT NOT FOR A REAL DIARY YET" in the compose header and the first lines of `docs/POSTGRES.md` ("being written section by
  section") are stale now that the search tables, `seshatctl db` and the backup exist: main rewrites them at the end of Tier 4.
- (Fixed after review R4, see the last section.) The roles script sent the passwords in `ALTER ROLE ... PASSWORD`; "keep `log_statement` at `none`"
  was not enough. Computing the SCRAM verifier on the client would still remove the cleartext on the wire; not done.
- A password with `@`, `:` or `/` must be percent-encoded in `database_migrate_url` by hand; the guide says so, the recipe uses hex.
- A password file changed and `up` run again changes the password in the database, but the running app keeps the old one until it is restarted.
- MAINTAIN also allows `LOCK TABLE` in any mode, so a bug in the app could block a table. Accepted: the app owns its database.
- `tls-roles.test.ts` was run on this Mac only (LibreSSL `openssl`, kiri). The openssl flags are the ones that LibreSSL and OpenSSL 3 share.

## Not checked
- A managed PostgreSQL service (the roles script's `ALTER DATABASE ... OWNER`, `pg_trgm` created by a role that is not a superuser, MAINTAIN).
- The compose stack with an image built from this branch (only `seshatlas:m11` was used, so migration 0001 ran in the container test and not in
  the compose proof), on a Linux host (uid 1000 and the owner of the secret files), and with Caddy in front.
- TLS to the bundled server (it has no certificate; the link is internal and plain by design), client certificates, a real CA chain with an intermediate.
- IPv6-only hosts, Windows, PostgreSQL older than 19 (not supported).
- The full suite, `corepack pnpm check` and the Playwright e2e (the orchestrator's).

## Files changed
`apps/server/src/config.ts`, `config.test.ts`; `apps/server/src/db/tls-refusal.test.ts`, `tls-roles.test.ts` (new), `roles-script.test.ts` (new, after review R4); `apps/server/src/db/boot-pg.ts`,
`boot-pg.test.ts` (my hunks, committed by H1b); `apps/server/README.md` (three rows and one sentence); `deploy/postgres-init/roles.sql`,
`apply-roles.sh` (new); `deploy/docker-compose.postgres.yml`; `docs/POSTGRES.md`; `docs/adr/0153-tls-modes-and-roles.md`;
`docs/handoffs/m11-notes/t4-H1a.md`.

## Commits
- `8e40be49` POSTGRES.md headings (the skeleton)
- `b5503b27` (H1b) carries my boot-pg.ts and boot-pg.test.ts hunks
- `e892307b` SESHATLAS_DATABASE_SSL: off, require, verify-full; config, config tests, tls-refusal tests
- `2d60e961` roles script, one-shot job, compose override, tls-roles.test.ts
- `f6a45bcb` MAINTAIN for the runtime role; ADR-0153; README rows
- `d3d085cb` POSTGRES.md sections
- `cb3465d3` these notes (first version)
- the commit after it: the compose header says MAINTAIN, the pending-migration test, `SESHATLAS_TEST_TLS_PORT`, the ADR and guide text on a runtime-only start

## After review R4 (B1, B3, S4; `review-t4-R4.md`)
Commits: `a3738e17` (the job, `roles.sql`, the tests), `421df933` (POSTGRES.md, ADR-0153), `53bdb4c8` (the admin password's line ends), and the
commit of this section.

**B1, the passwords in the process list and the server log.** Reproduced first (own container `seshatlas-m11-h1a2`, a second session holding
`BEGIN; ALTER ROLE seshatlas_owner CONNECTION LIMIT 5`, the job with `PGOPTIONS=-c lock_timeout=3s`, fake sentinel secret files): the old job's
psql line in `docker top` held `-v owner_password=<sentinel> -v app_password=<sentinel>`, and the server log gained 2 lines with the sentinel (the
`STATEMENT:` of "still waiting" and of "canceling statement due to lock timeout"). What changed:
- `apply-roles.sh` gives psql no password: `-c '\set owner_password `tr -d "\r\n" < "$SECRETS_DIR/database_owner_password"`'` (same for app), then
  `-f roles.sql`; `SECRETS_DIR` is exported resolved (compose sets none: `/run/secrets`). Line ends: psql's backtick strips ONE trailing newline
  (probed on the 19 psql: `abc\n\n` gives `abc\n`, `abc\r\n` gives `abc\r`) while the app trims everything, so the file goes through `tr -d '\r\n'` by
  input redirection (no password in an argument). The admin password gets the same (`$(cat)` kept the CR, initdb does not: a CRLF admin file
  made the job's login fail on a fresh volume; seen with the real compose job, fixed in `53bdb4c8`).
- `roles.sql` starts, before the `SELECT ... \gset` guard (which sends both passwords too), with 11 `SET`s for its own session:
  `log_min_error_statement = panic`, `log_lock_waits = off`, `log_statement = 'none'`, `log_min_duration_statement = -1`,
  `log_min_duration_sample = -1`, `log_transaction_sample_rate = 0`, `debug_print_parse/raw_parse/rewritten/plan = off`, `track_activities = off`.
  Names and contexts checked in `pg_settings` of PostgreSQL 19 (all superuser or user). A non-superuser stops at the first (fail closed, tested).
  `log_statement_sample_rate`, `log_duration` and `log_parameter_max_length*` are not set: they log no statement text once the
  others are off (the test with a server that has the first two on shows none) (`log_min_error_statement = panic` is what stops the `STATEMENT:` line of every other message).
- B3: "in its own database" in `roles.sql`, POSTGRES.md (roles table), ADR-0153 decision 9 (which now says `postgres` and `template1` keep
  CONNECT and TEMPORARY for PUBLIC). No REVOKE on databases the job does not own, as asked.
- S4: CLUSTER and the clustered-index flag in `roles.sql`, POSTGRES.md (MAINTAIN bullet), ADR-0153 decision 8.
- Also edited, not in the lines named: the by-hand example in POSTGRES.md (it taught `-v owner_password=...`, the same finding), and ADR-0153 got a
  decision 13 and a rewritten limits bullet (what still leaks).

**Proof** (real PostgreSQL 19 on kiri; the sentinels are fakes such as `s3ntinel-owner-pw`; the container is removed):
- Held lock, new job: `docker top` shows the psql line (`-c \set owner_password ... -f /postgres-init/roles.sql`) with 0 sentinels, `ps -eo args`
  inside 0; the job ends on "canceling statement due to lock timeout"; the server log gained no sentinel line (2 before, 2 after), only the
  `ERROR` and its `CONTEXT`; the job's own output has none. The statement view shows `disabled|` (no query) for the waiting backend.
- A backend killed (SIGKILL) while it waits: the old job's log has `DETAIL: Failed process was running: ALTER ROLE ... PASSWORD '<sentinel>'`; the new
  job's has none; the new job without `SET track_activities = off` leaks it again (so that line is needed).
- The real compose job (kiri, `file:` secrets at `/run/secrets`, SECRETS_DIR unset, the admin and app files ending `\r\n` and the owner file `\n\n`, then a second `up`
  with a rotated app password): exit 0, both role logins work with the clean passwords, no sentinel in the server log or the job log.
- By hand: the documented `psql -c '\set ...' -f roles.sql` works (custom role names); a mistyped path gives an empty password and the existing guard
  stops it (exit 3, nothing sent); no password at all, the same.
- Tests, `tls-roles.test.ts` (36 tests, 31 before) with `SESHATLAS_TEST_TLS_CONTAINER=seshatlas-m11-h1a2 SESHATLAS_TEST_TLS_PORT=55466`: the `/run/secrets`
  default with CRLF files; a held lock (process list non-empty and clean, statement view, job output, server log, with a control: the same statement
  at the defaults is in the log twice with its password); a crash of the waiting backend (control: a plain `ALTER ROLE`); a server set to
  `log_statement = all` with the parse-tree dumps on, and an administrator that may not set the parameters (refused at the first `SET`); the final
  sweep of the log. `roles-script.test.ts` (2 tests, no server): no `-v ...password` in the script, the `SET`s before the first password statement.
  Seen to fail on: the old job (4 tests), the new script with the `SET` block removed (3), the old script with the new SQL (2), and without
  `track_activities` (3). Five focused files (those two, `tls-refusal`, `boot-pg`, `config`): 187 passed, 38 skipped (container tests of
  other files), one worker. `tsc`, Biome (my `.ts` files), the guards: green.

**Not done, and what still leaks.** (1) The superuser's password is in psql's environment (`PGPASSWORD`): root in the job container can read it.
(2) The job reaches the bundled server without TLS, so both role passwords cross the internal compose network in cleartext. (3) Anything that records
statements outside the log (`pg_stat_statements`, `auto_explain`, a pooler or proxy) is not switched off; the bundled image loads none. (4) By hand, the
operator's own shell history, process list and psql sessions. (5) A SCRAM verifier computed on the client would remove (2) and (3); not done. (6) An
administrator that may not SET those parameters (a managed service's) cannot run the file at all; I did not add an opt-out (a question for the owner:
something like `\set log_guard off`, loud, if a managed service needs it). Not run on a managed service. The compose service needed no change (the default
directory is `/run/secrets`); its header comment is the docs agent's.
**For main:** ADR-0157 decision 7 (line 144) says MAINTAIN "allows no schema change": the same S4 claim, not my path. S5: `m11-boot.md:78` says a refused
TLS start exits 1; ADR-0153 decision 6 and `boot-pg.ts` `refusal()` make it 78.
