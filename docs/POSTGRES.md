# PostgreSQL storage: operator guide

Seshatlas keeps its diary in a SQLite file by default. This guide is for running it on **PostgreSQL 19** instead (M11; the plan is
[ideas/m11-postgres.md](ideas/m11-postgres.md)). PostgreSQL 19 is the only supported version. Nothing here changes a SQLite deployment.

This file is being written section by section. The sections marked "not written yet" belong to the track that builds the feature.

## Setup

**What the server needs from PostgreSQL.**
- PostgreSQL **19**. No other version is supported, and there is no code for older ones.
- A database of its own, in UTF-8, with text compared by its bytes (the builtin `C.UTF-8` locale), as SQLite does. The boot checks
  this before it writes anything and refuses (exit 78) with the statement that makes such a database:
  `CREATE DATABASE seshatlas TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'`.
- The `pg_trgm` extension. It ships with PostgreSQL (contrib) and is a *trusted* extension, so the first migration creates it
  (`CREATE EXTENSION IF NOT EXISTS pg_trgm`) with the migration login, which therefore needs CREATE on the database (the owner of
  the database has it). Whether each managed PostgreSQL service lets a role that is not a superuser do this is **not verified**.
- One server per database. A second server on the same database is refused (the one-server lock, a session advisory lock): connect
  directly or through a pooler in session mode, never in transaction mode.

**The bundled PostgreSQL** (`deploy/docker-compose.postgres.yml`, an override of `docker-compose.yml`). Make the secret files
(next section), then, from `deploy/`:

```
SESHATLAS_DOMAIN=journal.example.com docker compose -f docker-compose.yml -f docker-compose.postgres.yml up -d --build
```

Give every later `docker compose` command the same two `-f` flags, or put `COMPOSE_FILE=docker-compose.yml:docker-compose.postgres.yml`
in `deploy/.env`. The first start makes the PostgreSQL volume (the database with the right locale), the one-shot service
`postgres-roles` makes the two roles, and only then does the app start, migrate and listen. `docker compose logs postgres-roles`
ends with `roles.sql: seshatlas_owner owns seshatlas and migrates it; seshatlas_app may read and write its tables`;
`docker compose logs seshatlas` shows `opening PostgreSQL`, `applied the PostgreSQL migrations` and `listening`. The database sits on an
internal network with no published port.

**Your own PostgreSQL server.** Make the database (statement above), make the roles with `roles.sql` as an administrator of that
server (see "Roles"), then give the app its settings, which are the ones in the table of `apps/server/README.md`:

```
SESHATLAS_DATABASE_URL=postgres://seshatlas_app@db.example:5432/seshatlas
SESHATLAS_DATABASE_PASSWORD_FILE=/run/secrets/database_app_password
SESHATLAS_DATABASE_MIGRATE_URL_FILE=/run/secrets/database_migrate_url   # postgres://seshatlas_owner:<password>@db.example:5432/seshatlas
SESHATLAS_DATABASE_SSL=verify-full                                      # the default for a host that is not this machine
SESHATLAS_DATABASE_CA_FILE=/run/secrets/database_ca.pem                 # when the server's certificate is not signed by a public CA
```

A data folder that has been used with PostgreSQL is marked, and the server refuses to start on it without the URL (and the other
way round: an empty database beside a `db.sqlite` that holds data). Moving an existing SQLite diary is "Moving a diary" below.

## Secrets

Four files, none of them in the environment of a container (so none in `docker inspect`), none in a log line or an error message of
the app or its tools, and, through the roles job, none in the process list and none in the log of the PostgreSQL server (the tests
look for them; what that does not cover is under "Roles", "Limits of the script"):

| File (in `deploy/secrets/`) | What it holds | Read by |
|---|---|---|
| `database_admin_password` | the password of the superuser `postgres` | `postgres` (once, when the volume is made) and `postgres-roles` |
| `database_owner_password` | the password of `seshatlas_owner` | `postgres-roles` |
| `database_app_password` | the password of `seshatlas_app` | `postgres-roles`, and the app (`SESHATLAS_DATABASE_PASSWORD_FILE`) |
| `database_migrate_url` | the whole URL of the owner login, `postgres://seshatlas_owner:<owner password>@postgres:5432/seshatlas` | the app (`SESHATLAS_DATABASE_MIGRATE_URL_FILE`) |

