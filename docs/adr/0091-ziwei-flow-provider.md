# ADR-0091: The 紫微 flow provider, its unit lists and the 流分/流秒 mapping (M8.5 L3a)

Status: accepted, 2026-11-10. Slice L3a of the Learners' section ([plan](../ideas/m8-5-learners-section.md), sections 2 row 紫微, 5.2-5.4, 6.3, 10, 11 row L3 without the
pack file, 12). It mirrors [ADR-0090](0090-bazi-flow-provider.md) (the 八字 flow) and builds on [ADR-0046](0046-m6-chart-providers.md) and [ADR-0052](0052-chart-data-packs-and-schools.md).
`SPEC.md` and `README.md` were not touched. No schema, no `slices.yaml`, no validator, no loader and no pack file was added: the SPEC touch points for new chart-data pack
files are not authorised yet. Handoff with the exact shapes: [m85-l3a-status](../handoffs/m85-l3a-status.md).

## What was built

- `packages/core/src/providers/ziwei-flow.ts`
  - `ziweiFlow(chart, at, opts)`: async, at most 64 instants (`MAX_ZIWEI_FLOW_INSTANTS`). Per instant the six layers **大限, 小限, 流年, 流月, 流日, 流时** (`decadal`, `age`,
    `yearly`, `monthly`, `daily`, `hourly`: iztro's own names), each with the layer index, `heavenlyStem`/`earthlyBranch` (payload language) and `stem_key`/`branch_key`
    (zh-CN characters), `palaceNames[12]` and `palaceKeys[12]`, `mutagen[4]`, **`fly`** (the 飞化 landings), **typed `stars`** (流耀: `FlowStar`, not `unknown`), `nominalAge`
    for the 小限, and half-open `from`/`to` spans (RFC 3339 in the read zone). Items come back in the order of `at`.
  - `ziweiAxis(chart, spec, opts)`: the unit lists a scrubber needs, each unit with its own `from`/`to`, tiling its parent: the 大限 list (童限 years first, then the twelve 大限),
    小限 and 流年 of a 大限, 流月 of a lunar year (the 闰月 axis), 流日 of a lunar month, 时辰 of a day.
- `packages/core/src/learn/slices.ts`: `sliceAt`, `SliceRule`, `DEFAULT_SLICE_RULE`, `checkSliceRule`: the pure 流分/流秒 mapping (no iztro, no zone, no place).
- `packages/core/src/chartviz/ziwei.ts`: `flyingTransformations` now delegates to a new exported `flyingFromStem(payload, stem, palaceIndex)`. Same table logic, written once; the
  flow passes a layer stem instead of the palace's own. The chart pictures are unchanged (their tests pass untouched).

It is additive. `ziweiFacts`, its payload type, `ZIWEI_PAYLOAD_SHAPE`, cache keys, stored snapshots and every JSON schema are unchanged; `ziwei.ts` was not edited. The route is slice L1,
the UI slice L6. Nothing in `apps/web` imports these modules; `iztro` stays a lazy `import('iztro')` (the browser bundle stays free of it).

## Values from iztro, spans from a replica that is checked

Every value (index, 干支, role names, 四化, flowing stars, 虚岁) is what `iztro` 2.6.4 returns for `horoscope(date, timeIndex)`, called once per distinct cell, on an astrolabe built
exactly as `ziweiFacts` builds it (same options, same pack tables). The natal part (head, 飞化 star positions) is `ziweiFacts` itself, called once at the birth. So an item at an
instant **equals** `ziweiFacts(...).horoscope` at the same instant for the layers' index, name, 干支, palace names and keys, 四化, stars and 虚岁 (the differential test).

A horoscope call costs about nine milliseconds (the flowing stars), so spans cannot be found by calling it. They come from a replica of the part of iztro that decides when a layer
changes: the same `lunar-typescript` calls iztro makes (`FunctionalAstrolabe` `_getHoroscopeBySolarDate` and `lunar-lite`, read in `node_modules`, then RUN). iztro reads nothing finer
than a **cell**: a civil date and a 时辰 index 0 to 12. A layer's span is the maximal run of cells over which the layer as iztro reports it is unchanged, found by a gallop and a
bisection over cell numbers, then mapped to instants on the read clock by a bisection over seconds (so DST gaps and repeats are exact). The replica is checked against iztro on
every item (an index, a stem or a 虚岁 that disagrees throws a plain `Error`, never a wrong span) and in the tests one second either side of every edge.

## Conventions I had to decide

- **Spans are value runs.** A span ends when the layer iztro reports changes, so inside it the layer is constant (tested). Consequence: a calendar unit that repeats the value of its
  neighbour is not a separate span. 闰二月 (with the default `fix_leap`) has its first half equal to 二月 and its second half equal to 三月, so the item for 闰二月初五 has the span 二月初一 to
  闰二月十六. The **axis** lists the calendar units iztro's `monthlyList` lists (14 for 2023, 13 without `fix_leap`); an axis unit can be narrower than the span of the item inside it.
- **`as_of_tz`** is an optional field of the flow options, default the chart's zone = what `ziweiFacts` does. It changes the civil clock the instants are read on and nothing else.
- **No 真太阳时 on the as-of clock.** `ziweiFacts` reads its as-of 时辰 on the civil clock of the chart zone; the flow equals it, so it does the same. The 八字 flow applies 真太阳时
  (ADR-0090); the two now differ. `true_solar_time` still shifts the natal chart (the head). Open question 1.
- **The 子 hour.** iztro maps the late 子 cell (23:00-23:59) to the next day's early 子 cell (`late_zi_next_day`, the default) or to the same day's (`current`). With the default the
  子 hour is one span (23:00 to 01:00, one palace, one stem) and the 流日 turns at 23:00. With `late_zi_next_day: false` it is **two spans** (23:00-00:00 and 00:00-01:00, different
  palace and stem, because iztro reads day D and then day D+1), the 流日 turns at 00:00, and a day has 13 cells. `hourly.shichen` always gives the whole 时辰 (23:00 to 01:00) and the clock
  readings of its edges, for the slice mapping. The hourly axis has 12 units with the default and 13 without (early and late 子, same palace and stem).
- **A 大限 or 小限 that does not exist.** Before the birth's lunar year, and after the last year iztro lists (小限 after about 120, 大限 after 125), iztro returns index -1 (and a bare
  `jia`/`zi` stem). The flow returns `{ index: null, phase: 'before_birth' | 'after_last', from, to }` (a null end is unbounded) instead of those numbers.
