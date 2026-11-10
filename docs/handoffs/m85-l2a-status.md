# M8.5 L2a status: the 八字 flow provider

Status: DONE (2026-11-10). Plan: `docs/ideas/m8-5-learners-section.md` (5.2, 5.3, 6.3, 10, 11 row L2, 12). ADR: [0090](../adr/0090-bazi-flow-provider.md).
Owner of the files below: the L2a agent. `SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md`, every schema and every pack file were NOT touched; no `relations.yaml`
and no `slices.yaml` exists (their SPEC touch points are not authorised). No web or server change.

## What exists

- `packages/core/src/providers/bazi-flow.ts`: `baziFlow(chart, at, opts)`. Pure (no clock, no randomness), at most 64 instants. Exported from the core entry through
  `providers/index.ts`: `baziFlow`, `MAX_BAZI_FLOW_INSTANTS`, types `BaziFlow`, `BaziFlowItem`, `BaziFlowDaYun`, `FlowPillar`, `BaziFlowChart`, `BaziFlowOptions`.
- `packages/core/src/providers/bazi.ts`: `export` added to six existing declarations (`cycleName`, `tablesOf`, `Tables`, `pillar`, `calendar`, `wallOfMs`). `baziFacts`,
  its payload type and cache key are byte-identical (the existing bazi tests pass untouched).
- `packages/core/src/providers/bazi-flow.test.ts`: 52 tests, about 7 s.

## Call shape

```ts
baziFlow(
  chart: { tz: string; birth: EntityBirth | null; gender: 'female' | 'male' | 'other' | null },  // tz = ProviderInput.tz, the chart's zone
  at: string[],                                // RFC 3339 with an offset, 0..64, any order (results come back in the same order)
  opts: ProviderOptions & { as_of_tz?: string } // the same options and pack data as baziFacts; `as_of` is ignored
): BaziFlow
```

`as_of_tz` (IANA) is the zone the instants are read on: the civil clock of the 流日 and 流时. Default `chart.tz`, which is exactly what `baziFacts` does. With
`bazi_true_solar_time` on, the 流日/流时 read the solar clock of the birth longitude and `as_of_tz` does not change them (ADR-0090). It never changes the natal part,
the 流年, 流月, 大运 or 小运. The caller in the lab passes the viewer's zone.

## The exact shape

```ts
type BaziFlow = {
  library: { name: 'lunar-typescript'; version: string };
  options: BaziOptions & { gender_other_as: 'female' | 'male' | null; as_of_tz: string };  // BaziOptions as in baziFacts; as_of_tz is the zone used
  birth: {
    local: string; tz: string; approximate_time: boolean;                  // as in baziFacts (local is the 12:00 reading for time_known 'none')
    true_solar_shift_seconds?: number;                                      // natal, only with 真太阳时 and a known time
    time_known: 'exact' | 'approximate' | 'none';                           // 'none' = date_only or unknown
    time_assumed?: '12:00:00';                                              // only with 'none'
    pillars_vary_within_date?: ('year' | 'month' | 'day')[];                // only with 'none': which natal pillars depend on the missing time
  };
  gender_used: 'female' | 'male';
  pillars: { year: BaziPillar; month: BaziPillar; day: BaziPillar; hour: BaziPillar | null };  // hour null without a birth time
  day_master: { stem: string; element: Element; yin_yang: '阳' | '阴' };
  da_yun: { forward: boolean; start: {years; months; days; hours}; start_date: string; start_age: number; cycles: BaziCycle[]; approximate: boolean };  // baziFacts' list
  items: BaziFlowItem[];                                                    // one per instant, same order as `at`
  chart_data?: BaziChartDataUsed;                                           // only with a pack, as in baziFacts
};

type BaziFlowItem = {
  at: string;                         // the instant as given
  clock: string;                      // civil clock of the read zone, 'YYYY-MM-DDTHH:mm:ss'
  true_solar_clock?: string;          // only with 真太阳时: the clock the 流日/流时 read
  true_solar_shift_seconds?: number;  //   (true_solar_clock minus clock)
  da_yun: BaziFlowDaYun;
  xiao_yun: (FlowPillar & { age: number }) | null;   // null: no birth time, or before the birth year
  liu_nian: FlowPillar & { year: number; age: number; da_yun_index: number | null };  // year, ganzhi, ten_god_stem, age, da_yun_index = baziFacts' liu_nian
  liu_yue: FlowPillar;
  liu_ri: FlowPillar;
  liu_shi: FlowPillar;
};

type FlowPillar = BaziPillar & { from: string; to: string };
// BaziPillar (unchanged): stem, branch, ganzhi, stem_element, branch_element, hidden_stems[], ten_god_stem, ten_gods_hidden[],
//                         nayin? and twelve_stage? (only with show_nayin / show_twelve_stages)

type BaziFlowDaYun =
  | (BaziCycle & { index: number; forward: boolean; from: string; to: string })   // BaziCycle: ganzhi, ten_god_stem, start_age, end_age, start_year, end_year
  | { index: null; phase: 'before_first' | 'after_last'; from: string | null; to: string | null };  // null end = unbounded
```

