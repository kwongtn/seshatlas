# M11.3 dbtool: the dump, the copy engine and verify (library of `seshatctl db`)

Status: PAUSED 2026-12-09 (owner is conserving tokens before the usage reset). Stages 1 to 3 are built, tested and committed
(19fde12); stage 4 (PostgreSQL) and the rest of stage 5 are not done. Decision record: [ADR-0145](../adr/0145-db-dump-format.md).
Brief: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/briefs/L-dbtool.md` (scratch, may be gone; ADR-0145 holds the design).
Index of M11: [m11-status.md](m11-status.md).

## What exists (`apps/server/src/dbtool/`, all committed in 19fde12)

| File | What |
|---|---|
| `columns.ts` | `TABLES`: neutral specs (name, kind, NOT NULL, pk position, identity, read key, parents) of every Drizzle table; `columnKind`, `tableSpecs` for either dialect module |
| `order.ts` | `copyOrder({ keepSessions })` parents first (cycle, self reference, reference to an uncopied table refused), `DERIVED`, `SESSIONS` |
| `format.ts` | value checks (`problemOf`, `decodeRow`, `decodeLine`), canonical line, manifest reader/validator, `DbToolError` and its codes |
| `checksum.ts` | `Digest`, `fileSha256`, `compareKeys` (UTF-8 byte order) |
| `schema-hash.ts` | `schemaHash`, `catalogLines` (live catalog), `assertSchema` |
| `source.ts` | `dbBatches` (keyset pagination, batch 500, key order checked, the PostgreSQL bigint fallback), `dumpBatches` (newline-only splitting), `digestOf` |
| `backend.ts` | the per-backend SQL: live catalog, `hasTable`, identity sequences (`afterLoad`, `sequenceProblems`), `localeProblem`. Imports `../db/schema.sqlite.js` and `../db/schema.pg.js` explicitly, never the switch |
| `fitness.ts` | `fitness` (data scan), `filledTables`, `preflight` (named checks, writes nothing) |
| `export.ts`, `import.ts` | `exportDump(db, dir, opts)`, `importDump(dir, target, opts)`, `checkDump` |
| `copy.ts` | `copy(source, target, opts)`, `load` (the engine behind import too), `_seshatlas_migrate`, `resume`/`restart` |
| `verify.ts` | `verify(source, target, { tables, sampleCheck, sourceDb })`, `formatReport` |
| `fixtures-dbtool.ts` | test fixtures: `fillAllTables(db, rows, schemaModule, only)` (works for the SQLite and the PostgreSQL schema modules), `readOnly(db)`, `dieAtProgress(db, n)` |
| `index.ts` | the public API |

API in one place (see ADR-0145 for the decisions): `exportDump`, `importDump`, `checkDump`, `copy`, `preflight`, `fitness`,
`verify`, `formatReport`, `copyOrder`, `schemaHash`, `dbSource`, `dumpSource`, `DbToolError` (codes `SCHEMA LOCALE INTEGRITY UNFIT
KEY_ORDER NOT_EMPTY INTERRUPTED EXISTS DUMP FORMAT_VERSION LOAD`), types `LoadOptions` (`keepSessions`, `batch`, `mode:
'resume' | 'restart'`, `onProgress`, `reindex(target)`, `sampleCheck(source, target)`), `Progress`, `VerifyReport`, `Manifest`.

## Evidence (all on SQLite at both ends; 2026-12-09)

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

## The two timeouts of `roundtrip.test.ts` (L's run), measured

L's run had 2 failures of 20 s. Measured now: "round-trips a database the app itself wrote" takes 5.8 s at a load average of 27
(`testServer()` 4.4 s, setup 0.1, seeding 0.3, export 0.35, import and verify 0.5) and 2.5 s at a load average of 8; dbtool's own
work is about 1.2 s. "refuses an unfit source, ..." takes 0.3 to 0.4 s alone: it timed out only because the first test's body kept
running after its timeout. The heavy test now has an explicit 120 s timeout (comment with the figures); every other test of the six
files takes under 1.5 s. No artificial load was generated.

## What remains, in order

1. **Stage 4, the PostgreSQL tests** (nothing of it is written). `openPgDb` (`db/pg.ts`), `migratePg` (`db/migrate-pg.ts`) and the
   schema twin exist. Write `pg.roundtrip.test.ts` gated like `db/schema-pg-catalog.test.ts` (`describe.skipIf(!process.env.SESHATLAS_TEST_DATABASE_URL)`,
   explicit timeouts of 120 s, a scratch database per test, dropped after). Container: none was started. Use the settings of
   `runArgs` in `scripts/pg.mjs` but a name and port of your own (this brief: `seshatlas-m11-l`, `127.0.0.1:55461`, image `postgres:19`,
   no `seshatlas.pg-test` label); never `pg:reset` or `pg:down`; `docker rm -f` your container at the end. Scratch databases:
   `CREATE DATABASE "x" TEMPLATE template0 LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8' ENCODING 'UTF8'`, then `migratePg({ connectionString })`,
   then `openPgDb({ connectionString })`. Tests to write:
   - SQLite (filled by `fillAllTables`) -> `copy` -> PostgreSQL -> `copy` -> fresh SQLite: every table checksum equal across the three exports.
   - PostgreSQL filled natively (`fillAllTables(pgDb, 3, pgSchema)`) -> SQLite -> second PostgreSQL: the other direction.
   - Dump import into PostgreSQL; byte-order tag names (emoji, private use, `B`, `_`, `a`, `e acute`) in PostgreSQL data; an identity insert after the load gets an id above the maximum.
   - Planted corruption on a PostgreSQL target: UPDATE a value, DELETE a row, `setval(pg_get_serial_sequence('readings','seq'), 1)`.
   - A bigint 9007199254740993 planted in PostgreSQL: `fitness` and `exportDump` must name table and row (the fallback in `source.ts` has run against stubs only).
   - A libc `en_US.utf8` database must be refused by `localeProblem` (skip that assertion if the image cannot create it).
   - A unique violation on resume names no value (`loadError` prints kind, code, table, columns only).
   Things to watch, never run against a server yet: `pg_sequence_last_value(...::regclass)` (may need a privilege or another view), `setval(pg_get_serial_sequence(...))`, `to_regclass`-free `hasTable`, parameter typing of `LIMIT $1` and `(a, b) > ($1, $2)`.
