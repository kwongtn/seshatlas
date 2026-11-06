# M6.1: 紫微斗数 and 八字 chart-data packs and schools (status and API for stream F)

Status: done 2026-11-06. Design: ADR-0052.
Calculations only: nothing draws, casts or interprets (P1, P2). Core code: `packages/core/src/providers/{chart-data*,ziwei*,bazi*}.ts`.

## What F wires

A chart-data pack is a method pack (`method.yaml`) with `adapter: ziwei` or `adapter: bazi`, `input_kind: chart`, and its tables in
`data:` files. Several coexist; the person picks the active one (same machinery as the I Ching, ADR-0045: `method_packs.active.ziwei` /
`.bazi`). Built-ins: `packages/packs/methods/ziwei-default` (id `ziwei-default`) and `bazi-default`.

```ts
import { ziweiProvider, baziProvider } from '@seshatlas/core';

// LoadedMethod.data (keyed by the file ref as written in method.yaml) goes in as `chart_data`; the providers parse it themselves
// (cached per object). `chart_pack` is the manifest's id@version, recorded in the payload and the cache key.
const payload = await ziweiProvider.compute(input, {
  ...chartOptions,
  chart_data: loaded.data,
  chart_pack: `${manifest.id}@${manifest.version}`,
  school: 'default',
});
```

