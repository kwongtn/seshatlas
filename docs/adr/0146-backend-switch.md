# ADR-0146: The backend switch: schema.sqlite.ts, a generated schema.ts, and db/backend.ts

Status: accepted, 2026-12-09 (M11.1, AGENT-RULES decision 31). The shape was decided in [ADR-0138](0138-db-facade.md) and
`docs/handoffs/m11-status.md` decision 4: static types stay SQLite, and the same Drizzle builder code runs on both backends by
swapping the table objects at module load. Generator: [ADR-0139](0139-pg-schema-generator.md).

## Decisions
1. **Three schema files.** `db/schema.sqlite.ts` is the hand-written schema and the source of truth (renamed from `schema.ts`).
   `db/schema.pg.ts` is its generated PostgreSQL twin (ADR-0139). `db/schema.ts` is a **generated switch**, so the 200-odd files
   that import `./schema.js` are unchanged. A schema change edits `schema.sqlite.ts` under the lock and runs
   `corepack pnpm db:generate`, which writes both migrations and both generated files; `corepack pnpm check` fails when any is stale.
2. **`db/backend.ts` decides once**, when the module loads, from `process.env`: PostgreSQL when `SESHATLAS_DATABASE_URL` or
   `SESHATLAS_DATABASE_URL_FILE` is set and not empty, else SQLite. It imports nothing (the switch imports it). It exports
   `backend`, `forBackend(sqlite, pg)` (the PostgreSQL object cast to the SQLite type when `backend` is `pg`),
   `assertBackend(config)` (throws, naming both values and printing no configuration, when `config.database` disagrees with the
   loaded tables; the opener calls it, `context.ts`, agent N2) and `backendFor(env)`, the rule itself, which only the test uses.
3. **`config.ts` repeats the rule** on the `env` it is given, and then reads and validates the URL. The two cannot disagree for a
   configuration that loads: `backend.test.ts` checks 11 environments against `loadConfig` (unset, empty, URL, URL file, both, and
   four that config refuses with a `ConfigError`: a blank URL, a non-URL, a blank file, a missing file). A set but invalid URL
   stops the boot; it never starts on SQLite. A test or script that builds its own configuration is what `assertBackend` catches.
4. **The switch is generated** (`gen-pg-schema.mjs`, `generateSwitch`). Every export of `schema.sqlite.ts` is classified by the
   AST: a `sqliteTable(...)` becomes `export const t: typeof sqlite.t = forBackend(sqlite.t, pg.t)`; a constant of plain data
   (a literal, or an array or object of literals, with or without `as const`) and every exported type or interface are
   re-exported from `schema.sqlite.js` as they are. **Anything else fails with its line**: an alias of a table, a call, a spread, a
   function, a class, an enum, a destructuring, `let`, `export { }`, `export *`, `export default`, and a table named `forBackend`, `pg` or
   `sqlite`. The switch cannot tell whether such an export must differ between the backends, so a person extends the classifier.
   `--in`, `--out` and `--switch` go together, so a run on other files never writes the repository's.
5. **Who imports what.** Everything imports `./schema.js`. Code that needs both schemas imports `schema.sqlite.js` and
   `schema.pg.js` by name and never the switch or `backend.js`: `dbtool/**`, `apps/server/scripts/*`, the parity tests and
   `pg.test.ts`. No guard enforces it yet.

## Consequences
- The switch always loads both schema modules: about 20 ms more at process start, and `drizzle-orm/pg-core` is in the server bundle
  (measured on the esbuild bundle, median of 25 runs: 58.9 ms with `schema.sqlite.ts` alone, 79.9 ms with the switch).
- The backend is fixed for the life of the process. A test of the other backend loads a fresh module registry
  (`vi.resetModules()`, as `backend.test.ts` does) or starts a process. **The `server` Vitest project must clear
  `SESHATLAS_DATABASE_URL` and `SESHATLAS_DATABASE_URL_FILE`** (agent N3), or a developer's shell would swap the tables under SQLite tests.
- `db/open.ts` and `db/sqlite.ts` still pass the switch to `drizzle({ client, schema })`; they are the SQLite driver and should import
  `schema.sqlite.js` (harmless today: only the relational API reads it, and the db-access guard bans that).
- A table added to `schema.sqlite.ts` without regenerating fails `db:generate --check` and `schemas:pg:check` (both files named);
  so does a hand edit of the switch.

## Not done here
Calling `assertBackend` from `context.ts` (N2); a rule in `scripts/check-db-access.mjs` that keeps the tools off the switch;
the `server-pg` Vitest project (N3).
