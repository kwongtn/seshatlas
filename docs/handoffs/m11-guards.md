# M11 guards: user scope, mutation proof and SQL portability for two schemas and two backends

Agent K, 2026-12-09. The three repo guards accept the facade shapes (`await db.rows(db.select()...)`), the schema split
(`schema.sqlite.ts` + a switch `schema.ts` + the generated `schema.pg.ts`) and the PostgreSQL adapter files, on today's
tree and after the M11.0 conversion. Contract: `docs/handoffs/m11-contracts.md` sections 3, 8 and 10.

## What changed

**`scripts/check-user-scope.mjs`**
- Tables imported from `schema`, `schema.sqlite`, `schema.pg` or `backend` (with or without `.js`) are resolved. Before,
  only `schema(.js)?` was, so a table imported from `schema.pg.js` went unchecked.
- User tables come from the `sqliteTable` calls of `db/schema.sqlite.ts` and `db/schema.ts`, whichever exist, merged.
  Both files are skipped as sources. If no table with a `user_id` column is found, the guard throws instead of passing
  every statement (a switch-only `schema.ts` would otherwise blind it).
- The header documents that the terminal does not matter (the statement holding `.from(T)` is judged) and that the
  relational API `db.query.<table>.findMany()` is invisible. `Exec` does not offer that API, and
  `scripts/check-db-access.mjs` bans it.
- New tests:
  - `db.row`, `db.rows`, `db.exec`, `tx.exec` inside `db.tx`, and `.limit(1)` on `users` through `db.row`;
  - a builder kept in a variable, and a helper that returns a builder;
  - imports from `schema.pg.js`, `schema.sqlite.js` and `backend.js`, including a namespace import;
  - a switch `schema.ts` with the tables in `schema.sqlite.ts`, and the throw when no user table is found.

  The facade-shape tests passed against the old script too, so they lock existing behaviour. The import and schema-split
  tests failed against it.

**`scripts/mutation-user-scope.mjs`**
- Every selected mutation is checked on disk before vitest runs. A missing file reports `STALE: <file> does not exist`,
  an anchor that matches 0 or 2+ times reports `STALE ANCHOR (matches N times ...)`, and either way the exit code is
  non-zero. Before, a moved file was never transformed, so it reported SURVIVED.
- The main code only runs when the file is the entry point, so `staleness()` can be imported. The new
  `scripts/mutation-user-scope.test.ts` tests it on a fixture. It deliberately does not check the real anchors, which
  would put the proof into `pnpm check`.
- A comment lists the anchors that contain a synchronous terminal: only `interpretation-accept` (it ends in `.get()?.i;`).
  All 16 anchors match exactly once today (checked with `staleness()` against the tree on 2026-12-09).

**`scripts/check-sql-portability.mjs`** (the baseline JSON is unchanged)
- A pattern may carry `adapters`, a path regex for the files where the pattern is the point. `check()` exempts them,
  and `--report` still counts them. Absent files cost nothing: there are no baseline lines and no "does not exist" notes.
- `pg-driver-import` (gated) covers `from`, bare `import` and `import()` of `pg`, `pg-*`, `postgres`, and
  `drizzle-orm/node-postgres|pg-core|postgres-js`. Its adapters are `db/pg.ts`, `db/migrate-pg.ts`, `db/pg-locks.ts`,
  `db/pg-codecs.ts`, `db/schema.pg.ts` and `dbtool/`. Today it counts 1 each in `migrate-pg.ts`, `pg-codecs.ts` and
  `schema.pg.ts` (all adapters) and nothing else.
- `ilike` (gated, no adapter) is `\b(?:not)?ilike\b`, case-insensitive: `ILIKE`, `NOT ILIKE`, `ilike(`, `notIlike(`.
  Finding: there are zero uses in the repo. The ADR-0140 search folds in TypeScript and then uses `LIKE` (3+ code
  points) or `strpos` (1-2 code points), never ILIKE, so it has no legitimate user. `like` also catches Drizzle's
  `notLike(` (zero uses today).
- `schema-column-type` and `schema-default-sql` apply to `db/schema.ts` or `db/schema.sqlite.ts`, never to `schema.pg.ts`.
- `driver-import` exempts `db/schema.sqlite.ts` and `dbtool/`: the tool reads both dialects' table configs. Agent L's
  brief only asked for `dbtool/` on the PG pattern. `autoincrement` exempts `db/schema.sqlite.ts`. Both keep the
  renamed schema green without a baseline line.
- `sync-call` and `sync-transaction` are unchanged (informational).

## Known gaps
- Nullable `ORDER BY` without `NULLS FIRST/LAST` is not checked. The search and raw-SQL track adds it.
- The user-scope guard has these limits:
  - It cannot see `db.query.*` (see above).
  - It does not follow a table passed as a parameter.
  - It does not know a switch module under a name other than `schema*` or `backend`.
- The mutation proof can still report SURVIVED for a file that exists but the cross-user suite no longer loads.
- `json-fn` also matches PostgreSQL's `->>`. A PG adapter that needs it takes a baseline entry.

## What the conversion patch still must do
1. When it renames `schema.ts` to `schema.sqlite.ts`, move the one `schema-default-sql` entry in
   `scripts/sql-portability-baseline.json` from `apps/server/src/db/schema.ts` to `schema.sqlite.ts` (same max 1, same
   reason). The guard says so: a problem on the new file and a "no longer occurs" note on the old one. The `schema.ts`
   adapter line (`driver-import`, `autoincrement`) becomes redundant and may be deleted.
2. When `mcp/queue.ts` is converted, re-anchor `interpretation-accept` (its `.get()?.i;`). The proof now says STALE
   before it spends time on vitest.
3. Once `scripts/check-db-access.mjs` is gated, delete `sync-call` and `sync-transaction`, together with the test
   "exempts adapter modules and ignores the informational patterns", which expects those two info keys.
4. If the table switch is not `db/schema.ts` or `db/backend.ts`, add its module name to `SCHEMA_MODULE` and to the text
   prefilter in `scripts/check-user-scope.mjs`.
5. `dbtool/` statements over user tables (a dump copies every user's rows) need `// scope:` lines.

## Re-run
```
node scripts/check-user-scope.mjs
node scripts/check-sql-portability.mjs
node scripts/check-sql-portability.mjs --report
corepack pnpm exec vitest run scripts/check-user-scope.test.ts scripts/check-sql-portability.test.ts scripts/mutation-user-scope.test.ts
corepack pnpm mutation:user-scope readings-list   # baseline + one mutation, about 1 minute; all 16 take about 9
```
