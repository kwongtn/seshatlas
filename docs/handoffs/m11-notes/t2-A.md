# T2-A: instance and user settings, scheduler, OAuth connected apps (clone m11-t2, base bf1a190)

Fixer T2-A (Sonnet, advisor consulted once before the first edit). Method and rules: `briefs/T2-common.md`, task: `briefs/T2-A.md`.
Tests are in `settings/m11-claims.test.ts` (new), `oauth/m11-claims.test.ts` (extended), `jobs/m11-claims.test.ts` (new); the facade only,
no `sqlite-only` marker. PostgreSQL was not available: every "live on PostgreSQL" statement is reasoning from contract 4.4, not a run.

## A F1 / H-H1-05 `saveInstance` loses a concurrent write (MEDIUM)

R/W sequence before (`settings/instance.ts`): R `instanceDoc` (:51, the whole row), R `instanceTz` (:53), W upsert whose conflict branch
was `set: next` (:59, EVERY column from the copy read at :51), R `instanceDoc` (:61). Callers: `settings/instance-routes.ts` (PUT
/api/instance-settings, no tx), `settings/routes.ts` PUT /api/settings (no tx), `oauth/api.ts` PUT /api/mcp/enabled (inside `db.tx`),
`mirror/import.ts:852`.
Verdict: RACY. A save that commits between the read and the write is overwritten with the stale copy of every key the first save never
named; the security-relevant shape is "MCP off" undone by an unrelated save.
Tests (`settings/m11-claims.test.ts`, red on the unfixed code):
- `two admin saves of different keys in one tick keep both`: `expected null to be 5000000000` (the quota is gone, both calls answered 200).
- `"MCP off" is not undone by an unrelated save that read the document earlier` (`saveInstance` outside a tx next to `db.tx(saveInstance
  mcp_available:false)`): `expected true to be false`.
- `null still clears a key and an absent key is left alone`: red before, green after (the cleared quota or the MCP flag was written back).
- A route-level version (PUT /api/mcp/enabled against PUT /api/instance-settings, own server with the operator lock off) PASSED on the
  unfixed code: through HTTP the two pipelines never interleave inside `saveInstance` on SQLite, so it could not fail. Deleted, not kept as
  a test that proves nothing.
Fix (`settings/instance.ts:56-64`): the first insert still takes `values: next` (a row that does not exist yet needs every column), the
conflict branch is `set: { ...given, updated_at: next.updated_at }`, so only the keys the caller named (`null` still clears, `undefined`
was already dropped) and the stamp are written. The statement is atomic per column; two saves of different keys commute, two saves of the
same key are last-write-wins, which is what serial order gives. The read-back `instanceDoc` after the write is left as it is (a response body
may show a save that committed meanwhile; the equivalence rule covers statuses, codes, audit rows and state).
Green: `settings/` + `mcp/toggle.test.ts` + `mirror/{import,import-as,per-user}.test.ts`: 10 files, 75 tests passed.

## A F2 / H-H1-06 PUT /api/settings and PATCH /api/settings/charts overwrite each other (LOW to MEDIUM)

R/W sequence before (`settings/routes.ts`): PUT: R `row(req)` (:218), R `instanceDoc` (:221), sync validators (:226-245: `keepAbsentGroups`,
`checkActiveMethodPacks`, `checkActiveGuidePacks`, `checkChartStyles`, `checkChartDiagrams`, `chartChoiceProblems`, `changedChoices`),
R `serverNow` (:246, database only when `body.tz` is absent), W `update(settings) SET data = body` (:247), R `soleAccount` (:256),
W `saveInstance` (:258). PATCH: R `row(req)` (:275), sync `chartChoiceProblems` and `mergeCharts`, R `serverNow` (:280), W `update(settings)
SET data = { ...r.data, charts }` (:281). Both write the WHOLE `settings.data` from a copy read earlier; the PUT also fills the groups the
client left out (N12) from that copy.
Verdict: RACY, and the PATCH against another PATCH too (each writes `{ ...r.data, charts }`; not named by the reviewer).
Tests (`settings/m11-claims.test.ts`, three, all red on the unfixed code):
- `a rename and a chart option started in one tick both survive (the PUT first)` and `(the PATCH first)`: `expected [] to include
  'bazi.jie_boundary'` (statuses 200 and 200, the name kept, the chart choice gone), in both start orders.
