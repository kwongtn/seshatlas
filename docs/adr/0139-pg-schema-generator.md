# ADR-0139: The PostgreSQL schema is generated from schema.sqlite.ts; one baseline migration; the checks that keep them in step

Status: accepted, 2026-12-09 (M11.1, AGENT-RULES decision 31). Updated the same day by [ADR-0146](0146-backend-switch.md): the
SQLite schema is now `schema.sqlite.ts` (this text says so throughout), and `schema.ts` is a generated switch that the same
generator writes. The mapping rules were decided by the orchestrator after an
advisor review (`docs/handoffs/m11-status.md`, decisions 6 and 7). Plan: `docs/ideas/m11-postgres.md` 4.1 and 5.1; the
pathway: [ADR-0060](0060-sqlite-postgres-migration-pathway.md). Evidence: `docs/handoffs/m11-pg-schema.md`.

## Decisions
1. **`apps/server/src/db/schema.sqlite.ts` is the source of truth** (renamed from `schema.ts`). `scripts/gen-pg-schema.mjs` writes
   `apps/server/src/db/schema.pg.ts` from it (generated, never edited; Biome skips it) and, since ADR-0146, the backend switch
   `apps/server/src/db/schema.ts`. The input and output paths are arguments (`--in`, `--out`, `--switch`, all three or none).
2. **How it generates.** The TypeScript compiler parses the source (an AST, not regex). Every construct is checked against a
   small vocabulary and the output is the source text with exact edits on the dialect words only. Comments, constants
   (`ROLES`, `INSTANCE_ID`), type imports from `@seshatlas/core` and every `$type<...>` generic pass through verbatim. The output
   is deterministic. A construct outside the vocabulary fails the generator with `<file>:<line>: <problem>`: a new construct
   is decided on purpose, never guessed.
3. **The vocabulary (plan 4.1, now enforced on the SQLite side).** Imports: `index`, `integer`, `primaryKey`, `real`,
   `sqliteTable`, `text`, `uniqueIndex` from `drizzle-orm/sqlite-core` (no aliases), `sql` from `drizzle-orm`, anything from
   other modules. Top level: imports, `const` statements, types and interfaces (no functions, classes or re-exports). Columns:
   `text(name[, { enum }])`, `integer(name[, { mode: 'number' | 'boolean' }])`, `real(name)`, the helpers `bool(name)` and
   `json<T>(name)` exactly as defined today; methods `.notNull()`, `.primaryKey()`, `.primaryKey({ autoIncrement: true })` on an
   integer, `.unique()`, `.default(constant)`, `.references(() => t.col[, { onDelete, onUpdate }])`, `.$type<T>()`. A default is a
   boolean, a number, a string, or ``sql`'text'` `` for text and json columns (never a function such as `CURRENT_TIMESTAMP`).
   Table extras: `index`/`uniqueIndex(name).on(t.a, ...)[.where(sql`...`)]` with a plain predicate over columns, and
   `primaryKey({ columns })`. Refused, with the line: `blob`, `numeric`, `customType`, views, `mode: 'timestamp'`, generated
   columns, `$defaultFn`, `foreignKey()`, `check()`, collations, a builder used outside a table, and any table, column or index
   name over 63 bytes (PostgreSQL truncates silently).
4. **The mapping.** `sqliteTable` is `pgTable`; table names, export names, column keys and column names are kept, so the same
   Drizzle builder code runs on both table sets (a compile-time test proves the `$inferSelect` and `$inferInsert` types of every
   table are the same).
   - **Every `integer()` is `bigint(name, { mode: 'number' })`, never int4**: `quota_bytes`, sizes and the `*_ms` epoch columns pass
     2^31; JavaScript numbers are exact to 2^53. Drizzle maps the driver's int8 string to a number.
   - `integer(name, { mode: 'boolean' })` and `bool()` are `boolean(name)`; defaults `true`/`false` stay.
   - `real` is `doublePrecision` (Drizzle's pg `real` is a 4-byte float).
   - The two `seq` keys (`integer().primaryKey({ autoIncrement: true })`) are
     `bigint(name, { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity()`: **BY DEFAULT**, not ALWAYS, so a migration
     can insert the SQLite values and then call `setval` (proven in the round trip).
   - **`json<T>()` is a PostgreSQL `text` column with a codec** (`jsonText<T>()` in the hand-written `pg-codecs.ts`: a Drizzle
     `customType` with `toDriver: JSON.stringify`, `fromDriver: JSON.parse`, and the same `$type<T>()`). **This deviates from the
     plan's "`json`, not `jsonb`" (5.1, 5.3):** PostgreSQL `json` has no equality operator, so `DISTINCT`, `GROUP BY`, `UNION` and
     `eq()` on such a column fail; `jsonb` reorders keys and drops whitespace. Text holds what SQLite holds byte for byte, so the
     mirror and a dump stay identical, except that inside strings an unpaired surrogate becomes U+FFFD and U+0000 is removed
     (`toDriver` is `toJsonText`: `JSON.stringify`, and when its output holds an escape of either, once more with `wellFormed` of
     `@seshatlas/core` on every string value). PostgreSQL's jsonb refuses such a document, the fragments of `db/fragments.ts` cast whole
     columns, and the strings are a person's or an app's text, so one reader label would fail other accounts' queries (review R-port,
     B1, S1, S2). Object keys are not reached by that replacer (the keys we write are field names and ids, not audited column by
     column; the dump preflight, ADR-0145 decision 8, reports a document that holds one). SQLite's `json<T>()` is untouched: it
     never casts, and keeps its bytes. Filtering
     inside JSON stays forbidden on both sides (plan 4.1).
   - `text` with `{ enum }` stays text: no PostgreSQL enum types and no CHECK constraints (SQLite has none). Defaults keep their
     meaning (`'[]'` stays a text literal). Foreign keys with their actions, composite primary keys, indexes, unique indexes and the
     partial unique index keep their names; its predicate `locale IS NULL` is valid on both.
