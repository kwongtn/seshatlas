# Brief L: the `dbtool` library, the portable dump, the copy engine and the verify (M11.3, library only; no CLI yet)

First read /private/tmp/claude-501/s/361461587217/scratchpad/m11/briefs/common-rules.md (binding).
You may spawn subagents (any depth) for independent pieces; give them the common rules. Design and integrity-critical code: Opus. Plain collection: Haiku.

## Goal
`apps/server/src/dbtool/` is a library that, given databases opened through the async facade (`Db`/`Exec`, `docs/handoffs/m11-contracts.md`), can:
1. **export** any `Db` to a portable dump: one NDJSON file per table plus `manifest.json`;
2. **import** a dump into an EMPTY `Db`;
3. **copy** one `Db` to another table by table (the engine behind `seshatctl db migrate`, in both directions), in batches, with a progress table, resumable and idempotent;
4. **verify** source against target: row counts, per-table checksums computed on the source AND again by re-reading the target, key-order, foreign keys, sequences;
5. **preflight and data-fitness checks** with plain messages that name table and primary key and never a value.
Proven now with SQLite on both ends. The PostgreSQL ends (agent B is building `db/pg.ts` and `openPgDb`, the PostgreSQL 19 driver, right now) must work through the same interfaces: write the
PostgreSQL-gated tests now (gated on `SESHATLAS_TEST_DATABASE_URL`, the way `apps/server/src/db/schema-pg-catalog.test.ts` is) and make them run as soon as `openPgDb` lands (check `git log` for it; do not wait for it,
and do not edit `db/*`).

## Read first
- Plan: `docs/ideas/m11-postgres.md` sections 3.1 to 3.3 (the pathway: preflight, backup first, copy, verify, resume, reverse) and 5.3. It is stale on: PostgreSQL versions (19 only), `json` columns (they are `text` on
  PostgreSQL, so JSON text is copied byte for byte and there is no canonical-JSON problem), integers (every integer is `bigint` there), OrbStack (kiri). Decisions in force: `docs/handoffs/m11-status.md`.
- `docs/adr/0139-pg-schema-generator.md`, `docs/handoffs/m11-pg-schema.md` (the schema twin; column ORDER differs from a migrated SQLite database in 8 tables: always address columns by NAME; `apps/server/scripts/pg-parity.ts`
  builds one row per table for all 41 tables: reuse it as your fixture instead of inventing one), `apps/server/src/db/schema.ts` and the generated `schema.pg.ts`.
- `docs/handoffs/m11-contracts.md` and `apps/server/src/db/{exec,facade,sqlite}.ts`: how to query (`await db.rows(db.select()...)`), transactions (`db.tx`, no I/O inside a body, a failed statement dooms its transaction), `DbError`.
- Collector facts on the lifecycle: /private/tmp/claude-501/s/361461587217/scratchpad/m11/c4-boot-config.md (backup, mirror, boot).

