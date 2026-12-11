# M11.3 dbtool: the dump, the copy engine and verify (library of `seshatctl db`)

Status: DONE 2026-12-09 (stages 1 to 5); the independent review (Opus, 2026-12-10) found one blocker and two should-fix items, all fixed the
same day, and the export got its own count at the coordinator's request ("Review fixes" below). Stages 1 to 3 (SQLite at both ends) are on main (19fde12); stage 4 (the PostgreSQL ends)
and the rest of stage 5 (this file, ADR-0145 "Open points") were built by T3-L4 on branch `m11-t3` and proved against PostgreSQL 19:
36 tests, 13 mutations that each break at least one of them, and a database of 92,061 rows. Commits, decisions, the statement ledger and
what was found but not fixed: [m11-notes/t3-L4.md](m11-notes/t3-L4.md). Left: the CLI, the owner's item S2 (no gate runs the PostgreSQL tests),
and "What I did not verify" below. Decision record: [ADR-0145](../adr/0145-db-dump-format.md).
Brief: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/briefs/L-dbtool.md` (scratch, may be gone; ADR-0145 holds the design).
Index of M11: [m11-status.md](m11-status.md).

**2026-12-11 (T4-C1): the CLI is built** on this library: `seshatctl db export|import|verify|migrate` ([ADR-0151](../adr/0151-seshatctl-db-commands.md),
section "The CLI" below, notes [m11-notes/t4-C1.md](m11-notes/t4-C1.md)). The library gained `--clean` (a copy that mends what PostgreSQL refuses), a
SQLite source handle that is read alone and never migrated, the engine `run.ts`, and the rebuild of the search index by the app's own code.

**Amended 2026-12-12 (T4-DOCS), checked at HEAD of `m11-t4`.** The sentences of 2026-12-09 below are history. What no longer holds, or has moved:
- "Left: the CLI" (status, above): built, see the paragraph above and "The CLI" below. "The owner's item S2 (no gate runs the PostgreSQL tests)" (item 2 of "What remains"):
  `.github/workflows/ci.yml` now has the job `check-pg` (`pnpm test:pg`, the `server-pg` project, against a `postgres:19` container) and `e2e-pg`. Neither has run on GitHub
  (not verified; the owner's first push will show). `check-pg` runs `apps/server` only: the ten PostgreSQL process tests of `packages/cli/src/db.test.ts` need
  `SESHATLAS_TEST_DATABASE_URL` and are in no job.
- "Open points for the CLI agent", further down, is the brief as it stood before the CLI existed. The table above it says how each point was settled; the list is not
  what is still to do. Among them: the source is no longer opened by `openSqliteDb` (N11 is closed: `sqlite-file.ts` reads a bare handle that never migrates or
  writes the journal), a live source is refused and not "failed loudly" (N6, N10: an exclusive file lock on SQLite, the server's own advisory lock on PostgreSQL), and a
  PostgreSQL source or end is read in one `REPEATABLE READ READ ONLY` snapshot (review R3 B2), so a dump of a live database is of one moment.
- What `seshatctl db` prints and refuses after review R3, so that this file does not contradict it: `migrate --via ... --resume` reuses a dump only after comparing it with
  the source as it is now, and a load through a dump is also compared with the source read again (B1); `migrate --via` and `db export` say that the dump is plain text (B3);
  `db verify` of a dump against a database that has changed since reports a difference in the tables that changed, exit 1, and that is the truth (the dump is the database as it
  was when the dump began; a note is printed only for a SQLite folder that carries the PostgreSQL marker, N4); `db export` refuses such a folder (N4); a dry run of
  `db import --to postgres` asks for `--data-dir` as the real run does (N3). For `backup verify --restore-to`, see [m11-backup.md](m11-backup.md).
- Not verified here, as before: a diary of a real size through the commands (the library moved 92,061 rows; the CLI runs measured 8,000), and the tool's own connection over
  TLS to a remote server that offers it.

## What exists (`apps/server/src/dbtool/`; stages 1 to 3 committed in 19fde12, the PostgreSQL files in the T3-L4 commits)

| File | What |
|---|---|
| `columns.ts` | `TABLES`: neutral specs (name, kind, NOT NULL, pk position, identity, read key, parents) of every Drizzle table; `columnKind`, `tableSpecs` for either dialect module |
| `order.ts` | `copyOrder({ keepSessions })` parents first (cycle, self reference, reference to an uncopied table refused), `DERIVED`, `SESSIONS` |
| `format.ts` | value checks (`problemOf`, `decodeRow`, `decodeLine`: wrong type, NUL, lone surrogate, JSON that does not parse, JSON whose string or key holds an escaped NUL or lone surrogate (PostgreSQL's jsonb refuses it, T3-J), integer past 2^53, NaN, NULL, SQLite boolean), canonical line, manifest reader/validator, `DbToolError` and its codes |
| `checksum.ts` | `Digest`, `fileSha256`, `compareKeys` (UTF-8 byte order) |
| `schema-hash.ts` | `schemaHash`, `catalogLines` (live catalog), `assertSchema` |
| `source.ts` | `dbBatches` (keyset pagination, batch 500, key order checked, the PostgreSQL bigint fallback, a NULL key at a page end refused), `dumpBatches` (newline-only splitting, a line over 64 Mi characters refused), `batchSize`, `countRows` (the database's own `SELECT count(*)`), `digestOf` |
| `backend.ts` | the per-backend SQL: live catalog (PostgreSQL primary keys from `pg_catalog`, which every role can read), `hasTable`, identity sequences (`afterLoad`, `sequenceProblems`, which reads the sequence itself), `localeProblem` (builtin or libc C order, and UTF8). Imports `../db/schema.sqlite.js` and `../db/schema.pg.js` explicitly, never the switch |
| `fitness.ts` | `fitness` (data scan), `filledTables`, `preflight` (named checks, writes nothing) |
| `export.ts`, `import.ts` | `exportDump(db, dir, opts)` (counts each table itself before it writes the manifest), `importDump(dir, target, opts)`, `checkDump` |
| `copy.ts` | `copy(source, target, opts)`, `load` (the engine behind import too), `_seshatlas_migrate`, `resume`/`restart` (a finished copy is never emptied) |
| `verify.ts` | `verify(source, target, { tables, sampleCheck, sourceDb })` (both reads, and each database's own `SELECT count(*)`), `formatReport` |
| `fixtures-dbtool.ts` | test fixtures: `fillAllTables(db, rows, schemaModule, only)` (works for the SQLite and the PostgreSQL schema modules; `readings.mentions` is `[]`, the shape the app's rebuild parses), `readOnly(db)`, `dieAtProgress(db, n)`, `firstPageOnly(db)` (a source that answers only the first page of a keyset read: the review's mutation M1 as a fixture); T4-C1: `fillFolder(folder, rows, plant)` (a data folder with a filled journal and the files of its attachment rows), `realAttachments(db, folder)`, `rawHandle(file)` |
| `fixtures-pg.ts` | test fixtures for a PostgreSQL server: `pgScratch(adminUrl, prefix = 'm11l_')` (scratch databases `<prefix><pid>_<thread>_<n>` in six locale and encoding kinds, login roles, all dropped after), `pgUrl`, `rowAt`, `list`, `holdServerLock(url)` |
| `pg.roundtrip.test.ts`, `pg.copy.test.ts`, `pg.verify.test.ts` | the 36 PostgreSQL tests; skipped without `SESHATLAS_TEST_DATABASE_URL`, never read `SESHATLAS_DATABASE_URL` |
| `index.ts` | the public API |
| `format.ts` (T4-C1 additions) | `CleanReport`, `mend`, `mendJsonEscapes` and `decodeRow(.., report, clean)`: with `--clean` a non-key text or JSON cell is mended on the copy side (`wellFormed`; JSON by rewriting escapes) and noted by table, row and column; codes `REINDEX ENDPOINT SERVER_RUNNING PREFLIGHT BACKUP` |
| `sqlite-file.ts` | `openSqliteSource(file)`: a bare better-sqlite3 handle, `query_only` and an exclusive lock, never migrated; `backupTo` (`VACUUM INTO`), `newestMigration`, `buildMigration` |
| `endpoints.ts` | `endpointOf`, `configFor`, `labelOf`: what `--from` and `--to` name (a data folder, `sqlite`, a URL, `postgres`, a dump), read by the server's own `loadConfig` |
| `reindex.ts` | `appRebuild(env, dataDir)`: the app's `rebuildSearch` over an app context on the target; refuses a target of the other backend |
| `run.ts` | the engine of the CLI: `dbMigrate`, `dbExport`, `dbImport`, `dbVerify` (ends, checks, backup first, order of the steps), `formatChecks`; exported by `lib.ts` |
| `run.test.ts`, `run.pg.test.ts` | the engine on SQLite folders and dumps (17), and on PostgreSQL 19 in the `server-pg` project (7) |
| `clean.test.ts` | `mend` against an oracle, and `--clean` at the library level |
| `packages/cli/src/db.ts`, `db.test.ts` | the commands (options, which backend the process loads, printing) and 21 tests as real processes |

API in one place (see ADR-0145 for the decisions): `exportDump`, `importDump`, `checkDump`, `copy`, `preflight`, `fitness`,
`verify`, `formatReport`, `copyOrder`, `schemaHash`, `dbSource`, `dumpSource`, `DbToolError` (codes `SCHEMA LOCALE INTEGRITY UNFIT
KEY_ORDER NOT_EMPTY INTERRUPTED EXISTS DUMP FORMAT_VERSION LOAD`), types `LoadOptions` (`keepSessions`, `batch`, `mode:
'resume' | 'restart'`, `onProgress`, `reindex(target)`, `sampleCheck(source, target)`), `Progress`, `VerifyReport`, `Manifest`.
A `batch` must be a positive integer and `verify` needs a non-empty `tables` (`RangeError`, not a report); `mode: 'restart'` never empties a
finished copy (`NOT_EMPTY`; ADR-0145 decision 12).

## Evidence on SQLite at both ends (stages 1 to 3; 2026-12-09)

49 focused tests in 6 files, all green (`columns`, `format`, `source`, `roundtrip`, `copy`, `verify`); 65 after the review fixes below. Mutation check: moving the
progress write out of the batch transaction makes "writes a batch and its progress row in one transaction" fail. A test found and
fixed a real bug: Node's `readline` splits a dump line at U+2028 and U+2029.
```
cd apps/server && corepack pnpm exec vitest run src/dbtool --reporter=verbose
corepack pnpm exec tsc --noEmit -p apps/server
corepack pnpm exec biome check apps/server/src/dbtool
node scripts/check-no-randomness.mjs; node scripts/check-sql-portability.mjs; node scripts/check-async-misuse.mjs; node scripts/check-db-access.mjs
```
Guards on `dbtool/` at 19fde12: async misuse ok (0 findings, 553 files); portability ok (adapter entry for `dbtool/backend.ts`
added to `scripts/sql-portability-baseline.json`: `fts-table`, `sqlite-internal`); db access 0 findings under `dbtool/`; the
randomness guard fails on `apps/server/src/db/backend.ts:21` (an exported `pick`, N1b's file, not dbtool).

## Evidence on PostgreSQL 19 (stage 4 and the rest of stage 5; 2026-12-09, T3-L4)

36 tests in 3 files (`pg.roundtrip.test.ts` 8, `pg.copy.test.ts` 18, `pg.verify.test.ts` 10): `describe.skipIf(!SESHATLAS_TEST_DATABASE_URL)`,
120 s timeouts, one scratch database per test (builtin `C.UTF-8`, UTF8, dropped after). With a server, `src/dbtool` runs 101 tests, all green
(65 SQLite + 36 PostgreSQL, 11 to 15 s on the shared server, 2026-12-10, after the review fixes); without one the 36 are skipped (65 passed, 5 s).
Before the review fixes it was 80 (49 + 31, 10 to 14 s), run on a container of its own and on the shared `seshatlas-pg-test`, and with
`SESHATLAS_DATABASE_URL` exported (no effect: dbtool never uses the backend switch); the review fixes ran on the shared server only.
```
cd apps/server
SESHATLAS_TEST_DATABASE_URL="$(node ../../scripts/pg.mjs url)" corepack pnpm exec vitest run --project server src/dbtool --reporter=verbose
```
That command runs the library's PostgreSQL files and skips, without a word, `run.pg.test.ts` (the CLI's engine, 14 tests): the process
backend of the `server` project is SQLite, and that file runs only under `vitest.pg.config.ts` (`--config vitest.pg.config.ts`, see "The CLI" below).
- Round trip: SQLite -> PostgreSQL -> SQLite, 41 tables of 5 rows in batches of 2 (every page after the first is the keyset `WHERE (a, b) > ($1, $2)`),
  the three exports have equal table checksums and schema hash; PostgreSQL filled by its own builders -> SQLite -> a second PostgreSQL and straight to a
  third; a dump into PostgreSQL and a PostgreSQL-made dump into SQLite; every nullable column NULL, empty text, integers at +-(2^53 - 1), 2^31 and 2^32 + 1,
  odd text, JSON bytes, a 200,000-character text, reals at both extremes; tag names in byte order (emoji, U+E000, U+FFFF, U+10000, `B`, `_`, `a`, `Z`,
  precomposed and combining e acute, empty) where byte order differs from JavaScript's `<`; an insert after the load takes id max + 1 on both identity columns;
  an empty database copies and starts its sequences at 1.
- Verify: a clean copy passes (the negative control); a changed value, a dropped row, an extra row, a changed source and a sequence set back with `setval(..., 1)`
  are each caught, in exactly the table touched; a schema changed under the copy; a bigint 9007199254740993 planted in a PostgreSQL source (named `users row 2`
  by `fitness`, `exportDump`, `copy` and `preflight`, no digit of it anywhere in the error, its `inspect`, stack or JSON) and in a target; fixed, resumed.
- Copy: killed after the 3rd progress write (`dieAtProgress`), then resumed through a new connection; stopped between batches and resumed; restart (also with
  other options) empties only what the run loaded and refuses stranger rows; a filled target is refused without creating the progress table; schema refusals
  name the column; a unique violation on resume prints `unique 23505 on tags (user_id, name)` and no value; a text no index can hold (below); a SELECT-only
  role as the source; a non-superuser database owner as the target; preflight in both directions; the locale and encoding refusals on real databases.
- Wall times (a Mac at a load average of 3 to 5, container `postgres:19`, default batch 500): 40 tables of 600 rows (24,000 rows copied): fill 0.5 s,
  SQLite -> PostgreSQL copy and verify 1.2 s, PostgreSQL -> SQLite 0.7 s, three exports 0.9 s. A database the app wrote through its own code (10,000 readings,
  27.8 s to seed, 92,061 rows in 40 tables): SQLite -> PostgreSQL copy and verify 4.5 s, PostgreSQL -> SQLite 3.2 s, three exports 2.6 s, all checksums equal.
  The process high-water mark moved from 1411 MB to 1440 MB, but that process also holds the whole test server: an upper-bound hint, not a memory proof.
- Mutations (each made the named tests fail; the code was put back): afterLoad a no-op (13), `localeProblem` always fine (1), `sequenceProblems` skipping
  PostgreSQL (1), verify re-reading the source instead of the target (3), no bigint fallback (2), keyset `>=` (6), keyset on the first key column only (1),
  a real nudged in the insert (7), `setval` without `is_called` (7), the catalog ignoring the storage type (1), the progress row written outside the batch
  transaction (1), primary keys from `information_schema` again (1), the encoding check removed (1). The skip path for an image without `en_US.utf8` was
  run too (the libc tests skip, none fail). These counts are of the three PostgreSQL files only: the review re-ran three of them over the whole folder
  and counted more failures (the source digest in verify 8, 3 PostgreSQL + 5 SQLite; keyset `>=` 20 of the 31 PostgreSQL tests then; the progress row
  outside the transaction 2, 1 + 1); every one was caught. Its own mutations: verify on row counts only (5 failures), restart without the stranger check
  (2), and M1, the source reader giving only its first page, which the tests caught but `report.ok` stayed true (fixed: S1 below).
- Statements that behaved differently from this document, or that it left open:
  - Primary keys from `information_schema.table_constraints` and `key_column_usage`: those views list only what the role owns or holds a non-SELECT privilege
    on, so a SELECT-only role saw tables without primary keys and was refused as "another schema". Fixed: `pg_catalog.pg_constraint` with `unnest(conkey) WITH
    ORDINALITY` and `pg_attribute`, readable by every role (test: a SELECT-only source copies, exports and preflights).
  - A database with `ENCODING 'SQL_ASCII'` and the builtin `C` locale passed `localeProblem`, and `fitness` found nothing. Fixed: the encoding must be UTF8 (`LOCALE`).
  - A text longer than about 2.7 KB that does not compress cannot be in a btree entry: PostgreSQL answers SQLSTATE 54000, SQLite indexes any size. The copy stops
    with `loading tags failed after N rows: other 54000 on tags` (no value; the failed batch is not in the target; `--restart` after shortening the source finishes).
    `fitness` does not look ahead for it; not fixed. The app caps a tag at 64 characters, so only a hand-edited database can hold such a value.
  - `CREATE DATABASE ... LOCALE 'en_US.utf8'` on an image without that locale answers 42809, not 22023 (the fixture skips on 42809 only).
  - As documented and now run: `datcollate` keeps the image's libc name under the builtin provider (the provider decides); the driver's `INT8_RANGE` for a bigint beyond
    2^53 and the text-cast re-read (`CAST(col AS text) AS "col__t"`); `LIMIT $1` and `(a, b) > ($1, $2)` parameter typing; `hasTable` without `to_regclass`;
    `setval(pg_get_serial_sequence(...), COALESCE(max, 1), EXISTS(...))`.
  - `sequenceProblems` first read `pg_sequence_last_value(...::regclass)`: NULL for a sequence never called (read as 0, right for an empty table) and also NULL
    for a role without USAGE or SELECT on the sequence. The review showed that reported a correct `setval(seq, max + 1, false)` (the next id is free) and a missing
    privilege both as "stands at 0, below the largest value": always a failure, never a silent pass, but the wrong message. It now reads the sequence itself.

## Review fixes (independent review R-dbtool, Opus, 2026-12-10; T3-L4, branch `m11-t3`)

The review (scratch notes, may be gone: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review-t3/dbtool.md`) read `copy.ts`, `source.ts`,
`verify.ts` and the PostgreSQL tests, proved one blocker and two should-fix items by running them, and listed twelve notes. Every fix below has a test that
was red on the code before it and green after; nothing outside `apps/server/src/dbtool/` and the docs changed.

