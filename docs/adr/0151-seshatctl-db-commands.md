# ADR-0151: `seshatctl db`: export, import, verify and migrate, in both directions

Status: accepted, 2026-12-11 (M11.3, Tier 4, track C1); built and proved: 18 engine tests on SQLite, 14 on PostgreSQL 19, 23 CLI tests as
real processes (13 + 10 with PostgreSQL), see "Evidence"; amended after review R3 (see "After review R3"). It is the CLI that ADR-0145 ("The CLI ... is a later step and only calls this
library") and the boot guard (a) of ADR-0148 ("run `seshatctl db migrate`") promised. Plan: `docs/ideas/m11-postgres.md` 3.2 and 3.3.
Status of the work: `docs/handoffs/m11-dbtool.md`; what may run beside a server: `docs/handoffs/m11-cli-matrix.md`.

## Context
The library (ADR-0145) dumps, copies and verifies between two databases behind the `Db` facade, and refuses what it can see in the rows.
What an operator needs around it is not in it: two ends that are opened the way their role needs (a SQLite journal that must be read
alone and not migrated; a PostgreSQL database that no server may start on meanwhile), the checks that need more than the rows (a
server running, a journal of an older version, files, free disk), a backup that comes first, an answer for legacy cells PostgreSQL
refuses, the rebuild of the search index that the copy leaves out, and a way to say all of it that never prints a value.

## Decisions
1. **Two layers.** `apps/server/src/dbtool/run.ts` is the engine (`dbMigrate`, `dbExport`, `dbImport`, `dbVerify`, exported by
   `lib.ts`): it opens, checks, backs up, copies and returns data (`DbRunResult`); it prints nothing and throws `DbToolError` for a
   refusal. `packages/cli/src/db.ts` parses options, decides which backend this process loads (decision 9) and prints. The library
   stays free of the backend switch (ADR-0145 decision 1).
2. **Endpoints** (`dbtool/endpoints.ts`). `--from` and `--to` take a data folder (a path: it holds `db.sqlite`), the word `sqlite`
   (`--data-dir` or `$SESHATLAS_DATA_DIR`), a `postgres://` or `postgresql://` URL, or the word `postgres` (the database the
   environment configures: `SESHATLAS_DATABASE_URL`, `_PASSWORD`/`_PASSWORD_FILE`, `_SSL`, `_MIGRATE_URL`, ...; the way to avoid a
   password on a command line). The configuration is read by the server's own `loadConfig`, so every rule about URLs, TLS and roles is
   the server's and its refusals name the setting, never the value. `migrate` and `verify` default to `--from sqlite --to postgres`;
   with one end given the other is the opposite kind; `export --from` and `import --to` default to what the environment configures.
   A dump folder is a source of `verify` only (it holds `manifest.json`). Both ends of one kind, or a dump as a database, are refused.
3. **The direction is SQLite folder <-> PostgreSQL, and the way back is the same command.** `migrate --from postgres --to sqlite --via
   <dir>` is the reverse path; `export` + `import` is the same through a dump you keep.
4. **A SQLite source is read by a bare handle** (`dbtool/sqlite-file.ts`): `better-sqlite3` with `query_only = ON` and `locking_mode =
   EXCLUSIVE`, the first read being the lock. `openSqliteDb` cannot be used: it migrates the file and writes the FTS5 secure-delete
   setting, so the person's only copy would change before the first row is read (ADR-0145 open point N11). SQLITE_BUSY means another
   process has the file, most likely a server: `SERVER_RUNNING`. The newest migration of the file must be this build's, else `SCHEMA`
   ("start this version once"). The one write the handle does is `VACUUM INTO` for the backup's snapshot, with `query_only` off for
   that statement; the file's bytes do not change (proved by hash).
5. **A PostgreSQL end is waited for, inspected and locked** (`postgresEnd`). The login is the server's: a target is written by the
   migration login (`clientConfig(.., 'migrate')`, which owns the tables and makes the progress table, ADR-0153), a source is read by
   the runtime login. `inspect()` refuses a running server; a real run then holds the server's own one-server advisory lock
   (`ServerLock`) on a session of its own for the whole run, so a server that starts meanwhile is refused by its own boot, and the
   loss of that session is refused at the end. A PostgreSQL database that is read (the dump of a source, the second look at a source
   after a load through a dump, the end of `db verify`) is read as ONE snapshot, a REPEATABLE READ READ ONLY transaction as `backup()`
   takes (review R3 B2): the one-server lock keeps servers off but not `users disable` or `mcp token`, which take no lock, and a change in
   a table that was already read would otherwise be missed by a dump that no moment of the database ever looked like. A target that
   was just written and the library's own `copy()` (which no command calls with a PostgreSQL source) are read table by table: a change
   there can only make a table differ, never pass. A target with no tables is connected and its locale is judged before the tool makes a
   table; a target that holds the tables of an older version is refused, never migrated (it is in use).
6. **Preflight, all before the first write** (`preflightChecks`; `--dry-run` prints them and what would be copied and writes nothing,
   not even the lock): the library's (source schema hash, text order, data fitness, target schema, empty, text order), plus: the source
   at this build's last migration (checked when it is opened), no unfinished copy in the target without `--resume` or `--restart`
   (said before the backup, which can take minutes), the dump folder new or empty (or, with `--resume`, a dump that is the source as it is
   now: compared table by table, review R3 B1), every attachment row's file in the data folder
   (`migrate` only), a data folder that no server has marked as PostgreSQL's (its `db.sqlite` would be an older copy; `export` runs it
   too, with a message that does not advise deleting the marker, and `verify` only notes it: review R3 N4), free disk for the
   backup, the dump and the new journal (approximate, one folder at a time). Refusal is `PREFLIGHT`
   with every failed check and, for the files, the first 20 rows named by table and ordinal in key order; a dry run whose check fails
   is a result, with exit 2.
