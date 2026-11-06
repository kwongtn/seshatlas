# ADR-0046: M6 chart providers (`ziwei`, `bazi`, `western-astrology`)

Status: accepted, 2026-11-05. Implements SPEC §12.4, §12.5, §12.6 and answers open question 8 (§17). Code in `packages/core/src/providers/`;
the API for the server and web streams is in `docs/handoffs/m6-core-status.md`. These are calculations. Nothing here draws, casts or
interprets (P1, P2): every render ends with `Computed by <id> v1. This is a calculation, not an interpretation.`

## Contract (additive)

- The three providers fit the existing `ContextProvider` interface (SPEC §12.1). `ProviderInput` gained optional `birth` (the stored
  `EntityBirth`) and `gender`; `ProviderOptions` gained the chart options (below). Nothing existing changed. For a chart, `occurred_at` is
  the instant the periods and transits are read at; `opts.as_of` overrides it (so a snapshot's `as_of` is `occurred_at`).
- `version: '1'` for all three; the cache key is `JSON.stringify([id, version, library versions, as-of instant, tz, birth, gender,
  resolved options])`. Defaults are applied before keying, so `{}` and `{fix_leap: true}` share a key. The library versions are constants in
  `chart.ts`; a test compares them with the installed `package.json` files.
- `appliesTo`: `ziwei`, `bazi` are `['entity']`; `western-astrology` is `['reading', 'entity']`. `parseProviderList` (`SESHATLAS_PROVIDERS`)
  now accepts only providers that apply to a reading, so `bazi,ziwei` still fail at startup (the error lists the readable ids);
  `western-astrology` can be enabled per reading (transit snapshot, plus natal and transit-to-natal when the caller passes the querent's
  birth). `READING_PROVIDER_IDS` is new; `DEFAULT_CONTEXT_PROVIDERS` is still `lunar,moon`.
- Not computable is a typed `ChartError` with a `code` (`BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`,
  `LONGITUDE_REQUIRED`, `DATE_OUT_OF_RANGE`, `ORB_INVALID`); `chartApplicability()` answers the first four without throwing. This matches
  ADR-0026: `date_only` and `unknown` births get no chart. `approximate` is computed and flagged (`approximate_time: true` in the payload,
  a caveat line in the render). Western: with a birth that has no usable time the payload carries `natal: {status: 'not_computable'}`
  and still holds the transit part.
- Small reuse edits: `moon.ts` exports `degrees` and `zodiacSignOf` (the Moon sign and the western signs come from one function),
  `moon-render.ts` exports `SIGN_ZH`, `lunar.ts` exports `lunarOf`, `types.ts` adds `isTraditional`.

## Libraries and licences

| Library | Version | Licence | Use | Notes |
|---|---|---|---|---|
| `iztro` (SylarLong) | 2.6.4 | MIT | `ziwei` | New dependency of `@seshatlas/core`. CommonJS (`lib/`, 1.0 MB unpacked; the package is 3.6 MB with the UMD build). Depends on `dayjs`, `i18next`, `lunar-lite` (all MIT) and `lunar-typescript` (shared with the `lunar` provider). Loaded lazily with `await import('iztro')`, so it stays out of the static import graph of `src/index.ts` and only a caller that computes a chart pays for it. The `meta.test.ts` import allow-list got `iztro` (only). |
| `lunar-typescript` (6tail) | 1.8.6 | MIT | `bazi` | Already a dependency. |
| `astronomy-engine` (Don Cross) | 2.1.19 | MIT | `western-astrology`, true solar time | Already a dependency. |

Licence texts, copyright holders and the transitive packages are in `docs/ATTRIBUTION-deps.md`. The AGPL `swisseph` was not used (houses stay
unavailable, below).

Two iztro facts that matter for determinism, both handled in `ziwei.ts`: the astrolabe's `copyright` string contains the current year (the
clock), so it is dropped from the payload; `horoscope()` defaults to "now", so the as-of date is always passed. Per-chart options go through
`astro.withOptions({... config})`, never the global `astro.config()`, so charts cannot affect each other.

## `ziwei` options (open question 8): defaults and exact conventions

Options are resolved with defaults and stored in `payload.options`. The defaults are iztro's own, except where the app has a setting:

