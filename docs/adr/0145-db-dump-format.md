# ADR-0145: The portable dump, the copy engine and the verify of `seshatctl db` (dbtool)

Status: accepted, 2026-12-09 (M11.3, decision 31); built and proved on SQLite at both ends (stages 1 to 3: 49 focused
tests) and, since 2026-12-10 (Tier 3), against PostgreSQL 19 (stage 4 and the review fixes: 36 more tests, every table checksum equal on the
SQLite to PostgreSQL to SQLite round trip), see "Open points" and `docs/handoffs/m11-dbtool.md`. Plan: `docs/ideas/m11-postgres.md` 3.2 and 3.3 (the pathway), stale on
PostgreSQL versions, `json` columns and integer types; decisions in force: `docs/handoffs/m11-status.md`. The code is
`apps/server/src/dbtool/`. The CLI (`seshatctl db export|import|migrate|verify`) is a later step and only calls this library.

*Amended 2026-12-12 (end of Tier 4).* The CLI is built: `seshatctl db export|import|verify|migrate`, in both directions, calls this library
([ADR-0151](0151-seshatctl-db-commands.md); `docs/handoffs/m11-cli-matrix.md`). It takes the one-server lock for a whole run, makes a
backup first, and offers `--clean` for legacy rows that PostgreSQL refuses (the default, decision 8, is still to refuse and name the row);
a new save through the app no longer makes such a row, because of the input rule of [ADR-0156](0156-input-rule.md) (its limits are stated there). CI runs the
PostgreSQL tests of this library (`check-pg`, the `server-pg` project). The "Open points" below are dated 2026-12-10; what the CLI did
about each is in ADR-0151 and in the review notes `review-t4-R3.md`.

## Context
The move from SQLite to PostgreSQL, and back, must be safe for the life of the project (decision 27 e, ADR-0060). The
backup (`VACUUM INTO`) is readable by SQLite only and the mirror loses logins and connected apps. What is needed: a dump any
tool can read, a copy between any two databases behind the `Db` facade (ADR-0138), resumable, and a verify that proves the
target holds the same data by reading it again.

## Decisions
1. **A library on the facade.** It reads and writes only through `Db`/`Exec` (`rawRows`, `rawRow`, `rawExec`, `tx`), with
   SQL built by Drizzle's `sql` template and identifiers quoted by `sql.identifier`; no driver import, no `$client`, no
   module-level backend switch. The source of a copy is typed `Reader` (`kind`, `rawRows`, `rawRow`, plus
   `integrityCheck`): the compiler refuses a write to it.
2. **The table set is the Drizzle schema.** `columns.ts` describes every table in neutral terms (`TableSpec`: column name,
   kind, NOT NULL, primary key position, identity; the read key; parent tables) from `getTableConfig` of either dialect.
   The tool uses the SQLite module's specs for both backends; a test proves `schema.pg.ts` gives exactly the same specs.
   Columns are addressed by **name**, never position (column order differs in 8 tables, ADR-0139).
3. **Kinds**: `text`, `int`, `bool`, `real`, `json-text`. SQLite `text`/`integer`/`integer` boolean/`real`/`text` JSON
   map to them, and so do PostgreSQL `text`/`bigint`/`boolean`/`double precision`/`text` (`jsonText`). Another column
   class stops the tool with the column named.
4. **What is copied**: every schema table except `DERIVED` (the PostgreSQL search tables `readings_search` and
   `entities_search` of ADR-0140, named before they exist; FTS5 tables are not in the Drizzle schema) and, unless the caller
   keeps them, `sessions`. Everything else is copied, including the passphrase hashes, OAuth state and token hashes. A test
   lists the copied tables: a new table fails it until someone decides where it belongs.
5. **Order**: parents before children along the foreign keys, ties by name. A cycle, a self-reference (none today; one
   would need foreign keys deferred for the whole load) or a reference from a copied table to one that is not copied stops
   the tool.
