# M11.3 dbtool: the dump, the copy engine and verify (library of `seshatctl db`)

Status: DONE 2026-12-09 (stages 1 to 5). Stages 1 to 3 (SQLite at both ends) are on main (19fde12); stage 4 (the PostgreSQL ends)
and the rest of stage 5 (this file, ADR-0145 "Open points") were built by T3-L4 on branch `m11-t3` and proved against PostgreSQL 19:
31 tests, 13 mutations that each break at least one of them, and a database of 92,061 rows. Commits, decisions, the statement ledger and
what was found but not fixed: [m11-notes/t3-L4.md](m11-notes/t3-L4.md). Left: the CLI, an independent review, and "What I did not
verify" below. Decision record: [ADR-0145](../adr/0145-db-dump-format.md).
Brief: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/briefs/L-dbtool.md` (scratch, may be gone; ADR-0145 holds the design).
Index of M11: [m11-status.md](m11-status.md).

## What exists (`apps/server/src/dbtool/`; stages 1 to 3 committed in 19fde12, the PostgreSQL files in the T3-L4 commits)

| File | What |
|---|---|
| `columns.ts` | `TABLES`: neutral specs (name, kind, NOT NULL, pk position, identity, read key, parents) of every Drizzle table; `columnKind`, `tableSpecs` for either dialect module |
| `order.ts` | `copyOrder({ keepSessions })` parents first (cycle, self reference, reference to an uncopied table refused), `DERIVED`, `SESSIONS` |
| `format.ts` | value checks (`problemOf`, `decodeRow`, `decodeLine`), canonical line, manifest reader/validator, `DbToolError` and its codes |
| `checksum.ts` | `Digest`, `fileSha256`, `compareKeys` (UTF-8 byte order) |
| `schema-hash.ts` | `schemaHash`, `catalogLines` (live catalog), `assertSchema` |
| `source.ts` | `dbBatches` (keyset pagination, batch 500, key order checked, the PostgreSQL bigint fallback), `dumpBatches` (newline-only splitting), `digestOf` |
| `backend.ts` | the per-backend SQL: live catalog (PostgreSQL primary keys from `pg_catalog`, which every role can read), `hasTable`, identity sequences (`afterLoad`, `sequenceProblems`), `localeProblem` (builtin or libc C order, and UTF8). Imports `../db/schema.sqlite.js` and `../db/schema.pg.js` explicitly, never the switch |
| `fitness.ts` | `fitness` (data scan), `filledTables`, `preflight` (named checks, writes nothing) |
| `export.ts`, `import.ts` | `exportDump(db, dir, opts)`, `importDump(dir, target, opts)`, `checkDump` |
| `copy.ts` | `copy(source, target, opts)`, `load` (the engine behind import too), `_seshatlas_migrate`, `resume`/`restart` |
| `verify.ts` | `verify(source, target, { tables, sampleCheck, sourceDb })`, `formatReport` |
| `fixtures-dbtool.ts` | test fixtures: `fillAllTables(db, rows, schemaModule, only)` (works for the SQLite and the PostgreSQL schema modules), `readOnly(db)`, `dieAtProgress(db, n)` |
| `fixtures-pg.ts` | test fixtures for a PostgreSQL server: `pgScratch()` (scratch databases `m11l_<pid>_<thread>_<n>` in six locale and encoding kinds, login roles, all dropped after), `pgUrl`, `rowAt`, `list` |
| `pg.roundtrip.test.ts`, `pg.copy.test.ts`, `pg.verify.test.ts` | the 31 PostgreSQL tests; skipped without `SESHATLAS_TEST_DATABASE_URL`, never read `SESHATLAS_DATABASE_URL` |
| `index.ts` | the public API |

API in one place (see ADR-0145 for the decisions): `exportDump`, `importDump`, `checkDump`, `copy`, `preflight`, `fitness`,
`verify`, `formatReport`, `copyOrder`, `schemaHash`, `dbSource`, `dumpSource`, `DbToolError` (codes `SCHEMA LOCALE INTEGRITY UNFIT
KEY_ORDER NOT_EMPTY INTERRUPTED EXISTS DUMP FORMAT_VERSION LOAD`), types `LoadOptions` (`keepSessions`, `batch`, `mode:
'resume' | 'restart'`, `onProgress`, `reindex(target)`, `sampleCheck(source, target)`), `Progress`, `VerifyReport`, `Manifest`.

## Evidence on SQLite at both ends (stages 1 to 3; 2026-12-09)

49 focused tests in 6 files, all green (`columns`, `format`, `source`, `roundtrip`, `copy`, `verify`). Mutation check: moving the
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

31 tests in 3 files (`pg.roundtrip.test.ts` 8, `pg.copy.test.ts` 16, `pg.verify.test.ts` 7): `describe.skipIf(!SESHATLAS_TEST_DATABASE_URL)`,
120 s timeouts, one scratch database per test (builtin `C.UTF-8`, UTF8, dropped after). With a server, `src/dbtool` runs 80 tests, all green
(49 SQLite + 31 PostgreSQL, 10 to 14 s); without one the 31 are skipped. Run on a container of its own and on the shared `seshatlas-pg-test`,
and with `SESHATLAS_DATABASE_URL` exported (no effect: dbtool never uses the backend switch).
```
cd apps/server
SESHATLAS_TEST_DATABASE_URL="$(node ../../scripts/pg.mjs url)" corepack pnpm exec vitest run --project server src/dbtool --reporter=verbose
```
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
  run too (the libc tests skip, none fail).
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
    `setval(pg_get_serial_sequence(...), COALESCE(max, 1), EXISTS(...))`; `pg_sequence_last_value(...::regclass)`, which is NULL for a sequence never called (read as 0:
    right, the table is empty then) and equals the maximum after the load for a superuser and for a non-superuser owner.

## The two timeouts of `roundtrip.test.ts` (L's run), measured

L's run had 2 failures of 20 s. Measured now: "round-trips a database the app itself wrote" takes 5.8 s at a load average of 27
(`testServer()` 4.4 s, setup 0.1, seeding 0.3, export 0.35, import and verify 0.5) and 2.5 s at a load average of 8; dbtool's own
work is about 1.2 s. "refuses an unfit source, ..." takes 0.3 to 0.4 s alone: it timed out only because the first test's body kept
running after its timeout. The heavy test now has an explicit 120 s timeout (comment with the figures); every other test of the six
files takes under 1.5 s. No artificial load was generated.

## What remains

1. The CLI (`seshatctl db export|import|migrate|verify`), which only calls this library: the open points below are its brief.
2. An independent review (Opus) of `copy.ts` (resume, restart, progress atomicity), `source.ts` and `verify.ts`, the integrity-critical parts; the
   PostgreSQL tests are what it starts from.
3. The items under "What I did not verify".
4. ADR-0145's Status line still says "not yet proved" and "PAUSED": it was outside what T3-L4 could edit (only "Open points"), so the owner or the
   orchestrator updates it.

## Open points for the CLI agent (`seshatctl db ...`)

- `--dry-run` = `preflight(source, target)` (named checks, writes nothing, the fitness scan included); `migrate` should run it first and stop on any failed check; `copy()` itself only runs the cheap ones and stops at the first unfit value.
- Taking a backup first, stopping the server (the SQLite file or the PostgreSQL advisory lock is held), free disk, and attachment files are the CLI's steps, not the library's.
- `--keep-sessions` = `keepSessions: true`; `--resume`/`--restart` = `mode`; `--via <dir>` = `exportDump` then `importDump` (the dump holds secrets: files 0600 in a 0700 folder; never log it). `--from/--to` = two `Db` opened by `openSqliteDb(file)` or `openPgDb(config)` after `migratePg`; the PostgreSQL database must be UTF8 with the builtin `C.UTF-8` locale (`scripts/pg.mjs` does that), else `LOCALE`; a role that may only SELECT is enough for a source (the catalog comes from `pg_catalog`); the target role must own the tables and may set its sequences (checked as the database owner, who is not a superuser).
- Restart empties every table named in the target's progress table; say so before asking for it. A `LOAD` error names kind, SQLSTATE, table and columns, never a value; the finished batches stay, so `--resume` after the cause is fixed on the target, `--restart` after the source was changed.
- `preflight` does not predict a text too large for a PostgreSQL index (SQLSTATE 54000, about 2.7 KB when it does not compress); the app cannot write one (tags stop at 64 characters), a hand-edited database could.
- `reindex(target)` must be the search track's rebuild (FTS5 or the PostgreSQL search tables); `sampleCheck(source, target)` is where the app-level sampled round trips go (interface only).
- The source is only read through the library, but `openSqliteDb` itself writes (migrations, the FTS5 secure-delete command, journal pragma). Proposed to the facade owner: `SqliteOptions.readonly` (`new Database(file, { readonly: true })`, no migrate, no secure-delete insert, no `journal_mode` pragma). A read-only connection on a WAL file without a writable `-shm` is unverified.
- Wrapping a dump in `age`: the backup code in `apps/server/src/backup/{tar,age}.ts` does it: `pipeline(tarStream(files), createGzip(), encryptTo(parseRecipients(text)), createWriteStream(out, { mode: 0o600, flags: 'wx' }))`, with `files` = the dump folder's files as `{ path, source }`, and `decryptBackup(file, identityFile, out)` reads it back (then untar and `importDump`). Not tried on a dump.
- The progress table `_seshatlas_migrate` stays in the migrated database as the record of the run; boot guards that look for "an empty database" must treat it as bookkeeping.

## What I did not verify

The `--via` pipeline with `age` (not tried on a dump); a database larger than the 92,061 rows above; memory use as a bound (the code never holds a table, but only the
process high-water mark was read, inside a process that holds the test server too); behaviour when the source is a live, changing database; `sequenceProblems` (target only)
with a role that has no USAGE or SELECT on a sequence (checked in plain SQL: `pg_sequence_last_value` then returns NULL, read as 0, which would report "below the largest
value": a false alarm, never a silent pass; not run through dbtool); a PostgreSQL server across a network or with TLS; Windows paths; PostgreSQL versions before 19 (by decision).
An independent Opus review is still warranted for `copy.ts` (resume, restart, progress atomicity), `source.ts` and `verify.ts`.
