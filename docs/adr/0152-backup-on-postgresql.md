# ADR-0152: Backups on PostgreSQL: the dump of one read-only snapshot, a manifest of every member, and `seshatctl backup verify`

Status: accepted, 2026-12-10, built and proved 2026-12-11 (M11 Tier 4, track C2): the archive and `backup verify` on SQLite and on PostgreSQL 19, the CLI as real
processes on both; see `docs/handoffs/m11-backup.md` for the evidence and `docs/handoffs/m11-notes/t4-C2.md` for the commits. The code is `apps/server/src/backup/`. Plan: `docs/ideas/m11-postgres.md`
question 6 (default taken: the portable dump plus the files, no `pg_dump`). Builds on ADR-0145 (the dump), ADR-0138 and ADR-0149 (the facade and
`tx(fn, { readOnly: true })`), ADR-0025 (age).

## Context
`VACUUM INTO` is SQLite's. On PostgreSQL `db.backupTo()` refuses, so from M11.1 until now the nightly job recorded `backup.failed` every night
and `seshatctl backup` stopped with "backupTo() is SQLite only". The image has no `pg_dump`, and a `pg_dump` file would not restore into SQLite. A backup that nobody has read back is a hope: nothing so far could say that an archive on disk is
whole, short of extracting it.

## Decisions
1. **One archive format on both backends**: tar, then gzip (default), then age when `SESHATLAS_BACKUP_AGE_RECIPIENT(_FILE)` holds recipients
   (ADR-0025, unchanged: the server holds only public keys; there is no `--encrypt` flag, the recipient is the switch). The attachments, thumbs and
   packs are members as before. The database member is `db.sqlite` (a `VACUUM INTO` snapshot) on SQLite, and on PostgreSQL the `dump/` folder of
   ADR-0145: `dump/manifest.json` and one `dump/<table>.ndjson` per table. The name of the archive and the retention (`pruneBackups`) do not change.
2. **The PostgreSQL dump is the dbtool export of ONE read-only transaction.** `backup()` runs `exportDump` inside `db.tx(fn, { readOnly: true })`,
   which is `REPEATABLE READ READ ONLY`: every table, and the count each table is checked against, comes from the snapshot taken at the first
   statement, whatever other processes commit meanwhile. Without it the export fails by itself (the library counts each table again after it wrote
   it: "holds 12 rows but the export wrote 11"), so the transaction is what makes a backup of a live database possible at all. Sessions are kept
   (`keepSessions: true`), as the SQLite snapshot keeps them; the derived search tables are not dumped (ADR-0145 decision 4) and are rebuilt by
   whoever imports the dump. Cost: the transaction holds this process's database gate for its length (ADR-0138), so the server's own statements
   wait while the nightly job dumps; a `seshatctl backup` from another process neither waits for the server nor makes it wait (MVCC).
3. **A manifest, the last member of every archive**: `backup-manifest.json` (format `seshatlas-backup`, version 1): `backend` (`sqlite` or `pg`),
   `schema_hash` (ADR-0145), `tool_version`, `created_at`, the dump's tables with their row counts (PostgreSQL), and every other member with its
   `bytes` and `sha256`. The hashes are taken from the very bytes that stream into the tar, not by reading the files again, and the manifest comes
   last because it can only be written once the others have been counted (`tarStream` takes the members as an async generator and tells the
   caller about each one when it is out). It lists everything but itself.
4. **What restores into what.** A PostgreSQL archive's `dump/` is a dbtool dump: it imports (`importDump`) into PostgreSQL and into SQLite, and only
   into a database at the schema hash it was made at (the dump says so; a newer build refuses it, so restore with the build that made it, then
   upgrade). A SQLite archive's `db.sqlite` is a database file: SQLite opens it (and migrates it forward), and dbtool `copy` loads it into
   PostgreSQL. Restoring by hand is `docs/handoffs/m11-backup.md`.
