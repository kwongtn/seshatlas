# MRE Z4 status: close (MRE)

Date 2026-11-12. Brief Z4 (W11) plus the close items the orchestrator listed. Commit scope `docs: MRE closing status (MRE Z4)`. No ADR (the brief names none). No code, no `types.ts`, `api.ts`, `SPEC.md` or `README.md` edit.

## Checks
- **Accept met on the retry: `corepack pnpm check` exit 0 (2026-11-12, 458 files passed and 1 skipped, 8052 tests passed, 404 s, load 5 to 10), nothing changed in code or tests.** It is flaky on a loaded machine: three earlier full runs (load 12 to 15) were not green. In those runs each run failed only timing-sensitive tests, and the set changed each time (load average 12 to 15 from other agents, about 460 test files in parallel): run 1, `composer.test.ts` (M5, 1 test, 1.7 s against a 1 s wait); run 2, six files (`attachments`, `auth`, `mirror/import`, `oauth/review-k`, `rectify/derive` x2, and the reference estimator's 90% bar, 15 to 17 of 20 inside, reported three times); run 3, `rectify/derive` daily limit (`inline` came out `job`) and `rectify/mirror` "refused by file name" (20 s timeout). Each of those files passes alone (`vitest run` on each: 160 server tests, 3 core reference tests, 13 composer tests).
- Nothing was weakened or skipped. The `derive` and `reference` tests depend on the measured speed of the machine and need a quiet run or a fix by their owners (R2b, R3, D3).
- Green in every run: `guard`, `portability`, `biome check .`, `i18n:zh-tw --check`, every package typecheck.
- X1 strict mode: `packages/core/src/rectify/boundary.test.ts` 11 of 11, P2 lint strict over en, zh-CN and zh-TW (run by Z4).

## Done
- X1 status file: resolved (test in d03783c, wording fix in cd993d2). Was "BLOCKED".
- DS1 status file (untracked until now) committed with this close.
- Index `docs/handoffs/mre-status.md`: T1, T1b and T2 rows added (landed); F1 to F6, Z1, Z2, Z2b, Z3, Z3b and Z4 rows added; the "not started" line removed; open items current.
- `docs/OPEN-QUESTIONS.md`, MRE section: the final list is MRE-1 to MRE-31. New from this close: MRE-21 to MRE-31 (Z1, Z2, Z2b, Z3, F2, F5, F6 status files, the X1 and DS1 files, the README roadmap). MRE-6 now points at the pilot steps.

## Swept, not committed (on purpose)
- `.codex/` and `.mcp.json`: never committed (AGENT-RULES 8).
- `graphify-out/` and `apps/graphify-out/`: tool output, not MRE work; left untracked for the owner.

## Left open (details in `docs/handoffs/mre-status.md`, "Open items")
- e2e flake (Z3 finding 1): only `mre-flow.ts` presses Run; the T1 and T2 specs Z3 names still do not, so they can fail when the estimate is over 1 s. Not in `corepack pnpm check`.
- ADR-0107 may still say the server zone cover is `effectiveRange` (F6). Doc fix.
- Contract section 10 has no E1b entry (DS1 open point).
- A cast `as unknown as ZiweiPayload` in `apps/web/src/lib/charts/payload.ts` (F4 named it).
- Z1 findings 1, 2 and 4 (soft window width, answer key in the request log, mirror export of all users).
- Not run: Firefox, a real phone, the Docker image smoke, a screen reader (MRE-5).

## Contract changes needed
None to `types.ts` or `api.ts`.

## Trailer used
The close commit f4b112f ends with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`; the retry commit ends with `Claude Sonnet 5.5`. Both are the line of that agent's own attribution instructions (AGENT-RULES, commit step 4). The brief text and contract 15.3 name `Claude Code`. Which line the next work uses is MRE-29.

## Owner questions
Final list: `docs/OPEN-QUESTIONS.md`, MRE-1 to MRE-31. Decisions the owner is asked for next: MRE-1 (SPEC edits), MRE-21 to MRE-28 (purge, compare, Adopt, sizes, budget, shared components, auto-start, whole span), MRE-30 (README). The pilot (MRE-6) is the owner's work.
