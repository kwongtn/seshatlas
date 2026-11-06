# M7 ideas: chart SVGs (draw, show on profiles, export)

Status: **Owner confirmed all defaults on 2026-11-06 (section 13, every question: default a). Built 2026-11-07 (M7.0 to M7.7; the LATER items of section 7 and 4 are not built)**; what was built is in ADR-0064 to ADR-0077. Written as ideation, 2026-11-06 for the owner, who defined M7 as "generation,
exports and display of SVGs (or even better, interactive SVGs) for professionals and beginners, e.g. 紫微斗数 and the Western natal
chart, also shown on the person pages". Facts about this repository come from reading the files named below on 2026-11-06; nothing
was run. Facts about other software come from a handful of searches (vendor pages, READMEs) and general knowledge: treat them as
orientation, not as a survey. Section 13 has the questions. M8 (beginner mode, tooltips) is planned elsewhere; M7 only leaves room for it.

## 1. Summary and recommendation

- **What M7 should be.** One pure, deterministic **chart scene builder** in `packages/core` (payload + options + style in, a typed
  tree of shapes out, with a stable key on every glyph and label), two serialisers (Svelte DOM for the app, an escaped SVG string for
  files), and three chart families on top: the Western wheel (with aspect grid and tables), a 紫微 4x4 palace chart, and 八字
  pillars. The app keeps the accessible tables as the source of truth; the picture is an extra view of the same numbers.
- **"Interactive" means: interactive in the app, static in the file.** Hover, focus, pin, layer toggles and keyboard live in Svelte,
  which owns the events. A downloaded `.svg` has no script (viewers, mail and chat tools drop it, and a script in a diary export is a
  risk with no upside). A self-contained interactive **HTML** file is the honest answer for "send someone an interactive chart"; put
  it LATER (section 7).
- **Exports are server-made, gated and recorded**, like the chart copy of ADR-0050: `chartsMayLeave` and `chartPlaceMayLeave` (N1)
  decide what the picture may contain, names are redacted, one `export_records` row with `chart_ref` is written. The on-screen chart
  is the owner's own screen and not an export (ADR-0050, ADR-0056).
- **Text as outlines is the key technical bet.** The server image (`node:24-bookworm-slim`) has no fonts, so sharp/librsvg cannot
  draw 紫微 text or astrological glyphs today, and many tools substitute fonts in an SVG file. Glyphs as path data and CJK text as
  bundled outlines make the SVG look the same everywhere and let sharp make PNG with no system fonts. This is the main unknown (12).
- **Pluggable:** "chart style packs" (palette, glyph paths, layout parameters, labels) as validated YAML, one or more installed, the
  person picks (section 9). No code and no raw SVG in a pack.
- **Leave out of M7:** script inside exported SVG; a stored image cache (thumbnails are drawn live, so purge needs no new path);
  MCP image tools; chart images in prompts; synastry, composites, progressions, midpoints, harmonics, Vedic charts; a PDF library;
  the M8 glossary text itself; any "strong/weak", "good/bad" marks (P2).
- **Effort:** about 30-38 agent-days for M7.0 to M7.7; thinnest useful cut about 20-24 (section 11). Medium-low confidence; the
  unknowns are the outline pipeline, 紫微 飞化 data and touch targets on a phone.
- **Top 3 risks:** (1) an exported picture reveals more than the owner allowed (birth place to ~1 km through the Ascendant, N1;
  names in alt text and file names; hidden `data-` values). (2) Fonts and glyph licensing: tofu boxes in PNG and in other tools, or a
  glyph source whose licence does not fit. (3) Scope: three chart families times two themes times three formats; keep the scene
  model small or M7 never ends.

## 2. What exists today

| Piece | Where | State |
|---|---|---|
| Western wheel | `apps/web/src/lib/charts/ChartWheel.svelte` (350 lines), geometry in `wheel.ts` (180) | Hand-written SVG inside a Svelte component. Sign ring, 12 house spokes, planets with ticks and nudged labels (`layoutBodies`), aspect lines that differ by colour **and** dash. `aria-hidden`, no hover, no focus, no zoom, no export. Glyphs are Unicode text with the text-presentation selector (`BODY_GLYPHS`, `SIGN_GLYPHS`). Always drawn (2026-11-06): without houses it is a planets-only wheel from 0 Aries; one switch, "Show written details", sets names on the wheel versus glyphs only. Tokens only, so dark mode follows. |
| Western tab | `WesternChart.svelte` (191), `PositionsTable`, `HousesTable`, `AspectsTable` | Tables are the source of truth. Wheel switch kept in `localStorage`. No aspect grid, no element or modality counts, no transit ring (transit data is in the payload). |
| 紫微 | `ZiweiChart.svelte` (397), `payload.ts` (`PALACE_CELL`, `neighbour`) | Table, plus a 4x4 grid made of **HTML + CSS grid**, not SVG: one tab stop, arrow keys follow the geometry, centre 2x2 holds the summary. Periods (大限 .. 流日) are rows of one table. No lines, no 三方四正, no 飞化, no 四化 marks beyond text. |
| 八字 | `BaziChart.svelte` (233) | Tables: pillars, 十神, 藏干, element counts, 大运 cycles, 流年. Phone layout via `StackedRows.svelte`. |
| Container | `EntityCharts.svelte` (366), mounted by `lib/entities/EntityDetail.svelte` (line 287) | "Birth charts" section below "Derived charts": ARIA tabs 紫微 / 八字 / Western, as-of date, states (`chart_states`) with exact fixes, gated Copy. |
| Payloads | `packages/core/src/providers/{ziwei,bazi,western}.ts` | Plain JSON, deterministic, rounded (0.01 deg). Western: bodies with longitude, sign, retrograde, house; cusps; angles; aspects with orb; `transit` and `transit_to_natal`; `labels` per locale from the pack. 紫微: 12 palaces (stem, branch, 主星/辅星/杂曜 with 亮度 and 四化 label, 长生/博士/将前/岁前, 大限 range), five period objects with `palaceNames[12]` and `mutagen[4]`. 八字: pillars, 日主, counts, 大运, 流年. |
| Gates | `chartsMayLeave`, `chartPlaceMayLeave` (`packages/core/src/bundle/render.ts`), `ChartError` (`providers/chart.ts`) | Used at four egress sites: bundle, chart copy (`apps/server/src/context/charts-copy.ts`), `{{western.*}}`, MCP `get_entity_chart`. `withhold_place` computes a planets-only Western chart. |
| Export record | `ChartRef` in `packages/core/src/domain/export.ts`; `export_records.chart_ref` | `{kind: 'entity_chart', providers, as_of, language}`; destination `clipboard`. Optional field, so extending it is additive. |
| Server | `sharp` ^0.35.5 (photo re-encode), headers in `apps/server/src/http/security.ts` | Document CSP `default-src 'self'`, `img-src 'self' blob: data:`, styles by hash only, `object-src 'none'`; API responses `default-src 'none'; sandbox`, `nosniff`, CORP same-origin. `deploy/Dockerfile` installs **no fonts**. |
| Theme | `apps/web/src/lib/styles/tokens.css` | Colours are `light-dark(...)` tokens; `data-theme` toggle; contrast tested in `tokens.test.ts`. `@media print` only hides nav. No `forced-colors` rules. |
| Tests | `wheel.test.ts`, `ChartWheel.svelte.test.ts`, `EntityCharts.svelte.test.ts`, `e2e/tests/m6-*.spec.ts`, goldens in `fixtures/providers/golden/` | Pattern to copy: `toMatchFileSnapshot`, same input gives same bytes. |

