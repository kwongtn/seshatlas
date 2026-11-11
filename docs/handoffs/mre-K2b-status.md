# MRE K2b status: calendar helpers (MRE.0)

Date: 2026-11-12. Brief K2b of `docs/handoffs/mre-contracts.md` section 10. Kernel rules: [ADR-0102](../adr/0102-mre-kernels.md). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists (`packages/core/src/rectify/calendar/`)

| File | What |
|---|---|
| `lunar-date.ts` | `lunarDateIntervals`: the local civil days with a given 农历 month/day (`leap` true = only 闰月, false = only ordinary, absent = either; `year` = 农历 year number), mapped through the offset segments, widened by `marginDays`, clipped to `range`. One `LunarMonth.fromYm` + Julian-day lookup per lunar year and month, never one per day |
| `yun-age.ts` | `yunAgeIntervals`: a printed 起运 age to birth instants, reading `Yun` exactly: direction from the year stem and gender, distance to the next/previous 节, sect 2 = whole wall minutes (12 min = 1 起运 day), sect 1 = day count + 时辰 count (23:00 counts with 亥; steps of 10 起运 days) |
| `index.ts` | the two exports |
| `*.test.ts` | 15 tests, 3 s |

## Decisions

- Segments are grouped by month pillar; the 节 are the group edges. A group cut by the range or by a gap gets its 节 from the library (`getPrevJie`/`getNextJie`), so a cut edge loses nothing and nothing is widened.
- Margin: sect 2 includes the cells of the ages within `floor(marginYunDays)` 起运 days (12 min each); sect 1 includes the 10-day steps whose printed age is within the margin. So a margin under 10 changes nothing in sect 1, and a day the library cannot print (14 with sect 1) gives an empty set until the margin reaches a step.
- The direction uses `segment.year`. **shortcut:** a school with `year_divide: lunar_new_year` flips it between 立春 and the new year, while the library (and so `baziFacts`) always uses the 立春 year: E1 should hand 起运 the segments of a `lichun` school.
- Contract wording: the yun helper also needs `lunar-typescript` (edges of the range), as the lunar one does; no other import.

## Numbers (Node 24, one machine)

- `yunAgeIntervals` against `Yun`: 500 seeded births per sect, both genders, 1901-2029. Every piece is checked at its first and last second and one second outside; also segments cut every 7 days, a cut month and a hole. 0 mismatches. Mutating the borrow rule or the cell edge by one is caught.
- `lunarDateIntervals`: 2,000 seeded dates (leap months included, 4 fixed zones), 24 day-by-day membership runs over 9,600 seeded instants in fixed and stepped (fold/gap) zones, leap/year/margin/clip cases. 0 mismatches.
- Cost: 131 years of one 农历 date 45 ms; 20 years of 13-per-day segments (95,000) for 起运 about 120 ms, mostly sorting the per-direction pieces. E2b should call it per chunk of segments (the contract chunk rule), not once for 130 years.

## Contract changes needed

None to `types.ts` or `api.ts`.

## Deferred / not checked

- The K2a segmenter is not in yet: the tests build their segments from the library's month pillars. The first E1 test with `pillarSegments` output is the real integration check (7 or 8 cases of the same shape as `check()` in `yun-age.test.ts` would do).
- Browser engines run these files only in B1's battery (no `node:`, no clock, no `Intl`).
