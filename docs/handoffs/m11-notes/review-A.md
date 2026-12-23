# Review A: oauth, mcp, jobs, settings (57 changed files)

Reviewer A, M11.0 async conversion. Scratch clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-integ`
HEAD `266e3ac` against base `f7a5a32`. Read-only: nothing in any git tree was changed, staged or committed. Known items (conversion
doc sections 10 and 12, the 54 generic sqlite-only test files, `apps/server/scripts/pg-parity.ts`, H-H1-01, H-H1-02, H-H1-03,
H-H2-01, H-H2-02, H-H3-01, H-H5-01, H-H5-02) are not repeated.

Overall: the conversion of group A is faithful. Every statement of the changed code is awaited, no promise or async function is used
as a value, every `try` that must catch a returned promise uses `return await`, every `Promise.all` is read-only with results in
array order, no `user_id` or `where` clause was dropped (counted against the base), and no body of a group-A `db.tx` awaits non-DB
work (the strict-mode suite is green). What is left is check-then-write atomicity: code that was one synchronous tick before and now
has an await between its read and its write. All of it is dormant on SQLite unless two operations start in the same tick, and live
on PostgreSQL (contract 4.4).

Counts by class: C1 0, C2 0 (one uncounted note, N1), C3 3 (F1 MEDIUM, F2 LOW to MEDIUM, F3 LOW; all three proved by a scratch
run), C4 0, C5 0, C6 0, C7 1 (F4, LOW), C8 0. Dedupe key for the other reviewers: F1 is c3 lead H-H1-05 and F2 is c3 lead
H-H1-06 (both listed in `c3-raw-sql.md`, neither is on the do-not-report list, both are now proved by a run); F3 and F4 are new.
I grepped the conversion doc for saveInstance, instanceDoc, instance-settings, PUT /api/settings, Scheduler, start(),
activeUserIds and runMirror: sections 10 and 12 do not list any of F1 to F4; section 11 (Stage 3, not started) names the oauth,
limits and auth flows to audit, not these four.

## Ranked findings

### F1. C3, MEDIUM, proved by test. `saveInstance` loses a concurrent write, and can undo "MCP off"
- Where: `apps/server/src/settings/instance.ts:45-62` (reads at :51 and :53, whole-row upsert at :55-60 with `set: next` at :59).
  Callers: `settings/instance-routes.ts:7` (PUT /api/instance-settings) and `settings/routes.ts:258` (PUT /api/settings), both
  outside any transaction; `oauth/api.ts:168` (PUT /api/mcp/enabled), inside `db.tx`; `mirror/import.ts:852` (group E, not read).
  This is c3 lead H-H1-05, now proved.
- Failure: `next` is the whole document read at :51 merged with the patch, then every column is written back (`set: next`). A
  second save that commits between the read and the write is overwritten by the first one's stale copy of the keys it never
  named. Reproduced: (1) two saves started in one tick, quota 5 GB and MCP on: the quota is gone and both calls return as if they
  worked. (2) The security-relevant shape: MCP is on, an admin switches it off (PUT /api/mcp/enabled, `saveInstance` inside its tx)
  while another save of an unrelated key (backup_keep) runs outside a tx: the end state is `mcp_available = true`, so the switch
  the owner just flipped off is silently undone. On PostgreSQL any two admin requests in flight can do this.
  Before the conversion the function was synchronous, so the whole read-merge-write was one tick.
- Smallest fix (checked in the scratch proof: both writes survive): write only what the caller named. Keep `values: next` for the
  first insert, change the conflict branch to `set: { ...given, updated_at: next.updated_at }`. One line; `given` already drops
  `undefined` keys, `null` still clears.
- Proof: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/A-work/prove-saveinstance.mts`, run
  `cd <clone>/apps/server && corepack pnpm exec tsx <file>`. Output: `CASE 1: LOST UPDATE`, `CASE 2: LOST UPDATE: the "MCP off" was
  silently undone`, then with the one-line fix `FIX: both writes survive`.

