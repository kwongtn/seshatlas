# T4-H1a notes: TLS that fails closed, a least-privilege runtime role, the compose override, the operator guide (M11.4)

Agent T4-H1a (Sonnet, advisor). 2026-12-10 and 2026-12-11. ADR-0153. Clone branch `m11-t4`.

## What I built
- **TLS modes.** `apps/server/src/config.ts`: `SESHATLAS_DATABASE_SSL` is `off`, `require` or `verify-full`; a host that is not this machine
  defaults to `verify-full` (blank counts as unset), loopback and sockets to `off`; libpq's other words and a wrong case are a refused
  start that names the setting; `SESHATLAS_DATABASE_CA_FILE` only with `verify-full`. `config.test.ts` covers it.
- **The pg side (committed by H1b inside 354dbacb, my four hunks):** `db/boot-pg.ts` `clientConfig` maps the mode to `rejectUnauthorized`,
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
- My boot-pg.ts and boot-pg.test.ts hunks were committed by H1b inside 354dbacb (main's message), not by me.
- The compose proof ran containers named `seshatlas-m11-h1a-postgres-1`, `-postgres-roles-1` and `-seshatlas-1` (project `seshatlas-m11-h1a`, no
  published port), removed with `down -v`. The container test takes a Docker-picked port unless `SESHATLAS_TEST_TLS_PORT` is set (I ran it on 55461).

## Found, not fixed
- H5's ADR-0157 decision 7 still says the bundled runtime role has no MAINTAIN: it has since 4aedf5a8 (H5 to update its text).
- `scripts/docker-pg-smoke.mjs` still runs the app as a superuser against a container of its own. A variant on the compose files and the roles
  (build the image from this branch, `up`, setup, save, search, restart, outage) is the orchestrator's to add.
- The paragraph "RUNS, BUT NOT FOR A REAL DIARY YET" in the compose header and the first lines of `docs/POSTGRES.md` ("being written section by
  section") are stale now that the search tables, `seshatctl db` and the backup exist: main rewrites them at the end of Tier 4.
- The roles script sends the passwords in `ALTER ROLE ... PASSWORD`: a server that logs DDL would write them to its log (the script says to keep
  `log_statement` at `none`). Computing the SCRAM verifier on the client would remove it; not done.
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
`apps/server/src/config.ts`, `config.test.ts`; `apps/server/src/db/tls-refusal.test.ts`, `tls-roles.test.ts` (new); `apps/server/src/db/boot-pg.ts`,
`boot-pg.test.ts` (my hunks, committed by H1b); `apps/server/README.md` (three rows and one sentence); `deploy/postgres-init/roles.sql`,
`apply-roles.sh` (new); `deploy/docker-compose.postgres.yml`; `docs/POSTGRES.md`; `docs/adr/0153-tls-modes-and-roles.md`;
`docs/handoffs/m11-notes/t4-H1a.md`.

## Commits
- `f12e9aa1` POSTGRES.md headings (the skeleton)
- `354dbacb` (H1b) carries my boot-pg.ts and boot-pg.test.ts hunks
- `95cdd1dd` SESHATLAS_DATABASE_SSL: off, require, verify-full; config, config tests, tls-refusal tests
- `a42017d9` roles script, one-shot job, compose override, tls-roles.test.ts
- `4aedf5a8` MAINTAIN for the runtime role; ADR-0153; README rows
- `6b4cb67b` POSTGRES.md sections
- `28c4d3b6` these notes (first version)
- the commit after it: the compose header says MAINTAIN, the pending-migration test, `SESHATLAS_TEST_TLS_PORT`, the ADR and guide text on a runtime-only start
