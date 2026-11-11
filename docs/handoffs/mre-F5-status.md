# MRE F5 status: the question budget follows the measured costs (MRE.1)

Done 2026-11-12. No ADR (the brief names none). Numbers and the cost model are in the F5 section of `mre-E7-status.md`. `SPEC.md`, `README.md`, `types.ts`, `api.ts` untouched.

## What changed
- `engine/budget.ts`: new cost model from the E7 measurements (per year and group, cache-aware, dear four per civil rule and place), `QUESTION_BUDGET_MS` 8,000 measured ms, cheapest-first keep while the price fits what is left. `questionBudget` returns the pack, the skipped list `{ id, cost_ms, left_ms }` and the kept total; `affordablePack` (used by `derive` and `estimate/phases.ts`) is unchanged in signature.
- `engine/budget.test.ts`: 15 tests pin the numbers with the reasoning in comments, incl. 20 y x 3 schools keeps all pillar questions (3.2 s modelled), 5 solar groups drop the pillar family, 60 y x 24 groups skips nine questions and reports each, a sweep that kept <= budget and every skipped price > what was left, and a derive test for the flag.
- Accept met: core rectify suite 1046 tests green, B2 `mre-derive-parity` 6/6 in Chromium, Biome and `tsc` clean.

## Deviations to know
- One hunk outside my paths: `engine/derive.ts` now sets the EXISTING `questions_trimmed` (never set before; the web already shows "more come back with a smaller range" for it) when the budget left questions out. Without it the result said nothing. Two lines.
- `estimate/phases.test.ts` pinned the old behaviour (three schools drop the pillar questions). Rewritten: three schools now count them; five 真太阳时 groups still do not. Same kind of assertion, new truth.
- `estimate/reference.test.ts` still names its three-schools case "the budget leaves the pillar questions out"; the bars hold (the case is now priced with them), only the title is stale. Not mine to edit.
- The worst case is bounded by the budget, not shorter: 60 y x 24 groups takes 5.9 to 8.2 s here (it was 2.1 s because the old budget asked 2 questions instead of 5).

## Contract changes needed (optional, additive)
`types.ts` `DeriveResult`: the flag cannot say WHICH questions. To report them: `questions_skipped: z.array(z.strictObject({ id: QuestionId, cost_ms: z.int().min(0), left_ms: z.int().min(0) })).max(40).optional()`; then `derive` fills it from `questionBudget(...).skipped` and `questions_trimmed` can go. Contract section 3: `questionBudget`.

## Left for others
- The price constants are one machine's (Z3 re-checks on a cold run and a slower device; the budget is in laptop ms).
- Answered questions and questions a runner lacks a capability for are still priced (the budget does not see answers); this only costs headroom.

## Owner question
Is 8 s of modelled question phase the right ceiling for a 60 y x 24 case? A lower `QUESTION_BUDGET_MS` (5,000) keeps the worst case near 5 s and drops more questions.