Make them like this (random hex has no character that a URL would need escaped; a password of your own with `@`, `:` or `/` in it must
be percent-encoded in `database_migrate_url`):

```
mkdir -p secrets && chmod 700 secrets
for n in admin owner app; do openssl rand -hex 32 | tr -d '\n' > secrets/database_${n}_password; done
printf 'postgres://seshatlas_owner:%s@postgres:5432/seshatlas' "$(cat secrets/database_owner_password)" > secrets/database_migrate_url
chmod 600 secrets/*
```

`database_app_password` and `database_migrate_url` must be readable by uid 1000 inside the app container, like `session_secret`: on
Linux, if your user is not uid 1000, `sudo chown 1000` them. The other two are read as root.

- **Change a password:** edit the file (and `database_migrate_url` for the owner's), run `docker compose up -d` again (the one-shot job
  runs on every `up` and sets the passwords from the files), then `docker compose restart seshatlas` (the app reads its files at
  start). Checked with the real compose files.
- **`database_admin_password` is read by PostgreSQL once, when the volume is first made.** Changing the file afterwards makes
  `postgres-roles` fail (`password authentication failed for user "postgres"`), and the app does not start without it. To change it,
  change the password in the database first (`docker compose exec postgres psql -U postgres seshatlas`, then `\password`), then the file.
- A password file that is missing or empty stops the job with a message that names the file and nothing else, and the app does not start.

## TLS