**Reused as is:** every payload, the gates, the export-record path, `ScrollRegion`, `StackedRows`, the tab and settings machinery,
the tokens, the geometry helpers (`wheelAngle`, `polar`, `sectorPath`, `layoutBodies`, `PALACE_CELL`, `neighbour`), the pack
installer and validator, the golden-file test pattern, Biome/axe/Playwright set-up.

**Missing:** a scene model independent of Svelte; any file export (SVG, PNG, PDF, print view); path glyphs; aspect grid; element
and modality table; interaction and keyboard on the wheel; 紫微 as SVG with lines; 飞化 and 三方四正 logic; a language-independent
key for 紫微 stars (the payload carries names in the payload language, so `en` names differ from `zh-CN`); style packs; print and
high-contrast styles; fonts in the image; a person-page summary card; any export test matrix.

## 3. Who it is for

| Need | Hobbyist / beginner | Professional | What we do |
|---|---|---|---|
| Understand what a mark is | Names next to glyphs, a legend, later tooltips (M8) | Glyphs only, no clutter | `density` parameter in the scene (`glyphs` / `labelled` / `full`); every mark has a stable key (M8 hooks, section 5.4) |
| Trust the numbers | "Show me the table" | Degrees, minutes, orbs to 0.01, house system named | Tables stay primary; chart footer names ephemeris, house system, zodiac, orb preset, pack and school |
| Switch conventions | Defaults just work | House system, zodiac, ayanamsa, orb preset, school | Already in Settings (ADR-0055); the picture reads the payload's options and prints them |
| Declutter | Few layers on by default | Everything on, minor aspects, extra bodies | Layer toggles, remembered per viewer (`localStorage`, in try/catch) |
| Share | One image to post or print | SVG to edit in Illustrator/Inkscape, PNG for slides, PDF for a client | Static SVG (outlined text by default), PNG, print view; layer ids on groups |
| Compare in time | Today's transits as a ring | Transits, 大限/流年/流月 overlays, progressions | Transit ring SHOULD (data exists); 紫微 period overlay SHOULD; progressions LATER |
| Compare people | Rare | Synastry, composite | LATER (needs a second chart and cross-aspects; nothing in the providers) |
| Read quickly | Big, calm, touch friendly | Dense, mouse, many windows | Responsive viewBox; wheel and grid scale; phone keeps stacked cards plus an "open full chart" view |
| Accessibility | Screen reader gets the same facts | Keyboard-only workflow | Table alternative on every chart, roving-tabindex keyboard model (5.2), reduced motion, forced colours |
| Privacy | "Can I share this safely?" | Client confidentiality | Same gates as every export, a preview of the exact bytes, a plain warning (8.4), no names in file names |
| Honest tone | No fortune-telling | Same | Footer "calculation, not an interpretation" on every picture (P1, P2); no judgement marks |

## 4. Chart catalogue

Level: **MUST** = M7 is not done without it; **SHOULD** = in M7 if the budget holds; **LATER** = designed for, not built.

### 4.1 Western natal wheel

Layout: house 1 at 9 o'clock, longitudes counter-clockwise (as today); outside in: sign ring, degree ticks, planets, house ring,
aspect circle. Conventions I would follow (from general knowledge of astro.com-style wheels and the AstroChart library's
radix/transit model; not verified against their output): glyphs with degree and sign beside them, retrograde mark, angles as heavy
spokes, aspect lines inside the inner circle coloured and dashed by type, an aspect grid as a triangle below the wheel.

