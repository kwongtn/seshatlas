# ADR-0138: One async `Db` facade for both backends, with transactions scoped by `AsyncLocalStorage`

Status: accepted, 2026-12-09. The owner said "According to the specs, please do M11" (AGENT-RULES decision 31); the advisor's review of the same day made the transaction rules binding (`docs/handoffs/m11-status.md`, decisions 4, 5 and 8).

The contract, with exact signatures, the old-to-new table and the rules, is [`../handoffs/m11-contracts.md`](../handoffs/m11-contracts.md). The plan is `docs/ideas/m11-postgres.md` (5.4, 5.5, 6.1); the pathway is [ADR-0060](0060-sqlite-postgres-migration-pathway.md). Code: `apps/server/src/db/exec.ts`, `mutex.ts`, `facade.ts`, `sqlite.ts`, `pg.ts`.

## Decision

1. **The async boundary is one facade, `Db` and `Exec`.** The Drizzle builder code stays as it is; only execution changes: `rows`, `row`, `exec` replace `.all()`, `.get()`, `.run()`, three raw variants take a Drizzle `sql`, and `tx` replaces `.transaction`. Everything returns a Promise. What went through `$client` or a PRAGMA is a named method of `Db` (`close`, `ping`, `checkpoint`, `backupTo`, `integrityCheck`); `sqliteClient(db)` is the escape hatch for SQLite-only tests and adapters.
2. **Static types stay SQLite.** The entry points are typed from Drizzle's SQLite database type on both backends and the table objects are swapped at module load, so the 561 call sites keep compiling and no code is typed twice. The type leaves out `transaction`, `run`, `all`, `get`, `values`, `$client` and `query`, so the compiler flags those leftovers; a guard flags the terminal on a chain, which the type cannot.
3. **One FIFO gate per database.** A transaction holds it; a statement outside a transaction passes through it. So a root statement never runs inside another request's open transaction and never reads its uncommitted rows, on SQLite's single connection as on PostgreSQL. SQLite begins with `BEGIN IMMEDIATE`.
4. **`AsyncLocalStorage` scopes a transaction.** A statement issued through the root handle from inside a body joins that transaction: forgetting to pass `tx` can neither deadlock nor escape the rollback. A nested `tx` is a SAVEPOINT. The same gate rule applies at every level, which keeps sibling savepoints apart.
5. **A finished transaction is dead.** A Promise, timer or handle that outlives its body fails on its first statement (`TX_FINISHED`); it never runs on a closed transaction and never falls back to the root.
6. **A failed statement dooms its transaction on both backends** (`TX_ABORTED` for every later statement and for the commit, if the body swallowed the error), because PostgreSQL aborts at the first error and SQLite would not. A savepoint confines an expected failure.
7. **A body awaits statements only.** `onSlowTx` reports a transaction open past `txSlowMs`; in tests `txStrict` fails a body that let the event loop turn (exact on SQLite, where statements stay in the microtask queue) and `txFailMs` ends one that is held too long or never settles.
8. **One error type.** Each backend maps its driver errors to `DbError` (a neutral `kind`, the driver's `code`, table, columns, constraint) which never carries a bound value: no `cause`, statement text, parameters or PostgreSQL `detail`. Callers use `isUniqueViolation` and the like. This closes security review S11 for both backends.
9. **The engine is backend-neutral.** `db/facade.ts` and `db/mutex.ts` hold the gate, the frames and the watchdog; a backend supplies a `Driver` of about twenty functions. PostgreSQL reuses the concurrency code instead of copying it.
10. **PostgreSQL: one Drizzle instance, queries routed per statement** (`db/pg.ts`). The instance is made with a stand-in client that sends each query to the session of the statement running it (the pool, or the client a transaction owns from `BEGIN` to `COMMIT`) and sets the integer parsers on it. A Drizzle instance per transaction client was the first plan; it lets a builder made outside a transaction run outside it without any error, and a parser set on the pool is never used, because Drizzle sets `types` on every query. `int8` and `numeric` arrive as numbers, as every SQLite integer does. Proved on PostgreSQL 19.0 with one body of builder code run on both backends (`db/pg.test.ts`); the interface did not change.

## Deviation from the plan: no repository layer

Plan 5.5 wanted one repository module per aggregate as the async boundary (stage 1, done opportunistically over M7 to M10) and a guard that allowed terminals only in `*/repo.ts`. Stage 1 was never started: no repository exists. Building about thirty of them now would move every query before changing it, in the same patch as the riskiest change of the milestone. The facade gives the same two things the repositories were for, an async boundary and one place for a guard to look, without moving a query: the guard bans the synchronous surface outside `db/` instead (m11-status decision 5).

## Consequences

- Every function that touches the database becomes `async`, and so do its callers. The conversion is mechanical for most sites; the contract lists what a codemod must leave to a human (array-method callbacks, constructors and getters, `PackRegistry`'s lazy synchronous read).
- All database access is serialised per process on both backends. That is today's behaviour, kept on purpose; PostgreSQL's parallel reads are not used yet.
- The facade costs under 0.1 microseconds per statement against 16 to 45 for the Drizzle statement itself (contract section 12).
- SQLite cannot show most interleavings PostgreSQL has, because its awaited statements never leave the microtask queue. The check-then-write audit, the parallel-claim tests and the PostgreSQL test project carry that proof, not a green SQLite suite.
- A timer or listener started inside a transaction body is a bug that now fails loudly.

## Not done

- The conversion of the call sites, `db/open.ts`, `context.ts` and the tests: a later patch (m11-status decision 9).
- `scripts/check-db-access.mjs` (contract section 10) and the async-misuse guard (ADR-0141).
- `openPgDb` does not migrate and takes no server lock: boot does both (ADR-0143). Wiring it into `db/open.ts` and `context.ts` is part of the conversion.
- Letting PostgreSQL reads bypass the gate, a statement timeout in production, and a retry policy for `busy`.
- A test mode that makes SQLite yield at every statement, to imitate PostgreSQL's scheduling.