6. **Reading**: by keyset pagination on the read key, `WHERE key > last ORDER BY key LIMIT 500`, composite keys as row
   values, never `OFFSET` and never a whole table in memory. The read key is the primary key, else the first unique index
   over NOT NULL columns (`identities (provider, subject)`). A PostgreSQL bigint beyond 2^53 makes the driver (db/pg.ts)
   refuse the whole result without naming anything; the batch is then read again with its integers cast to text (under
   another column name, so `ORDER BY` still sorts by the integer) and the row is refused like any unfit value.
7. **Key order is byte order on both ends.** SQLite compares text with BINARY. A PostgreSQL end must sort by code point: the
   builtin provider with `C`, `C.UTF-8` or `PG_UNICODE_FAST`, or libc `C`/`POSIX` (read from `pg_database`; PostgreSQL 19 has
   no `lc_collate`, and `datcollate` keeps the image's libc name under the builtin provider). Every reader also checks that
   each key is strictly above the one before it in UTF-8 byte order (not JavaScript's `<`, which orders UTF-16 code units)
   and stops otherwise.
8. **Values** (the neutral form): text and JSON text as the stored string (JSON is never parsed and re-serialised, so
   `{ "a" : 1.0 }` stays those bytes), integers as JSON numbers, booleans as `true`/`false`, reals as numbers, NULL as
   `null`. Refused, with table, row and column named: a value of the wrong type, a NUL character in text (PostgreSQL cannot
   store it), a lone surrogate (it cannot be encoded), JSON text that does not parse, JSON text that parses but holds a NUL
   or a lone surrogate in a string or an object key (it can only be spelled as an escape, `\u0000` or `\ud800`; SQLite keeps it,
   but PostgreSQL's jsonb refuses the whole document, 22P05 or 22P02, so every `jsonAt` and `jsonArrayHas` over its row fails there:
   the scan only looks for an escape when the text holds `\u`, walks the parsed document without recursion, and says "holds a NUL or
   a lone surrogate in a JSON string or key, which PostgreSQL's jsonb refuses"; an escaped valid pair is fine), an integer beyond
   2^53 - 1 (the
   drivers hand integers over as JavaScript numbers; SQLite gives 2^53 + 1 back as 2^53, so 2^53 itself is refused too),
   NaN or an infinity, NULL in a NOT NULL column, a SQLite boolean other than 0 or 1. `-0` and `0` are one value: the
   canonical line writes both as `0` and PostgreSQL's driver sends `-0` as `"0"`.
9. **The dump, format version 1**: a folder (mode 0700) with one file per table, `<table>.ndjson` (0600, created
   exclusively), and `manifest.json` (0600), written last, and only after each table's rows equal the database's own count (decision 14), so a
   folder without it is an unfinished dump. Each line of a
   table file is the **canonical line** of a row: the compact JSON array of its values in schema column order. The
   manifest (snake_case, as the wire names): `format: "seshatlas-dump"`, `format_version: 1`, `tool_version`,
   `source_backend`, `schema_hash`, `tables` in load order (`name`, `file`, `columns`, `key`, `rows`, `sha256` of the file,
   `checksum`), `sequences` (the largest value of each identity column) and `excluded` (schema tables not in the dump, with
   the reason). A reader refuses another `format_version`, and a manifest whose `file` is not `<table>.ndjson` (an edited manifest
   could trade the files of two tables with the same column kinds, and verify reads the same files). No timestamp: two exports
   of the same data are identical. A table file is read by splitting on "\n" only: Node's `readline` also splits on U+2028 and
   U+2029, which `JSON.stringify` leaves raw inside a string (found by a test, fixed). Only the newly read text is searched for
   the newline, and a line over 64 Mi characters is refused (`DUMP`) while it is still being read (characters, because that is what a
   line costs in memory; for non-Latin text it is up to about 192 MiB of file).
10. **Table checksum**: sha256 over the canonical lines of the table in key order, each followed by `"\n"`. A dump file is
   exactly those bytes, so its `sha256` equals its `checksum` and `sha256sum readings.ndjson` reproduces it without Seshatlas.
   The same data gives the same checksum from SQLite, PostgreSQL and a dump; that is what verify compares.
11. **Schema hash** (plan 3.2 step 2): sha256 over the sorted lines `(table, column, kind, nullable, primary key position)`
   of all schema tables; identical for both schema modules. `catalogLines` computes the same lines from a live catalog
   (`pragma_table_info`, `information_schema`): the catalog cannot tell JSON from text or (SQLite) a boolean from an
   integer, so a column stored as its kind's storage type takes the schema's kind, and anything else (another type, an
   unknown column or table) becomes `?<type>` and changes the hash. Left out: the Drizzle journal, the progress table, FTS5
   virtual tables and their shadow tables, `DERIVED`. Any difference refuses, with the columns named.
12. **The copy engine** (`copy`, and `importDump`, which is the same engine reading a dump). The target must be empty (no row
   in any schema table) or hold a progress table of an earlier run. Per table, per batch of 500: the batch is read first,
   then **one target transaction** inserts it and upserts `(table_name, last_key, rows_done, batch_hash, state)` in
   `_seshatlas_migrate`, a bookkeeping table the tool creates with portable DDL only after the target has passed the empty
   check (a refused target is left exactly as it was). A meta row (`table_name = ''`) records the
   schema hash and whether sessions are kept, and turns `done` only after the after-load step. An interrupted run is refused
   until the caller says `resume` (continue after the last committed batch) or `restart` (delete the rows of the tables the
   progress table names, children first, and start over; in one transaction that is rolled back, deleting nothing, when a
   table it names holds other rows than the run counted in its progress row (a batch and its progress row commit together, so
   somebody else wrote into it) or when any other table of the target holds rows; it works when the options or the tool
   version changed, `resume` does not). A finished run, run again with the same options and version, only verifies again. A
   **finished copy is never emptied** (review R-dbtool B1: it names every copied table, the app writes into the target from
   the day it is finished, and `restart` used to erase that work and verify green against the old source): a `restart` of it,
   or a run with other options or another version, is refused with `NOT_EMPTY` and no word about restarting; to copy again the
   person empties the database by hand. `batch_hash` is the sha256 of the batch's canonical lines, an audit value; the final
   verify is the guarantee. A `batch` that is not a positive integer is a `RangeError` at the top of `load`, `exportDump` and
   `verify`.
13. **After the load**: `afterLoad` sets every PostgreSQL identity sequence to the largest value (or to 1, not called, for an
   empty table); SQLite needs nothing, because `sqlite_sequence` follows explicit ids. Then the caller's `reindex(db)`
   rebuilds the derived search data (the search track owns it). The SQLite high-water mark of a purged top `seq` is not
   carried: the next id after a migration may reuse a purged one, which nothing depends on (FTS rows are deleted with the
   record).
14. **Verify**: for every copied table the row count and the checksum read from the source and again **from the target**,
   never from memory, and each database's own `SELECT count(*)` of the table (the target always, the source when it is a
   database; a dump source is not counted: the manifest `importDump` compares guards the files between export and import, and
   `exportDump` counts for itself, below): a reader defect that drops rows the same way for the copy and for both reads would
   give equal digests, so the table fails when a count differs from what its read returned (review R-dbtool S1).
   **An export counts too**: once a table's reader is done, `exportDump` asks the database for `SELECT count(*)` of it and refuses
   with `DUMP`, naming the table and the two numbers and no value, when it differs from the rows written, before any manifest
   exists. Without it a reader that drops rows gives a short dump that agrees with its own manifest and imports green (the
   `--via` path); a table that gains or loses rows while it is exported fails the same way, a value that changes does not show.
   An empty list of tables is refused, not ok. The target's schema lines; its own checks (`integrityCheck`: SQLite integrity and foreign keys);
   every identity sequence at or above its column's largest value (PostgreSQL: the sequence read as itself, `last_value` and
   `is_called`, which needs SELECT on it; a role without it fails as "cannot read the sequence (SQLSTATE 42501)", and
   `setval(seq, max + 1, false)` is fine); and the caller's `sampleCheck(source, target)` hook, where
   the app-level sampled round trips plug in later (plan 3.2 step 5; the interface only). `formatReport` prints the table of
   the plan; `ok` is false on any mismatch, and the CLI exits non-zero.
15. **Checks before a copy**: `preflight` returns named checks (source and target schema, text order of a PostgreSQL end,
   target reachable and empty, and the data fitness scan: `integrityCheck` plus every value of decision 8 and the key order,
   collected, at most 100). `copy` and `importDump` run the cheap ones themselves and stop at the first unfit value.
16. **Privacy.** No value reaches a message, an error or a progress callback. A row is named by its table, its ordinal in
   key order and those key columns that are generated ids (`id`, `seq`, `*_id`, and only when the value looks like one);
   tag names, aliases, provider subjects and token hashes are "not shown". V8's `JSON.parse` messages quote their input, so
   they are replaced by file and line; zod's by the path; a failed statement is reported by the `DbError` fields (kind,
   code, table, columns), never its message or cause. Progress callbacks carry table names and counts.