5. **Migrations.** `apps/server/drizzle.pg.config.ts` (`dialect: 'postgresql'`, out `./drizzle-pg`). The PostgreSQL history is
   **one baseline at cutover**, `drizzle-pg/0000_baseline.sql`, equal to the SQLite schema after `0017_mm3c_entity_spellings`; it
   is not a replay of the SQLite steps. **From then on every SQLite migration has a PostgreSQL twin with the same tag suffix, in
   the same order** (`drizzle/0018_x.sql` and `drizzle-pg/0001_x.sql`). `scripts/db-generate.mjs` holds the pair
   (`BASELINE = { sqlite: '0017_mm3c_entity_spellings', pg: '0000_baseline' }`).
6. **One command for a schema change: `corepack pnpm db:generate [--name x] [--custom]`.** Under `apps/server/drizzle/.lock`
   (`mkdir`, waits 30 s and retries while it is held, always `rmdir`, also on failure; `--have-lock` when you already hold it
   because you edited `schema.sqlite.ts` under it) it runs the SQLite `drizzle-kit generate`, rewrites `schema.pg.ts`, runs the
   PostgreSQL generate with the same name, formats the meta files with Biome, and runs the check. A SQLite migration that
   PostgreSQL does not see (FTS5 DDL, say) gets an explicit empty twin with a comment to fill in. `--custom` makes both custom.
7. **`corepack pnpm check` runs `node scripts/db-generate.mjs --check`** right after `schemas:check`. It fails when `schema.pg.ts`
   differs from a fresh generation, when the two histories are not paired after the baseline (either direction), or when
   `drizzle-kit generate` would write a new PostgreSQL migration. The last is tried in a temporary copy of `drizzle-pg` that is
   removed; it accepts only drizzle-kit's explicit "No schema changes" because drizzle-kit 0.31 can print an error and exit 0, and
   it runs with a relative `out` because drizzle-kit 0.31 prefixes `./` to an absolute one. About 2 seconds.
   `corepack pnpm schemas:pg` and `schemas:pg:check` run the generator alone (the check prints a diff and the fix).

## Consequences
- **Column order differs** between a migrated SQLite database and the PostgreSQL baseline in 8 tables: SQLite's `ALTER TABLE ADD`
  appends, the baseline follows declaration order. `seshatctl db migrate` (M11.3) and anything else that copies rows must go by
  column name, never by position. The twin keeps declaration order (reordering it would break the parity with `schema.sqlite.ts`).
- The SQLite FTS5 tables (`readings_fts`, `entities_fts` and their shadow tables) have no twin: PostgreSQL search tables are M11.2
  (ADR-0140) and will arrive as PostgreSQL migrations of their own, paired with SQLite twins or explicit empty ones. *(Amended
  2026-12-12: they arrived as ADR-0150 says, in one PostgreSQL-only migration, `0001_search`, with no SQLite twin and no empty one;
  see the dated paragraph at the end.)*
- A schema change now writes two migrations under the same lock, and a stale twin fails the build. An agent who needs a construct
  outside the vocabulary must extend the generator, its tests and this ADR on purpose.
- `pg` (8.23.1) and `@types/pg` are dependencies of `@seshatlas/server`, as the plan's question 8 allowed.

## Not done here
A runtime PostgreSQL migrator with an advisory lock and `seshatctl db migrate`; the `server-pg` Vitest project
(`schema-pg-catalog.test.ts` is skipped until `SESHATLAS_TEST_DATABASE_URL` is set). Done since: the rename and the switch module
(ADR-0146), and copying `drizzle-pg/` into `dist/` (ADR-0143).

*Amended 2026-12-12 (end of Tier 4).* Done since the paragraph above: the runtime migrator with its lock (ADR-0143) and the `server-pg`
Vitest project (Tier 3); `seshatctl db migrate` (Tier 4, ADR-0151); and the search tables, which are **not** paired migrations: `0001_search`
is a PostgreSQL-only migration (ADR-0150 decision 1), `scripts/db-generate.mjs` leaves its tag (`PG_ONLY`) out of the pairing, and the two
journals no longer have the same length after the baseline. What this ADR says about column order is unchanged: a copy goes by column
name, never by position.
