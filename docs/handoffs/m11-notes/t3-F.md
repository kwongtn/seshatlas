# T3-F working notes: `db.tx` options `readOnly` and `lock`, and their call sites (2026-12-10)

Agent: Sonnet 5.5 with the advisor (2 calls). Decision record: [ADR-0149](../../adr/0149-transaction-options.md). Contract:
[m11-contracts.md](../m11-contracts.md) sections 2, 4.5, 5 and 9. Branch `m11-t3` of the scratch clone; nothing was pushed.

## What I built
1. **Facade** (`db/exec.ts`, `facade.ts`, `mutex.ts`, `sqlite.ts`, `pg.ts`, `pg-locks.ts`): `tx(fn, opts?: TxOptions)` with
   `readOnly` and `lock`; `TX_LOCKS = ['setup', 'admins']` (its order is the global acquisition order); `TX_LOCK_KEYS` (8 ASCII bytes as a
   big-endian int64: `SeshSetp`, `SeshAdmn`); new `misuse` codes `TX_READ_ONLY` (dooms the transaction) and `TX_LOCK_READONLY`.
   SQLite read-only = `PRAGMA query_only = ON` plus a deferred `BEGIN`; PostgreSQL read-only = `REPEATABLE READ READ ONLY`; PostgreSQL
   write transactions now say `READ COMMITTED` explicitly.
2. **Call sites**, one commit per group: `readOnly` on the mirror render (also the account export, `exportMirror`, the scheduled export),
   the subject export and the entity purge preview; `lock: 'admins'` on `PATCH /api/people/:id`, `disableAccount`, `purgeAccount` (so
   `deleteAccount`, `DELETE /api/me`, `DELETE /api/people/:id`); `lock: 'setup'` on `createUser` and on the import into an empty instance.
3. **Test support** `db/fixtures-tx.ts` (new, a `fixtures-*` file, so the guards treat it as test code): `otherProcess(ctx)` (a second
   context on the same database, as `seshatctl` opens it; short busy wait on SQLite), `probeTx(db)` (after each outermost body, tries a
   write on that transaction inside a savepoint that is never kept), `bothChecked(dbs, ms)` (holds each flow before its first write until
   the other has checked too, or `ms` passed).

## Decisions
- **Lock in the body's scope, after BEGIN.** The wait is inside the watchdog and a failed lock rolls back and frees the gate like any
  statement. One order for all callers (`TX_LOCKS`), duplicates dropped.
- **Lock plus `readOnly` is `misuse`** (`TX_LOCK_READONLY`), also when inherited: a REPEATABLE READ snapshot is taken by the lock call itself,
  before the wait, so it would not see what the previous holder committed (measured on PostgreSQL 19). The brief said PostgreSQL has no
  problem with it; it accepts it, and the snapshot is stale, so the facade refuses.
- **The brief's "held until the outermost ends" is true only when the savepoint is released.** A lock taken in a savepoint that is rolled
  back to goes with it (measured, pinned by a test). ADR says so.
- **Explicit `BEGIN ISOLATION LEVEL READ COMMITTED`.** The lock guarantee depends on READ COMMITTED; a database whose default is another
  level would silently break it. Pinned by a test that sets the database default to REPEATABLE READ.
- **`readOnly` on SQLite sets `query_only` only for the length of the transaction**, reset on commit, rollback, a failed `BEGIN`. The one
  flag in the driver is safe because the connection runs one top-level transaction at a time (the gate). `SQLITE_READONLY` is mapped to
  `TX_READ_ONLY` only while that flag is set.
- **`ADMINS_LOCKED` and `SETUP_LOCKED`** are two constants in `auth/accounts.ts`, beside `assertNotLastAdmin` and `hasPassphrase`: one
  place names the rule, and `fn, CONSTANT` keeps Biome from re-indenting the 30 to 100 line bodies (the diffs are 3 to 10 lines each).
- **`previewPurge` had no transaction** (separate statements). It is now one read-only transaction, so its counts come from one snapshot.
- Test spies on `db.tx` that dropped the second argument (`holdRows` in `mirror/m11-claims.test.ts`, the subject-export spy and the three
  spies of `people/m11-claims.test.ts`) now forward `opts`, or the converted sites would have run as write transactions in those tests.

