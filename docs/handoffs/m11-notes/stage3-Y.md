# Stage 3, fixer Y: oauth/ check-then-write flows (clone m11-integ, base 542ed6a)

## H-H2-01 refreshTokens rotation (oauth/store.ts)

R/W sequence before the fix (all line numbers at 542ed6a):
- routes.ts:430-447 `/oauth/token` grant=refresh_token: `authenticateClient` (routes.ts:136, `usableClient` read, the
  `x.client` snapshot) then `refreshTokens`.
- store.ts:486-491 R token row by hash (root, outside tx); :492 client/grant id checks.
- store.ts:495-497 R grant (root); :498 grant revoked / token revoked checks.
- store.ts:500 R `accountActive` (users.status, root, :603-611).
- store.ts:516 used -> `reuse()` (:502-515: own tx, revokeGrant + audit 'oauth.refresh_reuse').
- store.ts:517-528 expiry, resource, scopes from `row.scopes` and the SNAPSHOT `x.client.scopes`.
- store.ts:530-542 tx: W claim `UPDATE oauth_tokens SET used_ms WHERE token_hash AND used_ms IS NULL` (ignores
  revoked_ms), then W `issuePair` (two INSERTs) from the pre-tx `grant` and scopes.
- store.ts:543 claim lost -> `reuse()`.

Verdict: RACY (each await between :486 and :530 lets another request in).

## H-H2-02 + H-H2-10 POST /oauth/register (oauth/routes.ts)

R/W sequence before the fix:
- routes.ts:271 in-memory per-address limiter (sync).
- routes.ts:277 body read (I/O).
- routes.ts:288 `sweepClients` (4 DELETEs, clients.ts:94-109).
- routes.ts:289 R `pendingClientTotal` (count of pending oauth clients, clients.ts:136-147).
- routes.ts:296 `registerClient` -> clients.ts:200 R `serverNow` (instance tz) -> clients.ts:212 W INSERT oauth_clients
  (autocommit).
- routes.ts:298 W `recordAudit` 'oauth.client_registered' (autocommit, a separate statement: H-H2-10).

Verdict: RACY (count and insert are separate statements; N registrations in one tick all pass the count).

## Tests (red on 542ed6a, before any production change; log c3-stage3-Y-red.log)
File `apps/server/src/oauth/m11-claims.test.ts`, 5 tests, 5 FAIL:
- `8 refreshes of one token in one tick: ...` -> statuses already 1x200 + 7x400 and the grant revoked, but
  `expected 7 to be 1` on the 'oauth.refresh_reuse' audit count (each claim loser ran its own reuse(); serial order gives 1).
- `a revoke committed while the refresh is under way wins: ...` (revoke injected just before the rotation tx through a
  spy on the root `db.tx`) -> `expected 200 to be 400`: a full token pair answered under a revoked grant.
- `a scope widened while the refresh is under way is in the new pair` (setClientScopes injected the same way) ->
  `expected [ 'packs:read' ] to deeply equal [ 'packs:read', 'readings:read' ]`.
- `an app deleted while the refresh is under way: ...` -> `expected 1 to be +0`: a false 'oauth.refresh_reuse' row.
- `8 registrations in one tick with one slot left: ...` -> `expected [ 201 x8 ] to deeply equal [ 201, 429 x7 ]`
  (cap 20 overshot to 27).
The interleaving is real on SQLite: the hook asserts it fired, and the one-tick tests show the overshoot.

## Fix H-H2-01 (commit 151b98a)
- store.ts:478-555 `refreshTokens`: before, R token/grant/account at root (:486-500) then tx claim+issue (:530-542) with
  `x.client.scopes` snapshot; reuse in its own tx after. After: ONE `app.db.tx` holds R token, R grant, R account
  (`accountActive(tx, ...)`, now takes an `Exec`; verifyBearer passes `app.db`), R client (current scopes and status),
  then W claim `... WHERE token_hash AND used_ms IS NULL AND revoked_ms IS NULL` + `issuePair` from the in-tx client.
  Reuse (token already used, or a claim that changes 0) revokes the grant and writes 'oauth.refresh_reuse' in the same tx
  and RETURNS undefined (so it commits); `throw invalid()` after the tx. Check order and every HTTP answer unchanged.
  New path: client not 'approved' inside the tx -> invalid_client (same answer as the top check; reachable only if the
  client were revoked without its grants).
- The serial outcome of 8 parallel refreshes was already right except the audit: losers each wrote a reuse row (7); now 1.

## Fix H-H2-02 + H-H2-10 (commit 151b98a)
- routes.ts:288-313: before, `pendingClientTotal` (:289), `registerClient` (:296), `recordAudit(app.db)` (:298) were three
  autocommit steps. After: `sweepClients` stays outside; ONE `app.db.tx` runs the count, `registerClient` (its `app.db`
  statements join the tx by async context, contract 4.1 rule 3) and the audit (`tx`); `undefined` = full -> the same
  429 `temporarily_unavailable` with `retry-after: 3600`. IP coarsened before the tx. clients.ts untouched.

## Green runs (focused, --maxWorkers=2)
- m11-claims + oauth-token, oauth, oauth-users, mu6-oauth, review-k, oauth-register: 7 files, 271 tests passed.
- m11-claims + oauth-authorize, oauth-config, oauth-housekeeping, oauth-possible, oauth-risk-provenance, oauth-secrets:
  7 files, 142 passed.
- mcp tests that register/refresh (toggle, access, mcp-users, review-j, permissions, records, sdk-client): 136 passed.
- Biome on the 3 files (fixed formatting of the test), check-async-misuse ok, check-db-access ok, check-user-scope ok
  (exit 0), `tsc --noEmit -p apps/server` exit 0. Tests ran with the server project's SESHATLAS_TX_STRICT=1: no TX_YIELDED.
- Anchors: `oauth-request-holder` (mutation-user-scope.mjs:87-93) matches claimRequest, untouched; no other anchor in
  store.ts/routes.ts.

## Found, not fixed (outside this step)
- H-H2-03 recordPermissionRequest re-opens a granted request / pending row for a revoked app (EXISTING-AWAIT).
- H-H2-04 recordScopeUse FK error after an app delete -> INTERNAL for a call that ran (EXISTING-AWAIT).
- H-H2-05 exchangeCode: app deleted / sweep between read and claim -> spurious 'oauth.code_reuse' row (LOW).
- H-H2-06 authorize vs app delete/sweep -> FK DbError answered 500 instead of the error page (LOW).
- H-H2-07..09 connected-apps PATCH/revoke/DELETE: stale `own` read outside the tx (duplicate/late audit rows, 200 vs 404) (LOW).
- Claims review flows 4, 8, 11, 12, 27 (pre-M11, auth/attachments): not oauth, not touched.

## Not checked
- PostgreSQL: not run (no SESHATLAS_TEST_DATABASE_URL). The new test file uses the facade only (no sqliteClient), so it
  should run on the PG project as is.
- Full suite and e2e: not run (orchestrator's job).

## Files changed
- apps/server/src/oauth/store.ts
- apps/server/src/oauth/routes.ts
- apps/server/src/oauth/m11-claims.test.ts (new)
