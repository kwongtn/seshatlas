# M11 PostgreSQL 19 facts: what was measured, what it means for Seshatlas, what is not known

Written 2026-12-09. Track: the facts about PostgreSQL 19 that M11 stands on. Plan: `docs/ideas/m11-postgres.md`. Rule in force:
AGENT-RULES decision 31 (PostgreSQL **19** is the only supported version; the container runtime is kiri). Index of M11:
[m11-status.md](m11-status.md) (its decision 1 points here). This file decides nothing. It records what is true, so that the
decisions can be made and the result operated.

It was written from two read-only collector reports of the same day: one about PostgreSQL 19.0 itself (release notes, locale
and search, physical deletion, Drizzle and `pg`, advisory locks, ten SQLite differences, the "older versions only" check) and one about
managed PostgreSQL services. Their scratch files (probe scripts, probe output, saved copies of the documentation pages) lived in a
session scratch directory and do not survive, so this file is the record.

## How to read this file

- **A fact** has its source next to it: a page of the PostgreSQL 19 documentation (`https://www.postgresql.org/docs/19/<page>.html`,
  with the section), another named page, or a **probe**. A probe is a statement or small script run once against a real 19.0
  server, whose result the collector recorded. The probe scripts are gone. Short SQL is quoted where it matters, and the recorded result is kept.
- **Rec (collector)** is a recommendation the collector made. **Rec (here)** is a recommendation made when this file was written,
  from the facts next to it, and **Derived** marks a consequence worked out then. Neither is a measurement and neither is a decision.
  Everything without one of these marks is a fact.
- Numbers are the collector's, copied as written. Where the collector rounded or summarised, the text says so.
- **Read at HEAD 2026-12-09, not run** marks a statement about repository code that was read in the working tree on that date and not executed.
- Quotations from the PostgreSQL documentation were checked against saved copies of the pages when this file was written (the
  exceptions are listed in section 10). The probes themselves could not be re-run for this file.
- Where this file and an existing document differ, section 11 says so, instead of choosing silently.

## 1. What was measured, and the answer on older versions

### 1.1 Versions and set-up

| What | Value | Source |
|---|---|---|
| Server | PostgreSQL 19.0 (Debian 19.0-2.pgdg13+1) on aarch64-unknown-linux-gnu; image `postgres:19`, container `pgprobe19`, host port 55432 | `select version()` |
| Release | 19.0 was released 2026-11-19 | header of `https://www.postgresql.org/docs/19/release-19.html`; `https://www.postgresql.org/support/versioning/`, re-fetched 2026-12-09 |
| Cluster default locale | `en_US.utf8`, provider `c` (libc), encoding UTF8 | `select datname, datlocprovider, datcollate, datctype, datlocale from pg_database` |
| Client | node v24.22.1; `pg` 8.23.1 (pg-pool 3.14.0, pg-protocol 1.16.1, pg-connection-string 2.14.1); `drizzle-orm` 0.45.4; `drizzle-kit` 0.31.11 | installed in a scratch directory outside the repository |
| Extensions | pg_trgm 1.6 (1.3 to 1.6 available), unaccent 1.1, pgcrypto 1.4 (1.3 and 1.4 available); all three `trusted` | `pg_available_extension_versions` |
| Unicode | `unicode_version()` gives 17.0 on the server; the image's ICU, `icu_unicode_version()`, gives 16.0 | probes |
| Contrast | SQLite 3.54.0 (the Mac's `sqlite3`, and Python's `sqlite3`) | probes |

The versioning page row reads "19 | 19.0 | Yes | November 19, 2026 | November 19, 2031": version, current minor, supported, first
release, final release. 19.0 is the only minor so far. The next minor releases are scheduled for 2027-02-11, 05-13, 08-12 and 11-11
(`https://www.postgresql.org/support/versioning/`), and the next major (20) is planned for September 2027
(`https://www.postgresql.org/developer/roadmap/`).

The repository declares `pg ^8.23.1`, `@types/pg ^8.23.1`, `drizzle-orm ^0.45.4` and `drizzle-kit ^0.31.11` in
`apps/server/package.json`. The installed `pg`, `pg-pool`, `pg-protocol` and `pg-connection-string` carry the versions above
(directory names under `node_modules/.pnpm`, read 2026-12-09), so the client measured is the client the repository runs.

Unless a probe says otherwise, every test database was created `TEMPLATE template0 ENCODING 'UTF8'`. The probes ran in the
container `pgprobe19` with the image's default settings. They did **not** run in the `pnpm pg:up` test container
(`seshatlas-pg-test`), whose settings differ on purpose (data directory on tmpfs, `fsync=off`, `synchronous_commit=off`,
`full_page_writes=off`, `max_connections=200`; ADR-0142 decision 3). The WAL figures in section 5 are therefore figures for default
settings (data checksums on, full page writes on).

### 1.2 Does anything we need exist only in an older version? No.

Checked 2026-12-09. "Verified" means the collector fetched the page or ran the command.

| Item | Answer | Evidence |
|---|---|---|
| Server image | `postgres:19` exists and is current | Docker Hub tags API `https://hub.docker.com/v2/repositories/library/postgres/tags?name=19` (142 tags): `19`, `19.0`, `19-trixie`, `19.0-trixie`, `trixie` and `latest` share digest `sha256:4ea94de574c1...` (pushed 2026-11-26; architectures 386, amd64, arm, arm64, ppc64le, riscv64, s390x). `19-alpine` and `alpine` are `sha256:5486f5ec5895...` (2026-12-08; alpine3.24 and 3.25 variants). `19-bookworm` was pushed 2026-11-24. The pre-releases `19beta1-4` and `19rc1-2` also remain. The digest recorded by the test tooling (`m11-pg-tooling.md`), `sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e`, has the same prefix. The running `pgprobe19` is `postgres:19` with 47 extension control files (contrib included). Unpinned `postgres`/`latest` now resolve to 19 (verified for `latest` and `trixie`). |
| Support window | 19.0 is current | the versioning page above: supported until November 19, 2031 |
| pg_trgm | present, trusted | `pg_available_extension_versions`: 1.3 to 1.6, default 1.6, `trusted = t`; docs `pgtrgm.html`: "This module is considered “trusted”, that is, it can be installed by non-superusers who have CREATE privilege on the current database." |
| unaccent | present, trusted (and STABLE, see 4.3) | version 1.1, `trusted = t`; docs `unaccent.html` |
| pgcrypto | present, trusted | versions 1.3 and 1.4 (default 1.4), `trusted = t`; docs `pgcrypto.html` |
| node-postgres | works | `pg` 8.23.1 (npm `latest`, last modified 2026-09-30; dist-tags `latest` 8.23.1 and `beta` 8.14.2-alpha.1) connects with SCRAM-SHA-256 and runs everything in section 6. Its README warns that `sslmode=prefer`, `require` and `verify-ca` change meaning in `pg` v9.0.0 and `pg-connection-string` v3.0.0 (6.2). |
| Drizzle | works | `drizzle-orm` 0.45.4 and `drizzle-kit` 0.31.11: generate, migrate, push and pull verified on 19.0 (6.5). Missing: a builder for `ON CONFLICT DO SELECT` (4.4). |
| PGlite (in-process PostgreSQL) | not older-only either; not adopted | npm `@electric-sql/pglite` latest 0.6.2 (modified 2026-12-07); its GitHub release `@electric-sql/pglite@0.6.0` (2026-11-23) reads "PostgreSQL 19.0". The plan rejects it (plan section 6.1, table "Rejected"). |
| 19 removals and changes | none needs compatibility code | section 2: what 19 removed or changed (`standard_conforming_strings = off`, `escape_string_warning`, RADIUS, `MULE_INTERNAL`) is not used by Seshatlas; MD5 passwords still work, with a warning. |
| Managed services | mixed; none needs an older-only feature | section 9: several are still on 18 or lower |

Derived: a provider that does not offer 19 cannot host a Seshatlas database until it does. That is the cost of decision 31a, and
section 9 says who that is today.

## 2. Migration notes that touch us

Source for the table and for 2.2: `https://www.postgresql.org/docs/19/release-19.html`, E.1.2 "Migration to Version 19" and E.1.3
"Changes". The whole page was read line by line; quotation marks mark the page's own words.

### 2.1 Items that can touch a Node and Drizzle application

| Item (release notes) | Effect | Our action |
|---|---|---|
| "Force `standard_conforming_strings` to always be `on` in the database server", and "The server variable `escape_string_warning` has been removed as unnecessary." (`runtime-config-compatible.html`: "Beginning in PostgreSQL 19, this parameter is always on ... it cannot be set to off.") | Probe: `set standard_conforming_strings = off` gives `ERROR: non-standard string literals are not supported`; `set escape_string_warning = off` gives `ERROR: unrecognized configuration parameter "escape_string_warning"`. A backslash in a plain literal is now always a literal backslash; `E'...'` literals still process escapes. Bound parameters (`pg`, Drizzle) are not affected. Not tested: loading a dump taken on an older server with the setting off. | Nothing to change in code that binds parameters. Do not write `SET standard_conforming_strings` or `escape_string_warning` anywhere (a connection `options` string, a script). The M11.3 dump is not a `pg_dump` file (`m11-status.md` decision 3). |
| `release-19.html`: "Issue a warning after successful MD5 password authentication"; "The warning can be disabled via server variable md5_password_warnings. MD5 passwords were marked as deprecated in PostgreSQL 18." (`runtime-config-connection.html`: "`md5_password_warnings` ... The default value is on.") | MD5 still works and warns on login, and on `CREATE/ALTER ROLE ... PASSWORD` when `password_encryption=md5`. The default is `scram-sha-256` (docs: "The default is scram-sha-256."; probe `show password_encryption`). `auth-password.html`: "Support for MD5-encrypted passwords is deprecated and will be removed in a future release of PostgreSQL." `pg` 8.23.1 logs in with SCRAM (6.1). Under the image's default `pg_hba.conf` a role whose stored verifier is MD5 cannot log in from outside the container at all (`28P01`). `CREATE ROLE` under `password_encryption=md5` printed `DETAIL: MD5 password support is deprecated and will be removed in a future release of PostgreSQL.` The md5-login warning itself was not exercised. | Create the application and migration roles with the default (SCRAM). Rec (here): a role carried over from an older server with an MD5 verifier needs its password set again. |
| "Add server variable `password_expiration_warning_threshold` ... The default warning period is seven days." | Matters only when a role has `VALID UNTIL`: a WARNING goes out on every successful login in the last 7 days. Probe: a role with `VALID UNTIL` in 2 days logged in fine; node-postgres delivered a `notice` event (`WARNING 01000 role password will expire soon`, `DETAIL: The password for role "expiring_role" will expire in 2 days.`), not an error. | None. |
| "Change a `json_array()` call which returns no rows to return an empty JSON array" | Only the SQL/JSON constructor `json_array(query)`. `json` columns, `->`, `->>` and `json_agg` are not mentioned. | None: JSON is stored as `text` with a codec (`m11-status.md` decision 6, ADR-0139). |
| "Change default of `max_locks_per_transaction` from 64 to 128" | Advisory locks live in the same shared lock table; the default only got larger. | None. |
| "Change JIT to be disabled by default" | Good for short OLTP statements. | None. |
| "Change full text search and pg_trgm to use the database's locale provider for character classification when parsing text ... particularly a LC_CTYPE of C, the output of some full text search and pg_trgm functions could change ... reindex all indexes which use full text search and pg_trgm" | **The item that matters for search.** On a database created with `LOCALE_PROVIDER builtin` or ICU, `pg_trgm` now classifies characters by that provider, whatever the libc `LC_CTYPE` is. Measured in 3.8. | Create the database as in 3.1 and run the boot check of ADR-0140 decision 4. No Seshatlas data lives on an older PostgreSQL (M11 starts on 19), so the reindex the note asks for after an upgrade does not apply to a first install. A major upgrade is the next point where classification may change (3.6). |
| `INSERT ... ON CONFLICT DO SELECT ... RETURNING` (E.1.3.2): "This allows conflicting rows to be returned, and optionally locked with FOR UPDATE/SHARE." | New. Plain `DO NOTHING` and `DO UPDATE` are not mentioned as changed. Drizzle 0.45.4 has no builder for it, and SQLite has no `DO SELECT`. Probes in 4.4. | Not used in shared code (the portable subset needs both backends). |
| `REPACK` replaces `VACUUM FULL` and `CLUSTER` ("The old commands have been retained for compatibility"), with `REPACK (CONCURRENTLY)` and a new `max_repack_replication_slots` (E.1.3.3). `VACUUM FULL` is marked deprecated in `sql-vacuum.html`. | Section 5. | The purge rewrite uses `REPACK`, not `VACUUM (FULL)` (5.8). |
| "Change the default TOAST compression method from pglz to the more efficient lz4" (`default_toast_compression`: "The default is lz4 (if available); otherwise, pglz.") | Forensics only (section 5): a large value is compressed in its TOAST table by default, so a byte search of a data file may not find text that is still there. `wal_compression = on` now uses "the best WAL compression method available". | None for code. See the limits in 5.1 and 5.8. |
| "Enable server variable `log_lock_waits` by default" (E.1.3.1.4) | A lock wait longer than `deadlock_timeout` (1 s) now logs a line that includes the waiting statement (probe in 6.4). | Operator log settings (6.4). Statements keep values in bound parameters, never in the SQL text. |
| "Update Unicode data to version 17.0.0"; "Improve performance of repeated UTF-8 case-folding operations" | The server reports `unicode_version()` 17.0. ADR-0140 decision 1 says Node 24 ships Unicode 17. | None. |
| "Add server-side support for SNI ... New configuration file PGDATA/pg_hosts.conf" | Optional operator feature. | None. |
| libpq (E.1.3.6): OAuth additions and "protocol grease" parameters that "will no longer be sent as of the PostgreSQL 19 official release" | `pg` is a pure JavaScript client speaking protocol 3.0; it connected without a change (6.1). | None. |
| COPY (multiple header lines, `ON_ERROR SET_NULL`, JSON output, `COPY TO` on partitioned tables, SIMD text and CSV input), pg_dump ("Allow pg_dump to include restorable extended statistics"), `pg_read_all_data` and `pg_write_all_data` on large objects (E.1.3.1.5) | No change to the default text and CSV formats is listed. | Not used: the M11.3 dump is not `pg_dump` or `COPY`. |
| Data types and functions (E.1.3.4 and E.1.3.5): `oid8`, `error_on_null()`, bytea to uuid casts, `random(min,max)` for dates, jsonpath string methods, base64url and base32hex in `encode()` and `decode()`; `uuidv7()` (4.4) | New. | Not used. |
| "Remove RADIUS support"; "Disallow carriage returns and line feeds in database, role, and tablespace names"; "Remove `MULE_INTERNAL` encoding"; "Disallow system columns from being used in `COPY FROM ... WHERE`"; "Change how fuzzystrmatch functions handle non-ASCII characters"; postgres_fdw READ ONLY; `io_workers` removed; parallel-vacuum cost sharing; wait-event renames; the `pg_stat_subscription_stats.sync_error_count` rename; index AM handler struct; optimizer hook rename; psql `\crosstabview`; btree_gist inet/cidr operator class | Not reachable from an application that uses only SQL over node-postgres. | None. |