### F2. C3, LOW to MEDIUM, proved by test. PUT /api/settings and PATCH /api/settings/charts overwrite each other
- Where: `apps/server/src/settings/routes.ts:217` (PUT: reads the row at :218 and the instance at :221, validates, awaits
  `serverNow` at :246, writes `data: body` at :249, then `saveInstance` at :258) and `:274` (PATCH charts: reads at :275, awaits
  `serverNow` at :280, writes `{ ...r.data, charts }` at :283). Both write the whole `settings.data` document from a copy read
  earlier. This is c3 lead H-H1-06; its open question
  ("are the validators pure") is answered: `checkActiveMethodPacks`, `checkActiveGuidePacks`, `checkChartStyles`,
  `checkChartDiagrams`, `chartChoiceProblems` and `changedChoices` are synchronous (called without `await`), and the only awaits
  between read and write are `instanceDoc`, `serverNow` and `soleAccount`, all database-only.
- Failure: the same person with two tabs, or the web saving a chart option next to the form, in flight together: one request is
  lost and both return 200. What the conversion opened is the server filling the document from a stale read, in two directions:
  (1) a PUT that omits a group (the client's partial document, N12) fills it from its own copy read at :218-221 through
  `keepAbsentGroups`, so it erases a PATCH that landed meanwhile; this is the case reproduced, through the real handlers
  (`testServer`): a PUT that renames the person and omits `charts`, and a PATCH that sets `bazi.jie_boundary`, started in one tick:
  the name is kept, `charts.explicit` is `[]`, the chart choice is gone. (2) The PATCH writes `{ ...r.data, charts }` from its own
  earlier read, so it erases whatever a PUT saved in between (read from code, not run). A PUT that explicitly sends `charts` and
  overwrites a PATCH is ordinary last-write-wins and behaved so before the conversion: do not chase that case. No security
  effect; a silent loss of a preference.
- Smallest fix: one `db.tx` around the read (`row(req)`) through the final `update(settings)` and `saveInstance` in the PUT, and
  around `row(req)` through the update in the PATCH (the root Gate then serialises them; the validators in between are
  synchronous, so strict mode is not tripped). Not run. The portable alternative is a conditional `UPDATE ... WHERE updated_at =
  r.updated_at` and a retry or a 409. The `ics_feed_id` writes (`setFeed`, `people/revoke.ts:18`) touch other columns and do not
  conflict.
- Proof: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/A-work/prove-settings-put-patch.mts`, run
  `cd <clone>/apps/server && SESHATLAS_TX_STRICT=1 corepack pnpm exec tsx <file>`; last line `H-H1-06: LOST UPDATE`.

### F3. C3, LOW, proved by test. `Scheduler.start()` is not re-entrant and `stop()` during it is undone
- Where: `apps/server/src/jobs/scheduler.ts:62-68`. The guard `if (this.handle !== null) return` reads `handle`, but `handle` is
  only set in `arm()` after `await lastScheduledSlot(...)` (one per job) and `await this.settle()`.
- Failure: two `start()` calls in flight both pass the guard and arm two timer chains (reproduced: timers armed = 2; after
  `stop()` one chain is never cleared and keeps ticking). The base `start(): void` was synchronous (read from base code,
  `git show f7a5a32:apps/server/src/jobs/scheduler.ts` lines 62-68, not run), so its second call returned at the guard and armed
  one chain. A `stop()` issued while `start()` is still awaiting finds `handle === null`, clears nothing, and `start()` then arms
  a timer: a stopped scheduler runs (reproduced: armed 1, cleared 0).
  Not reachable in production today: `main.ts:41` awaits `scheduler.start()` before the stop handler is registered at :52, and the
  tests call it once. It is a contract regression (base `start()` was synchronous) and a trap for the next caller.
- Smallest fix: a `starting` flag set at the top of `start()` (return when set or when `handle` is set), cleared by `stop()`, and
  checked once more just before `arm()`.
- Proof: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/A-work/prove-scheduler-start.mts`.

### F4. C7, LOW, read from code. `runMirror` reads the active accounts twice across an await
- Where: `apps/server/src/jobs/run.ts:141`:
  `for (const userId of (await activeUserIds(app)).length ? await activeUserIds(app) : [null])`.
- Failure: in the base this was two reads in one tick. Now the second read can differ: if the last active account is disabled
  between them, the loop runs over `[]` and the layout failure (`failed(...)`) writes no audit row for anyone; the `throw e` still
  fires, so the run fails, but without its audit trail. Narrow window, live on PostgreSQL.
- Smallest fix: read once, `const ids = await activeUserIds(app); for (const userId of ids.length ? ids : [null])`.

### N1. Note, not counted (C2 intent only, no failure shown). Root-handle helpers called inside transaction bodies
- Where: `apps/server/src/oauth/api.ts:158-178` (PUT /api/mcp/enabled, tx at :163: `activeUserIds(app)`, `storedInstanceMcp(app)`,
  `storedMcpEnabled(app, userId)`, `saveInstance(app, ...)` take `app`, only `setStoredMcpEnabled` and `recordAudit` take `tx`);
  `:457-471` (the deny route passes `app`, not `tx`, to `denyPermissionRequest` at :461, while the grant route passes `tx` at :434).
- Why it works: a root-handle statement inside a tx body joins that tx through the frame in AsyncLocalStorage (contract rule 3), and
  the strict suite is green. Why note it: the intent differs from the sibling lines and from the grant route. If a helper is ever
  moved behind a boundary that drops the frame, or called from a continuation after the tx ended, it silently becomes a separate
  autocommit statement (or TX_FINISHED). Suggest passing `tx` for the helpers that take an `Exec`. No change needed to be correct
  today.

## c3 leads in my files: confirmed or resolved by reading (none refuted; ids per c3-raw-sql.md section 4)
- H-H1-05: F1 (proved). H-H1-06: F2 (proved). The scheduler and runMirror items are new (F3, F4).
- H-H2-03 (recordPermissionRequest, hook async): resolved. `@modelcontextprotocol/server` 2.4.0 `ScopeChallengeHandler` accepts a
  Promise and the SDK awaits it; `createMcpHandler` awaits the factory. The recording is its own statement with its own
  try/catch outside any tx. Not a defect.
- H-H2-04 (recordScopeUse): one upsert `call_count = call_count + 1`, atomic as a statement. Not a defect.
- H-H2-05 (exchangeCode): the code claim is one conditional UPDATE checked by `changes === 1`; the client snapshot is read earlier
  in the route, so a client revoked between the snapshot and the issue gets a token row, but `verifyBearer` (store.ts:617-672)
  re-checks client `approved`, grant not revoked and account active on every use, so that token is dead. Benign.
- H-H2-06 (GET /oauth/authorize, `usableClient` then `createRequest` tx): a client deleted in between turns into an FK error
  instead of a clean refusal. Cosmetic, LOW.
- H-H2-07, H-H2-08, H-H2-09 (PATCH, revoke and DELETE of /api/connected-apps/:id): the ownership and status read is outside the tx,
  the write inside. A scope edit that loses a race with a revoke edits a client that stays revoked, and its tokens are revoked, so
  nothing becomes usable. LOW.
- H-H2-10 (POST /oauth/register: client insert then audit insert, two autocommit statements): the base has the same two
  statements, so this is not a conversion change. LOW.
- H-H3-08 (mcp/http.ts serve): a Principal checked at the start of a call stays in force for the call; the window existed before
  (network read of the body) and a write still needs the owner's accept (P10). LOW.
- H-H3-09 (mcp/queue.ts accept and reject): both claim with `UPDATE ... WHERE id AND status = 'pending'`, `changes !== 1` gives
  INTERPRETATION_NOT_PENDING, inside one tx. Sound. The downstream purge overwrite named in the lead belongs to another group.
- H-H3-14 (mcp/cli.ts createLocalMcpToken): account read then one tx; FK failure for a deleted account and a dead token for a
  disabled one (verifyBearer refuses inactive accounts). One-shot CLI. No action.
- H-H3-04 and H-H1-14 are not in my files.

## Looked at and found sound (traced, not just skimmed)
- oauth/store.ts: createRequest, claimRequest, releaseRequest (one UPDATE, `changes === 1`), decideRequest (compare-and-set),
  approveRequest, denyRequest, issuePair, revokeGrant, revokeClientTokens, exchangeCode (claim, reuse revokes the grant in a tx),
  revokeToken, accountActive, verifyBearer, createLocalToken. refreshTokens and registerClient are the known H-H2-01 and H-H2-02
  and were not re-reported.
- oauth/permissions.ts (noteRequested, recordPermissionRequest, recordScopeUse, liveRows, view, ownRow, settleRequests, deny and grant,
  setClientScopes, appPermissions, permissionsOverview), oauth/clients.ts (sweepClients, pendingClientCount, pendingClientTotal,
  clientById, usableClient, appView), oauth/routes.ts (wrap, getOnly, postOnly, authenticateClient and the register, authorize,
  token and revoke handlers), oauth/audit.ts, oauth/issuer.ts, the remaining oauth/api.ts handlers.
- mcp/queue.ts, mcp/tools-readings.ts (searchReadings: the lazy `red()` cache is harmless because `createRedactor` is pure and the
  scan loop fills it sequentially; getReading; getContextBundle: its try/catch awaits inside the try; listOpenPredictions;
  addInterpretation is the known H-H3-01), mcp/tools-entities.ts (link order kept through `Promise.all` plus `flat`),
  mcp/tools-packs.ts, mcp/ctx.ts (lazy `all` cache, async redactor), mcp/server.ts (run, async challenge handler), mcp/http.ts,
  mcp/cursor.ts (pageVisible is sequential), mcp/disclose.ts, mcp/cli.ts (the CLI caller `packages/cli/src/data.ts:180` awaits).
- settings/store.ts, settings/mcp.ts, the rest of settings/routes.ts, jobs/run.ts (single-read at :179, `backupBusy` check-and-add
  has no await between), jobs/scheduler.ts settle and tick (state is mutated only in the synchronous tail), jobs/audit.ts, time.ts.
- Class sweeps: C1 no dropped or stored promise and no async function used as a value (the existing `check-async-misuse`
  guard is green and was not redone; I read every changed hunk as well). C4 every `Promise.all` and `.map(async)` site is
  read-only with results taken in array order; no async callback hides a write. C5 `return await` is present wherever a try/catch
  or finally covers a returned promise; throws inside tx bodies still roll back. C6 all test hunks scanned: the conversion is
  mechanical (`expect(() => f()).toThrow` became `await expect(f()).rejects`, `$client` became `sqliteClient(db)`, helpers made
  async and awaited), nothing deleted or loosened; the P10 test in mcp/architecture.test.ts got stronger. The one remaining sync
  `expect(() => cfg(v)).toThrow()` is `loadConfig`, synchronous and not a database call. C7 no clock read whose value matters
  moved across an await (the `saveInstance` and `serverNow` stamps are now taken after earlier awaits, harmless at millisecond
  scale) and no cache gained or lost scope, apart from F4.

## Evidence
- Focused tests, strict mode (`SESHATLAS_TX_STRICT=1`, `--maxWorkers=2`): jobs, mcp, oauth, settings: 41 files, 751 passed, 0
  failed, 187.79 s. Log: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/A-work/focused-tests.log`.
- Scratch proofs (all outside every git tree): `A-work/prove-saveinstance.mts`, `A-work/prove-settings-put-patch.mts`,
  `A-work/prove-scheduler-start.mts` in `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/`.

## Could not check
- PostgreSQL interleavings: no PostgreSQL server was used. Every "live on PostgreSQL" statement is reasoning from the contract
  (4.4: every statement yields), not a run. F1, F2 and F3 were proved on SQLite by starting two operations in one tick.
- Real HTTP concurrency (two sockets) was not exercised; F2 used the in-process test client.
- The proposed fix for F2 and for F3 was not run; the F1 fix was run in the scratch proof only.
- Helpers of other groups were followed one level only (activeUserIds, retentionOf, mirror and backup functions, the reading
  bundle and context snapshots, people/revoke.ts, mirror/import.ts:852 as a caller of `saveInstance`).
- e2e, the web app, Docker and the `packages/cli` callers beyond the mcp token path.
- Most c3 leads above were confirmed or resolved by reading, not by a test (H-H1-05 and H-H1-06 are the two proved ones).
