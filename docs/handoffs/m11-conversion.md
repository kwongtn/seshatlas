# M11.0 conversion to the async `Db`/`Exec` facade: handoff (2026-12-09)

The server's data access went from synchronous better-sqlite3/Drizzle calls to the async facade of contract
`docs/handoffs/m11-contracts.md`, on SQLite only. Built in a private clone (branch `m11-async`) and delivered as one
patch against main. Nothing here changes behaviour beyond what `await` requires, except the one race fixed in 5a;
the open race list (section 9) is the input of the check-then-write audit (section 11, not started).

- Clone: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-async` (frozen copy: `stage1-gate`).
- Base: main `3328ac2` (merged into the branch). Patch: `git diff 3328ac2..stage1-gate`, written to
  `/private/tmp/claude-501/s/361461587217/scratchpad/m11/m11-async.patch` (`git apply --check` clean on 3328ac2).

## 1. Codemod

`/private/tmp/claude-501/s/361461587217/scratchpad/m11/codemod/m11-async.mjs` (scratch, not in the repo; ts-morph 28,
TypeScript 6.0.2, over `apps/server/tsconfig.json` and `packages/cli/tsconfig.json`). `node m11-async.mjs <root> 1|2|clean [--dry]`.

- **Phase 1** (rewrite statements). Drizzle methods are recognised by their declaring file (`sqlite-core/db.d.ts`: raw or
  transaction; other `sqlite-core` files: builder). Each terminal becomes `await ROOT.row/rows/exec(chain)` where ROOT is
  the database handle the chain starts from (followed through variables and one-argument helpers); raw
  `db.get/all/run(sql)` become `rawRow/rawRows/rawExec`; `.transaction(cb)` becomes `await ROOT.tx(async (tx) => ...)`.
  Counts: `.get()` 216, `.all()` 411, `.run()` 447, `.transaction(` 77, raw `run` 9, raw `all` 18, raw `get` 3,
  `$client` in tests 205, `Db`/`Exec` type imports moved to `db/exec.js` 33; 289 file edits.
- **Phase 2** (propagate). Every function that now awaits becomes `async` with `Promise<...>` on its declared return type;
  its callers are found by the checker (also through element-access names such as `packHandlers['GET /api/decks']`) and
  awaited, to a fixpoint. Methods and interface members are followed through `/*@m11*/` markers, stripped at the end
  (`clean`). A callback is made async only when its contextual return type accepts a Promise; array methods and zod
  callbacks are always refused and reported for hand work. `expect(() => f()).toThrow` became
  `await expect(f()).rejects.toThrow` (20). Totals over four passes: 633 functions made async, 2215 awaits added,
  13 functions that already returned a Promise gained `async` without a marker (`exportMirror` is one: its declaration
  already said `Promise<...>`, so only `async` was added).
- Idempotent: a dry rerun of both phases changes 0 files. The final REPORT holds two informational lines
  (`rectify/adopt.test.ts:35` passes `m.audit` to a mock; `settings/store.ts:101` names `typeof loadSettings`, handled in 3).

## 2. Hand edits and the choices behind them

Array callbacks: `Promise.all` only where the reads are independent and the order of the result comes from the array,
never from completion; a sequential `for...of` for writes and for anything whose side effects or order matter.

- `Promise.all` over pure reads: `readings/list.ts` (`toReading`), `people/list.ts`, `people/routes.ts`, `oauth/api.ts`,
  `oauth/permissions.ts` (3 sites), `plan.ts` (`decided`), `llm/bundle.ts` (`placementsOf`), `mcp/queue.ts`,
  `mcp/tools-entities.ts` (links), `mcp/tools-packs.ts` (meanings), `mcp/tools-readings.ts` (items, mentions, kept).
- Sequential: `packs/install.ts` (the `staged.map` inside the transaction became `for...of` with `push`);
  `llm/bundle.ts` (the readings `flatMap`: the `entityIds` set keeps reading order); `mirror/import.ts` (`held`, and the
  tag `forEach` became `for (const [position, name] of tags.entries())`); `mcp/cursor.ts` (`pageVisible` awaits its
  callback per row, so paging stops at the same row as before).
- Hoisted reads: `packs/routes.ts` reads `chain(req)` and `names(req)` once before its synchronous maps.
- Signatures: `llm/records.ts` `asChild` takes `find: () => Promise<T>`; `mcp/ctx.ts` `Ctx.redactor` returns
  `Promise<Redactor>`; `mcp/tools-packs.ts` `guard` is async; `me/export.ts` zipStream's `done` may return a Promise and
  `report` is awaited before `controller.close()`; `settings/store.ts` uses
  `NonNullable<Awaited<ReturnType<typeof loadSettings>>>`; `oauth/api.ts` awaits `permissionRequestView` at both sites
  (called through an export alias the propagation could not see).
- Unique-violation checks use the predicates of `db/exec.ts` instead of message parsing:
  `entities/transfer/commit.ts` (`isUniqueViolation`), `mirror/import.ts` `idCollision` (`uniqueViolationOn(e, 'id')`).
- `/readyz` uses `await app.db.ping()`.

## 3. Caches of database values (collector c8)

- **`PackRegistry`** is a snapshot. `load()` reads the `packs` table once and sorts it; `reload()` reloads; the
  accessors (`all`, `byRef`, `resolve`, `ofKind`, `isLatest`, `overlaysFor`, `manifests`) stay synchronous and throw if
  `load()` never ran. Wired: `await packs.load()` in `createContext`; `await app.packs.reload()` after every write to
  `packs` outside the registry, which are the transactions of `packs/install.ts` (install, remove, enable) and
  `mirror/import.ts:908`. Tests that write `packs` directly call `reload()` (`diagrams/diagrams.test.ts`, 2 sites).
- **`Req.tz`**: `reqTz` is async and keeps its per-request memo (`req.tz ??= await userTz(...)`).
- **Time helpers**: `instanceTz`, `userTz`, `reqTz`, `serverNow`, `userNow`, `reqNow` are async. The three default
  parameters that read the database moved into the body: `serverNow(app, tz?)` (`tz ?? await instanceTz(app)`),
  `context/snapshots.ts` (`now?`, `now ?? await serverNow(app)`), `auth/accounts.ts` `ensureInstanceRow` (`at?`).
- **`Scheduler`**: `start()` is async and awaits `lastScheduledSlot` per job before the first `settle()`; `settle()` is
  async; `main.ts` awaits `start()`. The ticking was already async.
- **`ctx.redactor()`** (MCP): async; the lazy per-`Ctx` list of entities is kept. Two concurrent first calls may both
  read it; the reads are identical, so the last write wins harmlessly.
- **`statsReadings`**: `cardOf = cached(async ...)` memoises the promise; callers await it.
- **`setupCode`**: `prepareSetup` is async and awaited at boot (`main.ts`) and in the harness.

## 4. The `$client` mapping

- Production: `main.ts` shutdown `app.db.close()` (exit 1 when closing fails); `lib.ts` `closeDataDir` awaits
  `app.db.close()`; `backup/backup.ts` `await app.db.backupTo(snapshot)`; `readings/purge.ts`, `entities/purge.ts`,
  `rectify/case-trash.ts` `await app.db.checkpoint()`; the harness closes with `await ctx.db.close()`.
- Tests that need the raw handle use `sqliteClient(db)` and carry `// sqlite-only: <why>` as their first line. The CLI
  tests (`packages/cli/src/__tests__/users.test.ts`, `data.test.ts`) import it by relative path from
  `apps/server/src/db/sqlite.js`, as they already import the server.
- `db/open.ts` re-exports the facade types and `openDb(file)` returns `openSqliteDb(file)`.
- `apps/server/vitest.config.ts` sets `SESHATLAS_TX_STRICT=1` and `SESHATLAS_TX_FAIL_MS=10000`.

## 5. Test adaptations

- `expect(() => f()).toThrow` to `await expect(f()).rejects` (20 by the codemod, `mu6-usernames.test.ts` by hand).
- Fault injection that replaced `db.transaction` now replaces `db.tx` (`mirror/import-hardening.test.ts`,
  `mirror/import-merge.test.ts`; `mesoamerican-gate.test.ts` spies on `tx`).
- `numerology-wiring.test.ts`: the relational `db.query...findFirst()` became `row(select ...)`.
- **The cross-user matrix's rollback** (`test/cross-user/testing.ts` `rolledBack`): the raw `SAVEPOINT xuser` through
  `$client` collided with the facade's `BEGIN IMMEDIATE` ("cannot start a transaction within a transaction", 105 of 419
  tests failed with 500). It is now a `db.tx` whose body throws a sentinel, as contract section 11 asks: `app.request`
  runs in that async context, so the app's own transactions nest as savepoints under it, as they nested under the raw
  savepoint before. Known difference from production: a root statement of the handler joins that transaction, so a
  failure the handler swallows dooms it (`TX_ABORTED` on its later statements). No route of the matrix does that today
  (419 of 419 green after the merge of the doom rule); if one ever does, the 500 is this helper, not the route.