Performance and monitoring items with no application change (NOT IN to ANTI JOIN, faster foreign-key checks, parallel autovacuum,
`pg_stat_lock`, `pg_stat_progress_repack`, I/O worker autoscaling with `io_min_workers` and `io_max_workers`, radix sort) are
in E.1.3 too. GB18030 was updated from 2000 to 2022 (irrelevant for UTF8).

### 2.2 What the 19 notes do not mention, and one thing that is older than it looks

A search of the whole `release-19.html` page for `identity`, `advisory`, `bigint`, `serializ`, `deadlock`, `isolation`, `casefold`,
`normalize`, `ssl` (except SNI), `SCRAM`, `search_path`, "public schema" and `ILIKE` found 0 hits. The collector read that as:
identity columns, bigint and boolean handling, advisory locks, transaction isolation, serialization and deadlock behaviour,
`search_path` and public-schema privileges are not changed in 19. (`boolean` and `sequence` hit only optimizer, psql and
logical-replication items.) Absence from release notes is not proof; the probes in sections 7 and 8 are.

The read-only parameters `lc_collate` and `lc_ctype` do not exist on 19. Probe: `select name from pg_settings where name ~ '^lc_'`
returns only `lc_messages`, `lc_monetary`, `lc_numeric` and `lc_time`. That is **not a 19 change**: the release 16 notes say
"Remove read-only server variables lc_collate and lc_ctype" (`https://www.postgresql.org/docs/16/release-16.html`). The
columns `pg_database.datlocprovider`, `datcollate`, `datctype` and `datlocale` hold the same information. (`m11-pg-tooling.md` and
ADR-0142 present the removal as a fact about 19: see section 11.)

### 2.3 Defaults that are unchanged in 19

| Default | Value on 19 | Source |
|---|---|---|
| `password_encryption` | `scram-sha-256` | `runtime-config-connection.html`: "The default is scram-sha-256."; `show password_encryption` |
| `ssl` (server side) | `off` | `runtime-config-connection.html`: "Enables SSL connections ... The default is off."; `show ssl` gave off in the image |
| `search_path` | `"$user", public` | `ddl-schemas.html` 5.10.2: `SHOW search_path` gives `"$user", public`; `show search_path` |
| CREATE on schema `public` | not granted to PUBLIC; the database owner gets it through `pg_database_owner` | `ddl-schemas.html`: "In PostgreSQL 15 and later, the default configuration supports this usage pattern." Probe in a new database owned by the role `seshatlas_app`: ACL `pg_database_owner=UC/pg_database_owner, =U/pg_database_owner`; `has_schema_privilege('seshatlas_app','public','CREATE')` is t and `('public',...)` is f. Another role, `other_role`: CREATE f, USAGE t, **CONNECT on the database t**. PUBLIC keeps CONNECT on a new database, and `REVOKE CONNECT ON DATABASE ... FROM PUBLIC` is the operator's step (collector). |
| `default_transaction_isolation` | `read committed` | `runtime-config-client.html`; `show default_transaction_isolation` |
| `standard_conforming_strings` | `on`, now unchangeable | 2.1 |
| `data_checksums` | `on` in the official image | `show data_checksums`. The collector adds that on-by-default arrived in 18, not 19; the saved documentation pages for 17, 18 and 19 describe the parameter only, so that remark is the collector's and was not confirmed (section 10). |

## 3. Creating the database

### 3.1 The statement

Docs: `sql-createdatabase.html`, `locale.html` 23.1.4, `collation.html` 23.2.2.1.

```sql
CREATE ROLE seshatlas LOGIN PASSWORD '...';            -- stored as SCRAM (password_encryption default)
CREATE DATABASE seshatlas OWNER seshatlas
  TEMPLATE template0 ENCODING 'UTF8'
  LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8';    -- or 'PG_UNICODE_FAST'; or LOCALE 'C.UTF-8' to set LC_COLLATE/LC_CTYPE too
```

This is the statement of ADR-0140 decision 4. Verified facts:

- Docs: "If locale_provider is builtin, then locale or builtin_locale must be specified and set to either C, C.UTF-8, or PG_UNICODE_FAST."
  (`sql-createdatabase.html`) and "Only the C, C.UTF-8, and PG_UNICODE_FAST locales are supported for this provider."
  (`locale.html` 23.1.4). Probe: `BUILTIN_LOCALE 'en_US.utf8'` gives `ERROR: invalid locale name "en_US.utf8" for builtin provider`.
- **`TEMPLATE template0` is mandatory** unless the cluster's `template1` already uses the builtin provider. Without it the probe gave
  `ERROR: new locale provider (builtin) does not match locale provider of the template database (libc)` and
  `HINT: Use the same locale provider as in the template database, or use template0 as template.`
- With only `BUILTIN_LOCALE`, `datcollate` and `datctype` (the OS-level libc settings) are inherited from template0 (`en_US.utf8` in
  the image), `datlocale` is `C.UTF-8` and `datlocprovider` is `b`. With `LOCALE 'C.UTF-8'` all three columns become `C.UTF-8`;
  with `LC_COLLATE 'C' LC_CTYPE 'C'` they become `C`.

### 3.2 No `lc_collate` setting on 19

`SHOW lc_collate` and `SHOW lc_ctype` fail on 19 (and have since 16, 2.2). To see a database's locale, read `pg_database`
(`datlocprovider`: `b` builtin, `c` libc, `i` ICU; `datlocale`; `datcollate`; `datctype`). `datcollversion` is `1` for both builtin
databases, `2.41` (the glibc version) for libc `en_US.utf8`, NULL for libc `C` and `C.utf8`, and `153.128` for ICU. A glibc upgrade can
change `en_US.utf8` index order (the version mismatch warns); the builtin provider does not depend on the operating system's libraries.

### 3.3 The same locale for a whole cluster