| Finding | What was wrong | Fix | Commit |
|---|---|---|---|
| B1 (blocker) | `restart` of a finished copy deleted the rows of every table the progress table names, which by then held what the app wrote since, reloaded the old source and reported a green verify; a finished copy run with other options was told to "restart it" | `load` looks at the finished state first: the same run again only verifies; a `restart`, or other options or another tool version, is `NOT_EMPTY` in words that never say "restart"; an unfinished run's restart counts every table it names against the progress row, inside the transaction and before the first DELETE (`NOT_EMPTY` naming the table, nothing deleted); `importDump` the same | `eca6c21` |
| S1 | verify compared the copy's reader with itself on both sides: a reader that drops the same rows for the copy and for both reads gave equal digests and `ok` | each database's own `SELECT count(*)` per table (target always, source when `sourceDb` is given), a table fails when it differs from its read; a NULL key at a page end throws `UNFIT` unless a `report` is given; `columns.ts` refuses a key column that is not NOT NULL (also on the primary-key path) | `7d957dd` |
| N3 | `sequenceProblems` read `pg_sequence_last_value` | reads `last_value` and `is_called` of the sequence: `setval(max + 1, false)` passes, a missing SELECT is named ("cannot read the sequence (SQLSTATE 42501)", no value) | `525ec28` |
| N4, N7, N8, N12 | a manifest could give a table another table's file; a `batch` of 0, 1.5 or NaN was accepted; `lines()` rescanned the whole line for each chunk and had no cap; `verify` with no tables said ok | `checkDump` requires `file === <table>.ndjson`; `RangeError` for a `batch` that is not a positive integer in `load`, `exportDump`, `verify`; only the new chunk is searched and a line over 64 Mi characters is a `DUMP` error while it is still being read; `verify` with no tables is a `RangeError` | `2322c5c` |
| S1, export side (coordinator's follow-up) | a manifest's `rows` and `checksum` come from the reader that wrote the files, so a reader that drops rows (the review's M1) gave a short dump that agreed with its own manifest and imported green: the `--via` path had no independent count | `exportDump` asks the database for `SELECT count(*)` of each table once its reader is done and refuses with `DUMP`, naming the table and the two numbers and no value, when it differs from the rows written; no manifest is written then (`countRows` in `source.ts`, shared with verify) | `021e2e7` |

Evidence (SQLite and PostgreSQL 19 on the shared server, 2026-12-10):
- Red first, on the code before each fix: B1 3 of 18 in `copy.test.ts` (a finished copy emptied; "restart it" for a finished copy run with other options; a
  restart that emptied a table somebody wrote into), then 4 of 26 SQLite and 2 of 18 PostgreSQL once the import and the two PostgreSQL tests existed; S1 4 of 25
  SQLite (the count, the NULL key, the nullable key column) and the one PostgreSQL test (source and target); N3 1 PostgreSQL test (the correct `setval(max + 1, false)` was reported);
  N4, N7, N8, N12 6 of 49; the export count 2 (one SQLite, one PostgreSQL: the export of a source whose reader stops after its first page resolved with a manifest).
- Mutation M1 of the review, put into `source.ts` as written (first page only): `report.ok` is now false, with "source: the table holds 5 rows but the read
  returned 2" (the tests use `firstPageOnly(db)` for the same effect without touching the source). The N3 catch removed: its privilege half fails with the driver's
  permission error. Mutations of the B1 fix, each put back after its run: no count check in the restart makes 2 tests fail (1 SQLite, 1 PostgreSQL); a
  restart that skips the finished-copy guard makes 4 fail (3 SQLite, 1 PostgreSQL), which is the review's blocker again.
- One dump line of 40 MB is read in 0.02 s; the code before took 1.40 s (it searched the whole growing line for the newline at every chunk).
- Whole folder: 101 tests with a server (65 SQLite + 36 PostgreSQL), 65 passed and 36 skipped without one; tsc, Biome and the five guards clean.
- On both backends: the finished-copy refusals and the counted-rows refusal of `load` (`copy.test.ts` and `pg.copy.test.ts`). SQLite only: the same for
  `importDump` (`roundtrip.test.ts`; it calls the same `load`) and the wording test of the "restart" word.

## The two timeouts of `roundtrip.test.ts` (L's run), measured

L's run had 2 failures of 20 s. Measured now: "round-trips a database the app itself wrote" takes 5.8 s at a load average of 27
(`testServer()` 4.4 s, setup 0.1, seeding 0.3, export 0.35, import and verify 0.5) and 2.5 s at a load average of 8; dbtool's own
work is about 1.2 s. "refuses an unfit source, ..." takes 0.3 to 0.4 s alone: it timed out only because the first test's body kept
running after its timeout. The heavy test now has an explicit 120 s timeout (comment with the figures); every other test of the six
files takes under 1.5 s. No artificial load was generated.

## What remains

1. (Done 2026-12-11, T4-C1: the CLI, section "The CLI" below; the open points further down say how each was settled.)
2. The owner's item S2 (review): the 36 PostgreSQL tests are skipped without `SESHATLAS_TEST_DATABASE_URL`, and no job of `corepack pnpm check` or CI sets it,
   so every PostgreSQL-specific path can regress behind a green check. A CI job with a `postgres:19` service running `src/dbtool`, or a switch that turns the
   skip into a failure where the URL is expected. Not touched here (CI is not this track's).
3. The items under "What I did not verify", and the limits listed as "Not caught" in ADR-0145 "Open points".
4. (Done by the orchestrator, 2026-12-10: ADR-0145's Status line now says it is proved on PostgreSQL 19.)
5. (Done 2026-12-10: the independent review of `copy.ts`, `source.ts` and `verify.ts`, and its fixes, above.)

## The CLI (`seshatctl db`), T4-C1, 2026-12-11

Decisions and the list of what it does not do: [ADR-0151](../adr/0151-seshatctl-db-commands.md). What may run beside a server and the refusals in
order: [m11-cli-matrix.md](m11-cli-matrix.md) section 6. Commits: `a4eafd06` (`--clean`), `aa386504` (ends, checks, backup, the four commands),
`b2759d00` (the app's search rebuild), `0fb4e908` (the commands), then tests (`5f723a43`, `764c3cff`, `03ac7d9d`, `36ec3c9e`).

How the open points below were settled:

| Open point | What the CLI does |
|---|---|
| `--dry-run` = `preflight` | the library's checks plus the CLI's (source at this build's migration, no unfinished copy, the dump folder, attachment files, a folder not marked as PostgreSQL's, free disk, the locale of a database that has no tables yet); any failed check refuses with `PREFLIGHT` before the backup; `--dry-run` prints them and the plan, writes nothing, takes no lock, and exits 2 when a check fails |
| backup, stop the server, free disk, attachment files | `run.ts`: a SQLite source is opened with an exclusive lock and read alone (BUSY is a server); a PostgreSQL end is inspected and locked with the server's own advisory lock for the whole run; the backup is the app's `backup()` archive (SQLite source) or the `--via` dump read back against its checksums (PostgreSQL source); attachments are checked by name and path |
| `--keep-sessions`, `--resume`, `--restart`, `--via`, `--from`, `--to` | the same names (ADR-0151 decision 2); a PostgreSQL target is created by `migratePg` with the migration login, a source is read by the runtime login; the locale refusal now comes before the tables are made |
| `--restart` wording | the library's messages name `--resume` and `--restart`; the CLI adds nothing: a finished copy is never emptied and the message says to empty the database by hand |
| lock for the whole run (N6) | PostgreSQL: `ServerLock` on a session of its own, lost-lock refused at the end; SQLite: the exclusive file lock of the source handle. Two runs into one target at once are refused by the second one's lock or by the progress table |
| `--batch` | not an option of the CLI (the engine has it for tests); the library's default 500 |
| `verify` needs `sourceDb` | passed whenever the source is a database; a dump source is read from its files |
| `reindex(target)` | `rebuildSearch` of the app (track S1) over an app context on the target, in a process whose backend is the target's; the counts are printed |
| `sampleCheck` | not wired: a sampled read through the app on both ends needs two backends in one process (ADR-0146); every table is compared by checksum instead |
| a source that `openSqliteDb` migrates (N11), a live source | `sqlite-file.ts`: the source handle is not migrated and not written (the file's hash is the same after a run); a live source is refused (exclusive lock, advisory lock) |
| age around a dump | not used: the SQLite source's backup is `backup()`'s archive; a `--via` dump is plain text, 0600 in a 0700 folder, and the output says to keep it private |
| `_seshatlas_migrate` stays | unchanged: it is the record of the run and the target is not "empty" for this tool while it says the run was interrupted |

**After review R3 (2026-12-12):** a reused `--via` dump is compared with the source before the backup; a PostgreSQL source is one snapshot; `migrate --via` says
its dump is plain text; `db export` refuses a folder with the PostgreSQL marker and `db verify` notes it; a dry run of `db import` wants `--data-dir`;
`--clean` collisions name the mended cells; `--restore-to` follows the server's TLS rules. Decisions: [ADR-0151](../adr/0151-seshatctl-db-commands.md)
"After review R3"; what each change is proved by: [m11-notes/t4-C1.md](m11-notes/t4-C1.md).

Evidence (2026-12-12, one worker, after review R3): `src/dbtool` 91 passed and 51 skipped on SQLite (no PostgreSQL URL), and `src/dbtool` with `src/backup` 97 passed on
PostgreSQL 19 (`vitest.pg.config.ts`); `packages/cli/src/db.test.ts` 13 passed alone, 23 with `SESHATLAS_TEST_DATABASE_URL`. The earlier run
(2026-12-11): `src/dbtool` 90 passed and 44 skipped on SQLite, 71 passed on PostgreSQL 19; the standing round trip is its first PostgreSQL test. A run of 200
rows in each of 40 tables (8,000 rows, a real search rebuild of 200 readings and 200 entities): `migrate` 1.8 s and `verify` 0.9 s, each a whole process.

## Open points for the CLI agent (`seshatctl db ...`), as written before the CLI was built

- `--dry-run` = `preflight(source, target)` (named checks, writes nothing, the fitness scan included); `migrate` should run it first and stop on any failed check; `copy()` itself only runs the cheap ones and stops at the first unfit value.
- Taking a backup first, stopping the server (the SQLite file or the PostgreSQL advisory lock is held), free disk, and attachment files are the CLI's steps, not the library's.
- `--keep-sessions` = `keepSessions: true`; `--resume`/`--restart` = `mode`; `--via <dir>` = `exportDump` then `importDump` (the dump holds secrets: files 0600 in a 0700 folder; never log it). `--from/--to` = two `Db` opened by `openSqliteDb(file)` or `openPgDb(config)` after `migratePg`; the PostgreSQL database must be UTF8 with the builtin `C.UTF-8` locale (`scripts/pg.mjs` does that), else `LOCALE`; a role that may only SELECT is enough for a source (the catalog comes from `pg_catalog`); the target role must own the tables and may set its sequences (checked as the database owner, who is not a superuser).
- `--restart` empties every table named in the target's progress table, but only of an **unfinished** run, and only while each of them holds exactly the rows the run counted (`NOT_EMPTY` names the table otherwise, nothing is deleted); say so before asking for it. A **finished** copy is never emptied by the library, with `--restart` or with other options or another tool version (`NOT_EMPTY`, no word about restarting, no value): to copy again the person empties the database by hand, and the CLI should say that in those words; the same run again only verifies (`--resume` or no flag). A `LOAD` error names kind, SQLSTATE, table and columns, never a value; the finished batches stay, so `--resume` after the cause is fixed on the target, `--restart` after the source was changed.
- Lock for the whole run (review N6): the library does not stop two runs into one target at once (primary keys make the loser fail loudly with a unique violation, and nothing is duplicated, but a person may then `--restart` while the winner still runs). A session advisory lock on a PostgreSQL target, a lock file next to a SQLite target.
- Validate `--batch` as a positive integer before calling (the library throws a `RangeError`, a programming error, not a `DbToolError`). `db verify` must pass a non-empty `tables` (an empty list is a `RangeError`) and `sourceDb` when the source is a database: without it the source is not counted by its own `SELECT count(*)`.
- `--via` and the source: `exportDump` counts each table itself (`SELECT count(*)` against the rows it wrote) and refuses with `DUMP`, naming the table, before it writes the manifest, so
  a reader that drops rows no longer gives a short dump that imports green, and a source that gains or loses rows while it is exported fails the export; the CLI shows that
  error as it is, and tells the person to stop the server first. A value that changes during an export does go into the dump unnoticed (there is no source to read again at import).
- A PostgreSQL target role needs SELECT on the identity sequences (verify reads `last_value` and `is_called`; without it the report says "cannot read the sequence (SQLSTATE 42501)"); the owner has it.
- `preflight` does not predict a text too large for a PostgreSQL index (SQLSTATE 54000, about 2.7 KB when it does not compress); the app cannot write one (tags stop at 64 characters), a hand-edited database could.
- `reindex(target)` must be the search track's rebuild (FTS5 or the PostgreSQL search tables); `sampleCheck(source, target)` is where the app-level sampled round trips go (interface only).
- The source is only read through the library, but `openSqliteDb` itself writes (migrations, the FTS5 secure-delete command, journal pragma), so an older source file, the person's only copy, is changed in place before the first row is read (review N11). Proposed to the facade owner: `SqliteOptions.readonly` (`new Database(file, { readonly: true })`, no migrate, no secure-delete insert, no `journal_mode` pragma). It must exist before the CLI ships `migrate --from <sqlite>`; until then the CLI backs the file up first. A read-only connection on a WAL file without a writable `-shm` is unverified.
- A live source (server running) fails loudly, never silently: one statement per batch, no snapshot, so a row that changes during the copy is a verify mismatch, a child whose parent arrived late a foreign-key `LOAD` error; writes after the verify are lost. Stopping the server first is the CLI's step.
- Wrapping a dump in `age`: the backup code in `apps/server/src/backup/{tar,age}.ts` does it: `pipeline(tarStream(files), createGzip(), encryptTo(parseRecipients(text)), createWriteStream(out, { mode: 0o600, flags: 'wx' }))`, with `files` = the dump folder's files as `{ path, source }`, and `decryptBackup(file, identityFile, out)` reads it back (then untar and `importDump`). Not tried on a dump.
- The progress table `_seshatlas_migrate` stays in the migrated database as the record of the run; boot guards that look for "an empty database" must treat it as bookkeeping.

## What I did not verify

The `--via` pipeline with `age` (not tried on a dump); a database larger than the 92,061 rows above; memory use as a bound (the code never holds a table, and since
the review a dump line is capped at 64 Mi characters, but only the process high-water mark was read, inside a process that holds the test server too); a PostgreSQL
server across a network or with TLS; Windows paths; PostgreSQL versions before 19 (by decision); two runs into one target at once (the review read the code, nobody
ran it). Limits the review found that the library does not catch, kept as short entries in ADR-0145 "Open points" ("Not caught"):
- Invalid UTF-8 in a SQLite text column is copied as U+FFFD and verify passes (both reads decode alike; N1).
- `-0` and `0` are one value on the wire (N2; ADR-0145 decision 8 says so).
- The schema hash covers columns, not foreign keys, unique indexes, CHECKs, defaults or collations, and the PostgreSQL `integrityCheck` is `[]`: a target created
  by hand without its constraints passes every check (N5).
- Two runs into one target at once: a loud unique violation, no silent duplicate; the CLI must lock (N6).
- An incompressible text over about 2704 bytes in an indexed column stops a PostgreSQL copy with SQLSTATE 54000; `fitness` cannot predict it (N9).
- A live, changing source and a SQLite source that `openSqliteDb` migrates on open (N10, N11; the open points above).
