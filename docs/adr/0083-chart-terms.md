# ADR-0083: Chart terms: the hook between the chart pictures and the guides (M8.4a)

Status: accepted, 2026-11-08. Step M8.4a of `docs/ideas/m8-beginner-mode.md` (3.2, 3.3 rule 5, 3.6, 7). The pictures are [ADR-0064](0064-chart-scene-core.md) to [0070](0070-bazi-pictures-on-scenes.md) and
[0071](0071-static-chart-svg-export.md); the (i), the resolver and the guides are [ADR-0078](0078-beginner-mode-switch-and-hint.md), [0079](0079-guide-pack-kind.md) and [0081](0081-guides-in-the-web.md).
SPEC.md and README.md were not touched. This is the **hook** (code, tests, a fixture): no tradition text is written here. The glossaries of 紫微, 八字 and the Western chart are written
later as guide packs, from the list in [`docs/CHART-TERMS.md`](../CHART-TERMS.md).

## The contract

- **A scene node may carry `term`**, a language independent glossary id (`planet:mars`, `sign:aries`, `aspect:trine`, `house-system:placidus`, `ziwei-palace:命宫`, `ziwei-star:紫微`, `bazi-pillar:day`,
  `bazi-ten-god:正官`, `bazi-stage:长生`). It is an optional field of `Common` in `packages/core/src/chartviz/scene.ts`. The plan said "put a `data-term` on the glyph"; the scene model has no DOM attributes
  and a file must not have any (ADR-0071), so the field lives on the node and only the interactive renderer reads it. The role `term` (a 节气 on the 八字 ring) is another thing and is unchanged.
- **The set is closed and per chart.** `CHART_TERMS` in `chartviz/terms.ts` lists every id a picture can carry, with what it names and which node carries it, for `western` (54 ids), `ziwei` (84),
  `bazi-pillars` (92) and `bazi-sky` (43). `docs/CHART-TERMS.md` prints the same list for the guide authors, one table per chart; a test holds the two identical, id for id. Builders cannot put a stray
  id in a scene: they call `termProp(namespace, name)`, which returns a term only if the closed set has it, and `makeScene` refuses a malformed one (`bad_node`).
- **The namespaces chose the guide scope; nothing is hard coded in the web.** The scope of an id is the scope of the enabled guide that lists its namespace (SPEC 6.10, ADR-0081 decision 1). A guide for
  `western-astrology` lists `planet point asteroid angle sign aspect house-system motion`; one for `ziwei` lists `ziwei-palace ziwei-star ziwei-hua`; one for `bazi` lists `bazi-pillar bazi-stem bazi-branch
  bazi-ten-god bazi-element bazi-nayin bazi-stage bazi-concept bazi-solar-term`. A guide that keeps the default `namespaces: [<scope>]` covers none of them. The 八字 sky ring draws the Sun, the Moon and
  five planets with the same `planet:*` ids as the Western chart, so its (i) is answered by the Western guide, and a 八字 guide must not list `planet` (a namespace in two scopes is a validator warning).
- **A term NAMES a thing (P2).** The house SUBJECT MATTER, the "nature" of a star or a ten god, the 亮度 of a star and the strength of a placement are interpretation and have no term. `house-system:placidus`
  names how the houses were divided (on each house group, when houses are drawn); the house numbers themselves have none. `ziwei-palace:夫妻` allows the literal gloss "spouse" and nothing about a
  marriage; `ziwei-star:紫微` is a name and a category (one of the 主星). The guide text defines the word; the footer of every (i) and of the legend says it is not a reading of the chart.

## What the builders do

Terms come from the payload's own keys, never from displayed text, so they cannot depend on the language, the birth place or a privacy gate:

- **Western** (`western.ts`, `-transit`, `-grid`): signs by sign id; bodies, points, asteroids and angles by body id (`bodyTermProp`: `north_node` is `point:north-node`, `asc` is `angle:ascendant`; a body id outside
  the list has none); aspects by the aspect id (the wheel, the transit lines and the grid cells); the retrograde mark `motion:retrograde`; each house group `house-system:<system actually used>` (a polar fallback says
  porphyry). A planets-only wheel has the same terms as the full wheel for the keys it shares and none for houses or angles: the gate removes marks, it changes no term.
