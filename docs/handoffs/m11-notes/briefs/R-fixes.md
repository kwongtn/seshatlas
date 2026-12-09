# Brief R-fixes: independent review of the four critical-flow fix commits (Opus, read-only)

Today is 2026-12-09. Tokens are limited (owner, usage limit): about 30 minutes, at most ~500k tokens, the `advisor` tool at most twice (after orienting, before your notes), no subagents.
You are READ-ONLY: change, stage and commit nothing, in any tree. Rules: `/Users/kwongtn/seshatlas/AGENTS.md`, `/Users/kwongtn/seshatlas/docs/AGENT-RULES.md` (product and privacy rules matter; you do not commit).

## What
Three agents just fixed check-then-write races that the async conversion opened (a read followed by a dependent write is no longer atomic once each statement is an `await`). The code is in the scratch clone
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-integ`. Review exactly these commits (`git show <hash>` and read the whole functions around them):
- `151b98a` OAuth: `refreshTokens` in one transaction (H-H2-01), the client registration cap + insert + audit in one transaction (H-H2-02/H-H2-10). Files: `apps/server/src/oauth/store.ts`, `oauth/routes.ts`, new `oauth/m11-claims.test.ts`.
- `78394c0` People: `purgeAccount` now reads the account, checks `requireDisabled`, runs `assertNotLastAdmin(tx)` and reads the photo files INSIDE its transaction (H-H1-01, -02, -03, -04, -10). Files: `people/purge.ts`, `people/routes.ts`, `people/cli.ts`, `account/routes.ts`, new `people/m11-claims.test.ts`, `people/purge-mirror.test.ts`.
- `5369656` and `548f59b` MCP and rectify: `add_interpretation` count + cap + the single write in one `db.tx` through a new `atomically(ctx, body)` in `mcp/ctx.ts` (H-H3-01); a new test for the derive daily limit (H-H5-02, no production change). Files: `mcp/ctx.ts`, `mcp/tools-readings.ts`, `mcp/m11-claims.test.ts`, `rectify/m11-claims.test.ts`.
Context: the author notes are `/private/tmp/claude-501/s/361461587217/scratchpad/m11/c3-stage3-{X,Y,Z}.md`; the earlier independent review of the claim flows (what each fix had to cover, and its pitfalls) is `.../review/claims.md`;
the rules the fixes had to follow are in `.../briefs/S3-common.md` and in the clone's `docs/handoffs/m11-contracts.md` sections 1 to 4 (a transaction body may await only statements; a failed statement dooms the transaction; a thrown error rolls it back and comes out unchanged; a root handle used inside a body joins the transaction by async context).

## Look for (report each with file:line, the concrete failure, the smallest fix, and how sure you are: proved / read / suspected)
1. A hole left in the fix: a read that still happens outside the transaction and decides the write; a statement on the wrong handle (a nested `app.db` where `tx` was meant changes nothing, but flag ambiguous intent); a second caller of the changed function that is not covered; a branch that returns before the guard.
2. Non-statement work inside a transaction body (argon2, fs, fetch, timers, `serverNow`/`userNow` if they await non-statements, random generation that awaits), or a swallowed error that dooms the transaction; rollback behaviour: does an error thrown inside the body (LAST_ADMIN, the cap refusal, a sentinel) leave the database as the old code would have, and does the audit row that must survive (e.g. oauth reuse detection) really commit?
3. Behaviour drift on SQLite: HTTP status codes, error codes, audit rows, ordering of checks versus the old code; the removed outside checks in `account/routes.ts`, `people/routes.ts`, `people/cli.ts` (is the same error answered at the same point, with no side effect in between? e.g. the step-up).
4. Test strength: would each new test really fail on the OLD production code (claimers started in one tick; assertions on counts and state, not only status codes) and can any pass vacuously? The test in `people/purge-mirror.test.ts` was changed (a second admin added): is that legitimate?
5. Couplings: `mcp/architecture.test.ts` (P10) untouched and meaningful after the change; `scripts/mutation-user-scope.mjs` anchors; the portability baseline.
Do not report style. Run the focused tests of the four areas once (`corepack pnpm exec vitest run --project server --maxWorkers=2 apps/server/src/oauth apps/server/src/people apps/server/src/account apps/server/src/mcp apps/server/src/rectify/m11-claims.test.ts` from the clone) only if you need it as evidence; the authors report them green.

## Output
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/fixes.md`: findings ranked most severe first, then "Looked at and found sound", then "Could not check". Final message at most 120 words: the path, the finding count by severity (blocker / should fix / note), and one line naming any blocker.
