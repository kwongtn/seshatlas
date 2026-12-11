# M11 contract: the async data-access facade (`Db`, `Exec`, `db.tx`), M11.0

Status: the contract the conversion (codemod and hand fixes), the guards and the PostgreSQL implementation work to. Written
2026-12-09 by the facade agent. Plan: `docs/ideas/m11-postgres.md` (5.4, 6.1); decisions in force: `docs/handoffs/m11-status.md`;
decision record: [ADR-0138](../adr/0138-db-facade.md). The code is `apps/server/src/db/exec.ts` (types, `DbError`),
`mutex.ts` (gate, transaction scope), `facade.ts` (the backend-neutral engine), `sqlite.ts` (SQLite), with tests beside them.
**Where this file and the code disagree, the code wins and this file is the bug.** `SPEC.md` and `README.md` are not edited.

## 1. What changes, in one paragraph

Today `apps/server/src` calls better-sqlite3 through Drizzle synchronously (561 terminal calls in 89 files, 73 transactions in
32 files). Nothing can interleave, which is what makes today's check-then-write code safe. PostgreSQL drivers are asynchronous,
so every execution becomes a Promise behind one facade that both backends implement. The Drizzle **builder** code does not
change (`db.select().from(t).where(...)`); only the **terminal** does: `.get()`, `.all()`, `.run()` become `await db.row(q)`,
`await db.rows(q)`, `await db.exec(q)`, and `db.transaction(cb)` becomes `await db.tx(async cb)`. Static types stay SQLite on
both backends (m11-status decision 4); the table objects are swapped at module load.

## 2. The API (exact; `apps/server/src/db/exec.ts`)

```ts
type Builders = Pick<BaseSQLiteDatabase<'sync', Database.RunResult, typeof schema>,
  'select' | 'selectDistinct' | 'insert' | 'update' | 'delete'>;

interface Exec extends Builders {
  readonly kind: 'sqlite' | 'pg';
  rows<T>(q: { all(): T[] }): Promise<T[]>;                    // replaces .all()
  row<T>(q: { get(): T | undefined }): Promise<T | undefined>; // replaces .get(): the first row
  exec(q: { run(): unknown }): Promise<{ changes: number }>;   // replaces .run()
  rawRows<T = unknown>(q: SQL): Promise<T[]>;                  // replaces db.all(sql`...`)
  rawRow<T = unknown>(q: SQL): Promise<T | undefined>;         // replaces db.get(sql`...`)
  rawExec(q: SQL): Promise<{ changes: number }>;               // replaces db.run(sql`...`)
  tx<T>(fn: (tx: Exec) => Promise<T>, opts?: TxOptions): Promise<T>; // replaces .transaction(...); options: section 4.5
}

interface Db extends Exec {
  close(): Promise<void>;                 // replaces $client.close()
  ping(): Promise<void>;                  // replaces db.get(sql`SELECT 1`) in /readyz
  checkpoint(): Promise<boolean>;         // replaces $client.pragma('wal_checkpoint(TRUNCATE)'); false: a reader held the log back (4.5)
  backupTo(file: string): Promise<void>;  // replaces $client.prepare('VACUUM INTO ?').run(file)
  integrityCheck(): Promise<string[]>;    // PRAGMA integrity_check + foreign_key_check; [] when sound (new)
}

// db/sqlite.ts
openSqliteDb(file: string, opts?: SqliteOptions): Promise<Db>;   // what db/open.ts openDb() does, plus the facade
sqliteClient(db: Db): Database.Database;                         // the raw handle; throws on PostgreSQL or a transaction
type SqliteOptions = { txSlowMs?: number; onSlowTx?: (t: SlowTx) => void; txFailMs?: number; txStrict?: boolean };
type SlowTx = { ms: number; state: 'open' | 'committed' | 'rolled_back'; stack: string };

// db/exec.ts: errors
class DbError extends Error { kind; code; backend; table?; columns?; constraint? }   // section 5
dbErrorOf(e), isDbError(e), isUniqueViolation(e), isForeignKeyViolation(e), isNotNullViolation(e), isCheckViolation(e),
isRetryable(e), uniqueViolationOn(e, ...columns): string | undefined
```

- **`Exec` is what a query helper takes** (the database or a transaction), `Db` is what `AppContext.db` holds. Both types
  replace the ones of the same name in `db/open.ts`; import them from `db/exec.js` (type-only, no driver is loaded).