- **紫微** (`ziwei.ts`): a palace by the zh-CN role key of the payload (`palace.key`, or the period's `palaceKeys` in a period view); the 命宫, 身宫 and 来因宫 marks from the payload's flags; a star by `star.key`;
  the 四化 marks and 飞化 lines by kind (`化禄 化权 化科 化忌`). A payload from before the keys existed has no palace or star term (it is not guessed from a name that depends on the language).
- **八字** (`bazi.ts`): pillar, stem, branch and hidden stem, ten god (a pack that renames the 十神 gets no term for the new word), the element of a stem and of a bar, 纳音, 十二长生, the row heads and captions as
  `bazi-concept:<word>`, the 大运 strip; on the sky ring the month branches, the 24 节气 and the bodies.
- **Not covered, on purpose:** see `docs/CHART-TERMS.md` (the 亮度 labels, the 神煞 rows, stars a chart-data pack adds, the 流年). They have no language independent key in the payload.

## Nothing changes in a file (ADR-0071), the keys or the privacy gates

`sceneToSvg` builds each element from named fields, so `term` is not printed in any mode (light, dark, print, live or outlined text). The scene id is a hash of the keys and does not include it. Tests: every
golden under `fixtures/charts/golden/` is byte-identical; the file made from a scene is the same bytes as the file made from the same scene with every `term` removed, for all three themes and the outlined mode;
no term id appears in the output; the server's privacy matrix (`charts-export.test.ts`, 43 tests) passes unchanged. A term is a fixed id, so it adds no personal data.

## The web

- **`chartTerms(scene, on)`** (`lib/help/chart-terms.svelte.ts`) reads the scene's distinct terms (`sceneTerms`, never the DOM). With the mode on it asks the guides store for the guide of each namespace
  (`guides.ensure`: the list once, one view per scope, the requests of every Hint share them) and returns the terms that **resolve**. With the mode off, or in the print view, it asks for nothing and returns nothing.
- **The (i) of a mark** (`SceneFigure.svelte`): a row under the picture, `<span>term</span> <Hint/>`, for the pinned mark, else for the mark the keyboard last reached while focus is still in the figure (so that
  Tab from the mark lands on the (i) and the (i) does not vanish under the focus; it is forgotten when focus leaves the figure or Esc is pressed). A click pins (the existing model), so a click shows it too; the
  popover is the `<Hint>` unchanged apart from the footer, which says "chart" instead of "cards" (`subject="chart"`, `help.footer.chart`). A mark whose term no guide defines has no (i).
- **ONE tab stop for the picture stays.** The marks keep their roving `tabindex` (one mark has 0, the rest -1). The (i) is a separate button that exists only while a mark with a resolvable term is pinned or
  reached, in the document order right after the picture; it is not an (i) per glyph and nothing is added inside the SVG. A keyboard user pins with Enter and presses Tab; this is the one extra stop, and it is
  conditional. Not verified with a screen reader.
- **The legend** (`ChartLegend.svelte`, plan 3.3 rule 5): one button "What do these symbols mean?" under the picture (after the caller's chips), shown only if at least one term resolves. It is a disclosure
  (`aria-expanded`, `aria-controls`, a `hidden` panel) whose content is real text: groups by kind (`help.chart.group.<namespace>`, in the order of the closed list), each term as a link to its Glossary entry
  (`/library/glossary#<id>`) with its `short`, then the names of the guides it came from and the footer. Terms in the order of the picture; nothing is sorted by anything else or picked (P1).
- **Print, export and forced colours are unaffected.** `ChartPrint` marks the print view by context (`print-view.ts`) and the pictures read it, so no (i), no legend and no request there. The `.about` row and the legend
  are `display: none` in print media. The export dialog shows the server's bytes, unchanged. The (i) and the popover keep the forced-colours rules of ADR-0078. The tables that are the text alternative are untouched.
- **Catalogs:** the `help` area (lazy, fetched by the first mode-on picture) gained the legend button, the 20 group names and the chart footer, in `en`, `zh-CN` and the generated `zh-TW`.

## Decisions, and what the owner may want otherwise

1. **A pointer click pins the mark and shows the (i); it does not open the popover by itself.** A popover that opens from a click on a mark would appear under the picture, away from the pointer, and cover the
   picture on a short screen. The person presses the (i). (The plan's wording, "opens the same popover", reads either way.)
2. **The (i) is one button in a row under the picture**, not a button inside the SVG: the plan's "a marked `<g>` becomes a focusable button" would have made every glyph a tab stop or needed a second roving
   model on top of ADR-0068's. The brief's "no added tab stops" is read as: the marks, the roving model and the picture's single stop are unchanged.
3. **`bazi-ten-god:日主`** is in the ten-god namespace because the ten-god row prints it; **`bazi-concept`** holds the row heads and captions (十神, 天干, 地支, 藏干, 纳音, 十二长生, 大运, 五行).
4. **The star list is the default placement** (14 主星, 14 辅星, 38 杂曜, iztro 2.6.4), and the tests check it against 52 real charts. A star a chart-data pack adds has no term until it is listed.

## Tests

Core `chartviz/terms.test.ts` (21): the closed list, the doc, malformed terms, per-chart terms, closed membership, determinism, languages, the withheld place, no key or id change, no serialiser prints a term, the
star, 纳音, stage and ten-god lists against real payloads. Web `SceneFigure.terms.svelte.test.ts` (8). Browser `e2e/tests/m84-chart-terms.spec.ts` with three FIXTURE guides imported through the real route
(`fixtures/packs/valid/chart-terms-*`), and the toggle-off sweeps of `m80` and `m81` extended to the chart tabs.
