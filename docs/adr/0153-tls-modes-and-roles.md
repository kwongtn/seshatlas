# ADR-0153: TLS that fails closed, and an owner role and a runtime role

Status: accepted, 2026-12-10 (M11.4, Tier 4, agent T4-H1a); amended 2026-12-11: the runtime role has MAINTAIN (decision 8).
Plan: `docs/ideas/m11-postgres.md` 6.2 and 6.3. Builds on [ADR-0148](0148-boot-and-storage-guards.md) (the boot, the exit codes, the
migration login) and [ADR-0143](0143-pg-migration-runner.md) (the runner). Operator guide: [docs/POSTGRES.md](../POSTGRES.md). Proof:
`apps/server/src/db/tls-roles.test.ts` (a PostgreSQL 19 container of its own, TLS only, both roles), `tls-refusal.test.ts` (no
server) and `config.test.ts`; notes in `docs/handoffs/m11-notes/t4-H1a.md`.

## Context
Plan 6.2 asks for "TLS `verify-full` by default off-host, `off` only explicit", one dedicated database and login, and an optional
separate migration role. Before this ADR the setting took `off` or `verify-full`, the compose override ran the application as the
superuser of the bundled server, and a TLS failure that Node words without a name of its own was retried for 60 s as an outage.

## Decisions

### TLS
1. **Three modes: `off`, `require`, `verify-full`.** `off` is plain. `require` is TLS without a look at the certificate
   (`rejectUnauthorized: false`): it keeps out a passive eavesdropper and nothing else, and says so wherever it is documented.
   `verify-full` checks the chain and that the certificate names the host (its `subjectAltName`). There is no `verify-ca`: Node
   cannot check the chain without also checking the name unless we replace `checkServerIdentity`, and a mode that accepts any
   certificate the CA ever signed is the weaker half of a good one. libpq's other words (`disable`, `allow`, `prefer`,
   `verify-ca`, `no-verify`), `true`, `false` and a wrong case are a refused start (exit 78) that names the setting; the values are
   not echoed.
2. **The default.** A host that is this machine (`localhost`, `127.x.x.x`, `::1`, a unix socket) defaults to `off`; every other
   host defaults to `verify-full`, and a blank or whitespace value counts as unset. This is the answer to "a host that is not this
   machine, with no explicit choice": it is not refused at configuration time (that would refuse the safe default and make every
   operator write it down), it is `verify-full`, so that leaving the setting out can never mean unencrypted. `off` for a remote
   host needs the operator to write it (the bundled compose file does, for its internal network).
