# M6 stream C6: core chart providers (status and API)

Done 2026-11-05. Design, conventions, verification and shortcuts: [ADR-0046](../adr/0046-m6-chart-providers.md). Code:
`packages/core/src/providers/` (`ziwei*.ts`, `bazi*.ts`, `western*.ts`, `chart.ts`), all exported from `@seshatlas/core`. These are
calculations: nothing draws or interprets, and every render ends with `Computed by <id> v1. This is a calculation, not an interpretation.`

## Providers

| id | version | appliesTo | requires | import | payload type |
|---|---|---|---|---|---|
| `ziwei` | `1` | `entity` | `birth`, `gender` | `ziweiProvider` | `ZiweiPayload` |
| `bazi` | `1` | `entity` | `birth`, `gender` | `baziProvider` | `BaziPayload` |
| `western-astrology` | `1` | `reading`, `entity` | `datetime` (natal part: `birth`) | `westernAstrologyProvider` | `WesternPayload` |

They are `ContextProvider`s: `compute(input, opts)`, `render(payload, locale)`, `cacheKey(input, opts)`, and work with
`computeSnapshot(provider, input, opts, { now })` and `inputHash` unchanged. `getProvider(id)` returns them. `parseProviderList`
(`SESHATLAS_PROVIDERS`) accepts only providers that apply to a reading: `western-astrology` yes, `ziwei` and `bazi` no (`READING_PROVIDER_IDS`).
`DEFAULT_CONTEXT_PROVIDERS` is still `['lunar', 'moon']`.

## Input

```ts
interface ProviderInput {
  occurred_at: string;          // RFC 3339 with offset. For a chart: the instant it is read at ("as of")
  tz: string;                   // IANA zone of the reading (wall date/time of the as-of instant)
  location?: Location | null;
  birth?: EntityBirth | null;   // the stored entity birth: datetime (always solar), tz, time_known, location?
  gender?: 'female' | 'male' | 'other' | null;
}
```

For an entity chart with no reading, pass `occurred_at: asOf, tz: <the person's or owner's tz>`; `computeSnapshot` stores `as_of: input.occurred_at`.
`opts.as_of` overrides `occurred_at` (avoid it with `computeSnapshot`, the snapshot's `as_of` would differ from the payload's).
Pass `birth` and `gender` of the person: for `western-astrology` on a reading, the querent's.

## Options (`ProviderOptions`, all optional; defaults are applied and written to the payload)

| Option | Used by | Values | Default |
|---|---|---|---|
| `late_zi_next_day` | bazi, ziwei | boolean (23:00-23:59 takes the next day) | bazi `false`; ziwei `true` when not passed (the app setting is passed by the server, as for `lunar`) |
| `as_of` | all three | RFC 3339 | `occurred_at` |
| `gender_other_as` | bazi, ziwei | `'female' \| 'male'` | none: `gender: other` is not computable |
| `fix_leap` | ziwei | boolean | `true` |
| `algorithm` | ziwei | `'default' \| 'zhongzhou'` | `'default'` |
| `true_solar_time` | ziwei | boolean (needs `birth.location.lon`) | `false` |
| `language` | ziwei | `'zh-CN' \| 'zh-TW' \| 'en'` (names in the payload) | `'zh-CN'` |
| `year_divide`, `horoscope_divide` | ziwei | `'normal'` (正月初一) `\| 'exact'` (立春) | `'normal'` |
| `age_divide` | ziwei | `'normal' \| 'birthday'` | `'normal'` |
| `orbs` | western | `Partial<Record<'conjunction' \| 'opposition' \| 'trine' \| 'square' \| 'sextile', number>>`, 0-30 degrees | 8, 8, 8, 7, 5 |

`resolveZiweiOptions(opts)` returns the resolved `ZiweiOptions`; `DEFAULT_ORBS` the orbs. The server should keep these options in the
owner's settings (a chart settings group) and pass them on every call; any change changes `cacheKey`, so stored snapshots go stale
correctly.

## Errors

`compute` rejects with `ChartError` (`name: 'ChartError'`, `code`, a fixed English `message` without user text):

| code | when | suggested HTTP |
|---|---|---|
| `BIRTH_REQUIRED` | no `birth` | 422 |
| `BIRTH_TIME_UNKNOWN` | `time_known` is `date_only` or `unknown` (ADR-0026: no chart) | 422 |
| `GENDER_REQUIRED`, `GENDER_UNSUPPORTED` | gender missing, or `other` without `gender_other_as` | 422 |
| `LONGITUDE_REQUIRED` | `true_solar_time` without `birth.location.lon` | 422 |
| `DATE_OUT_OF_RANGE` | a date the library cannot chart (the days dropped in Oct 1582) | 422 |
| `ORB_INVALID` | an orb outside 0-30 | 400 |

