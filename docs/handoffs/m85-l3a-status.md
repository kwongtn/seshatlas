# M8.5 L3a status: the 紫微 flow provider and the 流分/流秒 mapping

Status: DONE (2026-11-10). Plan: `docs/ideas/m8-5-learners-section.md` (2, 5.2-5.4, 6.3, 10, 11 row L3, 12). ADR: [0091](../adr/0091-ziwei-flow-provider.md).
Owner of the files below: the L3a agent. `SPEC.md`, `README.md`, `docs/IMPLEMENTATION.md`, every schema and every pack file were NOT touched; no `slices.yaml`, `relations.yaml`, schema,
validator or loader exists (their SPEC touch points are not authorised). No web or server change; nothing in `apps/web` imports these modules; `iztro` is still a lazy `import('iztro')`.
`ziweiFacts`, its payload, `ZIWEI_PAYLOAD_SHAPE`, cache keys and stored snapshots are byte-identical (`ziwei.ts` was not edited).

## What exists

- `packages/core/src/providers/ziwei-flow.ts`: `ziweiFlow(chart, at, opts)` (async, at most 64 instants) and `ziweiAxis(chart, spec, opts)` (the unit lists). Exported from the core entry through
  `providers/index.ts`: `ziweiFlow`, `ziweiAxis`, `MAX_ZIWEI_FLOW_INSTANTS`, types `ZiweiFlow`, `ZiweiFlowItem`, `ZiweiFlowLayer`, `ZiweiFlowOutside`, `ZiweiFlowChart`, `ZiweiFlowOptions`,
  `FlowStar` (+ `FlowStarType`, `FlowStarScope`), `FlowLayerName`, `ZiweiAxis`, `ZiweiAxisOf`, `ZiweiAxisSpec`, `DecadalUnit`, `AgeUnit`, `YearlyUnit`, `MonthlyUnit`, `DailyUnit`, `HourlyUnit`.