## Evidence
Every site's test was written first and run on the unchanged code (logs in the scratchpad `m11f/logs/`):
| group | test | on the old code |
|---|---|---|
| facade | `db/mutex.test.ts` (fake driver) | 9 failed, 4 passed |
| facade | `db/tx-options.test.ts` (both backends) | 28 failed, 9 passed (after the data-only stubs; the first run failed on missing exports) |
| render | probe write on the render's transaction | write allowed (SQLite and PG) |
| render | another process writes during the render | SQLite: 503 `STORAGE_UNAVAILABLE` (busy, the 1c bug); PG: the mirror holds the other process's row |
| subject export, preview | probe write | write allowed; the preview opened no transaction |
| `admins` | three flows, two processes | `fulfilled, fulfilled`: no administrator left (PG) |
| `setup` | `createUser` against `importMirror` | two accounts (PG) |
Mutations (restored afterwards): lock taken in the caller's order fails 3 facade tests; lock removed from `PATCH /api/people/:id` fails the
route test, from `disableAccount` fails two, from `purgeAccount` fails one, from `createUser` or from the import fails the setup test.
Focused runs at the last code commit:
- SQLite project (`--project server`, with `SESHATLAS_TEST_DATABASE_URL` set so the PostgreSQL parts of the facade tests ran):
  `db/mutex.test.ts`, `db/tx-options.test.ts`, `db/exec.types.test.ts` 44 passed, 3 skipped (the backend-specific cases of a loop);
  the five `m11-claims` files (`mirror`, `professional`, `entities`, `people`, `auth`) 60 passed, 4 skipped (the PostgreSQL-only
  two-process tests). Whole folders, SQLite: `src/db` 346 passed, 5 skipped (at the facade commit); `mirror professional entities me`
  772 passed (two timeouts under a loaded machine, both pass alone); `people` 119 passed, 3 skipped; `auth mirror account` 284 passed, 1 skipped.
- PostgreSQL 19 (`server-pg`, prefix `m11f_`): the same five claims files 44 passed, 20 failed. All 20 are `entities/` (17) and `professional/`
  (3) tests that purge an entity and die at `entities/store.ts:309` (`json_extract`, the baseline raw-SQL port; one of them is my preview
  test). `mirror`, `people`, `auth` claims all pass, including the three two-process `admins` tests, the `setup` test and the render
  tests. `auth mirror account people` as folders: 222 passed, 2 failed (`mirror/import.test.ts`, the same `json_extract`).

## Found, not fixed
- **`SESHATLAS_MAX_USERS` across processes** (`assertRoom`: invite accept, `enableAccount`, PATCH enabling an account, `import --as`) is a
  check-then-write of the same shape and can be exceeded by one with two processes. It needs a third lock name (`room`); the brief says
  not to add one. Backlog H-H1-16.
- **No `lock_timeout`.** A flow waits for a holder as long as the holder's transaction lasts (short, under the watchdog). A timeout would
  be SQLSTATE `55P03`, already `busy` and a 503.
- **A lock that is not taken is not a guarantee**: nothing enforces that a new flow applying `assertNotLastAdmin` opens its transaction
  with `ADMINS_LOCKED` (the doc comment of `assertNotLastAdmin` says so).
- **`readOnly: true` is ignored inside a write transaction** (a savepoint cannot be downgraded). Every caller of the three read-only sites
  runs at top level today; one that wrapped a render in a write transaction would render with the write lock.