`SESHATLAS_DATABASE_SSL` has three values; anything else (libpq's `disable`, `prefer`, `verify-ca`, a wrong case) stops the boot.

| Value | What it does | Use it |
|---|---|---|
| `verify-full` | TLS. The certificate must be signed by the CA in `SESHATLAS_DATABASE_CA_FILE` (the system's roots when it is not set) and must name the host you connect to | the default for every host that is not this machine |
| `require` | TLS, certificate **not** checked. It keeps out someone who only listens; it does not stop a server in the middle | when you cannot give the app a CA, and accept that |
| `off` | plain | the default for `localhost`, `127.x.x.x`, `::1` and a unix socket; for any other host only when you write it |

- **It fails closed.** Leaving the setting out or blank for a host that is not this machine means `verify-full`, never plain. A TLS
  mode never falls back to plain: a server that offers no TLS, a certificate that is not trusted, a certificate for another name or
  an expired one stops the start (exit 78) with a message that names `SESHATLAS_DATABASE_SSL`, and `SESHATLAS_DATABASE_CA_FILE` for
  the certificate cases. The URL, the user and the password are never in it. A server that takes TLS only (`hostssl` lines in
  `pg_hba.conf`) answers `off` with `28000`, and the message names `pg_hba.conf` and the setting.
- `SESHATLAS_DATABASE_CA_FILE` (a PEM file, readable at boot) goes only with `verify-full`; with `require` or `off` it is refused. It
  replaces the system's roots, it does not add to them.
- The environment cannot weaken it: `PGSSLMODE`, `PGSSLROOTCERT` and `NODE_TLS_REJECT_UNAUTHORIZED=0` have no effect on what the
  server does (checked against a live server).
- **The bundled PostgreSQL is reached with `off`, on purpose:** the compose file sets it for the one link between the app and the
  database, an internal network with no route out and no other container, and the bundled server has no certificate. Any other
  server keeps the default.
- Not supported: client certificates, `verify-ca`, revocation lists.

**Making your own server offer TLS.** In `postgresql.conf`: `ssl = on`, `ssl_cert_file`, `ssl_key_file` (the key readable by the
`postgres` user only, mode 0600); in `pg_hba.conf` a `hostssl ... scram-sha-256` line for the app's addresses and no plain `host`
line for them. The certificate must carry the name you put in `SESHATLAS_DATABASE_URL` in its `subjectAltName` (the common name does
not count; an IP address needs an IP entry). A throwaway CA and certificate, for a host called `db.example`:

```
openssl req -x509 -newkey rsa:2048 -nodes -days 365 -sha256 -subj "/CN=Seshatlas PostgreSQL CA" \
  -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" -keyout ca.key -out ca.crt
printf 'subjectAltName=DNS:db.example\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature\nextendedKeyUsage=serverAuth\n' > server.cnf
openssl req -new -newkey rsa:2048 -nodes -subj "/CN=db.example" -keyout server.key -out server.csr
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 365 -sha256 -extfile server.cnf -out server.crt
```

Put `server.crt` and `server.key` on the server, give the app `ca.crt` as `SESHATLAS_DATABASE_CA_FILE`. Sign with SHA-256 or better, and
use RSA or a named curve: Node refuses a chain signed with SHA-1 or a key with explicit curve parameters (the defaults of some
LibreSSL builds) with the code `UNSPECIFIED`, which the message reports as a TLS refusal. To see that the app's sessions are
encrypted: `SELECT a.usename, a.application_name, s.ssl FROM pg_stat_activity a JOIN pg_stat_ssl s USING (pid) WHERE a.application_name LIKE 'seshatlas%'`.

## Roles

Three logins, and the application is none of them a superuser ([ADR-0153](adr/0153-tls-modes-and-roles.md)):

| Role | Used by | Can | Cannot |
|---|---|---|---|
| `postgres` (the image's superuser; on your own server, your administrator) | the one-shot job `postgres-roles`, and you | everything | nothing runs the app as it |
| `seshatlas_owner` | the migrations at boot (`SESHATLAS_DATABASE_MIGRATE_URL`), and `seshatctl db` when it writes | owns the database and every table; CREATE, ALTER, DROP; makes `pg_trgm` | not a superuser; no CREATEDB, CREATEROLE, REPLICATION or BYPASSRLS |
| `seshatlas_app` | the server (`SESHATLAS_DATABASE_URL`) | SELECT, INSERT, UPDATE, DELETE and MAINTAIN on the tables; USAGE and SELECT on the sequences; SELECT on the migration journal | in its own database: CREATE, ALTER, DROP, TRUNCATE, temporary tables, extensions; makes no role. The job does not change the other databases of the server: `PUBLIC` keeps CONNECT and TEMPORARY on `postgres` and `template1` |

The server migrates with the owner login at boot and closes that session before it serves: after the start every session of the
diary is the runtime role's. A server given no migration login starts on a database that is already migrated (it only reads the
journal). If the runtime role lacks a grant on a table the start is refused (exit 78) with the tables and the privileges
it lacks, and says what to grant.

**`deploy/postgres-init/roles.sql`** makes all this. In the compose stack the one-shot service `postgres-roles` runs it on every `up`
(it is idempotent, and it is how a password changes). On your own server run it once as an administrator that may create roles and
give a database away, connected to the diary database:

```
psql -X -v ON_ERROR_STOP=1 \
  -c '\set owner_password `tr -d "\r\n" < /path/to/owner_password`' \
  -c '\set app_password `tr -d "\r\n" < /path/to/app_password`' \
  -f deploy/postgres-init/roles.sql "postgres://admin@db.example/seshatlas"
```

(`-v owner_role=` and `-v app_role=` rename the roles. Both passwords are required. psql reads the password files itself: a
`-v owner_password=...` would put the password in the process list of the machine you run it on.) It makes the roles when missing and sets their
passwords, gives the database to the owner, takes CONNECT and TEMPORARY from PUBLIC, grants CONNECT to the app role, makes the schema
`drizzle` (the migration journal) readable to it, grants what exists, and sets `ALTER DEFAULT PRIVILEGES FOR ROLE seshatlas_owner`, so a
table a later migration makes is granted by itself: you do not run it again after an upgrade.

- **MAINTAIN.** A purge rewrites the tables it touched with `REPACK`, which needs MAINTAIN on the table. An operator who runs the app as
  a role that is not the table owner must grant it `MAINTAIN` on the app's tables (`roles.sql` does: `GRANT MAINTAIN ON ALL TABLES IN
  SCHEMA public TO seshatlas_app`, and the same as a default privilege of the owner for the tables that later migrations make), or a
  purge cannot rewrite them: the deleted text stays in the table files and the server logs a warning. MAINTAIN allows VACUUM, ANALYZE, CLUSTER, REINDEX,
  REPACK and LOCK TABLE; it reads no row and changes no column, constraint or index. It does let the role set the clustered-index flag of a table
  (`CLUSTER <table> USING <index>`), which `pg_dump --schema-only` prints as `ALTER TABLE ... CLUSTER ON ...` (the direct `ALTER TABLE ... CLUSTER ON`
  is refused to it).
- **The app container holds the owner's login** (the migration URL file) and uses it only at boot. This protects against a statement
  the application should not run, not against code that runs inside the container. To keep the owner login out of it, leave
  `SESHATLAS_DATABASE_MIGRATE_URL(_FILE)` out once the database is migrated: the server then starts with the runtime login alone. An
  upgrade that adds a migration is refused then (`PostgreSQL migration failed (42501): set SESHATLAS_DATABASE_MIGRATE_URL to a role
  that may create tables`) and changes nothing, until you start once with the migration login.
- **Limits of the script.** It sends the passwords in `ALTER ROLE ... PASSWORD`, and PostgreSQL 19 writes the text of a statement to its
  log in more cases than `log_statement` (at the defaults: when it waits for a lock, `log_lock_waits`, or fails, `log_min_error_statement`).
  So the job gives psql no password as an argument (psql reads the files itself: none is in `docker top` or `ps`), and `roles.sql` begins
  by switching off, for its own session only, everything that writes a statement down: `log_min_error_statement`, `log_lock_waits`,
  `log_statement`, `log_min_duration_statement`, `log_min_duration_sample`, `log_transaction_sample_rate`, `debug_print_*` and
  `track_activities` (the statement view of the server and a crash report show none). Setting them takes a superuser (or `GRANT SET ON
  PARAMETER`): an administrator without that is refused at the first one, before any password is sent. Still yours: your own `psql`
  sessions, if you type a password into a statement (keep `log_statement` at `none` for them, and do not give the passwords as `-v`);
  anything that records statements outside the log (`pg_stat_statements`, `auto_explain`, a pooler or proxy); and in the bundled stack the
  job's link to the server, which has no TLS (the passwords cross the internal compose network in cleartext), and the superuser's password,
  which is in the environment of the job's `psql` (root in that container can read it).
  A database whose tables another role made (the earlier bundled setup made them as the superuser) is not taken over: give the
  tables to the owner (`ALTER TABLE ... OWNER TO seshatlas_owner`) or start on an empty volume. It has not been run on a managed
  PostgreSQL service; `ALTER DATABASE ... OWNER` there needs the administrator to be a member of the owner role.

## Search

Not written yet (M11.2, the search tables).

## Backups

Not written yet (M11.3, backup through the portable dump).

## Outage behaviour

Not written yet (M11.4).

## Moving a diary

Not written yet (M11.3, `seshatctl db`).

## What is not supported yet

Limits that are by design, and things that are not verified. The parts of the feature that other sections describe (search, backups,
outage behaviour, moving a diary) are in their own sections; the state of the work is in `docs/handoffs/m11-status.md`.

- PostgreSQL older than 19; more than one server on one database; a pooler in transaction mode.
- TLS client certificates, `verify-ca`, certificate revocation lists.
- A managed PostgreSQL service (a cloud database) is not verified: whether the administrator may give the database to the owner role
  and whether a role that is not a superuser may create `pg_trgm` depends on the service.
- Taking over tables that another role made, and changing the superuser password through the compose file (see "Secrets").