- `packages/core/src/learn/slices.ts`: `sliceAt`, `DEFAULT_SLICE_RULE`, `checkSliceRule`, `SLICE_SHI_SECONDS`, types `SliceRule`, `SliceLayerRule`, `SliceTables`, `SliceInput`, `Slice`.
  Exported through `learn/index.ts` (an additive block after L0's interpolation exports). Pure and isomorphic (no iztro).
- `packages/core/src/chartviz/ziwei.ts`: `flyingTransformations` now delegates to a new exported `flyingFromStem(payload, stem, palaceIndex)` (the same table logic, once). Not re-exported from `chartviz/index.ts`.
- Tests: `providers/ziwei-flow.test.ts` (39), `providers/ziwei-slices.test.ts` (19), `learn/slices.test.ts` (14): 72 tests. `ziwei-flow.test.ts` is slow (1,000 `ziweiFacts` comparisons): about 70 s alone, several minutes on a machine shared with other agents' test runs; the two iztro-heavy files set `vi.setConfig({ testTimeout: 300_000 })` for that reason.

## Call shapes

```ts
ziweiFlow(
  chart: { tz: string; birth: EntityBirth | null; gender: 'female' | 'male' | 'other' | null },  // tz = ProviderInput.tz, the chart's zone
  at: string[],                                   // RFC 3339 with an offset, 0..64, any order (results come back in the same order)
  opts: ProviderOptions & { as_of_tz?: string },  // the same options and pack data as ziweiFacts; `as_of` is ignored
): Promise<ZiweiFlow>

ziweiAxis<S extends ZiweiAxisSpec>(chart, spec: S, opts?): Promise<ZiweiAxisOf<S>>
type ZiweiAxisSpec =
  | { layer: 'decadal' }
  | { layer: 'age'; decadal: number }                  // decadal = ordinal in the decadal axis list (童限 years first, then the 大限)
  | { layer: 'yearly'; decadal: number }
  | { layer: 'monthly'; year: number }                 // a lunar year number
  | { layer: 'daily'; year: number; month: number; leap?: boolean }
  | { layer: 'hourly'; date: 'YYYY-MM-DD' }            // the day iztro reads: starts at 23:00 of the evening before with late_zi_next_day

sliceAt(input: SliceInput, tables: SliceTables, rule: SliceRule = DEFAULT_SLICE_RULE): Slice[]   // one slice per rule layer: 流分, then 流秒
```

`as_of_tz` (IANA, default `chart.tz` = what `ziweiFacts` does) is the zone the instants are read on. It changes the civil clock only; no 真太阳时 on the as-of clock (open question 1).

## The exact shape

```ts
type ZiweiFlow = {
  library: { name: 'iztro'; version: string };
  options: ZiweiOptions & { as_of_tz: string };            // as in the payload; as_of_tz is the zone used
  birth: ZiweiPayload['birth'];                            // as in ziweiFacts
  gender_used: 'female' | 'male';
  mutagen_table: { id: string | null; stems: Record<stem, [禄, 权, 科, 忌]> };   // zh-CN star keys, the table in force
  slice_tables: { roles: string[12]; mutagen: Record<stem, string[4]>; natal_ming: number };   // what sliceAt needs (names in the payload language)
  items: ZiweiFlowItem[];                                  // one per instant, same order as `at`
  chart_data?: ZiweiChartDataUsed;                         // only with a pack, as in ziweiFacts
};

type ZiweiFlowItem = {
  at: string;                  // the instant as given
  clock: string;               // civil clock of the read zone, 'YYYY-MM-DDTHH:mm:ss'
  lunarDate: string; solarDate: string;   // iztro's strings (the lunar date after the 子 hour convention)
  decadal: ZiweiFlowLayer | ZiweiFlowOutside;
  age: (ZiweiFlowLayer & { nominalAge: number }) | ZiweiFlowOutside;
  yearly: ZiweiFlowLayer; monthly: ZiweiFlowLayer; daily: ZiweiFlowLayer;
  hourly: ZiweiFlowLayer & {
    late_zi: boolean;          // the 23:00-23:59 cell
    shichen: { from: string; to: string; from_clock: string; to_clock: string };   // the whole 时辰 (23:00 to 01:00 for 子), instants and clock readings
  };
};

type ZiweiFlowLayer = {
  index: number;               // natal palace (0 = 寅 ... 11 = 丑) the layer's 命宫 falls in
  name: string;                // iztro's: 大限 | 童限 | 小限 | 流年 | 流月 | 流日 | 流时 (payload language)
  heavenlyStem: string; earthlyBranch: string;       // payload language
  stem_key: string; branch_key: string;              // zh-CN characters, any language
  palaceNames: string[12]; palaceKeys: string[12];   // the layer's roles by natal palace index (payload language / zh-CN keys)
  mutagen: string[4];          // the stem's 四化 stars, 禄 权 科 忌 (payload language)
  fly: { stem: string; fly: { kind: 'lu'|'quan'|'ke'|'ji'; star: string; palace: number | null; self: boolean }[] } | null;   // 飞化 of the LAYER stem (M7 helper)
  stars?: FlowStar[][];        // 12 arrays (by natal palace) of { name, type, scope, brightness?, mutagen? }; none for the 小限
  from: string; to: string;    // from <= instant < to, RFC 3339 in the read zone
};
type ZiweiFlowOutside = { index: null; phase: 'before_birth' | 'after_last'; from: string | null; to: string | null };   // a null end is unbounded
```

`FlowStarType` is `major | soft | tough | adjective | flower | helper | lucun | tianma`; `FlowStarScope` is `origin | decadal | yearly | monthly | daily | hourly`.

Axis units (all tile their parent: `units[i].to === units[i+1].from`):

```ts
DecadalUnit = { ordinal, kind: 'childhood' | 'decadal', age_range: [a, b], year_range: [lunarYear, lunarYear], index, stem_key, branch_key, from, to }
AgeUnit     = { ordinal, age, year, index, stem_key, branch_key, from, to }        // only ages the palaces list a 小限 for
YearlyUnit  = { ordinal, age, year, index, stem_key, branch_key, from, to }
MonthlyUnit = { ordinal, year, month, is_leap, part: 'normal' | 'first' | 'second', day_range: [d1, d2], index, stem_key, branch_key, from, to }   // iztro monthlyList(year, fix_leap)
DailyUnit   = { ordinal, day, solar_date, index, stem_key, branch_key, from, to }
HourlyUnit  = { ordinal, branch, late_zi, index, stem_key, branch_key, from, to }  // 12 units with late_zi_next_day, 13 without
```

`index`/`stem_key`/`branch_key` of an axis unit are the layer's value at the unit's first moment. Ask `ziweiFlow` at `from` for the full layer.

流分/流秒:

```ts
sliceAt({ clock, start, index, stem }, tables, rule?) -> [{ layer: 'liu_fen', ordinal, count, branch, stem, index, palaceNames[12], mutagen[4], from, to },
                                                          { layer: 'liu_miao', ... }]
// clock  = the moment as 'YYYY-MM-DDTHH:mm:ss' on the USED clock (civil; or civil + the 真太阳时 shift if the caller applies it)
// start  = item.hourly.shichen.from_clock   (shift it the same way)
// index, stem = item.hourly.index, item.hourly.stem_key   (of the item AT THE MOMENT)
// tables = flow.slice_tables
// from/to are readings of the used clock; subtract the shift to get civil time. A moment outside [start, start + 2 h) is OPTION_INVALID.
SliceRule = { layers: { id, count: 2..24 | 'palace_count', palace: { anchor: 'parent_index' | 'natal_ming', step: 1 | -1 }, stem: 'five_rats' | 'inherit_parent', classical: boolean, note?: string }[] }
```

A layer whose `classical` is false must carry `note` (a catalogue key for the "not in common use" text); a rule without it is refused. `DEFAULT_SLICE_RULE` carries `learn.slices.liu_fen.note` and
`learn.slices.liu_miao.note` (the L6 catalogue adds the texts; nothing was added to a catalogue here).

## Decisions I had to take (details in ADR-0091)

1. **Values are iztro's, spans are value runs.** One `horoscope()` call per distinct cell (about 9 ms); spans from a replica of iztro's change rules (cells = civil date + 时辰 index 0..12), checked on every item (a disagreement throws) and one second either side of edges in the tests. Inside a span the layer is constant.
2. **The 子 hour under `late_zi_next_day: false` is two spans** (23:00-00:00 and 00:00-01:00, different palace and stem); one span with the default. `hourly.shichen` gives the whole 时辰 for the slices.
3. **Edge (a) of plan 5.4**: right with the default (continuous) and on an ordinary day under `current` (skips one palace), WRONG as a general statement: at 00:00 the 流时 palace jumps by the 流日 step, which is 1 only inside a month (9 from the 29th of a 29-day month, 8 from the 30th, 2 at 闰二月 15 to 16, 9 at the year end). Implemented as iztro does (H from the item at the instant).
4. **`horoscope()` ignores `fix_leap`** (it always moves the 流月 at the 16th of a 闰月). Items follow it; the monthly axis follows `monthlyList` (14 units for 2023 with `fix_leap`, 13 without). The item's 流月 span can be wider than the axis unit (闰二月 first half equals 二月).
5. **`fly`** is the layer stem's four 四化 landing in the natal chart, not the natal palace's 宫干飞化 (they coincide for a 大限).
6. **A 大限/小限 that does not exist** (before the birth's lunar year, after about 120/125) is `{ index: null, phase }`, never iztro's -1.
7. The decadal axis lists 童限 years then the **twelve** 大限 iztro lists (the plan said ten).
8. `age_divide: birthday` quirk of iztro (month numbers compared, `isLeap` ignored) is survived: spans never hold two ages.
9. `as_of_tz` as in `baziFlow`, a field of `ZiweiFlowOptions`; `types.ts` untouched.

## Verified

- `corepack pnpm exec vitest run packages/core/src/providers/ziwei-flow.test.ts packages/core/src/providers/ziwei-slices.test.ts packages/core/src/learn/slices.test.ts`: 72 passed. Existing `ziwei*`, `chartviz` and `learn` tests pass untouched (350 in the focused run).
- The differential: 10 people x 100 instants = 1,000 instants against `ziweiFacts` (index, name, 干支, palace names and keys, 四化, flowing stars, 虚岁, lunar and solar date); every 25th item's six spans probed one second inside and outside both edges against `ziweiFacts`.
- Edge (a) on six days under both conventions; the 时辰 level against iztro's `hourly` (and `daily`, `monthly`, `yearly`) for all 365 days of 2023, both conventions; the plan's boundary seconds and all 143 50-second edges of the 子 hour, both conventions, through the real flow.
- Biome clean on my paths, `corepack pnpm --filter @seshatlas/core typecheck` clean, `scripts/check-no-randomness.mjs` passes. Root `corepack pnpm check` was run but is NOT green, for reasons outside this slice: its first step, the P1 guard (`scripts/check-no-randomness.mjs`), fails on `packages/core/src/chartviz/western-ghost.test.ts:504` (another agent's unfinished A1 work), which also fails `scripts/check-no-randomness.test.ts` and stops the `&&` chain; `biome check .` fails on the untracked `apps/web/.vitest/` (another agent's output); `corepack pnpm typecheck` is clean for the whole repo; the full vitest run (5,889 tests) had 11 failures, all either that guard test or timeouts under the load of several agents running tests at once (`attachments`, `outlines`, `bazi-flow` tiling, `ziwei-data` 132 charts, `cli data`, `terms`, and three of my own differential tests at their old 60 s cap): every one of them passes when run alone, mine and `bazi-flow` again after the timeout was raised (124 passed in the last focused run).
- Cost (once, on the development Mac): one instant about 35 ms; 64 instants 0.1 s (5 distinct cells) to 0.3 s (64 cells) to 0.55 s (64 years); decadal axis 0.1 s; monthly axis 25 ms; `ziweiFacts` alone 16 ms warm.

## Not verified

- No second source for the layer rules: the replica and the values are both iztro 2.6.4's (read, then run). A new iztro version must be run through the differential tests.
- The spans were probed at the edges of about 40 items per run of the tests (every 25th item of ten people, 6 layers), the DST stretches and the 闰二月 case, not at every edge of every chart. The `age_divide: birthday` dip fix covers 闰 months numbered like the birth month; other irregularities of iztro in `birthday` mode were not searched for.
- Years before 1900 (zone offsets rounded to the minute) and before 1582-10-15 (Julian dates in the library, proleptic Gregorian clock): only the dropped days are refused. 闰十二月 after the 15th (years before about 1100) is refused as `DATE_OUT_OF_RANGE` (iztro has no branch for it); not otherwise checked.
- Zones that repeat a stretch containing a 时辰 edge or midnight inside it could mis-tile (as in ADR-0090); none found in New York and Shanghai.
- Speed under server load; the memory of an astrolabe per call (nothing is cached between calls).
- No browser, route or UI exists for any of this; nothing was run through them.

## Open questions

1. **真太阳时 on the as-of clock.** `ziweiFacts` reads its as-of 时辰 on the civil clock without 真太阳时; the flow equals it, so does the same; `baziFlow` applies 真太阳时 to 流日/流时. Should 紫微 follow 八字 (it would change `ziweiFacts`) or 八字 follow 紫微? With `true_solar_time` on, the 流分/流秒 caller may shift the clock itself (`sliceAt` takes both readings on one clock), but then the flow item must be asked for at the shifted instant.
2. **闰月 with `fix_leap: false`.** iztro's `horoscope()` cannot give "the whole 闰月 belongs to the month before": the option only changes the natal chart. Is that acceptable, or does the owner want a 流月 override (new code)?
3. **流分 under `late_zi_next_day: false`.** The walk counts from 23:00 across midnight (ordinal 6 at 00:00), so the palace jumps by the 流日 step plus 1. A rule that restarts at each 流时 span would be different (and 12 slices of 5 minutes). The plan's table is implemented.
4. **童限 in the decadal axis** and **twelve 大限, not ten**: confirm the L6 scrubber wants them as units (they are flagged `kind`).
5. **Layer-stem 飞化 vs palace-stem 飞化** (decision 5): L6 may want both; the palace-stem one is `flyingTransformations(payload, index)` on the natal payload.
6. A pack file for `SliceRule` (`slices.yaml`) waits for the SPEC edit; `SliceRule` is the shape it would take.

## For the L1 route agent

Validate the body with zod in `packages/core/src/api`, take the options like `chartSource(app, uid)` does, map `ChartError.code` to the same typed error the chart routes use, keep POST and `no-store`.
`ziweiFlow` and `ziweiAxis` read nothing from settings. They are async (iztro is loaded on first use, then cached by Node). Offer `at` up to 64, `spec` as above; an axis call costs one natal chart (about 25 ms) and no horoscope call.