- **童限** (ages before the first 大限, the rhyme 命二财三疾厄 ...) is a 大限 layer with iztro's name `童限`, one year long. The decadal axis lists those years first, so it has the
  twelve 大限 and, for a first 大限 at age 6, five 童限 units. (The plan said ten 大限; iztro lists twelve, one per palace.)
- **`fly`** is the M7 helper (`flyingFromStem`) applied to the **layer's stem** (the 流年 stem for the 流年, ...): where its four 四化 stars sit in the natal chart, `self` when it is the
  layer's own 命宫 palace. It is not the 宫干飞化 of the natal palace at the layer's index (for a 大限 they coincide). A star the chart lacks gives `palace: null`.
- **Wrong in the plan, found by running iztro: `horoscope()` ignores `fix_leap`.** The option is read when the chart is built; `horoscope()` always moves the 流月 at the 16th of a 闰月
  (`dateLeapAddition`). `monthlyList(year, false)` instead lists the 闰月 as one unit. The items follow `horoscope()` (so equal `ziweiFacts`), the axis follows `monthlyList` (13 units without
  `fix_leap`). A school that sets `fix_leap: false` therefore changes the natal chart and the axis, not the 流月 palaces.
- **`horoscope_divide: exact`** moves the 流年 stem/branch at 立春, read at the middle of the 时辰 (iztro reads the pillars at hour 2t-1, :30), and the 流月 干支 at each 节; the palaces of the
  流月, 流日, 流时 follow the 立春 year but the lunar month, so the 流月 palace and its 干支 change on different days. Item spans follow the values.