- `mirror/mu6-usernames.test.ts`: the fake database handed to `freeUsername` gained `row: async () => undefined`.
- **Main's facade tests** (`db/sqlite.test.ts`, `db/pg.test.ts`) clear `SESHATLAS_TX_STRICT` and `SESHATLAS_TX_FAIL_MS`
  at module load: they set their hooks per test, and seven of them (bodies that await timers on purpose, the slow-report
  tests) failed with `TX_YIELDED` under the project-wide `env` that contract section 11 asks for. Confirmed by main (2026-12-09).

## 5a. Races the conversion opened, found by the suite and fixed

- **`rectify/derive.ts`, `POST /api/rectify/cases/:id/derive`** (caught by `rectify/z1-review.test.ts` "holds when two
  requests arrive together": `[200, 200]` instead of `[200, 429]`). The second quota check, meant to run "with no await
  before `start`", read `jobs.running(userId)` and then awaited `userNow` and the audit count, so two requests both saw
  no job running and both started one. Fix: the database half is `usedToday()` (async); `checkQuotas()` is synchronous
  and reads the running count, so `checkQuotas(..., await usedToday(...))` is followed by `jobs.start` in one
  synchronous stretch. Same answers and the same order of checks; green after the fix.

## 5b. Test results on SQLite (strict mode, `SESHATLAS_TX_FAIL_MS=10000`)

- Whole server project, once, `--maxWorkers=4`, after the merge of main 47a5e17: 5162 passed, 3 failed, 28 skipped
  (286 files). The three: the derive race (5a, fixed), the `mu6-usernames` fake (5, fixed), and `rectify/derive.test.ts`
  "answers a small search inline" (`expected inline, got job`: the search outran the inline threshold on a machine at
  load average 20 to 100; green alone and green in the rerun). Rerun of the three files after the fixes: 34 of 34.
- `packages/cli`: 26 of 26. `db/` (the facade's own tests): 118 passed, 24 skipped (PostgreSQL, no server).
- A first full run at the default worker count, at load average 101, timed out in `beforeAll` hooks of a dozen files
  (60 s each); it was stopped and is not counted. The counted run shows no `TX_HELD_TOO_LONG`, `TX_YIELDED` or `TX_ABORTED`.

## 6. P10: the MCP one-write architecture test (`mcp/architecture.test.ts`), option (a)

The test pinned "the MCP tools write only through one `.insert(interpretations)...run()`". After the conversion the write
is `await ctx.app.db.exec(ctx.app.db.insert(interpretations)...)`. The test now requires, at equal or greater strength:
exactly one `.exec(` across `mcp/tools-*.ts`, in `tools-readings.ts`, with the single `.insert(interpretations)` inside
its parentheses (found by a parenthesis walker that skips strings and comments); none of `rawExec(`, `sqliteClient(`,
`$client`, `.prepare(`, `.tx(`, `.transaction(` in the tool files; the field checks run on the slice from
`.insert(interpretations)` to the parenthesis that closes that `exec(`. The other two tests are unchanged.
Mutation proof (`/private/tmp/claude-501/s/361461587217/scratchpad/m11/teeth.sh`, log `teeth.log`): baseline 3 passed;
a second `.exec(` 2 failed; a `rawExec` write, an `.update(`, and `'accepted'` inside the insert 1 failed each; restored
3 passed.

## 7. Guards (clone after merging main 47a5e17)

- `node scripts/check-db-access.mjs`: `db access guard ok: 526 files, 1 escape(s), 98 sqlite-only marker(s)`; every rule,
  D0 to D11, at zero (the baseline before the conversion was 1446 findings). The one escape is
  `search/fold.diff.test.ts`, whose ADR-0140 differential test imports `pg` for its own scratch database (open point 3
  of `m11-db-access-guard.md`). Markers: 95 `// sqlite-only: raw SQLite handle (sqliteClient)` written by the codemod
  where a test used `$client`, 3 `// sqlite-only: opens the backup's db.sqlite with better-sqlite3`. A pattern scan of
  the 98 files: 44 use something only SQLite has (`sqlite_master`, PRAGMA, `rowid`, FTS tables, `new Database(`,
  migrations, triggers, WAL); **54 use the raw handle only for plain reads and writes of ordinary tables** and can move to
  the facade (`rawRow` with portable SQL); main deferred that to the PostgreSQL test-project step. List:
  `/private/tmp/claude-501/s/361461587217/scratchpad/m11/sqlite-only-class.txt`.
- `node scripts/check-async-misuse.mjs`: ok, 530 files, 0 escapes.
- `node scripts/check-user-scope.mjs`: 301 statements checked, 123 annotated.
- `node scripts/check-sql-portability.mjs`: ok. Eleven entries of `scripts/sql-portability-baseline.json` were deleted
  because the conversion removed the uses (`raw-handle` in `main.ts`, `lib.ts`, `backup/backup.ts`, `readings/purge.ts`,
  `entities/purge.ts`, `rectify/case-trash.ts`; `pragma` in the three purges; `raw-statement` and `vacuum` in
  `backup/backup.ts`). Its informational `sync-call` (23 in 7 files) is `db/sqlite.ts` plus `app.packs.all()`, the
  registry's own synchronous accessor.
- Typecheck of every package (`corepack pnpm -r --if-present typecheck`): 8 of 8; server and CLI again after the last
  merge, 0 errors. Biome: clean on every changed file (run per file, never over `*.md`/`*.yaml`).

## 8. User-scope mutations

Biome's re-indentation moved six anchors of `scripts/mutation-user-scope.mjs` (`interpretation-accept`,
`permission-requests`, `connected-apps-list`, `sessions-list`, `mirror-readings`, `mirror-attachments`); they were
re-anchored to the formatted text with the same meaning (`interpretation-accept` still drops
`eq(readings.user_id, userId)` from the pending-queue lookup). `corepack pnpm mutation:user-scope` (all 16): baseline
green with 419 tests, **16 of 16 caught**, exit 0; `interpretation-accept` is caught by 4 tests including
`POST /api/interpretations/:id/accept`. Log: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/mutation.log`.
That run predates the merge of main 47a5e17 (the doom rule); after it, `corepack pnpm mutation:user-scope
interpretation-accept` again: baseline green with 419 tests, caught by 4 tests, exit 0 (`mutation2.log`).

## 9. Where an await now sits between statements that ran in one synchronous stretch

Before, a handler's statements ran back to back on one thread, so no other request could interleave between them. Now
each `await` is a point where another request can run. This is the starting list for the check-then-write audit
(m11 doc 5.4; brief `c3-brief-P2.md`, map `c3-hall.txt`, 209 files); the audit itself was not part of this step.
Scan: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/hscan/scan.mjs`, output `candidates.tsv`. It lists
production functions, outside any `tx` body, whose own body awaits two or more statements with a write among them
(R read, W write, T a whole `tx`, with line numbers). It does not follow helper calls, so a helper that its caller runs
inside a `tx` (`writeRows`, `insertReading`, `writeEntities`, `writeAliases`) shows up although it is safe there, and a
handler that calls a read helper and then a write helper does not show up; `c3-hall.txt` covers those.

Read, then write (the shape of a check-then-write race):
- `auth/reset.ts` `issueReset` (R33 W40); `auth/routes.ts:203` handler (R209 W215 W224); `auth/session.ts`
  `readSession` (R48 W65 W70)
- `entities/store.ts` `allocatePseudonym` (R347 W358): the pseudonym counter
- `llm/records.ts` `syncPredictionStatus` (R85 R88 W97); `llm/routes.ts:164` handler (R198, then a `tx` at 245)
- `mcp/tools-readings.ts` `addInterpretation` (R478 R509 W525)
- `oauth/permissions.ts` `noteRequested` (R50 W60); `oauth/store.ts` `verifyBearer` (R625 R637 R646 W655)
- `readings/store.ts` `rederivePlacements` (R648, then a `tx` at 661), `reindexMethodReadings` (R682, `tx` at 690)
- `rectify/store.ts` `writeRevision` (R268 W280 W291 R292 R298)

Several writes in a row (another request can now see the state between them):
- `auth/sessions.ts:23` handler (W28 R37); `entities/store.ts` `reindexEntity` (W281 R283), `writeAliases` (W437 W439)
- `llm/routes.ts` `softDelete` (W75 W78); `oauth/clients.ts` `sweepClients` (W98 W99 W101 W104)
- `oauth/permissions.ts` `liveRows` (W205 R208); `oauth/store.ts` `revokeGrant` (W342 W349), `revokeClientTokens`
  (W365 W372); `people/revoke.ts` `revokeAccess` (W18 W20 W22 W30)
- `readings/purge.ts` `deleteReadingRows` (W84 W88 W92); `rectify/purge.ts` `applyCasePurge` (W108 W110);
  `rectify/mirror.ts` `writeCases` (W265 W288)
- helpers that their callers may already run inside a `tx`: `mirror/import.ts` `writeEntities`, `insertReading`;
  `readings/store.ts` `writeRows`; `entities/transfer/commit.ts` `writeAliases`, `writeEntities`

The flows the coordinator named for the audit (setup claim, auth-code redemption, refresh rotation, invite and reset
use, quota, max users, pseudonym counters, pending interpretation accept and reject) mostly run through helpers, so most
are not in this direct list; they are in `c3-hall.txt`.

## 10. Survivors of the sync idioms

The db-access guard is type-aware and reports none. A plain grep for `.get()`, `.all()`, `.run()`, `.values()`,
`.transaction(`, `$client` and `.prepare(` outside `apps/server/src/db/` still matches, and every match is one of these:
- the 98 files marked `// sqlite-only:` (section 7), which keep `sqliteClient(db)` and synchronous better-sqlite3 calls;
- `app.packs.all()` and the registry's own `this.all()` (the synchronous snapshot accessor, section 3);
- `.values()` of a `Map` or `Set`, and `cookies.values()` in the harness;
- regular-expression text in `mcp/architecture.test.ts` and in the guards;
- `apps/server/scripts/pg-parity.ts`, main's raw better-sqlite3 parity script, outside the guard's scope.

## 11. Stage 3, not started: the check-then-write audit

Stopped on the coordinator's order (owner conserving tokens); nothing of it was begun, no helper ran.

Flows to audit, by group (paths under `apps/server/src`):
- **auth** (`auth/`, `people/`, `account/`): first-run setup claim (`POST /api/setup`, `auth/routes.ts` ~159,
  `auth/setup.ts`); invitations (`auth/invites.ts` `issueLink`, `openLink`, `claimLink`, `acceptInvite`); max users
  (`assertRoom`, `assertInviteSlot`, callers incl. `people/routes.ts:54`); reset links (`auth/reset.ts` `issueReset`,
  `acceptReset`); the last-admin guard (`auth/accounts.ts` `assertNotLastAdmin` and its callers); sessions
  (`auth/session.ts` `readSession`, `auth/routes.ts` ~203), verdict only.
- **oauth** (`oauth/`): auth-code redemption (`oauth/store.ts` `exchangeCode`); refresh rotation and reuse detection
  (`refreshTokens`); authorization requests (`createRequest`, `claimRequest`, `releaseRequest`, `approveRequest`,
  `denyRequest`); `revokeToken`, `verifyBearer`, `revokeGrant`, `revokeClientTokens`; `oauth/permissions.ts`
  `noteRequested`; `oauth/clients.ts` `sweepClients`.
- **limits** (`attachments/`, `entities/store.ts`, `mcp/queue.ts`, `mcp/tools-readings.ts`): attachment quota;
  pseudonym counters (`allocatePseudonym`: both callers pass a `tx`, to verify); pending interpretation accept and reject
  (`mcp/queue.ts` :159, :214); `addInterpretation` (`mcp/tools-readings.ts` :470).
- Then the rest of section 9 and of `c3-hall.txt` (209 files) as a sweep.

How to start: the brief is `/private/tmp/claude-501/s/361461587217/scratchpad/m11/stage3-brief.md` (method: a red
parallel-claim test first, N claimers in one tick, then the smallest fix that makes the claim one SQL statement or one
`db.tx`, then the focused tests and the four guards). One auditor per group on disjoint paths, notes to
`c3-stage3-<group>.md` in the scratchpad, the lead commits by explicit path; an independent concurrency review of the
fixes afterwards. Two couplings: `mcp/architecture.test.ts` (P10) allows one `.exec(` and no `.tx(`/`.update(` in
`mcp/tools-*.ts`; the anchors of `scripts/mutation-user-scope.mjs` (`interpretation-accept`, `sessions-list`, the
oauth ones) must be re-anchored by one writer when an anchored line changes. Also inputs: `c3-brief-P2.md` (the
classification), `hscan/candidates.tsv` (section 9).

## 12. Open

- Stage 3 (section 11).
- The 54 test files with a generic `sqlite-only` marker that could use the facade (section 7; deferred by main).
- `apps/server/scripts/pg-parity.ts` stays a raw better-sqlite3 script outside the guards.
- Not checked: the web app and e2e against the converted server (`corepack pnpm e2e`), the Docker image, and the full
  `corepack pnpm check` (main runs it); the `db/pg.test.ts` PostgreSQL half (no `SESHATLAS_TEST_DATABASE_URL` here).
