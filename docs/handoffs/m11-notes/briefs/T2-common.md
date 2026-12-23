# Tier 2 brief (common): the rest of the check-then-write flows after the async conversion (M11)

Today is 2026-12-09. Read this file completely, then your own task file `T2-<id>.md` in the same folder. Both bind you.
You fix concurrency bugs that the async conversion opened: a read followed by a dependent write that used to run in one synchronous
stretch and now has an `await` between the two (or that was already racy across a real await such as argon2, sharp or fs).
Accuracy matters more than speed. The owner's usage limit is real: stay in your lane, do not wander.

## Where you work
- Clone `/private/tmp/claude-501/s/361461587217/scratchpad/m11/clone`, branch `m11-t2` (main at e06d6fe plus these briefs).
  NOT the owner's tree `/Users/kwongtn/seshatlas` (read only, never edit there). Other agents edit other paths of the same clone at the
  same time: touch only the paths your task file says you own. If a correct fix needs a file you do not own, do not edit it: describe
  the change in your notes and in your report.
- Model and advisor (owner policy, `AGENTS.md` "Subagents"): you run on the model your task file names. Use the `advisor` tool
  (a stronger reviewer that sees your whole transcript) at most three times: after you have read the code and before you change anything,
  before you declare done, and once more only if you are stuck. Do not start subagents of your own unless your task file allows it.
  If you see an API 429 (usage limit), stop and report; do not retry in a loop.
- Budget: about 60 minutes and at most about 900k tokens. If a flow turns out much bigger than described, fix what you can, and report the rest.

## Read first (binding)
1. `AGENTS.md` and `docs/AGENT-RULES.md` (database portability, product rules, commit procedure) in the clone.
2. `docs/handoffs/m11-notes/briefs/common-rules.md` (commit identity, no full check, containers, privacy).
3. `docs/handoffs/m11-contracts.md` sections 1 to 4 and 11 (the facade `db.row/rows/exec/rawRow/rawRows/rawExec/tx`, `DbError`,
   `isUniqueViolation`, `uniqueViolationOn`; transaction rules), and `docs/handoffs/m11-conversion.md` section 9. The code wins where they differ:
   `apps/server/src/db/{exec,facade,mutex,sqlite}.ts` (read only, never edit `db/**`).
4. Your findings: `docs/handoffs/m11-stage3-backlog.md` (section 2 and 3, your group) and the review note named in your task file
   (`docs/handoffs/m11-notes/review-<group>.md`). Line numbers in the notes are from before the Tier 1 fixes: re-read the code.
   Proof tests written by the reviewers are in the scratchpad (named in your task file): use them as SEEDS for your test, not as the test.
   The Tier 1 fixers' notes (`docs/handoffs/m11-notes/stage3-{W,X,Y,Z}.md`) are worked examples of the method and of the tests.

## Why these flows are racy
Each `await` lets another request in. A check-then-write (read a row, decide, write) outside one SQL statement or one `db.tx` can be
interleaved: two requests both see "unused" and both use it, or a write is built from a row that has since changed.
- `db.tx(async (tx) => ...)`: transactions are serialised by a FIFO gate on both backends (SQLite `BEGIN IMMEDIATE`; PostgreSQL one writer
  gate), and a root statement from another request waits until the open transaction ends. A read and the write that depends on it inside
  ONE `db.tx` are atomic on both backends. A tx body may await ONLY database statements and pure work: no argon2, sharp, fs, fetch, timers
  (tests run with `SESHATLAS_TX_STRICT=1`; such a body fails with `TX_YIELDED`). Do the slow work before the transaction, and re-check the
  facts it depended on inside the transaction.
- A failed statement dooms its transaction (`TX_ABORTED`): to tolerate an expected unique violation inside a tx run that statement in a
  nested `tx` (a SAVEPOINT) or use `onConflictDoNothing`. A thrown `AppError` rolls the transaction back and comes out unchanged.
- A root handle used inside a transaction body joins the transaction by async context (contract 4.1 rule 3), but name `tx` explicitly when you write new code.
- Preferred fix: ONE SQL statement whose `WHERE` carries the condition, then check `changes`
  (`UPDATE ... SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL`, `INSERT ... ON CONFLICT`, `UPDATE ... RETURNING`). Otherwise one `db.tx`.
- Builders only: the code must run unchanged on PostgreSQL 19. New tests use the facade (`app.db`), never `$client`, `prepare` or raw SQLite SQL,
  and carry no `sqlite-only` marker (a missing marker means "portable test"). `node scripts/check-sql-portability.mjs` and `check-db-access.mjs` police this.

## The rule that decides every fix: serial equivalence
The result of N overlapping requests must be one of the results of running them one after the other on the old synchronous code: the same HTTP
statuses, the same error codes, the same audit rows (no duplicates, none missing), the same database state, no 500 where serial order gives a
clean 404/409/422. Do not invent a new behaviour. If the serial order itself is ambiguous or a product choice (which answer, what to audit),
stop and report it: the owner decides, you do not.