Verified end to end with the official `postgres:19` image in a throwaway container:
`docker run -e POSTGRES_PASSWORD=... -e POSTGRES_INITDB_ARGS="--locale-provider=builtin --builtin-locale=C.UTF-8 --encoding=UTF8" postgres:19`.
`postgres`, `template0` and `template1` all read `b | en_US.utf8 | en_US.utf8 | C.UTF-8`, and
`create extension pg_trgm; select cardinality(show_trgm('灯塔项目'))` gave 5. The image's entrypoint runs
`eval 'initdb --username=... '"$POSTGRES_INITDB_ARGS"` (docker-entrypoint.sh, line 92), which is why this works.
Plain `initdb --locale-provider=builtin --builtin-locale=C.UTF-8 -E UTF8 -D ...` also exits 0 ("locale provider: builtin / default
collation: C.UTF-8"). The test tooling (ADR-0142 decision 5) and the compose override rely on it.

### 3.4 What each locale does

Probe `loc-test.sql`, on databases created as in 3.1 (or with the other locales); outputs were kept per database.

| Probe | builtin `C.UTF-8` | builtin `PG_UNICODE_FAST` | libc `en_US.utf8` (image default) | libc `C` | libc `C.utf8` | ICU `und` (LC_CTYPE `C` or `en_US`) |
|---|---|---|---|---|---|---|
| `ORDER BY` over `a B é Z 灯 ß A b z É 塔 zz Za Éa ea _ 1` | `1 A B Z Za _ a b ea z zz É Éa ß é 塔 灯` = codepoint order (= `COLLATE "C"`, = SQLite BINARY on UTF-8) | same | `_ 1 a A b B é É ea Éa ß z Z Za zz 塔 灯` (NOT codepoint) | codepoint | codepoint | `_ 1 a A b B é É ea Éa ß z Z Za zz 塔 灯` (NOT codepoint) |
| `'a' < 'B'`, `'Z' < 'a'`, `'é' < 'z'` | f, t, f | f, t, f | t, f, t | f, t, f | f, t, f | t, f, t |
| `lower('É')`, `upper('é')` | é, É | é, É | é, É | **É, é (ASCII only)** | é, É | é, É |
| `upper('ß')`, `casefold('ß')`, `lower('İ')` | ß, ß (simple mapping), i | **SS, ss (full mapping)**, i̇ (i + U+0307) | ß, ß, i | ß, ß, İ | ß, ß, i | SS, ss, i̇ |
| `'É' ILIKE 'é'`; `'ß' ILIKE 'SS'`; `'ABC' LIKE 'abc'` | t; f; f | t; f; f | t; f; f | **f**; f; f | t; f; f | t; f; f |
| `'灯' ~ '^[[:alpha:]]$'`, `'é' ~ '^\w$'` | t, t | t, t | t, t | **f, f** | t, t | t, t |
| `'３' ~ '^\d$'` (full-width digit) | f (POSIX Compatible) | **t** (Standard) | f | f | f | t |
| `show_trgm('灯塔项目')` / `('灯塔项')` / `('灯塔')` (counts) | 5 / 4 / 3 | 5 / 4 / 3 | 5 / 4 / 3 | **0 / 0 / 0** | 5 / 4 / 3 | 5 / 4 / 3 |
| `show_trgm('Lighthouse')` | 11: `{"  l"," li",ght,hou,hth,igh,lig,ous,"se ",tho,use}` | same | same | same | same | same |
| `show_trgm('Café Zürich')` | 12, non-ASCII letters hashed: `{0xa4d130,0xbdc05e,0xef5960,"  c","  z"," ca",0x422f00,0x544980,caf,"ch ",ich,ric}` | same | same | **ASCII only, é/ü act as separators**: `{"  c","  r","  z"," ca"," ri"," z ","af ",caf,"ch ",ich,ric}` | same as builtin | same as builtin |
| `datcollversion` | 1 | 1 | 2.41 (glibc) | NULL | NULL | 153.128 |

Reading of the table:

- **Byte or codepoint order, like SQLite BINARY**: builtin `C.UTF-8`, builtin `PG_UNICODE_FAST`, libc `C` and libc `C.utf8` all equal
  `COLLATE "C"` on the 17-string set (`same = t`); `en_US.utf8` and ICU do not. A prefix `LIKE 'abc%'` on a plain primary-key btree
  used `Index Only Scan using names_pkey ... Index Cond: ((k >= 'abc') AND (k < 'abd'))` under builtin `C.UTF-8` and a `Seq Scan`
  under libc `en_US.utf8` (60,000-row probe).
- **`C.UTF-8` against `PG_UNICODE_FAST`** (docs `collation.html` 23.2.2.1): `C.UTF-8` uses Unicode simple case mapping and the POSIX
  Compatible variant of the regex character classes ("Behavior is efficient and stable within a PostgreSQL major version"); `PG_UNICODE_FAST`
  uses full case mapping and the Standard variant (the same page says "stable within a Postgres major version"). Both sort by code point. Neither
  has a collation for Chinese (pinyin or stroke) order.
- `casefold()` (`functions-string.html`): "The libc provider doesn't support case folding, so casefold is identical to lower." The probe
  agrees: libc `casefold('ß')` gives `ß`.
- `LIKE` is always case-sensitive and byte-exact on a deterministic collation. `ILIKE` and `lower()` follow the provider's case
  mapping (table). Accent folding exists in no locale.

### 3.5 Builtin `C` is not `C.UTF-8`

`CREATE DATABASE ... LOCALE_PROVIDER builtin LOCALE 'C'` gives `cardinality(show_trgm('灯塔项目'))` = 0, `'É' ilike 'é'` = f and
`lower('É')` = `É`. **Rec (collector): use `C.UTF-8` or `PG_UNICODE_FAST`, never `C`.** The boot check of ADR-0140 decision 4
(`show_trgm('灯塔项目')` must have at least one trigram) catches this case as well as a libc `C` database; ADR-0140 names only libc `C`
(section 11).

### 3.6 Stability

Docs (`collation.html` 23.2.2.1): the built-in collations are "stable within a PostgreSQL major version" (the `PG_UNICODE_FAST` entry
says "Postgres"). The wording is *within* a major version: classification and case data can still change at a major upgrade. This
server's Unicode data is 17.0 (`select unicode_version()`), and the image's ICU is 16.0 (`icu_unicode_version()`).

### 3.7 `pg_trgm` on Chinese text: the 19 note, tested

The release note quoted in 2.1 says `pg_trgm` now uses the database's locale provider for character classification. Tests on 19.0:

- A **builtin `C.UTF-8` database created with explicit `LC_COLLATE 'C' LC_CTYPE 'C'`** (`datctype` is `C`):
  `cardinality(show_trgm('灯塔项目'))` = 5, `('灯塔')` = 3, `('Café')` = 5. So the builtin provider's classification is used and the libc
  `LC_CTYPE` no longer matters for builtin and ICU databases (ICU `und` with libc `LC_CTYPE=C` also gives 5, 4 and 3).
- **libc provider with `LC_CTYPE C`**: still 0 trigrams (unchanged: the note only changes non-libc providers).
- **builtin locale `C`** (not `C.UTF-8`): 0 trigrams.

So the plan's sentence in section 5.2, "With `LC_CTYPE=C`, `pg_trgm` yields zero trigrams for Chinese" (measured on 18.6 on 2026-11-04),
stays true for libc `C` and for builtin `C`, and is no longer true for `LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'` on 19,
whatever the libc `LC_CTYPE` is. The boot check still makes sense: it catches a database created with libc `C` or builtin `C`. The
index is only a filter: row counts with the index and with a forced sequential scan were identical in every database (4.1).

### 3.8 The trap: a trigram index on a nondeterministic collation

Case- and accent-insensitive substring search without an extension is possible with an ICU nondeterministic collation, and it works on a
sequential scan. Probe, in a builtin `C.UTF-8` database, table `docs` of 20,000 rows (4.1):

```sql
create collation ci_ai (provider = icu, locale = 'und-u-ks-level1', deterministic = false);
select 'xCaféx' like '%cafe%' collate ci_ai;   -- t
select 'Café' like 'CAF_' collate ci_ai;        -- t
-- ILIKE with it: ERROR: nondeterministic collations are not supported for ILIKE
```

The planner used `Seq Scan` with `Filter: (doc ~~ '%cafe%'::text COLLATE ci_ai)` and `count(*)` was 10,000.

**Silent wrong result.** `create index docs_trgm_nd on docs using gin (doc collate ci_ai gin_trgm_ops)` is accepted, the planner uses it
(`Bitmap Index Scan on docs_trgm_nd`), and `select count(*) from docs where doc like '%cafe%' collate ci_ai` then returns **0**, against
**10000** by sequential scan. Re-verified: 10000 before the index, 0 with it, 10000 after dropping it. A trigram index cannot serve
accent-insensitive matching. **Rec (collector): never combine a trigram index with a nondeterministic collation.**

Docs for the limits: "B-tree cannot use deduplication with indexes that use a nondeterministic collation. Also, certain operations
are not possible with nondeterministic collations, such as some pattern matching operations." (`collation.html` 23.2.2.4); and in
`sql-createdatabase.html`: "There is currently no option to use a database locale with nondeterministic comparisons ... If this is needed,
then per-column collations would need to be used."

ADR-0140 is not exposed: its database uses a deterministic builtin locale and the fold is done in TypeScript. The rule is for any
later change that reaches for a column collation to get accent-insensitive matching.

## 4. Search facts

ADR-0140 (`docs/adr/0140-search-fold-and-pg-search.md`) fixes the fold, the tables, the query shapes, the NUL rule, relevance,
snippets and its own speed figures, and `m11-search-fold.md` has the commands. This section does not repeat them. It adds what the
PostgreSQL 19 collection measured on a second data set, and what it found about locale, collation and folding inside the database.
The locale facts that decide whether the index is useful are in sections 3.4, 3.5, 3.7 and 3.8.

### 4.1 A GIN trigram index on mixed Latin and Chinese text

Probes `loc-test.sql` and `loc-explain.sql`. Data: 20,000 rows, average 414 characters and 762 bytes, a 16 MB table; deterministic
`generate_series` with cycled word lists (30 Latin words including Café, Zürich, ÉCOLE and straße, and 20 Chinese phrases). Planted
needles: `Lighthouse` in 200 rows, `lighthouse` in 200, `灯塔项目` in 200, `灯塔` alone in 400 (so `%灯塔%` matches 600), `图书馆` in 200.
`create index docs_trgm on docs using gin (doc gin_trgm_ops)`: build 0.8 to 1.6 s (0.4 s on libc `C`), **7.7 MB** (4.4 MB on libc `C`,
which indexes no CJK). Execution times in ms from `EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)`, warm cache, one run each (noise about
+-20%); "forced" means `SET enable_seqscan = off`. Row counts with the index and with a forced sequential scan were identical in every
database (600 / 200 / 200 / 600 / 200 / 400).

| Query (tokens as `LIKE '%tok%'`) | builtin C.UTF-8 | builtin PG_UNICODE_FAST | libc en_US.utf8 | libc C | ICU und |
|---|---|---|---|---|---|
| `灯塔项目` (4 CJK chars), planner's choice | Bitmap index 0.45 | 0.51 | 0.75 | **Seq Scan 43.4** | 0.58 |
| `灯塔项目`, forced index | 0.41 | 0.64 | 0.86 | **74.5 (index returns all 20,000 rows)** | 0.39 |
| `图书馆` (3 CJK chars), planner's choice | Bitmap index 0.51 | 0.66 | 0.75 | **Seq Scan 42.4** | 0.86 |
| `灯塔` (2 CJK chars), planner's choice | Seq Scan 37.7 | Seq 29.0 | Seq 36.8 | Seq 37.8 | Seq 46.3 |
| `灯塔`, forced index | 67.8 (index returns all 20,000) | 56.9 | 94.6 | 60.0 | 79.0 |
| `灯` (1 CJK char), planner's choice / forced | Seq 33.2 / 59.5 | 30.9 / 65.9 | 30.6 / 104.6 | 36.3 / 52.6 | 61.1 / 104.5 |
| `Lighthouse` (Latin, case-exact) | Bitmap index 0.76 | 0.85 | 0.94 | 0.83 | 1.54 |
| `ILIKE '%lighthouse%'` | 2.08 | 1.65 | 3.33 | 1.67 | 2.54 |
| `%Li%` (2 Latin chars), planner's choice / forced | Seq 32.5 / 56.7 | 28.6 / 70.0 | 33.7 / 64.3 | 34.6 / 50.5 | 36.6 / 90.7 |

Facts:

- **3 or more consecutive characters in the token**: the GIN index is used in every database except libc `C`. The collector
  summarises the `LIKE` rows as 0.4 to 1.5 ms against about 30 to 45 ms for a sequential scan; the table is exact (its `LIKE` rows with
  the index run from 0.39 to 1.54 ms, and the `ILIKE` row is 1.65 to 3.33 ms).
- **1 or 2 character tokens** (Chinese words, and also 2 Latin characters): the token yields no trigram, so the index "works" only by
  returning every row (`Bitmap Index Scan ... rows=20000`, `Rows Removed by Index Recheck: 19400`), and the planner correctly picks
  `Seq Scan` (29 to 46 ms for 20,000 rows). Docs (`pgtrgm.html`): "a pattern with no extractable trigrams will degenerate to a
  full-index scan." The padding rule ("Each word is considered to have two spaces prefixed and one space suffixed") does not help a
  `%x%` pattern.
- **libc `C`**: the index is useless for any Chinese token (no CJK trigrams) and the results stay correct (counts equal).
- `pg_trgm` 1.6 on 19.0 (`pg_available_extensions`); docs: "This module is considered “trusted”, that is, it can be installed by
  non-superusers who have CREATE privilege on the current database."

### 4.2 What this adds to ADR-0140

- **The split agrees.** ADR-0140 decision 5 uses `strpos` below 3 code points and `LIKE` from 3. In the table, for each of the three
  short tokens (`灯塔`, `灯`, `%Li%`) the forced index was slower than the planner's sequential scan in every database.
- **The figures differ because the data differ, not because the results disagree.** ADR-0140 decision 10 measured 10,000 documents of
  1,636 bytes (table 19 MB, GIN 9.3 MB) with a rare token in 10 rows or in none. Here: 20,000 rows of 762 bytes on average (table 16 MB, GIN 7.7 MB)
  with needles in 200 to 600 rows. The collector says the same of the plan's 2026-11-04 figure on 18.6 (12 ms per 10,000 documents of 1.6 KB):
  the same order of magnitude, not a like-for-like comparison.
- **No result differs.** On every database in the table the index returned the same rows as a sequential scan. The one place where an
  index changed the result is the nondeterministic collation of 3.8.

### 4.3 Case and accent folding inside the database

ADR-0140 folds in TypeScript (`foldForSearch`), and nothing found in 19 contradicts that. For the record, what 19 offers:

- IMMUTABLE built-ins, usable in stored generated columns and in expression indexes: `normalize(text [, NFC|NFD|NFKC|NFKD])`
  (`functions-string.html`; UTF8 only), `casefold(text)` ("can be used for Unicode Default Caseless Matching") and `regexp_replace`.
  `pg_proc.provolatile` is `i` for `casefold`, `normalize`, `regexp_replace` and `lower`. **`unaccent` is `s` (STABLE)**, so it cannot be
  used in an index expression or a generated column without an immutable wrapper. `unaccent` 1.1 works (`Café Zürich Ångström Ñandú`
  gives `Cafe Zurich Angstrom Nandu`).
- Probes (`<marks>` stands for the bracket range holding the literal combining characters U+0300 and U+036F, as the probe had it):
  `regexp_replace(normalize('Café Zürich Ångström Ñandú', NFD), '[<marks>]', '', 'g')` gave `Cafe Zurich Angstrom Nandu`;
  `casefold(regexp_replace(normalize('Café Zürich Ångström ÉCOLE Straße', NFKD), '[<marks>]', '', 'g'))` gave
  `cafe zurich angstrom ecole straße` (builtin `C.UTF-8`: simple folding, ß stays; `PG_UNICODE_FAST` gives `ss`);
  `normalize('ｱｲｳ ① Ｆｕｌｌ', NFKC)` gave `アイウ 1 Full`.
- A `STORED` generated column
  `s text generated always as (casefold(regexp_replace(normalize(doc, NFKD), '[<marks>]', '', 'g'))) stored` with `gin (s gin_trgm_ops)` is
  accepted. A `VIRTUAL` one is accepted as a column, but `create index` on it fails with
  `ERROR: indexes on virtual generated columns are not supported`; an expression index on the same expression is accepted.
- ICU nondeterministic collations: 3.8, including the trap.
- The collector's statement (not measured): the SQL route "would diverge from the TS fold on edge cases". The portable subset
  (AGENT-RULES, "Database portability") also forbids generated columns and `COLLATE`, so none of this is used by shared code.

### 4.4 Other 19 features that were probed (recorded; not used by shared code)

- **`uuidv7()`** (docs `functions-uuid.html`): `uuidv7 ( [ shift interval ] ) -> uuid`; "timestamp is computed using UNIX timestamp with
  millisecond precision + sub-millisecond timestamp + random"; the shift range is 1970-01-01 to about the year 10889. Probes (database
  `sem_probe`): `uuid_extract_version(uuidv7())` is 7; `uuid_extract_timestamp(uuidv7())` gave `2026-12-08 17:22:04.992+00`;
  `uuidv7(interval '-1 hour')` shifts it; 200,000 values generated in one statement and compared as text gave 199,999 ascending steps and
  0 not ascending (monotonic inside one backend and one statement; ordering across backends was not probed). `uuidv4()` is an alias of
  `gen_random_uuid()`. `pg_proc.provolatile` is `v` for `uuidv4`, `uuidv7` and `uuidv7_interval`; the text form is 36 characters; 19 also
  adds `bytea` to `uuid` casts (`uuidv7()::bytea` works). Seshatlas ids are `text` (AGENT-RULES, portable subset).
- **Virtual generated columns** (docs `ddl-generated-columns.html`): "A generated column is by default of the virtual kind", so
  `GENERATED ALWAYS AS (expr)` without a keyword is virtual (probe: `attgenerated = 'v'`). A virtual column "occupies no storage and is
  computed when it is read" and "can only use built-in functions or types". Probes: `t_len int generated always as (length(t)) virtual`
  and `t_fold text generated always as (casefold(t)) virtual` select and filter fine (`where t_fold like '%école%'` finds `ÉCOLE Straße`).
  Release notes: "Allow extended statistics on virtual generated columns" and "Allow ALTER TABLE ... COLUMN SET EXPRESSION to succeed on
  virtual columns with CHECK constraints".
- **`INSERT ... ON CONFLICT DO SELECT`** (docs `sql-insert.html`; release notes E.1.3.2). Syntax:
  `ON CONFLICT [target] DO SELECT [ FOR { UPDATE | NO KEY UPDATE | SHARE | KEY SHARE } ] [ WHERE condition ]`. Docs: it "similarly allows an
  atomic INSERT or SELECT outcome. This is also known as idempotent insert or get or create. For ON CONFLICT DO SELECT, a RETURNING
  clause must be provided." Probes (`sem_probe`, table `ocs(id identity, k text unique, v text)`):
  - A conflicting key: `insert ... values ('a','second') on conflict (k) do select returning id,k,v` returns the existing row `1|a|first`;
    a fresh key returns the new row.
  - `do select` without `returning`: `ERROR: ON CONFLICT DO SELECT requires a RETURNING clause`; `do select where false returning *`
    returns 0 rows.
  - `do select for update` inside a transaction returns the row, and `pg_locks` shows this backend holding a `transactionid ExclusiveLock`.
  - Inserted or existing: `returning ..., (old.id is null) as inserted` gives `f` for the conflicting key and `t` for a fresh key
    (`old.` and `new.` in `RETURNING`). `(xmax = 0)` is **not** usable: it gave `t` for the conflicting row.
  - A conflicting attempt still consumes an identity value: after the first insert (id 1), three conflicting statements and one fresh
    insert (id 3) moved `last_value` to 5.
  - Drizzle 0.45.4: `grep -rIl -i "doSelect\|DO SELECT"` over `node_modules/drizzle-orm` finds nothing; the insert builder offers only
    `onConflictDoNothing` and `onConflictDoUpdate`, so a raw `sql` template would be needed. SQLite has no `DO SELECT` (docs only, not probed).