7. **A backup comes first and no flag skips it.** A SQLite source: the app's own `backup()` through the read-only handle (a
   snapshot, the attachments, thumbnails and packs, tarred, gzipped, age-encrypted when a recipient is configured) into
   `<folder>/backups`. A PostgreSQL source: `--via <dir>` is required (`BACKUP` without it, before any connection), and the dump of the
   source, written and read back against its checksums first, is the backup. `--via` on a SQLite source also keeps the dump and loads
   from it. A load that goes through a dump is verified twice: the target against the dump, and against the source read again (the dump
   can be older than the source; review R3 B1), and `--resume` reuses the dump in the folder only after it was compared with the source
   as it is now. A dump is plain text holding everything the diary holds: 0600 files in a 0700 folder, whatever the umask (the command
   sets 077 for itself), whatever `SESHATLAS_BACKUP_AGE_RECIPIENT` says (the recipient encrypts the archive of `seshatctl backup`,
   never a dump folder). Both `db export` and `db migrate --via` say so in the notes at the end (one shared sentence), and
   in short on the progress line when the folder starts (a run that fails leaves the dump there); the `--via` help says it too. The tool never deletes a dump
   folder (review R3 B3).
8. **Legacy rows: refuse and name, or `--clean`.** Without it a cell PostgreSQL refuses (a NUL, a lone surrogate, a JSON document
   whose string or key holds one as an escape) stops the run, named by table, ordinal in key order, key column (when opaque) and
   column. With `--clean` a non-key text or JSON cell is mended on the COPY only: `wellFormed` (packages/core: a lone surrogate
   becomes U+FFFD, a NUL is removed), and for JSON the same rule by rewriting the escapes (`mendJsonEscapes`: a valid pair stays);
   every mended cell is listed by table, row and column and never by value; a key that needs mending stays a refusal; the source is
   never written; a dump made with `--clean` holds the mended form; `verify --clean` compares against the source mended the same way.
   No input rule was added on SQLite. The owner has not decided whether this stays the default (open point).
9. **The search index is rebuilt, never copied** (`DERIVED`): after the load the engine calls the app's own `rebuildSearch` (track S1,
   `search/index.ts`) over an app context on the target, and the output says how many readings and entities it covered. The app code
   reads the schema chosen once per process (ADR-0146), so the CLI sets `SESHATLAS_DATABASE_URL` for the target's backend before it
   loads the library and gives the engine the environment as the person set it; the rebuild refuses (`REINDEX`) a target of the other
   backend. P7 and P10 are the app's own and are not touched here.
