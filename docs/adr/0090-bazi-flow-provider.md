# ADR-0090: The 八字 flow provider (`baziFlow`, M8.5 L2a)

Status: accepted, 2026-11-10. Slice L2a of the Learners' section ([plan](../ideas/m8-5-learners-section.md), sections 5.2, 5.3, 6.3, 10, 11 row L2,
12). It builds on [ADR-0046](0046-m6-chart-providers.md) (the 八字 conventions) and [ADR-0052](0052-chart-data-packs-and-schools.md) (schools and tables). `SPEC.md`
and `README.md` were not touched. No schema, no pack file and no `relations.yaml` was added: the SPEC touch points for new chart-data pack files are
not authorised yet. Handoff with the exact shape: [m85-l2a-status](../handoffs/m85-l2a-status.md).

## What was built

`packages/core/src/providers/bazi-flow.ts` exports `baziFlow(chart, at, opts)`, a pure function (no clock, no randomness, no I/O) that returns, for up
to 64 instants (`MAX_BAZI_FLOW_INSTANTS`) of a person's birth, the 八字 layers at each instant:

- the **大运** cycle that holds it (index, 干支, 十神, start and end age and year, direction) or the open stretch before the first and after the last;
- the **小运** (counted from the natal 时柱; withheld without a birth time and before the birth year);
- the **流年, 流月, 流日, 流时** pillars, each with 十神 of the stem and of the hidden stems (the same `pillar()` that builds the natal pillars) and 纳音 and
  十二长生 when the person's options show them;
- for every layer a half-open span `from <= instant < to` (RFC 3339, written in the zone the instant is read on), so a client never does calendar
  arithmetic. The head of the result is `baziFacts`' natal part (pillars, day master, 大运 list, options, `chart_data`), so one call is enough for a strip.

It is additive. `baziFacts`, its payload type, its cache key, stored snapshots and every JSON schema are unchanged. `bazi.ts` only gained `export` on six
existing declarations (`cycleName`, `tablesOf`, `Tables`, `pillar`, `calendar`, `wallOfMs`). The route is slice L1; the UI is L6.