3. **`SESHATLAS_DATABASE_CA_FILE` only with `verify-full`.** With `require` or `off` it is refused: a CA file that nobody checks
   would read like protection. A CA file replaces the system roots (Node's `ca` option), it is not added to them.
4. **The environment cannot weaken it.** The setting always becomes an explicit `ssl` option of `pg`; `pg` reads `PGSSLMODE` and
   its siblings only when it is given none, and Node's `rejectUnauthorized: true` is not overridden by
   `NODE_TLS_REJECT_UNAUTHORIZED=0`. Proved against a live server (`tls-roles.test.ts`).
5. **TLS never falls back to plain.** With `require` or `verify-full`, a server that offers no TLS is refused ("The server does
   not support SSL connections" is a handshake refusal).
6. **A TLS refusal is a refused start (exit 78), not "storage unavailable" (exit 1).** The configuration does not fit the server and
   waiting does not mend it (ADR-0148 decision 2, step 1). `db/boot-pg.ts` (committed with H1b's work, 354dbacb) now has `isTlsFailure`
   (a TLS or certificate code, or `pg`'s two codeless texts), `refusal()` returns a `StorageGuardError` for it, and the hint names
   the setting, the host name and the CA file. Finding: Node words a chain that OpenSSL refuses without a name (a CA signed with
   SHA-1, a key with explicit EC parameters) as the code `UNSPECIFIED`; it was not recognised as TLS, so it would have been waited
   on for 60 s. It is in `TLS_CODE` now.
7. **`28000` gets its own hint.** A server that takes TLS only answers a plain connection with `28000` ("no pg_hba.conf entry ...
   no encryption"), which is also the answer for a user with no line at all. The hint names `pg_hba.conf`, `SESHATLAS_DATABASE_SSL`
   and the user settings, and says nothing of the host or the user. It stays a `StorageUnavailableError`: the server answered.

### Roles
8. **Three logins, no new setting.** The bootstrap superuser (`postgres`) is used by the one-shot job and nothing else.
   `seshatlas_owner` owns the database and everything the migrations make, may CREATE, ALTER and DROP, and is not a superuser (no
   CREATEDB, CREATEROLE, REPLICATION or BYPASSRLS); it is the migration login, `SESHATLAS_DATABASE_MIGRATE_URL(_FILE)`, which ADR-0148
   already has. `seshatlas_app` is `SESHATLAS_DATABASE_URL`: SELECT, INSERT, UPDATE and DELETE on the tables, USAGE and SELECT on the
   sequences, SELECT on the migration journal, CONNECT, and **MAINTAIN** on the tables (track H5's finding): a purge
   rewrites the tables it touched with `REPACK`, and `REPACK` needs MAINTAIN on the table ("To repack a table, one must have the
   MAINTAIN privilege"; with the four DML rights alone the rewrite fails with 42501 while the purge still answers success, so the
   deleted text would stay in the table files, ADR-0157). MAINTAIN allows VACUUM, ANALYZE, REINDEX, REPACK and LOCK TABLE: it changes
   no schema and reads no row. Not granted: TRUNCATE, REFERENCES, TRIGGER, and any right to CREATE, ALTER or DROP.
9. **`deploy/postgres-init/roles.sql` is idempotent and does five things.** It makes the two roles when missing and sets both
   passwords from the values given (the way to change one); it gives the database to the owner and takes CONNECT and TEMPORARY from
   PUBLIC (a new database has them for everybody), then grants CONNECT to the app role; it pre-creates the schema `drizzle`
   (the migration journal) owned by the owner, with USAGE and SELECT for the app role, so that a server given no migration login
   can read the journal and start on a migrated database; it grants what exists; and it sets `ALTER DEFAULT PRIVILEGES FOR ROLE
   <owner>` on `public` (tables with MAINTAIN, sequences) and `drizzle` (tables), so that a table or sequence a later migration makes
   is granted by itself. Proved with `0001_search.sql`, which runs after the job (the app writes, searches and REPACKs it), and with a
   table made on the spot (a serial column, REPACK). Identity columns need no sequence grant. `public` is not writable by PUBLIC in
   PostgreSQL 15 and later and belongs to `pg_database_owner`, which is the owner role here.
10. **A one-shot compose service, not `docker-entrypoint-initdb.d`.** The first plan was SQL for the official image to run once on
    an empty volume. A probe (kiri, 2026-12-10) found two faults. The scripts run as uid 999, and a `file:` secret keeps the owner and
    the mode of the host file: with a root-owned 0600 file `cat` answered "Permission denied", psql's backtick gave an empty variable
    and the script went on with exit 0 (a roles script would have set an empty password and said nothing). On kiri's bind mounts the
    files showed as owned by the container's `postgres` user, so a script could read them there: whether it works depends on the host,
    which is worse than failing. And the scripts run once, on an empty data directory: a failed first run leaves a volume that is
    never initialised again, and a changed password file never reaches the database. `postgres-roles` runs the same SQL (`apply-roles.sh`, the image's `psql`) as root on every `up`, fails
    loudly on a missing or empty secret, and the app waits for it (`service_completed_successfully`). Verified with the real compose
    files and an image of the server: `up` ran the job again after a password file changed (the exited container is started again),
    and a restart of the app took the new password.
11. **The app container holds both logins.** The server migrates at boot with the owner login and closes that session before it
    serves: after the boot no session belongs to the owner (tested), and the pool can neither change the schema nor create a
    temporary table. This protects against a statement the application should not run, not against code running inside the
    container, which can read the owner's file. A deployment that wants the owner's login out of the app container leaves
    `SESHATLAS_DATABASE_MIGRATE_URL(_FILE)` out once the database is migrated: a start with the runtime login alone is supported and
    tested (the journal is readable by it). A start that finds a migration pending is refused and changes nothing (`PostgreSQL
    migration failed (42501): set SESHATLAS_DATABASE_MIGRATE_URL to a role that may create tables`, tested), so each upgrade that
    adds a migration needs one start with the migration login.
12. **TLS is off on the compose network, on purpose.** The `database` network is internal and holds two containers of one host;
    the bundled server has no certificate. The compose file sets `SESHATLAS_DATABASE_SSL=off` for that one link and says why. Any
    other server keeps the default.

## Consequences and limits
- `require` is not authentication. It is for a server whose certificate the operator cannot give a CA for.
- `verify-full` needs the host name in the certificate's `subjectAltName`; connecting by IP address needs an IP entry there.
- No client certificates, no `verify-ca`, no revocation lists.
- `roles.sql` sends the passwords in `ALTER ROLE ... PASSWORD`: a server that logs DDL (`log_statement = ddl` or `all`, not the
  default) would write them to its log; the job's `psql` has them as `-v` variables for the life of a container that runs
  nothing else. The script says to keep `log_statement` at `none` while it runs.
- A database whose tables another role made (the earlier bundled setup made them as the superuser) is not taken over; give the
  tables to the owner (`ALTER TABLE ... OWNER TO`), or start on an empty volume. Nothing real lives on that setup yet.
- `seshatctl db migrate` writes a progress table, so it needs the owner login (track C1).
- A deployment whose application login is not the table owner must give it MAINTAIN on the diary's tables (`roles.sql` does, and
  sets it as a default privilege): without it a purge cannot rewrite them and the deleted text stays in the table files.
- `StorageSummary.tls` carries the mode (`off`, `require`, `verify-full`), so a settings screen can tell the three apart.

## Not done here
The header lines of `docker-compose.postgres.yml` about what does not work yet are the orchestrator's to rewrite at the end of
Tier 4. `scripts/docker-pg-smoke.mjs` still runs the app as a superuser; a variant with the roles is the orchestrator's.