- `two chart patches of different groups in one tick both survive`: `expected [ 'western.house_system' ] to deeply equal
  ArrayContaining{ 'bazi.jie_boundary', 'western.house_system' }`.
Fix (`settings/routes.ts`): each handler runs from `row(req)` through the final write in ONE `req.app.db.tx` (the PUT through `saveInstance`
too); the new write names `tx`, the helpers that take `req`/`app` (`row`, `instanceDoc`, `soleAccount`, `serverNow`, `saveInstance`) join the
transaction by async context (contract 4.1 rule 3). The validators are synchronous and the other awaits are statements, so no `TX_YIELDED`
under the strict suite. A thrown `AppError` (ADMIN_ONLY, VALIDATION_FAILED, 404) rolls back and comes out unchanged, so every HTTP answer is
the one serial order gives. The responses (`settingsView`, `chartsView`) are built after the commit from what the tx returned. A PUT that
explicitly sends `charts` over a PATCH stays last-write-wins (as before the conversion).
Green: `settings/` + `jobs/` + `auth/auth`, `annotations`, `review-n`, `context/{chart-options,chart-language,chart-style,kp-switch}`:
19 files, 180 tests passed.
Other writers of `settings.data` read: `auth/routes.ts:134` (setup) reads `prior` and writes inside one `tx`: not racy. `setFeed`
(`settings/routes.ts:49`) and `people/revoke.ts:18` write other columns (`ics_feed_id`, `updated_at`) and do not conflict.

## H-H2-07, H-H2-08, H-H2-09 connected-apps PATCH, revoke and DELETE (LOW)

