# MRE U2 status: Set-up screen (MRE.3)

Done 2026-11-12. Commit scope `feat(web): MRE set-up screen (MRE.3 U2)`. No ADR (the brief names none).

## What exists
- `routes/rectify/[id]/setup/+page.svelte` replaces S3's stub: it renders `lib/rectify/setup/SetupScreen.svelte`, which takes the case store from context (`useCaseStore()`, or a `store` prop for tests) and is wrapped in `Page` (one h1, "Set-up").
- Parts, all optional, all saved at once through `store.patchSettings` (nothing is written on mount; tested):
  - `RangeField` + `LunarDate`: solar dates (inputs `min`/`max` 1900-01-01 to 2030-12-31) or 农历 (year 1901 to 2030, month, day, leap), converted by `GET /api/birth/lunar-to-solar`. Saved as the two solar days plus `entered_as`. A start typed with an empty end proposes 20 years; "use the whole span" and "remove the range" are buttons. A range is saved only when both ends are real days inside the span and in order, so an outside range cannot be typed into the case. Notes over 20 y and over 60 y (calendar years, so the 20-year default is exactly fine) never refuse. A saved 农历 range refills its fields from `GET /api/context`.
  - `PlacesField`: up to 5 (name, lat, lon, `TimeZoneField`), ids `p1` to `p5` (lowest free). Rows are drafts; the places are saved together only when every row passes `Place`. A half-typed row never replaces a saved place (a note says why nothing is saved).
  - Gender (female, male, not known), `CivilField` (tz rule, local mean time, up to 2 fixed offsets, 1 to 4 rules, one always stays), `SchoolsField` (presets of the case's pack from `GET /api/rectify/pack`, saved as the three conventions without a label; a school the pack lacks stays listed; 1 to 6), runner order (4 choices; a note names who switched the server off, from `GET /api/rectify/capabilities`), and `SoftToggle` (S3's stub, props as fixed).
- `lib/rectify/setup/setup.ts`: the pure helpers. Catalog `rectifySetup` (en, zh-CN, generated zh-TW), keys `rectify.setup.*`, mechanics only.
- Edit outside my paths: `routes/rectify/rectify.test.ts` (S3) lost its `setup` row and import, because the page now needs the store in context and cannot render alone.

## Tests (all green)
`setup.test.ts` (16: range arithmetic, places, clock rules, conventions, runner order), `setup.svelte.test.ts` (21: the screen on a fake store and fake API, axe in en and zh-CN, the cases above). Also green: `src/lib/i18n`, `src/lib/help`, `src/routes/rectify`. Web `svelte-check` 0 errors 0 warnings, Biome clean on my paths, `guard`, `portability`, `i18n:zh-tw --check`.

## For other briefs
- U0b: the layout must `provideCaseStore(store)` and `await store.load()`; until it lands, `/rectify/[id]/setup` throws "no case store in context". The layout should not add a second h1 (this page has its own `Page`); it owns `SavedStatus`, `CaveatNote`, the tabs and `RunPanel`.
- SO6: `SoftToggle` sits in a plain `div.part` with no heading of mine; give it its own label.
- U5: school names are not stored, resolve a variant `id` against the pack presets (`resolveI18n(preset.name, chain)`).
- X1: `rectify/boundary.test.ts` (untracked, in progress) fails its P2 test on every rectify area, mine included, for the words "you", "your", "will" and zh "会" ("second-person", "predictive"). The brief asks for event/house words paired with a meaning verb; the lint as written is stricter. I did not reword mechanical copy to fit it.

## Not verified
Real browser at 390 px and keyboard walk: the page cannot be opened without U0b's layout. Layout uses `auto-fit` grids (min 9 to 14 rem) and native controls; axe passes in jsdom.

## Contract changes needed
None.

## Open questions
None for the owner.
