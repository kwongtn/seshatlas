# Brief T2-review: independent review of the Tier 2 fix commits (Opus, read-only)

Today is 2026-12-09. Tokens are limited (owner, usage limit): about 40 minutes, at most about 600k tokens, the `advisor` tool at most twice (after orienting, before you write your findings), no subagents.
You are READ-ONLY: change, stage and commit nothing, in any tree (the clone is shared with nobody now, but you still change nothing in it). Rules: `AGENTS.md` and `docs/AGENT-RULES.md` in the clone (product and privacy rules matter; you do not commit).
Your group and its commits are named in your task message. Review exactly those commits (`git show <hash>`), reading each whole function around the hunk, the fixer's notes `docs/handoffs/m11-notes/t2-<id>.md`, and the claim-flow review they answer (`review-claims.md`, `review-<group>.md`).

## What happened
Fixers closed check-then-write races that the async database conversion opened: a read followed by a dependent write that was atomic when every statement was synchronous and is not once each statement is an `await`.
Each fix makes the claim one SQL statement or one `db.tx`, with a parallel-claim test (`m11-claims.test.ts` beside the code) that failed first on the old code.
The rules the fixes had to follow: `docs/handoffs/m11-contracts.md` sections 1 to 4 and 11 (a transaction body may await only statements and pure CPU; a failed statement dooms its transaction; a thrown error rolls back and comes out unchanged;
a root handle used inside a body joins the transaction by async context; transactions are serialised by one gate on both backends), `docs/handoffs/m11-notes/briefs/T2-common.md` (the method and the SERIAL-EQUIVALENCE rule: N overlapping requests must end as one of the results of running them one after the other on the old synchronous code: same statuses, error codes, audit rows, state).

## Look for (report each with file:line, the concrete failure, the smallest fix, and how sure you are: proved / read / suspected)
1. A hole left in the fix: a read that still happens outside the transaction and decides the write; a statement on the wrong handle (flag ambiguous intent); a second caller of the changed function that is not covered; a branch that returns before the guard; a check that is weaker inside the claim than the one it replaced.
2. Non-statement work inside a transaction body (argon2, sharp, fs, fetch, timers, worker messages, a helper that itself awaits non-database work, `reqNow`/`userNow` if they await anything but statements); a swallowed error that dooms the transaction; rollback behaviour: does an error thrown inside the body leave the database as the old code would have, and does any audit row that must survive a refusal still commit?
3. Behaviour drift on SQLite against the old synchronous code: HTTP status codes, error codes and messages, audit rows (none duplicated, none missing), throttle or rate-limit bookkeeping, cookies and headers set before the commit, ordering of checks versus the old code, side effects between check and write, the answer a loser gets.
4. Test strength: would each new test really fail on the OLD production code (the fixers say they ran each red first; spot-check the riskiest by reverting the production hunk of one commit in a THROWAWAY copy under the scratchpad, never in the clone) and can any pass vacuously (a hook that never fires, an assertion on a status code only, a competitor started too late)? Did any existing test get weakened, loosened or deleted? Is every changed existing test change legitimate?
5. Couplings: user-scope (P7: every statement moved into a transaction keeps its `user_id` filter; `scripts/check-user-scope.mjs`, `scripts/mutation-user-scope.mjs` anchors still match their intended line once), `mcp/architecture.test.ts` (P10) untouched, the SQL portability baseline (new SQL is builder code, nothing SQLite-only), the cross-user test recipes.
6. Gate cost and deadlock: a transaction that now holds the write gate across long work (report build, subject export, mirror render, purge plan): is any await inside it waiting for something that itself needs the gate (deadlock or `TX_HELD_TOO_LONG`)? Is a nested `tx` a savepoint where the outer rollback semantics change the result? Does a refused request still queue on the gate when it could have been refused before taking it (brute-force queueing on a login path is a security concern)?
7. Privacy: nothing the person wrote (names, text, tokens, passphrases, cookies) reaches a log line, an error message or a test title in the changed code.
Do not report style. Do not report what a guard already enforces.

## Method
Run the focused tests of your group once if you need evidence (`cd <clone> && corepack pnpm exec vitest run --project server --maxWorkers=2 <paths>`); the authors report them green. Do not run the whole suite. Scratch copies and proof files go under `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review-t2/`.

## Output
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/review-t2/<your group id>.md`: findings ranked most severe first (blocker / should fix / note), then "Looked at and found sound" (functions and commits you traced), then "Could not check".
Final message at most 150 words: the path, the finding count by severity, and one line naming each blocker.
