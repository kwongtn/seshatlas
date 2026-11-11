# MRE K2a status: pillar segmenter (MRE.0)

Date: 2026-11-12. Brief K2a of `docs/handoffs/mre-contracts.md` section 10, on K0's `interval/`. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched. No ADR (the brief names none); decisions below.
## What exists (`packages/core/src/rectify/pillars/`)

| Path | What |
|---|---|
| `segment.ts` | `pillarSegments({ range, segs, school, lon? })`: the pillars in force on [start, end), adjacent equal stretches merged, covering the range without gaps. 日柱/时柱 by closed form on the used clock (civil offset, or 真太阳时), 年柱/月柱 against the 12 节 (UTC+8, from `lunar-typescript`, cached per year) |
| `intervals.ts` | `pillarIntervals`, `hourBranchIntervals`, `zodiacIntervals`: union of matching segments, widened by the margin, clipped to the coverage of the segments (nothing outside the walk is returned) |
| `index.ts`, `pillars.fixtures.ts`, `*.test.ts` | barrel; fixtures (offset segments from `tzOffsetMinutes`, `referencePillars` = `baziFacts` call for call); 27 tests, green, about 41 s |

## Numbers (Node 24, one machine, warm cache)

- Civil clock, 20 years: 87,901 segments with 晚子时 (12 a day + 12 节 a year), 95,206 without (13 a day) in 6 to 22 ms (0.06 to 0.25 us per segment). R3's `pillar_segment_us` is far under the 5 us budget.
- 真太阳时, 20 years: about 0.8 s (9 us per segment: about 3 `HourAngle` calls per boundary, 3.2 us each). Exact to the second, so each boundary is guessed from a daily table and then fixed by two exact readings.
- Plan 3.3 reproduced EXACTLY from the segments (12 samples a day, 47,847 days): 年 732 (1,100), 月 822 (873), 日 797 (798), 时 9,569, 年+月 63 (98), 年+日 12 (19), 月+日 14 (16), 年+月+日 1 (3); 34,878 distinct sets, 14,104 on more than one day.
- Tests: every boundary of 1900-2030 on UTC+8 and the second before it equal the library, both 子时 conventions (0 mismatches, 620,000 boundaries each); a minute scan of a leap year; 7,000 seeded instants in 14 (place, school) cells equal `baziFacts`; 30 six-day windows and the days around every offset change per cell; ten years of 真太阳时 boundaries in two places against `trueSolarShiftSeconds`. Test cost: exhaustive 2 x 8 s, differential 14 s, minute scan 5 s, 真太阳时 4 s.

## Decisions

1. Only the 12 节 are boundaries (the 中气 change no pillar); R3's "24 per year" overstates by 12 a year (negligible next to 13 a day).
2. A boundary is the first whole second of the new pillar; a sub-second instant belongs to its second. Segment ends are exclusive.
3. `year_divide: lunar_new_year`: 年柱 is the 农历 year of the date on the used clock, changing at 0:00 of 正月初一 whatever the 子时 convention; 月柱 stays on the 节. Checked against `lunarOf(used).getYearInGanZhi()` (the lunar provider's reading). `baziFacts` has no such option.
4. 真太阳时 repeats `trueSolarShiftSeconds` (4 lines) instead of importing it: `providers/ziwei.ts` pulls in iztro, which must stay out of the worker bundle. It needs `lon`; a zone and a longitude that cannot be one place (apparent solar time more than about 20 minutes from UTC plus longitude) are a RangeError (`baziFacts` wraps by 24 h there).
5. Calendar: Gregorian after 1582 (years 1584 to 9997, the library's own); outside that a RangeError. The span is 1900-2030 anyway.
6. Margins: `pillarIntervals` takes days for every pillar (the signature), `hourBranchIntervals` minutes. `hour_branch 子` is one interval from 23:00 to 01:00 on the clock the school reads.

## For other briefs

- E2b: a 20-year 真太阳时 walk is 0.8 s, above the 100 ms checkpoint. Split the range by years, call per piece, concatenate (a seam may leave two equal neighbours; harmless). A case with no place has no `lon`: it must not be run with `true_solar_time` (RangeError) and takes `[ {from, to, offset_s: 28800} ]` as `segs` (section 4.2).
- B1: the files import `astronomy-engine` and `lunar-typescript` only (no `node:`, no `Intl`, no clock); the shared 干支 objects are frozen and compared by identity inside `segment.ts` only.

## Contract changes needed

None to `types.ts` or `api.ts`. Wording only: section 7.3 `UnitCounts.segments` could say 12 节 a year, not 24.

## Deferred / not checked

The browser engines run these files only in B1's battery. Not tested: two offset changes inside one day (the fixture scan would miss them), years before 1583.