- **NULL ordering**: section 8, row 4.
- **`pg_trgm`**: 1.6 is the default version (1.3 to 1.6 available; trusted). A search of the whole 19 release-notes page for `pg_trgm`
  found it in the character-classification item only (2.1); no new operator or index option is listed.

## 5. Purge and forensics: what stays behind after a delete

Question: what do DELETE, VACUUM, VACUUM FULL, REPACK, the write-ahead log, temporary files and open snapshots leave of a deleted
value, and what can the purge dialog truthfully say. The owner's decision (`m11-status.md` decision 2, plan question 3 option a, 2026-12-09):
delete in one transaction, rewrite the touched tables, and say plainly what is not erased.

### 5.1 Method (facts; scripts `del-lib.sh`, `del-setup.sql.tmpl`, `del-setup-toastall.sql.tmpl`, `repack-watch*.sh`, `sep-find.sql`, now gone)

- Container `pgprobe19`, database `del_probe` (builtin `C.UTF-8`), `PGDATA=/var/lib/postgresql/19/docker`, a superuser with
  `pageinspect`, `pg_trgm` and `pg_walinspect`.
- Table: `id int primary key, name_key text not null, question text not null, notes text`. `notes` is `STORAGE EXTERNAL` (TOASTed, **not
  compressed**, so that its bytes can be searched for). Indexes: the primary key btree, a btree on `name_key`, a GIN `gin_trgm_ops` on
  `question`. Autovacuum was disabled on the test tables to control timing (the defaults are `autovacuum_vacuum_threshold=50` and
  `autovacuum_vacuum_scale_factor=0.2`, so a small table is not vacuumed after a few deletes).
- 303 rows: 150 fillers, marker row A (id 1), 150 fillers, marker row B (id 200), marker row C (id 999, last page). Marker texts:
  `question='QZVQ<n>-X my secret question ...'` (heap), `name_key='QZVN<n>-X'` (heap and btree),
  `notes=1500 x 'x' || 'QZVB<n>-X' || 1500 x 'y'` (TOAST).
- Each cycle: commit a `DELETE` of the three marker rows, run the operation, `CHECKPOINT`, then `grep -a -o '<marker>' <file>` on every
  relation file of the table (paths from `pg_relation_filepath`), and `grep -r -a -l` over all of `PGDATA`. A count of 3 means the text of
  all three deleted rows is still in that file.
- **Not covered**: values split by compression or by a page boundary, raw device or flash remanence below the file system, backups,
  replicas. Derived: 19 compresses large values in their TOAST table by default (lz4, 2.1), so in a real database a byte search for the
  text can miss text that is still in the file in compressed form. A count of 0 below is a measurement of uncompressed values, and the
  same caution applies to any later check of a purge that searches files.

### 5.2 Result: how many of the three markers are still in the file after `CHECKPOINT`

Cycle numbers are the collector's labels for its runs. Outputs are quoted from the runs.

| State | heap (Q question, N name_key) | TOAST file (B notes) | btree on name_key (N) | GIN trigram index: hits of the 3-byte key of trigram "qzv" | Old files / other |
|---|---|---|---|---|---|
| after INSERT + CHECKPOINT | Q=3 N=3 | B=3 | N=3 | (not valid, wrong key in the first scan) | WAL segment 0x10 holds the text |
| after DELETE, committed, no VACUUM (1b) | Q=3 N=3 | B=3 | N=3 | 3 | tuple line pointer 1 still `lp_flags=1`, `t_xmax` set, `lp_len` 85: the tuple is just marked deleted |
| after plain VACUUM + CHECKPOINT (1c) | **Q=1 N=1** (A and B no longer found in their pages; C stays at byte 1758 of page 5, whose `pd_lower`=192 and `pd_upper`=1808, i.e. inside the free-space gap) | 0: the TOAST relation held only these 3 values, every page became empty and the end-of-table truncation applied (documented `TRUNCATE`/`vacuum_truncate`; file size not recorded) | **N=1** | 4 (key still there) | line pointer 1 now `lp_flags=0, lp_len=0` (unused). WAL unchanged |
| after plain VACUUM, TOAST relation also holds live rows (cycle 8, 2.5 KB TOASTed value on every row) | Q=1 N=1 | **B=2**: raw pages 50 (marker at byte 4577; `pd_lower`=36, `pd_upper`=5072) and 101 (byte 7697; `pd_lower`=28, `pd_upper`=8192: a page with no tuples at all) | N=1 | 4 | |
| after `VACUUM (FULL)` (cycle 2) | 0 | 0 | 0 | 0 | all 5 old files (heap, TOAST, 3 indexes) **unlinked**; WAL segment still holds all three markers |
| after `REPACK` (cycle 3) | 0 | 0 | 0 | 0 | all 5 old files unlinked; same WAL |
| plain VACUUM while another session holds a `repeatable read` snapshot (cycle 5b) | Q=3 N=3 | B=3 | N=3 | 4 | `VACUUM (VERBOSE)`: "3 are dead but not yet removable" (heap), "6 are dead but not yet removable" (TOAST) |
| `VACUUM (FULL)` while that snapshot is still open (5c) | Q=3 N=3 (copied into the new file) | B=3 | N=3 | 1 | new files carry the deleted rows |
| `VACUUM (FULL)` after the snapshot session ended (5d) | 0 | 0 | 0 | 0 | |
| after `REPACK`, TOAST holding live rows (cycle 8c) | 0 | 0 | 0 | 0 | |

**Btree internal pages** (separate test `t7`: 100,000 rows with `KEY-<md5>` text keys, `btree levels (root level) | 2 | 116`): the root
page (block 116) item 6 is a copy of a real key (`KEY-c57bf132...`). Before deleting that key the index file contained it 4 times; after
`DELETE`, `VACUUM` and `CHECKPOINT` it still contained it 4 times and the root page still held the bytes
(`position(convert_to(sep,'UTF8') in get_raw_page('t7_k',116)) > 0` is t) while the heap copy count went from 1 to 0; after
`REINDEX INDEX` the new file had 0. Limit of the GIN column: it counts a 3-byte key (the "qzv" trigram), not the original text, so it
shows trigram-level residue only.

### 5.3 The write-ahead log

- The text of every inserted row is in the WAL: marker `QZVQ1-A` at byte offsets 1941009, 2672029 and 2729542 of segment
  `000000010000000000000010`; the segment held 21 `QZVQ` hits. Text from earlier test rows (`灯塔项目`) sat in 11 of the 15 segments present.
- DELETE, VACUUM, VACUUM FULL and REPACK did not remove or rewrite older WAL: after cycles 1 to 3 the markers of cycles 1, 2 and 3 were
  all still in segment 0x10.
- Ageing: with `max_wal_size` 1024 MB, `min_wal_size` 80 MB, `wal_recycle=on` and `wal_init_zero=on`, the collector generated unrelated WAL
  (two `create table as` of 3.5 million rows, `drop table`, `CHECKPOINT` each): LSN `0/105DA5C0` to `0/388D0B48` = 674,194,824 bytes
  (643 MiB, about 40 segments). Afterwards `pg_wal` held 21 segments (`...38` to `...4C`) and none contained `QZV` or `灯塔项目`; a
  further `pg_switch_wal()` and `CHECKPOINT` changed nothing. So in this run the text disappeared only after the segments were removed
  or overwritten by later traffic. Docs (`runtime-config-wal.html`): `wal_recycle` "causes WAL files to be recycled by renaming them";
  `wal_init_zero` "causes new WAL files to be filled with zeroes" (only new files). A recycled segment keeps its old bytes until it is
  rewritten.
- `pg_waldump --stats=record` on that segment shows `Heap/INSERT`, `Heap/DELETE` 157, `Heap2/PRUNE_VACUUM_*`, 385 `XLOG/FPI` and 66
  `XLOG/FPI_FOR_HINT` (data checksums are on in the image, so hint-bit changes also log full pages).
- `archive_mode=off`, `max_slot_wal_keep_size=-1` and `wal_keep_size=0` in the probe. With archiving, replicas, a lagging slot or base
  backups the plaintext lives wherever those copies live (not probed).
- WAL volume: one plain `REPACK` of an 854 MB table (heap and indexes, 3.5 million rows) wrote 1406 MB of WAL (`pg_wal_lsn_diff` around
  the statement). No timing of a plain `REPACK` was recorded.

### 5.4 REPACK, VACUUM FULL and REPACK (CONCURRENTLY)

- Docs (`sql-repack.html`): REPACK "reclaims storage occupied by dead tuples. Unlike VACUUM, it does so by rewriting the entire contents
  of the table specified by table_name into a new disk file with no extra space (except for the space guaranteed by the fillfactor storage
  parameter), allowing unused space to be returned to the operating system." It "then swaps the old and new files for the table and all the
  indexes, and deletes the old files." "Without the CONCURRENTLY option, an ACCESS EXCLUSIVE lock is acquired at the beginning and remains
  held throughout the operation". "REPACK creates a temporary copy of the table and all of its indexes, so you need free disk space at
  least equal to the sum of the table size and the index sizes."
- Docs (`sql-vacuum.html`): `FULL` "This option, which is deprecated, makes VACUUM behave like REPACK without a USING INDEX clause."
  Release notes E.1.3.3: REPACK replaces `VACUUM FULL` and `CLUSTER`; the old commands are kept for compatibility.
- Docs (`routine-vacuuming.html` 24.1.2): plain VACUUM "marks the space available for future reuse. However, it will not return the
  space to the operating system, except in the special case where one or more pages at the end of a table become entirely free". For a
  table whose entire contents are deleted periodically, `TRUNCATE` removes it "immediately", with the disadvantage that "strict MVCC
  semantics are violated".
- Measured: `VACUUM FULL` and `REPACK` both gave 0 in every new file and unlinked every old file (the two rows in 5.2). **Unlinking is not wiping.**
- `REPACK (CONCURRENTLY)`. Probes on a 366 MB, 1.5 million row table (5.4 s), then on a 3.5 million row table, 945 MB before and 854 MB
  at the WAL measurement, with concurrent writers (7.9 s and 3.4 s):
  - While it runs, `effective_wal_level` goes from `replica` to `logical` and a slot appears: `pg_repack_2053 / logical / reserved`;
    `pg_stat_progress_repack.phase` was `seq scanning heap`; afterwards `pg_replication_slots` has 0 rows.
  - **Concurrent writes are spooled in plaintext.** With 400 concurrent insert, update and delete statements, the temp file
    `base/pgsql_tmp/pgsql_tmp2811.0.fileset/17500-1.0` (33,687 bytes) contained 612 marker hits and `17500-2.0` (88 bytes) 3 hits. After
    the command `base/pgsql_tmp` was empty. Docs: "the complete tuple data for all concurrent changes (except for TOAST columns that are not
    modified by UPDATE) are stored on disk separately".
  - Docs: "REPACK with the CONCURRENTLY option is not MVCC-safe." It cannot be used on tables without a primary key or index-based replica
    identity, on partitioned, UNLOGGED, TOAST or catalog tables, or inside a transaction block. `max_repack_replication_slots` must allow
    one more slot. "if more than about 104 million rows are concurrently updated or deleted during the execution of REPACK, the command fails."

### 5.5 Is there a `secure_delete` equivalent? No.

Probe (420 settings on 19.0): `select name, setting, short_desc from pg_settings where name ~ 'zero|secure|wipe|scrub|erase|shred|overwrite|clear|delete'
or short_desc ~* 'zero|wipe|scrub|overwrit|erase|shred'` returned only `wal_init_zero|on|Writes zeroes to new WAL files before first use.` and
`zero_damaged_pages|off|Continues processing past damaged page headers.` None of the 33 saved 19 documentation pages contains `secure_delete`,
`scrub` or `shred`. The 19 release notes contain no hit for `encrypt` (no built-in at-rest encryption; `pgcrypto` is an SQL-level extension).
SQLite does have a switch: the system `sqlite3` 3.54.0 on the collector's Mac prints `PRAGMA secure_delete` = 2 (FAST).

### 5.6 What can and cannot be promised (facts)

Can be shown by a probe:

1. After `REPACK` or `VACUUM FULL` completes and no older snapshot exists, the table's and its indexes' current files contain none of the
   deleted values and the old files are unlinked (counts 0 in heap, TOAST, btree and GIN; uncompressed values, 5.1).
2. Plain DELETE plus VACUUM (or autovacuum) reclaims space for reuse; it does not erase. Deleted bytes remain in heap free space, in TOAST
   pages (also in pages that hold no tuples) and in btree leaf and internal pages (internal separator keys until `REINDEX` or a rewrite).
3. WAL keeps the plaintext until segments are removed or overwritten; in the probe it aged out after about 674 MB of other WAL.

Cannot be promised from PostgreSQL alone:

