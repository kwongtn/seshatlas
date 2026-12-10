# T4-H1a: M11.4, TLS that fails closed and a least-privilege role (Sonnet + advisor)

Scratch prefix `m11h1a_`. Container of your own: `seshatlas-m11-h1a` on 127.0.0.1:55461. ADR 0153. Notes `docs/handoffs/m11-notes/t4-H1a.md`. Size: medium.

## Goal
Plan 6.2: the connection is encrypted and authenticated when the operator says so, it fails closed, and the application does not run as a superuser.

## Read first
`docs/ideas/m11-postgres.md` 6.2 and 6.3, ADR-0148, `apps/server/src/config.ts` (`Config.database`, `SESHATLAS_DATABASE_SSL`, the password file, any migration login), `db/boot-pg.ts` (the runtime login's grant check, 42501), `deploy/docker-compose.postgres.yml`, `docs/handoffs/m11-pg19-facts.md`.

## Build
1. The modes of `SESHATLAS_DATABASE_SSL`: read what exists, add what plan 6.2 wants and nothing more. Refuse to start (exit 78, the message names the setting) when TLS is demanded and the server offers none, when the certificate does not verify (verify modes), and for a non-loopback host without
   an explicit choice (decide with the plan, write the decision in ADR-0153). Tests against your own container started with `ssl=on` and a throwaway self-signed certificate that the test makes in a temp folder with `openssl` (never committed): `require` works, `verify-full` with the right CA works,
   a wrong host or CA refuses, `off` against a `hostssl`-only `pg_hba` refuses. The connection string and the password never appear in a message or a log line (privacy).
2. Least privilege: an owner role (DDL, migrations) and a runtime role (DML only) as SQL that the official image runs once on an empty volume (`deploy/postgres-init/`), with the compose override running the app as the runtime role and migrating through the owner role (see how `boot-pg.ts` takes a migration login today and
   use the settings that exist; add one only if you must). Prove on your container: the runtime role cannot CREATE, ALTER or DROP; the app boots and serves; a missing grant gives the 42501 message with the grants to give (it exists: check it); migrations still run through the owner role.
3. `deploy/docker-compose.postgres.yml` (its header says the app is a superuser: fix it) and a new `docs/POSTGRES.md`, the operator guide: setup, secrets, TLS, roles, what is not supported yet. Short and factual; leave the headings "Search", "Backups", "Outage behaviour", "Moving a diary" for the other tracks (they fill them).

## Paths you own
`apps/server/src/config.ts` (+ test), `deploy/**`, `docs/POSTGRES.md`, ADR-0153, your notes. If the SSL options are mapped inside `apps/server/src/db/pg.ts`, make the smallest edit to that mapping only and say so in your report (H2 owns the rest of that file; H1b may touch `mapPgError`).
Not yours: `db/boot-pg.ts`, `log.ts` (H1b).
