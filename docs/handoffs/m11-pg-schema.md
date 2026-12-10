# M11.1 track: the generated PostgreSQL schema, its baseline migration and the checks (2026-12-09)

Decision record: [ADR-0139](../adr/0139-pg-schema-generator.md). Index of M11: [m11-status.md](m11-status.md).

## What exists
| Path | What |
|---|---|
| `scripts/gen-pg-schema.mjs` (+ `.test.ts`, 48 tests) | `schema.sqlite.ts` to `schema.pg.ts` and to the switch `schema.ts` through the TypeScript AST; `--check`; `--in`, `--out`, `--switch` (all or none) |
| `apps/server/src/db/schema.sqlite.ts` | the hand-written SQLite schema, source of truth (renamed from `schema.ts`, ADR-0146) |
| `apps/server/src/db/schema.ts`, `backend.ts` (+ `backend.test.ts`, 20 tests) | GENERATED switch (`forBackend(sqlite.x, pg.x)` per table; constants and types re-exported) and the once-at-load backend decision; Biome skips the switch |
| `apps/server/src/db/schema.pg.ts` | GENERATED twin (header says so; Biome skips it) |
| `apps/server/src/db/pg-codecs.ts` | `jsonText<T>()`: JSON as PostgreSQL `text`, the bytes of `JSON.stringify`, except that a string value holding an unpaired surrogate or U+0000 is cleaned on write (`toJsonText`, T3-J: jsonb refuses such a document; object keys are not reached) |
| `apps/server/drizzle.pg.config.ts`, `apps/server/drizzle-pg/` | the PostgreSQL drizzle-kit config; `0000_baseline.sql` (41 tables) and `meta/` |
| `scripts/db-generate.mjs` (+ `.test.ts`, 12 tests) | the schema-change procedure in one command; `--check` in `pnpm check` |
| `apps/server/src/db/schema-pg-parity.test.ts` (43 tests) | proof 1: `getTableConfig` parity per table, and a compile-time row-type parity |
| `apps/server/scripts/pg-parity.ts`, `apps/server/src/db/schema-pg-catalog.test.ts` | proofs 2 and 3 against a real PostgreSQL 19 (test skipped without `SESHATLAS_TEST_DATABASE_URL`) |
| root `package.json` | `schemas:pg`, `schemas:pg:check`, `db:generate`; `node scripts/db-generate.mjs --check` in `check` after `schemas:check` |

## Evidence (2026-12-09, PostgreSQL 19.0 in a kiri container, drizzle-orm 0.45.4, drizzle-kit 0.31.11, pg 8.23.1)
1. **In process** (`vitest run apps/server/src/db/schema-pg-parity.test.ts`): 43 passed. Same export names; constants equal; for
   all 41 tables the same SQL name, column keys and names in order, nullability, primary keys (simple and composite, same names),
   `.unique()` names, defaults, enum values, foreign keys (columns, target, actions, names), index names, uniqueness, columns and the
   partial predicate (`locale IS NULL`); the type mapping (`SQLiteInteger` to `PgBigInt53`/`bigint`, `SQLiteBoolean` to
   `boolean`, `SQLiteReal` to `double precision`, `SQLiteTextJson` to a `text` custom column); the two `seq` keys are identity
   `byDefault`, no other column is; every identifier is at most 63 bytes (the longest FK name is 62). The row types are proven
   equal at compile time: changing one `jsonText<SettingsInput>` to `jsonText<string>` made `tsc` fail with `'settings'`.
2. **Catalog** (`tsx scripts/pg-parity.ts <url>`): a SQLite database built by the 18 real SQLite migrations against the PostgreSQL
   19 database built by `drizzle-pg` (`drizzle-orm/node-postgres/migrator`): **41 tables, no difference** in tables, columns,
   types, nullability, defaults, identity (`BY DEFAULT`), primary keys, foreign keys with actions, indexes with uniqueness and
   predicate. Left out on the SQLite side, by rule: `__drizzle_migrations`, `sqlite_sequence`, `readings_fts*`, `entities_fts*`.
   A negative control (a column's nullability, an index and a foreign key removed from the PostgreSQL side) was reported as three
   differences. **Column order differs in 8 tables** (`consent_records`, `entities`, `export_records`, `interpretations`,
   `oauth_clients`, `oauth_requests`, `readings`, `settings`): later `ALTER TABLE ADD` appends on SQLite. Copy by name.
3. **Values**: one row in each of the 41 tables through Drizzle's pg-core builders (parents first), read back equal through
   Drizzle and checked raw through `pg`: bigints at 2^41 + n (raw int8 is a string, Drizzle gives the number), booleans,
   `0.1 + 0.2` in double precision, JSON with key order `z, a, nested` stored as exactly `JSON.stringify(value)` (for every value that jsonb accepts: see the codec row above), Chinese text.
   Identity: explicit `seq` 2199023255667 accepted, `setval`, the next default is 2199023255668 (same for `entities`). That second
   row leaves every nullable column null (10 in `readings`, 9 in `entities`, most of them JSON): SQL NULL in a raw read, `null`
   through Drizzle, never the text `'null'`. The scratch database is dropped after each run.
4. `corepack pnpm --filter @seshatlas/server typecheck` green; Biome clean on these paths; `corepack pnpm schemas:pg:check` and
   `node scripts/db-generate.mjs --check` pass. `db:generate` was run end to end in a scratch copy with two new columns on
   `tags` (an integer and a `bool()` with a default): it wrote `drizzle/0018_tag_weight.sql` and `drizzle-pg/0001_tag_weight.sql`
   (`bigint`, `boolean DEFAULT false NOT NULL`), released the lock, and the check passed.

## For the next agent
- A schema change: `mkdir apps/server/drizzle/.lock`, edit `schema.sqlite.ts`, `corepack pnpm db:generate --have-lock --name <what>`,
  read both new SQL files, run the server tests, `rmdir apps/server/drizzle/.lock` (AGENT-RULES, "Working in a shared tree").
- The proof against PostgreSQL: `SESHATLAS_TEST_DATABASE_URL=postgres://... corepack pnpm exec vitest run --project server
  apps/server/src/db/schema-pg-catalog.test.ts`, or `corepack pnpm --filter @seshatlas/server exec tsx scripts/pg-parity.ts <url>`.
- Done since: the rename and the switch (ADR-0146; evidence below). Still to do elsewhere: a runtime migrator, the `server-pg` Vitest
  project (it must clear the database variables for the SQLite project), and the PostgreSQL search tables (paired migrations).
- drizzle-kit 0.31 quirks met: an absolute `out` gets `./` prefixed, and an error can exit 0 (the check handles both).

## The switch (ADR-0146, 2026-12-09)
`backend.test.ts` loads the modules afresh under an environment and proves every one of the 41 tables is the SQLite object, or
the PostgreSQL twin when `SESHATLAS_DATABASE_URL` or `_URL_FILE` is set, with the SQLite static types (compile-time, with a
`@ts-expect-error` control). The same was run in real processes (tsx and an esbuild bundle) in both modes. `db:generate --check`
and `schemas:pg:check` fail on a hand-edited switch and on a table added to `schema.sqlite.ts` without regenerating (tests and
scratch-copy runs). `drizzle-kit generate` for SQLite against the retargeted config prints "No schema changes". `check-user-scope`
counts 301 statements (123 annotated) before and after.