- **Not on the type, on purpose:** `transaction`, `run`, `all`, `get`, `values`, `$client`, `query`, `$count`, `with`, `batch`.
  The compiler flags those leftovers (proof: `db/exec.types.test.ts`, the `@ts-expect-error` block). It cannot flag the
  terminal on a chain (`db.select().from(t).get()` still types, because the chain is Drizzle's own type): the guard in
  section 10 does.
- **Typing is proved** on chains copied from the real code (`db/exec.types.test.ts`: whole table, fields, `count()`, `max()`,
  `selectDistinct`, inner and left joins, `getTableColumns`, a nested table selection, subquery in `inArray`, a dynamic
  `where` array, a table passed as a parameter, a helper that returns a builder, a chain kept in a variable with a
  conditional `.limit()`, `onConflictDoUpdate`, `onConflictDoNothing`, `update().set().where()`, `delete().where()`,
  `.returning()`). `T` is inferred from the builder; for the raw variants it is given by the caller, as today.
- **`changes`** is the number of rows inserted, updated or deleted, on both backends. An update that matches no row gives 0;
  an update that writes the same value gives the matched rows (SQLite and PostgreSQL agree). `lastInsertRowid` is not
  offered (unused in the server).
- **`row`** returns the first row. On PostgreSQL the whole result is fetched first: a query that can match many rows gets
  `.limit(1)`.
- **`rawRow<T>` is `T | undefined`**, where Drizzle's `db.get<T>` claimed `T`. A site that reads a field of an aggregate
  directly (`db.get<{ n: number }>(sql`...`).n`) needs `?.n ?? 0`.
- **Entry points resolve when they are called.** `db.select()` and the other four pick their Drizzle source from the
  transaction the caller is in (section 4.2). Building runs nothing and never throws.

## 3. OLD to NEW (every synchronous idiom found by collectors c2, c3, c4)

`DB` stands for the receiver the chain starts from (`db`, `tx`, `app.db`, `req.app.db`, `ctx.db`, `s.ctx.db`); `Q` for the
builder chain without its terminal.

| # | Old | New |
|---|---|---|
| 1 | `Q.get()` | `await DB.row(Q)` |
| 2 | `Q.all()` | `await DB.rows(Q)` |
| 3 | `Q.run()` (statement) | `await DB.exec(Q)` |
| 4 | `Q.run().changes`, `Q.run().changes === 1` | `(await DB.exec(Q)).changes`, `(await DB.exec(Q)).changes === 1` |
| 5 | `Q.get()?.n ?? 0`, `Q.all().map(f)`, `Q.get()!.id` | `(await DB.row(Q))?.n ?? 0`, `(await DB.rows(Q)).map(f)`, `(await DB.row(Q))!.id` |
| 6 | `if (Q.get())`, `!Q.get()`, `Q.all().length` | `if (await DB.row(Q))`, `!(await DB.row(Q))`, `(await DB.rows(Q)).length` |
| 7 | `const q = DB.select()...; q.all()` or `cond ? q.all() : q.limit(n).all()` | `await DB.rows(q)`, `await DB.rows(cond ? q : q.limit(n))` |
| 8 | a helper returns a builder: `pending(db).get()` | `await db.row(pending(db))` (any live handle in scope; prefer the one passed to the helper) |
| 9 | a builder used as a subquery (`inArray(col, db.select()...)`) | unchanged: it is never executed by itself |
| 10 | `Q.values()` (Drizzle's array-mode terminal) | not offered and not used today: flag |
| 11 | `DB.transaction((tx) => { ... })` | `await DB.tx(async (tx) => { ... })`, the body converted by these same rows |
| 12 | `return DB.transaction((tx): R => { ... })` | `return await DB.tx(async (tx): Promise<R> => { ... })` |
| 13 | `tx.transaction((inner) => ...)` (none today) | `await tx.tx(async (inner) => ...)`: a SAVEPOINT |
| 14 | `DB.run(sql`...`)` | `await DB.rawExec(sql`...`)` |
| 15 | `DB.all<T>(sql`...`)`, `DB.get<T>(sql`...`)` | `await DB.rawRows<T>(sql`...`)`, `await DB.rawRow<T>(sql`...`)` (now `T | undefined`) |
| 16 | `app.db.get(sql`SELECT 1`)` (`app.ts:109`) | `await app.db.ping()` |
| 17 | `app.db.$client.close()` (`main.ts:54`, `lib.ts:61`, test harness) | `await app.db.close()` |
| 18 | `app.db.$client.pragma('wal_checkpoint(TRUNCATE)')` (`readings/purge.ts:99`, `entities/purge.ts:587`, `rectify/case-trash.ts:95`) | `await app.db.checkpoint()` (since ADR-0149 all four purges call `checkpointWal(app)`, which warns on `false`) |
| 19 | `app.db.$client.prepare('VACUUM INTO ?').run(file)` (`backup/backup.ts:111`; tests) | `await app.db.backupTo(file)` |
| 20 | tests: `db.$client.prepare(sql).all()/.get()/.run()`, `.pluck()`, `.pragma(...)`, `.exec(...)` | `sqliteClient(db).prepare(sql)...` unchanged and synchronous (SQLite-only test), or a portable `await db.rawRows(sql`...`)` |
| 21 | `openDb(file)` | `await openSqliteDb(file, opts)` |
| 22 | `import type { Db, Exec } from '.../db/open.js'` | `from '.../db/exec.js'` |
| 23 | `/UNIQUE constraint failed/.test(e.message + e.cause)` (`entities/transfer/commit.ts:361`) | `isUniqueViolation(e)` |
| 24 | `/constraint failed: (\w+)\.id$/.exec(err.message)?.[1]` over the cause chain (`mirror/import.ts:293`) | `uniqueViolationOn(e, 'id')` (the table name, or undefined) |
| 25 | `tx.rollback()`, `.transaction(cb, { behavior })` (neither used today) | throw an error to roll back; there is one behaviour |

**Parentheses.** `await` binds looser than member access and calls. Wrap the awaited call in parentheses exactly when it is
the object of a property access, an optional chain, an element access, a call, a non-null `!` or a tagged template, or the
left operand of `**`. Nowhere else: `await DB.row(Q) ?? d`, `!await x`, `await x === 1`, arguments, spreads, `return`,
initialisers, template spans and conditions need none (Biome formats `!(await x)` itself).

**`return await`, always.** A converted `return DB.tx(...)` or `return f(db)` inside `try` must be `return await`, or the
`catch` and `finally` no longer cover it. The codemod writes `return await` everywhere; it costs nothing.

## 4. Transactions

### 4.1 The rules (binding for all data code)

1. **One transaction at a time per database.** `db.tx` queues on one FIFO gate; so does every statement issued outside a
   transaction. A root statement therefore never runs inside another request's open transaction and never reads its
   uncommitted rows; it waits and then sees the committed state. Arrival order is kept: nothing starves.
2. **A body awaits database statements only.** No `argon2`, `sharp`, `fs/promises`, `fetch`, timers or any other awaited
   work inside `db.tx`: every other request waits behind it. Do that work before or after, and pass the result in.
   Synchronous work (pure computation, `lstatSync`, `renameSync` as in `glyphs/install.ts`) is allowed and should be short.
3. **Inside a body every handle joins the transaction.** A statement issued through the root `db` (or `app.db` inside a
   helper that was not given `tx`) from inside the body's async context runs in the transaction: it cannot deadlock on the
   gate the transaction holds and it cannot escape the rollback. Passing `tx` is still the convention (it documents intent
   and survives a lost async context).
4. **A nested `tx` is a SAVEPOINT**, whether called on `tx` or on `db` inside a body: its failure rolls back only its own
   statements, and it never waits on the root gate. Sibling savepoints started together (`Promise.all`) run one after
   the other; a statement issued beside an open savepoint waits for it.
5. **A failed statement dooms its transaction.** PostgreSQL aborts a transaction at the first error; SQLite would carry on.
   Both now behave the same: if a statement fails inside a body and the body swallows the error, every later statement
   in that transaction and its commit are refused with `TX_ABORTED`, and everything rolls back (PostgreSQL would answer
   `25P02` to each of them). To tolerate an expected failure, run that statement in a nested `tx` (the savepoint
   confines it), or avoid the failure (`onConflictDoNothing`). No code relies on the old behaviour today.
6. **Everything started in a body is awaited in the body.** When the body's Promise settles the transaction ends and its
   frame is dead. A continuation that still carries it (a floating Promise, a timer or listener started inside the body,
   a `tx` handle kept in a variable) fails on its first statement with `TX_FINISHED`; it never runs on a closed
   transaction and never falls back to the root. A body that returns while a nested `tx` it started is still open does
   not commit (`TX_UNFINISHED`).
7. **The body's error comes out unchanged.** `throw new AppError(...)` inside a body rolls back and the caller catches that
   same object. Throwing is the only way to roll back.
8. **Claims are one statement.** State that must change once (setup code, invite, reset link, authorization code, refresh
   token, pending interpretation) is `UPDATE ... WHERE state = 'x'` and `changes === 1`, alone or inside a `tx`.
   Read-then-write outside a transaction is a race (proved in `db/sqlite.test.ts`: 50 naive claimers all win).
9. **Read-modify-write goes in `db.tx`**, so does anything that must leave the database consistent across several writes.
10. `close()`, `checkpoint()`, `backupTo()`, `integrityCheck()` are refused inside a transaction (`IN_TX`).

### 4.2 The mechanics (`db/mutex.ts`, `db/facade.ts`)

- **One rule for every level.** A statement passes through the gate of the frame it belongs to; an open transaction holds
  the gate of its parent for as long as it lives. The root's gate serialises transactions and root statements; a
  frame's own gate keeps sibling savepoints, and a statement beside a savepoint, apart. `Gate` is a FIFO mutex with a
  synchronous fast path: a release hands the gate straight to the oldest waiter (no barging).
- **Frames live in `AsyncLocalStorage`** (one store per database). `tx` takes the gate, runs `BEGIN IMMEDIATE` (not
  deferred: a deferred transaction fails with `SQLITE_BUSY` when it upgrades to a write lock; a `readOnly` one is deferred with
  `query_only`, section 4.5), runs the body inside
  `store.run(frame)`, then `COMMIT`s, or `ROLLBACK`s and rethrows. A call resolves its frame as: the innermost live frame
  of the calling async context, else the frame its handle was made for, else the root.
- **Finishing.** If the rollback itself fails (SQLite has already ended the transaction on a full disk; the connection is
  gone on PostgreSQL) the first error is still the one thrown. A failing `COMMIT` is rolled back and thrown as a `DbError`.
  In every case the frame is marked dead and the gate is released. An orphaned savepoint under a dead parent issues no
  SQL at all: the connection may already serve someone else. A savepoint whose rollback failed is still in its parent,
  so the parent is doomed (`TX_ABORTED`) and cannot commit it.
- **`close()`** queues like a statement, so it waits for everything already queued; anything issued afterwards, or queued
  behind it, fails with `DB_CLOSED`. It is idempotent.

### 4.3 The watchdog

| Option | Default | What it does |
|---|---|---|
| `onSlowTx`, `txSlowMs` | no reporter; 500 ms | With a reporter: a transaction still open after `txSlowMs` is reported once as `state: 'open'` (a body that never settles is only ever seen this way), and again when it ends (`committed` or `rolled_back`) with the total time. `stack` is where `tx` was called. Production wiring: `onSlowTx: (t) => log.warn({ ms: t.ms, state: t.state, at: t.stack }, 'slow database transaction')` (no values in it). |
| `txFailMs` / `SESHATLAS_TX_FAIL_MS` | off | Tests: a transaction held longer fails with `TX_HELD_TOO_LONG`, at commit time, or by a timer when the body never settles (rolled back, gate freed, so a suite cannot hang on it). A hang breaker: set it generously (10 000), because a long but honest body (mirror import, pack install) is slow by CPU alone. |
| `txStrict` / `SESHATLAS_TX_STRICT=1` | off | Tests, SQLite: a transaction fails with `TX_YIELDED` at commit time when the event loop turned while it was open. **This is the exact check for rule 2:** on SQLite an awaited statement resolves without leaving the microtask queue, so a turn of the loop means the body awaited something that is not a statement. No threshold, no flakiness. Turn it on for the whole SQLite suite. It has no meaning on PostgreSQL, where every statement is I/O; there `txFailMs` and `onSlowTx` remain. |

An explicit option wins over the environment variable. The variables are test hooks, not configuration: they are read in
`db/mutex.ts` (`watchFromEnv`, used by both backends), not in `config.ts`. `openPgDb` forces `txStrict` off.

### 4.4 What SQLite cannot show (read before trusting a green suite)

Because awaited SQLite statements stay in the microtask queue, a handler's run of statements is still nearly atomic on
SQLite: another request gets in only where the handler awaits real I/O, or when two start in the same tick (`Promise.all`).
On PostgreSQL every statement yields. So the SQLite suite does not prove the absence of check-then-write races; the audit
(c3 section h), the parallel-claim tests (N claimers started in one tick) and the PostgreSQL test project do.

### 4.5 The options of `tx` (ADR-0149)

`TxOptions = { readOnly?: boolean; lock?: TxLock | readonly TxLock[] }`, `TxLock = 'setup' | 'admins' | 'room'` (the closed list `TX_LOCKS`,
`db/exec.ts`; its order is the one order in which names are taken).

- **`readOnly: true`**: one snapshot that takes no write lock. SQLite: `query_only` plus a deferred `BEGIN` (another process can write
  meanwhile, WAL); PostgreSQL: `REPEATABLE READ READ ONLY`. A write is `misuse` `TX_READ_ONLY` and dooms the transaction. Nested `tx`
  inherits it; `readOnly: false` inside is refused; `true` inside a write transaction is ignored. In-process writers still queue
  behind it (one gate, one connection). Use it for a body that provably never writes (the mirror render, the subject export, the
  purge preview).
- **`lock`**: named locks taken right after `BEGIN`, before the body, in the order of `TX_LOCKS`, once each,
  released by the end of the transaction. Only the outermost transaction takes them: a nested `tx` with `lock` is `misuse` `IN_TX`. PostgreSQL: `pg_advisory_xact_lock`; write transactions are `READ COMMITTED` explicitly, so
  the check that is the first statement after the lock sees every commit before the grant. SQLite: nothing (`BEGIN IMMEDIATE` is the
  file's lock). Use it on the outermost transaction of a flow whose check and write must not interleave with another PROCESS
  (`SETUP_LOCKED`, `ADMINS_LOCKED` in `auth/accounts.ts`, `ROOM_LOCKED` in `auth/invites.ts`, ADR-0155); a flow that does not take it has no guarantee across processes. A lock on a
  read-only transaction is `misuse` `TX_LOCK_READONLY`.
- **`checkpoint()` answers a boolean** (a consequence of `readOnly` on SQLite): a read-only transaction takes no write lock, so a purge in
  another process can commit while one reads, and then its `wal_checkpoint(TRUNCATE)` cannot empty the log (`busy = 1`, no exception) and
  the purged text stays in the `-wal` file. `false` means exactly that: the call waited 100 ms (not the handle's 5 s), did not throw (the
  purge has committed), and the facade retries by itself after 1 s, 3 s and 10 s (one chain at a time, a timer that does not keep the process
  alive, ended by `close()`, nobody awaits it). The caller logs a warning without a value (`checkpointWal`). PostgreSQL: `true`.
  The reader empties the log as well: after an outermost `readOnly` transaction settles (ended or failed) the root handle asks for a
  checkpoint, because the purging process may be gone by then (the CLI closes right after it purges). It is not deferred: with the
  root gate free it reaches the driver before `Root.tx` resolves, so a read-only call takes up to `CHECKPOINT_BUSY_MS` (100 ms)
  longer while another process still reads, and the event loop is frozen for that time (well under a millisecond otherwise); nothing
  is logged and its errors are swallowed. One inside a transaction is a savepoint and asks for nothing. `close()` with a retry
  pending makes one last attempt, `driver.checkpoint(true)` (the handle's whole `busy_timeout`), as the last thing it does; it never
  fails the close. PostgreSQL: none of this.
- Waiting for a lock holds the process's gate and one connection, so on PostgreSQL the wait is bounded: `lock_timeout` is set to the
  smaller of `lockWaitMs` (default 5000, an option of `openPgDb`) and the operator's own value when it is not 0, per lock name, for
  the locks only, local to the transaction, and put back before the body; a
  timeout is `55P03`, `busy` (a 503). The watchdog (`TX_HELD_TOO_LONG`) reports a lock wait but cannot end it: its `ROLLBACK` queues
  behind the lock query on the same client. A test spy on `db.tx` must forward `opts`.

## 5. Errors (`DbError`)

- Every failure of a statement, `BEGIN` or `COMMIT` passes through one mapper per backend and comes out as `DbError`:
  `kind` (`unique`, `foreign_key`, `not_null`, `check`, `busy`, `unavailable`, `outcome_unknown`, `misuse`, `other`), `code` (the driver's:
  `SQLITE_CONSTRAINT_UNIQUE`, or SQLSTATE `23505`), `backend`, and when known `table`, `columns`, `constraint`.
- **SQLite keeps the driver's message and code** (`UNIQUE constraint failed: users.username_key`), so a test that matches
  the message still passes. `PRIMARYKEY` is `unique`; `SQLITE_BUSY`/`SQLITE_LOCKED` are `busy`. SQLite names table and
  columns and never a value (checked with a marker value in `db/sqlite.test.ts`). The error of a raw `run(sql)`, which
  Drizzle wraps as "Failed to run the query '...'", is unwrapped: the statement text is dropped.
- **Never a bound value.** `DbError` has no `cause`, no query text, no parameters, no PostgreSQL `detail`, `hint` or
  `where`. It is safe to log as it is (security review S11). Code outside `db/` never sees a driver error.
- **`unavailable`** (amended 2026-12-12: it used to say `503 STORAGE_UNAVAILABLE`, which is the finding and not the code, and did not say what the word means) is a PostgreSQL outage (the route answers `503 SERVICE_UNAVAILABLE` with the finding `STORAGE_UNAVAILABLE` and a
  Retry-After of 5 s, or 1 s when the database is busy: `http/dispatch.ts`); SQLite never yields it. `isRetryable(e)` is `busy` or
  `unavailable`. It means the statement or transaction that failed wrote nothing (it is raised only before a write was sent, or inside a transaction
  that never committed); a request that committed in two steps may still have saved the first (ADR-0155 "Not done").
- **`outcome_unknown`** (ADR-0155; amended 2026-12-12, review R4 B2, S1 and S2) is a PostgreSQL connection lost after a change was
  sent, so that it may or may not have been saved. Two cases, both of them what would otherwise be `unavailable`: `COMMIT` was on its
  way (raised by the driver's `commit`), or a statement outside a transaction was sent and its reply was lost (a statement outside a
  transaction commits on its own; the driver takes the pool's client itself, `alone` in `db/pg.ts`, so it knows which side of the
  send a failure is on). No client had (a refused or timed-out connect) means nothing was sent and stays `unavailable`. A statement
  whose first keyword is `SELECT` or `SHOW` only reads and stays `unavailable`; anything else, a raw statement and a `WITH` included,
  counts as a write. Inside a transaction a lost statement stays `unavailable`: the transaction never committed. It is NOT retryable
  (`isOutcomeUnknown(e)`). The route answers `503 OUTCOME_UNKNOWN` without Retry-After. `/mcp` answers a JSON-RPC internal error with
  HTTP 503 and no Retry-After, and a tool that meets it answers the tool error `{ "error": "OUTCOME_UNKNOWN", "message": ... }`.
  `/oauth/*` answers `server_error` with HTTP 503 and no Retry-After, never `temporarily_unavailable` (RFC 6749: "retry later"). A
  client checks before it sends the request again. SQLite never yields it. (Before this amendment the paragraph covered only a
  connection lost while `COMMIT` was on its way.)
- **`misuse`** is the facade refusing a use against its rules: `TX_FINISHED`, `TX_ABORTED`, `TX_UNFINISHED`, `TX_YIELDED`,
  `TX_HELD_TOO_LONG`, `IN_TX`, `DB_CLOSED`, and since ADR-0149 `TX_READ_ONLY` (a write in a read-only transaction; it dooms the
  transaction) and `TX_LOCK_READONLY`. A bug in the caller, never the data: answer 500 and log it.
- **What is not a database error passes through untouched**: an `AppError` thrown in a body, a `TypeError`, a JSON parse
  error from a column codec.
- **The two sites that inspect SQLite errors today** get the neutral predicates (section 3, rows 23 and 24). The predicates
  look through `cause` (an `AppError` may wrap a `DbError`). No other site in `apps/server/src` or `packages/cli/src`
  tests `SQLITE_`, `UNIQUE constraint` or a driver `.code` (grep, 2026-12-09).

## 6. What a codemod must flag for a human (never rewrite silently)

1. **Callbacks of array and collection methods** that contain a database call: `map`, `flatMap`, `forEach`, `filter`,
   `some`, `every`, `find`, `findIndex`, `reduce`, `sort`, `Array.from(x, f)`, `Map`/`Set` `forEach`. `forEach(async)`
   floats, `filter(async)` and `some(async)` are always truthy, `sort(async)` is wrong. Rewrite as a `for...of` loop
   (sequential, the default, and the only choice inside a `tx`) or `await Promise.all(xs.map(async ...))`.
2. **Constructors, getters and setters, class field initialisers, module top level, static blocks**: they cannot await.
   Known: `PackRegistry.all()` (`packs/registry.ts:35`) reads the database lazily and synchronously behind
   `app.packs.*`; it needs an explicit async `load()`/`reload()` at boot and after each install, and stays a synchronous
   in-memory read elsewhere.
3. **Synchronous callbacks handed to a library**: zod `.refine`/`.transform`/`.superRefine`, `String.replace` callbacks,
   `JSON.stringify` replacers, comparators, event listeners, generators and `Symbol.iterator`.
4. **A transaction body that awaits anything but a statement** (`tx-io` in c3 section h), and any body with a `try/catch`
   around a statement (rule 5). Today: `glyphs/install.ts:41` and `:83` do synchronous file work in a body (allowed).
5. **A chain whose receiver the codemod cannot resolve** (a builder that arrives as a parameter or from another module).
6. **`rawRow` sites that read a field without `?.`** (section 2) and every `Q.get()!` non-null assertion.
7. **Functions used as values**: a converted function stored in a table, passed as a callback or assigned to a typed
   field changes type to `(...) => Promise<T>`; the type it is assigned to must change with it (handler maps, the
   cross-user recipes, `ContextOverrides`).
8. **A discarded result**: `lib.enableAccount(app, username);` (`packages/cli/src/users.ts:136`) compiles after the
   conversion and floats. Every call of a converted function is awaited; the async-misuse guard (ADR-0141) checks it.
9. **Test hooks**: `beforeAll(() => { ... })` and `it('...', () => { ... })` bodies become `async`.
10. **Conditions on a Promise**: `if (hasPassphrase(db))` is always true once `hasPassphrase` is async. TypeScript reports
    most (TS2801); the guard reports the rest.

## 7. How functions change

- A function whose body gains an `await` becomes `async`; its return type `T` becomes `Promise<T>` (written out where it
  was written out). Arrow functions the same: `(db: Exec): Row | undefined =>` becomes `async (db: Exec): Promise<Row | undefined> =>`.
- Then every caller is converted the same way, to a fixed point over the call graph, across packages (`packages/cli`
  calls `accountByUsername`, `listAccounts`, `disableAccount`, `enableAccount`, `createLocalMcpToken`, all synchronous today).
- Type aliases, interfaces and overloads that describe such functions change with them.
- A function that only returns another converted function's Promise may stay non-`async` (`return f(db)`), except inside
  `try`. The codemod makes it `async` and writes `return await` for uniformity.
- `Exec` parameters keep their name and position. A helper keeps taking `db: Exec`; no helper learns about frames.

## 8. Rules for new data code

1. Always `async`, always through `Exec`: `await db.rows(db.select()...)`. Never a synchronous terminal, never `await` or
   `.then` on a builder itself, never `.execute()` (they run outside the gate and outside the error mapper).
2. A claim is one statement checked by `changes`; read-modify-write is `db.tx` (4.1 rules 8 and 9).
3. No I/O in a transaction body (4.1 rule 2). No timers, listeners or background work started in one (rule 6).
4. Every `ORDER BY` on a nullable column says `NULLS FIRST` or `NULLS LAST` (SQLite sorts NULL first ascending,
   PostgreSQL last).
5. No raw SQL outside the named adapters, except the portable fragments the portability guard allows; raw statements go
   through `rawRows`, `rawRow`, `rawExec` with a Drizzle `sql` template, never a string.
6. Build a statement where it runs. Do not keep a builder across a `tx` boundary or in a module-level variable.
7. Inspect a failure with the predicates of section 5, never a driver code or message.
8. `sqliteClient(db)` only in `db/`, in the named SQLite adapters and in SQLite-only tests. It bypasses the gate.

## 9. How PostgreSQL maps (`db/pg.ts`; proved on PostgreSQL 19.0 by `db/pg.test.ts`)

`Exec`, `Db` and `Driver` did not change: the PostgreSQL side is one more `Driver` for `createDb`. This section replaces
the forecast the SQLite commit carried; 9.1 lists what the proof corrected.

| Facade | PostgreSQL 19, `pg` 8.23 + `drizzle-orm/node-postgres` 0.45 |
|---|---|
| open | `openPgDb(config: pg.PoolConfig, opts: PgOptions)` (`TxWatch` and `lockWaitMs`): one `pg.Pool` (boot passes host, port, database, user, password, ssl and `max` from `config.database`); `connectionTimeoutMillis` is 5000 unless given, so an unreachable host cannot hold the gate; resolves after one `ping`, and an unreachable server rejects with `unavailable`. **It does not migrate and takes no server lock**: boot calls `migratePg` first and holds `SERVER_LOCK_KEY` itself (ADR-0143) |
| builders | **one** Drizzle instance for the whole database, made with a stand-in client. Each query is sent to the session of the statement that runs it (the pool, or the transaction's client), so a builder runs where its statement belongs whichever handle built it, also one built before the transaction began |
| root statement | runs on the pool through the root gate, held for the statement: one statement at a time outside transactions, as on SQLite (today's single-writer behaviour, kept on purpose; letting reads bypass the gate is a later optimisation). So one connection is in use at a time, whatever `max` is |
| `tx` | root gate, `pool.connect()`, `BEGIN ISOLATION LEVEL READ COMMITTED` (`REPEATABLE READ READ ONLY` for `readOnly`; the named locks of `opts.lock` follow as `SELECT pg_advisory_xact_lock($1)` between `lock_timeout` set to the smaller of `lockWaitMs` and the database's own and put back, ADR-0149), the body in a frame, `COMMIT` (a `ROLLBACK` command tag from `COMMIT` is `TX_ABORTED`) or `ROLLBACK`, `client.release()` (the client is destroyed when `BEGIN` or `ROLLBACK` failed). The client carries an `error` listener while it is checked out: without one, a backend that dies between two statements ends the process |
| nested `tx` | `SAVEPOINT sN`, `RELEASE SAVEPOINT sN`, or `ROLLBACK TO SAVEPOINT sN; RELEASE SAVEPOINT sN` in one round trip |
| statement in a body | the frame's gate is held for the statement, so one client never has two queries in flight (`Promise.all` in a body is serialised; `pg` 9 removes its own queue) |
| `rows`, `row`, `exec` | `q.execute()`; `row` is `rows[0]` (**the whole result is read: add `.limit(1)` where more than one row can match**); `changes` is `rowCount ?? 0`, or the number of rows of a `returning()` |
| raw variants | `orm.execute(sql)`: `rows`, `rows[0]`, `rowCount` |
| integers | every SQLite `integer` is `bigint` (m11-status decision 7). `int8` (also `count(*)`) and `numeric` (`sum()` of a bigint, a literal such as `1.5`) arrive as JavaScript numbers; an `int8` beyond 2^53 is refused (`INT8_RANGE`), never rounded. The parsers are set **per query**, not on the pool and not globally |
| errors | `DrizzleQueryError` (it carries the statement and the parameters) is unwrapped and dropped; SQLSTATE `23505` unique, `23503` foreign_key, `23502` not_null, `23514` check, `40001`/`40P01`/`55P03` busy, class `08`, `57P01`-`57P03`, `53300` unavailable, else other; an error without SQLSTATE that is a socket error or a `pg` connection error is unavailable (`code` `ECONNREFUSED`..., else `CONNECTION`); `code` is otherwise the SQLSTATE; `table`, `constraint` from the error fields, `columns` from `column` or from the names in `detail` (values discarded; an expression index gives none, as on SQLite); the message is the server's for class 23 and class 42 (identifiers only) and a fixed text otherwise, because PostgreSQL puts values into messages such as `22P02` |
| `close` | root gate, `pool.end()` |
| `ping` | `SELECT 1` |
| `checkpoint` | nothing, answers `true` (the purge rewrite of m11-status decision 2 is a separate step, M11.5) |
| `backupTo` | refuses with a plain `Error`: the portable dump is the backup (M11.3) |
| `integrityCheck` | `[]` (the server guarantees its own constraints) |
| `sqliteClient` | throws |

### 9.1 What the proof corrected

1. **A type parser on the pool never applies.** Drizzle's node-postgres session sets `types` on every query and falls
   back to the global parsers, so `pg.Pool({ types })` is ignored for everything Drizzle runs. Without a parser
   ``sql<number>`count(*)` `` arrives as the string `'2'` (seen with the parsers taken out). The stand-in client
   therefore wraps `types` per query, keeping Drizzle's own overrides.
2. **No Drizzle instance per transaction client.** Drizzle binds a builder to the session it was built on; a builder made
   on the root handle before `db.tx` would run on the pool, outside the transaction, and nothing would fail. Rebinding
   means reaching into the builder's private `session` field. One instance over a stand-in client that routes by
   `AsyncLocalStorage` uses only public API and has no such case.
3. **`orm.execute(sql)` is lazy** (it sends nothing until `then()` is called). Awaited outside the routing scope it went
   to the pool in autocommit: a raw `INSERT` inside a transaction survived the rollback. Found by the real outage run
   (below), fixed, and pinned by "a raw statement belongs to the transaction of its handle".
4. **Rule 5 is now enforced at every statement**, not only at commit (4.1): otherwise the same body ended with
   `TX_ABORTED` on SQLite and with `25P02` on PostgreSQL.
5. **A savepoint whose rollback failed dooms its parent** (4.2).
6. `watchFromEnv` moved from `db/sqlite.ts` to `db/mutex.ts`; `txStrict` is forced off on PostgreSQL.
7. `openPgDb` neither migrates nor takes the advisory lock (the forecast said it would hold `pg_try_advisory_lock`): both
   belong to boot, with ADR-0143's `migratePg` and `pg-locks.ts`.

### 9.2 Raw SQL is where the backends differ (each line run through `rawRows` on both, 2026-12-09)

| Raw SQL | SQLite | PostgreSQL 19 | Write it as |
|---|---|---|---|
| `SELECT ${5} AS n` | `5` | `'5'` (an untyped parameter in a select list is text) | `CAST(${5} AS bigint)` |
| `SELECT 1 AS camelCase` | key `camelCase` | key `camelcase` | lower-case aliases, or `AS "camelCase"` |
| `SELECT 1 = 1 AS yes`, a boolean column | `1` | `true` | compare with `=== true` only through a typed column; in raw SQL cast or use `CASE` |
| a JavaScript boolean as a parameter | the driver throws `TypeError` | `true` | bind `1`/`0` only against integer columns; booleans go through builders |
| `'Abc' LIKE 'abc'` | true (ASCII case-insensitive) | false | the search fold (ADR-0140), or `lower()` on both sides |
| `ORDER BY` a text column | byte order (`B Z _ a b`) | the database's collation (`_ a b B Z` under `en_US.utf8`) | the cluster must be created with the builtin `C.UTF-8` locale (ADR-0142; `pnpm pg:up` does, a plain `docker run postgres:19` does not) |
| `7 / 2`, `sum()` of no rows, `count()` | `3`, `null`, `0` | the same | |

Not parsed: arrays of `int8` (`array_agg`) arrive as strings. No column is an array.

### 9.3 The outage, for real

`pg.test.ts` kills the backend with `pg_terminate_backend` (safe on a shared test server). The container itself was
stopped once by hand under an open `Db` (scratch script `outage.mts`): the statement of the open transaction failed with
`unavailable` `57P01`, every root statement and every `BEGIN` while the server was down failed within 2 ms with
`unavailable` `ECONNREFUSED`, the first `ping` after `docker start` succeeded on a new connection, the row written by
the interrupted transaction was gone, and the next transaction committed. No `uncaughtException`, no unhandled
rejection. `kind` and `code` are the only things a caller may rely on.

## 10. What `scripts/check-db-access.mjs` will ban outside `apps/server/src/db/`

Counted per file like the portability guard, zero allowed (tests included unless noted):

1. Zero-argument Drizzle terminals on a chain: `.get()`, `.all()`, `.run()`; and `.values()` when the receiver is a builder.
2. Raw execution on a handle: `(db|tx|\.db)\.(get|all|run|values)\(`.
3. `.transaction(`.
4. `$client`.
5. `await`, `.then(`, `.catch(`, `.execute(` or `.prepare(` applied to a builder (it runs outside the gate and the mapper).
6. Imports of `better-sqlite3`, `drizzle-orm/better-sqlite3`, `pg`, `drizzle-orm/node-postgres`, and of `db/facade.js`,
   `db/mutex.js`, `db/open.js`, `db/sqlite.js`, `db/pg.js` (allowed: `db/exec.js`, `db/schema.js`, the backend switch;
   `context.ts` opens the database; SQLite-only tests may import `sqliteClient` and `better-sqlite3`).
7. `sqliteClient(` outside `*.test.ts`, `testing.ts`, `fixtures-*.ts` and the named SQLite adapters.
8. `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT`, `RELEASE` in a `sql` template or string.
9. `drizzle(` and `new Database(` outside SQLite-only tests.
10. `AsyncLocalStorage.exit` or `.enterWith` anywhere in the server (they would detach a call from its transaction).

## 11. Tests and test helpers

- **Portable tests** (the default) reach the database only through the facade: `await s.ctx.db.rows(...)`, or a helper
  built on `rawRows` with portable SQL. They never call `sqliteClient` and never name `rowid`, `sqlite_master`, a PRAGMA
  or an FTS table. "Latest row" is an `ORDER BY` on a real column.
- **SQLite-only tests** (file bytes and WAL, FTS5 internals, `VACUUM INTO`, triggers as fault injection, a second
  `new Database(file)`, migrations replay) use `sqliteClient(db)` and stay synchronous there. They are skipped on the
  PostgreSQL project (`describe.skipIf(db.kind !== 'sqlite')` or a file list in the project config).
- `sqliteClient` bypasses the gate: fine in a test that awaits each step, wrong while a transaction is open elsewhere.
- The harness closes with `await ctx.db.close()`. The SQLite project sets `SESHATLAS_TX_STRICT=1` and
  `SESHATLAS_TX_FAIL_MS=10000` in its Vitest `env`.
- **PostgreSQL tests** are skipped unless `SESHATLAS_TEST_DATABASE_URL` is set (`corepack pnpm pg:up` prints one); each
  file creates its own scratch database on that server, applies `drizzle-pg/`, and drops it. `db/pg.test.ts` shows the
  pattern for code that must run on both: one body typed against the SQLite tables (`type Tables = typeof lite`), run
  once with `schema.ts` on `openSqliteDb(':memory:')` and once with `schema.pg.ts as unknown as Tables` on `openPgDb`.
- Fake timers do not reach the watchdog (it holds the real timers from module load).
- A helper such as `rolledBack(srv, on, fn)` (today `SAVEPOINT` through `$client.exec`) becomes a `db.tx` that throws a
  sentinel.

## 12. Measured (2026-12-09, Node 24.22.1, Apple silicon, `:memory:`, other agents running on the machine)

Script: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/facade/bench.mts` and `bench2.mts` (scratch, not in the repo).

Statement: `select({ id }).from(users).where(eq(users.id, ?))` on 10 rows.

| Case | us per call | Against sync `.get()` |
|---|---:|---|
| sync `.get()` (what is replaced) | 23.5 | |
| sync `.get()` with a bare `await` (the floor of any async API) | 24.1 | +2.7% |
| `await db.row(q)`, root, gate free | 25.8 | +9.6% in this run; x0.992 in the A/B run |
| `await tx.row(q)` inside one transaction | 25.5 | +8.6% in this run; x1.048 in the A/B run |
| `await db.row(q)` through the root handle inside a transaction | 18.7 | -20.5% (the size of the noise) |
| 100 000 `db.row(q)` queued behind an open transaction, then run | 27.3 | +16.0% (the mutex queue: about 3.8 us per queued call) |
| no SQL at all: `stub.get()` / `await db.row(stub)` / `await tx.row(stub)` | 0.005 / 0.068 / 0.096 | the facade alone |
| one transaction: `orm.transaction(() => get())` / `await db.tx((tx) => tx.row(q))` | 40.1 / 30.5 per transaction | faster (prepared `BEGIN IMMEDIATE`/`COMMIT`) |

First seven rows: 100 000 calls, median of 5 interleaved rounds (`bench.mts`). The A/B figures are the median of 21
alternating rounds of 20 000 calls, each round's ratio to its own sync run (`bench2.mts`): bare `await` x1.012, root
x0.992, in a transaction x1.048, building through the facade's entry points x0.96 of Drizzle's own.

The facade itself costs under 0.1 microseconds per statement (one resolved Promise, two context lookups, two flag
flips); a Drizzle statement costs 16 to 45 microseconds to build and run (most of it Drizzle building the SQL). End to
end the difference is inside the machine's noise (about 5% in the A/B run), so the milestone bar (within 10% on
request-level work) is not at risk from the facade. Not measured: a whole request, and the suite's wall time.

### 12.1 PostgreSQL 19.0 in a local container (same day, same noisy machine)

Scripts: `bench-pg.mts`, `bench-pg2.mts` beside the ones above. One `select ... where id = ?` per call, 2 000 calls, 7
alternating rounds; the minimum is the honest figure on a loaded machine.

| Case | us per call, median (min) |
|---|---:|
| Drizzle on a checked-out client, no facade | 132 (109) |
| the same inside `BEGIN` | 126 (100) |
| `await db.row(q)` at the root | 212 (111) |
| `await tx.row(q)` inside one transaction | 178 (110) |
| `BEGIN`, one text query, `COMMIT` on a pooled client, by hand | 349 (250) |
| `await db.tx((tx) => tx.row(q))` | 399 (299) |

A round trip to the server is about 100 microseconds; the facade adds nothing measurable to a statement, and about 50
to a one-statement transaction, of which some 18 are Drizzle building the select that the hand-written case sends as
text. A transaction is three round trips where SQLite has none: a handler that ran 10 statements in 0.3 ms takes about
1.2 ms on PostgreSQL.

## 13. Where this contract departs from its brief, and why

1. **A failed statement dooms its transaction (4.1 rule 5), new.** Without it a body that catches a constraint error and
   carries on would commit on SQLite and fail on PostgreSQL (`25P02`, and `COMMIT` silently rolls back).
2. **`txStrict` (4.3), new.** A time limit cannot tell a long honest body from one that awaits a file; on SQLite the
   event-loop turn can, exactly. `txFailMs` stays as asked, as the hang breaker.
3. **`txFailMs` also ends a body that never settles**, by a timer, not only at commit time: a hung body never reaches it.
4. **A body that returns with a nested `tx` still open does not commit** (`TX_UNFINISHED`).
5. **Building never throws**, also for a dead frame: a throw in a timer callback is an uncaught exception that takes the
   process down. The statement fails when it is run, as a rejected Promise.
6. **`kind` gains `unavailable` and `misuse`**; `ping()` is added to `Db` (the outage probe needs the error mapper);
   `rawRow<T>` is honest about `undefined`.
7. **One more file, `db/facade.ts`**: the engine is backend-neutral (a `Driver` of about twenty functions), so the
   PostgreSQL side reuses the gate, the frames and the watchdog instead of copying them.
8. **`scripts/sql-portability-baseline.json`** gained two adapter entries (`db/sqlite.ts`, and `db/exec.ts` for its
   type-only imports), or the portability guard fails on the new files.
9. **PostgreSQL (section 9.1):** the int8 parser is set per query, not on the pool (the pool's is never used by Drizzle);
   one Drizzle instance with routed queries, not one per transaction client; `numeric` is parsed too; `openPgDb` takes
   a `pg.PoolConfig`, pings, and leaves migration and the advisory lock to boot.
10. **A doomed transaction refuses every later statement**, not only its commit, so both backends fail at the same
    place with the same code.
