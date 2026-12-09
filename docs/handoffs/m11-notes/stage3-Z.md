# Stage 3, task Z: pending-interpretation cap, derive quota check, racy limits found by the reviews

Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-integ` (work started on 151b98a; my two commits sit on top of 78394c0, fixer X's purge commit). Model: Sonnet 5.5, advisor called twice (before the production change, and before reporting).

## H-H3-01 `add_interpretation`: the per-client cap of waiting interpretations

R/W sequence (converted code, `apps/server/src/mcp/tools-readings.ts`, before the fix):
- R `liveReading` (L56-60, two reads) -> R `gateReading` (consent) -> R count of this client's pending, live rows (`json_extract(author, '$.client_id')`, then L476-490) -> cap test (`waiting >= 100`, L491) -> pure work (`extractTrailer`, `Trailer.safeParse`) -> R export lookup (L509) -> R `userNow` (L522) -> W `exec(insert(interpretations))` (L525).
- Every step between the count and the write is an awaited statement. On SQLite a statement resolves in the microtask queue, so a second request gets in only when it was started in the same tick (an agent's parallel tool calls are exactly that); on PostgreSQL every await is a window.

Verdict: RACY. Calls of one app that arrive together all read the same count and all store: k calls overshoot the cap by k-1. A soft anti-flood cap, no security effect, but the documented limit (100) is not held.

Test (red first): `apps/server/src/mcp/m11-claims.test.ts`, 2 tests (8 calls of one app in one tick with 98 waiting, another app beside it; three calls each of two apps at 99 and 98 waiting).
Red output on the unfixed code (full log `c3-stage3-Z-red.log`):
```
AssertionError: expected [ { status: 200, ... }, ...(7) ] to have a length of 2 but got 8      (test 1)
AssertionError: expected [ { status: 200, ... }, ...(2) ] to have a length of 1 but got 3      (test 2)
```
(all 8 calls were stored: 106 waiting for a cap of 100).

Fix: the count, the cap test and the one write now run in one `db.tx` (the FIFO gate orders the callers; the body awaits statements only). P10 coupling kept: `architecture.test.ts` counts WRITES in the tool files by text and bans `.tx(` there, so the transaction is opened by a one-line helper `atomically(ctx, body)` in `mcp/ctx.ts` (a file P10 allows a `.tx(`), and the tool body calls it. `tools-readings.ts` still holds exactly one `.exec(` wrapping the single `.insert(interpretations)`, and no `.tx(`/`.update(`/`.delete(`/`rawExec(`. The count (with its one `json_extract`, as the portability baseline `mcp/tools-readings.ts json-fn max 1` allows) moved with it into the tx body: no second copy. The early check before the trailer parse is gone (nothing in between throws, so the answers are unchanged; a refused call now does its pure work first). Nothing in `architecture.test.ts` was touched.
- `mcp/ctx.ts`: new export `atomically`, import `Exec` type. `mcp/tools-readings.ts`: count + `if (waiting >= MAX_PENDING_PER_CLIENT) throw ToolError('UNAVAILABLE', ...)` + `tx.exec(tx.insert(interpretations).values(...))` inside `atomically(ctx, async (tx) => {...})`; import `atomically`.
- The ToolError thrown inside the tx comes out unchanged (contract 4.1 rule 7), so `run()` still answers `{ error: 'UNAVAILABLE', message }`.

Green: see "Runs" below.

Anchors in `scripts/mutation-user-scope.mjs`: `interpretation-accept` anchors `pendingRow` in `mcp/queue.ts`, `mcp-get-reading` anchors `liveReading`'s `if (!row || row.user_id ...)` line in `tools-readings.ts`: neither line changed.

## H-H5-02 `POST /api/rectify/cases/:id/derive`

R/W sequence (`apps/server/src/rectify/derive.ts`): `ownCase` (L355) -> `gate` -> `packOf` -> `softPart` -> first `checkQuotas(..., await usedToday())` (L360, an early refusal) -> estimate -> input -> second `checkQuotas(app, userId, jobs, await usedToday(app, userId))` (L388) -> `jobs.start` (L389, `rectify/jobs.ts`, synchronous).
- `usedToday()` (L119-140) is the only async part (settings read, audit count). `checkQuotas` (L143-161) is synchronous: it reads `jobs.running(userId)` and compares `running >= concurrent` and `used + running >= jobs_per_day`. JavaScript evaluates the argument `await usedToday(...)` first, then calls `checkQuotas` and then `jobs.start` in the same synchronous run: nothing can run between the `running` read and the registration of the job (`jobs.start` sets `entries` and `state: 'running'` synchronously; it also enforces the process cap itself).

Verdict: NOT racy in the process (the fix of conversion doc 5a holds). Per-person concurrency and the daily count (`used` from the DB plus `running` from memory) are decided in one synchronous stretch, so a same-tick burst cannot overshoot either.
- Existing proof: `rectify/z1-review.test.ts` "holds when two requests arrive together": passes (see Runs). It covers the concurrency limit only, N=2.
- GAP found: nothing exercised the DAILY limit under parallel starts. Dropping `running` from `used + running` (the very thing that makes the second check authoritative for the daily count) passed every existing test. Added `apps/server/src/rectify/m11-claims.test.ts`: 8 derives in one tick, `JOBS_PER_DAY=2`, per-person and process caps at 8 -> exactly two 200 and six 429 `COMPUTE_BUSY` with finding `JOBS_PER_DAY`, `running()` is 2 then 0 after the cancels.
- Mutation proof that the test bites: see Runs.
- No code change in `derive.ts`.

Residual, PG only, NOT fixed (review `claims.md` pitfalls, H-H5-02): a job's state flips to `done`/`failed` (`rectify/jobs.ts` L140-146) and leaves `running()` before `settle` (`derive.ts` L229) commits its audit row. A derive whose `usedToday()` snapshot is taken before that commit and whose `checkQuotas` runs after the flip counts the job in neither `used` nor `running`: one search over `jobs_per_day`, once, at the boundary of the day's limit. On SQLite the flip and the audit write follow in one microtask chain, so no request lands between. A fix would count a job as running until its settle has committed (a counter in `derive.ts` or a state in `rectify/jobs.ts`, which is not mine). Harmless, left.

## Found, not fixed (outside the two flows)
- R27 attachment quota (`attachments/routes.ts` L72-109, `assertQuota` in `attachments/files.ts` L85-109): N uploads in flight all pass `assertQuota` before any row is stored, so a person overshoots the limit by up to N-1 photos (the code's own shortcut comment at L82 says "by one photo", which is only right for two). Real I/O (sharp, fs) sits between check and write, so it is reachable on SQLite and predates the conversion. The sum and the insert would have to share the `db.tx` at L107. Left as the task says.
- Stale comment, same handler, `attachments/routes.ts` L106: "nothing yields from here to the insert" is no longer true (`ownReading` and the `BEGIN` are awaits; on PostgreSQL real I/O). Consequence is small (a reading trashed in that window gets its photo in the trash). Not changed.
- The cap count itself (`json_extract(author, '$.client_id')`) is SQLite-only SQL, listed in the portability baseline for `mcp/tools-readings.ts`; its PostgreSQL port is its own item and still open (the same predicate is in `mcp/queue.ts` and `oauth/clients.ts`).

## Runs (all `corepack pnpm exec vitest run --project server --maxWorkers=2`, SQLite, strict tx mode from the project env)
- Cap test red on the unfixed code: 2 of 2 failed (`c3-stage3-Z-red.log`). Green after the fix: `mcp/m11-claims.test.ts` 2 of 2.
- Whole `apps/server/src/mcp` folder after the fix: 18 files, 277 tests passed (`c3-stage3-Z-mcp-green.log`); this includes `architecture.test.ts` (P10, untouched, green), `p10.test.ts` (the serial cap: 100th ok, 101st UNAVAILABLE, reject frees a slot), `tools`, `regressions`, `records`, `queue`, `access`, `privacy`.
- Derive, real code: `rectify/z1-review.test.ts` (7) + `rectify/derive.test.ts` (20) + `rectify/m11-claims.test.ts` (1): 3 files, 28 passed.
- Derive, mutation proofs (derive.ts edited temporarily and restored with Edit; `git diff --quiet -- apps/server/src/rectify/derive.ts` is clean; log `c3-stage3-Z-mutation.log`):
  - A: `await new Promise((r) => setImmediate(r))` between the second `checkQuotas` and `jobs.start`: `m11-claims` fails (`expected 8 to have a length of 2`: all eight started) and `z1-review` fails (`[200, 200]` instead of `[200, 429]`). So both tests see a window between check and start.
  - B: `used + running >= jobs_per_day` weakened to `used >= jobs_per_day`: z1-review and all 20 of derive.test.ts still pass (27 of 28), only `m11-claims` fails. This is the gap the new test closes.
- Guards: `check-async-misuse`, `check-db-access`, `check-user-scope` (302 statements, 124 annotated, as before), `check-sql-portability`, `check-no-randomness`: ok. Biome check on the four files: clean. `tsc --noEmit -p apps/server`: exit 0.

## Commits (branch m11-integ, explicit paths, nothing pushed)
- 5369656 fix(server): the add_interpretation cap test and its one write run in one transaction (mcp/ctx.ts, mcp/tools-readings.ts, mcp/m11-claims.test.ts; "cap test" in the subject means the cap check, not a unit test)
- 548f59b test(server): the daily derive limit holds when searches start together (rectify/m11-claims.test.ts)

## Files changed
- `apps/server/src/mcp/ctx.ts` (new export `atomically`, one type import)
- `apps/server/src/mcp/tools-readings.ts` (cap count, cap test and the one write inside `atomically`)
- `apps/server/src/mcp/m11-claims.test.ts` (new)
- `apps/server/src/rectify/m11-claims.test.ts` (new; test only, `derive.ts` unchanged)

## For the lead
- P10: the test file is untouched. The textual pins still hold (one `.exec(` in the tool files, wrapping the one `.insert(interpretations)`; no `.tx(`/`.update(`/`.delete(`/`rawExec(` there). The transaction is opened in `mcp/ctx.ts`, which P10 allows (it only bans `.insert(`/`.update(`/`.delete(` there). What still stops a second write being added through `atomically`: the exactly-one `.insert(` pin over the tool files, the exactly-one `.exec(` pin, and the bans on `.update(`, `.delete(`, `rawExec(`, `.prepare(`, `$client` and raw INSERT/UPDATE/DELETE text. These are text pins, not a proof: an `insert(...).returning()` read through `.rows(` would not trip the `.exec(` pin, only the `.insert(` pin, so a reviewer should read any new `atomically` caller.
- `scripts/mutation-user-scope.mjs`: no anchor moved (ids `interpretation-accept` and `mcp-get-reading` match untouched lines).
- The cap test file has no `sqlite-only` marker (it reads rows through the facade); on the PostgreSQL project it will fail until the `json_extract` count is ported, like every other add_interpretation test (that port is a separate open item).
