# MRE SO3 status: the 紫微 流年四化 technique (MRE.6)

Done 2026-11-12. No ADR (the brief names none; the conventions are ADR-0110 item 4 plus the ones below). Accept met: 21 new tests, Biome clean on `soft/ziwei/`, `guard` and `portability` green, no `node:` import, no `Intl`, no clock, no `types.ts`/`api.ts` edit, SPEC and README untouched. `tsc` on core shows one error, in SO4's `soft/bazi/evaluate.test.ts` (not mine).

## What exists (`packages/core/src/rectify/soft/ziwei/`, replaces SO1's stub barrel)
- `charts.ts`: `ziweiChartKeys` (the distinct `(date, 时辰, gender, school, pack hash)` a window needs under one variant, in time order, 真太阳时 included), `prepareZiweiCharts(input, hooks?, cache?)` (charts the survivors with `ziweiFacts`, cached, capped, `charts.made`/`skipped`), `ziweiDigest` (where each stem's four 四化 stars sit), `NO_CHARTS`.
- `liunian.ts`: `flowYearStems(from, to, divide)` and `ziweiLiunianSihua(charts): SoftPredicateFn`.
- `ziwei.test.ts` (21): keys equal the `(date, 时辰)` that `ziweiFacts` itself reads for 120 seeded instants (civil clock, late-子 same day, 真太阳时); the digest equals the palaces holding the flow year's stars as iztro lists them; `flowYearStems` equals iztro's flow-year stem for 50 seeded dates (both year conventions); the rule holds exactly where the chart puts it; the orb; dedup; cache; cap; progress; determinism.

## For SO5 (the soft stage)
`const charts = await prepareZiweiCharts(input, hooks)` once (it returns at once, without loading iztro, when no selected technique is `ziwei`), then `ziweiLiunianSihua(charts)` is the `SoftPredicateFn` for those techniques. It reads `ctx.window`, `ctx.civil`, `ctx.place`, `ctx.school`, `ctx.segments`, `ctx.variant.gender`, `ctx.precision`, `ctx.technique`, so SO5 must build `ctx` from the same settings and the same `tz` places that `prepareZiweiCharts` read. Fill `DeriveResult.charts` from `charts.made` and `charts.skipped`. A window that has a 时辰 without a chart scores `{0, 0}` (nothing tried), never a partial count: the web says "too many windows to chart" from `skipped`.

## Conventions fixed here (not in ADR-0110; tell the owner)
1. **A window is charted per 时辰.** A window covering several 时辰 needs one chart each. A rule holds for a window if it holds in AT LEAST ONE of them; `tried` stays the number of rules (ADR-0110 item 3). A wider window therefore has more chances; the shifted-window control of SO5 (same width) is what shows it.
2. **The cap counts new charts only** (`settings.max_charts`), spent on whole (window, variant) groups, fewest new charts first, ties in window order. A group that does not fit is skipped whole. Charts taken from a passed-in `cache` are free. A date the library cannot chart counts as skipped.
3. **Palaces are the natal palaces** holding the flow year's 四化 stars (ADR-0110 item 4), not the flow year's own palace roles (流年命宫 rotation). The 四化 table is iztro's own (no ziwei chart-data pack reaches a `DeriveInput`).
4. **Flow year** = the 农历 year (正月初一) or, for a 立春 school, the 立春 year (`getYearGanByLiChun`: from 0:00 of the 立春 day). The span of the event, widened by the orb in days (rounded up), may touch two years; both count. iztro changes year inside the 立春 day, the test avoids those two days.
5. **Cache key school is the school id**; the cache is per run unless the caller passes one (then ids must mean the same conventions).
6. **Palace id table**: 命宫 life, 兄弟 siblings, 夫妻 spouse, 子女 children, 财帛 wealth, 疾厄 health, 迁移 travel, 仆役/交友 friends, 官禄 career, 田宅 property, 福德 fortune, 父母 parents. An unknown role throws (a library change), never silently skipped.

## Numbers (this laptop)
A chart about 15 to 20 ms (iztro, including the digest); keys for a 20-year window: 95,000 slots, 0.1 s (0.5 s with 真太阳时), not chunked (`shortcut:` comment).

## Contract changes needed
None.

## Deferred / open
Nothing missing from the brief. Not tried: a Docker or browser run (the files import only `providers/ziwei.ts`, `lunar-typescript`, `civil/`); B2/T1b should include a 紫微 technique when SO5 lands. `X1`'s prose test fails on other areas' catalogs, not on this folder.