| Item | Level | Notes |
|---|---|---|
| Wheel from the scene (parity with today's picture, now in core) | MUST | Same numbers, same `layoutBodies`; adds keys, `<title>`/`<desc>`, density |
| Path glyphs for 12 signs, 10 bodies, nodes, Lilith, Chiron, 4 asteroids, 5 aspects, retrograde mark | MUST | Replaces Unicode text glyphs (phones lack some; fonts differ) |
| Aspect grid (triangle: body x body, glyph + orb) with table twin | MUST | Pure function of `natal.aspects`; same data as `AspectsTable` |
| Positions / houses / angles tables | MUST | Exist; M7 only aligns keys and the "same text as the picture" rule |
| Planets-only variant when houses are unavailable or `place_withheld` | MUST | Sign ring from 0 Aries at 9 o'clock, no house spokes, no angles. The on-screen wheel already does this since 2026-11-06 (ADR-0055); the exports still need it (N1) |
| Hover/focus a body: its aspects stay, the rest dim; pin with Enter/click | MUST | Section 5 |
| Layer toggles: signs, houses and numbers, angles, aspect lines (major / minor), degrees, retrograde marks, aspect grid | MUST | Defaults: all but minor aspects and degrees |
| Element and modality counts (fire/earth/air/water, cardinal/fixed/mutable), as a small table and bars | SHOULD | Arithmetic over signs; counts only, no reading |
| Transit ring from `payload.transit`, with `transit_to_natal` aspects (outer ring, own glyph tint, as-of date in the footer) | SHOULD | Data is already in the payload; this is the cheap "bi-wheel" |
| Zoom buttons (1x, 2x) with pan by scrolling the container | SHOULD | Dense clusters; native pinch also works |
| Reading-page transit wheel (no houses) | LATER | Data exists (`SkyPanel`) |
| Synastry / composite bi-wheel | LATER | Needs a second natal chart and cross-aspects |
| Midpoints, harmonic charts, dignity tables, fixed stars, parts | LATER | New calculations, and dignities lean towards interpretation |
| Vedic square charts (North / South Indian) | LATER | Sidereal option exists (ADR-0051); a new layout family, a good first style-pack-selectable layout |

### 4.2 紫微斗数 chart

Layout: the classic 4x4 grid, twelve palaces around the edge (巳午未申 across the top, 寅丑子亥 along the bottom, as `PALACE_CELL`
already has), centre 2x2 for the summary (命主, 身主, 五行局, 阴阳男女, lunar and solar dates, 干支, options). Each cell: palace
role and 干支 at the base, 主星 large with 亮度 and 四化 mark, 辅星 and 杂曜 smaller, 长生十二神 and 大限 age range in the corners.
Practitioners (文墨天机, react-iztro) show the star names in **vertical columns**; CJK characters are square, so we can lay them
out ourselves (no reliance on `writing-mode`). react-iztro, from its README: period buttons in the centre re-label the palaces
with the period's names and 四化; clicking a palace stem shows the 四化 it sends out, coloured 禄 red, 权 blue, 科 green, 忌 black,
a bar marking 自化; lines for 三方四正 are drawn in the centre and follow the smallest period selected. Its README does not say
whether it renders SVG or HTML.

| Item | Level | Notes |
|---|---|---|
| 4x4 SVG grid from the scene, replacing the HTML grid view (table stays) | MUST | Reuses `PALACE_CELL` and the arrow-key model |
| Layout variants: horizontal text (as today) and vertical star columns | SHOULD | One scene builder, a `layout` parameter that a style pack may choose |
| 四化 marks (禄权科忌) as glyph **and** text, 亮度 as text, body palace and original-palace marks | MUST | Colour never the only cue; conventional colours as the default style |
| 三方四正 highlight on select: the palace, its opposite (对宫, index + 6) and the two trines (index +-4), outlined, with lines to the centre or between cells | MUST | Pure index arithmetic on the 12 positions |
| Period switch (大限 / 小限 / 流年 / 流月 / 流日 / 流时): palaces show the period's role names (`palaceNames[i]`) and the period's four 四化 | SHOULD | Payload already holds all five; choosing a 流年 is the existing `as_of` query |
| 大限 age range in every cell | MUST | `palace.decadal.range` |
| 飞化 (palace stem flies its 四化 to the palaces holding those stars), lines + target marks | SHOULD | Needs the active 四化 table (pack) and a star-to-palace index; **not in the payload today** (see 12). Pure function once the table is passed in |
| 神煞 rows (博士 / 将前 / 岁前) on or off | SHOULD | In payload; clutter control |
| Star brightness colouring, school differences | MUST (shown), LATER (editing) | Pack data already decides these (ADR-0052) |
| 流年 / 大限 side-by-side timeline strip | LATER | |
| 飞星派 / 三合派 specific layouts | LATER | ADR-0052 declines these schools' tables |

### 4.3 八字 pillars

On screen the **HTML table is the better chart**: semantic, searchable, accessible. The SVG exists for sharing and print.

| Item | Level | Notes |
|---|---|---|
| Four-pillar table: columns 年 月 日 时; rows 十神 (stem), 天干, 地支, 藏干 with their 十神, optional 纳音 and 十二长生 (settings) | MUST | Day pillar marked 日主, not "judged". Right-to-left order (时日月年) as a layout option, since practitioners read both |
| 大运 strip: ten cycles, 干支, 十神, 虚岁 range, years, direction and start age; current cycle marked | MUST | `da_yun`, `liu_nian.da_yun_index` |
| 流年 box for the as-of year | MUST | Exists as text |
| Element counts as bars (visible, with 藏干), with the element character | SHOULD | Five conventional colours as default style; counts only, no 强弱 (ADR-0046) |
| 五行 colour per character, 阴阳 mark | SHOULD | Style-pack palette |
| 空亡, 神煞, 合冲刑害 relations | LATER | New calculations; not in the providers |

## 5. Interactivity and accessibility

### 5.1 Behaviour

| Interaction | Behaviour |
|---|---|
| Hover / focus a mark | Tooltip with the table row's text (name, sign and degree, house, retrograde). Native `<title>` as the no-script fallback in every serialisation. |
| Click / Enter / Space | **Pin**: the mark and everything linked to it stay lit (Western: its aspect lines and partner bodies; 紫微: 三方四正 cells and, if on, 飞化 lines). Esc or clicking the background clears. |
| Click an aspect line or grid cell | Both bodies lit; the caption line says "Sun trine Moon, orb 1.23 deg". Lines get an invisible 12 px wide hit stroke. |
| Click a sign or house | Lights the bodies in it. |
| Layer toggles | A fieldset of checkboxes under the chart (real HTML controls, labelled), changes `hidden` on groups. |
| Zoom | Buttons 1x / 2x; the container scrolls (`ScrollRegion`). No custom wheel-zoom hijacking, native pinch stays. |
| Period switch (紫微) | Segmented control, same component as the existing view switch. |
| Nothing is chosen for the person | No default pinned mark; 命宫 and the angles are labelled but not highlighted (P1/P10 spirit). |

### 5.2 Keyboard and screen reader

- One tab stop for the chart, **roving tabindex** inside (the 紫微 grid already works this way). Western: Left/Right move to the
  previous/next body in longitude order, Home/End first/last, Up/Down jump between the body list and the aspect list. 紫微: arrows
  follow the grid (`neighbour`), Home goes to 命宫. Enter/Space pins, Esc clears. No single-letter shortcuts (WCAG 2.1.4).
- Hit areas at least 24x24 CSS px (WCAG 2.5.8). On a 340 px phone the wheel is about 0.85 px per unit; two bodies 7.5 degrees apart at
  radius 154 are about 20 units, too close. Remedy: a **chips row** (one real button per body) under the wheel is the precise
  selector on touch; tapping the picture picks the nearest mark.
- Structure: `<figure>` with a visible caption; the `<svg>` gets an accessible name and a `<desc>` that states the facts in one
  sentence (e.g. "Western natal wheel, Placidus houses, tropical, 10 bodies, 14 aspects; the tables below hold every number").
  Interactive marks are focusable `<g>` elements with `role="button"` and `aria-label` equal to the table row. `role="graphics-document"`
  and `graphics-symbol` are the ARIA graphics roles; support in screen readers is uneven (vendor docs I read, e.g. Telerik's, rely
  on them), so **the table is the real alternative** and a "Skip to table" link sits above the chart. Static exports use
  `role="img"` + `<title>` + `<desc>`.
- Every chart has a text twin: the aspect grid has the aspects table, the 紫微 grid has the palace table, the wheel has positions.
  The picture never carries a fact the text lacks (the rule ADR-0055 already states).
- Live region (`aria-live="polite"`) announces the pinned item, as the as-of change does today.

### 5.3 Visual modes

| Mode | Approach |
|---|---|
| Light / dark | Scene nodes carry a **tone** (`ink`, `muted`, `line`, `fill.sign.alt`, `aspect.trine`, `element.fire`...), not a colour. In the app a tone maps to `var(--c-*)` (so `light-dark()` follows the theme). In a file it maps to a literal hex from the chosen palette, because `light-dark()` and `var()` do not survive other tools. |
| Print | A print palette (black on white, patterns instead of hues; aspects keep their dashes). A `/print` route with `@page`, no nav, header block; browser "Save as PDF" gives the PDF (section 7). |
| High contrast | `@media (forced-colors: active)`: strokes `CanvasText`, active mark `Highlight`; also a style-pack palette with 7:1 pairs. Lines keep 3:1 (WCAG 1.4.11). |
| Reduced motion | No animation by default; the only motion is a 120 ms opacity change on highlight, off under `prefers-reduced-motion`. |
| Colour not alone | Aspects differ by dash (exists), 四化 by character, elements by character. A test checks every tone pair is distinguishable by a non-colour cue. |

### 5.4 Room for M8 (beginner mode), not built in M7

- Every glyph, label, line and cell has `key` like `western.body.sun`, `western.sign.aries`, `western.house.4`,
  `western.aspect.sun.trine.moon`, `ziwei.palace.午`, `ziwei.star.紫微`, `ziwei.mutagen.ji`, `bazi.pillar.day`, `bazi.god.七杀`.
  Keys are language independent and the same across charts; a glossary falls back from `western.body.sun` to `western.body`.
- In the app the key is `data-key` on the element and a DOM `id` made from an instance prefix plus the key (several charts can
  share a page: the person-page card and the chart tab). Prefix: Svelte `$props.id()` in the app; in core, a content hash, never
  `Math.random` (the P1 guard forbids randomness outside `ids.ts`, `auth/`, `oauth/`).
- Every mark has a **short** and a **long** accessible text slot in the catalog (`chart.key.<key>.short|long`), M7 fills `short` with
  names only; M8 fills `long` with definitions (definitions only, never meanings: P2).
- The scene builder takes `density: 'glyphs' | 'labelled' | 'full'` and `learning: boolean` (always-on legend, larger hit areas). M7
  exposes `density` as a style choice; M8 binds it to the toggle. An info-icon is a button anchored to a node key, so it needs no
  change to the scene.

## 6. Architecture

| Option | What | For | Against |
|---|---|---|---|
| A. Pure functions in `packages/core` | `buildScene(payload, opts, style) -> Scene`; `sceneToSvg(scene, mode) -> string`; Svelte draws the same `Scene` | One drawing for the app, server exports, CLI, tests; deterministic goldens; no DOM needed; browser-safe like the rest of core | A scene model to design; interaction still needs Svelte |
| B. Svelte components only (today) | Drawing code in `.svelte` files | Fast to extend a single chart | No server export without a headless browser or a second implementation that drifts; hard to snapshot; style packs cannot reach it |
| C. Hybrid | A, with **Svelte owning events and focus**, the scene owning geometry, text, keys, roles | Gets both; the current wheel code ports almost line by line (`wheel.ts` is already pure) | Two serialisers must agree (test: DOM output and string output of one scene have the same keys and text) |
| D. Adopt `@astrodraw/astrochart` | MIT, "pure SVG, zero-dependency", radix + transit + aspects, click handlers, replaceable symbols, about 50 KB | Quick Western wheel | Renders into a DOM node by element id (browser only; a server export would need jsdom); its docs page says nothing on accessibility; no 紫微 or 八字; no style-pack or determinism story. Not read in depth. **Not recommended**; borrow its layer vocabulary only |

**Recommendation: C.** Core gets `packages/core/src/chartviz/` (name open) with `scene.ts` (node types: `g`, `path`, `line`,
`circle`, `rect`, `text`; each with `key`, `tone`, optional `role`, `label`, `links`), `western.ts`, `ziwei.ts`, `bazi.ts`,
`glyphs.ts`, `svg.ts` (serialiser), `grid.ts` (aspect grid), and tests. The node set is closed: a style cannot add a node type.

- **Glyph strategy: paths, not fonts.** About 45 glyph outlines on a 24x24 box (12 signs, 10 bodies, nodes, Lilith, Chiron, four
  asteroids, five aspects, retrograde, 四化 marks). Source: draw our own (CC0, plain strokes), or take outlines from an OFL
  symbols font (Noto Sans Symbols is a candidate; **licence and coverage not checked**). Inline `<path>` at each use, no `<use>`,
  no `<defs>`, for the widest tool support; the cost is a few KB per file.
- **CJK text.** Layout is ours: CJK characters are one em wide, so a star name is a column of characters placed at fixed steps;
  Latin runs use a small table of advance widths for the digits and few letters we print. Two output modes: **live text** (a
  `<text>` per run, font stack with CJK fallbacks, selectable, may be replaced by a tool's font) and **outlines** (build-time subset
  of the closed vocabulary from an OFL CJK font, SC and TC variants because 禄/祿 differ: about 400 distinct characters, a few
  hundred KB of path data in the repository, roughly 50-100 KB per exported chart; **estimate, not measured**). User free text (a
  name in the header) cannot be outlined unless its characters are in the subset; the outlined mode therefore shows no free text.
- **Determinism.** Round every coordinate to 2 decimals before printing; sort attributes; fixed element order; ids from a hash of
  keys; no timestamps, no `Math.random`, no `Date.now`. Goldens beside the providers' (`fixtures/charts/golden/*.svg`, via
  `toMatchFileSnapshot`). Trig differences between CPUs can only matter at a rounding boundary, so also compare scenes with a
  tolerance in one test.
