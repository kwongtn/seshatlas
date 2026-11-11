# MRE T1 status: e2e flow, review, resume (MRE.3)

Done 2026-11-12. Brief T1 of `docs/handoffs/mre-contracts.md` section 10 (W9). Commit scope `test(e2e): MRE flow, review, resume (MRE.3 T1)`. No app code, `types.ts`, `api.ts`, SPEC.md or README.md touched.

## What exists
- `e2e/tests/mre-flow.spec.ts` (2 tests): a case made from a title alone through the Start form; with no range the Questions screen says what is missing and its first card is `birth_period`; the answers are then given through the form fields, one question at a time (the screen picks the order, the test answers what the person knows and skips the rest); the feasible time never grows, falls below 1% of the range, and the true instant stays inside the narrowest window; Candidates headline, a window row, and the case row on the list show the same case. Second test: a range typed in Set-up.
- `e2e/tests/mre-review.spec.ts` (3): edit an answer on Review, the diff meter goes from the old figures to the new and agrees with the summary the browser wrote, Undo runs it back; a skipped weekday answered wrongly gives the conflict set on Candidates (four answers named, none called wrong) and Ignore brings back the same window id and row, answer kept; Stop ignoring brings the conflict back.
- `e2e/tests/mre-resume.spec.ts` (3): the bare case address goes to the last step (per case), a reload keeps screen, window id and summary hash; leaving writes a `leave` version, the list reopens the case where it was left; a real failing search (below) keeps the answers saved and editable and the browser takes it over.
- `e2e/harness/mre-flow.ts` (not in the file map; new, T1's own): the person (born 1990-05-15 14:30 KL, facts computed once with the production providers), a driver for the question card, readers for the meter, and waits (`quiet`, `settledAfter`, `reach`).

## Checked
Chromium and WebKit (`E2E_WEBKIT=1`): 8 of 8 each. Chromium repeated: the three specs x3 with 4 workers, then the resume spec x8 (24 of 24). Biome clean on my four files, `corepack pnpm --filter @seshatlas/e2e typecheck`, `guard`, `portability` green. Firefox not run (not installed here).

## Notes that matter to the next person
- The failing search is real, no mock: `SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY=1`, `runner_order: ['server','browser-worker']`; the second server search gets the server's own `COMPUTE_BUSY` (JOBS_PER_DAY).
- Whether a search starts by itself (`auto`) or waits for Run depends on the estimate, which depends on how busy the machine is (the server estimate read "about 1 to 6 seconds" under load). The helpers press "Run the search" when the panel is `ready`, so no test depends on the level.
- The server writes its summary only if the case did not change while the job ran (the page records `tz_source` about then): a server search is read from the panel, never from the summary. The browser's `PUT summary` is what `settledAfter` waits for.
- Run with `--trace=off --output=<private dir>`: another agent's run wiped the shared `e2e/test-results` (trace ENOENT on a passing test). Not a product problem.
- Leaving writes a version only if that visit changed something (so a full reload before leaving writes none); the test is ordered for that.

## Not covered
Soft stage (no screen starts it, U0b), the Adopt dialog (T2), 390 px and a11y (T2), a killed worker (T1b).

## Contract changes needed
None.

## Open questions
None.
