# Status, M8.4a "Chart terms: the hook between the pictures and the guides"

Decision record: [ADR-0083](../adr/0083-chart-terms.md). Term list for the guide authors: [CHART-TERMS.md](../CHART-TERMS.md). Plan: `docs/ideas/m8-beginner-mode.md` (3.2, 3.3 rule 5, 3.6).
Builds on M7 ([ADR-0064](../adr/0064-chart-scene-core.md), [0068](../adr/0068-chart-interaction-layer.md) to [0071](../adr/0071-static-chart-svg-export.md)) and M8.0 to M8.2
([ADR-0078](../adr/0078-beginner-mode-switch-and-hint.md), [0079](../adr/0079-guide-pack-kind.md), [0081](../adr/0081-guides-in-the-web.md)). Built 2026-11-08.
SPEC.md and README.md were not touched. **M8 as a whole is NOT done**: this is the HOOK (code, tests, a fixture). The chart-tradition glossaries (紫微, 八字, Western) are guide packs that
other agents write from the list in `docs/CHART-TERMS.md`.

## What I built

- **Core** (`packages/core/src/chartviz/`): an optional `term` on every scene node (`scene.ts`); `terms.ts` with the closed set `CHART_TERMS` (per chart: `western` 54 ids, `ziwei` 84, `bazi-pillars` 92, `bazi-sky` 43,
  each with what it names and the node that carries it), `termProp`, `bodyTermProp`, `sceneTerms`, `termsByKey`; `makeScene` refuses a malformed term. The four builders set terms from the payload's language
  independent keys (`western.ts`, `-transit`, `-grid`, `ziwei.ts`, `bazi.ts` for both 八字 pictures). `sceneToSvg` was not touched: it never reads `term`.