| Option | Default | Meaning |
|---|---|---|
| `fix_leap` | `true` | A 闰月 date after day 15 counts as the next month (iztro `fixLeap`). |
| `algorithm` | `default` | 通行 安星法; `zhongzhou` is the 中州派 variant (changes some 杂曜). |
| `year_divide` | `normal` | The birth year 干支 changes at 正月初一; `exact` = 立春. |
| `horoscope_divide` | `normal` | 流年/流月 change at 正月初一; `exact` = 立春. |
| `age_divide` | `normal` | 小限 by natural year; `birthday` = by birthday. |
| `late_zi_next_day` | `true` | 晚子时 (23:00-23:59) counts as the next day (iztro `dayDivide: forward`, 时辰 index 12). `false` = the same day. The app setting of the same name (SPEC §12.2, default `false`) is passed by the server and wins; the iztro default applies only when nothing is passed. |
| `true_solar_time` | `false` | Shift the birth clock to apparent solar time before choosing the day and 时辰. |
| `language` | `zh-CN` | Language of the star, palace and 干支 names in the payload (iztro `zh-CN`, `zh-TW`, `en-US`). |
| `gender_other_as` | none | `gender: other` has no 阴阳 direction; without this option the chart is not computable. |

- 四化 uses iztro's default table (甲 廉贞禄 破军权 武曲科 太阳忌 … 庚 太阳禄 武曲权 太阴科 天同忌 …); it is not an option, and the test
  holds the full table. Custom 四化 and 亮度 tables, and the 中州 地盘/人盘 (`astroType`), are not exposed.
- 流时 uses the as-of clock's 时辰; 晚子时 follows `late_zi_next_day` there too.
- True solar time = the Sun's hour angle at the birth longitude + 12 h, computed from the instant (astronomy-engine `HourAngle`), so the
  zone, DST and the equation of time are all inside it and nothing depends on the zone's meridian. The shift is rounded to the second and
  recorded (`birth.true_solar_shift_seconds`). Without `birth.location.lon` the chart is not computable (`LONGITUDE_REQUIRED`); there is no
  fallback to the zone.
- The birth clock is the one of `birth.tz` at the stored instant (`wall.ts`), so a DST birth uses the DST clock. `birth.datetime` is always
  used (a lunar-entered birth is stored converted, ADR-0026).
- The payload holds iztro's astrolabe (without `copyright`) and horoscope as plain JSON. iztro's English output is a free translation
  (武曲 "warrior", 午 "woo"): `language: en` is available because the owner asked for it, the renderer prints it with a legend for 四化
  (`A 化禄, B 化权, C 化科, D 化忌`), but the safe default for a prompt is `zh-CN` names (the English snapshot text is the `zh-CN` payload
  under English headings).
- Renderer: 命盘 (命主/身主/五行局, then the 十二宫 table in the order 命宫, 兄弟, … 父母 with 宫位, 干支, 主星, 辅星, 杂曜, 四化, 亮度), 大限,
  流年 (+ 小限), 流月, 流日 (+ 流时). `ziweiVariables(payload, locale)` returns these as the five prompt variables; `renderZiweiBody` joins them.
  Headings follow the render locale, names the payload language.

## `bazi` conventions

Same as the `lunar` provider (ADR-0015), so the two never disagree:

- Year and month pillars compare the absolute instant with the 节 (the library computes 节气 on UTC+8): the year changes at 立春, not at
  正月初一. Day and hour pillars follow the birth place's civil date and clock.
