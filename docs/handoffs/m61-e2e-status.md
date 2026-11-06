# M6.1 e2e status (Playwright, Chromium)

Done 2026-11-06. Run one file: `corepack pnpm e2e tests/m61-<name>.spec.ts --project=chromium`. The e2e server runs the real Swiss Ephemeris here
(`swisseph 2.10.03`, built-in mode); the specs read `GET /api/ephemeris` and skip house-dependent checks with a stated reason when houses are missing.

| Spec | Covers |
|---|---|
| `m61-western.spec.ts` | A published chart (Ayrton Senna, 1960-03-21 02:35 -03:00, São Paulo; core fixture `apps/server/src/ephemeris/swiss.test.ts`): Asc 11.25° Aquarius, MC 8.23° Scorpio, Descendant Leo, IC Taurus, twelve Placidus cusps (1 on the Asc, 10 on the MC), every planet with a house (Sun in 2), "Options used" and the ephemeris. The tables equal the `/api/entities/:id/charts` payload row by row. Settings > Charts Placidus -> Whole Sign: twelve cusps at 0.00°, the signs in order from the Asc's, caption and "Options used" name the system, planets and signs unchanged, Sun in house 3. Birth place without coordinates: the plain-language note, no houses/angles/wheel, the link goes to `/entities/:id/edit#birth` and the field is in view. Wheel: on by default, every svg `aria-hidden`, no `img` role, ASC and MC in the drawing, hidden by keyboard (Space), remembered after a reload. Sidereal with Swiss (Sun moves to Pisces, ayanamsa line); without Swiss (forced by `NO_SWISS`, below): option disabled with the reason, the server answers 422 `EPHEMERIS_UNAVAILABLE`, nothing stored, the tab says planets only. One expected-fail test (M6.1-E2E-1, below). |
| `m61-chart-packs.spec.ts` | Settings > Packs groups the four adapters with their schools and orb presets; import `fixtures/packs/valid/ziwei-alt` through the page, choose it, and exactly four palaces change (命宫 紫微 庙->陷, 夫妻 and 官禄 for 左辅, 田宅 for 测试星), "Options used" names `School: Alt; Chart-data pack: ziwei-alt@1.0.0` and the moved stars, the snapshot payload says the same; back to the built-in restores every row. A school (立春) turns the year of a 2024-02-06 birth 癸卯 -> 甲辰 and leaves an ordinary birth untouched; an option set by hand beats the school. The Charts school list follows the pack in use (Alt/Plain, Pack default: Alt), "Choose another pack" leads to the list. The four hostile `invalid/*-data-*` packs are refused in plain words with "Nothing was changed" and nothing installed. |
| `m61-about-permissions.spec.ts` | About: AGPL-3.0-only, `/LICENSE` is plain text starting with "GNU AFFERO GENERAL PUBLIC LICENSE" and the link opens it; Source code in both states (`SESHATLAS_SOURCE_URL` through `serverEnv`; none: no empty link, plain request to ask); Swiss Ephemeris credit with Astrodienst AG, AGPL-3.0 and the astro.com link. "Not a joke. Really." on the real rule only (one of seven). Second confirm: consent screen with only ordinary permissions goes straight on; with two powerful ones it names the app and both, has the focus on "Go back", focus never reaches the page behind, Escape and the button go back with the choices kept, "Yes, give it these" gives both; a returning app is not asked for what it holds; permission dialog: Allow with ordinary permissions gives them at once, with a powerful one asks, "Go back" gives nothing. Horseshoe-7 and cross-6: no "unconfirmed" text in their Library pages, the Library, the wizard (both chosen) or a horseshoe reading page. |
| `m61-a11y.spec.ts` | axe (WCAG 2.2 A/AA, serious+critical, no rule skipped) in en, zh-CN, zh-TW x light/dark on Settings > Charts (all three groups), Packs (five method packs), the Western tab as tables and as a wheel, About; the consent screen, its second confirm, the permission dialog and its second confirm (same six combinations; titles matched in all three languages). Keyboard alone: the Charts form (Tab to House system, type "Whole", Tab to Save, Enter; visible focus ring on the select and Save) and the permission dialog (open, tick, Allow, Go back, Yes; focus ring on each). 390 px (en, zh-CN, touch): the five pages never scroll sideways, the wheel is inside the screen with no label cut off, and the Western tables need no sideways scroll. `M61_SHOTS=<dir>` writes screenshots (full pages, the wheel, each settings group, the packs list) at 1280 en light, 390 en light, 390 zh-CN dark, 390 zh-TW light. |

Helpers: `e2e/harness/m61.ts` (`SENNA`, `SENNA_PLACIDUS`, `ephemeris`, `NO_SWISS`, `westernTab`, `rows`/`cells`/`rowOf`, `secondConfirm`, `still`, `shotsDir`),
`e2e/harness/no-sweph.mjs`. `NO_SWISS` is a `serverEnv` (`NODE_OPTIONS=--import no-sweph.mjs`) that makes `import('sweph')` fail, so the server boots on astronomy-engine with
`reason: swisseph_load_failed`, as on a platform with no prebuilt binary: the degraded path is tested on purpose, whatever the machine has.
A rejected data file does NOT degrade (Swiss keeps running in built-in mode), so it cannot be used for that.

