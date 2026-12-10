# Review T4-R3: moving and saving a diary (dbtool, `seshatctl db`, backup; tracks C1, C2)

Opus, read-only, 2026-12-11. Reviewed the committed state at **7c08b082** (HEAD was 274aae1a when this was written; `git diff 7c08b082..HEAD` is empty for every
R3 path, and the working tree had no uncommitted edit in them). Proofs: one throwaway test, `apps/server/src/zz-r3-dbtool.test.ts` in the `server-pg` project
(shared container, prefix `m11r3_`, every database dropped, file deleted), plus real `seshatctl` processes. Steps are given so that each can be run again.

## Blocker
**B1. `db migrate --via <dir> --resume` loads whatever dump is in `<dir>` and calls it verified.** `run.ts:314` lets a folder with a `manifest.json` through,
`run.ts:412-417` reuses that dump after checking it only against itself, `copy.ts:197-204` starts a fresh load when the target has no progress table, and the final
verify (`run.ts:564` -> `importDump`) compares the target with the dump, never with the live source. The tool leads the person there: `INTERRUPTED` (`copy.ts:70`)
says "run again with --resume"; the only sign of reuse is one stderr line, while stdout ends "verify: the target holds the same data", exit 0.
- Forward, ran: `fillFolder(a,3)`; `dbExport(a, D)`; then in `a/db.sqlite` `UPDATE readings SET question=...` and `DELETE` one `context_snapshots` row; then
  `dbMigrate(a, <fresh pg>, {via: D, mode: 'resume'})` -> `ok: true`. `dbVerify(a, pg)` afterwards: `readings 3 3 7b9ce8b9f6d9 487faa638b3f MISMATCH`,
  `context_snapshots 2 3 ... MISMATCH`. The new archive in `a/backups` holds the newer data; the move reports success with a stale target (silent change on a move).
- Reverse, ran: diary moved to PostgreSQL, `dbExport(pg, D)`, one `context_snapshots` row deleted on PostgreSQL (a purge stands for it), `dbMigrate(pg, b, {via: D,
  mode: 'resume'})` -> `ok: true`, note "the PostgreSQL database was not changed"; PostgreSQL 2 rows, SQLite 3: the deleted row is back (the purge promise).
- Makes false: matrix section 6 (line 159, "the verify (every table read from both ends again)") and the `migrate` help (`db.ts:184`, "the copy is verified").
- Fix: on reuse, compare the dump with the live source before the backup and refuse on any difference ("use --restart with a new --via folder"); and let migrate's
  final verify read the live source whenever the source is a database.

**B2. A PostgreSQL source is not read in one snapshot (`db export`, `db migrate --from postgres --via`).** `dumpTo` (`run.ts:419`) runs `exportDump` outside any
transaction; the per-table recount only sees a row count change in the table being read. The one-server lock keeps servers off, but not the commands the matrix
calls safe beside a server (`users disable|enable|reset`, `mcp token`), which take no such lock. Ran: 20 rows per table, a `say` hook deletes one
`context_snapshots` row (first table in order) through another connection as soon as that table is reported; `dbExport` -> ok, `dbVerify(dump, pg)` ->
`context_snapshots 20 19 MISMATCH`; the same through `dbMigrate(pg, b, {via})` -> ok, "verify: the target holds the same data", PostgreSQL 19 rows, SQLite 20.
Concrete harm (reasoned): `users disable` sets `oauth_tokens.revoked_ms` and clears `settings.ics_feed_id` (`people/revoke.ts:18-34`); a value change in a table
already exported is never seen, so the move brings revoked tokens back. Fix: for a pg source run `exportDump` inside `db.tx(fn, { readOnly: true })`, exactly as
`backup.ts:113-127` does.

**B3. Help text and docs that the code does not make true** (one finding, doc/help only).
- `seshatctl backup decrypt`: description "(restore: extract the result)" (`data.ts:159`) and "extract it into an empty data directory to restore" (`data.ts:171`).
  For a PostgreSQL archive that restores no database (it yields `dump/`; the restore is `db import`, m11-backup.md). Fix: say both ways, or point at m11-backup.md.
- `m11-cli-matrix.md`: line 11 ("every command that exists works, except `backup` (refused ...)"), line 59 ("every archive so far is a SQLite one"), line 70 (PostgreSQL cell
  "refused"), line 105 (the `backup` refusal row), lines 133-135 (the nightly backup "is recorded as failed"); no `backup verify` row; line 37's folder-rule exceptions
  lack `backup verify`. The replacement rows are drafted in `t4-C2.md`; nobody applied them.
- ADR-0151 decision 7 (line 54): "the output says to keep it as private as the diary": only `db export` says it (`run.ts:627-629`), not `migrate --via`, whose
  dump is the plaintext backup even when an age recipient is configured.

## Should-fix
**S1. `backup verify --restore-to <the live database>` is refused, but the refusal advises emptying it.** Ran: restore of a real archive into the database the
diary had just been moved to -> `failed`, users count unchanged, problem "...NOT_EMPTY: the target holds a finished copy ... to copy again use an empty database
(empty it by hand)" (`copy.ts:159-162`, reached from `scratch.ts:85`). This is the one guard between a typo and a diary. Fix: `restoreInto` rewrites `NOT_EMPTY` to
"--restore-to needs an empty scratch database; this one holds data (is it the live one?)".