- **Spans** are half-open: `from <= instant < to`, RFC 3339 with the offset of the read zone at that moment. Two items in the same unit carry identical `from`/`to`; the next unit
  starts exactly at the previous `to` (tested for ~11,000 consecutive instants). A client picks the next unit by asking for `instant = to`.
- `da_yun.index` is the index into `da_yun.cycles` and equals `baziFacts(...).liu_nian.da_yun_index`. The 大运 span is a run of whole 流年 spans (the library counts cycles in years).
- A 流年 `year` is the 立春-based year number; `age` is `baziFacts`' 虚岁 (it can be 0 or negative before the birth year; no instant is refused for being before the birth).
- Errors are `ChartError` with a `code`: `BIRTH_REQUIRED`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`, `LONGITUDE_REQUIRED`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` (the person, as `baziFacts`);
  `OPTION_INVALID` (more than 64 instants, a non-string or malformed instant, an unknown zone); `DATE_OUT_OF_RANGE` (the dropped days of October 1582, years outside 1 to 9999 minus a margin).
  A date-only or unknown birth time is NOT an error here (it is for `baziFacts`): see `birth.time_known: 'none'`.
- For the route (L1): validate the body with zod in `packages/core/src/api`, map `ChartError.code` to the same typed error the chart routes use, take the options like `chartSource(app, uid)` does, keep POST
  and `no-store`. Nothing in `baziFlow` reads settings.

## Decisions I had to take (details in ADR-0090)

1. **八字 has no 正月初一 year**; the flow turns the year at 立春 only (exact, or by the day with `jie_boundary: day`), as `baziFacts` does. Tested that 正月初一 changes nothing.
2. **大运 span = whole 流年 spans** (`baziFacts` and the library count cycles by year), not the 起运 anniversary. The 起运 date is `da_yun.start_date`.
3. **No birth time** works (plan 5.3) although `baziFacts` refuses it: noon reading, flagged, hour pillar and 小运 withheld, and a list of which pillars depend on the time.
4. **真太阳时** applies to the as-of 流日/流时 with the birth longitude, from the longitude's own mean solar time (a bug found while writing: the read zone's civil clock as reference put the date a day off for a far zone).
5. **小运** is counted from the natal 时柱 the chart shows, plus or minus the 虚岁, forward with the 大运. It is the library's rule (identical to `getXiaoYun` for a birth on the UTC+8 clock, tested) but with the shown 时柱 instead of the UTC+8 reading's. It is offered at every age, as the library does.
6. `as_of_tz` is a field of the flow options (`BaziFlowOptions`), not of the shared `ProviderOptions`, so `types.ts` stays untouched; L3a can add its own for 紫微.

## Verified

- `corepack pnpm exec vitest run packages/core/src/providers/bazi-flow.test.ts`: 52 passed. root `corepack pnpm check` was green (315 test files, 5,519 tests passed, 4 skipped) after the 真太阳时 fix; the last commit (zone checks) changed 9 lines and was verified by the focused tests, Biome and the core typecheck only.
- The differential covers 2,100 instants and ten people (see ADR-0090); edges are probed one second inside and outside against `baziFacts`; a deliberate breakage of the implementation (the day key ignoring `late_zi_next_day`) made seven tests fail.
- `scripts/check-no-randomness.mjs` passes; Biome clean on the four paths; `corepack pnpm --filter @seshatlas/core typecheck` clean.

## Not verified

- No almanac or second source for the library's 节 moments (they are within two minutes of the Sun's longitude in the test, 14 seconds for 立春 2024); the spans are exact "as the library knows them".
- Zones whose clock repeats a stretch that contains a 时辰 or day edge (the search assumes monotone edges); not found in New York, London, Shanghai, Kuala Lumpur, but no zone sweep was run.
- Dates before 1900 (zone offsets rounded to the minute by `time.ts`) and before 1582-10-15 (Julian dates in the library, proleptic Gregorian clock): only the dropped days are refused; nothing else was checked.
- The speed figures (10 to 40 ms for 64 instants, about 1 ms for one) were measured once on the development Mac, not under server load.
- The 小运 in tradition: whether to show it after 起运 is a reading question; the flow offers it, the lab may hide it.
- No browser, no route and no UI exists for this; nothing was run through them.

## Open questions

1. Should `baziFacts` also stop refusing a birth without a time (so the natal chart and the flow agree), or stay as ADR-0026 says? The flow does not wait for the answer.
2. Should the lab show the 大运 change on the 起运 anniversary (the exact 交运 date) instead of the library's year-based change? It would differ from `baziFacts`' `da_yun_index`.
3. `ziwei` reads its as-of 时辰 on the civil clock without 真太阳时; the flow applies it. L3a should decide which way 紫微 goes.

> Update (2026-11-10): the solar-clock statements above are superseded by ADR-0098 (as-of 流日/流时 read the civil clock of `as_of_tz`; the items no longer carry `true_solar_clock` or `true_solar_shift_seconds`).