17. **The dump holds secrets** (passphrase hashes, OAuth token and code hashes, the instance settings, and sessions when
   kept): 0600 files in a 0700 folder, never logged. Encrypting it is the caller's: the same pipeline as the backup,
   `pipeline(tarStream(files), createGzip(), encryptTo(parseRecipients(...)), createWriteStream(out, { mode: 0o600, flags:
   'wx' }))` from `backup/tar.ts` and `backup/age.ts`, and `decryptBackup` to read it back.
18. **No randomness.** Order, batches and any later sampling ("every k-th row by key") are deterministic (P1).

## Deviations from the plan, and why
- JSON columns are PostgreSQL `text`, not `json` (decision 6 of the status file, ADR-0139), so there is no canonical-JSON
  problem: the text is copied byte for byte and the checksum covers it as stored.
- Integers are JSON numbers, not "decimal text": both are exact within 2^53, and every value beyond it is refused.
- The source is not opened read-only yet: `openSqliteDb` runs migrations and the FTS5 secure-delete command on open, so it
  writes. The library never writes to a source (decision 1); a read-only opener is proposed to the facade track (handoff).

- The tests of the app-written database (`testServer()`) take about 4.4 of 5.8 s at a load average of 27, 2.5 s at 8: that
  one test has an explicit 120 s timeout (the suite default is 20 s) with the figures in its comment.