- Erasure on the storage medium: unlinked files are not wiped, no server setting scrubs, and SSD wear levelling, copy-on-write file systems
  and snapshots keep old blocks.
- Anything while an older snapshot is open: VACUUM and VACUUM FULL keep the rows (cycle 5). **Only a `repeatable read` session was probed.**
  The collector also lists a replica with feedback, a logical slot and a prepared transaction as holders of an old snapshot; those were not probed.
- Copies outside the relation files: WAL and archives, replicas, base backups and dumps, server logs (DETAIL lines, 6.4),
  `pg_stat_activity` (`query` is visible to other sessions, limited to `track_activity_query_size` = 1 kB), the temp spool files of
  `REPACK (CONCURRENTLY)` (`base/pgsql_tmp`; `temp_file_limit` -1, `log_temp_files` -1), and the client side (Drizzle error text,
  application logs).
- A time bound: nothing deletes in the background by itself. A rewrite (REPACK, which takes `ACCESS EXCLUSIVE` unless `CONCURRENTLY`) has to be run.

### 5.7 What this means for the purge and its dialog

The owner's decision stands: delete in one transaction, rewrite the touched tables, say plainly what is not erased. The facts above
shape it as follows.

- **Rewrite with `REPACK`, not `VACUUM (FULL)`.** `VACUUM FULL` is deprecated in 19 and is defined as `REPACK` without a `USING INDEX`
  clause. The two gave the same measured result. The plan (section 6.2, "Purge, honestly"), ADR-0142 decision 11 and a comment in
  `deploy/docker-compose.postgres.yml` still say `VACUUM (FULL)` (section 11).
- **What a plain `REPACK` costs.** It holds `ACCESS EXCLUSIVE` on the table for its whole run; it needs free disk space of at least the
  table plus its indexes; it wrote 1406 MB of WAL for an 854 MB table. Derived: the facade already runs one statement at a time per
  process (ADR-0138), so the application's own requests wait behind any long statement; the lock makes any other session (an operator's
  `psql`, `seshatctl`) wait too. The duration of a plain `REPACK` was not measured, and the plan lists `VACUUM (FULL)` time among its
  unverified assumptions (plan Appendix A, "Not verified").
- **Rec (here): "touched tables" includes the search tables.** ADR-0140 decision 4 stores the folded `doc` and the unfolded fields of a
  reading and of an entity in `readings_search` and `entities_search`: a full copy of the text, with a GIN index whose trigram residue stays
  after DELETE and VACUUM (the GIN column of 5.2: 4 hits) and is gone after a rewrite (0). A purge that rewrites only the record tables
  leaves the text in the search tables.
- **Rec (here): plain `REPACK`, not `REPACK (CONCURRENTLY)`, for the purge rewrite** (the choice belongs to the purge track).
  `CONCURRENTLY` is not MVCC-safe, spools changed tuples in plaintext temp files, needs a logical replication slot and a primary key or
  replica identity, and cannot run in a transaction block (5.4). The plain form's cost is the lock above.
- **An older open snapshot defeats the rewrite** (3 of 3 copies stayed). The purge cannot promise erasure while one is open, and the
  dialog cannot see one. Open, not decided here: whether the purge should look for an older open transaction (for instance in
  `pg_stat_activity`) before it rewrites, and what it then says. The collection did not examine a way to detect one.
- **What the dialog can say**, if it is true at that moment: after the rewrite finishes, with no older snapshot open, the current
  files of the touched tables and their indexes hold no copy of the deleted text.
- **What the dialog must say is not erased**: the write-ahead log (until its segments are removed or overwritten; about 674 MB of other
  WAL aged it out in the probe); replicas, WAL archives, base backups, dumps and the backups Seshatlas itself makes; the database server's
  log; `pg_stat_activity` while the statement runs; the plaintext spool files of `REPACK (CONCURRENTLY)` while it runs; the storage medium
  (unlinked files are not wiped); the application's own logs. There is no time bound: nothing erases in the background.
- **It is a downgrade from SQLite**, where `secure_delete`, FTS5 secure-delete and a WAL checkpoint make the purge forensic (plan section
  6.2). The plan names it "a real downgrade" (question 3); the owner chose option a on 2026-12-09.

## 6. Connection, TLS and errors

### 6.1 `pg` 8.23.1 against 19.0: login, password and notices

Packages: `pg` 8.23.1 (npm `latest`, last modified 2026-09-30), `pg-connection-string` 2.14.1, `pg-pool` 3.14.0, `pg-protocol` 1.16.1. Probe
(`probe-conn.mjs`, output verbatim):

```
scram role via URL: OK user=seshatlas_app server_ssl_setting=off vn=190000 protocol_notices=[]
wrong password: ERROR code=28P01 message="password authentication failed for user \"seshatlas_app\""
ssl:true vs server ssl=off: ERROR code=undefined message="The server does not support SSL connections"
?sslmode=require   -> process warning + same error "The server does not support SSL connections"
?sslmode=prefer    -> same error (pg has NO plaintext fallback for prefer)
?sslmode=disable   -> OK
?sslmode=require&uselibpqcompat=true -> same error ; ?sslmode=prefer&uselibpqcompat=true -> same error
MD5 verifier role (md5_role2) under the image's pg_hba "host all all all scram-sha-256": ERROR 28P01 (cannot log in at all)
role with VALID UNTIL in 2 days: OK, notice event: "WARNING 01000 role password will expire soon | DETAIL: The password for role "expiring_role" will expire in 2 days."
```

Facts that follow (sources: the output above; `node_modules/pg-connection-string/README.md` and `index.js`; `node_modules/pg-pool/index.js`):

- SCRAM-SHA-256 login works with `pg` 8.23.1 on 19.0 and node 24; protocol 3.0 is accepted, with no 19-specific driver change.
- Under the official image's default `pg_hba.conf` (`host all all all scram-sha-256`; `local` and 127.0.0.1 are `trust` inside the container)
  a role whose stored verifier is MD5 cannot connect from outside the container. (`m11-pg-tooling.md` prints the same `pg_hba.conf`, and
  notes that a check over loopback inside the container proves nothing about the password.)
- A WARNING arrives as a `notice` event on the client and node-postgres does not throw on it. Verified for the password-expiry warning;
  the md5-login warning was not exercised, but it is the same NoticeResponse mechanism, per the `md5_password_warnings` docs.

### 6.2 TLS: what `sslmode` means in `pg`