- **`age_divide: birthday` has a quirk the spans survive.** iztro compares the lunar month number with the birthday's and ignores `isLeap`, so in a year whose 闰月 has the birth month's
  number, the early days of that 闰月 read one year younger (34, 33, 34 in the test). The span search cuts at those days, so no span holds two ages (tested against `ziweiFacts`).
- **闰十二月 after the 15th** (years before about 1100) gives iztro no branch for the 流月; those cells are refused as `DATE_OUT_OF_RANGE`.
- **Years.** The instants must lie between 0001-01-03 and 9998-12-29 (two days of margin, as the 八字 flow); the dropped days of October 1582 are `DATE_OUT_OF_RANGE`; spans do not cross
  them. Before 1900 the zone offsets are rounded to the minute by `time.ts`; before 1582-10-15 the library reads Julian dates and the clock is proleptic Gregorian: not checked.
- **Errors** reuse `ChartError`: the codes of `ziweiFacts` for the person (`BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN` for a birth without a 时辰, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`,
  `LONGITUDE_REQUIRED`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`), `OPTION_INVALID` (more than 64 instants, a malformed instant, an unknown zone, a parent that does not exist in an axis,
  a bad slice rule or input), `DATE_OUT_OF_RANGE`. A birth without a 时辰 is never guessed.

## 流分 and 流秒 (plan 5.4): the mapping, and edge (a) settled by running iztro

`sliceAt(input, tables, rule = DEFAULT_SLICE_RULE)` returns one slice per layer of the rule (流分, then 流秒): ordinal, count, branch (子 + ordinal), stem, palace index, `palaceNames[12]`,
四化, and the half-open span as readings of the used clock. It takes the moment and the 时辰 start as **readings of one clock** (the civil clock, or the 真太阳时 clock when the caller
shifts it, so a shift moves the edges and nothing else), the 流时 palace index and stem from the flow item, and `tables` from the flow head (`slice_tables`: role names, 四化 per stem,
the natal 命宫). It takes **no place, latitude or sunrise**. `t` is the clock distance since the 时辰 began (23:00 for the 子 hour), so the widths are derived: slice `k` of a parent of
length `L` with `c` children is `[ceil(kL/c), ceil((k+1)L/c))` (10 minutes and 50 seconds with the defaults, any count from 2 to 24 tiles). The rule is an argument:
`{ layers: [{ id, count: 2..24 | 'palace_count', palace: { anchor: 'parent_index' | 'natal_ming', step: 1 | -1 }, stem: 'five_rats' | 'inherit_parent', classical, note }] }`; a rule whose
`classical` is false and that has no `note` is refused (`OPTION_INVALID`). `checkSliceRule` is a code guard for that argument, not a pack validator. Nothing is read from a file.

**Edge (a), run against iztro.** The plan said: under `current` the 流日 turns at 00:00, so inside 子时 H grows by 1 and the 流分 walk skips one palace; with `late_zi_next_day` it is
continuous. Run on six days of 2023-2025 under both conventions (`ziwei-slices.test.ts`):