- Not carried: SQLite's `sqlite_sequence` high-water mark of a purged top `seq` (decision 13). `seq` is only the FTS5
  rowid of readings and entities (grep of `apps/server/src`, 2026-12-09), deleted with the record.

## Open points
- Stage 4 is done (2026-12-09, T3-L4): the engine, the catalog queries, `setval`, the sequence reads and the bigint fallback ran against
  PostgreSQL 19. 36 tests (`pg.roundtrip.test.ts`, `pg.copy.test.ts`, `pg.verify.test.ts`, skipped without `SESHATLAS_TEST_DATABASE_URL`): SQLite,
  PostgreSQL, SQLite and PostgreSQL, SQLite, PostgreSQL with every table checksum equal, planted corruption caught, resume and restart after a kill;
  evidence, timings and mutations in `docs/handoffs/m11-dbtool.md`. The server changed two decisions: the live catalog (decision 11) reads primary keys
  from `pg_catalog`, because `information_schema` hides a table's constraints from a role that may only SELECT and the source was refused as another
  schema; and decision 7 gains a condition, the database must be UTF8, because a SQL_ASCII database with the builtin `C` locale passed the locale check.
- The independent review (R-dbtool, 2026-12-10) found one blocker and two should-fix items, all fixed with tests that were red first: the restart of a
  finished copy (decision 12), verify's independent count and then the export's (decision 14), the sequence read (decision 14), the manifest's file
  names and the line cap (decision 9), and the refusal of a bad `batch` or no tables (decisions 12 and 14). What it left open follows.
