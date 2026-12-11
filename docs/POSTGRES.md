# PostgreSQL storage: operator guide

Seshatlas keeps its diary in a SQLite file by default. This guide is for running it on **PostgreSQL 19** instead (M11; the plan is
[ideas/m11-postgres.md](ideas/m11-postgres.md)). PostgreSQL 19 is the only supported version. Nothing here changes a SQLite deployment.

**State, 2026-12-12: built, not verified end to end, and not for a diary you cannot lose.** SQLite stays the default.
- **Built:** the server boots on PostgreSQL 19 and refuses with a reason when something is wrong; it saves, searches and purges a
  reading; it survives a restart and a database outage; it runs as a role that cannot change the schema, with three TLS modes that fail
  closed; `seshatctl db` moves a diary between the two backends; a backup is a portable dump. The sections below say how each part
  works, and what differs from SQLite.
- **Checked, and by whom:** each track ran its focused tests on SQLite and on PostgreSQL 19 (a container on kiri; the counts are in
  `docs/handoffs/m11-notes/t4-*.md`). Five independent reviews by Opus 5.5 agents read the committed code (search, the input rule,
  moving and backing up, locks and boot and TLS and roles, the purge rewrite: `review-t4-R1.md` to `review-t4-R5.md`); every blocker
  they found was fixed. The Docker image was built from the committed tree and run through this deployment's own compose files and
  roles job: first account, a saved and searched reading, a restart, an outage, a backup, a purge (`scripts/docker-pg-smoke.mjs`,
  `t4-V1.md`).
- **Verification: pending, filled in by main** (the full check, `test:pg`, the user-scope mutations, the differential smoke, the Docker
  smokes and the browser tests, run once on the final tree). Nothing in this guide reports a result of that run.
- **Not done, and open:** managed PostgreSQL services are not verified; nobody has run a real diary on it for weeks (the owner's own
  four-week trial is planned); a purge on PostgreSQL erases less than on SQLite and the cost grows with the whole instance (see
  "Purge"). The list of what is open, with owners, is in the status document `docs/handoffs/m11-status.md`, section "Open at the end of
  Tier 4". Do not move a diary you cannot lose until you have read it.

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

