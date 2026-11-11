# MRE E1b status: zodiac_animal follows the 农历 year (MRE.1)

Date: 2026-11-12. Brief E1b (W4), a patch to E1 (`docs/handoffs/mre-contracts.md` section 15 item 1). SPEC.md, README.md, `types.ts`, `api.ts` untouched. No ADR.

## What changed (`packages/core/src/rectify/predicates/`)

- `evaluate.ts`: the `zodiac_animal` case walks the K2a segmenter with the case school's conventions but `year_divide: 'lunar_new_year'`, for this predicate only. The 生肖 is the branch of the 农历 year (正月初一 to the next 正月初一) on the clock the day reads (civil clock, or 真太阳时 when the school asks), whatever the school's 年柱 divide. `walk()` takes an optional school; every other kind still passes `ctx.school`. Margin (days, unchanged) and the inert reasons (`no_place` under 真太阳时 with no place) are untouched. `pillar_equals` on the year pillar keeps the school's divide.
- `predicates.test.ts` (102 tests, was 99): the per-school 生肖 test now holds the kernel to the 农历-year animal for common, new_year and solar (truth: `referencePillars` with the divide forced to 农历, from `lunar-typescript`); a 1988 case between 立春 (4 Feb) and 正月初一 (17 Feb): common school gets Rabbit (not Dragon) up to 16 Feb 23:59:59 and Dragon from 17 Feb 00:00, while the year pillar stays 戊辰; golden people (`goldenPeople(240)`, `zodiac_gap` true, at least 3 of them) have their true instant in `evaluateHard` of their own `zodiac_animal` fact under common and new_year.

## Checks

Biome clean on `packages/core/src/rectify/predicates`; `@seshatlas/core` typecheck clean; predicates, engine, conflicts and testing tests green; `check-no-randomness` ok.

## For other briefs

- The `zodiac_animal` question text in `packs/methods/rectification-default/questions.yaml` already says "Chinese zodiac animal of the birth year"; I did not edit it (not mine). A help line there could say 农历 year (正月初一) if the pack owner wants it.

## Contract changes needed

None to code. Wording only: section 3 / `zodiacIntervals` doc ("the branch of the 年柱 of the school") describes K2a's helper, which is unchanged; E1 now calls it with the 农历 divide.

## Deferred / not checked

- Browser engines run this only in B1/B2.