- The 36 PostgreSQL tests are skipped without a server and no job of the gate (`corepack pnpm check`, CI) sets `SESHATLAS_TEST_DATABASE_URL`: every
  PostgreSQL-specific path can regress behind a green check. A CI job with a `postgres:19` service running `src/dbtool`, or a switch that makes the skip a
  failure where the URL is expected, is the owner's to add.
- Not caught, by design or for want of a check (each is a limit to know, not a defect in a path that runs):
  - **Invalid UTF-8 in a SQLite text column** (a hand-edited or corrupted file) is read as U+FFFD by better-sqlite3 and copied as such; verify passes,
    because both reads decode alike, and so does `integrity_check`. The app itself shows the same U+FFFD. A fitness check could compare
    `length(CAST(col AS BLOB))` with the UTF-8 length of the value; until then it sits next to NUL and lone surrogates in decision 8.
  - **`-0` and `0` are one value**: node-pg sends `String(-0)`, which is `"0"`, and `JSON.stringify(-0)` is `"0"` too, so the canonical line cannot tell
    them apart (SQLite cannot keep `-0` in a REAL column anyway). Decision 8 says so.
  - **The schema hash covers columns, not constraints**: not foreign keys, unique indexes, CHECKs, defaults or collations, and the PostgreSQL facade's
    `integrityCheck` is `[]` by design (the server enforces its constraints). A PostgreSQL target created by hand without its constraints passes every
    check, and the app later runs without them. Comparing `pg_constraint` and the unique indexes with the Drizzle config would close it.
  - **Two runs into one target at once** are not stopped by the library: primary keys make the loser stop loudly (`unique 23505 ... after 0 rows`) and
    nothing is silently duplicated or skipped, but the person may then run `restart` while the winner still runs. The CLI must take a lock for the whole
    run (a session advisory lock on PostgreSQL, a file lock for SQLite).
  - **A text over about 2704 bytes that does not compress cannot be in a PostgreSQL btree entry** (SQLSTATE 54000), and SQLite indexes any size:
    `fitness` cannot predict it (compression decides), the copy stops at the load naming the table, with no value, and a restart finishes once the
    source is shorter. The app cannot write one (a tag stops at 64 characters), a hand-edited database could. A warning, not a refusal, on a value over
    2704 bytes in a primary key or unique index would be the only possible check.
  - **A live source** is read with one statement per batch and no snapshot: a row that changes during the copy shows up as a verify mismatch (verify
    reads the source again), a child whose parent arrived late as a foreign-key `LOAD` error or in `foreign_key_check`; writes after the verify are lost
    unless the server is stopped first, which is the CLI's step. An export refuses a table whose row count changed while it was read (decision 14), but a
    value that changes goes into the dump unnoticed: there is no source to read again at import.
  - **A read-only SQLite source** is not read-only before the library sees it: the library never writes to a source (the `Reader` type and the `readOnly()`
    proxy of the tests), but `openSqliteDb` runs the migrations, the FTS5 secure-delete insert and the `journal_mode` pragma on open, so an older source
    file (the person's only copy) is changed in place before the first row is read. `SqliteOptions.readonly` (open with `{ readonly: true }`, skip
    migrate, the secure-delete insert and the pragma; how a read-only connection behaves on a WAL file without a writable `-shm` is not verified) must
    exist before the CLI ships `migrate --from <sqlite>`; until then the CLI backs the file up first.
- Still unverified: a database beyond 92,061 rows, memory use as a bound, the `age` wrapping of a dump.

## Consequences
- A schema change that adds a table fails the copied-table list test until the table is placed (copied, `DERIVED`, or
  excluded with a reason). A new column kind stops the tool until `columns.ts` maps it.
- A new search or cache table must be added to `DERIVED` when it joins the schema, or it is copied.
- The progress table stays in a migrated database as the record of the run; the app ignores it.