- `ProviderOptions.chart_data` is the **raw** `LoadedMethod.data` (the same field the western provider reads; A's convention), `chart_pack` is `id@version`, and
  `ProviderOptions.school` a school id of that pack (omitted = the pack's `default` school; an id the pack lacks throws `ChartError` `SCHOOL_UNKNOWN`).
- For the school picker call `parseZiweiData(loaded.data)` / `parseBaziData(loaded.data)` once per installed pack: `data.schools` lists `{ id, name (i18n), description?, source?, … }`
  and `data.default_school`; `data.hash` is the content hash.
- Precedence of a convention (e.g. `year_divide`): value passed in `opts` > the school's `conventions` > built-in default. So F should pass only the
  options the person set explicitly (the 晚子时 app setting counts as explicit when the person changed it).
- `cacheKey` carries `chart_data.pack`, `chart_data.hash` and the resolved school, so changing the pack, editing it, or switching school makes
  stored snapshots stale. Without `chart_data` nothing changed: payload and cache key are byte-identical to M6.
- Payload: `payload.chart_data?: { pack, hash, school, brightness, auxiliary_stars, minor_stars, transformations, changes: [{ star, from, to }] }` (set ids
  used; `changes` = stars the pack moved or added, branches in 地支), only present when a pack was passed. Record `pack` as the snapshot's pack id@version.
- The loader (`checkMethod` in `packs/check-other.ts`) already refuses a `ziwei`/`bazi` pack whose tables are invalid (`SCHEMA` error, same as
  the I Ching) and warns (`METHOD_DATA_UNKNOWN_STAR`) about star names the built-in lists do not know. It does not need F's code.
- New ChartError code: `SCHOOL_UNKNOWN` (suggested 422, reason `school_unknown`).

## New bazi options (`ProviderOptions`)

`yun_method: 'three_days' | 'minute'` (default `three_days`), `jie_boundary: 'exact' | 'day'` (default `exact`), `bazi_true_solar_time: boolean`
(needs `birth.location.lon`; `LONGITUDE_REQUIRED`; a school's convention key is `true_solar_time`. It is not `true_solar_time` because the server sends that
one to every chart as part of the 紫微 settings and the existing test pins that 八字 ignores it), `show_nayin`, `show_twelve_stages` (booleans, default false). Existing `late_zi_next_day` and
`gender_other_as` unchanged.

## Exact API (all exported from `@seshatlas/core`)

```ts
parseZiweiData(files: Record<string, unknown>): { data: ZiweiChartData | null; problems: DataProblem[]; warnings: DataProblem[] }
parseBaziData(files):  same for BaziChartData
ziweiDataIssues(files) / baziDataIssues(files): { problems, warnings }        // what the loader uses
// ProviderOptions (shared with western): chart_data (LoadedMethod.data), chart_pack ('id@version'), school (school id)
ziweiProvider.compute(input, { ...opts, chart_data, chart_pack, school })      // ziweiFacts(input, opts) likewise
baziProvider.compute(input, { ...opts, chart_data, chart_pack, school })       // baziFacts(input, opts), sync
ziweiSchool(opts) / baziSchool(opts)   // { data, school } the call resolves to; school undefined = unknown id, null = pack has no schools
resolveZiweiOptions(opts) / resolveBaziOptions(opts)                           // the options with the school's conventions merged in
ziweiDataKey(opts) / baziDataKey(opts)                                          // { pack, hash, school } | null, what the cache key adds
pickSchool(data, id?)
```

`ZiweiChartData` / `BaziChartData`: `{ kind, hash, schools: School[], default_school: string | null, <tables by id> }`. A school is
`{ id, name: string | Record<locale, string>, description?, source?, <table refs>, conventions }`. Show `name` in the picker (resolve the locale as for other
packs). Parsing is cached by the identity of `chart_data` (a WeakMap): pass the same object for the same installed pack, not a copy per call.

Errors: `ChartError` `CHART_DATA_INVALID` (the files fail `parse*Data`; the loader already refuses such a pack, so this only happens for a hand-built object) and
`SCHOOL_UNKNOWN` (a `school` id the pack lacks).

Payload additions (both providers, only when `chart_data` was passed): `chart_data: { pack, hash, school, ..table ids, changes? }` (`changes` is ziwei only). bazi payload
also gets `birth.true_solar_shift_seconds` with `true_solar_time`, `pillars.*.nayin` / `twelve_stage` with `show_nayin` / `show_twelve_stages`, and `options.yun_method` /
`jie_boundary` / `true_solar_time` / `show_*` when not default. Renderers (zh-CN, zh-TW, en) print the pack and school line, the stars the pack moved, the extra
pillar rows and the convention lines; the footer is unchanged.

## Suggested wiring for F

1. Settings: `method_packs.active.ziwei` / `.bazi` exactly like the I Ching (ADR-0045). Add a per-adapter `school` choice (a string, validated against the active pack's
   `schools`), stored beside it. Chart options the person sets explicitly (`year_divide`, `late_zi_next_day`, …) are passed as before and win over the school.
2. Loader: for each enabled method pack of adapter `ziwei` or `bazi`, keep `LoadedMethod.data` and the manifest `id@version`; pass them as `chart_data` / `chart_pack`.
   The same object every time (parse cache). The built-in packs are `packages/packs/methods/ziwei-default` and `bazi-default` (install them like `iching`).
3. Snapshots: the chart payload already records `chart_data.pack/hash/school`; the cache key covers pack id@version, hash and school, so installing a new version, editing a pack or
   switching school makes stored snapshots stale (recompute) and nothing else.
4. UI: school picker with `name` and `description`; show `source` of the school on demand. A chart that was made with a pack that is no longer installed keeps its stored snapshot;
   say "made with X" from `payload.chart_data`.
5. Build the options per provider: `chartOptions` is one bag for ziwei, bazi and western today. `chart_data`, `chart_pack` and `school` must be the data of the provider's own
   adapter (a bag that carries the western pack's `chart_data` to ziwei is ignored by ziwei, but a `school` id is looked up in the pack the provider sees).
6. New ChartError reason `school_unknown` for `SCHOOL_UNKNOWN` (the server's `REASON` map falls back to `date_out_of_range` until it is added).

## Data files

Formats, limits and worked examples (tested): `docs/CHART-DATA-PACKS.md`. Decisions, merge semantics, conventions table with sources and shortcuts: ADR-0052.

## Done

Core: `chart-data.ts`, `chart-data-ziwei.ts`, `chart-data-bazi.ts`, `ziwei-apply.ts`, changes in `ziwei.ts`, `bazi.ts`, `registry.ts`, both renderers, `types.ts` (options), `chart.ts` (error code),
`packs/check-other.ts` + `issues.ts` + core README (loader and `METHOD_DATA_UNKNOWN_STAR`). Packs: `ziwei-default`, `bazi-default` (generated by `scripts/generate-chart-packs`), fixtures
`fixtures/packs/valid/ziwei-alt` and four `invalid/*-data-*` folders. Tests: `chart-data.test.ts` (hostile inputs), `ziwei-data.test.ts` (identity on 132 charts, every rule live, edges,
override fixture, conventions with hand-checked dates, cache key, render), `bazi-data.test.ts` (identity, library facts, conventions, 起运 by hand, 真太阳时, cache key, render),
`chart-data-docs.test.ts` (the guide's examples), `scripts/generate-chart-packs/generated.test.ts` (packs equal the generator).

## Not done / for later

- No web or server code (F). No 三合派 / 飞星派 school and no other 四化 or 亮度 variants (nothing citable; see ADR-0052). No 闰月 "whole month to the next" mode (iztro lacks it).
- bazi `jie_boundary: day` does not change the 大运 direction (library). Brightness labels are the seven iztro knows.