5. **`seshatctl backup verify <file> [--identity <key>] [--restore-to <scratch>]`** reads the archive the way a restore would and extracts nothing
   into the data folder. It decrypts (the identity is the one `backup decrypt` takes), takes the gzip layer off by its two magic bytes (not by the
   file name), and walks the tar: size and sha256 of every member against the manifest, no member missing, extra or repeated, no unsafe name (an
   absolute path or one that climbs out with `..`), the manifest's backend against the members present, every table's file present. A cut or
   damaged gzip or tar is a problem, not a crash; an age file that cannot be decrypted (a wrong key, a changed byte) is an error with its reason.
   An archive from before manifests (SQLite) is read and given a warning, because nothing records what it should hold; a PostgreSQL archive
   without one is a problem (every one has it). A schema hash other than this build's is a warning. **Exit codes**, as the CLI matrix has them:
   `0` whole, `1` whole with warnings only, `2` a problem or an error.
6. **`--restore-to`: the proof that it restores.** Only with it are the database members written to disk (a 0700 temp folder, allow-listed names
   only: `db.sqlite`, `dump/manifest.json`, `dump/<table>.ndjson`), after every other check passed; nothing is loaded from an archive that has a
   problem. The scratch is a new SQLite file (it must not exist; it is built in the temp folder and moved to its name only when the copy
   verified) or the `postgres://` URL of a database the operator names (one with no table is migrated first; one with the schema and no rows
   is used as it is). The load is dbtool's (`importDump`, or `copy` from the snapshot), followed by its `verify`, and the verify table is part
   of the verdict. A target that holds data is refused before anything is written (`NOT_EMPTY`, the library's own check; `restoreInto` rewrites its message, which advises emptying the database by hand, to "--restore-to needs an empty scratch database; this one holds data (is it the live one?)", review R3 S1), a finished copy of the
   same archive is verified again and written to no more, and a URL that does not parse is refused without being echoed (it holds a password).
   The scratch URL is read as `db import --to` reads one (`endpointOf`: ADR-0153 decision 2, the server's TLS rules, review R4 S3), not as a bare connection string. The scratch is never the live database: the operator gives it, and the empty check is what stands between a typing mistake and a diary.
   `backup/scratch.ts` opens the two kinds of throwaway database itself, with two `// db-access-ok:` escapes (D6) that say why; swap it for the
   dbtool opener if that package ever exposes one.
7. **The tar reader is as strict as the writer is small.** Regular files only (a link, a device or a GNU long name is refused), PAX `path` and `size`
   understood, the checksum of every header checked, the end blocks required, and the whole source read to its end so that the gzip and age
   trailers are checked too. An archive that ends early is `TarError` ("it was cut short"), never a short read.
8. **A failed backup leaves nothing.** The snapshot or dump is written to `<data>/tmp/backup-<id>/` (0700, files 0600) and removed in `finally`,
   with the partial archive; a recipient that cannot be used (both backends) or a read of the dump that fails (PostgreSQL) ends the run with no
   plaintext and no half archive behind, as the tests show.

## Consequences
- The nightly job, the manual run (`POST /api/backups/run`) and `seshatctl backup` work on PostgreSQL: they call `backup()`, and `jobs/` changed in one place
  only. A run that fails still ends as `backup.failed` with the error text the job already shortens and scrubs, and since the database may be the reason it failed
  (an outage), the write of that audit row can no longer replace `BACKUP_FAILED` with its own error (H2's finding, `jobs/run.ts`).
- While a backup runs there is a plaintext copy of the diary in `<data>/tmp/backup-<id>/`, as there was a plaintext snapshot before. A process
  that is killed in that window leaves the folder behind; delete leftover `tmp/backup-*` folders after a crash.
- A PostgreSQL archive is about the size of the dump, not of the database files, and carries no indexes: the restore builds them.
- `backup verify` prints counts, table names, member names and the path of the file it was given, never a value of the diary, a key or a URL.

## Open points
- A restore is by hand: decrypt, extract, copy the files into the data folder, `seshatctl db import <folder>/dump --data-dir <data> --keep-sessions` (ADR-0151; exercised by
  `packages/cli/src/backup.test.ts`); a `seshatctl restore` that does the lot is not built.
- `--restore-to` proves the data; the scratch has no search index (the derived tables are not dumped), which `db import` rebuilds.
- Not measured beyond the 92,061 rows of ADR-0145 (an export of them took about a second); a diary of millions of rows is untested.
- The gate: a nightly dump inside the server makes its other statements wait for the length of the dump. If that ever shows, run
  `seshatctl backup` from cron instead, which does not.