- **Continuous with the default: right.** 23:59:59 and 00:00:00 are one 流时 (one palace, one stem) and the walk goes on by one palace (ordinal 5 to 6).
- **With `late_zi_next_day: false`: right only on an ordinary day.** The 子 hour is two 流时 spans with different palaces and stems. At 00:00 the 流时 palace jumps by the **流日 step**,
  and the 流分 walk by that step plus 1. On an ordinary lunar day the step is 1 (the plan's "skips one palace"; the twelve 流分 then visit 11 palaces, the first one twice and H+6 never).
  **But "H grows by 1" is not general:** from the last day of a 29-day month the step is 9 (so the walk jumps by 10), from the 30th it is 8 (jumps by 9), from 闰二月十五 to 十六 it is 2,
  from the last day of the lunar year 9. The plan's statement was a special case. The implementation takes H and the stem from the 流时 item at the instant, so it follows iztro whatever the step.
- `t` counts from 23:00 across midnight (ordinal 6 at 00:00), as the plan's table says. A rule that restarted the walk at each 流时 span would be a different rule; that is open question 3.

## Tests

- `ziwei-flow.test.ts` (39): the **differential**: 1,000 deterministic instants (an arithmetic sequence of 100 per person; never random) for ten people (both genders, five 命宫, `gender: other`,
  both 子时 conventions, 真太阳时 on, English and zh-TW, the pack schools default, zhongzhou, lichun-boundary and zi-same-day, `horoscope_divide`, `age_divide`, `fix_leap`, `as_of_tz` away from
  the chart zone, a 闰月 birth): every layer equals `ziweiFacts`; and for every 25th item every span edge is probed one second either side against `ziweiFacts`. 四化 of all ten stems
  against iztro and the pack table (also an edited pack table), 飞化 landings against a scan of the payload, the layer index arithmetic for all twelve palaces (时辰, days, months), the
  axes against iztro's `decadalList`, `yearlyList` and `monthlyList` (2023 with and without `fix_leap`, four more leap years), tiling of every list, the hourly axis under both conventions,
  schools and options (what each lists and nothing else), the birthday-mode quirk, tiling through the DST changes of New York (both ways) and Shanghai 1986, hostile input (65 instants,
  NaN, Infinity, malformed timestamps, bad zones, years 0 and 9999, October 1582), `BIRTH_TIME_UNKNOWN`, determinism and order independence.
- `ziwei-slices.test.ts` (19): edge (a) on six days under both conventions, the plan's boundary seconds and every 50-second edge of the 子 hour through the real flow, and the 时辰 level against
  iztro's `hourly`, `daily`, `monthly` and `yearly` for every day of 2023 (a 闰二月 year) under both conventions, and the shifted clock of 真太阳时 at the Kuala Lumpur longitude (the civil edge moves by the shift, one second either side).
- `slices.test.ts` (14): the plan's table written out again, 12 x 12 rows, all twelve 时辰, boundary seconds, ordinal 0 is the parent, tiling of every second, no place argument, a shifted clock,
  the rule as an argument (a missing note refused, closed vocabulary, swapping a rule changes only what it lists, any count from 2 to 24).

## Cost (measured once on the development Mac, not under server load)

One instant about 35 ms (the natal chart is most of it). 64 instants: about 0.1 s when they fall in 5 cells, 0.3 s in 64 distinct cells, 0.55 s over 64 years. `ziweiFacts` alone is about
16 ms warm. The decadal axis about 0.1 s, the monthly axis about 25 ms. iztro is async and lazy; keep it so.

## Limits, said plainly

- The replica is a second reading of iztro 2.6.4's rules. It is checked on every item and at the edges of a few hundred spans in the tests, not at every edge of every chart; a new iztro
  version must be run through the differential tests.
- The gallop assumes a layer does not return to its value inside a run, except for the `age_divide: birthday` quirk handled above; the DST repeat assumption is ADR-0090's.
- `fly` needs the 四化 table in the payload (always present now) and the natal chart's star keys.
- Nothing here writes interpretation (P2): names, indexes, 干支, 四化 mechanics and times. 流分 and 流秒 are an extension by analogy with no classical source; the UI shows the plain "not in
  common use" note (L6) and the rule's `note` key travels with every slice rule.

## Consequences

- L1 (route) can pass `{ tz, birth, gender }`, up to 64 instants and the person's options, and return the result as is; the axis lists are separate calls. L6 reads `from`/`to`.
- M7 amendments A7/A8 are not adopted; the items are the data they would draw (`fly`, typed `stars`, `nominalAge`).
- `slices.yaml` (a pack file for the rule) waits for the owner's SPEC edit; the `SliceRule` type is the shape such a file would take.
