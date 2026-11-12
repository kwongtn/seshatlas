# MRE EF status: the auto level fires for small cases, the specs do not depend on it (MRE.2b, MRE.3)

Done 2026-11-12. Commits `perf(core): MRE warm benchmark so small cases run by themselves (MRE.2b EF)`, `perf(core): MRE benchmark keeps the question constants' unit, long warm-up (MRE.2b EF)`, `test(e2e): MRE specs press Run when asked (MRE.3 EF)`. No ADR. `types.ts`, `api.ts`, SPEC.md, README.md, `run.svelte.ts` untouched; no constant of `types.ts` or of `estimate/` (QUESTION_WALKS, ANSWERED_HULL_SHARE, SOFT_*, TRUE_SOLAR) changed.

## What changed
- `estimate/benchmark.ts` (server and browser worker call the same `runBenchmark`): per kernel one cold run, a discarded warm-up of half the kernel's share, then the median of three timed passes (interleaved across the kernels, so a busy spell lands on one pass of a kernel, not three; capped at two budgets, one pass is always taken). About 250 ms on this laptop (238 to 265), never more than the cap plus a run on a slow device (simulated at 6x: under 2.8 budgets). The pillar probe walks ten years: hot cost a segment is 0.04 us on two years, 0.05 on ten and twenty, and the question-phase constants were fitted at about 0.055, which two years does not reproduce.
- `estimate/estimate.ts`: the cheap questions the point does not expect (hull not shrunk) enter `high` at `HULL_REMAINDER_FACTOR` 1.5, not under the band (2.5): that cost is already a fitted upper edge. `estimate/phases.ts`: the dear questions (Sun, ASC, MC, Moon) are counted only when fewer than `next_questions` (5) cheap questions are asked, because the planner skips a dear question that cannot beat the 5th best rank (shortcut: assumes the cheap ones outrank it; true for the built-in pack, none scored in 105 narrow cases). Point formula and band unchanged.
- Tests: `benchmark.noise.test.ts` (virtual clock, stubbed kernels, seeded busy spell of 8 to 30 ms at 3 to 6x on 20 seeds: unit costs within 25% of quiet in 20 of 20, narrow case auto in 20 of 20; the previous `benchmark.ts` fails the same test, 10 to 11 of 20); `phases.test.ts` follows the new pricing (a `fewCheap` pack for the dear counts, new tests for five cheap questions and for the factor, the shape test uses 0.07 us). Core rectify 1052 tests, server rectify 151, web rectify 440 green before the last benchmark commit; estimate dir plus boundary green after it.
- e2e: `pressRunIfAsked` exported (optional label); called in `openCandidates`, the three meter polls of `mre-review`, the meter poll after reload in `mre-resume`, and `searched` of `mre-a11y` (it presses only when the wanted state is `done` or the default, never for `ready`/`running`; label by page language).

## Measurement: narrow cases, 20 real benchmarks (`harness`: one fresh process per benchmark)
72 cases = 3 months / 1 y / 2 y x one answer (year, day, hour, Sun, Moon, ASC) x one / 3 schools / 2 civil / 3 civil, one place (真太阳时 variants left out: they really take 0.5 to 1 s at 2 y). Share of benchmarks with `high_ms` under 1000, M5, load average 2 to 4 at the start:
| Code | auto | cases under 95% |
|---|---|---|
| before (old benchmark, counts, formula), 5 runs | 67.6 to 79.6% | 25 to 48 of 72 (every 2 y case with 3 variants: 0 of 20) |
| after, final code, load 3.7 | 98.6% (1420/1440) | 2 (2 y, Sun answer, 3 variants: 16 of 20) |
| after, factor 1.25 instead of 1.5 (3 runs, load 2 to 3; the first two with the earlier benchmark structure) | 96.2 / 99.9 / 100% | 0 |
In a busy window (load 5 to 6) before was 34.9% and after 79.7%; one benchmark in about 20 is a stalled process (startup 127 ms, pillar 3x) that no median fixes. Real first derive against `high_ms` on the same 72 (quiet, then load 9): never above, worst 0.78 to 0.88; over all 105 (with 真太阳时 and no answer) 2 of 105 are above `high` by under 3% (2 y, 3 schools with 真太阳时, `high` 780 to 970): that is TRUE_SOLAR_SOLVES_PER_SEGMENT, not touched. The reference bars (kernels, 20 cases) sit at 0.7 to 1.5 of the point, all inside; the E7 block holds the 3x bar.
Flake: in `vitest run src/rectify/estimate` the reference bar occasionally fails (benchmark taken while the other test files start, 3x inflated); paired runs with the old benchmark: new 6 of 6 passed, old 5 of 6.

## e2e, Chromium, all `mre-*.spec.ts` except `mre-soft` (109 tests, 5 workers, load 4 to 15)
- Code at the first commit: pass 1 109 passed; pass 2 108 passed, 1 failed (`mre-a11y` "two windows compared", en light 1280: `animationsDone` in the sweep hung 4 min under load 15; passes alone in 4.7 s; not a Run wait).
- Final code: pass 1 109 passed (3.5 min), pass 2 109 passed (4.4 min). Z3 had 1 to 6 failures per Chromium pass, all Run waits.

## Contract changes needed
None to `types.ts` / `api.ts`. Wording: 7.3 `runBenchmark` = cold run, discarded warm-up, median of three passes, about 250 ms, cap 400 ms; the high end = `band.high x point + 1.5 x (cheap questions not expected) + dear + search`, with the dear terms present only if fewer than 5 cheap questions are asked (section 15 item 11).

## Open
Trailer: the commits carry `Co-Authored-By: Claude Sonnet 5.5` (AGENT-RULES rule 4: the line the session's attribution gives), not the `Claude Code` line the brief and contract 11.13 name. Not run: Firefox, WebKit, a real phone.
