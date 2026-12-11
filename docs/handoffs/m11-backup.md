# M11 backup: the dump of one read-only snapshot on PostgreSQL, a manifest of every archive, and `seshatctl backup verify`

Status: DONE 2026-12-11 (Tier 4, track C2). Decision record: [ADR-0152](../adr/0152-backup-on-postgresql.md). Commits, found-and-not-fixed, what was not
checked: [m11-notes/t4-C2.md](m11-notes/t4-C2.md). Index of M11: [m11-status.md](m11-status.md). Code: `apps/server/src/backup/`,
`packages/cli/src/data.ts`.

**Amended 2026-12-12 (T4-DOCS), checked at HEAD of `m11-t4`.** Since the status above: reviews R3 and R4 changed `backup verify --restore-to` (a database that holds data is refused with a
message that does not advise emptying it; the URL follows the server's TLS rules; the live deployment's passwords are never used for the scratch; the verdict says a kept
scratch has no search index), all described below; the booted Docker image took a backup on PostgreSQL 19 (`scripts/docker-pg-smoke.mjs`, `m11-notes/t4-V1.md`); and the guide
`docs/POSTGRES.md` ("Backups") is the operator's version of this file. The counts under "Evidence" are those of 2026-12-11 and were not re-run for this note.

Before this, on PostgreSQL the nightly backup recorded `backup.failed` every night and `seshatctl backup` stopped with "backupTo() is SQLite only".
Now a backup is the same archive on both backends, and `seshatctl backup verify` says whether one on disk is whole and, on request, that it restores.

## What exists

| File | What |
|---|---|
| `backup/backup.ts` | `backup(app, dest, { gzip, recipients })`: the database part (SQLite: `VACUUM INTO` snapshot; PostgreSQL: `exportDump` inside `db.tx(fn, { readOnly: true })`), the attachments, thumbs and packs, then `backup-manifest.json` last; gzip; age. `listBackups`, `pruneBackups` as before. The plaintext snapshot or dump lives in `<data>/tmp/backup-<id>/` (0700) until `finally` removes it |
| `backup/manifest.ts` | the manifest's zod schema: `format: "seshatlas-backup"`, `format_version: 1`, `tool_version`, `created_at`, `backend`, `schema_hash`, `tables` (name, rows; PostgreSQL), `files` (path, bytes, sha256) |
| `backup/tar.ts` | the writer (ustar, PAX for long and non-ASCII names, a member from a file or from bytes, a callback with the size and sha256 of each member as it streams out) and `readTar` (regular files only, checksums, PAX, end blocks required, reads to the end) |
| `backup/age.ts` | `decryptedStream` and `isAgeFile` next to `decryptBackup` (which now uses the stream) and the recipients parser |
| `backup/verify.ts` | `verifyBackup(file, { identity, restoreTo })`, `renderVerdict`; exported by `lib.ts` for the CLI |
| `backup/scratch.ts` | `--restore-to`: `parseScratch`, `restoreInto` (a new SQLite file, or an empty PostgreSQL database). Opens the scratch database itself, with two `// db-access-ok:` escapes: dbtool exposes no neutral opener (`endpoints.ts` only parses, `sqlite-file.ts` is a read-only source). Swap it for one if dbtool ever has it |
| `packages/cli/src/data.ts` | `backup` (description now true for both backends) and `backup verify <file> [--identity <key>] [--restore-to <scratch>]` |
| `jobs/run.ts` | `runBackup` is unchanged except that the audit row of a failed backup can no longer hide `BACKUP_FAILED` (H2's finding: in an outage the audit threw and the caller saw a bare 503) |
| tests | `tar.test.ts` (12), `verify.test.ts` (12), the older `backup.test.ts` (2) and `age.test.ts` (7), `packages/cli/src/backup.test.ts` (3, real processes), and one replaced test in `packages/cli/src/postgres.test.ts` |

## What an archive holds, and what it does not

`seshatlas-backup-<UTC stamp>.tar[.gz][.age]`, mode 0600. Members: the database part, `attachments/`, `thumbs/`, `packs/` (every installed pack, whatever its
`export_policy`, SPEC section 14.2), and `backup-manifest.json`, the last one.

| | SQLite archive | PostgreSQL archive |
|---|---|---|
| database | `db.sqlite` (a `VACUUM INTO` snapshot, sessions included) | `dump/manifest.json` and `dump/<table>.ndjson`, one per table (ADR-0145), sessions included; read in one `REPEATABLE READ READ ONLY` transaction |
| not in it | the session secret (it is in the environment in production), `mirror/`, `cache/`, `tmp/`, `glyph-sets/` | the same, and the derived search tables (`readings_search`, `entities_search`; the import rebuilds them), roles, grants and extensions of the database (the migrations create what the app needs; the person creates the database: UTF8, builtin `C.UTF-8`) |
| restores into | SQLite (open it), PostgreSQL (`seshatctl db migrate`) | PostgreSQL and SQLite (`seshatctl db import`), only at the schema this dump was made at |

Everything in the diary is in it in the clear, passphrase hashes and token hashes included, unless it is encrypted: set `SESHATLAS_BACKUP_AGE_RECIPIENT`
(or `_FILE`) to one or more public keys and every archive is age-encrypted to them (there is no `--encrypt` flag; the setting is the switch).

## Making one

- The server's nightly job and `POST /api/backups/run` (Settings, Backups) call `backup()`; nothing about them changed, and they work on PostgreSQL. While the
  dump runs, this process's other statements wait for the database gate (ADR-0138): a diary of 92,061 rows exported in about a second (T3-L4's measurement), a
  small one in milliseconds.