`as_of_tz` (an optional field of the options, default the chart's own zone, i.e. exactly what `baziFacts` does today) is the zone on which the instants
are read. It changes the civil clock of the 流日 and 流时 and nothing else (see "真太阳时").

## Conventions (all from the person's options and school; nothing is hardcoded)

| Layer | Identity at an instant | Span ends |
|---|---|---|
| 流年 | the absolute instant against 立春, on the UTC+8 clock the library computes 节气 on; `jie_boundary: day` turns the year from 0:00 of the 立春 day | the next 立春 (or 0:00 of its day) |
| 流月 | the same instant against the 节 | the next 节 (or 0:00 of its day) |
| 流日 | the read clock's date; `late_zi_next_day` makes 23:00 start the next day | 00:00, or 23:00 with `late_zi_next_day` |
| 流时 | the 时辰 of the read clock; the 23:00 hour has the next day's stem either way, as in `baziFacts` | the odd hours (23:00, 01:00, ..., 21:00); the 子 hour is one span, 23:00 to 01:00 |
| 大运 | the cycle whose `start_year .. end_year` holds the 流年 number, exactly as `baziFacts` finds `liu_nian.da_yun_index` | the 立春 of `start_year`, and of `end_year + 1` |
| 小运 | natal 时柱 plus or minus the 虚岁 (`liu_nian.age`), forward when the 大运 run forward | the same as the 流年 |

- **八字 has no 正月初一 year.** `baziFacts` turns the year only at 立春 (exact, or by the day with `jie_boundary: day`); there is no option for a 正月初一
  year pillar, and none was added (it would change `baziFacts`). The tests show that 正月初一 changes nothing, in either setting.
- **大运 changes with the 流年, not on the 起运 anniversary.** `lunar-typescript` counts a cycle in whole years (`getStartYear`, `getEndYear`), and
  `baziFacts` finds the current cycle by the 流年 number. The flow item must equal `baziFacts` at the same instant, so the cycle's span is a run of whole
  流年 spans. The exact 起运 date stays where it was (`da_yun.start_date`, `da_yun.start`). A reading by the anniversary would be a different convention
  (open question 2 in the handoff).
- **No birth time** (`date_only` or `unknown`): `baziFacts` refuses these ([ADR-0026](0026-mirror-entity-charts-birth-time-known.md)). The flow follows the plan's table 5.3 instead: the pillars are read at
  12:00 on the birth date, `birth.time_known` is `none` with `time_assumed: "12:00:00"`, the hour pillar is `null`, the 小运 is `null`, `da_yun.approximate` is
  true, and `birth.pillars_vary_within_date` lists which of the year, month and day pillars differ between 00:00:00 and 23:59:59 of the date (a 节 day, or the
  23:00 hour under `late_zi_next_day`). No gender is still `GENDER_REQUIRED` or `GENDER_UNSUPPORTED`; no birth is `BIRTH_REQUIRED`; never a guess.
- **Errors reuse `ChartError` codes**: those of `baziFacts` for the person, `OPTION_INVALID` (more than 64 instants, an instant that is not an RFC 3339
  timestamp with an offset, an unknown zone), `DATE_OUT_OF_RANGE` (the days dropped in October 1582, the years the library cannot read: it reads 1 to 9999,
  and the flow keeps two days of margin).

## 真太阳时

With `bazi_true_solar_time` the 流日 and 流时 read the apparent solar clock of the **birth longitude**, shifted at each instant (the same Sun hour angle as the
natal chart). That clock does not depend on the zone the instant is read on, so `as_of_tz` does not change the layers then. The shift is taken from the longitude's
own mean solar time and not from the read zone's civil clock: with the civil clock as reference (what `baziFacts` does for a birth in its own zone) a read zone
far from the longitude put the date a day off. For an ordinary birth zone the seconds are the same as `baziFacts`' (the differential test holds for the three
真太阳时 people). The 节 stay absolute (the year and month do not move). `ziwei` reads its as-of clock without 真太阳时 today; whether that should change is for L3a.

## 流分 and 流秒 for 八字 (plan 5.4)

八字 stops at the hour pillar in v1. `baziFlow` has no layer below 流时 and no sub-hour pillar; its finest span is the 时辰, and that span (`from`, `to`) is
what a client needs for any slice rule: the 紫微 mapping of 5.4 works from the 时辰 edges, and a 八字 sub-hour rule, if a pack ever carries one (`slices.yaml`
is not created here), would also start from them. The reasons are the plan's: nothing in 八字 reads below the hour pillar, and a relations lab would fire twelve
times as often against nothing to compare with. The 八字 granularity selector therefore ends at 时辰, with a plain line saying why. A 流分 or 流秒 on screen is
an extension by analogy with no classical source; it is never computed or implied here.

## How the edges are found

A `Lunar` costs about half a millisecond in `lunar-typescript`, so no search runs over it. The year and month edges come from the library's own 节 table
(`getPrevJie`, `getNextJie`, and the 立春 of the Gregorian years around the instant, memoised per year). The day and hour edges are found by a bounded search
(galloping, then bisection to the second) over a cheap key: the Julian day of the read clock, with the 子 hour joined to its next-day neighbour. Items inside an
already-computed span reuse it. A call with 64 instants takes 10 to 40 ms on the development Mac; one instant about 1 ms (measured, not a promise).

## Tests (`bazi-flow.test.ts`, 52 tests)

- **Differential:** 2,100 deterministic instants over 1900-2100 (an arithmetic sequence, no randomness) for ten people: both genders, exact, approximate and date-only
  births, both 子时 conventions, 真太阳时 on and off, `jie_boundary` day and exact, 起运 by the 时辰 and by the minute, the pack schools `classic-names`, `day-boundary`
  and `precise-yun`, a gender read as female, and `as_of_tz` away from the chart zone. Each item equals `baziFacts` at the same instant (`liu_nian`, the current 大运,
  the head), and each layer equals the pillar of a person born at that instant. Every 15th item also probes its four spans one second inside and outside both edges
  against `baziFacts`.