10. **The marker is the server's.** The tool never writes `.storage-backend`. Moving a diary back into a folder that has it removes
    the marker after a verified copy (the folder is SQLite's again, as `m11-boot.md` says a tool moving back must do) and says so.
    `m11-boot.md` also says a migrate "should write" the marker; ADR-0148 and the brief say only the server does. The brief is followed.
11. **Output and exit codes.** Progress is one line per table (and per 20 000 rows) on stderr; the plan, the checks, the cleaned cells
    and the verify table on stdout. Exit 0 ok; 1 the data differs (`verify` and the end of `migrate`, `import`: the table says where);
    2 a refusal or a failed dry run (`seshatctl: <message>`). No message holds a value of the diary or a password. After a good
    `migrate` it says what to do next (set the URL and start the server; the SQLite file stays the way back until the server has
    written to PostgreSQL), and after a reverse one, to unset it.
12. **`import` checks less and says more.** A dump is checked whole before anything is opened; the target is checked as the library
    does; the data folder is needed for the rebuild (`--data-dir` for PostgreSQL, refused before the schema is made). Afterwards it
    lists the attachment files that are not in that folder and says when the dump held sessions that were not loaded.

## Not done (open points)
- **Sampled round trips** (`sampleCheck` of ADR-0145): a read of the same readings through the app on both ends cannot run in one
  process, because a process has one backend. It would need two processes and a protocol. Verify compares every row's checksum.
- **`db status`** is in no brief and was not built.
- **Disk space of a PostgreSQL target**, TLS between the tool and a remote server, Windows paths, and a SQLite journal with a
  leftover write-ahead log (SQLite folds it in when the handle closes) were not exercised.
- **An interrupted copy** is proved on both ends in the engine (`run.pg.test.ts`, `run.test.ts`) and not through a process: nothing can
  stop a process at the right moment without a hook in the product.
- `--clean` mends a text to a form that can collide with another row under a unique index (two tag names that differ only by a NUL);
  the load then fails with a unique violation naming the table and columns, and (review R3 N1) the cells `--clean` mended in that
  table, by row and column and never by value, with the way on. It is not a preflight: the 13 unique indexes (partial ones too) would each
  have to be re-implemented over the mended values for a failure that the database reports exactly.
- The check "every attachment file exists" is by name and path, not by size or content; `export` does not run it.
- The default for legacy rows is the owner's decision.

## After review R3 (2026-12-12, T4-C1)
`docs/handoffs/m11-notes/review-t4-R3.md` found two blockers, one should-fix and six nits; what changed, with the test that fails when it is
reverted, is in `docs/handoffs/m11-notes/t4-C1.md` ("After review R3"):
- **B1** `--resume` with `--via` reuses a dump only after comparing it with the source as it is now, and a load through a dump is verified
  against the source read again as well as against the dump (decisions 6 and 7). **B2** a PostgreSQL source is read in one `REPEATABLE READ READ ONLY`
  snapshot by export, migrate and verify (decision 5). **B3** `backup decrypt` says both ways to restore; `migrate --via` says its dump is plain
  text, on the progress line and in the notes (decision 7).
- **S1** (ADR-0152 area) `backup verify --restore-to` a database that holds data says it is no scratch database, on both archive kinds; **R4 S3**
  its PostgreSQL login follows the server's TLS rules (ADR-0153 decision 2).
- **N1** the late unique failure after `--clean` names the mended cells; **N2** the lost-lock message advises `--resume` only where a run resumes;
  **N3** `db import --to postgres --dry-run` wants `--data-dir` as the real run does, before the database is opened; **N4** `export` refuses a
  folder with the PostgreSQL marker and `verify` notes it (the coordinator asked for a refusal on both: a verify only reads, and a comparison of
  an old copy with the database that replaced it is a use, so it is a note); **N5** the `--from` and `--to` help says a URL password shows in
  the process list; **N6** the verdict of `--restore-to` says the kept scratch has no search index.

## Evidence
`apps/server/src/dbtool/run.test.ts` (SQLite folders and dumps, 18 tests), `run.pg.test.ts` (PostgreSQL 19, in the `server-pg` project: 14),
`clean.test.ts`, and `packages/cli/src/db.test.ts` (real processes: 13 on SQLite, 10 more with `SESHATLAS_TEST_DATABASE_URL`, the standing
round trip SQLite -> dump -> PostgreSQL -> dump -> SQLite by export and import and again by migrate and back, 40 tables of 3 rows, every
checksum equal). Mutations: no backup, and no lock, each fail the first PostgreSQL test. Commands: `docs/handoffs/m11-notes/t4-C1.md`.