- **Test spies that drop `opts`** and would silently turn an option into nothing: `dbtool/fixtures-dbtool.ts:141` (L4's path), and in
  `llm/`, `attachments/`, `packs/`, `entities/` (`m11-claims.test.ts`), `entities/transfer/` (`m11-claims`, `import-hardening`,
  `import-merge`), `rectify/m11-claims.test.ts`. None wraps a flow with options today.
- **On PostgreSQL the entity purge and its preview fail at `entities/store.ts:309` (`json_extract`)**, the baseline raw-SQL port of Tier 3
  (c3-raw-sql, `scripts/sql-portability-baseline.json`). My preview test shares that failure on the `server-pg` project until it is ported;
  the 19 other failures of `entities/` and `professional/` claims files on PostgreSQL have the same cause.
- `readings/purge.ts` has no preview, so there was nothing to convert there.
- Read-only candidates: every `db.tx` of `apps/server/src` was listed, block bodies and the expression or function-reference forms
  (`readings/store.ts:227` reindexes, `mcp/ctx.ts:172` `atomically` is `add_interpretation`'s write, `dbtool/copy.ts` loads a target):
  none is a pure read besides the three converted. The scanner of the first pass missed the expression bodies; the second grep did not.
- The subject export still has no per-person concurrency cap (backlog 1c, not part of this task).

## Not checked
- The whole suite and `corepack pnpm check` (the brief forbids them here): focused folders only, SQLite for `db`, `mirror`, `professional`,
  `entities`, `me`, `people`, `auth`, `account`; PostgreSQL for the claims files and `db`.
- A second PostgreSQL server version, a pooler (PgBouncer in transaction mode would break session-level assumptions; advisory
  transaction locks are fine with it, but nothing was tried).
- The web app and the Docker image (no UI string or built-in asset changed).
- `packages/cli` runs the same functions through `lib.ts`; its own tests were not run.

## Files changed
`db/{exec,facade,mutex,sqlite,pg,pg-locks}.ts`, `db/{mutex,tx-options,exec.types}.test.ts`, `db/fixtures-tx.ts` (new);
`mirror/export.ts`, `mirror/import.ts`, `professional/subject-export.ts`, `entities/purge.ts`, `people/{routes,cli,purge}.ts`,
`auth/accounts.ts`, `auth/routes.ts`; `mirror/`, `professional/`, `entities/`, `people/` `m11-claims.test.ts`;
`docs/adr/0149-transaction-options.md`, `docs/handoffs/m11-contracts.md`, this file. Mutation anchors of
`scripts/mutation-user-scope.mjs`: all 19 still match once, none moved.

## Commits
1. `a4f66a4` feat(server): db.tx takes readOnly and lock options (facade, drivers, keys, tests)
2. `ab24c94` feat(server): the mirror render, the subject export and the purge preview are read-only transactions (+ `db/fixtures-tx.ts`)
3. `51b9fb8` fix(server): the last administrator holds across processes: every transaction that applies the rule takes the admins lock
4. `542669c` fix(server): the first account is claimed once across processes: setup and the import into an empty instance take the setup lock
5. the docs commit that holds this file: ADR-0149, contracts 2/4.5/5/9, the type pin in `db/exec.types.test.ts`, a comment in `entities/purge.ts`

## For the orchestrator: what to tick in `m11-stage3-backlog.md`
- Section 4, "H-H5-01 (import into an empty instance) and the setup claim": closed by the `setup` lock, commit 542669c (facade a4f66a4). The owner's choice was a
  transaction lock; the "CLI refuses when the server lock is held" alternative was not built.
- Section 4, "Last-admin check across processes on PostgreSQL (H-H1-03, PG part)": closed by the `admins` lock, commit 51b9fb8.
- Section 1c, "The mirror render holds the SQLite write lock for the whole render": closed by commit ab24c94 (the subject export and the
  entity purge preview are read-only too). The sentence "also: the subject export has no per-person concurrency cap" stays open.
- Stays open and should be written down: `SESHATLAS_MAX_USERS` across processes (needs a `room` lock), the PostgreSQL port of
  `entities/store.ts:309`.

## Commands to re-run
```
export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url)
cd apps/server
corepack pnpm exec vitest run --project server --maxWorkers=2 src/db/mutex.test.ts src/db/tx-options.test.ts src/db/exec.types.test.ts
corepack pnpm exec vitest run --project server --maxWorkers=2 src/mirror/m11-claims.test.ts src/professional/m11-claims.test.ts src/entities/m11-claims.test.ts src/people/m11-claims.test.ts
SESHATLAS_TEST_DB_PREFIX=m11f_ corepack pnpm exec vitest run --config vitest.pg.config.ts --maxWorkers=2 src/mirror/m11-claims.test.ts src/people/m11-claims.test.ts
```
