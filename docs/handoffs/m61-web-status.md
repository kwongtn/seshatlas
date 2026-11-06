# M6.1 stream W7: web chart choices, houses and the wheel (status)

Done 2026-11-06. Design and decisions: [ADR-0055](../adr/0055-web-chart-choices-houses-wheel.md). Server API it uses: [m61-server-status](m61-server-status.md).
Calculations only (P1, P2); the wheel is a picture of the same numbers, hidden from assistive technology, with the tables as the record.

## Flows

- **Settings, Charts** (`lib/settings/ChartsSection.svelte` + `ChartsForm.svelte` + `EphemerisStatus.svelte`): 紫微斗数 (pack in use, school, existing options with "Not set"),
  八字 (school, 起运, 节 boundary, 真太阳时, 纳音, 十二长生), Western chart (ephemeris status and how to add data files, house system with eight choices and a sentence each,
  tropical/sidereal + ayanamsa, node, Lilith, extra bodies disabled with the reason, orb preset, minor aspects, orb overrides). Defaults marked; one Save (PATCH);
  the note "recalculates the charts" stays in the section lead.
- **Settings, Packs, Method packs:** ziwei / bazi / western-astrology packs grouped by adapter with "Use this one", their schools or orb presets, language names instead of codes,
  one sentence about chart data packs. Importing uses the existing flow.
- **Entity page, Western tab:** houses, angles, planets with house, left-out list, aspects, transits with natal house, "Options used", typed states (no latitude / longitude,
  polar fallback, Swiss Ephemeris not in use) with the link to the birth field, the wheel and its remembered toggle. 紫微/八字 name school and pack.
- **Reading page:** the transit table gains the "Natal house" column when the payload has it and uses the pack's names.
- **About:** "Works by others" from `credits`. **Composer:** `western.natal` description; new "left out" reasons.
- Strings: `en`, `zh-CN` (new keys in the `charts` area, plus `settings.packs.methods.*`, `about.credits*`, `composer.*`), zh-TW regenerated.

## Tests (no Playwright)

`charts/WesternChart.svelte.test.ts` (tables equal the data, angles, houses per planet, options used, sidereal, polar, wheel hidden/caption/toggle by keyboard and remembered, every typed state,
en/zh-CN/zh-TW, axe), `charts/ChartWheel.svelte.test.ts` + `wheel.test.ts` (sub-agent), additions to `EntityCharts.svelte.test.ts` (new reasons, school and pack names, pack fallback),
`settings/ChartsSection.svelte.test.ts` (rewritten: defaults, ephemeris states, schools, "Not set", payloads, keyboard, orb validation, zh-CN/zh-TW, axe),
`settings/MethodPacks.svelte.test.ts` (chart packs), `routes/about/about.svelte.test.ts` (credits). `charts/test-fixtures.ts` gained `westernWithHouses()` (a stand-in ephemeris supplies houses, which
astronomy-engine does not have). Whole web project: 836 passed.

## For the owner: Chinese wording to review (zh-CN, then zh-TW)

I used the standard terms where I know them and kept the Latin name in brackets where I am not sure.
- Not sure: house systems 普拉西德制, 科赫制, 整宫制, 等宫制, 波菲利制, 雷格蒙塔努斯制, 坎帕努斯制, 站心制 (Topocentric); 宫位制, 宫头, "四轴与命点" (the Angles table caption).
- Not sure: ayanamsa names 拉希里 / 法根-布拉德利 / 拉曼 / 克里希那穆提 (KP) / 真角宿一 (True Citra), and "岁差值（ayanamsa）"; 回归黄道 / 恒星黄道.
- MC: the brief suggested 中天, the built-in western pack's table says 天顶 (上升点 / 天顶 / 下降点 / 天底 / 宿命点). The wheel uses 天顶 so one view does not mix two words; change the
  YAML (`packages/packs/methods/western-astrology/bodies.yaml`, and `DEFAULT_WESTERN_DATA`) and `charts.wheel.mc` together if you prefer 中天.
- Sentences: all of `charts.set.*` for houses, zodiac, nodes, Lilith, orbs, 起运 / 节 boundary, and `charts.eph.*`, `charts.we.houseState`.
- Short sign names in the wheel ring (白羊 金牛 双子 巨蟹 …) and 逆 for retrograde.

## Deferred / risks

- Not looked at in a real browser at 390 px apart from the wheel (the settings form uses the existing components). No Playwright spec (a later agent).
- Aspects to the Vertex are in the table but not drawn. No aspect patterns, no synastry or composite charts.
- `GET /api/methods/:ref/data` for chart packs is read with a loose local type; if its shape changes the form falls back to the built-in aspect/body lists.
- Language names use `Intl.DisplayNames` (the browser's data).