2. Stage 5: finish this file (the PostgreSQL evidence) and ADR-0145 "Open points".

## Open points for the CLI agent (`seshatctl db ...`)

- `--dry-run` = `preflight(source, target)` (named checks, writes nothing, the fitness scan included); `migrate` should run it first and stop on any failed check; `copy()` itself only runs the cheap ones and stops at the first unfit value.
- Taking a backup first, stopping the server (the SQLite file or the PostgreSQL advisory lock is held), free disk, and attachment files are the CLI's steps, not the library's.
- `--keep-sessions` = `keepSessions: true`; `--resume`/`--restart` = `mode`; `--via <dir>` = `exportDump` then `importDump` (the dump holds secrets: files 0600 in a 0700 folder; never log it). `--from/--to` = two `Db` opened by `openSqliteDb(file)` or `openPgDb(config)` after `migratePg`; the PostgreSQL database must be created with the builtin `C.UTF-8` locale, else `LOCALE`.
- Restart empties every table named in the target's progress table; say so before asking for it.
- `reindex(target)` must be the search track's rebuild (FTS5 or the PostgreSQL search tables); `sampleCheck(source, target)` is where the app-level sampled round trips go (interface only).
- The source is only read through the library, but `openSqliteDb` itself writes (migrations, the FTS5 secure-delete command, journal pragma). Proposed to the facade owner: `SqliteOptions.readonly` (`new Database(file, { readonly: true })`, no migrate, no secure-delete insert, no `journal_mode` pragma). A read-only connection on a WAL file without a writable `-shm` is unverified.
- Wrapping a dump in `age`: the backup code in `apps/server/src/backup/{tar,age}.ts` does it: `pipeline(tarStream(files), createGzip(), encryptTo(parseRecipients(text)), createWriteStream(out, { mode: 0o600, flags: 'wx' }))`, with `files` = the dump folder's files as `{ path, source }`, and `decryptBackup(file, identityFile, out)` reads it back (then untar and `importDump`). Not tried on a dump.
- The progress table `_seshatlas_migrate` stays in the migrated database as the record of the run; boot guards that look for "an empty database" must treat it as bookkeeping.

## What I did not verify

Everything on PostgreSQL (see stage 4); the `--via` pipeline with `age`; a database of realistic size (10,000 readings: only 30 were seeded); memory use on a large table (the code never holds a table, but nothing measured it); behaviour when the source is a live, changing database; Windows paths.
An independent Opus review is warranted for `copy.ts` (resume, restart, progress atomicity), `source.ts` and `verify.ts` (the integrity-critical parts), after stage 4.