Four files, none of them set in the environment of a container by the compose file (so none in `docker inspect`), none in a log line
or an error message of the app or its tools, and, through the roles job, none in the process list and none in the log of the PostgreSQL
server (the tests look for them; what that does not cover is under "Roles", "Limits of the script", and it includes the superuser's
password in the environment of the job's own `psql`):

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
| `seshatlas_app` | the server (`SESHATLAS_DATABASE_URL`) | SELECT, INSERT, UPDATE, DELETE and MAINTAIN on the tables; USAGE and SELECT on the sequences; SELECT on the migration journal | in its own database: CREATE, ALTER, DROP, TRUNCATE, temporary tables, extensions; makes no role. The job does not change the other databases of the server: `PUBLIC` keeps CONNECT on `postgres` and `template1` and TEMPORARY on `postgres` (not on `template1`) |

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
  PARAMETER`): an administrator without that (a managed service's administrator may lack it) is refused at the first one, before any
  password is sent. Then you set the two roles by hand, and keep your own server log clean while you do (no `log_statement`, no statement
  text on error or on a lock wait) and your own `psql` history too; the grants and default privileges in `roles.sql` are what the roles
  need. Still yours: your own `psql`
  sessions, if you type a password into a statement (keep `log_statement` at `none` for them, and do not give the passwords as `-v`);
  anything that records statements outside the log (`pg_stat_statements`, `auto_explain`, a pooler or proxy); and in the bundled stack the
  job's link to the server, which has no TLS (the passwords cross the internal compose network in cleartext), and the superuser's password,
  which is in the environment of the job's `psql` (root in that container can read it).
  A database whose tables another role made (the earlier bundled setup made them as the superuser) is not taken over: give the
  tables to the owner (`ALTER TABLE ... OWNER TO seshatlas_owner`) or start on an empty volume. It has not been run on a managed
  PostgreSQL service; `ALTER DATABASE ... OWNER` there needs the administrator to be a member of the owner role.

## Search

**What is built** ([ADR-0140](adr/0140-search-fold-and-pg-search.md), [ADR-0150](adr/0150-pg-search-tables-and-adapter.md),
`docs/handoffs/m11-search-pg.md`). The first PostgreSQL migration after the baseline, `0001_search`, makes two tables,
`readings_search` and `entities_search`, with one GIN trigram index on each (`gin_trgm_ops` on the column `doc`). It is a PostgreSQL-only
migration: SQLite keeps its FTS5 tables, so the two migration journals have different lengths. A row holds the fields of a reading or
an entity as written, and `doc`: the same fields folded by `foldForSearch` (one fold in TypeScript, the same on both sides of a
query) and joined with a newline. A search folds the words you typed the same way and needs every word (at most 16) to appear in
`doc`. Only accepted, not deleted interpretations are indexed (P10); an account's rows are reached only through the reading or entity
and its user filter (P7), so one account's search never sees another's.
- **What a word matches.** Any language, no word boundaries (a substring), and a word of one or two characters works, so a one-
  character or two-character Chinese word is found. Case, accents, full-width and half-width forms, ligatures, `ß` and `ss`, the
  typographic apostrophe and dash, and invisible characters do not matter: `cafe` finds `Café`. Simplified and Traditional Chinese are
  not unified (`塔罗` does not find `塔羅`), on both backends.
- **How it runs.** A word of one or two characters is `strpos(doc, word) > 0`, which no index serves, so it reads the table. A word of
  three or more is `doc LIKE '%word%'`, which the trigram index can serve. The planner does not always use it: in review R1, on 10,000
  readings, a word that 10 to 19 percent of the readings hold took a sequential scan (8 to 9 ms, the right choice at that selectivity),
  and a rare word used the index (0.3 to 1.4 ms). No statement is prepared by name.
- **The order of a relevance search differs from SQLite.** SQLite ranks by the FTS5 `bm25` score. PostgreSQL ranks in TypeScript: the
  number of non-overlapping occurrences of all the words divided by the square root of the length of the text, then the reading
  that happened last, then the id. A short note that names the word beats a long one that mentions it once. The sorts by date page
  through every match.
- **A broad relevance search ranks only the newest 2,000 matches.** The candidates are cut in SQL after every filter (the account, the
  tags, the dates): the newest 2,000 readings that match are ranked, and a page past them is empty. A search with 2,000 matches or fewer
  is ranked exactly. Sort by date to page through every match. The user interface does not say this (open). Why: a request costs the
  text of its candidates, and the fetch holds the one statement gate of the server, so no write of any account starts meanwhile
  (measured: one letter on 10,000 readings moved 7 MB uncapped; with 16.7 KB per reading the worst p95 was 349 ms uncapped and 112 ms
  capped, against the bar of 200 ms; ADR-0150 decision 12 has the numbers and the sweep that chose 2,000). **The cap counts readings, not
  bytes:** 2,000 readings of 100 KB would still move 200 MB in one request (a known shortcut, not measured at that size).
- **A relevance page can repeat or skip a reading when something changes between two pages** (an edit, a new reading), on both
  backends. While nothing changes, the cursor never repeats or skips.
- **Snippets** mark what the fold matched, on both backends (`cafe` marks `Café`). On SQLite this changed: a hit found only through
  folding used to get no snippet. The window never starts or ends inside a surrogate pair.
- **Tag and card matches** of the global search (`/api/search`) use the same fold on both backends (it no longer depends on the server's
  locale). A text that folds to nothing (a lone combining mark, a zero-width space) finds no reading, no tag and no card.
- **What SQLite finds and PostgreSQL does not** is small and named in ADR-0140 decision 9: a query made only of a lone accent or an
  invisible character (the fold leaves it nothing to look for), and `カ` finding a decomposed `ガ` or a half-width `ｶﾞ`. What PostgreSQL
  finds and SQLite does not is larger: accents and case in words of one or two characters (SQLite's `LIKE` folds ASCII case only),
  compatibility forms, `ß`, decomposed text, and text after a NUL. SQLite adopting the same fold is an idea for after M11, not built.

**Requirements and checks at boot.**
- The migration runs `CREATE EXTENSION IF NOT EXISTS pg_trgm` with the migration login, so that login needs CREATE on the database.
  `pg_trgm` ships with PostgreSQL and is a trusted extension. A server without it fails migration `0001_search`; search itself would
  still be correct without the index (it reads every row), but the migration does not offer that. Whether a managed service lets a
  role that is not a superuser do this is **not verified**.
- The database must be UTF-8 with the builtin `C.UTF-8` locale (see "Setup"). Under a libc `C` locale `pg_trgm` makes no trigrams of
  Chinese text, so the index cannot help a Chinese word: search stays correct and slow. The boot asks `pg_trgm` about a Chinese word
  and logs one warning when it makes none (or when the extension is missing); it does not stop.

**After a copy, and after a Node upgrade.** The search tables are derived data: no dump holds them. `rebuildSearch` (in the app,
`search/index.ts`) indexes every reading and entity again, 250 per transaction, and drops rows whose reading or entity is gone.
`seshatctl db import` and `db migrate` run it after a load. A Node upgrade that raises the Unicode version can change the fold: nothing
detects it and no command runs the rebuild on its own (not built).

**Not checked:** a diary of 100,000 readings (the plans were read on 10,000), the relevance sort while an import writes to the same
table, `standard_conforming_strings = off`, and managed services.

## Backups

A backup has one shape on both backends: a tar archive, gzipped by default (`seshatlas-backup-<UTC stamp>.tar.gz`), mode 0600, in
`<data folder>/backups`. It is age-encrypted (`.age`) when `SESHATLAS_BACKUP_AGE_RECIPIENT` or `_FILE` holds a public key. The server's
nightly job, "Back up now" (`POST /api/backups/run`) and `seshatctl backup [dest] [--data-dir <dir>] [--no-gzip]` all make it, and all
work on PostgreSQL. The record is [ADR-0152](adr/0152-backup-on-postgresql.md) and [m11-backup.md](handoffs/m11-backup.md).

**What is different on PostgreSQL.**
- **The database member is the portable dump, not a file of the database.** It is `dump/manifest.json` and one `dump/<table>.ndjson` per
  table, written from ONE read-only snapshot (a `REPEATABLE READ READ ONLY` transaction). Whatever other processes commit meanwhile, the
  dump is the database as of one moment. A `seshatctl backup` from another process blocks no writer and waits for none. The nightly job
  inside the server holds that process's own database gate while it dumps, so its other statements wait for the length of the dump: a
  diary of 92,061 rows dumped in about a second, a bigger one is not measured. If that shows, run `seshatctl backup` from cron instead.
- That one snapshot also keeps autovacuum from removing dead rows for as long as the dump runs, and holds back the rewrite of a purge
  meanwhile (see "Purge").
- Login sessions are in the dump, as they are in the SQLite snapshot.
- Not in the archive: the search tables (the import rebuilds them), indexes (the restore builds them), the database itself, its roles,
  grants and extensions (you make those: "Setup" and "Roles"), and, as on SQLite, `mirror/`, `cache/`, `tmp/`, `glyph-sets/` and the
  session secret. The archive is about the size of the dump, not of the database files.
- The last member is `backup-manifest.json`: the backend (`sqlite` or `pg`), the schema hash, and the size and sha256 of every other member.
- It is **not a `pg_dump`**. The image has no `pg_dump`, and a `pg_dump` file would not load into SQLite. Seshatctl does not read one. If you
  also take your own, restoring it is yours: this guide does not cover it, and it was not tried.

**What it holds, and where it sits.** Everything in the diary, in the clear unless it is encrypted: passphrase hashes and token hashes
too. It is on the same volume as the data, so it does not survive the loss of that volume: copy the archives somewhere else. While a
backup runs, a plain copy of the diary is in `<data folder>/tmp/backup-<id>/` (0700). A process killed in that window leaves it behind;
delete leftover `tmp/backup-*` folders after a crash. A failed backup leaves no archive and no plain copy.

**Check one.** A backup nobody has read back is a hope.
```
seshatctl backup verify <archive> [--identity <key>]
seshatctl backup verify <archive> [--identity <key>] --restore-to <scratch>
```
The first reads the archive once and extracts nothing into the data folder: it takes off the age and gzip layers, walks the tar, and
compares every member's size and sha256 with the manifest. Exit 0 whole, 1 whole with warnings only, 2 a problem or an error. It prints
counts and member names, never a value of the diary. With `--restore-to` it also loads the database members into a scratch database and
runs the same comparison that `db verify` does. The scratch is a new SQLite file (it must not exist), or the `postgres://` URL of an
EMPTY PostgreSQL database that is not the live one. A database that holds data is refused before anything is written ("needs an empty
scratch database; this one holds data (is it the live one?)"). The URL follows the server's TLS rules (`SESHATLAS_DATABASE_SSL`; a host
that is not this machine is verified unless it says `off`; no `sslmode` in the URL), and the live deployment's passwords are never
used for it: the scratch's password is the URL's, or `PGPASSWORD`'s. A password in a URL shows in the process list. The scratch has no
search index; it is a proof, not a restore. Drop it when done.

**Restore a PostgreSQL archive into PostgreSQL.** Stop the server. The build must be the one that made the dump, or one with the same
schema hash: the import refuses any other, so restore with the old build and then upgrade.
1. If the file ends in `.age`: `seshatctl backup decrypt <file> --identity <key>` (writes the archive without `.age`; `--out <file>` chooses).
2. `seshatctl backup verify <archive>`.
3. Extract into an empty folder `R`: `tar -xzf <archive> -C R` (`tar -xf` for a `--no-gzip` archive).
4. Make an empty database and the roles (see "Setup" and "Roles").
5. Copy `R/attachments`, `R/thumbs` and `R/packs` into the data folder `D`.
6. With the server's database settings in the environment, the migration login included (`seshatctl db import` makes the tables with it):
   `seshatctl db import R/dump --data-dir D --keep-sessions`. It loads the dump, rebuilds the search index and compares every table.
   Without `--keep-sessions` everyone logs in again.
7. Start the server on `D` and the database.

A PostgreSQL archive also loads into SQLite (`seshatctl db import R/dump --to sqlite --data-dir D --keep-sessions`), and a SQLite archive
into PostgreSQL (extract into `D`, then `seshatctl db migrate --data-dir D`, "Moving a diary"). Neither was run by hand;
`backup verify --restore-to` runs the same loads into a scratch database.

**Checked, and not.** Run: the archive and `backup verify` on both backends, the snapshot proof (another process commits while the dump
reads and the archive holds the counts from before), the kinds of damage that `m11-backup.md` lists for `backup verify`, a hand restore of a PostgreSQL
archive (extract, copy the files, `db import`: the rows and the sessions came back), the nightly job and "Back up now" on both backends, and a backup taken in the booted Docker image on
PostgreSQL (`scripts/docker-pg-smoke.mjs`: a `POST /api/backups/run` whose archive was read back, every size and sha256 recomputed).
Not run: a diary much bigger than 92,061 rows or with gigabytes of attachments (time, memory, the plain copy in `tmp/`), an encrypted
backup in the image, the nightly job on its schedule in the image, a restore of an archive made by an older build, a restore of the
archive that the image made, and a snapshot of the PostgreSQL volume as a backup (not covered).

## Outage behaviour

What the server does when PostgreSQL does not answer, and what it tells a client. SQLite has no such state. The record is
[ADR-0148](adr/0148-boot-and-storage-guards.md), [ADR-0154](adr/0154-pg-leaks-and-boot-checks.md) and
[ADR-0155](adr/0155-facade-items-after-tier-3.md).

**At start.** The server waits for PostgreSQL: it tries every 2 seconds and logs one `warn` line per attempt. After 60 seconds it exits 1
with "PostgreSQL at host:port did not answer within 60 s". A supervisor that restarts it (the compose file does) tries again.
`seshatctl` waits the same 60 seconds and then stops with exit 2. These end at once, with a hint and no server text: a wrong login
(28P01), no `pg_hba.conf` line for it (28000) and no such database (3D000) exit 1; a TLS refusal exits 78 and names
`SESHATLAS_DATABASE_SSL`, and never falls back to a plain connection.

**While it runs, the database is unreachable or busy.** A request that needs the database is answered `503`, problem code
`SERVICE_UNAVAILABLE`, finding `STORAGE_UNAVAILABLE` ("The database is busy or cannot be reached. Try again in a moment."), with
`Retry-After: 5` for an outage and `Retry-After: 1` when the database is busy (a lock wait ran out after 5 seconds, or a transaction was
rolled back by a deadlock or a serialization failure). `/readyz` answers the same 503. The web app's text for the code is "The server
is not ready yet. Try again in a moment." The log gets one line in five seconds for the whole outage, not one per request.
- The pool reconnects by itself: the server answers again when the database does, with no restart of the server. The Docker smoke
  stopped and started the PostgreSQL container and saw exactly that (`/readyz` 503 and `/api/readings` 503 with `Retry-After: 5`; then
  the reads and the search worked, the log said the one-server lock was held again, and a second server was still refused).
- `/mcp` answers a JSON-RPC internal error with HTTP 503 and `Retry-After`; `/oauth/*` answers `temporarily_unavailable` with HTTP 503 and
  `Retry-After` (authorize, token, register and revoke). The OAuth metadata answers 503 during an outage unless `SESHATLAS_MCP_ENABLED` is
  set, because the switch is a row in the database.
- This answer means the statement or transaction that failed saved nothing. A request that commits in two steps can have saved the
  first: the OAuth code claim, and an MCP tool followed by its own bookkeeping (ADR-0155 "Not done").
- A correct passphrase whose transaction fails in an outage has already counted a failed attempt for the login throttle, so retrying
  through a long outage piles up failures and the throttle can then make the person wait (ADR-0148, unchanged).

**The one-server lock** lives on a connection of its own. When it drops (a restart of PostgreSQL, a cut network) the server takes the
lock again once a second for as long as it takes, and a line says so. It notices a dead connection within about 25 seconds (a heartbeat
every 15 s with a 10 s limit). If another server holds the lock when it comes back, this one exits 1. After a network cut the old
backend can keep the lock for up to a minute: a restarted server then meets "already running" (exit 78) until that backend is gone.

**A lost reply: `OUTCOME_UNKNOWN`.** A connection can break after a change was sent and before its answer came back. The change may or
may not be saved. Two cases are covered: the `COMMIT` was on its way, or a statement outside a transaction (it commits by itself) was
sent. The answer is `503` with the problem code `OUTCOME_UNKNOWN` and **no `Retry-After`**. The web app says "The connection to the
database was lost while saving. The change may or may not have been saved: check before you try again." A client that repeats the request
blindly can save a change twice (review R4 measured it before this answer existed: a retried prediction was saved twice). So: look,
then repeat.
- `/mcp`: a JSON-RPC internal error with HTTP 503 and no `Retry-After`; a tool that meets it answers the tool error
  `{ "error": "OUTCOME_UNKNOWN", "message": ... }`, not "Something went wrong on the server."
- `/oauth/*`: `server_error` with HTTP 503 and no `Retry-After`, never `temporarily_unavailable` (RFC 6749: "retry later"). A client cannot
  look, so it authorizes again.
- A statement that only reads (it starts with `SELECT` or `SHOW`) is answered with the ordinary outage answer. A statement inside a
  transaction that loses its connection never committed: that is the ordinary outage answer too. Anything else, a raw statement and a
  `WITH ... SELECT` outside a transaction included, counts as a write, so a doubt never invites a retry. A connection that was already
  broken when the pool handed it out is answered `OUTCOME_UNKNOWN` although nothing was sent: the safe direction.
- During a boot the start tries again as for any outage and finds in the journal what landed.
- Six audit rows record something that is not a database write (the account export, the operator's export to a folder, the two backup
  rows, the mirror failure, the end of a rectification job). An outage after the action loses the row. The other audit rows are written
  in the transaction of the change they record.

**Not checked.** A start of the server while PostgreSQL is down in the bundled stack (the smoke stopped it while the server ran; the
60-second wait is proved by the boot tests only). A failover, a pooler in session mode, and a managed service. A disk-full or
`pg_wal` stall (see "Purge"). A backup during an outage was not run in the image. In tests a backup that fails is still `BACKUP_FAILED` even when its own audit
row cannot be written; in an outage that `backup.failed` row is one of the six that are not written (see above).

## Moving a diary

`seshatctl db` moves a diary between a SQLite data folder and PostgreSQL, in both directions, and writes and reads its plain dump. The record is
[ADR-0151](adr/0151-seshatctl-db-commands.md); what may run beside a server is [m11-cli-matrix.md](handoffs/m11-cli-matrix.md) section 6.
Seshatctl is not in the Docker image: run it from a checkout of the same version as the server (`docs/DEPLOY.md`), as the user that owns
the data folder.

| Command | What |
|---|---|
| `seshatctl db migrate [--from <where>] [--to <where>] [--data-dir <dir>] [--via <dir>] [--keep-sessions] [--clean] [--dry-run] [--resume or --restart]` | copy the whole diary from one backend to the other, after a backup, then compare |
| `seshatctl db export <dir> [--from <where>] [--data-dir <dir>] [--keep-sessions] [--clean] [--dry-run]` | write the plain dump of a database to a new folder |
| `seshatctl db import <dir> [--to <where>] [--data-dir <dir>] [--keep-sessions] [--resume or --restart] [--dry-run]` | load a dump into an empty database |
| `seshatctl db verify [--from <where>] [--to <where>] [--data-dir <dir>] [--keep-sessions] [--clean]` | read both ends in full and compare every table (rows and checksum); the source may be a dump folder |

`<where>` is a data folder (a path), the word `sqlite` (the folder of `--data-dir` or `$SESHATLAS_DATA_DIR`), a `postgres://` URL, or the
word `postgres` (the database the environment configures, read as the server reads it). Leave a password out of a URL: it shows in the
process list. Set `SESHATLAS_DATABASE_PASSWORD` or `SESHATLAS_DATABASE_PASSWORD_FILE`. The words are the way to avoid it. `migrate` and
`verify` go from `sqlite` to `postgres` when you name no end; with one end named, the other is the opposite kind. `export --from` and
`import --to` default to what the environment configures.

**SQLite to PostgreSQL.**
1. Make the database and the roles ("Setup", "Roles"). Put the server's database settings in the environment, the migration login too
   (`SESHATLAS_DATABASE_MIGRATE_URL(_FILE)`): the tool makes the tables with it, and the runtime role may not.
2. **Stop the server.** The tool refuses a SQLite journal that another process has open, and a PostgreSQL database on which a server holds the
   one-server lock.
3. See what it would do: `seshatctl db migrate --data-dir /path/to/data --dry-run`. It prints the plan and every check, writes nothing
   and takes no lock. A failed check is exit 2.
4. Run it: `seshatctl db migrate --data-dir /path/to/data`.
5. Set `SESHATLAS_DATABASE_URL` (and the other `SESHATLAS_DATABASE_*` settings) for the server and start it on the same data folder.
   The first successful start writes the `.storage-backend` marker. Until then there is no marker: a server started WITHOUT the URL
   opens the old `db.sqlite` as if nothing had happened. `db.sqlite` is not changed and stays the way back until the server has written to
   PostgreSQL.

What the run does, in order:
- **Checks, all before the first write:** the source is at this build's last migration (an older journal: "start this version once, then run
  this again"); the schema, text order and data fitness of both ends; the target is new or empty, or holds this tool's own unfinished copy; every
  attachment row's file is in the data folder (the first 20 missing rows are named by table and ordinal); the data folder is not marked
  as PostgreSQL's (its `db.sqlite` would be an older copy); free disk. A refusal says `refused, nothing was written:` and names every
  failed check.
- **A backup, which no flag skips.** From SQLite: the `seshatctl backup` archive, in `<folder>/backups`. From PostgreSQL: `--via <dir>` is
  required and the dump of the source, read back against its checksums, is the backup.
- **The copy:** table by table in key order, a progress table in the target, and the login sessions dropped unless `--keep-sessions`. The
  search index is rebuilt by the app's own code after the load, never copied: the output says how many readings and entities it covered.
  It needs the data folder (`--data-dir`).
- **The comparison:** every table of both ends is read again and compared (rows and checksum). The target must hold the same data as the
  source read again; with `--via` it is compared with the dump too. A PostgreSQL source or end is read in ONE `REPEATABLE READ READ ONLY`
  snapshot. The report says `verify: the target holds the same data`. Exit 0 ok; 1 the data differs (the table says where); 2 a refusal.
- **A snapshot has a price.** `db export`, `db migrate` and `db verify` read a PostgreSQL database in one snapshot, which also keeps
  autovacuum from removing dead rows for as long as the run lasts, and holds back the rewrite of a purge meanwhile (see "Purge").
- **A dump is plain text.** `db export`, and `--via`, write a folder of NDJSON files (0600, in a 0700 folder) that holds everything the diary
  holds, whatever `SESHATLAS_BACKUP_AGE_RECIPIENT` says (that key encrypts the archive of `seshatctl backup`, not this folder). The command
  says so on its progress line and at the end. The tool never deletes it: keep it as private as the diary, or delete it once the copy is
  verified.

**Rows PostgreSQL refuses.** PostgreSQL cannot hold a NUL, a lone surrogate, or a JSON string or key that holds one as an escape. A cell
like that stops the run, named by table, ordinal in key order and column, never by value. `--clean` mends it in the COPY only (a lone
surrogate becomes U+FFFD, a NUL is dropped) and lists every mended cell. The source is never changed. A key that needs mending is
still refused. Two rows that become equal after mending under a unique index fail at the load, and the message names the mended cells
of that table. Whether mending should be the default is the owner's decision: it is not decided.

**An interrupted copy.** Run the same command with `--resume` to continue after the last committed batch, or `--restart` to empty
what the unfinished run wrote and copy again. A run that finished is never emptied by the tool: the same command again only verifies,
`--restart` is refused, and to copy again you empty the target database yourself. With `--via`, `--resume` reuses the dump in the folder only after comparing it with the source as it is now; any
difference refuses ("the dump to resume is the source as it is now"), naming the tables.

**Back to SQLite.** The same command: a PostgreSQL source needs `--via`, and the target is a new or empty SQLite folder, not the folder that
still holds the old `db.sqlite`.
1. Stop the server. Make a new data folder `N` and copy the attachments, thumbs and packs of the old one into it (the check above
   looks for every attachment file there).
2. With the server's database settings in the environment: `seshatctl db migrate --from postgres --data-dir N --via /path/to/dump`.
   Writing `--to sqlite` as well is the same. The dump is the backup and is plain text.
3. After a verified copy the tool removes a `.storage-backend` marker in `N`, if there is one, and says so (the folder is SQLite's again). Unset
   `SESHATLAS_DATABASE_URL` and start the server on `N`; the PostgreSQL database was not changed.

**With a dump you keep.** `seshatctl db export /path/to/dump --from <where>` writes the dump and `seshatctl db import /path/to/dump --to
<where> --data-dir <dir>` loads it into an empty database (a PostgreSQL target is made if it is not there; a PostgreSQL target needs
`--data-dir` for the search rebuild, and a dry run asks for it too). It lists attachment files that are missing from the folder, and
says when the dump held sessions that were not loaded. `seshatctl db verify --from <dump or database> --to <database>` compares.
A dump checked against a database that has changed since reports a difference in the tables that changed, exit 1: the dump is the database
as it was when the dump began.

**The marker is the server's.** The tool never writes `.storage-backend`. Moving a diary into a folder that has it removes it after a
verified copy. `db export` refuses a folder that has it (the `db.sqlite` there is an older copy: dump the PostgreSQL database, or copy
`db.sqlite` into a folder of its own; the message does not advise deleting the marker, because that disarms the guard), and `db verify`
only notes it.

**Checked, and not.** Run as real processes (`packages/cli/src/db.test.ts`, 23 tests, 10 of them against PostgreSQL 19): the refusals above
except five that only the library and engine tests reach (a load error, an unfinished copy, too little disk, the text order of a PostgreSQL
source, and the 60-second wait: `m11-cli-matrix.md` section 6), and the round trip SQLite to dump to PostgreSQL to dump to SQLite, by export and import and again by `migrate` and back, 40 tables
of 3 rows each, every checksum equal. A larger run: 200 rows in each of 40 tables (8,000 rows, a real rebuild of 200 readings and 200
entities): `migrate` 1.8 s and `verify` 0.9 s. The library moved 92,061 rows. **Not run:** a diary of a real size through the commands; the
tool's own connection over TLS to a remote server that offers it (the refusals and `off` were run); an interrupted copy through a process
(the engine tests interrupt it; nothing can stop a process at the right moment); too little disk; the sampled round trips through the app
(every table is compared by checksum instead); attachment files are checked by name and path, not by size or content; and running
`seshatctl db` against the **bundled** PostgreSQL, which has no published port on the host (the tests and the smoke used a scratch
database or a port of their own: how to reach it from a checkout is not written down, and not tried).

## Purge

What a purge erases on PostgreSQL, and what it does not. It covers the purge of a reading, of a person or thing (an entity), of a
rectification case, and the deletion of an account. It is **a downgrade from SQLite**, which the owner decided knowingly on 2026-12-09:
SQLite purges with `secure_delete` and a write-ahead-log checkpoint, and PostgreSQL has neither. The decision and the measurements are in
[ADR-0157](adr/0157-purge-on-postgresql.md) and `docs/handoffs/m11-pg19-facts.md` section 5. The purge dialogs say the same in the
interface (they name the engine; on SQLite they are unchanged).

**What the server does.** The purge deletes in one transaction. After it has committed, the server rewrites each table the purge
touched with a plain `REPACK` (`apps/server/src/db/purge-rewrite.ts`): PostgreSQL copies the live rows into new files for the table,
its TOAST table and its indexes (the trigram index too) and unlinks the old files. The tables are listed per kind in
`apps/server/src/db/purge-tables.ts`: 14 for a reading, 20 for an entity, 41 for an account (every table except `packs` and
`instance_settings`), 2 for a case. Both search tables are on the lists, because they hold the folded text of a reading and of an
entity. A test fails when a purge writes a table its list does not name. It is not `VACUUM (FULL)` (deprecated in 19, the same thing)
and not `REPACK (CONCURRENTLY)` (it spools every concurrent change in plain temporary files and needs a replication slot).
- **It needs `MAINTAIN` on the tables.** The bundled roles have it (see "Roles"). A login without it gets 42501: the purge still
  succeeds, the text stays in the table files, and the server logs a warning that names the privilege. The boot warns about this too.
- **It is proved in the files.** A byte test (opt-in: `SESHATLAS_TEST_PURGE_CONTAINER`) puts a marker in a reading, purges it through the
  real route and searches every file of the database directory: 10 relations and 3 trigram keys hold it before, none after; the same for
  a deleted account (14 relations before, none after). The Docker smoke checks that the five tables of a purged reading got new files.

**What it costs.**
- **The cost is per instance, not per diary.** The tables are shared by every account on the server, and a rewrite copies a whole table
  whatever was deleted from it. Purging one reading of one person rewrites the readings of everybody, and a table in which the purge
  changed no row is rewritten all the same (not optimised).
- **Measured** (10,000 readings and 100,000 placements of the performance seed, one account, PostgreSQL 19.0 in a container on a Mac,
  three runs): the 14 tables of a reading purge took 0.53 to 0.57 s and wrote 96 MB of write-ahead log; the 41 tables of an account
  purge took about the same; the whole request took 0.53 to 0.55 s. The biggest table, `readings_search`, took 250 to 293 ms.
- **Derived, not measured** (the cost is linear in the size of the tables): an instance of 100,000 readings (ten people with 10,000
  each) takes about 5.5 s and writes about 1 GB of log for every single-reading purge, and its longest single stall is about 2.5 to 2.9 s.
- **Every request of this server waits while a table is rewritten** (the server runs one statement at a time, and the rewrite holds an
  ACCESS EXCLUSIVE lock on the table), and so does any other session that touches the table. Each table is its own transaction, so the
  server is free between tables (reasoned, not measured).
- **Disk:** free space of the largest table plus its indexes, one table at a time. **Write-ahead log:** a purge writes about the size of
  the instance's tables to it. If the volume that holds `pg_wal` fills up, PostgreSQL does a **PANIC shutdown** and the whole cluster
  stays offline until you free space ("no committed transactions will be lost"). Keep headroom of about the size of the instance's
  tables on that volume. A WAL archive that fails, or a replication slot that lags, keeps the segments and makes this worse, and with
  archiving each purge adds about the size of the tables to the archive. The server cannot see the free space of a disk from SQL, so it
  does not check.
- **`statement_timeout`:** a limit shorter than the largest table's `REPACK` stops the rewrite (57014) after the limit every time, and
  each attempt held the server for that long; so a rewrite stopped this way is not retried (below). The purge's other tables are still
  rewritten, and the stuck one stalls the server for the limit again at every later purge until you raise it. Raise or lift the limit for the
  application's login (`ALTER ROLE <login> SET statement_timeout = 0`).

**When the rewrite waits or does not run.** The purge has committed, so the request answers success whether or not the rewrite
finished. The dialog says so before you confirm.
- **An older snapshot holds it back.** A session whose snapshot began before the purge committed still sees the deleted rows, and a
  `REPACK` would copy them into the new file. Before it rewrites anything the server reads the oldest horizon in `pg_stat_activity`,
  `pg_prepared_xacts` and `pg_replication_slots` (the session view needs no privilege). If there is one, nothing is rewritten. Such a session is an
  export or a report, `seshatctl backup` or `db export` in another process, `pg_dump`, a long transaction of your own `psql`, and an
  **autovacuum `ANALYZE`** (it holds a snapshot: review R5 found a rewrite that copied the deleted rows because of one, and fixed
  it). A lazy autovacuum `VACUUM` also holds it back, though `REPACK` would ignore it: a delay for nothing, absorbed by the retries
  unless the vacuum of a large table runs for minutes. To see who holds one: `SELECT pid, usename, backend_type, state, xact_start,
  backend_xmin FROM pg_stat_activity WHERE backend_xmin IS NOT NULL` (a background worker has no user name). The server reads
  `backend_xmin` and `backend_xid` of `pg_stat_activity` (the sessions of this database, and a standby's walsender, which has no
  database), `pg_prepared_xacts.transaction` and `pg_replication_slots.xmin`. The holders that are not ordinary sessions were run (review
  R6): a **prepared transaction** is counted (a `REPACK` by hand meanwhile copied the deleted rows, and did not after `COMMIT
  PREPARED`), and so is a **standby with `hot_standby_feedback`**, through its walsender's row when it has no slot and through the slot's
  `xmin` when it has one. A logical slot holds only `catalog_xmin`, which does not concern the diary's tables. The prepared transaction
  is also in the tests; the standby and the slot are not (a test would need a second server).
- **A lock holds it back.** The wait for a table lock is the smaller of 2 s and your own `lock_timeout`; an attempt stops at the first
  table it cannot lock.
- **Tried again.** A rewrite held back by a snapshot or a lock (or failed for another reason) is tried again after 1 s, 3 s and 10 s,
  and at the next purge on this server, which also rewrites whatever an earlier one still owes.
- **Not tried again:** a login without `MAINTAIN` (42501), a time limit of the database (57014) and a full disk (53100). Waiting changes
  none of them, and a retry costs what the attempt cost (it would write the log again). The server logs one warning that names the
  setting or the space, and the tables stay owed until the next purge. The attempt goes on with the purge's other tables, each tried once, and
  tries the newest purge's tables before an older debt: a table that cannot be rewritten does not keep a later purge from rewriting its own
  (review R6), but it costs its wait again at every purge that reaches it. When a failure that waiting could end (a lock, say) stops the
  attempt after such a table, the answer is the stuck table's and no retry starts, because each retry would meet it again.
- **A restart forgets a rewrite that is still owed.** The debt is in memory only (ADR-0157 decision 8, open). Until the next purge in a
  running process the text stays in the table files, with no time limit. To finish by hand, as the table owner or a role with `MAINTAIN`,
  with no older session open: `REPACK <table>;` for each table of that purge (the lists are in `purge-tables.ts`).
- **Only the server's log says whether it finished.** Neither the answer of the purge nor Settings, Storage does (decision 10, not
  built). The log lines are fixed sentences with the reason and the SQLSTATE; they name no table and no value.

**What a purge does not erase.** The dialog lists the first five lines; the mirror and memory are not in it.
1. **The write-ahead log**, which keeps a copy of every change until PostgreSQL removes or overwrites its segments. There is no time
   limit: after a rewrite the marker of the byte test was still in one log segment.
2. **Replicas, log archives, base backups and dumps of the database, and the backups and database exports Seshatlas has written or is
   still writing.** A `seshatctl backup` or `db export` that began before the purge and ends after it holds the text too. Backups in
   `<data>/backups` rotate (`backup_keep`, 7 by default; delete older archives yourself if that matters now); nothing rotates a
   `db export` folder or a `migrate --via` dump: delete those yourself.
3. **The database server's own log, and the application's logs.** The application's logs carry no value (tested); the server's log can
   carry an error `DETAIL`.
4. **The disk itself.** A deleted file is not wiped from the storage medium.
5. **The planner statistics.** `ANALYZE` (autovacuum runs it after about 50 changes to a table) stores a sample of short values from each
   column in `pg_statistic`: up to 100 common values and 101 histogram bounds, real values, those under about 1 kB (a name, a tag, a
   short question; long texts are skipped). A rewrite does not touch a catalog. The next analysis replaces the live statistics, but
   the replaced row stays in the catalog's file until that file is rewritten (measured). What removes it is `ANALYZE` of the touched tables and then
   `REPACK pg_statistic;` by a superuser (a plain `VACUUM pg_statistic` is not enough); the application's login cannot and should not. What prevents it is `ALTER TABLE ... ALTER COLUMN ...
   SET STATISTICS 0` on the free-text columns, which costs the planner its estimates for them. **Open for the owner:** accept this, or
   add that setting in a migration, or make the superuser step an operator task (ADR-0157, "Consequences and open items").
6. **The plain-file mirror** (the same on both backends). A purge of a reading, an entity or a case does not touch `mirror/`: the files of
   what was purged stay until the next export replaces the tree whole (`POST /api/mirror/export` or the
   nightly job). Deleting an account removes that account's mirror folder.
7. **Memory.** The operating system's page cache, shared buffers that were freed and swap keep pages of the unlinked files until the
   memory is reused (the same on both backends).

**Not checked:** a full disk, a purge on an instance of 100,000 readings, `seshatctl` purging beside a running server (they wait for each
other at the database; the lock and snapshot paths were tested with sessions of their own, not with a second process), a table with an
invalid index (`REPACK` refuses it), and a managed service's behaviour of `MAINTAIN` and `REPACK`.

## What is not supported yet

Limits that are by design, and things that are not verified. The parts of the feature that other sections describe (search, purge, backups,
outage behaviour, moving a diary) are in their own sections; the state of the work is in `docs/handoffs/m11-status.md`.

- PostgreSQL older than 19; more than one server on one database; a pooler in transaction mode.
- TLS client certificates, `verify-ca`, certificate revocation lists.
- A managed PostgreSQL service (a cloud database) is not verified: whether the administrator may give the database to the owner role
  and whether a role that is not a superuser may create `pg_trgm` depends on the service.
- Taking over tables that another role made, and changing the superuser password through the compose file (see "Secrets").