- Without `uselibpqcompat=true`, `prefer`, `require`, `verify-ca` and `verify-full` all leave `ssl` as an empty options object (the collector wrote
  `ssl: true`; the effect is the same), which means the certificate **and** the host name are verified (Node's default). `no-verify` sets
  `{rejectUnauthorized:false}`; `disable` sets `ssl` to false. For every mode but `verify-full`, `pg` prints
  `process.emitWarning("SECURITY WARNING: The SSL modes 'prefer', 'require', and 'verify-ca' are treated as aliases for 'verify-full'. In the next major version (pg-connection-string v3.0.0 and pg v9.0.0), these modes will adopt standard libpq semantics, which have weaker security guarantees.")`.
  The text is in `pg-connection-string` 2.14.1 `index.js`, function `deprecatedSslModeWarning` (read at HEAD 2026-12-09, not run). It is a template literal: the second
  sentence starts on a new line, and the message goes on with a "To prepare for this change:" list (use `sslmode=verify-full` for the current behaviour, or
  `uselibpqcompat=true&sslmode=<mode>` for libpq compatibility). It is emitted once per process.
- With `uselibpqcompat=true`, `require` and `prefer` both mean `{rejectUnauthorized:false}` (encrypted, unverified; with an `sslrootcert`, `require` skips only
  the host-name check, as `verify-ca` does, per `index.js`). `pg` still refuses plaintext when `ssl` is set: on the server's `N` answer to the SSL request,
  `lib/connection.js` of `pg` 8.23.1 raises `The server does not support SSL connections` (read at HEAD 2026-12-09, not run). The collector's explanation is that
  node-postgres does not implement libpq's "try TLS, fall back to plaintext".
- So against a server with `ssl=off` (a private Docker network, and the image's default) the only working settings are `sslmode=disable` or
  `ssl:false`. The server-side default `ssl=off` (docs `runtime-config-connection.html`) means the official image offers no TLS until
  the operator configures certificates.
- Read at HEAD 2026-12-09, not run: `Config.database.ssl` in `apps/server/src/config.ts` has two values, `verify-full` and `off`, and the
  database URL may carry no `sslmode` and no `ssl*` parameter ("TLS is set with SESHATLAS_DATABASE_SSL, not in the URL"). The compose
  override sets `SESHATLAS_DATABASE_SSL: "off"` for its internal network (`deploy/docker-compose.postgres.yml`). That keeps the aliases above
  out of the configuration and fits the probe: an `ssl=off` server needs the off setting, and any other server keeps `verify-full`.

### 6.3 The pool

- `pg.Pool` closes idle clients by default: `idleTimeoutMillis` defaults to 10000. Source, `pg-pool` 3.14.0 `index.js` lines 98 and 99:
  `if (typeof this.options.idleTimeoutMillis === 'undefined') this.options.idleTimeoutMillis = 10000`.
  This is a statement about the source, not a 10 s measurement (7.1 says what was measured).
- Read at HEAD 2026-12-09, not run: `openPgDb` in `apps/server/src/db/pg.ts` builds `new pg.Pool({ connectionTimeoutMillis: 5000, ...config })`
  and sets no `idleTimeoutMillis`, so the default applies. `SESHATLAS_DATABASE_POOL_MAX` defaults to 4 (range 1 to 100).

### 6.4 Errors and logs that carry values (plan item S11)

Plan section 6.2: "S11 reopens (security review: 'revisit if the driver ever changes'). Drizzle + `pg` errors carry bound values in the message and
`cause.detail`; a name or question would reach the log." Confirmed on 19.0 with Drizzle 0.45.4, in three places. Probes `probe-logs.mjs` and `drz/run.mjs`.

1. **The `pg` error object.** For a unique violation: `e.detail = "Key (name_key)=(first) already exists."`, `code 23505`, `constraint`, `table`.
   Its own keys: length, name, severity, code, detail, hint, position, internalPosition, internalQuery, where, schema, table, column, dataType,
   constraint, file, line, routine.
2. **The Drizzle error.** `e.message` = `Failed query: insert into "readings" (...) values ($1, default, $2, $3, $4, default, default, $5)\nparams: dup,SECRET-Q,zhang san,1,{}`
   and `e.cause.detail` carries the key value. Bound values are in the message text.
3. **The server log.** Default settings in the probe: `log_error_verbosity=default`, `log_min_error_statement=error`,
   `log_parameter_max_length_on_error=0`, `log_parameter_max_length=-1`, `log_statement=none`. The log held
   `DETAIL:  Key (name_key)=(QZVLOG-secret-name-2) already exists.` followed by `STATEMENT:  insert into logt values ($1, $2, $3)`
   (placeholders, not values). The secret in the `note` parameter did not appear anywhere in the log (grep of `docker logs`). With
   `log_lock_waits`, now on by default (2.1) and `deadlock_timeout` 1000 ms, a 1.6 s lock wait produced
   `process 3601 still waiting for ShareLock on transaction 2235 after 1000.177 ms`, `DETAIL: Process holding the lock: 3600`,
   `CONTEXT: ... while updating tuple (0,1) in relation "logt"` and `STATEMENT:  update logt set note = $1 where id = $2`. A statement
   with inlined literals would log its values.

What the repository does about the first two (read at HEAD 2026-12-09, not run): `mapPgError` in `apps/server/src/db/pg.ts` unwraps a
Drizzle error to its cause and builds a `DbError` from the SQLSTATE, the table, the constraint and the **column names** read from the
`Key (...)` text, never the values after the `=`. It keeps the server's own message only for classes 23 (constraints) and 42 (the
statement does not fit the schema), where the message names identifiers only; every other class becomes `PostgreSQL error <code>`. That
matters because some messages quote the value: the probe's `22P02 invalid input syntax for type integer: "abc"` and `22003 value ... is
out of range for type integer` (section 8, row 1). `migratePg` applies the same rule (ADR-0143 decision 6). On the application side the
driver-error part of S11 is therefore closed in the facade. What it cannot close is the **server's own log**, and any code that talks to
`pg` without going through the facade.

**What an operator should set, so that the database log carries no text.** Rec (here), derived from the saved page
`runtime-config-logging.html`; none of these was probed.

| Setting | Value | Why (docs) | Cost |
|---|---|---|---|
| `log_error_verbosity` | `terse` | "TERSE excludes the logging of DETAIL, HINT, QUERY, and CONTEXT error information." This removes the `Key (col)=(value)` line | the operator also loses HINT, QUERY and CONTEXT when debugging |
| `log_parameter_max_length_on_error` | `0` (the default; do not raise it) | "Zero (the default) disables including bind parameters in error messages." | none |
| `log_statement`, `log_min_duration_statement` | `none` and `-1` (the defaults). If either is turned on, also set `log_parameter_max_length = 0` | `log_statement` for the extended protocol logs "values of the Bind parameters"; the default `log_parameter_max_length` of -1 "allows bind parameters to be logged in full"; "Zero disables logging of bind parameters for non-error statement logs"; the setting "only affects log messages printed as a result of log_statement, log_min_duration_statement, and related settings" | the logged statements show no parameter values |
| `log_min_error_statement` | `panic`, if even the SQL text of a failing statement must stay out | "To effectively turn off logging of failing statements, set this parameter to PANIC." The default is ERROR. With bound parameters the `STATEMENT:` line holds placeholders only (probe), so this matters only if a statement ever carries an inlined literal | no failing statement in the log |

`pg_stat_activity.query` is visible to other sessions (limited to `track_activity_query_size` = 1 kB). The collection did not examine whether a managed
service lets its customer change these settings (section 10).

### 6.5 Drizzle and drizzle-kit on 19.0

Probe `drz/run.mjs`, as the non-superuser database owner `seshatlas_app`, scram, `sslmode=disable`.

- `drizzle-kit 0.31.11 generate` (dialect postgresql) emitted `GENERATED ALWAYS AS IDENTITY (sequence name "readings_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1)`,
  `bigint`, `boolean DEFAULT false`, `double precision`, `json DEFAULT '{}'::json`, btree and unique indexes. `drizzle-kit pull` introspected it back and
  `drizzle-kit push` reported "No changes detected".
  This was the collector's own probe schema, not the project's `schema.pg.ts`: the project's baseline migration has `GENERATED BY DEFAULT AS IDENTITY ... MAXVALUE 9223372036854775807`
  (read at HEAD, `apps/server/drizzle-pg/0000_baseline.sql`), keeps JSON as `text` (`m11-status.md` decision 6) and makes every integer a `bigint` (decision 7). See section 11.
- `migrate()` ran the generated folder (it creates `drizzle.__drizzle_migrations`). Insert and returning mapped the `bigint` column to a JS
  number (1790000000000), and boolean, double and json. `onConflictDoUpdate` and `onConflictDoNothing` worked. A nested `tx.transaction()` (a savepoint)
  rolled back only the inner unique violation (`23505`).
- The `count()` helper returns a number; `sql\`count(*)\`` returns the string `"1"`; `inArray(col, [])` compiles to `where false` and `notInArray(col, [])`
  to `true`. (Through the facade the string case does not arise: 8, row 7.)

### 6.6 Roles and extensions without a superuser

As the non-superuser database owner `seshatlas_app`: `create extension pg_trgm, unaccent, pgcrypto` succeeded (all three are trusted);
`pageinspect` failed with `42501 permission denied to create extension`. The `public` schema and `CONNECT` defaults are in 2.3. Every
role probe used the owner; the compose override connects as the bootstrap role, which is a superuser in the official image
(ADR-0142, Consequences), and least-privilege roles are M11.4. ADR-0143 and `m11-pg-migrate.md` cover a role without CREATE: it gets
`42501`, and PostgreSQL 19 checks the privilege before the `IF NOT EXISTS` shortcut.

## 7. Advisory locks: one server process per database

Probes `probe-locks.mjs` and `lockholder.mjs`; docs `explicit-locking.html` 13.3.5. The keys are `MIGRATE_LOCK_KEY` and `SERVER_LOCK_KEY`
of ADR-0143 (`apps/server/src/db/pg-locks.ts`).

### 7.1 Facts

- **Scope is one database.** Key 42 was granted to a session in `sem_probe`, refused to a second session in the same database, and granted to a
  session in `loc_bc` (another database). The `pg_locks` row: `database, classid 0, objid 42, objsubid 1, mode ExclusiveLock`. Key layout (docs
  `view-pg-locks`, quoted as the collector recorded it; the page was not saved and not re-read: "A bigint key is displayed with its high-order half in the classid column, its low-order half in the objid column, and objsubid
  equal to 1"): `pg_try_advisory_lock(4294967297)` gave `classid 1, objid 1, objsubid 1`, and `pg_try_advisory_lock(5, 6)` gave
  `classid 5, objid 6, objsubid 2`. That is the layout `pg-locks.ts` and ADR-0143 decision 1 describe for the two Seshatlas keys.
- **Session-level locks** are held "until explicitly released or the session ends" and "do not honor transaction semantics" (a rollback does
  not release it). Re-acquiring by the owner stacks ("for each completed lock request there must be a corresponding unlock request").
  Transaction-level locks (`pg_try_advisory_xact_lock`) are released at COMMIT or ROLLBACK (probe: granted).
- **`pg_terminate_backend(pid)` of the holder releases the lock**; the victim's `Client` emits `error` events `57P01 terminating connection
  due to administrator command`, then `Connection terminated unexpectedly`.
- **A holder killed with SIGKILL** (loopback TCP, `pg` client): a second session acquired the lock after about 26 ms (the operating system
  closed the socket and the backend saw end of file). **Not tested:** a half-open connection (power loss, network partition, suspended VM).
  Settings on 19.0: `tcp_keepalives_idle`, `tcp_keepalives_interval` and `tcp_keepalives_count` are 0 (docs: 0 "selects the operating system's
  default"), `tcp_user_timeout` 0, `client_connection_check_interval` 0, `idle_session_timeout` 0, `idle_in_transaction_session_timeout` 0.
- **`pg.Pool` closes idle clients and the lock goes with the connection.** The probe set `idleTimeoutMillis: 400` on a pool: a lock taken on a
  pooled client was still held right after `release()` (a second session got `false`) and free 1.2 s later (a second session got `true`),
  and the pool gave no error. The default of 10 s (6.3) is from the pool's source, not from a 10 s wait. The probe's `a1`, `a2` and `lockholder`
  clients were not pooled and kept their locks until closed or killed.
- `max_locks_per_transaction` is 128 on 19 (it was 64); docs: advisory locks share the lock table, "typically in the tens to hundreds of thousands".

### 7.2 What it means for the server lock

- **Rec (collector): take the lock on a dedicated `pg.Client` outside the pool**, because `pg.Pool` closes idle clients and the lock goes
  with the connection.
- Read at HEAD 2026-12-09, not run: ADR-0143 decision 2 and `m11-contracts.md` (section 9.1, item 7) say boot takes `SERVER_LOCK_KEY` with
  `pg_try_advisory_lock` for the life of the process, and say nothing about the connection. `openPgDb` builds a pool with no
  `idleTimeoutMillis`. A lock taken through that pool is not reliably held. Only the migration runner is documented as using one dedicated client
  (ADR-0143 decision 3). Section 11 lists this as a gap.
- **Rec (here):** the holder listens for `error` and `end` on its dedicated client and treats either as the loss of the lock (the probe shows
  a terminated holder's `Client` emits both). What the server then does (stop, or re-acquire) is for M11.4 to decide.

### 7.3 The takeover caveat

- A second instance connecting as the same non-superuser role (`seshatlas_app`) saw the holder through `pg_locks` joined to `pg_stat_activity`
  (`pid, application_name 'stale-holder', state idle, backend_start, usename`). `pg_terminate_backend(pid)` returned true (docs: allowed "if the
  calling role is a member of the role whose backend is being terminated"), and its `pg_try_advisory_lock(99)` then returned true.
- So "a second server is refused" (ADR-0143 decision 2) is cooperative. The lock stops a second process that asks for it. It does not stop any
  session of the same role, which can end the holder's session and take the lock. That is both the risk (a script run with the application's role can
  end the protection) and the way a stale holder can be replaced.
- Derived: a refusal means that a session holds the lock. It does not mean that a server is running. With a half-open connection (untested) the lock may outlive
  its server. **Rec (here):** the refusal message names what `pg_locks` and `pg_stat_activity` show about the holder (`application_name`,
  `backend_start`), so an operator can judge whether it is alive. Whether the second instance should ever end the holder itself is not
  decided anywhere in the collected material.

## 8. Ten SQLite and PostgreSQL differences that bite a ported application

One probe each, on 19.0 through node-postgres 8.23.1; the SQLite contrast is from the collector's Mac (`sqlite3` and Python's `sqlite3`
3.54.0). Probes `probe-semantics.mjs` (database `sem_probe`, builtin `C.UTF-8`) and small SQLite scripts. Each item ends with the rule for
new code, marked "In force" where an existing document already says it and "Rec (here)" where this file proposes it. `m11-contracts.md`
section 9.2 has the facade's own table for raw SQL.

**1. Strict types**
- PostgreSQL: `insert ... values ($1)` with `'abc'` into `int` gives `22P02 invalid input syntax for type integer: "abc"`; `'1.5'` into `bigint`
  gives `22P02`; `1700000000000` into `int4` gives `22003 value ... is out of range for type integer`; the literal `1` into a `boolean` column
  gives `42804 column "flag" is of type boolean but expression is of type integer`. A JS number `1` bound as a parameter into `boolean` is
  accepted (sent as text `1`).
- SQLite: `typeof(n)` is `text` for `'abc'` in an INTEGER column, `real` for 1.5 in an integer column, and `integer` for 1 in a boolean column: all accepted.
- Rule. In force: every SQLite `integer()` is a `bigint` on PostgreSQL (ADR-0139), which is why the `*_ms` epoch columns fit. Rec (here): bind each value
  as the type of its column, through the builders (`bool()` for booleans); never rely on SQLite keeping a wrong-typed value; no integer literal against a
  boolean column in raw SQL. The messages of 22P02 and 22003 quote the value, which is why `mapPgError` drops class 22 messages (6.4).

**2. NUL bytes**
- PostgreSQL: `text` with `\u0000` gives `22021 invalid byte sequence for encoding "UTF8": 0x00`. A `json` value holding an escaped `\u0000` is accepted, but
  `j->>'a'` fails (`22P05 unsupported Unicode escape sequence`, `\u0000 cannot be converted to text`); `jsonb` rejects it on input (`22P05`).
- SQLite: stores it. A text made of `a`, a NUL character and `b` has `length()` 1 (string functions stop at the NUL), `typeof` text, `hex` 610062.
- Rule. In force: ADR-0140 decision 6 (the search fold drops NUL; the PostgreSQL search adapter strips it from the unfolded search columns; NUL in the
  records themselves is the dump preflight's fitness scan in M11.3 and input validation in M11.4). Rec (here): no code path hands a string containing
  U+0000 to a PostgreSQL text column; strip or reject at the boundary. JSON is `text` with a codec in this project (ADR-0139), so the `json` and `jsonb`
  lines above do not apply to stored data.

**3. Empty `IN ()`**
- PostgreSQL: `select 1 where 1 in ()` gives `42601 syntax error at or near ")"`. `id = any($1::int[])` with `[]` returns 0 rows. Drizzle `inArray(col, [])` compiles to `false` (checked).
- SQLite: `1 in ()` is accepted and matches nothing (count 0).
- Rule. Rec (here): use `inArray` and `notInArray` (an empty list becomes `false` and `true`); never assemble `IN (...)` text by hand from a list that can be empty.

**4. NULL order**
- PostgreSQL: `order by x` gives `1,2,NULL`; `desc` gives `NULL,2,1`; `nulls first` gives `NULL,1,2` (which is SQLite's ascending order).
- SQLite: ascending gives `NULL,1,2`.
- Rule. In force (AGENT-RULES, "Database portability"): explicit `NULLS FIRST/LAST`. Rec (collector): write `NULLS FIRST` or `NULLS LAST` explicitly on every
  `ORDER BY` over a nullable column.

**5. A bare column with `GROUP BY`**
- PostgreSQL: `select a, b from g group by a` gives `42803 column "g.b" must appear in the GROUP BY clause or be used in an aggregate function`; grouping by
  the primary key lets the table's other columns through.
- SQLite: returns the row `a=1, b=2` (the value of `b` comes from some row of the group).
- Rule. Rec (here): every selected column is grouped or aggregated; group by the primary key when the other columns of that table are needed.

**6. `LIKE` case**
- PostgreSQL: `'ABC' like 'abc'` is false, `ilike` is true (and `ILIKE` is refused on nondeterministic collations).
- SQLite: `'ABC' like 'abc'` is 1 (ASCII case-insensitive).
- Rule. In force: AGENT-RULES, "folding in TypeScript instead of `COLLATE` or case-insensitive `LIKE`"; `m11-contracts.md` 9.2: use the search fold (ADR-0140), or
  `lower()` on both sides. The portability guard has a gated `ilike` pattern (`m11-status.md`, track K).

**7. `bigint` and `count` as strings**
- PostgreSQL through plain node-postgres: `select count(*)` gives the JS string `"2"`, `count(*)::int` the number 2, `9007199254740993::bigint` the string
  `"9007199254740993"` (exact; a JS number would round it), `1::float8` a number. Drizzle's `count()` returns a number and `bigint({mode:'number'})` a number;
  ``sql`count(*)` `` returns a string.
- SQLite: `typeof(count(*))` is integer; drivers return numbers.
- Rule. Read at HEAD 2026-12-09, not run: **through the `Db` facade this does not arise.** `openPgDb` sets type parsers so that `int8` and `numeric`
  arrive as JavaScript numbers, as every SQLite integer does, and an `int8` beyond 2^53 is refused with `INT8_RANGE`, never rounded (`PARSERS` in
  `apps/server/src/db/pg.ts`; ADR-0138 decision 10). The strings above are what plain node-postgres and Drizzle give, so the collector's finding applies
  to any code that bypasses the facade. In force: ADR-0144 specifies the guard that keeps database access behind the facade.

**8. Identity and sequences after explicit ids**
- PostgreSQL: with `generated by default as identity`, after `insert ... select g, ...` with explicit ids 1 to 3 a plain insert fails
  `23505 duplicate key value violates unique constraint "seq_t_pkey"`, `Key (id)=(1) already exists`; `setval(pg_get_serial_sequence('seq_t','id'), max(id))` repairs it (next id 4).
  `generated always` with an explicit id gives `428C9 cannot insert a non-DEFAULT value into column "id"`, accepted with `overriding system value`. Conflicting inserts burn identity values (4.4).
- SQLite: rowid tables pick max(rowid)+1; there is no separate sequence to repair (not probed).
- Rule. In force: the two `seq` keys are `generatedByDefaultAsIdentity`, "so a migration can insert the SQLite values and then call `setval`" (ADR-0139). Rec (here): every path that
  inserts explicit values into an identity column (import, restore, copy, test fixtures) ends with `setval(pg_get_serial_sequence(table, column), max)`; never assume `seq`
  values are gap-free; do not change a key to `ALWAYS`.

**9. A failed statement, the aborted transaction, and division by zero**
- PostgreSQL: after an error inside `BEGIN`, the next statement fails `25P02 current transaction is aborted, commands ignored until end of transaction block`; `SAVEPOINT` and
  `ROLLBACK TO SAVEPOINT` restore it (the next statement is fine). Drizzle's nested `tx.transaction()` uses savepoints (verified). `select 1/0` gives `22012 division by zero`.
- SQLite: a failed `INSERT` (unique violation) leaves the transaction open (`in_transaction` True), and later statements run and commit (`rows after commit: 1,2`). `select 1/0` returns NULL.
- Rule. In force: `m11-contracts.md` 4.1 rule 5: "A failed statement dooms its transaction ... Both now behave the same" (`TX_ABORTED` on SQLite, `25P02` on PostgreSQL); to tolerate
  an expected failure, "run that statement in a nested `tx` ... or avoid the failure (`onConflictDoNothing`)". Rec (here): guard divisors (`NULLIF`) or divide in TypeScript.

**10. Concurrency errors that need a retry**
- PostgreSQL: a `repeatable read` update of a row another transaction changed gives `40001 could not serialize access due to concurrent update`; a `serializable` write skew
  fails at COMMIT with `40001 could not serialize access due to read/write dependencies among transactions`; a deadlock between two sessions gives the first session to block
  `40P01 deadlock detected` (802 ms after the second session joined the cycle, i.e. about `deadlock_timeout` = 1000 ms after it began waiting), and the other proceeds.
- SQLite: one writer at a time; a second `BEGIN IMMEDIATE` fails with `OperationalError database is locked` (with timeout 0).
- Rule. Read at HEAD 2026-12-09, not run: `mapPgError` classes `40001`, `40P01` and `55P03` as `busy` and `db/exec.ts` has `isRetryable()`, but a search found no caller outside a test, so
  nothing retries yet. Derived: the default isolation is `read committed` (2.3), where `40001` does not occur, and the facade runs one transaction at a time per process (`m11-contracts.md`
  4.1 rule 1), so these errors can come only from another session (another process, an operator's `psql`) or from code that raises the isolation level. Rec (here): such code retries on `busy`.

**Extra: parameter type inference (`42P18`)**
- PostgreSQL (node-postgres sends untyped parameters): `select $1 is null` with a null parameter gives `42P18 could not determine data type of parameter $1`; `select $1::text is null` works.
- SQLite: no such error.
- Rule. In force: `m11-contracts.md` 9.2 (`SELECT ${5} AS n` gives `'5'` on PostgreSQL, "an untyped parameter in a select list is text"; write `CAST(${5} AS bigint)`). Rec (here): cast bound
  parameters in raw `sql` fragments.

## 9. Managed services: who offers PostgreSQL 19

Pages read live on 2026-12-08 and 2026-12-09 (the managed-services collector; the PostgreSQL 19 collector re-fetched most of them
2026-12-09). Availability moves fast: 19.0 was released 2026-11-19 and this table is dated 2026-12-09. Re-read the named page before
relying on a row.

Summary. **GA:** Neon (not the default), Aiven, Render (new databases; the default stays 18), Crunchy Bridge, and Aurora (inferred, see below).
**Preview:** Amazon RDS, Azure Database for PostgreSQL, and the CloudNativePG operator (its 19.0 images exist). **Not available:** Cloud SQL,
AlloyDB, Supabase, DigitalOcean, Railway, Snowflake Postgres, Fly.io Managed Postgres, Heroku, Zalando/Spilo and the Bitnami chart.

| Service | State on 2026-12-09 | Source and quotation |
|---|---|---|
| Amazon RDS for PostgreSQL | **preview** (the RDS Preview Environment only) | `https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-versions.html` lists only "PostgreSQL version 19.0 in the Amazon RDS Preview environment". What's New, 2026-11-23: "Starting today, Amazon RDS for PostgreSQL 19.0 is available in the Amazon RDS Database Preview Environment" (`https://aws.amazon.com/about-aws/whats-new/2026/11/postgresql-19-amazon-rds-database-preview-environment/`). Its table "Extensions supported for RDS for PostgreSQL 19" (`.../PostgreSQLReleaseNotes/postgresql-extensions.html`) lists pg_trgm 1.6, unaccent 1.1, pgcrypto 1.4. |
| Amazon Aurora PostgreSQL | **GA, inferred from the release notes alone** | `https://docs.aws.amazon.com/AmazonRDS/latest/AuroraPostgreSQLReleaseNotes/AuroraPostgreSQL.Updates.html` (modified 2026-12-08) lists "Aurora PostgreSQL 19.0.1, December 7, 2026" and "This release of Aurora PostgreSQL is compatible with PostgreSQL 19.0." The entry lacks the "in the Amazon RDS Preview environment" suffix that its Beta 4 entry carries, and the Welcome page says "We publish release notes when new versions are available in all Regions." **Caveat: no What's New post and no 19 table on the extensions page were found, so the GA call rests on the release notes alone.** |
| Google Cloud SQL | not available; newest is 18 | "PostgreSQL 18 (default) 18.6 September 25, 2025", "Last updated 2026-12-03 UTC" (`https://docs.cloud.google.com/sql/docs/postgres/db-versions`) |
| Google AlloyDB | not available; newest is 18 | "PostgreSQL 18 (default) March 18, 2026", "Last updated 2026-12-03 UTC" (`https://docs.cloud.google.com/alloydb/docs/db-version-policies`) |
| Azure Database for PostgreSQL (flexible server) | **preview**, 5 regions (Canada Central, East Asia, East US, East US 2, West Central US) | "PostgreSQL 19 is available in preview in Azure Database for PostgreSQL." (ms.date 2026-12-07); "Certain PostgreSQL extensions might not be supported in the PostgreSQL 19 preview." (`https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-supported-versions`) |
| Supabase | not available; newest is 17 | build configuration, not a hosted page: `postgres_major: "15", "17", orioledb-17` in `https://github.com/supabase/postgres/blob/develop/ansible/vars.yml` (raw: `https://raw.githubusercontent.com/supabase/postgres/develop/ansible/vars.yml`); newest release 17.12.0.006, 2026-12-07 |
| Neon | **GA**, not the default | "Neon currently supports Postgres 14, 15, 16, 17, 18, and 19. Postgres 18 is the default version for new projects." (last updated 2026-11-20, `https://neon.com/docs/postgresql/postgres-version-policy`); "Postgres 19 doesn't support the Data API, Realtime, or data anonymization yet, and some extensions aren't available yet" |
| Aiven | **GA** | "PostgreSQL® 19 is generally available from 19 November 2026, and Aiven for PostgreSQL® gives you full production support from day one" (`https://aiven.io/blog/postgresqlr-19-and-native-trusted-extensions-now-available-on-aiven`) |
| DigitalOcean | not available; newest is 18 | "We currently support PostgreSQL major versions 15, 16, 17, and 18 for new Standard Edition clusters." (last_updated 2026-11-24, `https://docs.digitalocean.com/products/databases/postgresql/how-to/create/`) |
| Render | **GA for new databases**; the default stays 18 | "Render Postgres now supports PostgreSQL version 19 for new databases." (2026-12-02) and "PostgreSQL 18 currently remains Render's default" (`https://render.com/changelog/postgresql-19-is-available-for-new-render-postgres-databases`); live docs "Generally available ... 19, 18, 17, 16, 15, 14, 13" (`https://render.com/docs/postgresql-upgrading`) |
| Railway | not available; newest is 18 (collector; not verified by the PostgreSQL 19 collector) | official image `ghcr.io/railwayapp-templates/postgres-ssl` has tags 13 to 18 and latest, none for 19 (GHCR tags API); docs: "deployed from Railway's SSL-enabled Postgres image" (`https://docs.railway.com/guides/postgresql`). Community 19 templates exist (`postgres:19.0-alpine`). |
| Crunchy Bridge | **GA** | "Dec 2, 2026 Postgres 19 is now available ... on Standard, Memory, Hobby, and Warehouse clusters." (`https://docs.crunchybridge.com/changelog`). Its versions page is stale: "15, 16, 17, and 18". |
| Snowflake Postgres | not available; newest is 18 | "Postgres major versions 16-18 are currently available." (undated; `https://docs.snowflake.com/en/user-guide/snowflake-postgres/about`) |
| Fly.io Managed Postgres | not available; newest is 18 | "You choose Postgres 16, 17, or 18 when you create a cluster" (undated; `https://fly.io/docs/mpg/overview/`) |
| Heroku Postgres | not available; newest is 18 | "Heroku currently offers Postgres version 18 as the default." (last updated October 07, 2026; `https://devcenter.heroku.com/articles/heroku-postgres-version-support`) |
| CloudNativePG | **preview**: 19.0 images exist, the operator that supports 19 is a release candidate | images `ghcr.io/cloudnative-pg/postgresql`: `19`, `19.0`, `19[.0]-{minimal,standard,system}-{bookworm,trixie}`. `supported_releases.md` lists 1.31.x as "No, preview (RC)" covering 15 to 19, and 1.30.x as supported covering 15 to 18 (`https://github.com/cloudnative-pg/cloudnative-pg/blob/main/docs/src/supported_releases.md`) |
| Zalando postgres-operator and Spilo | not available; newest is 18 (collector; not verified by the PostgreSQL 19 collector) | "Supports PostgreSQL 18, starting from 14+"; the `spilo-19` repository is not public (token DENIED) (`https://github.com/zalando/postgres-operator`) |
| Bitnami chart | not available; newest is 17 | `appVersion: 17.6.0`, last commit 2026-09-08 (`https://github.com/bitnami/charts/blob/main/bitnami/postgresql/Chart.yaml`) |

Policy, not availability (quoted, no dates computed): RDS majors arrive "Within 30 days of the community release for first minor of the new major version <major>.1"
(`https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-release-calendar.html`); Cloud SQL "within 90 days"; AlloyDB "within five months".

**Extensions and locale on the services that have 19** (the managed-services note's items (a) and (b)):

- (a) RDS (preview), Neon and Azure (preview; its extensions page is dated 2026-07-10) list 19 with pg_trgm 1.6, unaccent 1.1 and pgcrypto 1.4
  (`.../PostgreSQLReleaseNotes/postgresql-extensions.html`, `https://neon.com/docs/extensions/pg-extensions.md`,
  `https://learn.microsoft.com/en-us/azure/postgresql/extensions/concepts-extensions-versions`). Render lists all three for "PostgreSQL 13 or later"
  (only timescaledb is excluded for 19). Aiven and Crunchy list them unversioned. Aurora was not verified. The upstream 19 docs call each one
  "trusted" (a non-superuser with CREATE on the database can install it).
- (b) The built-in locale provider (`LOCALE_PROVIDER builtin`, section 3) is **not verified for any service**. Neon documents `LOCALE_PROVIDER icu` and "By default, Neon uses the
  C.UTF-8 collation"; the builtin provider is unmentioned.
- (c) The note has a third item, "(c)", without saying what it asked. Its line reads: "No restriction documented in the pages read."

**Docker Hub `postgres`** (tags API `https://hub.docker.com/v2/repositories/library/postgres/tags?name=19`; aliases from
`https://raw.githubusercontent.com/docker-library/official-images/master/library/postgres`; `[.0]` means with or without `.0`; dates are Hub `tag_last_pushed`, and bare aliases share the image per the manifest):

| Tags | Base | Last pushed |
|---|---|---|
| `19`, `19.0`, `19[.0]-trixie`, `trixie`, `latest` | debian:trixie-slim | 2026-11-26 |
| `19[.0]-bookworm`, `bookworm` | debian:bookworm-slim | 2026-11-24 |
| `19[.0]-alpine`, `19[.0]-alpine3.25`, `alpine`, `alpine3.25` | alpine:3.25 | 2026-12-08 |
| `19[.0]-alpine3.24`, `alpine3.24` | alpine:3.24 | 2026-12-08 |
| `19[.0]-alpine3.23` (stale: gone from manifest and repo) | alpine:3.23 | 2026-11-23 |

- `PGDATA` is `/var/lib/postgresql/19/docker` with `VOLUME /var/lib/postgresql` (all 19 Dockerfiles). The image README: "the `PGDATA` environment variable of the image was changed
  to be version specific in PostgreSQL 18 and above". Unpinned `postgres`, `:latest` and `:alpine` now resolve to 19. On old-layout data the entrypoint exits with
  "Error: in 18+, these Docker images are configured to store database data in a format which is compatible with "pg_ctlcluster"".
- The pre-releases `19beta1-4` and `19rc1-2` remain; `versions.json` lists 19.0, alpine 3.25 and Debian trixie.
- `postgresql.org`: `https://www.postgresql.org/support/versioning/` row "19 | 19.0 | Yes | November 19, 2026 | November 19, 2031". The latest minor is 19.0 only
  (`https://www.postgresql.org/docs/release/`); the next minor is scheduled for 2027-02-11 (`https://www.postgresql.org/developer/roadmap/`).

## 10. What was not checked

The PostgreSQL 19 collector's own list (its section 7, "Not checked"):

- Raw block-device remanence, snapshots of the file system, WAL archiving and replicas (only the in-container file system was searched).
- Half-open TCP connections for the advisory-lock holder (only an immediate SIGKILL on loopback).
- The md5-login warning text (only the password-expiry warning was exercised).
- A PostgreSQL 18 contrast run (every comparison with 18 comes from release notes, not from a run).
- Managed-service builtin-locale support, and Railway/Spilo availability.
- SQLite behaviours marked "not probed" in section 6 of the collector note (section 8 here: identity on SQLite; and `DO SELECT` on SQLite, which is docs only).

The managed-services collector's open items: the extension versions on Aurora; the built-in locale on every service; Railway and Zalando/Spilo were read from image tags and
repositories, not from hosted documentation; Supabase is judged from its build repository.

Limits stated elsewhere in this file, so that nobody assumes otherwise:

- The forensic counts are for uncompressed values (5.1); 19 compresses large values by default, and compression was not covered.
- Only a `repeatable read` session was probed as an open snapshot (5.6); the duration of a plain `REPACK` was not recorded (5.3).
- `uuidv7()` ordering across backends was not probed (4.4). Loading a dump taken with `standard_conforming_strings = off` was not tested (2.1).
- Every role probe used the database owner `seshatlas_app` (6.6). The log settings in 6.4 were read from the documentation, not probed, and neither collector examined whether a managed
  service lets its customer change them.
- The probes ran with the image's defaults (1.1), not in the `pnpm pg:up` test container, so WAL volumes and full-page-image counts do not transfer to it.

Checks made when this file was written (by its writer, not by the collector):

- Quotations. Quoted strings of 15 or more characters were split at ellipses and looked up in the saved copies of the PostgreSQL pages, in the repository documents and code
  cited here, and in the two collector notes. There were two passes: quotations that close on the line they open on (147 quotations, 159 pieces) and quotations that wrap across
  lines (24 quotations, 28 pieces). The counts are for this file before this list was added. Found in a saved page: 71 and 17 pieces. Found in a repository file: 31 and 0.
  Found only in a collector note: 53 and 5. Found nowhere: 4 and 6.
  - The pieces found only in a collector note are: quotations of provider pages, of the image README and of the versioning page (1.1, 9, 10), which the collectors did not save
    and which were not re-fetched for this file; the `view-pg-locks` sentence in 7.1 (marked there); probe output as the collector recorded it (the `VACUUM (VERBOSE)` lines in
    5.2, the `initdb` line in 3.3, the `Bitmap Index Scan` line in 4.1, `Key (name_key)=(first) already exists.`, `No changes detected`, the value `9007199254740993`); three
    phrases of the collector (`would diverge from the TS fold on edge cases`, `try TLS, fall back to plaintext`, `Not verified by me`); the plan's sentence in 3.7, which
    `docs/ideas/m11-postgres.md` has with bold markup around part of it; the `SECURITY WARNING` text in 6.2, which was then compared with `index.js` of `pg-connection-string`
    2.14.1 in `node_modules`; and shell, SQL and trigram-array fragments that only look like quotations.
  - The pieces found nowhere are: eight where quotation marks pair up wrongly (text between two quotations in 4.1, 8 and 9; the `"$user", public` value, which is on
    `ddl-schemas.html` 5.10.2; probe output inside code spans in items 1, 7 and 8 of section 8); the line "To prepare for this change:", which is in `index.js` of
    `pg-connection-string`; and the plan's sentence in 6.4, which `docs/ideas/m11-postgres.md` 6.2 has with bold markup and with double quotation marks inside it, where this file
    has single ones.
- Numbers. Every number of 3 or more digits and every decimal in this file (239 distinct ones, counted before this list was added) was looked up in the two collector notes, the
  saved pages and the repository files cited. All were found except `0300` in `U+0300`, which is the start of the combining-mark range of the collector's probe (`U+0300` to
  `U+036F`, which its note writes as the literal characters). Every date was found in a source. The three tables copied from the collector (3.4, 4.1, 5.2) were compared row by
  row with its note and match; the cells of the table in 2.3 are reworded.
- Repository statements marked "Read at HEAD 2026-12-09, not run" say what code does and were not executed. The versions of `pg`, `pg-pool`, `pg-protocol`, `pg-connection-string`,
  `drizzle-orm` and `drizzle-kit` come from the directory names in `node_modules/.pnpm`. Three client facts were read in the installed sources: the pool default (`idleTimeoutMillis`
  10000, `pg-pool` 3.14.0 `index.js` lines 98 and 99), the SSL warning text and the `sslmode` handling (`pg-connection-string` 2.14.1 `index.js`), and the error `The server does not
  support SSL connections` (`pg` 8.23.1 `lib/connection.js`).
- Not confirmed: the quotation from `view-pg-locks` in 7.1 and the remark that data checksums became the default in 18 (2.3) are the collector's, and the saved pages do not
  settle them. Every probe result is the collector's record; the probes could not be re-run for this file. The other holders of an old snapshot that the collector lists (5.6) were
  not probed. Every managed-service row (section 9) is as the collectors read it on 2026-12-08 and 2026-12-09.

To repeat a locale, search, semantics or lock probe: `corepack pnpm pg:up` starts a throwaway PostgreSQL 19.0 with the built-in `C.UTF-8` locale (`m11-pg-tooling.md`). Its
settings differ from the image defaults on purpose (1.1), which matters for the forensic probes in section 5.

## 11. Disagreements, gaps and stale statements

Nothing here is resolved. Each item says what differs, where, and who owns the answer. "Not edited" means this file changed nothing outside itself.

### 11.1 Between the two collector notes

They agree on the state of every service (section 9). They differ only in detail:

- The RDS What's New sentence is cut with "..." in the PostgreSQL 19 note and complete in the managed-services note; this file uses the complete one.
- The Azure region list is only in the PostgreSQL 19 note; the extensions page date (2026-07-10) is only in the managed-services note.
- The Crunchy Bridge versions page ("15, 16, 17, and 18") being stale, and the Render live-docs line, are only in the managed-services note.
- Railway and Zalando/Spilo: the PostgreSQL 19 note says "Not verified by me" and defers to the managed-services note.
- The managed-services note's item "(c)" has no text for what it asked (section 9).
- Inside the PostgreSQL 19 note, the summary range "0.4-1.5 ms" for 3 or more characters is a rounding of the table, which runs from 0.39 ms, and whose `ILIKE` row is 1.65 to 3.33 ms (4.1).

### 11.2 Against ADR-0140 (`docs/adr/0140-search-fold-and-pg-search.md`)

- **Incomplete, not wrong.** Decision 4 says `pg_trgm` makes no trigrams "under libc `C`". A builtin `C` database also makes none (3.5, 3.7), and `show_trgm('灯塔项目')`
  at boot catches both. Rec (here): the boot warning names both as the likely cause.
- **A rule it does not state:** never combine a trigram index with a nondeterministic collation (3.8). ADR-0140 is not exposed to it.
- **A second reindex trigger.** Decision 1 names a Node upgrade that raises the Unicode version as the reason to `rebuild()` the search tables. Derived: a PostgreSQL **major** upgrade
  is a second reason, for the GIN indexes: the docs say the built-in locales are stable "within" a major version (3.6), and the 19 release note itself tells people to reindex `pg_trgm` indexes
  when classification changes.
- **Numbers that look different are not:** the speed figures of decision 10 and those of 4.1 are on different data (4.2). The two agree that 3 or more characters use the index and 1 or 2 scan.

### 11.3 Against ADR-0143 (`docs/adr/0143-pg-migration-runner.md`)

- **Gap: on which connection is the server lock held?** Decision 2 says boot takes `SERVER_LOCK_KEY` with `pg_try_advisory_lock` "for the life of the process"; decision 3 gives the dedicated
  `pg.Client` only to the migrator. `openPgDb` uses a `pg.Pool` with the default idle timeout (6.3). The probe shows a lock on a pooled client is lost silently when the pool closes it (7.1).
  The server lock needs its own client (7.2). `m11-contracts.md` 9.1 item 7 says only that the lock belongs to boot.
- **"A second server is refused" is cooperative** (decision 2): any session of the same role can end the holder and take the lock (7.3).
- **They agree:** the `pg_locks` values of decision 1 (classid 1399157608; objid 1298753394 and 1399157366) follow the key layout the collector probed (7.1).

### 11.4 Against `m11-pg-tooling.md` and ADR-0142

- **`lc_collate`: right on 19, wrong about when.** The tooling handoff ("`SHOW lc_collate` and `SHOW lc_ctype` no longer exist in 19") and ADR-0142 decision 5 present the removal as a 19 fact. The
  release 16 notes say "Remove read-only server variables lc_collate and lc_ctype" (2.2). The behaviour on 19 is as they say.
- **`VACUUM (FULL)` for purge.** ADR-0142 decision 11 ("a purge's `VACUUM (FULL)` runs in reclaimable page cache") and a comment at the `mem_limit` line of
  `deploy/docker-compose.postgres.yml` name `VACUUM (FULL)`. 19 deprecates it in favour of `REPACK` (5.4, 5.7). The memory reasoning of the ADR is not examined here; `REPACK` also needs free disk space of at least the table and its indexes.
- **Resolved at HEAD.** "Needs the orchestrator" item 4 of the tooling handoff says the compose override has no TLS setting because `SESHATLAS_DATABASE_SSL` did not exist yet. Read at HEAD
  2026-12-09, not run: `Config.database.ssl` exists and the override sets `SESHATLAS_DATABASE_SSL: "off"` (6.2). The collector's TLS facts are the reason it is needed.
- **They agree** on `PGDATA`, `POSTGRES_INITDB_ARGS`, the default `pg_hba.conf`, the builtin locale checks, `pg_trgm` 1.6 and the image digest prefix.
- **Scope:** the probes ran on `pgprobe19` with defaults; the test container has `full_page_writes=off` and a tmpfs (1.1).

### 11.5 Against the plan (`docs/ideas/m11-postgres.md`, not edited) and `m11-status.md`

The plan's own header (2026-12-09 update) already says 19 is the only version and the runtime is kiri; the body below it still carries the older text in these places.

| Plan statement | Finding |
|---|---|
| Section 5.2: "With `LC_CTYPE=C`, `pg_trgm` yields **zero trigrams for Chinese** ... docs create the database with `LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'`" (measured on 18.6) | Still true for libc `C` and builtin `C`. **Not true** for builtin `C.UTF-8` on 19: 5 trigrams for `灯塔项目` whatever the libc `LC_CTYPE` is (3.7). |
| Section 6.1 "Support Postgres 16, 17, 18"; section 6.4 "CI job `check-pg` on 16 and 18"; question 2 | Superseded by decision 31a. Nothing in the 19 migration list needs compatibility code for older versions (2.1). |
| Section 6.4 "Local: OrbStack" | `docker` here talks to kiri (AGENTS.md); every command of the collection used `docker` on the kiri context. |
| Section 6.2 "Purge, honestly": "then `VACUUM (FULL)` of the touched tables" | Use `REPACK` (5.7). `VACUUM FULL` is deprecated in 19. It removes the rows only when no older snapshot exists (3 of 3 copies stayed otherwise). WAL, replicas, backups and logs keep copies (5.3, 6.4). `REPACK (CONCURRENTLY)` exists but spools changed tuples in plaintext temp files and needs a primary key (5.4). |
| Section 6.2 S11: "Drizzle + `pg` errors carry bound values in the message and `cause.detail`" | Confirmed on 19.0 with Drizzle 0.45.4 and in the server log (`DETAIL: Key (name_key)=(...) already exists.`) (6.4). The server's default keeps bind parameters out of the error `STATEMENT` line (`log_parameter_max_length_on_error=0`). `mapPgError` already drops them on the application side. |
| Appendix A, "Not verified": `POSTGRES_INITDB_ARGS` for the builtin locale | Verified end to end with `postgres:19` (3.3). |
| Appendix A, "Not verified": `sslmode` equivalence | Verified: `pg` 8.23.1 does not follow libpq semantics unless `uselibpqcompat=true`, and even then never falls back to plaintext; an `ssl=off` server needs `sslmode=disable` (6.2). |
| Appendix A, "Not verified": `VACUUM (FULL)` time | Still not measured for `REPACK`; only its WAL volume (5.3). |
| Section 2.1, the `pragma` row (`secure_delete`) | No PostgreSQL equivalent (5.5). |
| Sections 4.1 and 4.2 (folding in TypeScript) | Nothing in 19 contradicts them; the SQL-side alternative is in 4.3. |

`m11-status.md` decision 1 says this file holds the older-versions check "once written": it is section 1.2.

### 11.6 The collector's probe schema against the project's schema

- **Identity.** The `drizzle-kit generate` probe emitted `GENERATED ALWAYS AS IDENTITY (... MAXVALUE 2147483647 ...)`. The project's baseline migration has
  `GENERATED BY DEFAULT AS IDENTITY (... MAXVALUE 9223372036854775807 ...)` (read at HEAD, `apps/server/drizzle-pg/0000_baseline.sql`), on purpose (ADR-0139): `ALWAYS` rejects explicit ids (section 8, row 8).
- **JSON.** The probe used a `json` column; the project stores JSON as `text` with a codec (`m11-status.md` decision 6).
- **Integers as strings.** The probe's plain Drizzle returned `sql\`count(*)\`` as a string; through the facade `int8` arrives as a number (section 8, row 7).

So the Drizzle probe shows that the toolchain works on 19.0, not that the project's own schema was generated by it. The project's generator (ADR-0139) and runner (ADR-0143) were proved on 19.0 by their own tracks
(`m11-pg-schema.md`, `m11-pg-migrate.md`).