- **Edges:** every 节 of 2000 and 2024 in both conventions and two zones (and against the Sun's longitude within two minutes); a 节 day before and after the 节 moment to the
  second; 立春 against 正月初一 (1984, 2024); 23:00 and 00:00 under both 子时 conventions; the 真太阳时 clock; `Asia/Kuala_Lumpur` on 1982-01-01 (the clock jumped from 23:30
  +07:30 to 00:00 +08:00); `Asia/Shanghai` 1986-91 (a 23-hour and a 25-hour day, a 1-hour and a 3-hour 时辰); the days dropped in October 1582 are refused.
- **Tiling:** about 11,000 consecutive instants (20-minute, 10-minute, 3-day and 30-day steps, through the DST changes of New York, Shanghai 1986 and Kuala Lumpur 1982): each
  layer's neighbours are the same span or touch exactly (no gap, no overlap) and the pillar changes exactly when the span does.
- **Schools:** a flattened diff of whole results shows that `classic-names` renames only 七杀 and 偏印, `with-nayin` only adds 纳音 and 十二长生, `late-zi-next-day` changes only the
  流日, `day-boundary` only the year and month layers, `precise-yun` only the 起运 and what follows from it.
- **`as_of_tz`:** the default is byte for byte the chart zone; another zone changes the 流日 and 流时 and not the natal chart, the year, the month, the 大运 or the 小运; every span
  holds its instant in any zone (including UTC+14, UTC-11 and UTC+12:45).
- **小运** against `lunar-typescript`'s `getXiaoYun` for a birth on the UTC+8 clock, both directions, 100 years; **determinism**, order independence, JSON purity; **hostile input**
  (65 instants, NaN, Infinity, non-strings, malformed timestamps, years 0 and 9999) as typed errors.

## Limits, said plainly

- The library's 节 moments are its own (about 14 seconds from the Sun's longitude for 立春 2024, within two minutes in the test); the spans are exact "as the library knows
  them", which is also how `baziFacts` charts.
- Before 1900 a zone's local mean time has seconds, and `time.ts` rounds offsets to the minute (a shortcut recorded there); the flow follows it.
- Before 1582-10-15 the library reads Julian dates and the clock is the proleptic Gregorian one `Intl` gives: the flow refuses only the dropped days themselves.
- The day and hour search assumes the clock never steps back across a 时辰 or day edge, that is, a repeated stretch never contains an edge in its interior. That holds for the DST
  changes of New York, London, Shanghai and Kuala Lumpur (tested). A zone that repeats a stretch with an odd hour or midnight inside it could make a span mis-tile; none is in the
  tests and none was searched for.
- 小运 counts from the 时柱 the chart shows. The library's `getXiaoYun` counts from the hour of the UTC+8 reading of the birth, which differs for a birth zone elsewhere
  (and with 真太阳时); for a birth on the UTC+8 clock they are identical (tested).

## Consequences

- L1 (route) can pass `{ tz, birth, gender }`, up to 64 instants and the person's options, and return the result as is. L6 (time stack) reads `from` and `to` for its units.
- Relations (合冲刑害) stay out until the SPEC touch point for `relations.yaml` is authorised. M7 amendment A9 (八字 `flow` rows) is not adopted; the flow items are the data it would draw.
- Nothing here writes interpretation (P2): pillars, 十神 names and numbers only. No new dependency.

> Superseded in part (2026-11-10): convention 4 (真太阳时 applied to the as-of 流日/流时) was replaced in ADR-0098: the as-of layers now read the civil clock of `as_of_tz`, and 真太阳时 stays natal-only, like 紫微.
