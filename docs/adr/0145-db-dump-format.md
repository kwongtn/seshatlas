# ADR-0145: The portable dump, the copy engine and the verify of `seshatctl db` (dbtool)

Status: accepted, 2026-12-09 (M11.3, decision 31); built and proved on SQLite at both ends (stages 1 to 3: 49 focused
tests) and, since 2026-12-10 (Tier 3), against PostgreSQL 19 (stage 4: 31 more tests, every table checksum equal on the
SQLite to PostgreSQL to SQLite round trip), see "Open points" and `docs/handoffs/m11-dbtool.md`. Plan: `docs/ideas/m11-postgres.md` 3.2 and 3.3 (the pathway), stale on
PostgreSQL versions, `json` columns and integer types; decisions in force: `docs/handoffs/m11-status.md`. The code is
`apps/server/src/dbtool/`. The CLI (`seshatctl db export|import|migrate|verify`) is a later step and only calls this library.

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
   store it), a lone surrogate (it cannot be encoded), JSON text that does not parse, an integer beyond 2^53 - 1 (the
   drivers hand integers over as JavaScript numbers; SQLite gives 2^53 + 1 back as 2^53, so 2^53 itself is refused too),
   NaN or an infinity, NULL in a NOT NULL column, a SQLite boolean other than 0 or 1.
9. **The dump, format version 1**: a folder (mode 0700) with one file per table, `<table>.ndjson` (0600, created
   exclusively), and `manifest.json` (0600), written last, so a folder without it is an unfinished dump. Each line of a
   table file is the **canonical line** of a row: the compact JSON array of its values in schema column order. The
   manifest (snake_case, as the wire names): `format: "seshatlas-dump"`, `format_version: 1`, `tool_version`,
   `source_backend`, `schema_hash`, `tables` in load order (`name`, `file`, `columns`, `key`, `rows`, `sha256` of the file,
   `checksum`), `sequences` (the largest value of each identity column) and `excluded` (schema tables not in the dump, with
   the reason). A reader refuses another `format_version`. No timestamp: two exports of the same data are identical. A table file is
   read by splitting on "\n" only: Node's `readline` also splits on U+2028 and U+2029, which `JSON.stringify` leaves
   raw inside a string (found by a test, fixed).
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
   progress table names, children first, and start over; in one transaction that is rolled back, deleting nothing, when any
   other table of the target holds rows; it works when the options or the tool version changed, `resume` does not). A finished run only verifies again. `batch_hash` is the sha256 of
   the batch's canonical lines, an audit value; the final verify is the guarantee.
13. **After the load**: `afterLoad` sets every PostgreSQL identity sequence to the largest value (or to 1, not called, for an
   empty table); SQLite needs nothing, because `sqlite_sequence` follows explicit ids. Then the caller's `reindex(db)`
   rebuilds the derived search data (the search track owns it). The SQLite high-water mark of a purged top `seq` is not
   carried: the next id after a migration may reuse a purged one, which nothing depends on (FTS rows are deleted with the
   record).
14. **Verify**: for every copied table the row count and the checksum read from the source and again **from the target**,
   never from memory; the target's schema lines; its own checks (`integrityCheck`: SQLite integrity and foreign keys);
   every identity sequence at or above its column's largest value; and the caller's `sampleCheck(source, target)` hook, where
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
- Stage 4 is done (2026-12-09, T3-L4): the engine, the catalog queries, `setval`, `pg_sequence_last_value` and the bigint fallback ran against
  PostgreSQL 19. 31 tests (`pg.roundtrip.test.ts`, `pg.copy.test.ts`, `pg.verify.test.ts`, skipped without `SESHATLAS_TEST_DATABASE_URL`): SQLite,
  PostgreSQL, SQLite and PostgreSQL, SQLite, PostgreSQL with every table checksum equal, planted corruption caught, resume and restart after a kill;
  evidence, timings and mutations in `docs/handoffs/m11-dbtool.md`. The server changed two decisions: the live catalog (decision 11) reads primary keys
  from `pg_catalog`, because `information_schema` hides a table's constraints from a role that may only SELECT and the source was refused as another
  schema; and decision 7 gains a condition, the database must be UTF8, because a SQL_ASCII database with the builtin `C` locale passed the locale check.
- A text over about 2.7 KB that does not compress cannot be in a PostgreSQL btree entry (SQLSTATE 54000), and SQLite indexes any size: `fitness` does not
  look ahead for it, the copy stops at the load and names the table only. The app cannot write one (a tag stops at 64 characters), a hand-edited database could.
- Still unverified: a database beyond 92,061 rows, memory use as a bound, a live changing source, the `age` wrapping of a dump, and
  `pg_sequence_last_value` for a role without USAGE or SELECT on the sequence (it returns NULL, which reads as 0). The Status line above predates stage 4.
- The PostgreSQL facade's `integrityCheck` is `[]` by design (the server enforces its constraints); verify therefore has
  no foreign-key check of its own on a PostgreSQL target.
- A read-only SQLite opener: `openSqliteDb` migrates and writes the FTS5 secure-delete command on open. Proposed to the
  facade owner: `SqliteOptions.readonly` (open with `{ readonly: true }`, skip migrate, the secure-delete insert and the
  journal-mode pragma). How a read-only connection behaves on a WAL file without a writable `-shm` is not verified.

## Consequences
- A schema change that adds a table fails the copied-table list test until the table is placed (copied, `DERIVED`, or
  excluded with a reason). A new column kind stops the tool until `columns.ts` maps it.
- A new search or cache table must be added to `DERIVED` when it joins the schema, or it is copied.
- The progress table stays in a migrated database as the record of the run; the app ignores it.
