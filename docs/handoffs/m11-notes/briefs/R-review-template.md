# Brief R: independent semantic review of the M11.0 async conversion, one directory group per reviewer

First read /private/tmp/claude-501/s/361461587217/scratchpad/m11/briefs/common-rules.md (binding), but you are READ-ONLY on the repository: you change nothing, you commit nothing.
You review with fresh eyes; the author of the conversion is not your friend and the passing tests are not your evidence (the SQLite suite cannot show most check-then-write races: contract section 4.4).

## What you review
The conversion of `apps/server/src` (and `packages/cli/src` where named) from synchronous better-sqlite3/Drizzle calls to the async `Db`/`Exec` facade.
- The patch/branch: {{PATCH}} (base commit {{BASE}}). Your group: {{GROUP}} (files: {{FILES}}).
- The contract it works to: `docs/handoffs/m11-contracts.md` (OLD to NEW table in section 3, transaction rules in 4.1, what a codemod must flag in 6, rules for new code in 8). The code (`apps/server/src/db/exec.ts`, `facade.ts`, `mutex.ts`, `sqlite.ts`) wins where the document disagrees.
- The author's notes: `docs/handoffs/m11-conversion.md` (judgement cases, survivors list, tests changed).
- The guards that already pass (do not redo them, use them): `node scripts/check-async-misuse.mjs` (floating, conditions, coercions, test misuse), `node scripts/check-db-access.mjs --report` (no sync terminals).

## What to look for (classes; report each finding with file:line, class, the CONCRETE failure, and the smallest fix)
C1 a promise that is dropped, stored, compared, used as a condition, spread, or returned through a type that hides it; a converted function used as a value (handler table, callback typed to return a value) whose type changed.
C2 transaction bodies: any awaited work other than database statements (argon2, sharp, fs/promises, fetch, timers, a function that itself awaits non-DB work), a statement run on the wrong handle (root `db` where `tx` was meant is allowed by the facade but changes intent; flag when intent is ambiguous), a swallowed database error inside a body (the transaction is doomed; commit is refused), a nested tx where a savepoint changes the result.
C3 atomicity: every check-then-write that was safe only because nothing could interleave. For each read followed by a write that depends on it and is not one SQL statement or inside one `db.tx`: write the interleaving that breaks it (two requests, same tick or across an awaited statement). Pay special attention to: claims (setup code, invite, reset link, authorization code, refresh rotation, pending interpretation accept/reject), quotas and limits (max users, token quotas, rate limits kept in tables), counters (pseudonym counters, sequence-like values computed with max()+1), caches filled lazily (a promise cache vs a value cache), and `Map`/module state read before an await and written after it.
C4 array and collection callbacks that now await: `forEach(async)`, `filter/some/every/find(async)` (always truthy), `sort(async)`, `reduce` with async accumulators, `Promise.all` over writes inside a transaction body (serialised by the gate but order-dependent code), and sequential loops that became parallel (ordering of side effects, audit rows, `created_at` ordering, ids from the clock).
C5 error semantics: `try/catch/finally` that no longer covers a returned promise (needs `return await`), error type or message changes (code that tested a driver message or code instead of `isUniqueViolation` & co), `.catch(() => undefined)` that now hides a real failure, timing of throws (sync throw became a rejection at a different place).
C6 test weakening: an assertion removed, loosened, moved out of the awaited path, or converted so that it can no longer fail (`expect(fn).toThrow()` without awaiting a rejection; a helper that swallows). Compare each changed test hunk with its original intent.
C7 behaviour drift: time reads (`serverNow`, `userNow`, `instanceTz` etc. became async: any place that read the clock once and now reads it twice or across an await), ordering of audit rows, caches, memoisation, `Date.now()` consistency inside one request, anything that read the database lazily in a getter or constructor.
C8 anything else that looks wrong.

## Method
Read each changed hunk WITH the surrounding function in full, not the hunk alone. For every function with two or more awaits and any write, ask what a second request can do between them. Run the focused tests of your group
(`corepack pnpm exec vitest run --project server <dir>`; never the whole suite) and the two guards. Where you can, prove a finding with a small failing test written in the SCRATCH area (not the repo): parallel claimers started in one tick against a real `openSqliteDb` (see `apps/server/src/db/sqlite.test.ts` for how).
Do not report style. Do not report what a guard already enforces. Say how sure you are for each finding (proved by a test, read from code, suspected).

## Output
Write `/private/tmp/claude-501/s/361461587217/scratchpad/m11/review/{{GROUP_ID}}.md` with: the list of findings ranked most severe first (each: where, class, failure, fix, certainty), then "Looked at and found sound" (functions you traced, so the orchestrator knows coverage), then what you could not check. Your final message is only the path and the count of findings per class.