- **Web** (`apps/web/src/lib/`): `help/chart-terms.svelte.ts` (the scene's terms that resolve, loaded through the guides store only with the mode on), `charts/ChartLegend.svelte` ("What do these symbols mean?"),
  the (i) row in `charts/SceneFigure.svelte` (pinned mark, else the mark the keyboard reached), `charts/print-view.ts` (the print view switches it all off), `Hint` got `subject="chart"` for its footer,
  the `help` catalog area got the legend strings and the 20 group names (en, zh-CN, generated zh-TW).
- **Fixtures:** three small FIXTURE guides, `fixtures/packs/valid/chart-terms-{western,ziwei,bazi}` (scopes `western-astrology`, `ziwei`, `bazi`, each declaring its namespaces; draft, test words only). The core
  fixture test validates them like every folder there.
- **Docs:** ADR-0083, this file, `docs/CHART-TERMS.md` (a test keeps it identical to the constant), the M8 row of `docs/IMPLEMENTATION.md`.

## Tests

- Core `chartviz/terms.test.ts`: 21 tests. All 13 earlier chartviz files pass unchanged (232 tests; every golden byte-identical, `git status fixtures/` clean). The server privacy matrix
  `context/charts-export.test.ts` passes unchanged (43 tests).
- Web `charts/SceneFigure.terms.svelte.test.ts`: 8 tests (mode off asks for nothing; one request per list and scope; legend grouped, with deep links, opened and closed by keyboard; the (i) of a pinned
  mark with guide footer and Glossary link, moving and clearing; one tab stop, Tab onto the (i) from a reached mark; print view; axe; no guide for the namespace draws nothing).
  The web typecheck is green.
- Browser `e2e/tests/m84-chart-terms.spec.ts`: 8 tests, ran three times in a row (`--repeat-each=3`, 24 passed). The toggle-off sweeps of `m80-beginner-hint.spec.ts` and `m81-guides.spec.ts` now also visit the three
  chart tabs of a person with a birth and fail on any `[data-hint]`, legend button or guide request.
- The M7 and M8 browser specs re-run together with the new one (`m84`, `m71`, `m73`, `m74`, `m75`, `m76b`, `m7r`, `m61-a11y`, `m80`, `m81`, `m82-app-help`, `m82-app-help-mcp`): 99 passed, 4 skipped (the
  specs' own skips), none failed, on 2026-11-08 before the next sentence. Afterwards another agent's unfinished built-in guides (`packages/packs/guides/lenormand-glossary`, `playing-cards-glossary`,
  untracked) made the server refuse to boot (`PACK_INVALID`, a listed locale with no file), so every browser spec failed at start for a reason outside this slice; I did not touch them.

## The term list for the guide authors

`docs/CHART-TERMS.md`, one table per chart (term id, what it names, scene node). In short:

| Scope the guide serves | Namespaces it must list in `guide.yaml` |
| --- | --- |
| `western-astrology` | `planet`, `point`, `asteroid`, `angle`, `sign`, `aspect`, `house-system`, `motion` |
| `ziwei` | `ziwei-palace`, `ziwei-star`, `ziwei-hua` |
| `bazi` | `bazi-pillar`, `bazi-stem`, `bazi-branch`, `bazi-ten-god`, `bazi-element`, `bazi-nayin`, `bazi-stage`, `bazi-concept`, `bazi-solar-term` |

A guide that keeps the default `namespaces` covers none of these. Do not list `planet` in a 八字 guide (the sky ring uses the Western `planet:*` ids; two scopes on one namespace is a validator warning, and a
built-in guide must have none). Names of 紫微 and 八字 terms are Simplified (the calculation's key); put English, pinyin and Traditional spellings in `aliases`.

## Not verified, or not done

- **No screen reader** (VoiceOver, NVDA, TalkBack). Whether the (i) row is found after Tab from a mark, whether the legend's disclosure and its groups are read well, and how the popover is announced when
  it opens from a chart are UNVERIFIED by ear. axe cannot judge them.
- Only Chromium was run. Not WebKit (Safari does not focus a button on click: if a person reaches a mark by keyboard WITHOUT pinning, then clicks the (i) with the mouse, the row can go on the mouse down; a pinned
  mark is unaffected), not Firefox, not a real phone.
- **Content:** there is no chart-tradition text. With none of the three guides installed a chart picture shows no (i) and no legend (by design). The fixture words are test text, not a glossary.
- Not covered by a term, on purpose (`docs/CHART-TERMS.md`): house numbers and house subject matter, 亮度, the 长生 twelve gods of a palace, the 神煞 rows, stars a chart-data pack adds beyond the default
  placement (the 中州 stars), the 流年, the degree labels. A new id is added in `terms.ts`, in the doc and in a guide together; the test fails if the doc and the constant differ.
- The legend is not a replacement for the tables: the written details stay the text alternative and are unchanged.
- I did not look at the legend and the (i) row in screenshots at 390 px myself beyond axe and the e2e geometry; the owner has not seen them.

## Decisions for the orchestrator (or the owner)

1. **The pointer click pins the mark and shows the (i); it does not open the popover by itself** (ADR-0083 decision 1). Say if the owner wants it opened on pin.
2. **One (i) in a row under the picture**, not inside the SVG (decision 2): the marks keep ONE tab stop; the (i) is the next Tab stop after the picture, only while a mark with a resolvable term is pinned
   or reached. If "no added stop at all" is meant strictly, the alternative is a key on the focused mark that opens the explanation (WCAG 2.1.4 allows it only because it would be active on focus); ADR-0068 chose "no single-letter shortcut", so that is a new convention for the owner to accept.
3. **The set of terms** (ADR-0083, `docs/CHART-TERMS.md`) is mine: the 8 Western, 3 紫微 and 9 八字 namespaces, `bazi-ten-god:日主`, `bazi-concept` for row heads, `motion:retrograde`, 66 star names. The owner or
   the guide authors may want fewer; the closed list is one constant.
4. **zh-CN wording** of the legend strings and the 20 group names is mine (`这些符号是什么意思？`, `行星与日月`, `轴点`, `视运动` ...); it belongs in `docs/WORDING-REVIEW.md` when the owner next reads it (not
   edited: an owner document). zh-TW is generated.
5. **Release gate** (from M8.0, unchanged): a real VoiceOver, NVDA and TalkBack pass and a look in WebKit and Firefox before M8 is called done.

## Files to review

`packages/core/src/chartviz/{scene,terms,western,western-transit,western-grid,western-parts,ziwei,bazi}.ts` and `terms.test.ts`; `apps/web/src/lib/charts/{SceneFigure,ChartLegend,ChartPrint}.svelte`,
`print-view.ts`, `SceneFigure.terms.svelte.test.ts`; `apps/web/src/lib/help/{chart-terms.svelte.ts,Hint.svelte}`; `apps/web/src/lib/i18n/{en,zh-CN,zh-TW}/help.ts`;
`fixtures/packs/valid/chart-terms-*`; `e2e/tests/m84-chart-terms.spec.ts`, `e2e/harness/m84.ts`; `docs/adr/0083-chart-terms.md`; `docs/CHART-TERMS.md`.