- `seshatctl backup [dest] [--data-dir <dir>] [--no-gzip]` from a second process (cron, by hand) is safe beside a running server (`m11-cli-matrix.md`); on PostgreSQL its
  read-only snapshot blocks no writer, and the server's own gate is not in its way (the consistency proof below has the other process commit while it reads). On PostgreSQL the
  data folder is the one with the `.storage-backend` marker and the environment names the database.
- While a backup runs the diary exists in the clear in `<data>/tmp/backup-<id>/`. After a crash in that window, delete leftover `tmp/backup-*` folders.

## Checking one: `seshatctl backup verify <file>`

```
seshatctl backup verify seshatlas-backup-20261210T033000Z.tar.gz
seshatctl backup verify seshatlas-backup-20261210T033000Z.tar.gz.age --identity ~/age-key.txt
seshatctl backup verify <file> --restore-to /tmp/scratch.sqlite
seshatctl backup verify <file> --restore-to postgres://role@host/a_scratch_database      # PGPASSWORD supplies the password
```

It reads the archive once, without extracting anything into the data folder: decrypt (the identity file is the one `backup decrypt` takes), take the gzip layer off
by its magic bytes, walk the tar, and compare every member's size and sha256 with the manifest. It reports a member that is missing, extra, repeated, changed or
named unsafely (an absolute path, or `..`), a table whose dump file is absent, a manifest whose backend does not match the members, a gzip or tar layer that is cut or
damaged. An archive from before manifests is read and given a warning (nothing records what it should hold); a PostgreSQL archive without a manifest is a problem.
A schema hash other than this build's is a warning.

**Exit codes:** 0 whole; 1 whole with warnings only; 2 a problem in the archive, or an error (no such file, no identity, a wrong key, a damaged age file, a scratch that is
refused). Output: the path, the manifest's line, member counts by area, `warning:` and `problem:` lines, and `verdict: ok`, `verdict: ok, with warnings` or
`verdict: FAILED`. It prints counts, table names and member names, never a value of the diary, a key or a URL.

**`--restore-to`** is the proof that the backup restores. It runs only when the archive has no problem, extracts only the database members (to a 0700 temp folder, gone
afterwards), loads them through dbtool into the scratch, and runs the dbtool verify; the verify table is part of the output. The scratch is:
- a new SQLite file: it must not exist, it is moved into place only when the copy verified, so a failed restore leaves no file;
- the URL of a PostgreSQL database that is **not the live one**: with no table it is migrated first; with the schema and no rows it is used as it is; with rows it is
  refused (`NOT_EMPTY`: "needs an empty scratch database; this one holds data (is it the live one?)") before anything is written; a database that holds a finished copy of the same archive is verified again and not written to. The URL is read like every other database setting (`db import --to` reads one the same way, review R4 S3): TLS is
  `SESHATLAS_DATABASE_SSL` (a host that is not this machine is verified unless it says `off`; a server with no TLS is refused, naming the setting; no `sslmode` in the URL), the CA file
  is the same setting, and the live deployment's logins in the environment (`SESHATLAS_DATABASE_MIGRATE_URL`, `SESHATLAS_DATABASE_PASSWORD`) are ignored: the scratch's password is the URL's, or
  `PGPASSWORD`'s. A password in the URL shows in the process list: leave it out and set `PGPASSWORD`. A live `SESHATLAS_DATABASE_CA_FILE` with no `SESHATLAS_DATABASE_SSL` refuses a loopback scratch
  (loopback defaults to `off`, and a CA file goes only with `verify-full`), as `db import --to` would: it is loud and names the setting.
The scratch holds no search index (the derived tables are not dumped); it is a proof, not a restore. Drop a scratch PostgreSQL database when done.

## Restoring by hand

Stop the server first. Decrypt if the file ends in `.age` (`seshatctl backup decrypt <file> --identity <key>`), then check it (`backup verify`, with `--restore-to` if you
want the rehearsal). Extract into an empty folder `R` (`tar -xzf <archive> -C R`); `backup-manifest.json` says `backend`, `tool_version` and `schema_hash`.

