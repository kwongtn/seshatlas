> Copied from the 2026-12-10 session scratchpad when Tier 3 landed. The proof files, mutation logs and the throwaway copy of the clone that it names are not kept; the committed tests (`m11-claims.test.ts`, `tx-options.test.ts`, the dbtool and boot tests) are the standing proof.

# R-dbtool: independent review of dbtool (copy, source, verify)

Reviewer: R-dbtool (Opus, read-only). Clone `m11-t3` at b87b4bf (with the uncommitted files other agents had in the clone; none under `dbtool/`).
Experiments ran in a throwaway APFS copy: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review-t3/wt`. In that copy, `fixtures-pg.ts` uses the prefix `m11rd_`. Afterwards no `m11rd_` database or role was left on `seshatlas-pg-test`.
Proof files are in `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review-t3/`:
- `wt/apps/server/src/dbtool/zz-rd.test.ts` (SQLite) and `zz-pg.test.ts` (PostgreSQL 19)
- their output: `proof-sqlite.txt` and `proof-pg.txt`
- mutation runs: `mut-M1-sqlite.txt`, `mut-M1-pg.txt`, `mut-M2.txt`, `mut-M3.txt`

Counts: 1 blocker, 2 should fix, 12 notes.

## Blocker

### B1. `restart` empties a finished copy, including everything the app wrote into it since, and the report afterwards is green (proved, SQLite; same code path on PostgreSQL)
- **Where**: `copy.ts:134-146` and `copy.ts:147-153`.
  - The restart branch deletes every table named in `_seshatlas_migrate`. Its guard (`filledTables` inside the transaction) only covers tables the progress table does NOT name.
  - A finished run names every copied table: each gets a `done` row. The handoff keeps the progress table in the migrated database for good ("the record of the run").
  - So from the day of the migration onwards, `copy(oldSource, liveTarget, { mode: 'restart' })` is a working "erase the journal" command. `sessions` is not copied by default, so the only thing that stops it is a row in `sessions`. If the first run used `keepSessions`, nothing stops it.
  - The comment at `copy.ts:135-136` ("a restart never empties what the tool did not load") is false in this case.
- **Proof** (`zz-rd.test.ts` P1, `proof-sqlite.txt`):
  1. `copy(src, dst)`: ok.
  2. The "app" then inserts an `audit_events` row and edits `interpretations.author` in `dst`. `sessions` holds 0 rows.
  3. `copy(src, dst, { mode: 'restart' })` returns `loaded=true ok=true`. The new row is gone (0 left) and the edit is reverted (0 rows still carry it).
  4. The report says `verify: the target holds the same data`. It is right about that, because it compares against the old source. Everything written since the migration is lost.
- **The tool steers people into it.** After a finished run, `copy.ts:148-152` answers any later run with other options, or with a newer tool, with "the target holds a copy made by another version of the tool or with other options; restart it". The message is checked before `run.state === 'done'`, so even a finished, verified, live database is told to "restart it".
  - Proved for other options (`proof-sqlite.txt` P4): `copy(src, dst)`, then `copy(src, dst, { keepSessions: true })`, gives `INTERRUPTED: ... restart it`.
  - Read, not run, for a newer tool: after an app upgrade the meta row keeps the old `schema_hash`. The same message appears, provided both ends pass `assertSchema` at the new version (`openSqliteDb` migrates a SQLite source on open, so it likely does).
- **The same applies to `importDump(dir, target, { mode: 'restart' })`**, which runs the same `load` (`import.ts:59`).
- **Smallest fix**, either of these:
  - (a) Inside the restart transaction, for each named table, refuse with `NOT_EMPTY` (naming the table) when `count(*)` differs from that table's `rows_done`. This is one query per table. It catches rows the app inserted or deleted, but not in-place edits. To catch those too, keep a running table checksum on the `done` progress row (the copy already hashes every batch) and compare it with a re-read before deleting.
  - (b) Refuse `restart` once the meta row is `done`. The person then empties the database by hand. This is simpler, but it also blocks the legitimate restart after a verify that failed because the source changed under the copy.

  In both cases, make `copy.ts:147-153` check `run.state === 'done'` first, and never say "restart it" about a finished run.
- **Certainty**: proved on SQLite. PostgreSQL runs the same `load` code. The `filledTables(tx)` and `DELETE` statements are portable SQL, so PostgreSQL behaves the same (read, not run).

## Should fix

### S1. Verify has no check that is independent of the copy's reader: a reader defect that drops rows consistently passes as `ok` (proved by mutation)
- **Where**: `verify.ts:54-59`. It uses the same `dbBatches` for the source and the target as the copy used to read.
- **Mutation M1**: `source.ts:110` changed to `if (raw.length <= size) return;`, so every table stops after its first page.
  - Result: `copy(src5rows, dst, { batch: 2 })` returned `report ok=true`, with the report saying `source 2, target 2` while the source holds 5 readings (`proof-sqlite.txt` P3).
  - The tests catch it (7 SQLite and 12 PostgreSQL failures, `mut-M1-*.txt`), but only through their own `count(*)` asserts or foreign-key refusals. In production, the report is the only check.
- **A real path of this kind already exists**, latent: `source.ts:112-118`. When a page ends on a key that holds NULL and no `report` callback is given (the copy, verify and export), the generator returns silently. The copy and both verify reads then stop at the same row, and verify is green.
  - Today it cannot fire: a probe over all 41 `TABLES` found no nullable key column (`keys.txt`), and `assertSchema` holds the live NOT NULL to the spec. The first composite primary key declared without `.notNull()` on SQLite would arm it. `columns.ts:86` only demands NOT NULL on the unique-index path, not on the primary-key path.
- **Smallest fix**:
  - In `verify`, read `SELECT count(*)` of each table on both sides and fail the table when either count differs from its digest's `rows`. This is one query per table per side, and an independent path.
  - In `source.ts:112-118`, throw `KEY_ORDER`/`UNFIT` when `opts.report` is absent, instead of returning.
  - Optionally, in `columns.ts`, refuse a key column that is not NOT NULL.
- **Certainty**: the mutation is proved; the latent path is read.

### S2. The 31 PostgreSQL tests never run in the gate, and nothing notices (read)
- A grep of `docs/handoffs/m11-*.md` and `docs/ideas/m11-postgres.md` finds no planned PostgreSQL CI job; if one is tracked elsewhere, this is already known.
- `corepack pnpm check` (`package.json:36`) and `.github/workflows/ci.yml` never set `SESHATLAS_TEST_DATABASE_URL`.
- The `pg.*.test.ts` files use `describe.skipIf(!pgUrl)`, and `vitest.pg.config.ts` has `passWithNoTests: true` with only a `console.warn`.
- Every PostgreSQL-specific path (`afterLoad`, `sequenceProblems`, `localeProblem`, the bigint fallback, the `pg_catalog` primary keys) can regress behind a green check. Each one had to be fixed once on a real server (L4).
- **Fix**: a CI job with a `postgres:19` service that runs `src/dbtool` with the URL set. Or an env switch (for example `SESHATLAS_REQUIRE_PG=1`, set wherever the URL is expected) that makes the `skipIf` a failure.

## Notes

### N1. Invalid UTF-8 in a SQLite text column is copied as U+FFFD, and verify passes (proved)
- **Proof** (`proof-sqlite.txt` P2): `interpretations.author_type = CAST(x'61ff62' AS TEXT)` becomes `61EFBFBD62` in the target, with `report ok=true`.
- **Why**: better-sqlite3 decodes both reads lossily, so `problemOf` never sees the bad byte, and neither does `integrity_check`. Only a hand-edited or corrupted file can hold such a value, and the app itself shows the same U+FFFD.
- **Fix, if wanted**: in `fitness` or `preflight` for a SQLite source, compare `length(CAST(col AS BLOB))` with `Buffer.byteLength(value)` for text columns. Otherwise document it next to NUL and lone surrogates in ADR-0145 decision 8.

### N2. `-0` and `0` are made equal (proved, PostgreSQL to PostgreSQL)
- **Proof** (`proof-pg.txt` Q2): `placements.rotation_deg = '-0'` in the source becomes `0` in the target, with `report ok=true`.
- **Where**: `format.ts:82` (`toParam`) and `format.ts:123` (`encodeLine`).
- **Why**: node-pg sends `String(-0)`, which is `"0"`, and `JSON.stringify(-0)` is `"0"` too, so the canonical line cannot tell them apart. SQLite cannot keep `-0` in a REAL column anyway.
- **Fix**: document it in decision 8 (my advice), or encode `-0` explicitly.

### N3. `sequenceProblems` fails closed with a misleading message (proved)
- **Proof** (`proof-pg.txt` Q1): read by a role with only SELECT on the tables, it returns `entities.seq: the sequence stands at 0, below the largest value ...` for both identity columns. The real cause is that `pg_sequence_last_value` gives NULL without a privilege.
- **Proof** (Q1b): as the owner, a correct `setval(seq, max + 1, false)` (next id free) is also reported as "stands at 0". It is never a silent pass.
- **Where**: `backend.ts:156-165`.
- **Fix**: read `SELECT last_value, is_called FROM <sequence>`. Then next = `is_called ? last_value + 1 : last_value`, and the check is next > max. A missing privilege then fails as 42501, which can be named ("cannot read the sequence of readings.seq").

### N4. The manifest's `file` is not tied to its table (read)
- **Where**: `format.ts:155` only checks the shape of the name, and `checkDump` (`import.ts:22-44`) never requires `entry.file === \`${spec.name}.ndjson\``.
- Tables with identical column-kind signatures exist (`pairs.txt`): `entity_aliases`, `pseudonym_counters`, `reading_mentions` and `reading_tags`; also `rectification_case_revisions` and `revisions`.
- An edited manifest that swaps their files loads each table's rows into the other. Verify compares against the same files and passes. Foreign keys and key order would probably refuse most swaps.
- **Fix**: one line in `checkDump`.

