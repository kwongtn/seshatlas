# MRE Z3b status: finish and verify Z3 (MRE)

Done 2026-11-12. Z3 died twice on API 502; its uncommitted tree was read, judged, rerun and finished. Commits: `perf(core): MRE estimate retuned to measured numbers (MRE Z3)` (09095c7) and `docs: MRE measured numbers (MRE Z3)`. No ADR. `types.ts`, `api.ts`, SPEC.md, README.md, TRYING-IT-OUT.md untouched. The summary, findings and the owner pilot are in [mre-Z3-status.md](mre-Z3-status.md); every table is in [mre-Z3-numbers.md](mre-Z3-numbers.md).

## What was judged
- `estimate/` (4 files): correct and kept. The retune is backed by measurement (the soft unit differs 20 to 1,100 angle solves by technique, so one factor of 50 was 0.3x to 20x off), core tests (estimate folder, 49) and the server derive test pass, Biome and `@seshatlas/core` typecheck clean. Rerun: the weights are inside 2x of the new measurements except two cheap cells, so no second retune.
- `e2e/harness/mre-z3/`: correct; Biome and `@seshatlas/e2e` typecheck clean; no random source (the P1 guard is green).
- The status file had three placeholders (e2e, parity, a "legacy failure"); filled from today's runs. The numbers file lacked section 5 and the pilot; written.

## Numbers (Apple M5, load 2 to 12 from other agents, so say so)
- Hard phase, first derive, Node / Chromium / WebKit: 20 y no answers 557 / 460 / 445 ms; 60 y 1512 / 1062 / 996; with sun + moon + ascendant 1064 / 921 / 827 and 3476 / 3165 / 2713. Pass 1 (Z3) agrees within 7% in Node, a third in the browsers.
- R3 bars: 20 of 20 reference cases inside `[low, high]`, 5 of 5 whole-derive cases inside. On 16 whole-derive cases: 0 of 96 above `high`; every miss too high; 3x line crossed only by year-pillar cases (0.25 to 0.33 of low).
- e2e (109 MRE tests per engine, 3 passes): Chromium 108 / 103 / 106 passed; WebKit 93 / 74 / 95 passed, 0 failed in the quietest pass. B1 and B2 parity batteries: no failure in six runs. Firefox: NOT RUN (`Could not find profile folder`, tried once more with a fresh HOME).

## Findings
1. All e2e failures: the run panel waits for a press (estimate `high` over 1000 ms because the cold benchmark is slow under load) and the specs do not press. T1 and T2 specs should call `pressRunIfAsked`. Not edited here (not Z3b's paths).
2. `ANSWERED_HULL_SHARE` makes the estimate 2 to 4x too high after a pruning answer (E7's constant, unchanged).
3. No screen starts the soft stage; the pilot is hard-fact only.

## Contract changes needed
None. Wording only, in contract 7.3: `soft_units` = sum of `SOFT_KIND_UNITS[kind]` x events x listed windows; `charts` = min(`max_charts`, `CHARTS_PER_WINDOW` x listed windows).

## Not checked
Firefox, a real phone, the Docker image smoke, screen readers; the soft estimate for event categories other than marriage; the e2e outside `mre-*` specs.
