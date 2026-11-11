# MRE E7 status: a fast question phase and an honest estimate (MRE.1, MRE.2b)

Done 2026-11-12. ADR: `docs/adr/0113-mre-question-phase-cache-and-estimate.md` (0112 stays reserved for Z1). `SPEC.md`, `README.md`, `schemas/`, `types.ts`, `api.ts` untouched. Accept met: whole core rectify suite (40 files, 1034 tests), Biome and `tsc` clean, `guard` green, server and web typecheck green, server and web rectify tests green.

## What changed (all inside predicates/, questions/, engine/, estimate/)
- `predicates/cache.ts`: `KernelCache`, a per-derive LRU (weight cap 400,000, about four 20-year walks). `evaluateHard(value, spec, ctx, cache?)` shares pillar walks (key: civil rule, place, longitude, school conventions, range), the 起运 walk, the two Sun thresholds (the three states are recombined with the kernel's own `complement`/`subtract`/`widen`/`intersect`) and the angle and Moon calls (variants of one place share them).
- `questions/plan.ts`: variant-major probing (one walk serves all probes), cheap questions first, and a bound that skips a Sun/ASC/MC/Moon question when `reliability x (log2 cells + 0.05) / effort` is below the n-th best rank so far. Sync `selectNext`/`settleList` score only the list they return. `exhaustive` (tests) turns the bound off.
- `engine/`: `derive` makes one cache, passes it to `evaluateOver`, `Feasibility` and the question phase; third optional argument `{ uncached: true }` (tests: no cache, no bound). `budget.ts` untouched except a wider parameter type. `budget.test.ts` unchanged.
- `estimate/`: `countUnits` returns the extra optional counts (`phases.ts`: `question_segments`, `question_share`, `question_sun_days`, `question_angle_solves`, `search_factor`); `estimate` prices them and returns plain `UnitCounts` (so `Estimate.parse` and the HTTP shape hold). `formulas.ts` holds the unit formulas (re-exported from `units.ts`). Callers (server `estimate.ts`, web run store) need no change.

## Numbers (Apple M5, Node 24.22, one process)
| Case | Before | After |
|---|---|---|
| 20 y, no answers, golden pack, one place: whole derive | 4.8-4.9 s | 0.39 s |
| same, question phase alone (`planQuestions`) | 6.4 s | 3.0 s cache only, 0.39 s with the bound |
| 20 y, 3 schools, no answers (budget drops the pillar questions, so the dear ones are scored) | 4.3 s | 1.75 s |
Output of 24 seeded scenarios (golden people, contradictions, 2 places, no place, 3 schools, varied ranks) hashed before and after: identical; the 20-year JSON hash `92b693c121b4a353` is the same.
Estimate vs the real derive (`reference.test.ts`, E7 block; measured / low / point / high, ms): 20 y none 396 / 321 / 536 / 3383; 10 y Sun+Moon 425 / 192 / 320 / 2025; 20 y five answers + wrong weekday (search runs) 448 / 332 / 553 / 3624; 20 y three schools 1759 / 580 / 966 / 4459; 5 y pillar answer 41 / 32 / 53 / 946. All inside [low, high] on two runs; the test holds them to a factor 3.

## Deviations to know
- R3's `units.test.ts` (one `toEqual`, one `UnitCounts.parse`) and `reference.test.ts` (hard-stage bars) now strip the extra fields with `baseUnitsOf`, because `countUnits` returns them and `UnitCounts` is a strict Zod object. Same assertions on the same numbers.
- The point counts the cheap questions (at `ANSWERED_HULL_SHARE` 0.3 after a pruning answer); the dear questions and the contradiction search (only with 2+ pruning answers: the first answer's walks are cached) widen the high end alone. So 20 y with no answers is `run`, not `auto`.
- Constants (`QUESTION_WALKS`, fixed 农历/起运 terms) are one machine's, in benchmark units; `startup_ms` is 0 in the test (warm). A cold worker pays more: Z3.

## Contract changes needed (optional, additive)
`types.ts` `UnitCounts`: add `question_segments: z.int().min(0).optional()`, `question_share: z.number().min(0).max(1).optional()`, `question_sun_days: z.int().min(0).optional()`, `question_angle_solves: z.int().min(0).optional()`, `search_factor: z.number().min(0).optional()`; then `estimate` may stop stripping. Wording: section 3 `derive(input, hooks?, options?)`, `evaluateHard(..., cache?)`, `KernelCache`; section 7.3 formula; section 15 item 11 is done.

## Left for others
- The stopgap `budget.ts` is now far too careful (a 20-year case with 2+ variants drops four pillar questions that cost about 50 ms each). Changing it changes results, and `budget.test.ts` pins it: the orchestrator's call.
- Not done: ASC/MC/Moon from half the calls (even signs direct, odd signs as the gaps); it would save about 0.7 s when the bound cannot skip them.
- B2 (browser parity) not run here; it runs the same code.