### N5. "target schema" does not cover constraints (read)
- The schema lines (`schema-hash.ts:11-16`) hold table, column, kind, nullability and primary-key position only. They do not hold foreign keys, unique indexes, CHECKs, defaults or column collations. PostgreSQL's `integrityCheck` is `[]`.
- So a PostgreSQL target created by hand without its constraints passes every check, and the app later runs without them.
- **Fix**: compare `pg_constraint` and the unique indexes against the Drizzle config; that would close it.

### N6. Nothing stops two runs into one target at once (read)
- **Where**: `copy.ts:160-167` checks and creates with no lock.
- Primary keys make the collision loud: the loser stops with `unique 23505 on <table> ... after 0 rows`. Nothing is silently duplicated or skipped.
- But the person is then likely to run `--restart` while the winner is still running.
- **Fix**: take a session advisory lock on PostgreSQL (SQLite: the CLI's file lock) for the whole run, or check the meta row inside a `tx` with a lock.

### N7. `batch` is not validated (read)
- `batch: 0` reads `LIMIT 0`, gets 0 rows, and then `keyOf(spec, undefined)` throws a TypeError (`source.ts:111`).
- A negative batch is `LIMIT -1` on SQLite: the whole table comes in one batch, followed by the same TypeError. Nothing is written wrongly.
- **Fix**: refuse a batch that is not a positive integer at `load`, `exportDump` and `verify`.

### N8. Memory has a concrete bound, except for one dump line (read)
- Nothing grows with the number of rows. Per run, the progress `Map` holds at most 42 entries and the verify report at most 41. `Digest` streams.
- One batch is held at a time: raw rows, neutral rows and the bound parameters, so roughly 3 × 500 × the largest row.
- The exception is `source.ts:126-140`. `lines()` holds one dump line whole and runs `indexOf('\n')` from position 0 after every 64 KB chunk, which is quadratic in the length of a line. A crafted or huge line, say 100 MB, means minutes of CPU and the whole line in memory.
- **Fix**: scan only the new chunk (keep `from` relative to the old length) and cap a line (for example at 64 MB), refusing it with `DUMP`.

### N9. 54000, a text too big for a btree entry (read)
- **Where**: `fitness.ts:19-34`.
- The failure is clean, and restart finishes (L4's test).
- `fitness` could warn, not refuse, on a value over 2704 bytes in any column of a primary key or unique index. It cannot predict compression, so it should be a warning.

### N10. A live source fails loudly, never silently (read)
- **Where**: `source.ts:83-119`. The source is read with one statement per batch and no snapshot.
- A row changed during the copy shows up as a verify mismatch, because verify re-reads the source after the load. A child whose parent arrived late shows up as a foreign-key `LOAD` error on PostgreSQL, or in `foreign_key_check` on SQLite.
- Writes to the source after the verify are lost unless the server is stopped first. That step belongs to the CLI and the library cannot see it.

### N11. A read-only source is not read-only before the library sees it (read)
- **Where**: ADR-0145 "Deviations" and the handoff's open points.
- The library never writes to a source: the `Reader` type and the `readOnly()` proxy in the tests guarantee that.
- But the CLI can only open a SQLite source through `openSqliteDb`, which runs the migrations, the FTS5 secure-delete insert and the `journal_mode` pragma. So an older source file (the person's only copy, before the backup step) is changed in place before the first row is read.
- On a file that is truly read-only (permissions, a read-only mount), it fails at open, before the library runs.
- **Fix**: the proposed `SqliteOptions.readonly` has to exist before the CLI ships `migrate --from <sqlite>`. Until then, the CLI must back the file up first.

### N12. A few smaller paths (read)
- Resume does not record or check which source it came from. A resume from another source or dump continues after the old keys; verify then reports the mismatch (loud).
- `verify` with `tables: []` returns `ok: true` (an `every` over an empty list). `copy` and `importDump` always pass `copyOrder`; the CLI's `db verify` must too.
- The dump folder may be a symlink: `mkdir`, `readdir` and `chmod` follow it. The files themselves are created with `wx` (O_EXCL), so a planted symlink as a file name fails instead of being followed.

## Looked at and found sound
- **Batch and progress row in one target transaction**, on both backends: `copy.ts:182-186` inside `target.tx`. On PostgreSQL, `tx` holds one pooled client from `BEGIN` to `COMMIT` (`db/pg.ts` begin/commit), and `tx.rawExec` runs on that client through the AsyncLocalStorage session. L4's mutation of this is caught. A kill at each point, traced through the control flow:
  - mid-batch: rolled back;
  - between batches: resume continues after `last_key`;
  - after the last batch, before the `done` write: resume reads 0 rows and marks the table `done`;
  - after `afterLoad`, before the meta `done`: resume runs `afterLoad` again (`setval` is idempotent) and `reindex` again.
  - A crash between `createProgress` and the meta insert leaves an empty progress table, which reads as "no run" and heals.
- **Kill after the last table, before `afterLoad`, on PostgreSQL** (proved, `proof-pg.txt` Q3):
  1. The copy was killed at the `done` event of the last table (`followups`). The meta row said `copying`, and `readings.seq` had `last_value` NULL, below the maximum.
  2. Resume returned `loaded=true ok=true`.
  3. Afterwards `last_value` equals the maximum for both `readings` and `entities`, and `nextval` gives the maximum + 1.
- **Empty check**: `filledTables` (`fitness.ts:37-47`) probes every one of the 41 schema tables, not the first one only, and runs before the progress table is created.
- **Restart**: its guard for tables the progress table does not name is real. Mutation M3 (the `filledTables` check removed from restart) failed 2 tests, one SQLite and one PostgreSQL.
- **Verify re-reads both ends** through `dbSource(target)`, not from memory. Mutation M2 (`ok` from row counts only, `verify.ts:59`) failed 5 tests in `verify.test.ts` and `pg.verify.test.ts`.
- **The canonical line covers every column**: specs come from the schema, and any extra or missing live column fails `assertSchema` at both ends.
- **Value checks**:
  - NUL, lone surrogates, invalid JSON, integers beyond 2^53 - 1 (also through the PostgreSQL INT8_RANGE re-read as text), booleans other than 0 or 1, NaN and infinities are all refused.
  - Reals round-trip exactly: shortest round-trip text in node-pg and in PostgreSQL 12+ output, doubles in better-sqlite3.
  - JSON is kept as its stored text, and NULL stays distinct from "".
- **Key order**:
  - `compareKeys` compares UTF-8 bytes, which is SQLite BINARY, PostgreSQL builtin `C`, `C.UTF-8` and `PG_UNICODE_FAST`, and libc `C`.
  - The order check is a closure that lives across batches, so batch boundaries are checked too.
  - Keyset bounds are bound parameters, so `%`, `_` and quotes are inert.
  - Surrogate pairs compare by their UTF-8 bytes.
  - No key column is nullable today (probe).
  - The resume bound `> last_key` cannot repeat or skip a row while the source is unchanged.
- **Sequences**:
  - `afterLoad` covers every identity column of the copied tables (`entities.seq`, `readings.seq`), with `is_called` set right and an empty table back at 1.
  - SQLite AUTOINCREMENT follows explicit ids.
  - A lowered sequence is caught (L4 tests and N3).
- **Privacy**:
  - `loadError` uses only the fields of `DbError`. `mapPgError` passes the driver's message only for classes 23 and 42, which carry no values.
  - `rowRef` shows only opaque id-like keys.
  - The `not.toContain` privacy assertions are not vacuous: the fixtures put `灯塔` into every text column, and `MARKER` is planted.
- **Export**: the folder is chmodded to 0700, the files are 0600 and created with `wx`, the manifest is written last with `wx`, and each file's sha256 is re-read and checked against the digest.
- **Import**: the manifest's file names are limited to `[a-z][a-z0-9_]*\.ndjson` (no traversal); each file's sha256 is checked before the first row is written; a lying `rows` or `checksum` makes the report not ok.
- **No triggers** in either migration set, so the load cannot write anything besides the rows it inserts.

## Could not check
- B1 on a PostgreSQL target was not run (the code path is portable).
- Two runs at once were not executed, only read.
- Memory was not measured: the bound above comes from reading.
- Not tried at all:
  - a source larger than 92,061 rows;
  - `age` wrapping of a dump;
  - PostgreSQL over a network or TLS;
  - Windows paths;
  - a read-only SQLite opener (it does not exist yet).
- Of L4's 13 mutations I re-ran 3; the other 10 were not re-run.

## Mutations run (all restored; `git diff --quiet` clean in the copy)
L4's mutations, re-run. Each was caught, and each failed at least as many tests as L4 claims. L4's counts look like PostgreSQL files only.
- `verify.ts:56`: digest the source instead of the target. 8 tests failed (3 PostgreSQL + 5 SQLite); L4 claims 3 (`l4-verify.txt`).
- `source.ts:86`: keyset `>=`. 20 of the 31 PostgreSQL tests failed; L4 claims 6 (`l4-keyset.txt`).
- `copy.ts:184-185`: the progress row written outside the batch transaction. 2 tests failed (1 PostgreSQL + 1 SQLite); L4 claims 1 (`l4-progress.txt`).

My own:
- M1, `source.ts`, first page only: the tests catch it, but `report.ok` stays true (S1).
- M2, `verify.ts`, row counts only: 5 tests failed.
- M3, `copy.ts`, no stranger check in restart: 2 tests failed.
