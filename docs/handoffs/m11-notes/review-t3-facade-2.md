> Copied from the 2026-12-10 session scratchpad when Tier 3 landed. The proof files, mutation logs and the throwaway copy of the clone that it names are not kept; the committed tests (`m11-claims.test.ts`, `tx-options.test.ts`, `mutex.test.ts`, the dbtool and boot tests) are the standing proof.

# R-facade, second pass: the fixes of S1, S2, S3, N1 and N3

Reviewer: R-facade (Opus, read-only), 2026-12-10.
- **What was judged:** `m11-t3` at `a7fee50f`.
- **How:** in a throwaway APFS copy (`review-t3/facade-copy`), reset to that commit. I removed every proof file and restored
  every mutation afterwards.
- **Database:** the scratch prefix was `m11rf_` and `--maxWorkers` was at most 2. No `m11rf_` or `m11f_` database was left
  afterwards (checked).
- **Logs:** in `review-t3/`: `proof2-s1.txt`, `proof2-s3.txt`, `mut2-admins-removed.txt`, `run2-sqlite.log`, `run2-pg.log` and
  `guards2.txt`.

Counts: **0 blockers, 0 should fix, 7 notes.** All five fixes hold. The notes are about the accuracy of the docs, residual cases
and test hygiene.

## Blockers and should fix
None.

## Notes

**N-a. The checkpoint after a read is not "in the background". It runs on the caller's path when the gate is free.**
- **Where:** `db/facade.ts:228-237`. When the root gate is free, `void this.checkpoint()` reaches the driver synchronously
  (`whole`, then `statement`, then `tryTake`, then the op), before `Root.tx` resolves.
- **Proved** (`proof2-s3.txt` P1):
  - With no other reader, a read-only `tx` takes 0.6 ms.
  - While another process reads, it takes **128 ms**, and the event loop freezes for 129 ms.
- So the mirror export, the subject export and the purge preview each answer about 100 ms later while another process reads
  or writes. Status codes and log lines are unchanged: the sweep logs nothing and swallows its errors.
- The cost is acceptable, because it is bounded by `CHECKPOINT_BUSY_MS` and happens only under that contention. When nobody
  else reads, an empty log costs 0.1 ms, and the log left by a large commit costs 0.5 ms (its autocheckpoint had already
  copied the frames).