## Nits
- N1 `--clean` making two `users.username_key` equal (`'r3marker'||char(0)` and `'r3marker'`), ran: `--dry-run` -> ok, no failed check; the real run writes the backup,
  loads 4 tables, then `LOAD: loading users failed after 0 rows: unique 23505 on users (username_key)` (no value, source hash unchanged), leaving a `copying` target
  that needs `--restart`. Fix: with `--clean`, check the unique indexes over mended cells in the preflight, or say the collision comes from a mended cell.
- N2 `lostLock` (`run.ts:455-462`) tells `db export` and `db verify` to "run this again with --resume", an option they do not have.
- N3 `db import --to postgres --dry-run` without `--data-dir` answers ok; the real run refuses (`run.ts:668-676`, the check comes after the dry-run return).
- N4 `db export|verify --from <folder>` skip the marker check (`run.ts:614`, no `folder`): a folder a server ran on PostgreSQL exports its old journal without a word.
- N5 The `--from`/`--to` help (`db.ts:30-31`) does not warn that a URL password shows in the process list (the `--restore-to` help does).
- N6 A kept `--restore-to` SQLite file looks like a restored diary but has an empty search index; the verdict does not say so (ADR-0152 open point does).

## Answers to the six questions
1. Loss and silent change: B1, B2. Otherwise held: rows by name, keys in byte order, values unparsed, `seq` set by `setval` and checked by verify's identity check
   (`seq` is only the search key: `git grep '\.seq\b'`), timestamps copied as stored. Backup first: no flag skips it (`run.ts:545-551`; reverse needs `--via`, refused
   before any connection). Non-empty target: refused before any write (engine tests, and S1 run). Target = live database: PostgreSQL refused by the lock or the empty
   check, SQLite by the exclusive lock or the empty check (reasoned, plus the existing tests). Two runs at once: second refused by the one-server lock or the SQLite
   exclusive lock (reasoned); a NEW SQLite target has no lock until `create()` opens it, so a server started on that folder meanwhile fails the load or the verify
   (reasoned, not silent). Interrupted copy: engine tests only (`dieAtProgress`), not through a process. Verify does read both sides in full (digests of both, plus
   each database's own `count(*)`), except that on a `--via` run "both sides" are the dump and the target (B1).
2. Legacy rows: refused by table, ordinal and opaque key, never a value (`run.test.ts:262`, `clean.test.ts:145`, ran green); `--clean` mends only non-key text or JSON
   (`format.ts:192`), the source is never written (ran: `db.sqlite` sha256 equal after a failed `--clean` run), the report holds no value; a unique collision is
   refused, value-free, but late (N1).
3. Search tables: not in the Drizzle schema, excluded by `DERIVED`, absent from both dumps; rebuilt by `rebuildSearch` (one `// scope:` per whole-database read, by
   design) which indexes only `accepted` and non-deleted interpretations (`readings/store.ts:248-253`) and drops orphans. A purged reading comes back through B1 and B2,
   not through the search tables.
4. Backup on PostgreSQL: `tx(.., {readOnly: true})` is `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY` (`db/pg.ts:176`); manifest with bytes and sha256 from the
   streamed bytes, last member; exit codes 0/1/2; the age variant; `--restore-to` to a new SQLite file or an empty database. Ran `src/backup/verify.test.ts` and
   `run.pg.test.ts` on PostgreSQL: 19 passed. Live database: refused, nothing written (S1). Password: `--restore-to` without a password plus `PGPASSWORD` works (ran).
   Modes: archive 0600 `wx`; `tmp/backup-<id>` 0700, files 0600; dump 0700/0600; verify's temp folder `mkdtemp` 0700, members `wx` 0600; CLI umask 077.
5. Secrets: ran `seshatctl db verify --from <url>` with an unparsable URL, a closed port, `sslmode=bogus` and a wrong password: exit 2 each, the password in no line
   (messages name the setting or `host:port, database`). `labelOf` never prints user or password; no child process is spawned; manifests hold no URL.
6. SQLite `backup`: 69 passed, 3 skipped (`--project server src/backup src/jobs`). The one change is additive and decided (ADR-0152 d3): a last member
   `backup-manifest.json`, `files` +1 in the result and the `backup written` log line; the documented SQLite restore (extract into the data folder) still works, the
   manifest file lies there harmlessly. The tar writer is unchanged except the hashing. Help and docs: B3.

## Checked and sound
`jobs/run.ts`: a failed audit write can no longer hide `BACKUP_FAILED`. `readTar`: regular files only, header checksums, end block required, reads to the end;
`verify` writes only allow-listed database members. PostgreSQL message mapping keeps column names, never the `Key (...)=(...)` values (`db/pg.ts:61-69`).
A server's boot always writes `packs` rows (`installBuiltins`), so a live database is never row-empty for the empty check (reasoned).

## Not checked
A process killed mid-copy; Windows; TLS to a remote server; diaries beyond a few thousand rows; the Docker image; `deploy/docker-compose.postgres.yml` lines 31-37
and `docs/DEPLOY.md` (stale backup wording, outside R3's paths, listed by C2); P10 of the rebuild beyond the interpretation filter (R1's area).