## Design constraints (from the plan and the owner's decisions; deviate only with a reason in the ADR)
- The table set is the Drizzle schema's tables (both dialect schemas are imported EXPLICITLY, `db/schema.sqlite` or today's `db/schema` and `db/schema.pg`; the tool never uses the module-level backend switch).
  Derived data is never copied: FTS5 virtual tables are not in the Drizzle schema; PostgreSQL search tables (agent E's `search_*`, see `docs/adr/0140-*` when it lands) and any other derived table go on one explicit `DERIVED` list. A test fails
  when a schema table is neither copied nor on a documented exclusion list, so a future table cannot be forgotten. `sessions` is dropped by default (a flag keeps them); everything else is copied, including the passphrase hash,
  OAuth state and token hashes (the dump therefore holds secrets: files 0600 in a 0700 folder, never logged, and the hand-back must say how an `age` recipient could wrap it: the backup code is `apps/server/src/backup/age.ts`).
- Order: topological from the foreign-key graph (a test fails on a cycle; decide self-references). Rows are read in primary-key order by KEYSET pagination (`WHERE pk > last ORDER BY pk LIMIT n`, composite keys lexicographically), batch 500,
  never `OFFSET`, never a whole table in memory. Text order must be byte order on both backends (PostgreSQL databases are created with the builtin `C.UTF-8` locale for exactly this; `scripts/pg.mjs` does it).
- Dump values: text as a string, integers as JSON numbers (refuse any value beyond 2^53: say table and key), booleans as `true`/`false`, reals as numbers (NaN/Infinity refused), JSON columns as the stored TEXT, never re-serialised, NULL as `null`.
  Rows are JSON arrays or objects in a fixed column order of the SCHEMA (by name). `manifest.json`: format version, tool version, schema hash, per-table file, row count, sha256 of the file and the table checksum, the sequences.
- Schema hash (plan 3.2 step 2): sha256 over sorted `(table, column, kind, nullable, pk)` from the Drizzle schema; it must be IDENTICAL for the SQLite and the PostgreSQL schema modules (kind = neutral: text, int, bool, real, json-text), and a second function computes it from a live catalog
  (`pragma table_info` / `information_schema`) so the target can be checked. Any difference refuses.
- Table checksum: sha256 over the canonical rows (the neutral values above, schema column order, one JSON line per row) in primary-key order. It must come out identical from SQLite and from PostgreSQL for the same data (that is the test of the whole design).
- Progress table `_seshatlas_migrate` on the target, one row per table `(table, last key, rows, batch hash)` written in the SAME transaction as each batch; `resume` continues after the last committed batch, `restart` drops only what a previous migrate created.
  Re-running on a finished copy only re-verifies. The target must be empty (only bookkeeping tables) or the copy refuses.
- After the load: a per-backend hook (`afterLoad(db)`): PostgreSQL sets every identity sequence above its maximum (`setval`), SQLite needs nothing (check that `sqlite_sequence` follows explicit ids). A caller-supplied `reindex(db)` rebuilds the derived search data
  (the search track owns it; you only call it). A caller-supplied `sampleCheck(source, target)` hook is where the app-level sampled round trips will plug in later; define the interface, do not implement it.
- Data fitness scan of the source (`db.integrityCheck()` plus yours): every value has the type its column declares, no NUL byte in text (PostgreSQL cannot store it), every string is well formed UTF-16 (`isWellFormed()`; a lone surrogate cannot be encoded),
  every JSON-text column parses, integers within 2^53, foreign keys valid. Failures name table and primary key, never the value.
- Privacy: no value, name, text or token in any log line, error or progress output. Use the `DbError` rules (no cause, no query text, no parameters). Progress callbacks carry counts only.
- No randomness anywhere (`scripts/check-no-randomness.mjs` guards the tree; sampling is "every k-th row by key", deterministic).
- Read-only source: the source `Db` is only ever read; for a SQLite FILE source the tool opens it read-only (tell the caller how; the opener lives in `db/sqlite.ts`: if it cannot open read-only, report it and propose the minimal change to the facade agent B via your hand-back, do not edit it).

## Deliver in stages, committing each
1. `dbtool/columns.ts` (neutral column kinds from `getTableConfig` of either dialect), `schema-hash.ts`, `order.ts`, `format.ts` (row encode/decode, NDJSON writer/reader, manifest read/validate with unknown-version refusal), `checksum.ts`, `fitness.ts`; unit tests; `docs/adr/0145-db-dump-format.md`.
2. `export.ts` and `import.ts` on SQLite, with the one-row-per-table fixture and a realistic seeded database (`apps/server/src/test/harness.ts` + `apps/server/src/perf/seed.ts`): SQLite -> dump -> fresh SQLite, all 41 tables, checksums equal.
3. `copy.ts` (batches, progress table, resume/restart/idempotent re-run, killed halfway test) and `verify.ts` (the table the plan prints, non-zero on any mismatch, checksums re-read from the target, planted-corruption tests: change one value on the target, drop one row, shift a sequence).
4. The PostgreSQL-gated tests: SQLite -> PostgreSQL -> SQLite round trip with every checksum equal (this is the standing test of plan 3.3), run when `openPgDb` exists.
5. `docs/handoffs/m11-dbtool.md`: what exists, the API, the commands to re-run proofs, open points (flags for the CLI agent: `--dry-run`, `--via`, `--keep-sessions`, `--from/--to`), what you did not verify.

## Your paths
`apps/server/src/dbtool/**` (new), `docs/adr/0145-db-dump-format.md`, `docs/handoffs/m11-dbtool.md`. Not yours: `db/*`, `lib.ts`, `packages/cli` (the CLI wiring is a later agent's), `apps/server/src/search/*`.
The db-access guard (agent J, in progress) treats `dbtool/**` as a named adapter: it may import both schemas, `db/sqlite` and `db/pg`, but it still goes through `Db`/`Exec` (no sync terminals, no `$client`, no raw `BEGIN`).
The portability guard (agent K) lists `dbtool/**` as an adapter for the PostgreSQL driver import pattern. Expected red checks that are NOT yours: whatever other agents leave unfinished in `db/*`, `search/*`, `config.ts`.