- **Performance.** Scene build is trivial (45 aspect pairs, 100 with transits; 紫微 about 12 x 15 labels, so one to two thousand
  nodes). The risk is layout quality (label collisions), not CPU. Hover state is a Svelte `$state` of one active key and classes on
  groups; no re-layout. Server PNG: sharp rasterising a 3000 px SVG is expected to take a few hundred ms; **not measured**.
- **Security of the rendering path.** Svelte renders scene nodes with `{#each}` and attributes, never `{@html}`; the string
  serialiser escapes `& < > " '` in every text and attribute, rejects control and bidi characters, and prints numbers it formatted
  itself. Inline `style="..."` strings are avoided (CSP allows style attributes only by hash); use presentation attributes and
  classes.

## 7. Export formats

| Format | How | Notes | Level |
|---|---|---|---|
| **Static SVG** | `sceneToSvg(scene, {mode:'file'})`: one `<svg>`, `viewBox`, `xmlns` only; `<title>`, `<desc>`; groups named as layers (`id="signs"`, `"houses"`, `"aspects"`, `"bodies"`); literal hex colours; no `<script>`, no `<style>` with `@import`, no `href`/`xlink:href`, no `<image>`, no `<foreignObject>`, no `<metadata>`, no comments, no external fonts | Opens in browsers, Inkscape, Illustrator, Figma, Affinity. Text mode: outlines (default) or live text with a CJK font stack | MUST |
| "Interactive" SVG, CSS only | `:hover` rules inside the file and `<title>` tooltips | Works only in a browser that opens the file directly; nothing in `<img>` or chat tools; no keyboard. Little gain over `<title>` | LATER (maybe never) |
| "Interactive" SVG, with script | `<script>` in the file | **Do not.** Section 8.3 | No |
| Self-contained **HTML** | One `.html`: inline SVG + one inline script (hover, pin, layers, keyboard) + inline CSS; a `<meta http-equiv="Content-Security-Policy">` with `default-src 'none'` and the hash of the one script; no network; same gates and record | The safe way to hand over "an interactive chart". Needs a sandboxed preview (the app's CSP and `srcdoc` iframes interact; to be designed) | LATER (M7.8) |
| **PNG** | Server: scene -> outlined SVG -> `sharp(Buffer.from(svg), {density})` -> `.png()`; sizes 1200 / 2400 / 4096 px on the long side (about 300 dpi for 8 in at 2400); cap 4096 and `limitInputPixels`; sRGB; no metadata (sharp strips by default); transparent or paper-coloured background | Because the SVG is outlined, **no system fonts are needed** in the image. Only ever rasterise SVG we produced (librsvg can follow external references in hostile files) | SHOULD |
| **PDF** | M7: print view + browser "Save as PDF" (zero dependency, vector, fonts handled by the browser). Later: a server PDF with a library such as `pdfkit` or `pdf-lib` (versions and CJK font embedding to be checked with `npm view` and a prototype) | PDF generation by headless browser is too heavy for this image | SHOULD (print view), LATER (server PDF) |

- **File names:** `seshatlas-western-wheel-2026-11-06-<6 hex>.svg` (kind, as-of date, short hash of the export id). No person name, no
  birth date, no place: file names land in download lists, cloud sync and chat. The dialog may let the person type a name.
- **Metadata:** none (no editor namespaces, no timestamps, no absolute paths, no generator string). `<title>`/`<desc>` carry the
  redacted label and the facts shown.
- **Size limits:** scene at most 5,000 nodes and 2 MB of SVG; PNG at most 4096 px per side; one export at a time per process;
  10 s budget. Over a limit: a plain refusal that says which.
- **Recommendation:** M7 ships static SVG (outlined by default), PNG, and the print view; HTML export is a labelled follow-up; no
  script in `.svg`.

## 8. Privacy and security

### 8.1 Gates on every egress (SVG, PNG, HTML, print, MCP, composer)

| Check | Rule | Where |
|---|---|---|
| Entity may leave | `resolveProfile(...)` ok; else `409 CONSENT_REQUIRED` | as `copyEntityChart` |
| Chart may leave | `chartsMayLeave(profile, options, coarsen)`; else `CHARTS_WITHHELD` | the planets, 紫微 and 八字 all pin the birth date and time |
| Place may leave | `chartPlaceMayLeave(profile, options)`; if not, build with `withhold_place`: **no cusps, no angles, no house numbers, no Asc/MC marks**, the planets-only wheel, and a visible line "the birth place is not part of this export" | N1; applies to the wheel, the aspect grid rows that mention angles and the house table. 紫微 and 八字 use no place, but `true_solar_time` prints a shift (open item N9) |
| Names | The builder never sees an entity name. The server passes a `label` string already run through the redactor (pseudonym, or none) | names in `<title>`, `<desc>`, header, file name |
| Free text from packs | Labels from method and style packs are plain lines (the validator's L3/L4 rules); the serialiser escapes anyway | |
| Record | One transaction: `export_records` row (`destination: 'file'`, `bundle_hash`, `bytes`, `redaction_profile`, `chart_ref` extended with optional `format`, `view`, `style` and `text_mode`) + audit event `entity.chart_export`. Neither holds the picture, a name or birth data | as ADR-0050 |
| Failure | Fail closed: if the record cannot be written, nothing is returned | |
| Scope | Own live entity, else 404 (multi-user safe: `uid(req)`) | |
| MCP and composer | **No image tool in M7.** `get_entity_chart` stays text. If an image tool is added later it passes the same gates, MCP's always-on name redaction, and an extra permission. Pictures are not prompt variables | |

### 8.2 What a picture reveals (say it in the dialog)

- Planets alone give the birth **date** (the Moon moves 13 degrees a day) and, with the Sun and inner planets, the time within
  hours. Hence the `keep_birth_data` rule, and no coarsened dates.
- Ascendant + Midheaven + time give the birth **place** to about 1 km (N1: the review recovered London, Singapore, Tokyo, Sydney).
  Hence `keep_locations`.
- 紫微 reveals the lunar birth date, the 时辰 (two hours), the year 干支 and the gender used (大限 direction); 八字 the 时辰 and, through 大运
  direction and start age, the gender and the day within about a day. They need `keep_birth_data`, the same as their text.
- A picture can carry **more than it shows**: `data-*` attributes with full-precision longitudes, element ids, `<metadata>`. The file
  serialiser omits all `data-*` and prints only the rounded values that appear on the face (a test greps the output).

### 8.3 SVG and script

- Browsers do not run script in an SVG shown through `<img>`, but do run it when the same file is opened directly or in an
  `<iframe>`/`<object>`. This is the well-known SVG XSS pattern (GitLab and many other trackers have had it); the usual defences are
  rasterising, CSP, `sandbox`, and `Content-Disposition: attachment`. Mail, chat and many viewers drop or ignore script, so an
  "interactive" `.svg` silently becomes a static one, and a recipient who does get a script prompt has reason to distrust it.
- The app's own handling stays strict: exports are served from `/api` with `default-src 'none'; sandbox`, `nosniff`,
  `Content-Disposition: attachment`; the in-app **preview is the exact bytes in an `<img src="blob:...">`** (allowed by `img-src`),
  which also guarantees what you see is what leaves.
- Because the serialiser builds from a closed node set and escapes all text, there is nothing to "sanitise"; a test rejects any file
  containing `<script`, `on[a-z]+=`, `href`, `javascript:`, `<foreignObject`, `<image`, `@import`, `url(` with a non-fragment target.
- Sanitising third-party SVG is not offered. Style packs carry path data, not SVG (section 9).

### 8.4 Warning copy (draft, en; zh-CN and zh-TW to match)

> "This picture shows the birth date and time of {name or 'this person'}. [If houses are shown:] The Ascendant and Midheaven also
> show where they were born, to within about a kilometre. Anyone who gets the file can read these. This export is recorded in
> 'What has left the system'. The file has no name, no location text and no hidden data."

The dialog shows the preview, the three choices that change what the picture reveals (header: none / label / full; houses on/off if
allowed; text as outlines), and a button that says "Download SVG". Choices that the gates forbid are disabled with the reason.

## 9. Pluggability: chart style packs

Owner rule: pluggable as much as possible, several packs per adapter, the person chooses (ADR-0045). Proposal: a style is a **method
pack with `adapter: chart-style`** (`input_kind: chart`), so the installer, zip limits, `licence` field, "Method packs" list and
active-pack selection are reused. A style never changes a calculation; it changes only how the same payload is drawn.

| File | Content | Hard limits (validator) |
|---|---|---|
| `palette.yaml` | tone -> `{light, dark, print}` hex colours; aspect, element, 四化 tones | `#rrggbb` only; contrast checks against the paper tone (3:1 for lines, 4.5:1 for text); every required tone present |
| `glyphs.yaml` | glyph key -> `{d, box: 24}`; may replace any built-in glyph | `d` uses only `M L H V C S Q T A Z` (and lower case), numbers only, at most 400 segments, at most 4 KB each, at most 128 glyphs; re-serialised by us, never copied through |
| `layout.yaml` | named parameters for a **built-in** layout: ring radii ratios, stroke widths, dash patterns, `ziwei.text: horizontal|vertical`, `bazi.order: ltr|rtl`, which rings exist, default density and layers | numbers in ranges; enumerated values only; no expressions |
| `labels.yaml` | locale -> short labels (abbreviations of signs and bodies, "Asc"/"MC", legend words) | one plain line, at most 40 characters, no control or bidi characters, at most 20 locales (same rules as `westernDataProblems`) |
| `method.yaml` | id, version, name, licence (SPDX), publisher, `adapter: chart-style`, `data:` list | as every pack |

- A pack **cannot** carry SVG elements, CSS, fonts, URLs, scripts or a layout algorithm. New layout families (Vedic squares, a
  vertical 紫微) are code, selectable by name from `layout.yaml`; this is the same split as house systems (code) and aspects (data).
- Built-ins: `chart-style-default` (parchment, follows the tokens), `chart-style-print` (monochrome, patterns), and later
  `chart-style-high-contrast`. Settings > Charts gets "Appearance": active style per family and a preview. A style that does not
  exist any more falls back to the default and says so (as `pack_fallback` does).
- The chosen style `id@version` is recorded in the export record and printed small in the footer. It is not in the payload, so
  changing a style does not make stored charts stale.
- Validator tests copy the hostile-input set of the method packs (reserved keys, huge numbers, bidi characters, a `d` containing `z
  <script>`, 64 KB glyph, 10,000 glyphs, alias bombs).
- A short `docs/CHART-STYLE-PACKS.md` guide in the format of `docs/CHART-DATA-PACKS.md` ships with it.

## 10. Profiles (person pages)

"Shown on the profile" should mean three things, smallest first.

| Surface | What | Notes |
|---|---|---|
| **Summary card** near the top of the person page (`EntityDetail.svelte`) | A small wheel or a mini palace grid (the chart the person last chose, else Western if computable, else 紫微, else 八字), with three or four plain facts (Sun / Moon / Ascendant sign; 命宫 and 五行局; 日主) and a link "Open charts" | Drawn live from the payload the page already fetches; **no stored thumbnail**, so purge and cache invalidation need nothing. Lazy: computed only when the section scrolls into view. Honest footer: "calculation, not an interpretation" |
| **Charts section** (today's `EntityCharts`) | The SVG view next to the tables; layers, pin, period switch; Export button (opens the gated dialog); Copy as text stays | Tabs and as-of date stay. Wheel switch becomes "Picture / Tables / Both" |
| **Print view** `/entities/:id/chart/print?kind=...` | One page, header block (label, options used, as-of), the picture, the tables, footer | The owner's own page; not recorded (like reading the screen). Saving as PDF is the browser's job; a stored PDF would be an export (record it) |

States, each with plain words and the exact fix link (reusing `charts.reason`):

| Situation | Card and charts show |
|---|---|
| No birth data, or `date_only`, or `unknown` time | "Add the birth date and time to see this chart" + link to `/entities/:id/edit#birth`; no empty frame |
| `approximate` time | Chart drawn, with an "approximate time" mark on the face and in `<desc>` (payload has `approximate_time`) |
| Gender needed (紫微 / 八字), longitude needed (true solar time) | The existing `BIRTH_*`/`GENDER_*`/`LONGITUDE_REQUIRED` reasons, with fix links |
| Houses unavailable (no birth place, polar fallback, Swiss Ephemeris not running) | Planets-only wheel, with the reason under it (the polar fallback and "no place" notes exist) |
| Entity may not leave (consent, redaction) | The owner still sees the chart; **Export** and **Copy** are disabled with the reason and the exact setting to change |
| Trashed entity | Explanations only, as today (`readonly`) |
| Not a person (pet, event, organization...) | Same machinery; the card shows only what is computable |

## 11. Slicing (agent-days, like `docs/ideas/multi-user.md`)

Each step ships behind no flag but is safe to stop after: nothing is exported until M7.5. Every step runs `corepack pnpm check`
and adds en, zh-CN (and generated zh-TW) strings.

| Step | Scope | Tests | Days |
|---|---|---|---|
| **M7.0 Scene core** | `chartviz/` scene model, serialisers (DOM-agnostic string + node tree), tones, keys, glyph set v1 (~45 paths), escape/limits, Western wheel ported from `ChartWheel` with parity; Svelte renders the scene; no new features | golden SVGs from fixed payloads (twice -> same bytes); DOM vs string key/text equality; escape tests (hostile labels); parity test against today's `wheel.test.ts` numbers; axe on the page | 4-5 |
| **M7.1 Western complete** | aspect grid, element/modality table, layers, pin/hover/focus, keyboard, chips row, density, planets-only variant, forced-colours and print palette, transit ring (SHOULD), zoom buttons | keyboard unit tests; axe in Playwright; e2e: pin shows linked aspects, toggle layers; no-houses payload draws planets-only; contrast of every tone pair | 4-5 |
| **M7.2 紫微 chart** | 4x4 SVG from the scene, vertical/horizontal text, 四化 marks, 三方四正, 大限 ranges, period switch; provider additive change: language-independent star keys + the 四化 table used (+ 飞化 data, SHOULD); stored snapshots recompute | goldens for zh-CN, zh-TW, en payloads; 三方四正 arithmetic for all 12 palaces; roving-tabindex e2e; payload additive-change test (old payload still draws) | 5-6 |
| **M7.3 八字 picture** | pillars + 大运 strip + element bars scene (used by export and print; screen keeps the table). _2026-11-06: a screen-only slice exists (pillars picture and the 天体图 sky-at-birth ring, drawn in the UI from the Western payload; no scene in core, no export): ADR-0063._ | goldens; table-vs-picture equality | 2 |
| **M7.4 Person page** | summary card, Charts section picture/table switch, print route and styles, states from section 10 | component tests for every state; e2e on the person page at 390 px and 1280 px; axe; print-media snapshot of the DOM | 3-4 |
| **M7.5 Static export** | `POST /api/entities/:id/charts/export` (SVG), gates, `label` redaction, `chart_ref` extension (+ migration if the column check needs it; schema lock rule applies), export dialog with preview as `<img blob:>`, warning copy, file names, record + audit | **export-privacy matrix**: profiles (`none`, `pseudonymize`, `strip`...) x `keep_birth_data` x `keep_locations` x chart, asserting refusal or absence of angles/cusps/house numbers/name/date text; "no script, no href, no data-*, no metadata" grep test; record has no picture; failure writes nothing; another user's entity 404; e2e download | 4-5 |
| **M7.6 PNG and outlines** | build script: CJK/Latin subset outlines (OFL font) into the repo with licence notes; outlined text mode; sharp PNG route; size caps; Docker check on OrbStack (`docker run --read-only`) that PNG has glyphs with **no fonts installed** | PNG decodes, size caps refuse, same SVG -> same PNG dimensions; Docker smoke test; text-mode parity (outlined vs live have the same keys); `ATTRIBUTION-deps.md` row | 4-5 |
| **M7.7 Style packs** | `adapter: chart-style`, validator, loader, Settings > Charts > Appearance, 2 built-in styles, guide `docs/CHART-STYLE-PACKS.md`, ADR | hostile-input suite (section 9); style swap changes the golden but not the payload hash; fallback when a style disappears; zh-CN catalog | 4-5 |
| **M7.8 LATER bundle** | self-contained HTML export; server PDF; 大限/流年 overlay layouts; reading-page transit wheel; Vedic layouts | each its own plan | 3-4 each |
| **Total M7.0-M7.7** | | | **~30-38** |

**Thinnest useful cut:** M7.0, M7.1 (without transit ring and zoom), M7.2 (without 飞化), M7.4, M7.5, about 20-24 days. It gives
drawn charts on the person page and a safe SVG download; PNG, outlines-everywhere and style packs follow. M7.6 can move before
M7.5 if the owner wants PNG first, but both need the same gates, so build the gate once (M7.5).

Interplay: multi-user (MU) is not built; M7.5's route must use the same `uid(req)` scoping as the copy route so it needs no change
when MU lands. Nothing here touches the SPEC, the schema of readings, or P1/P2/P10; the only data-model change is the optional
`chart_ref` extension.

## 12. Risks and unknowns

| Risk / unknown | Why | Mitigation |
|---|---|---|
| Birth place leaks through angles in a picture (N1) | Two angles + time give the place | One gate function, a test matrix, planets-only wheel, warning copy; keep `data-*` out |
| Names or birth data in alt text, `<title>`, file name | Alt text is easy to forget | Builder takes only a redacted `label`; grep tests; no name in file names |
| Fonts: the image has none | sharp documents that SVG text is drawn through fontconfig and system fonts, and embedded SVG fonts are unsupported (read in search results, not tried here) | Outlines for PNG; or add a CJK font package to the image (large, breaks the small read-only image; rejected unless outlines fail) |
| Outline pipeline cost and licence | Needs a subset tool, SC and TC variants, OFL notices; the exact font and coverage are **unchecked** | Spike first (M7.0 day 1): 50 characters through the whole path to PNG |
| Glyph source licence | Own drawing vs OFL symbols font; not checked | Draw our own, CC0, if the spike is unclear |
| 紫微 payload gaps | No language-independent star key; no 四化 table used; no 飞化; `stars?: unknown` in periods | Additive provider change in M7.2 (stored snapshots recompute); keep 飞化 SHOULD |
| Different schools place stars differently | Packs change tables (ADR-0052) | Scene reads the payload only; never recomputes placement |
| Label collisions and touch targets | Dense charts, small phones | `layoutBodies` stays; chips row; cluster tests with ten bodies inside 20 degrees; real-browser check at 390 px |
| Scope creep: three families x themes x formats | Easy to start Vedic or synastry | The LATER list is closed for M7; closed node set |
| Two serialisers drift (DOM vs string) | Same scene, two code paths | One shared `Scene`; equality test on keys and text |
| `light-dark()` and CSS variables in files | Not understood by other tools or librsvg | Files use literal hex from the palette; test that file output has no `var(` or `light-dark(` |
| Time zone and 子时 conventions | Already N11 and ADR-0046 | The picture prints the options used; no new logic |
| Name clash: "M7" (resolved 2026-11-06) | The older "professional features" (clients, fees) milestone was called M7; it is now M9 everywhere (13.10). ADR-0055/0056 still say "M7" for chart choices, which is what is now M6.1 | Resolved: the owner took default a; read those ADRs with M6.1 in mind |
| `true_solar_time` prints the shift in minutes (N9, open) | Tells the longitude to about a quarter degree | Omit the shift from the picture's face unless the same gate as the place allows it |
| Performance of PNG on small hosts | sharp + librsvg at 4096 px | Cap sizes, one at a time, measure in M7.6 |

**Verified in the code (read, not run):** the files in section 2, the gate functions and their four call sites, `ChartRef`, the CSP
and headers, `sharp` in `apps/server/package.json`, the absence of font installs in `deploy/Dockerfile`, the tokens.
**Not verified:** any behaviour of sharp/librsvg with this SVG; any font or glyph licence; AstroChart internals; react-iztro
internals (its README does not say if it uses SVG); how astro.com, astro-seek, Solar Fire, Astrolog or 文墨天机 actually draw
(vendor pages and general knowledge only); screen-reader behaviour of ARIA graphics roles; PNG timings.

## 13. Questions for the owner (answer "defaults ok" to take all)

**Answered 2026-11-06: the owner accepted all defaults. Every question below is marked [x], default a. M7 is not started.**

1. [x] **Order and cut.** (a) Build in the order of section 11, stop after M7.5 for a first release (20-24 days), then PNG, outlines and
   style packs. (b) Everything M7.0-M7.7 before release. **Default a.**
2. [x] **What "interactive SVG" means.** (a) Interactive in the app (hover, pin, keyboard); downloaded SVG/PNG are static with no script;
   a self-contained interactive HTML file later. (b) Script inside the downloaded SVG. **Default a.**
3. [x] **Text in exported SVG.** (a) Outlined by default (identical everywhere, not editable as text), live text as an option. (b) Live
   text by default (editable, may show wrong fonts). **Default a.**
4. [x] **Header on exports.** (a) Minimal by default: chart type, options used, as-of date; no name, no birth data, no place; "full
   header" is an explicit choice when the gates allow. (b) Always include the label and birth data. **Default a.**
5. [x] **Without permission to share the place.** (a) Export the planets-only wheel (no houses, no angles) with a visible note, as N1
   decided for text. (b) Refuse the Western picture. **Default a.**
6. [x] **Glyph source.** (a) Draw our own CC0 glyph set; outlines for CJK from an OFL font after a licence check. (b) Pay for or
   license a commercial glyph font. **Default a.**
7. [x] **Style packs.** (a) Yes in M7 (M7.7): palette, glyph paths, layout parameters, labels; no code, no SVG in packs. (b) Defer to
   after M8. **Default a.**
8. [x] **PDF.** (a) Print view plus the browser's "Save as PDF"; no PDF library in M7. (b) A server-made PDF in M7. **Default a.**
9. [x] **Which LATER item first?** (a) Transit ring on the natal wheel in M7.1 (data exists), then 紫微 period overlay, then synastry.
   (b) Synastry first. (c) Nothing from LATER. **Default a.**
10. [x] **Name of the milestone.** The older "M7: professional features" (clients, fees, retention) in `docs/IMPLEMENTATION.md` and
    `docs/ideas/multi-user.md`: (a) rename it to a later number when those files are next updated, M7 now means chart SVGs.
    (b) Keep both and call this M6.2. **Default a.** **Resolved 2026-11-06: (a). The older milestone is now M9 (professional features) in `docs/IMPLEMENTATION.md`, `docs/ideas/multi-user.md` and SPEC section 16; M7 means chart images.**