- 子时: `late_zi_next_day` (default `false`) decides the 日柱 for 23:00-23:59. The 子 hour's stem is always the next day's (五鼠遁 on a
  continuous cycle), in both conventions. 日主, 十神 (stem and 藏干), 五行 counts (eight characters, and with 藏干), 大运 (direction, start
  from birth in years/months/days/hours, start date, ten cycles with 虚岁 and year ranges, using the library's rule sect 1: 3 days = 1 year)
  and the 流年 of the reading year (turns at 立春) are facts from `lunar-typescript`. No 强弱 or other judgement.
- `gender` decides the direction (阳男阴女 forward). Rendered in zh-CN, zh-TW (own labels, no converter) and en (with glosses).

## `western-astrology` conventions

- Geocentric, apparent (aberration on), tropical ecliptic longitude of the true equinox of date: `GeoVector` rotated with `Rotation_EQJ_ECT`.
  Sun to Pluto; the Moon sign is the `moon` provider's function. Longitudes and orbs are rounded to 0.01 degrees (like the `moon` provider).
- Retrograde: the longitude 12 h later is smaller than 12 h earlier (wrap-safe). The Sun and Moon are never retrograde. A station inside
  the 24 h window can flip a few hours early or late.
- Aspects: conjunction 0, sextile 60, square 90, trine 120, opposition 180; default orbs 8, 5, 7, 8, 8 (conjunction, sextile, square, trine,
  opposition), the same for every body (no wider orb for the luminaries), inclusive; the closest aspect wins; `opts.orbs` overrides per aspect
  (0-30). Natal: the 45 pairs; transit-to-natal: transiting body against natal body (100 pairs, including a body against itself).
- UNAVAILABLE and said so in the payload and every render: houses and angles (no house system; Swiss Ephemeris is AGPL/commercial and was not
  added) and the lunar nodes (astronomy-engine has no nodal position). Nothing is invented. No Chiron, asteroids, parts or Placidus.
- Natal needs `time_known` exact or approximate (the Moon moves 13 degrees a day, so an approximate time is flagged).

## Verification

- 八字: an independent oracle in the test (year and month from the Sun's apparent longitude, `SearchSunLongitude`/`SunPosition`; day from
  the Julian day number, (JDN + 49) mod 60; hour by 五鼠遁) agrees with the provider on about 600 instants over 1950-2040 in four zones and both
  子时 conventions, ten minutes either side of each of the 12 节 in 1984, 2000 and 2024 (two zones), and either side of 立春 for every year
  1950-2039; `lunar-typescript`'s own `EightChar` agrees for UTC+8 births in both conventions; hand-known pillars: 2000-01-01 12:00 =
  己卯 丙子 戊午 戊午; 1984-02-04 (立春 23:18:43 Beijing, from the same Sun-longitude search) changes 癸亥 乙丑 to 甲子 丙寅; 1999-12-31
  23:30 = 丁巳 (戊午 with the setting) with hour 壬子. All 100 十神 pairs are checked against the textbook relations.
- 紫微: a textbook oracle (re-implemented in the test, not using iztro code: 命宫/身宫 from the lunar month and 时辰, 五虎遁 for the 命宫 stem,
  五行局 by the stem+branch number method, 紫微 by quotient and 借数, 命主/身主 tables, 四化 table by year stem, 大限 start and direction)
  agrees with iztro on about 130 charts across 1931-2048, both genders; 14 主星 appear exactly once; exactly one 身宫; one chart is also derived
  by hand in the test (2000-08-16 寅时 female: 命宫 午, 身宫 戌, 木三局, 紫微 午, 破军/文昌). The 2023 闰二月 case checks `fix_leap` and
  the year options check 立春 against 正月初一. **Not verified independently:** a published individual chart (none was found that I could cite
  with certainty), the 辅星/杂曜 positions, 亮度 tables and 小限/流耀, and the lunar calendar itself (the oracle takes the lunar date from
  `lunar-typescript`, which iztro also uses).
- Western: `fixtures/providers/western.yaml` holds JPL Horizons geocentric apparent ecliptic longitudes (retrieved 2026-11-05) for 10 bodies
  at 4 instants (J2000.0, 1969-07-20 20:17 UT, 1992-04-12, 2024-04-08): largest difference 0.0048 degrees (Neptune), tolerance 0.015 (the
  rounding included). Meeus ch. 47 Moon (133.167265) agrees. Retrograde: Horizons longitudes two days apart for Mercury (2024-04, 2024-06) and
  Mars (2022-12, 2023-03). Signs: the March 2024 equinox. Aspect arithmetic including the 0/360 wrap and the orb boundaries. The equation of
  time of the true solar shift is checked against the usual tabulated values (+16.4 min on 3 Nov, -14.2 min on 11 Feb, about 0 on 15 Apr
  and 25 Dec; tolerance 0.5 to 1 min): these values are from the common tables, not fetched from a source in the test.
- Every provider: same input, same bytes; the render ends with the footer in en, zh-CN and zh-TW; golden renders for each language under
  `fixtures/providers/golden/` (Vitest `toMatchFileSnapshot`; delete a file and run the tests to regenerate it, then read the diff).

## Shortcuts and risks

- `ProviderInput` carries the chart fields as optional members instead of a generic `ContextProvider<Input, Payload>` (SPEC §12.1): the
  registry, `computeSnapshot` and the server work unchanged. A reading call of `ziwei`/`bazi` fails with `BIRTH_REQUIRED`.
- `bazi` has no true solar time option, and only sect 1 for the 大运 start. `ziwei` exposes no 四化/亮度 customisation and no 中州 地盘/人盘.
- iztro is CommonJS: Vite pre-bundles it, and its size (above) lands in the web bundle only if the browser computes charts. The server is the
  expected caller; the renderers need nothing from iztro.
- Payloads contain the birth date and time (personal data): the bundle must apply the same redaction rule as other birth data (SPEC §10.5,
  charts only with `none` or `keep_birth_data`); that is the server stream's job.
- Owner questions (defaults chosen, change by passing an option): (1) 紫微 晚子时: the app setting (default same day) overrides iztro's
  next-day default; (2) `gender: other`: not computable unless `gender_other_as` is set; (3) the English iztro names are poor, so charts are
  kept in `zh-CN` names unless asked.
