# ADR-0144: A type-aware guard keeps database access behind the `Db`/`Exec` facade

Status: accepted, 2026-12-09 (M11, decision 31). The facade is [ADR-0138](0138-db-facade.md); its contract, section 10 of
[`../handoffs/m11-contracts.md`](../handoffs/m11-contracts.md), is this guard's specification. Status, baseline and proof:
[`../handoffs/m11-db-access-guard.md`](../handoffs/m11-db-access-guard.md).

## Context
Static types stay SQLite on both backends (m11-status decision 4), so `db.select().from(t).all()` still compiles after the
conversion, and so does `await db.select().from(t)`: Drizzle's builder is a thenable that runs itself, outside the
facade's gate and its error mapper. The compiler cannot tell those apart from `map.get(k)` or `Promise.all()`; a regex
cannot either. The conversion (one patch, m11-status decision 9) is accepted only when this guard reports zero.

## Decisions
1. **`scripts/check-db-access.mjs`, run as `corepack pnpm db-access-guard`.** Default: one line per finding,
   `file:line  rule  what  fix`, exit 1. `--report`: counts per rule and file as TSV, a summary split into test and
   non-test files, the escapes and markers in use, exit 0. It is added to `pnpm check` (after the async misuse guard) only
   when the conversion lands; until then it fails by design.
2. **Type-aware where it matters.** It reuses the async misuse guard's `buildProgram` (ADR-0141, the same Program over
   `apps/server` and `packages/cli`) and asks the checker where the called method is declared. A method declared in the
   `drizzle-orm` package is Drizzle's (this holds through the `Omit` types `.where()` returns); `map.get(k)`,
   `headers.get()`, `Promise.all()`, a job's own `.run()` and better-sqlite3's `Statement.all()` are not. A receiver that
   has a Drizzle `transaction` property is a raw Drizzle handle, not the facade (`Exec` has `tx`). Where no type exists
   (`any`, or a method the facade's type no longer has) it falls back to the contract's text pattern
   `(db|tx|.db).(get|all|run|values)(`.
3. **Rules** (stable ids; scope `apps/server/src/**` and `packages/cli/src/**`, tests included):
   - **D1** a Drizzle terminal `.get() .all() .run() .values()` on a builder (with or without placeholder values;
     `insert(t).values(v)` only builds and is not flagged).
   - **D2** raw execution on a Drizzle handle: `.get .all .run .values .execute` with an argument.
   - **D3** `.transaction(`. **D4** `$client` used as a value (`h.$client`, `h['$client']`, `{ $client } = h`).
   - **D5** a builder run as a promise: `await q`, `.then(` `.catch(` `.finally(` `.execute(` `.prepare(` on it, `return q`
     from an async function (or an async arrow's body), `Promise.all/allSettled/race/any([q])`, `Promise.resolve(q)`.
   - **D6** imports (static, dynamic, `import()` types) of a database driver (`better-sqlite3`, `pg`, `pg-*`, `postgres`,
     `sqlite3`, `node:sqlite`, Drizzle's driver entry points such as `drizzle-orm/better-sqlite3` and
     `drizzle-orm/node-postgres`) and of `db/facade`, `db/mutex`, `db/open`, `db/sqlite`, `db/pg`. Allowed: `db/exec`,
     `db/schema*`, the backend switch, `drizzle-orm`, `drizzle-orm/sqlite-core`, `drizzle-orm/pg-core`; and
     `import { sqliteClient } from '.../db/sqlite.js'` where D7 allows the call.
   - **D7** `sqliteClient(` outside `*.test.ts`, `testing.ts`, `fixtures-*.ts`, `apps/server/src/test/**` and adapters.
   - **D8** `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT`, `RELEASE`, `START TRANSACTION` at the start of a statement in a
     string (upper case) or in a `sql` template (any case). `BEGIN:VEVENT`, `-----BEGIN CERTIFICATE-----` and a trigger
     body's `BEGIN ... END` are not statements.
   - **D9** `drizzle(` (Drizzle's) and `new` of a better-sqlite3 or `pg` class.
   - **D10** `AsyncLocalStorage` `exit()` / `enterWith()`, everywhere including `db/` (they detach a call from its
     transaction frame).
   - **Added beyond the contract:** **D11** `db.query` (the relational API, not offered by `Exec`; the brief asked for it
     without a number) and **D0** a misplaced or misused `sqlite-only` marker.
4. **Adapters are one constant, `ADAPTERS`, each with the rules it lifts and why:** `apps/server/src/db/` (all but D10),
   `apps/server/src/dbtool/` (D6, D7, D9: the dump and migrate tool opens both backends; its queries still use
   `Db`/`Exec`), `apps/server/src/context.ts` (D6: it opens the database). Adding one is a one-line change with a reason.
   `lib.ts` and `main.ts` are not adapters: they call `createContext` and close through `db.close()`.
5. **Escape: `// db-access-ok: <reason of at least 8 characters>`** at the end of the flagged line, on the comment lines
   above it, or above the first line of its statement. A shorter reason is still a finding; an escape that covers nothing
   is printed as a `note:` (not a failure); the run prints how many are in use.
6. **The `sqlite-only` marker.** A test file or test helper whose leading comment lines (before the first code line)
   carry `// sqlite-only: <reason of at least 8 characters>` may use the SQLite driver directly: `sqliteClient`,
   `better-sqlite3`, `drizzle-orm/better-sqlite3`, `db/sqlite`, `db/open`, `new Database(`, `drizzle(`, `$client`,
   `.transaction(`, and D1, D2, D5, D11 on a chain that starts from a raw Drizzle handle the file made itself. A chain on
   the application's `Db`, `pg`, and D8, D10 stay flagged there. The PostgreSQL test project skips marked files, so **a
   missing marker means a portable test**. The marker anywhere else (not leading, not test code, a short reason) is D0.
7. **Scope decisions.** `packages/mcp` talks HTTP; `packages/core`, `packages/packs` and `apps/web` have no database: not
   checked. `apps/server/scripts/` is not checked: build tools and `pg-parity.ts`, a schema tool that compares both
   drivers on purpose and is imported only by a `db/` test. `apps/server/src/test/**` is test support (only tests and
   fixtures import it).

## Not covered
- A builder handed to code that awaits it generically (`async function first<T>(p: PromiseLike<T>)`), `yield q` in an
  async generator, and a terminal behind a hand-written structural type (`(q: { all(): T[] }) => q.all()` outside `db/`):
  the declaration is not Drizzle's.
- `END` (SQLite's and PostgreSQL's synonym of `COMMIT`; trigger bodies end with it), transaction words assembled at run
  time, lower-case transaction words in a plain string.
- `AsyncLocalStorage.disable()` (`db/mutex.ts` uses it), `snapshot()`, `AsyncResource.bind`.
- `$count`, `with`, `batch`: absent from `Exec`, so the compiler refuses them; on a raw handle the handle itself is
  flagged (D4, D6, D9).
- better-sqlite3 calls on the client `sqliteClient()` returns, in an unmarked test: allowed, because `sqliteClient` throws
  on PostgreSQL before any of them runs.
- Until the conversion, `AppContext.db` is itself a raw Drizzle type, so a `sqlite-only` marker would also let facade
  chains through. No file carries the marker yet.

## Cost
4.5 to 14 s wall for the whole tree on this Mac (537 files), depending on load; the fixture test takes about 2 s. It asks
the checker only about the calls, awaits and returns its rules name, so it costs a fraction of the async misuse guard
(18 to 23 s at a normal load, 59.5 s measured the same hour as this guard's 4.5 s). With both in `check` the Program
is built twice; sharing one run is possible later.
