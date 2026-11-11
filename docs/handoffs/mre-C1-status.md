# MRE C1 status: compare with charts (MRE.7)

Done 2026-11-12. Commit scope `feat(web): MRE compare with chart pictures (MRE.7 C1)`. ADR: [0111](../adr/0111-mre-compare-with-charts.md).

## What exists (`apps/web/src/lib/rectify/compare/`)
- `ChartCompare.svelte` replaces S3's stub whole. Props stay `{ windows, settings }`; one optional `deps` (the network, for tests). At most 3 windows (`COMPARE_MAX`), the rest named as not compared.
- Tables, windows as columns: the birth each is drawn as, four pillars, a 紫微 summary (命宫, 身宫 with 主星, 五行局), ASC and MC at the window's start and end. Then, per window, closed disclosures with the chart page's own `ZiweiChart` and `WesternChart` (`Pictures.svelte`). Three links to the Learn labs (`/learn/bazi|ziwei|western`).
- `model.ts` (pure): `drawnAt` (middle minute via `defaultAdoptTime`, zone and clock of the first drawable variant), `fixedZone`, `anglesAt` (K3 `ascMc`), `ziweiSummary`, `signAt`.
- `load.ts`: the existing learners' routes only (`/api/learn/flow` twice, `/api/learn/sky-window` exact once per window), assembled like the Western lab does. Each chart fails alone; the view names the failure and offers Try again. Nothing is stored.
- Catalog area `rectifyCompare` (`rectify.compare.*`, en, zh-CN, generated zh-TW), loaded by the component. P2 lint of X1 is clean for it.

## Tests (all green)
`model.test.ts` (11) and `compare.svelte.test.ts` (7: inline DOM digest of the four tables for 3 windows with real flows, requests sent per window, 4th window not charted, links present, one chart failing then retried, no place gives UTC+8 and no houses, zh-CN + axe, empty). Also green: `src/lib/i18n`, `src/lib/help`, `src/routes/rectify`. Biome clean on my paths; `guard`, `portability`, `i18n:zh-tw --check` ok. `svelte-check` shows one error, in `lib/rectify/run/run.test.ts` (U0b, not mine).

## Deviations
- **A tenth catalog area** was needed (the contract's nine had none for compare): three additive hunks in `lib/i18n/catalogs.ts` (S3's file; only my lines differ from HEAD).
- **Not committed:** `routes/rectify/rectify.test.ts`. S3's test asserted the stub marker of `ChartCompare`; I changed that one line to `[data-compare]`, but the file also holds SO6's uncommitted hunk (AGENT-RULES 7). Until it is committed with the sweep, HEAD's copy of that one test fails.
- No 八字 picture: the learners' flow has no element counts, so the chart page's 八字 block would print zeros. The pillars table is the 八字 view (ADR-0111, 4).
- Charts follow the person's chart settings (school, house system), not the school variant the search tried; the view says so. A window that fits only local mean time cannot be named to the routes and is not drawn.
- Minute precision: the routes take `HH:mm`, so a window narrower than a minute may be drawn up to 59 s before its start.

## Contract changes needed
- Section 2.3 and 9: add area `rectifyCompare` (`rectify-compare.ts`, prefix `rectify.compare.`, owner C1) and `catalogs.ts` to the seams of 2.4. No change to `types.ts` or `api.ts`.

## Open questions
None for the owner. For U5: mount `<ChartCompare {windows} {settings} />` inside the Candidates page; it loads its own areas (`rectifyCompare`, `charts`).
