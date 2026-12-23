# Brief R-claims: independent atomicity review of every claim flow in the converted M11.0 code (Opus, read-only)

Today is 2026-12-09. Tokens are limited (owner, usage limit): about 40 minutes, at most ~800k tokens, the `advisor` tool at most twice (after orienting, before your notes), no subagents.
You are READ-ONLY: change, stage and commit nothing, in any tree. Rules: `/Users/kwongtn/seshatlas/AGENTS.md`, `/Users/kwongtn/seshatlas/docs/AGENT-RULES.md`, `.../scratchpad/m11/briefs/common-rules.md` (product and privacy rules matter; the git rules do not, you do not commit).

## What and where
Until the conversion every statement was synchronous, so a read followed by a write that depends on it could not be interleaved by another request. Now each `await` lets another request in.
The code is in the scratch clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-integ` (HEAD 266e3ac; the conversion is `git diff f7a5a32..m11-integ`).
Read first, in the clone: `docs/handoffs/m11-conversion.md` section 9 and 11; `docs/handoffs/m11-contracts.md` sections 1 to 4 (transactions are serialised by a FIFO gate; BEGIN IMMEDIATE on SQLite; a tx body may await only statements);
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/stage3-brief.md` ("Why these flows are now racy" and the rules). A static inventory of 88 check-then-write flows (ids H-H1-01 ... H-H5-xx) is in
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/c3-raw-sql.md` section (h): it is a lead list written before the conversion, half of it never re-checked. Do not trust its verdicts.

## Your flows (conversion doc section 11 names them; paths under apps/server/src)
1. auth: first-run setup claim (`POST /api/setup`, auth/routes.ts, auth/setup.ts); invitations (auth/invites.ts issueLink, openLink, claimLink, acceptInvite); max users (assertRoom, assertInviteSlot and every caller); reset links (auth/reset.ts issueReset, acceptReset); sessions (auth/session.ts readSession, login, logout, step-up).
2. oauth: authorization-code redemption (oauth/store.ts exchangeCode); refresh rotation and reuse detection (refreshTokens); authorization requests (createRequest, claimRequest, releaseRequest, approveRequest, denyRequest); revokeToken, verifyBearer, revokeGrant, revokeClientTokens; oauth/permissions.ts noteRequested; oauth/clients.ts sweepClients and the registration cap.
3. limits and counters: attachment quota; pseudonym counters (entities allocatePseudonym and any max()+1 style counter); pending-interpretation accept and reject (mcp/queue.ts); addInterpretation (mcp/tools-readings.ts); rectify derive quotas (rectify/derive.ts, already fixed by the author: conversion doc 5a, confirm the fix holds).
4. the last-admin guard and every caller (auth/accounts.ts assertNotLastAdmin; people/purge.ts purgeAccount; account/routes.ts; people/routes.ts; people/cli.ts).

## For each flow, in the notes
- The read/write sequence with file:line in the converted code (not c3's lines: they are stale).
- Verdict: SOUND (say why: one SQL statement with the condition in its WHERE and the changed-row count checked; or the check inside the same `db.tx` as the write; or a unique index that refuses the duplicate and the caller maps it) /
  RACY (the concrete interleaving of two requests, what each sees, the end state, and whether it needs two requests in one tick or only an await between them) / CANNOT TELL (what is missing).
- Severity of a RACY verdict in product terms (authorization bypass, duplicate credential, cap overshoot, wrong audit row, harmless) and whether it exists on SQLite as converted, or only on PostgreSQL (READ COMMITTED across processes).
- Where you can, prove a RACY verdict with a throwaway test in the SCRATCH area (not in the repo): N claimers in one tick against a real `openSqliteDb` (see `apps/server/src/db/sqlite.test.ts`) or through the route harness (`apps/server/src/test/harness.ts`) copied to scratch. Say how sure you are: proved, read from code, suspected.
The eight flows H-H1-01, H-H1-02, H-H1-03 (last-admin), H-H2-01 (refresh rotation), H-H2-02 (client registration cap), H-H3-01 (pending-interpretation cap), H-H5-01 (import into an empty instance; PostgreSQL only), H-H5-02 (derive quota) are already known and will be fixed by other agents next:
for them write only what the fixer must not miss (a pitfall in c3's suggested fix, a second caller, a coupling such as `mcp/architecture.test.ts` P10 or `scripts/mutation-user-scope.mjs` anchors). Spend your effort on the other flows.

## Output
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/claims.md`: first a table (flow, verdict, severity, certainty), then the details of every RACY or CANNOT TELL flow, then "Pitfalls for the fixers", then "Could not check".
Final message at most 120 words: the path, and the counts of flows SOUND / RACY / CANNOT TELL, naming each RACY flow in four words or fewer.
