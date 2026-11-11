# MRE R3 status: estimator (MRE.2b)

Date: 2026-11-12. Brief R3 of `docs/handoffs/mre-contracts.md` section 10, contracts 7.3. Decisions below extend ADR-0107 (R2a writes it). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched. No ADR named by the brief.

## What exists (`packages/core/src/rectify/estimate/`)

| File | What |
|---|---|
| `units.ts` | `countUnits(a)` (the section 3 signature plus optional `listed_windows`), `estimateNotes(a)` (the notes of 7.3, same arguments), the shared unit formulas (`walkSegments` 95,445 for 20 y, `sunDayUnits`, `ascMcSolves`, `moonSolves`), `TRUE_SOLAR_SOLVES_PER_SEGMENT` |
| `benchmark.ts` | `runBenchmark({runner, now, budgetMs?, chart_ms?})`: sync, about 190 ms, `SOFT_UNIT_FACTOR` (50, a `shortcut:` for Z3), `DEFAULT_CHART_MS` (20) |
| `chart-benchmark.ts` | `measureChartMs({now, runs?})`: async, `ziweiFacts` on fixed fictional births, `iztro` imported on first use |
| `estimate.ts` | `estimate`, `levelOf` (exactly the constants: `<1000` auto, `>30000` confirm, bounds are `run`); `range_over_confirm` forces `confirm` (section 1, Q6) |
| tests | `units` 17, `estimate` 9, `benchmark` 5, `reference` 2 (the 20 reference cases) |

## Decisions the contract left open (R1, R2a, R2b, U0b must know)

- **`runBenchmark` is sync** (the signature), so the 紫微 chart is not in it: iztro is a lazy import and must stay out of a worker's first load. Call `measureChartMs` when a 紫微 technique is chosen and pass `chart_ms`. It sits in its own file so a bundle that never calls it drops `providers/ziwei.ts`.
- **Notes are separate**: `estimate({units, bench, notes})` takes them, `estimateNotes(sameArgs)` makes them. A caller does `estimate({ units: countUnits(c), bench, notes: estimateNotes(c) })`. Both throw `RectifyRangeError` like `variantsOf` and `effectiveRange`.
- **`days` is the civil days of the effective range** (the 26 h padding of `effectiveRange` removed), not multiplied by variants. A range of exactly 20 (60) calendar years is not flagged; one day more is.
- **No pillar answer, no walk**: `segments` is 0 unless an active answer requires `kernel.pillars` (phases a case does not need are skipped). If E2b walks pillars regardless, the estimate is low for cases with only sun or angle answers: Z3 checks.
- **真太阳时**: a walk costs about 190 civil segments, 3 ASC solves each (hour-angle readings). The walk stays in `segments`; the extra goes to `angle_solves` (3 per segment). The first try, weighting `segments` by 56, missed by 4x.
- **Moon** counts `days` solves (contract: `days/2`): a Moon edge costs about twice an ASC solve, so one `angle_solve_us` fits ASC, MC and Moon.
- `dawn_or_dusk` counts two day units; `light` and `dark` one. Sun and angle units are per place; the Moon has none.
- **`startup_ms`** = cold excess of the first kernel runs over steady state (14 ms here, 0 when something warmed them). The benchmark pays it itself, so a later derive in the same warm worker is estimated about `startup_ms` high; a fresh worker (server job) pays it.
- Soft stage: hard units are 0 (the windows are given). `soft_units` = chosen techniques x event answers x `listed_windows` (default `max_listed_windows`, worst case); `charts` = min(`max_charts`, windows) when a 紫微 technique is chosen; `charts_capped` only when `listed_windows` is given and over the cap.

## Numbers (Node 24, one machine, the benchmark in the test process)

Unit costs: pillar 0.06 us/segment, sun 60 to 90 us/unit, angle 3.7 us/solve, startup 14 ms. Reference table (20 cases, 20 to 250 ms each, 4 runs with `retry: 0`): measured/point between 0.5 and 1.6, one cold outlier 2.4; at least 18 of 20 inside `[low, high]` every run; always inside the factor 3. The test measures the kernel workload the units describe (the derive of E2b does not exist yet); Z3 repeats the bars on the real derive and cold. The reference test sets `startup_ms` to 0 (warm process) and says so.

## Contract changes needed

None to `types.ts` or `api.ts`. Optional: `export type EstimateNote = z.infer<typeof EstimateNote>;` (section 3 names the type; only the const exists). Wording for section 7.3: Moon `days`, 真太阳时 in `angle_solves`, `UnitCounts.days` unpadded, `runBenchmark` without chart.

## Deferred / not checked

Browser engines: B1's battery times the same kernels there; the 真太阳时 and Moon constants are measured on V8 only. `SOFT_UNIT_FACTOR` and `DEFAULT_CHART_MS` are guesses until Z3. X1 will see `performance.now` in the test files only.