## Product bugs

Fixed (web, one rule in `apps/web/src/lib/styles/base.css`):

1. **Western tables overflowed a 390 px screen** by 6 px (Angles), 19 px (planets on the date) and 33 px (Natal planets) once M6.1 added the House / Natal house column, so three
   sideways-scroll regions appeared where M6 promised none. `table.calc` cells now have an 8 px instead of a 16 px right padding below 40rem. Tests: `m6-a11y` and `m6-charts`
   (both failed before, pass now) and `m61-a11y` "fit 390 px" (asserts no `region[tabindex=0]` on the Western tab, en and zh-CN).

Open (not fixed; wording or a decision is needed):

- **M6.1-E2E-1 (FIXED 2026-11-06: four states, own copy `charts.eph.rejected`, `test.fail` removed; kept below as history): Settings > Charts says the Swiss Ephemeris is "not in use" when one data file was rejected, while Swiss runs in built-in mode.** With an empty `ephemeris/sepl_18.se1`
  the API says `backend: swiss, mode: moshier, houses_available: true, reason: ephemeris_files_rejected`; the line above says "Swiss Ephemeris 2.10.03, built-in mode, houses
  available", then `charts.eph.degraded` says "The Swiss Ephemeris is not in use because a data file ... was rejected. Houses, lunar nodes, Lilith, Chiron and the sidereal zodiac
  are not available". Both cannot be true (they are available). Suggested: show `charts.eph.degraded` only when `backend !== 'swiss'`, and give `ephemeris_files_rejected` its own
  sentence ("One data file was rejected, so the folder is not used and the built-in mode runs. Remove or replace the file marked rejected, then restart."), en + zh-CN. The expected-fail test
  `m61-western` "a rejected data file ..." (`test.fail`) turns red when it is fixed: delete the `test.fail` line then. (Not fixed here: new copy in three languages.)

Spec/test updates made because M6.1 changed behaviour on purpose (e2e only): `m6-charts` (houses are now there with Swiss, the "not calculated" sentence is gone; the old sentence is kept
as "Swiss not in use" through `.or()`), `m6-chart-settings` (defaults are "Not set", an orb field holds an override only and empty is valid, "True solar time" is a choice, aspect names in
"Orbs used" are the pack's lower-case words).

## Visual and usability notes (1280 and 390 px, en light, zh-CN dark, zh-TW light; screenshots with `M61_SHOTS`)

- Wheel: readable at both sizes (labels 16 px at 1280, 10.7 px at 390), nothing clipped (asserted), crowded labels in one sign (Jup / Moon / Sat, Ven / Mer / SN / Sun) are staggered and
  legible. Not a bug but worth a look: the MC label sits right beside the Neptune label at the top in this chart, and the conjunction circles of the aspect web pile up near house 11-12.
- Wheel retrograde marker (FIXED 2026-11-06: text only, "Nep Rx", zh-CN "太阳 逆").
- (FIXED 2026-11-06: capitalised in the tables, "Options used", the wheel legend and the orb fields) Aspect names come from the pack in lower case ("Sun square Jupiter", "Orbs used: conjunction 8°") while the settings form says "Conjunction orb, degrees". Cosmetic.
- Settings > Charts and Packs (looked at: zh-CN dark at 390 px, en light at 1280; en and zh-TW at 390 px only through the no-overflow checks): nothing clipped, the long "Not set (the school decides, else the default)" option fits the select (zh-CN), focus ring is a 2 px
  accent outline on selects, buttons, switches and dialog buttons (asserted for the select, Save, Allow, Go back, Yes; seen on the wheel switch).
- Packs list: the group heading repeats the built-in pack's name as its first row ("I Ching" / "I Ching"). Harmless; M6 design.
- Disabled asteroid checkboxes ("needs the data file seas_18.se1") are pale; exempt from the contrast rule, but a little faint.
- Not a product issue: Playwright element screenshots of tall sections show the sticky header and the phone's bottom bar over the middle of the picture.

## Flakiness and environment

- Each spec was run alone with `--repeat-each=3` (all four together once: 114 passed, load average 3 to 23); no flake. The first full M6/M41/zh-tw/speed run found the five M6 failures above (not load).
- Run once after the fixes: `speed` (7 cards by keyboard 24.4 s, limit 60 s), `m6-charts`, `m6-a11y`, `m6-chart-settings`, `m6-method-packs`, `m41b-risk-provenance`, `m41-settings`, `zh-tw`: 39 passed.
- `/LICENSE` is sent as a sandboxed plain-text document: the browser blocks Playwright's own injected helper script there and logs "Blocked script execution in .../LICENSE". Tolerated by an exact
  `allowConsole` pattern in `m61-about-permissions` only; the app has no script on that URL.
- Importing the `ziwei-alt` fixture zip reports two warnings (`METHOD_DATA_UNKNOWN_STAR` for its own star, which the fixture expects, and `FILE_UNREFERENCED` for its `expect.json`); the specs ignore them.
- Native `<dialog>`: Tab past the last button of the second confirm leaves for the browser's own chrome, never for the page behind (asserted); that is the platform's behaviour, not a trap.
- Not run: the whole suite (the orchestrator does), WebKit.