## Method, for each flow in your task file
1. Read the code path end to end on the current code (handler, helpers, statements). Write down the R/W sequence with file:line.
2. Decide racy or not. Not racy if the check and the write are one statement or one `db.tx`, or a unique index already refuses the duplicate
   and the caller turns that into the right answer. Say why in your notes. Some flows may already be fixed by a Tier 1 commit: verify, do not redo.
3. If racy, write the parallel-claim test FIRST, in `<your area>/m11-claims.test.ts` (extend the file if it exists, it belongs to your area),
   using the harness `apps/server/src/test/harness.ts` (read how a neighbouring test sets up). Two techniques, use whichever shows the race:
   - claimers started in one tick: `await Promise.all(Array.from({ length: 8 }, () => client.post(...)))`;
   - a deterministic interleave hook for a window that needs a real await (argon2, fs): hold the first request at a chosen point (a spy that
     wraps the facade method or the slow helper, awaiting a gate promise), run the competing request to completion, release the first, assert.
     The hook MUST assert that it fired (`expect(fired).toBe(true)`), or the test proves nothing.
   Assert state, not only status codes: counts, rows, audit rows, the final value. Run it and record that it FAILS on the current code
   (paste the failing assertion in your notes). If it passes on the current code, find out why (is there really an await between check and
   write?) and say so; a test that cannot fail proves nothing, say it plainly and do not pretend it does.
4. Fix in production code: the smallest change that makes the claim one statement or one `db.tx`. No refactors, no renames, no behaviour change
   beyond the race. Keep the HTTP answers and audit rows as they were in serial order. Delete or correct a comment that your change makes false.
5. Run your new test (green), then the existing tests of every file you touched and of your area:
   `cd <clone> && corepack pnpm exec vitest run --project server --maxWorkers=2 <paths>`. NEVER the whole suite, never `corepack pnpm check`.
   An existing test of YOUR area that asserts the old racy behaviour may be changed minimally; say which and why in your notes. A red test of an
   area you do not own is another agent mid-edit or a cross-area effect: leave it, rerun later, and name it in your report.
6. From the clone root: `corepack pnpm exec biome check --write <your changed .ts files>` (never over `*.md`, never `corepack pnpm format`),
   `node scripts/check-async-misuse.mjs`, `node scripts/check-db-access.mjs`, `node scripts/check-user-scope.mjs`,
   `node scripts/check-sql-portability.mjs`, and `cd apps/server && corepack pnpm exec tsc --noEmit -p .` (for `packages/cli`: its own tsc project).
   All must stay green for the files you changed.
7. Commit per flow (or per small group of flows), explicit paths, exactly as `common-rules.md` says:
   `git add -- <paths>` then `git commit -m "fix(server): <what>" -m "<what and why, two to four lines>" -m "Co-Authored-By: <your model name> <noreply@anthropic.com>" -- <the same paths>`.
   Tests go in the same commit as the fix they prove. If `.git/index.lock` exists, wait and retry. Never `git add -A`/`.`/`-u`, `--amend`, `--no-verify`,
   reset, stash, checkout, clean, rebase; never push.

## Couplings and files that are not yours
- `scripts/mutation-user-scope.mjs` holds text anchors into production code. If you change a line an anchor matches, do not edit the script: report the anchor
  id and the new text. `mcp/architecture.test.ts` (P10) pins the MCP tools to one write; never weaken it and do not touch `mcp/**` unless your task file says so.
- Never edit `SPEC.md`, `README.md`, `apps/server/src/db/**`, `apps/server/src/test/harness.ts`, `scripts/**`, the schema or migrations. A change that needs a migration or a new
  unique index: stop and report (schema changes need the owner's lock procedure).
- Privacy (P7 and the product rules): nothing the person wrote (names, text, tokens, passphrases, cookies) reaches a log line, an error message or a test title.
- "Found, not fixed": anything racy or wrong you notice outside your task goes under that heading in your notes. Do not fix it.
- Low-severity or info items: fix them when the fix is one statement or one `db.tx`. Otherwise record the reason and the proposed fix in your notes; do not refactor to reach them.

## Notes and final message
- Notes file `docs/handoffs/m11-notes/t2-<id>.md` (path in your task file), committed with your last commit (plain Markdown, no formatter).
  Per flow: `## <flow id and name>`: the R/W sequence (file:line), the verdict (racy / not racy / already fixed, and why), the test name and its red output,
  the fix (file:line, before and after in one or two lines), the green runs (counts). Then `## Found, not fixed`, `## Not checked`, `## Files changed`, `## Commits`.
- Final message (at most 250 words): the notes path, per flow the verdict and the commit in one line, the focused test counts, any anchor or
  P10 coupling, what you could not settle or need from the owner, and what you did not check (PostgreSQL itself is not available to you: say so).