- **Fix:** say it as it is in ADR-0149 lines 39-43 and contracts 4.5 line 211 ("before the caller resumes when the gate is
  free"), or defer it with `setImmediate` so the response goes out first. The freeze stays either way.

**N-b. The ADR's list of what is still left misses writers and long whole-database reads.**
- **Where:** ADR-0149 line 120 lists only "another tool holding the file open, `sqlite3` by hand".
- `TRUNCATE` is held back by any connection that is in a transaction: a write transaction too, and `backupTo` (`VACUUM INTO`).
  - Proved (`proof2-s3.txt` P1b): the other process holds `BEGIN IMMEDIATE` plus one insert, and the checkpoint answers
    `false`.
  - Only outermost `readOnly` transactions sweep.
- **The gap:** `seshatctl users delete` purges while the server runs a write transaction or its nightly `backupTo` longer than
  100 ms. The CLI's single attempt fails, and its retry chain dies with `close()`. The text then stays in the `-wal` file until
  the server's next purge, read-only transaction (a scheduled export) or close.
- **Fix options:**
  - Name this case in the ADR.
  - Also sweep after `backupTo()` and `integrityCheck()`.
  - Or let `close()` make one last attempt with the handle's full `busy_timeout` when a chain is pending. The CLI can afford
    5 s; the server at shutdown has its own 10 s bound.

**N-c. Two `db.tx` spies still drop `opts`.**
- `readings/m11-claims.test.ts:157-166`: `hooked = async (fn: never) => ... original(fn)`.
- `entities/transfer/import-merge.test.ts:661-665`: the boom wrapper. The one at line 767 forwards `opts`.
- No flow with options runs under either (the reading routes and the entity-transfer import take none), so nothing is wrong
  today.
- The contract rule ("a test spy on `db.tx` must forward `opts`") is not yet true everywhere. Both fixes are one line.

**N-d. `lockWaitMs` replaces a tighter `lock_timeout` set by the operator, and it bounds each lock name, not the transaction.**
- **Where:** `db/pg.ts:183-190`.
- **Proved** (`proof2-s1.txt` 3b): with the database at `lock_timeout = 200ms` and `lockWaitMs` 1500, the lock times out at
  **1506 ms**.
- A transaction naming two locks can wait up to 2 × 5 s. No call site names two today.
- **Fix:** take `min(was, lockWaitMs)` when `was` is not `0`, and change the `PgOptions` doc to "per lock".

**N-e. On SQLite, `bothChecked` has no working path.**
- **Where:** `db/fixtures-tx.ts:121-127`.
- On SQLite the second flow fails `busy` at `BEGIN IMMEDIATE`, and the hold awaits timers, which strict mode reports as
  `TX_YIELDED`. The hold then ends only by the cap, so `raced()` is false.
- All four callers are PostgreSQL-only (`people/m11-claims.test.ts:342`, `mirror/m11-claims.test.ts:260`).
- The SQLite guarantee at the call sites rests on `tx-options.test.ts` "lock on SQLite" (two handles), which is enough.
- **Fix:** make the doc comment say "PostgreSQL only", or have the hook throw on SQLite.

**N-f. Possible flake under heavy load. It is by design and it fails loudly.**
- A second flow that reaches its lock more than 8 s late fails `raced()`.
- After the first flow's hold ends, the loser waits under `lock_timeout` 5 s. If the winner then needs more than 5 s to commit
  (it does not under any normal load), the loser gets `55P03` instead of `LAST_ADMIN` or `not empty`.

**N-g. The PostgreSQL run had one failure, unrelated to this work.**
- `entities/m11-claims.test.ts` "a purge and its preview with every scrub on rewrite and count only the caller's own link notes"
  fails with `42601` at `entities/list.ts:66` (`MATCH`): FTS search is not ported yet. The facade is not involved.

## Looked at and found sound

- **S1** (`db/pg.ts:183-190`, `mutex.ts:243`).
  - **Restore on every path** (`proof2-s1.txt`):
    - Success: the body sees the previous value (`0`, and `2s` with a database default of 2 s).
    - `55P03` at 508 ms with `lockWaitMs` 500.
    - A cancelled wait (`57014`) at 315 ms.
    - After each of them the session reads `lock_timeout` = `0`. On the two error paths `set_config(..., true)` is undone by
      the `ROLLBACK`, and the pool (max 1) hands back the same client clean.
  - **After a timeout the process is free at once:** `db.ping()` answers at 508 ms, and only the holder is idle in a
    transaction.
  - **Watchdog shorter than the bound** (txFailMs 200, bound 1000): `TX_HELD_TOO_LONG` at 1003 ms, `ping` at 1003 ms. The
    body never runs: `this.check(f)` after the locks.
  - **At the wire:** `55P03` maps to `busy`, and `isRetryable` makes it a 503 with Retry-After (`http/dispatch.ts:101-111`;
    the contention case in `storage-unavailable.test.ts`).
  - **Injectable:** `lockWaitMs` is an `openPgDb` option, and production code has no branch for tests.
  - **The docs:** ADR-0149 and contracts 4.5 now say that the watchdog reports a lock wait but cannot end it, which is true.
- **S2.** `bothChecked` ends the hold on "every flow arrived" or "a waiter in `pg_locks`" (polled through the held transaction's
  own frame), and each test asserts `raced()`.
  - Mutation, lock removed from `disableAccount` (`mut2-admins-removed.txt`): three tests fail, including the new
    1.2 s-late test, with `['fulfilled','fulfilled']` and `[true, true]`.
  - The late case that passed vacuously in the first review now fails.
- **S3, purger side** (`db/sqlite.ts:193-202`, `db/facade.ts:239-268`, `readings/purge.ts:110-121`).
  - `busy` is read from the row; for `busy` the call never throws (`OP_Checkpoint` turns `SQLITE_BUSY` into `busy=1`).
  - `busy_timeout` goes to `min(wait, 100)` and is restored in `finally`, inside one synchronous op under the root gate, so
    the restore also happens when the pragma throws.
  - **The retry chain:** one at a time (`mending`), `unref`, and `cancel(this.retry)` inside `close()`'s op.
    - After `close()` a retry fails with `DB_CLOSED` and is handled.
    - I built the narrowest ordering I could (a retry queued behind a transaction, `close()` queued behind the retry), and no
      timer survived (`proof2-s3.txt` P5: 2 attempts at close, still 2 after 400 ms).
    - No unhandled rejection occurred in any proof.
  - **The warning** is a fixed string with no value. `checkpointWal` is now called by the reading, account, entity and
    rectification-case purges.
  - **The type:** `Db.checkpoint(): Promise<boolean>`. The PostgreSQL driver answers `true`, the type is pinned, and
    `tsc -p` passes for `apps/server` and `packages/cli`.
- **S3, reader side** (`db/facade.ts:228-237`).
  - **When it sweeps:** only for an outermost `readOnly` call on the root handle (`peek(undefined)` is undefined), and only
    on SQLite (PostgreSQL has no `checkpointRetryMs`).
  - **It goes through the root gate** (`whole`):
    - It cannot run inside another frame.
    - It cannot run between `BEGIN` and `COMMIT` of a later write, which holds the gate from begin to commit.
    - It cannot run while `query_only` is on: commit and rollback reset that flag before the gate is released.
    - If a waiter was queued, the gate's hand-off gives it the gate before the sweep (FIFO, no barging).
  - **Closed or closing:** it is refused with `DB_CLOSED` and swallowed, with no unhandled rejection (P2/P3).
  - **Other databases:** `:memory:` and a database with `journal_mode=delete` answer `true` (P4).
  - **Is it the smallest design?** Yes, as far as I can see: the purging CLI is gone by the time a long render ends, so only
    the reader knows when its read is over. A rule like "only after transactions longer than 100 ms" would save little (an
    empty sweep costs 0.1 ms) and could miss several short transactions back to back.
- **N1.** A nested lock is refused with `IN_TX` before the gate (`mutex.ts:315-321`).
  - Production uses the constants only on outermost transactions: `auth/routes.ts:154`, `people/routes.ts:171`,
    `people/cli.ts:91`, `people/purge.ts:170` and `mirror/import.ts:826`.
  - None of these flows is reached inside another transaction's async context.
- **N3.** `3c3fea10` and `a7fee50f` forward `opts` in 13 spies, `dbtool/fixtures-dbtool.ts:159-161` included. Only the two in
  N-c remain.
- **The runs:**
  - Static guards: user-scope, portability, db-access, async-misuse, and Biome on `apps/server/src/db`, all clean
    (`guards2.txt`).
  - SQLite (`--project server`, with the PostgreSQL URL set, so the PostgreSQL parts of the facade tests ran too): 10 files,
    **180 passed, 8 skipped**.
  - PostgreSQL (`corepack pnpm test:pg --maxWorkers=2`; the project leaves out `sqlite.test.ts`): 9 files, **181 passed,
    1 failed (N-g), 3 skipped**.
  - The files were `db/mutex`, `db/tx-options`, `db/sqlite`, `db/pg`, `db/exec.types`, `readings/purge`, and the `m11-claims`
    files of `people`, `mirror`, `professional` and `entities`.

## Could not check

- `seshatctl` as a real second process (I used two handles or two contexts, as the tests do); a slow disk (the sweep's fsync
  was measured on this Mac's SSD only); the full suite and `corepack pnpm check`.
- `tx-options.test.ts` names its scratch databases with its hard-coded `m11f_` prefix; it drops them itself, and none remained.