`chartApplicability(input, opts)` returns `{ ok: true } | { ok: false, code, message }` for birth/time/gender without computing (use it to
decide whether to show the chart). A bad timestamp or zone throws `RangeError`, as for the other providers. `western-astrology` does not
throw for an unusable birth time: `payload.natal` is `{ status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' }` and the transit part is
there. `approximate` births compute and set `approximate_time: true` in the payload (the renders show a caveat); show it in the UI too.

## Payloads (JSON, plain data; `copyright` and other clock-dependent fields are removed)

- `ZiweiPayload`: `{ library, options, as_of: { at, date, time_index }, birth: { local, tz, time_known, approximate_time, date, time_index,
  true_solar_shift_seconds }, gender_used, astrolabe, horoscope }`. `astrolabe` is iztro's astrolabe (`palaces[12]` from the 寅 palace,
  `earthlyBranchOfSoulPalace`, `earthlyBranchOfBodyPalace`, `soul`, `body`, `fiveElementsClass`, `lunarDate`, `chineseDate`, ...);
  `horoscope` has `decadal`, `age` (小限, with `nominalAge`), `yearly`, `monthly`, `daily`, `hourly`. Types: `ZiweiAstrolabe`, `ZiweiPalace`,
  `ZiweiStar`, `ZiweiPeriod`, `ZiweiHoroscope`.
- `BaziPayload`: `{ library, options, birth, gender_used, pillars: { year, month, day, hour }, day_master, element_counts: { visible,
  with_hidden_stems }, da_yun: { forward, start, start_date, start_age, cycles[10] }, liu_nian: { year, ganzhi, ten_god_stem, age,
  da_yun_index } }`; each pillar `{ stem, branch, ganzhi, stem_element, branch_element, hidden_stems, ten_god_stem, ten_gods_hidden }`.
- `WesternPayload`: `{ library, options: { zodiac, frame, orbs, nodes: 'unavailable', houses: 'unavailable' }, as_of, transit: BodyPosition[10],
  natal: WesternNatal | null, transit_to_natal: WesternAspect[] | null }`; `BodyPosition { body, longitude, sign, degree, retrograde }`,
  `WesternAspect { a, b, aspect, orb }`. Show "houses and lunar nodes: not computed" wherever the chart is shown; the render already says it.

## Rendering

- `provider.render(payload, locale)`: Markdown, deterministic, footer included. Locales: any `zh-CN`-like (simplified), `zh-TW`/`zh-HK`/`zh-Hant`
  (traditional), anything else English. `SNAPSHOT_LOCALES` is `['zh-CN', 'en']`; add `'zh-TW'` there (or pass `locales` to
  `computeSnapshot`) when the zh-TW stream is ready. The `ziwei` star and palace names are the payload's `options.language`, not the locale
  (the `en` snapshot text is the `zh-CN` payload under English headings); iztro's own English names are a free translation, so do not offer
  `language: en` as the default.
- `ziweiVariables(payload, locale)` returns `{ natal, decadal, yearly, monthly, daily }`: the prompt variables `{{ziwei.natal}}`,
  `{{ziwei.decadal}}`, `{{ziwei.yearly}}`, `{{ziwei.monthly}}`, `{{ziwei.daily}}`. Each is a `###` section without a footer; put
  `providerFooter(ziweiProvider)` once after the variables you use (the full `render` already does). `natal` = 命盘 table + 命主/身主/五行局;
  `decadal` = age range, 落宫, 四化; `yearly` also has 小限; `daily` also has 流时. Compute the payload once per (person, options, as-of) and
  call this for each variable.
- Lower-level: `renderZiweiBody`, `renderBaziBody`, `renderWesternBody` (no footer); `baziFacts`, `westernFacts` (sync), `ziweiFacts` (async),
  `positionsAt(ms)`, `aspectBetween(lonA, lonB, orbs)`, `eclipticLongitude(body, ms)`, `trueSolarShiftSeconds`, `timeIndexOf(hour)`.

## What the other streams do

- Server S6: build `ProviderInput` from the entity (`birth`, `gender`) and the reading time; keep chart options in settings; store snapshots
  with `computeSnapshot` (stale when `provider_version` or `input_hash` differ); map `ChartError.code` to a problem response; do not compute
  for `date_only`/`unknown` (use `chartApplicability`); treat the payload as birth data for redaction (SPEC §10.5: only with `none` or
  `keep_birth_data`); never log payloads.
- Web W6: show the chart as a calculation with its footer, the options used (`payload.options`), the `approximate_time` caveat and the
  "houses/nodes not computed" note; do not interpret.
- iztro is loaded with `import('iztro')` inside `ziweiFacts` only; the web bundle pays for it only if the browser computes a chart.
- State at hand-over: `packages/core` typechecks, its tests pass (the `orientation` tiling test needs the repo's 20 s timeout under load), the
  P1 guard and the schema check pass, and Biome is clean on every path of this stream. `corepack pnpm check` as a whole still fails on other
  streams' work in progress (Biome formatting in the annotations files and `apps/server`/`apps/web` files, and a `Session` import in
  `apps/server/src/settings/zh-tw.test.ts`).