- **SQLite archive, to SQLite** (as before): extract into the empty data folder `D` and start the server on it. `backup-manifest.json` in `D` is harmless.
- **PostgreSQL archive, to PostgreSQL**: the build must be the one that made the dump, or one with the same schema hash (the import refuses any other; restore with the
  old build, then upgrade). Create an empty database (UTF8, builtin `C.UTF-8`; ADR-0148 says what the boot checks), copy `R/attachments`, `R/thumbs` and `R/packs` into the
  data folder `D`, then `SESHATLAS_DATABASE_URL=postgres://... seshatctl db import R/dump --data-dir D --keep-sessions` (`--keep-sessions` brings the logins back; without it
  everyone logs in again). It loads the dump, rebuilds the search index and verifies. Start the server on `D` and the database. With the roles of `docs/POSTGRES.md`, give the
  environment the migration login too (`SESHATLAS_DATABASE_MIGRATE_URL(_FILE)`): the import makes the tables with it, and the runtime role may not. This path is exercised end to end by
  `packages/cli/src/backup.test.ts`.
- **PostgreSQL archive, to SQLite**: copy the files into a new `D`, then `seshatctl db import R/dump --to sqlite --data-dir D --keep-sessions` (ADR-0151). Not run by hand
  here; `backup verify --restore-to <new file>` is the same load into a scratch file.
- **SQLite archive, to PostgreSQL**: extract into `D` as the first case, then `seshatctl db migrate --from sqlite --to postgres --data-dir D` (ADR-0151, `m11-dbtool.md`).
  `backup verify --restore-to <PostgreSQL URL>` is the same load into a scratch database.

## Evidence (2026-12-11, one worker, the shared container `seshatlas-pg-test`, prefix `m11c2_`; scratch databases dropped, none left)

- SQLite project, `src/backup` and `src/jobs`: 12 files, 69 passed, 3 skipped (the three that need PostgreSQL). With `SESHATLAS_TEST_DATABASE_URL`: `verify.test.ts` 10 passed, 2
  skipped (a SQLite archive restored into an empty, a bare and a prepared PostgreSQL database; a database that holds data refused and left as it was; a bad URL refused without being echoed).
- `server-pg` project, `src/backup`: `verify.test.ts` 12 passed (the other backup test files are `sqlite-only:`: they open `db.sqlite` or test the tar format, which has no database).
- The consistency proof (`verify.test.ts`, "holds what was committed before it began"): another process (its own gate and pool) commits a pair of rows, one in `tombstones` and one in
  `audit_events`, after every read the dump makes; the dump runs in one transaction that is read-only (`probeTx`: opened once with `readOnly: true`, a write on it refused as `TX_READ_ONLY`);
  more than ten pairs landed while it read and are in the live diary afterwards; the archive holds exactly the counts from before it began. Red when the transaction is removed (the export stops with
  "tombstones holds 12 rows but the export wrote 11") and red when it is a transaction that is not `readOnly` (the same failure).
- Corruption: a changed byte in a member (same size, and another size), a member removed, added or repeated, a `..` name, a flipped byte in the gzip layer, a cut gzip, text that is not an archive, an
  encrypted archive with no identity, a wrong identity and a flipped byte of the ciphertext: each refused and, for those that are about the content, naming the member; nothing is loaded from a refused archive.
- A backup that fails (an unusable recipient on both backends; a read of the dump that fails on PostgreSQL) leaves nothing in `tmp/` and no file in the folder. A failure that its own audit row cannot be written
  for is still `BACKUP_FAILED` (red without the change in `jobs/run.ts`).
- The nightly job (`runBackup('schedule')`) and its manual twin (`POST /api/backups/run`) write archives that verify, 0600, with `backup.created` rows for `system` and `user`: portable, run on both backends.
- CLI (real processes, `packages/cli/src/backup.test.ts`, `postgres.test.ts`, `data.test.ts`): 14 passed (3 + 4 + 7). Exit codes 0, 1 and 2 are each shown; a connection password never appears in any output, including after
  a wrong password; the hand restore of a PostgreSQL archive with `db import` brings back the rows and the sessions.
- Typecheck of `apps/server` and `packages/cli`: clean. Biome clean on the changed files. The five repo guards ok (db-access with 18 escapes, async misuse, SQL portability, no randomness, user scope).

## Not checked

The archive of a diary much larger than 92,061 rows, or with gigabytes of attachments (time, memory, the plaintext in `tmp/`); a backup taken inside the booted Docker image on PostgreSQL (the image and `scripts/docker-pg-smoke.mjs`
were not run; **since then run by V1, 2026-12-12**: a `POST /api/backups/run` in the image, the archive copied out and read with the host `tar`, every size and sha256 recomputed, 41 tables in the dump. Still not run in the image: an
encrypted backup, the nightly schedule, `seshatctl backup` and a restore of that archive); `seshatctl db migrate` and `db import --to sqlite` of an archive by hand (C1's commands; the same loads are proved through `--restore-to`); a restore with an older build's archive; a server-side sequence "backup
while the web app is busy" (the proof above is a second process).
