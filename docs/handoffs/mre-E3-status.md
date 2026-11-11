# MRE E3 status: next question by information gain (MRE.1)

Done. Files in `packages/core/src/rectify/questions/`: `applies.ts` (`appliesNow`, `rangeKnown`, `answerCounts`), `probes.ts` (the answers each kind is probed with), `gain.ts` (`informationGain`), `measure.ts` (`Measure` of a set), `plan.ts` (the selector), the barrel and `questions.test.ts` (26 tests, 1 s). Imports `engine/{capabilities,range,variants}`, `predicates/`, `civil/`, `interval/`, `types.ts`. Biome, `guard`, `portability`, vitest green; `tsc` shows one error, in SO1's WIP `soft/techniques/techniques.test.ts`.

## Exports (barrel)
`selectNext({input, feasible, n})`, `settleList({input, feasible})`, `appliesNow(q, {settings, answers})` as in section 3, plus additive: **`planQuestions({input, feasible, n?}, hooks?)`** (async, both lists in ONE pass, `await hooks.checkpoint()` after every probe; `n` defaults to `limits.next_questions`), `informationGain(sizes, total)`, `QuestionArgs`. E2b should call `planQuestions`: calling `selectNext` and `settleList` evaluates every probe twice and cannot checkpoint.

## How it works (decisions the contract left open)
- Gain = `log2|F| - sum p_o log2|F_o|`, `|F|` the union over variants, `F_o` the union over variants of `F_v` intersect `evaluateHard(probe)` (margin 0, no precision), `p_o = |F_o| / sum |F_o|`. `gain_bits` is the raw gain, `rank = reliability x gain / effort`, both rounded to 9 decimals (`Math.log2` may differ in the last digit between engines). Ties: pack order.
- Probes: pillar 60 pairs, 时辰 12 single branches, weekday 7, 生肖 12, signs 12, clock 24 hours, `sun_state` its options, `date_between` one calendar year per year the feasible hull touches. **`lunar_date` and `yun_age`** cannot be a "12 months" or "11 year bins" cell with one value (the value needs a day / months and days), so the probe is the 15th of each month and 0 to 10 years 0 months 0 days. Such a cell is what a full answer keeps, so the gain is the gain of the question as asked (about 8.5 bits for a 农历 birthday), not of the bare month.
- A variant the answer cannot prune (`inertReason`: no place, polar Ascendant) keeps all its time in every cell; all variants inert hides the question. Variants differing only in gender with equal feasible sets are evaluated once (not for `yun_age`): halves the cost of the default unknown gender.
- Hidden: answered / skipped / unknown / declined (anything but `cleared`; a repeat question until `repeat` answers), `applies_when` false, a `requires` outside `input.capabilities`, best gain under `GAIN_EPSILON_BITS`, soft predicates in the hard list. Documents (category `documents`) only in `settle` (by `reliability x gain`, at most 10).
- **No effective range**: `feasible` is empty, so only `date_between` questions are proposed (gain 0, rank = `reliability / effort`, so cheapest first; `from` and `to_expected` zero) and date documents are `settle`. The web should use `low_input` there.
- Event questions: only if `settings.soft.enabled` and no hard non-document question clears epsilon (gain 0, rank 0, pack order), and only with a range and a non-empty feasible set.
- `Measure.days` counts local civil days on the clock of the first variant with feasible time; `windows` counts intervals of the union. `to_expected` is the p-weighted mean. E2b may export its own meter; `measure.ts` is not in the barrel.

## Numbers (default pack, Shanghai, no answers, whole range feasible, this laptop)
Selection costs the predicate calls: 1 year 0.4 s, 5 years 1.1 s, **20 years 4.6 s** (single variant and, after the gender merge, unknown gender; before it 10.3 s). Largest: `sun_state` 1.5 s, ASC 0.55 s, MC 0.38 s, pillars 0.3 s each (60 probes, each rebuilding the same pillar walk), Moon 0.28 s. After a few answers the hull shrinks and it is fast.

## For other briefs
- **E2b / R3:** the questions phase is not in R3's estimate. Add it, or run it only after the hard stage and the person's first answer; consider a walk cache in E1 (one `pillarSegments` per variant for all 60 probes would take pillars from 1.3 s to about 0.1 s).
- **U4/U6:** `from`/`to_expected` are numbers for "from about X to about Y"; `gain_bits` is the raw gain. P2: no words here.

## Contract changes needed
None to `types.ts` or `api.ts`. Wording: section 3 should list `planQuestions`, `informationGain`.

## Deferred / not checked
Engines other than Node (B2 runs the derive that calls this). The 70 N case is covered (ASC set aside); a tz gap or fold inside the hull is E1's.