R/W sequence before (`oauth/api.ts`): R `own(await clientById(app.db, params.id), userId)` OUTSIDE the transaction (:226, :267, :293), then
`db.tx` with the writes: PATCH W `UPDATE oauth_clients SET ...`, `scopesAfter`/`setClientScopes`, W audit `mcp.client_updated`; revoke W
`UPDATE ... SET status = 'revoked'`, `revokeClientTokens`, W delete permission requests, W audit `mcp.client_revoked`; DELETE W audit
`mcp.client_deleted`, W `DELETE oauth_clients`; then R read-back `own(clientById(...))`.
Verdict: RACY. The statements of the transaction use the id and the row of a read that another request may have outdated: after a
competing DELETE the writes hit nothing but the audit rows are still written (the answer is 404 from the read-back, so the person sees
nothing wrong while the audit page lists an action that never happened); two DELETEs both answer 200 with two audit rows; a scope edit
that loses a race with a revoke edits the scopes of a revoked app (200; serial order says 404 because `c.status !== 'approved'`).
Tests (`oauth/m11-claims.test.ts`, describe "connected apps: the app is read inside the transaction that changes it"), red on the unfixed code:
- `two DELETEs in one tick: one 200, one 404, one audit row`: `expected [ 200, 200 ] to deeply equal [ 200, 404 ]`.
- `a revoke that meets an app deleted a moment before answers 404 and writes no audit row`: `expected 1 to be +0` (the `mcp.client_revoked` count).
- `a rename that meets an app deleted a moment before ...`: `expected 1 to be +0` (the `mcp.client_updated` count).
- `a scope edit that meets an app revoked a moment before answers 404 and leaves the scopes alone`: `expected [ 200, 200 ] to deeply equal [ 200, 404 ]`.
  The last three use the deterministic hook `beforeNextTx` (the competitor runs just before the handler's own root `db.tx`, outside any
  transaction, so its statements are not joined to anything) and assert `hook.fired`. The same-tick form of the PATCH tests did NOT
  go red (the JSON body makes the PATCH read later than the DELETE's whole transaction), which is why the hook is used.
Fix (`oauth/api.ts:223-311`): the `own(await clientById(tx, params.id), userId)` read and, in the PATCH, the "scope edit needs an approved
app" check move INSIDE the existing `db.tx` (the `AppError` NOT_FOUND rolls back and comes out unchanged). `c.id` after the tx became
`params.id` (the same value). The read-back after the commit is left as it was: a delete between the commit and the read-back still answers
404 for a change that took effect, which is serial order [change, delete] with the answer built later. Revoking an app twice still writes
two `mcp.client_revoked` rows and answers 200 twice: the base has no status guard (`git show 565ffea:apps/server/src/oauth/api.ts`
:258-280), so that is the serial result and was kept.
Anchors: `connected-app-own` matches `if (!client || client.user_id !== userId)` in `own()`, untouched; `connected-apps-list` untouched.
Green: `oauth/` (all) + `mcp/{permissions,access,records,mcp-users,review-j}.test.ts`: 19 files, 533 tests passed.

## H-H2-06 authorize against an app deleted or swept meanwhile (LOW)

R/W sequence before (`oauth/routes.ts` GET /oauth/authorize): R `usableClient` (:`client`), sync checks, then `createRequest` (`oauth/store.ts`): ONE tx
with W delete of old requests, W `INSERT oauth_requests` (FK `client_id`), `noteRequested`. An app deleted or swept between the read and
the insert fails the FK: the `DbError` reaches `wrap` and the person gets a 500 `server_error` where serial order gives the 400 error page.
Test: `authorize: the error page, not a 500 from the foreign key, and no request row` (hook `beforeNextTx`, the competitor deletes the app
just before `createRequest`'s tx). Red: `{"error":"server_error",...}: expected 500 to be 400`.
Fix: `createRequest` re-reads the app INSIDE its tx (`usableClient(app, id, tx)`, same rule as the route's own check: exists, not revoked,
a pending one not expired) and returns `undefined` for an app that is gone; the route answers `errorPage('The app is not registered here.',
400)`. `createRequest` has one caller (the route), so the `string | undefined` return is safe; `usableClient` gained an optional `db`
parameter (default `app.db`, like `sweepClients`). A revoke in the same window now also gives the 400 (serial order [revoke, authorize]);
the earlier 302-then-closed was serial order [authorize, revoke]: both are valid serial results.

## H-H2-05 exchangeCode: spurious `oauth.code_reuse` row (LOW)

R/W sequence before (`oauth/store.ts` `exchangeCode`): R code row (:397), W claim `UPDATE oauth_codes SET used_ms WHERE code_hash AND used_ms IS NULL`
(:402), `changes === 1`. When the app is deleted or swept between the read and the claim the code row is gone (cascade), the claim changes
0 rows and the branch for a REPLAYED code runs: `revokeGrant` and an audit row `oauth.code_reuse` for an app that no longer exists
(serial order [delete, exchange] gives invalid_grant with no row).
Test: `code exchange: invalid_grant and no false oauth.code_reuse alarm` (hook `beforeNextExec`: the first root `exec` after the code read is
the claim; `hook.fired` asserted). Red: `expected 1 to be +0`. Guard test (green before and after): `a real replay still revokes the grant
and writes the alarm once`.
Fix: in the existing reuse tx, first re-read the code row; gone means nobody replayed anything: return without revoking or auditing, then
`throw bad()` as always. A code that exists and is used goes the old way (RFC 9700 reuse detection exactly as it was). One reading changes and is worth a
reviewer's eye: a REAL replay that races the sweep of its (expired, spent) code row now raises no alarm and revokes nothing; that is serial order
[sweep, replay], which the old synchronous code gave too (a swept code row is simply unknown), so it is not a regression. Not changed (the
reviewer found it benign): the client snapshot (`x.client.scopes`, status) of the final issue tx is still the one read by `authenticateClient`;
a revoked app gets a token row that `verifyBearer` refuses at once, a narrowed or widened scope set is capped by the live client scopes on
every call. That is a divergence from serial order in the response only (200 instead of invalid_client); closing it means re-reading the
client in the tx like Tier 1 did for the refresh grant. Not done for lack of budget, listed under Found, not fixed.

## H-H2-04 recordScopeUse after an app delete (LOW)

R/W sequence before (`oauth/permissions.ts`): one root `INSERT ... ON CONFLICT DO UPDATE` per scope into `client_scope_usage` (FK `client_id`),
called by `mcp/server.ts` `run()` INSIDE the `try` that wraps the tool call. A delete of the app after the call ran makes the insert fail
with a foreign-key `DbError`, `run()` turns it into `fail('INTERNAL')`: an error answer for a call that did run.
Test: `recordScopeUse: an app deleted after its call ran is not a foreign-key error` (direct call after the delete, as the advisor
suggested). Red: `promise rejected "DbError: FOREIGN KEY constraint failed" instead of resolving`. Guard test: `a live app still counts
every scope once per call` (green before and after).
Fix: one `db.tx`: re-read that the app exists (`// scope:` comment, new statement), return when it does not, then the same upserts.
All scopes of one call are counted together or not at all. `mcp/architecture.test.ts` (P10) and all of `mcp/` stay green (the tx writes
the same table as before).

## H-H2-03 recordPermissionRequest (LOW): the revoked-app half fixed, the granted half not

R/W sequence (`oauth/permissions.ts` `recordPermissionRequest`): already ONE `db.tx` (note requested scopes, sweep, muted check, read
the request row, update or insert). Racy only against facts it did not re-check: the refusal that leads here was decided on the
principal verified earlier.
- Revoked app (FIXED): revoking deletes the app's permission requests; a late recording then inserted a fresh `pending` row for the
  revoked app (listed nowhere because `liveRows` joins approved apps, but it counts toward the owner's cap of 100 for 7 days). The
  `owner` read in the tx now also reads `status` and returns unless the app is `approved` (`noteRequested` still runs first: serial
  order [call and record, revoke] updated the asked-for list too). Test: `recordPermissionRequest: an app revoked after its call was
  refused queues nothing`, red: `expected [ { ...pending row... } ] to deeply equal []`. Guard test: `a live app still gets its pending request`.
- Granted request re-opened (NOT FIXED, see Found, not fixed).
`recordScopeUse` returns at once for an empty scope list (the old code ran no statement then either; the new tx would have cost one).
Test helper note: the new describes reset the in-memory register limiter (`oauthState(srv.ctx).register = new SlidingWindow()`; the file registers more
than the 10 apps per hour one address may) instead of `resetOAuth`, which calls `sqliteClient` and would make the file SQLite-only.
Green for the group H-H2-03..06: `oauth/m11-claims.test.ts` 16 tests; `oauth/` + all of `mcp/`: 32 files, 700 tests passed (before the
empty-scope early return; after it: `oauth/m11-claims` 16, and `mcp/{permissions,records,sdk-client,architecture,p10}` + `oauth-risk-provenance`: 6 files, 102 tests).
Anchors: none of `permission-requests`, `connected-app-own`, `connected-apps-list`, `oauth-request-holder` matches a changed line.

## A F3 `Scheduler.start()` is not re-entrant and `stop()` during it is undone (LOW)

R/W sequence before (`jobs/scheduler.ts` `start`): guard `handle !== null` (:63), `startedAt`, `await lastScheduledSlot` x3 (:65), `await settle()` (:66),
`arm()` sets `handle` (:67). `handle` is set only at the end, so a second `start()` passes the guard, and a `stop()` in the window finds
`handle === null` and clears nothing. Not reachable in production today (`main.ts` awaits `start()` before it registers the stop
handler); the base `start()` was synchronous, so this is a contract regression and a trap for the next caller.
Verdict: RACY (proved by the three red tests).
Tests (`jobs/m11-claims.test.ts`, fake timers that count armed and live handles, real facade):
- `two start() calls in one tick arm one timer chain, and stop() clears it`: `expected 2 to be 1`.
- `stop() while start() is still reading leaves the scheduler stopped`: `expected 1 to be +0` (a stopped scheduler armed a timer).
- `start(), stop(), start() before the first one resumes arms exactly once`: `expected 2 to be 1`.
- `a start() that fails does not block the next one`: green before and after (it guards against a sticky `starting` flag, the hole of the
  boolean the brief proposed; it cannot fail on the old code, which had no flag).
Fix (`jobs/scheduler.ts`): a generation counter `epoch`, bumped by every `start()` that gets past the guard and by `stop()`; `start()` arms only
when `mine === this.epoch` after its awaits. So the newest `start()` wins, a `stop()` cancels every `start()` still in flight, a failed
`start()` leaves no state behind, and `start(); stop(); start()` arms once (the advisor's two holes of a boolean flag). The first caller of
two concurrent `start()` resolves before the timer is armed (the second one arms); nothing in the server calls it twice.
Green: `jobs/` 7 files, 36 tests passed (scheduler.test.ts, instance-jobs.test.ts included).

## Found, not fixed
- H-H2-03, the GRANTED half: `recordPermissionRequest` finds the row of the same `scopes_key` and sets it back to `pending` (count + 1) even when
  the owner granted it after the refusal began. Not fixed on purpose: a token can be narrower than its client (a refresh with `scope` narrows it;
  widening adds only the newly added scopes to live tokens), so "the client holds the scopes now" does not prove the refusal was stale, and skipping
  the re-open would change what a genuinely refused call leaves behind. Telling the two apart needs the principal's check time or its token in the
  call (`ctx.p` in `mcp/server.ts` `challenge()` and `run()`), i.e. a change in `mcp/**`, which T2-A may not edit (P10 pins it). Effect: a request the
  owner just granted shows `pending` once more; the app already has the permission, so the dialog is stale but harmless. Proposed: carry the
  principal's `verifiedAt` into `recordPermissionRequest` and skip when the row's `decided_ms` is newer.
- `exchangeCode` issues from the client snapshot of `authenticateClient` (`x.client.status`, `x.client.scopes`), not a re-read inside the final tx (the
  refresh grant was fixed that way in Tier 1, 151b98a). [Corrected by the orchestrator after review R3 N3: a revoke in the window is already refused,
  because `revokeClientTokens` sets `revoked_ms` on every grant of the client and the issue transaction re-reads the grant with `tx` and throws on it
  (`oauth/store.ts` ~458-461): the answer is 400 `invalid_grant` with no token and no `oauth.token_issued` row, where serial order gives 401
  `invalid_client`; only the code differs. What the snapshot still lets through is a scope set narrowed in the window: the token is capped by the live
  scopes on every call, but the `oauth.token_issued` row lists the snapshot's scopes.] The original wording follows: a revoke in the window yields a 200 and a dead token (`verifyBearer` refuses it) plus an
  `oauth.token_issued` row; serial order says `invalid_client`. LOW, response and one audit row only; proposed fix: read the client with `tx` in the issue
  transaction, `invalid_client` when it is not `approved`, `intersect(row.scopes, client.scopes)` from that row.
- N1 (root-handle helpers inside tx bodies, `oauth/api.ts` PUT /api/mcp/enabled and the deny route): left as it is, as the brief says. They join the
  transaction by async context and the strict suite is green. My new statements name `tx`; the helpers that take `req` or `app`
  (`row`, `instanceDoc`, `soleAccount`, `serverNow`, `saveInstance`, `usableClient` through its new `db` parameter excepted) still join by context.
- The connected-apps read-back after the commit (`appView(app, own(await clientById(app.db, params.id), userId))`) is a separate read: a delete between
  the commit and the read-back answers 404 for a change that took effect (serial order [change, delete] gives 200). Left as it is on advice; the effect
  is a response status in a one-in-a-million window, never a wrong row.

## Not checked
- PostgreSQL itself (no server was available to me). Every "live on PostgreSQL" statement is reasoning from contract 4.4; the tests use the facade only and
  carry no `sqlite-only` marker, so they should run on the PostgreSQL test project as they are.
- Real HTTP concurrency over two sockets (the in-process test client was used); the ordering of the same-tick tests rests on the microtask order of the
  SQLite facade, which is why every window that is not a plain same-tick claim uses a hook that asserts it fired.
- Not run: the whole suite, `corepack pnpm check`, e2e, the web app, Docker. Focused runs only (counts below), `--maxWorkers=2`.
- `mirror/import.ts:852` (the fourth `saveInstance` caller, T2-E's area) only through the existing mirror import tests (`import`, `import-as`,
  `per-user`: green); no new test there.

## Files changed
- `apps/server/src/settings/instance.ts`, `apps/server/src/settings/routes.ts`, `apps/server/src/settings/m11-claims.test.ts` (new)
- `apps/server/src/oauth/api.ts`, `clients.ts`, `permissions.ts`, `routes.ts`, `store.ts`, `apps/server/src/oauth/m11-claims.test.ts` (extended)
- `apps/server/src/jobs/scheduler.ts`, `apps/server/src/jobs/m11-claims.test.ts` (new)
- `docs/handoffs/m11-notes/t2-A.md`
No anchor of `scripts/mutation-user-scope.mjs` matches a changed line; `mcp/**` and `mirror/**` untouched; `mcp/architecture.test.ts` (P10) green.

## Commits
- 1e50621 fix(server): saveInstance writes only the keys it was given (A F1, H-H1-05)
- e5fed50 fix(server): PUT /api/settings and PATCH /api/settings/charts read and write in one transaction (A F2, H-H1-06)
- 89ce2e4 fix(server): connected-apps PATCH, revoke and DELETE read the app inside their transaction (H-H2-07..09)
- 0c435d7 fix(server): oauth requests that meet a deleted or revoked app answer what serial order gives (H-H2-03..06)
- 0c7ec13 fix(server): Scheduler.start() and stop() no longer race each other (A F3)
- the follow-up commit (last in `git log` for this branch): the `oauth/m11-claims.test.ts` limiter reset made portable, `recordScopeUse` early return, these notes
