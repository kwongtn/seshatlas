# ADR-0093: The Western wheel takes a reference ("ghost") layer (M8.5 A1)

Status: accepted, 2026-11-10. The one M7 amendment the owner adopted (decision 30 in `docs/AGENT-RULES.md`, "ADOPT A1"; the verdict is in ADR-0089 section 5, row A1).
Builds on ADR-0064 (scene core), ADR-0066 (Western scene), ADR-0068 and ADR-0069 (interaction layer, interactive wheel), ADR-0071 (static SVG export),
ADR-0075 (chart style packs), ADR-0076 and ADR-0077 (privacy and fidelity reviews). SPEC.md, README.md, `docs/IMPLEMENTATION.md` and every older ADR were not edited;
the one-line mentions the older documents need are in "Notes for the older documents" below. A2 to A5 were NOT adopted and are not built; A6 is lab-side.
Nothing draws, shuffles, picks or interprets (P1, P2). Status file: `docs/handoffs/m85-a1-status.md`.

## Why

The Western lab (L5) lets the person move date, time, place and house system and watch the wheel move, with the committed chart staying visible beneath it
(plan `docs/ideas/m8-5-learners-section.md`, 5.1, "Ghost", MUST). `ChartWheel` built its scene from one payload and took no second layer, so without this
amendment the lab would have copied about 350 lines of wheel glue or drawn an overlay SVG on top of the figure (ADR-0089: +2.5 to 3.5 days, and two renderers
for one picture). This ADR adds the layer to the one builder and the one component instead.

## Decisions

### 1. An optional `reference` on the builder; additive, byte-identical without it

`buildWesternScene(payload, { ..., reference?: WesternPayload })`. The `reference` is a second Western payload (the committed chart). **Without it the scene is exactly
what it was**: no `ghost` layer, no `ghost:` key, the same bytes in every theme. Proved by every existing golden SVG, the privacy-matrix tests and the term and `data-*`
tests passing unchanged, and by new tests that build with and without a reference and compare: everything outside the `ghost` layer is the live scene of before
(layers, size, title and description), and an explicit `undefined` is no reference. The title and the description of the scene are unchanged, so the ghost is in no
accessible name.

### 2. What the ghost draws (`western-ghost.ts`, layer `ghost`)

The layer sits right above the `signs` layer and under the houses, angles, aspects and bodies of the live chart (a new `LayerName`; `LAYER_NAMES` gets `ghost`). It is drawn
in the **live chart's frame** (house 1 at 9 o'clock when the live chart has houses, 0 Aries at 9 o'clock when it has none), so the reference stays where it was in the
zodiac while the live wheel turns: the Ascendant sweep is visible as the ghost spokes drifting away from 9 o'clock. Every ghost node has the role `ghost` (new `Role`), the
tone `ghost` and a key with the fixed prefix **`ghost:`**; keys stay unique and stable. All ghost lines are dashed, and no ghost node is text, has a `label`, a `title`,
`links` or a `term`.

| Key | Node | Look |
|---|---|---|
| `ghost:house.<n>` | a spoke from the aspect ring to the sign ring, at the reference's cusp | width 0.75, dash 3 3; only while the live `houses` layer is on |
| `ghost:angle.<asc|mc|dsc|ic>` | the same, at the reference's angle | width 1.5, dash 6 3; only while the live `angles` layer is on |
| `ghost:move.<body>` | one **arc path along the ring** (radius between the live tick and the sign ring) from the ghost longitude to the live longitude, the short way round | width 1.5, solid, round caps; omitted when the displacement is exactly 0 and for a body in one chart only; the signed displacement is on the node as **data** (below) |
| `ghost:body.<id>` | a group: a tick (like the live tick, dash 2 2) and the body's glyph at size 10 (a small circle when the body has no glyph, e.g. a pack's own body) | at the reference's true longitude (no label nudging: the ghost is a witness, not a label) |

The displacement is **data, not text**: the arc node carries `data: { degrees, sign, wholeDegrees, minutes }` (`degrees` signed, in (-180, 180]). `data` is a new optional field of
every scene node (finite numbers only, checked by `makeScene`; no serialiser prints it, and it is part of neither `key` nor `scene.id`). The picture holds no number and no word of it.

Cost: 56 more nodes on a 413-node wheel (+14%). The ghost is rebuilt with the live chart on each frame, because the live frame it is drawn in moves (a ghost built once and moved would
need the numeric nodes of A2, which the owner did not adopt). The builder alone measured 1.5 to 1.7 ms without and 1.5 to 1.9 ms with a reference on a machine under load 14 to 18 (ADR-0089's
quiet number is 0.96 ms), so about +15% of the build. **The DOM update for 56 more elements was not measured in a browser**; ADR-0089 found the wheel at 3.6 ms median and 4.2 ms p95 of script
per frame at 403 nodes with no margin at 4x CPU, so L5 must re-measure its frame with the ghost on and may turn the ghost off while a control is held (`showGhost`) if it does not fit.

### 3. `ghostDisplacements(reference, live)`: the maths the lab's text twin needs

Pure and exported from `@seshatlas/core/chartviz`, so the UI does no maths. Per body, reference to live:

- `degrees`: **signed, shortest arc, in (-180, 180]**; positive is forward along the zodiac (the wheel's counter-clockwise, longitude increasing); wrap-safe (350 to 10 is +20,
  10 to 350 is -20); exactly half a turn is +180. Rounded to 1e-6 so equal positions give exactly 0 (never -0) and 20.000000000000004 is 20.
- `dm`: `{ sign: -1 | 0 | 1, degrees, minutes }`, the **whole degrees and arc-minutes of the size**, rounded to the nearest minute (59.6 minutes carry into the degree), so "moved +3 deg 12 min" is
  `sign` 1, `degrees` 3, `minutes` 12.
- `presence`: `both`, `reference_only` or `live_only`; a body in one chart only has no `degrees` and no `dm`. **Nothing is invented for the chart that lacks it** (no ghost mark for a
  body the reference does not have; no arc to a body the live chart does not have).
- The set is the payload's bodies, then the Ascendant and the Midheaven (the points the wheel places) when both charts may show houses. Order: the reference's, then the live-only bodies.
- A chart with no natal part gives `[]`.

A payload rounds every longitude to 0.01 degrees (0.6 arc-minute), so `minutes` is exactly as good as the two payloads. A readout that must be exact to the second takes its numbers from
`sampleAngleSeries` (ADR-0089), not from here.

### 4. The privacy gates apply to the reference exactly as to a live chart

- A **withheld place** (`natal.houses` unavailable with the reason `place_withheld`) gives no houses and no angles to the chart that has it. The ghost draws no house cusp and no angle (and
  `ghostDisplacements` lists no Ascendant or Midheaven) **if either chart is withheld**: a live chart whose place may not leave takes no cusp from another chart either, because cusps are the
  place. (`ghostMayShowHouses`, `placeWithheld` are exported.) Bodies carry no place and are still drawn.
- The reference adds **no personal data** to any scene: a ghost node carries a body id, a house number or an angle name, numbers, and a tone. No name, place, coordinate, birth time or
  label reaches a node, a key, a title or the file. A test feeds a reference with a place name, a person's name, the birth instant and the coordinates in it and finds none in the layer or the SVG.
- Two references that differ only in their birth place give the same picture where the place may not leave.

### 5. No export, print or PNG path can have a ghost

The reference exists only as a caller's argument. The export request (`ChartExportBody` and its `options`) is a strict schema with no such field, `ExportSceneInput` has none and a stray one is
ignored, and no entry point (server export, style sample, the web's export dialog and client, the print view, the person-page card) names a reference, a ghost helper or a ghost key.
`apps/server/src/context/charts-export-ghost.test.ts` proves each of these and fails if one appears. Ghost data therefore never enters an export, a bundle or MCP (P7).

### 6. The tone `ghost`, in every built-in style

A new tone `ghost` (`tones.ts`): a cool grey, `#6b7a90` light, `#7a89a1` dark, `#7a7a7a` print, the app token `--c-ghost` in `tokens.css` (the tone test compares the two). It is a line tone in
the contrast rules: at least **3:1 against the paper and the wheel face** in light, dark and print (3.7 on the paper and 4.1 on the face in light, 5.0 and 4.5 in dark, 5.1 in print; the e2e spec measures the computed colours in a browser too), and
**4.5:1 in the high-contrast pack** (`#3d4a63`, `#b4c0d6`). The three built-in packs got a `ghost` row (`chart-style-default` restates the built-in value, so it still draws with the app tokens;
`chart-style-print` stays grey only). **A pack written before this ADR still loads**: a pack without a `ghost` row gets its `faint` colours (which already meet 3:1) instead of the finding
"Missing tone `ghost`". A pack that sets a `ghost` too faint is refused with the pair and the ratio, like any line tone. `docs/CHART-STYLE-PACKS.md` and its fixture pack are unchanged (the
tone is optional there; the list of tones in the document gains one name the next time the document is edited).

### 7. The web: `ChartWheel` takes `reference` and `showGhost`

`<ChartWheel payload reference showGhost tableId />`. `showGhost` defaults to true and only matters with a `reference`; `false` builds the scene without it (so the picture is then the wheel of
before, byte for byte). `westernScene(..., style?, reference?)` passes it through; nothing else in the web calls it with one.

- **Decorative.** The `ghost` layer group is `aria-hidden="true"`; its nodes are lines, paths and circles with no tab stop, no role, no `<title>`, no text; no mark, chip or table row is made
  for it; `westernMarks` finds its marks by the `western.*` keys and never sees a `ghost:` key. The picture keeps **one roving tab stop**. The text tables stay the live chart's; the lab adds
  the displacement readout (`ghostDisplacements`).
- **Steady.** Pinning or hovering a mark lights and dims the live chart; ghost nodes never take `lit` or `dim` (a dim ghost would be below 3:1 for no reason).
- **Colour is never the only cue.** Every ghost line is dashed, the moved bodies have the solid arcs, the ghost glyphs are smaller than the live ones, and the layer is the first thing under the
  signs. In forced colours the ghost strokes become `CanvasText` (the existing rule), which is the highest contrast the system gives; the dash and the arcs survive (e2e checks the computed
  stroke against Canvas).
- **No animation.** The layer never animates, and the 120 ms opacity change of the interactive picture does not apply to it in practice (it never changes opacity); under reduced motion nothing eases
  (the app's own rule makes every transition 0.00001 s). Checked with `document.getAnimations()`.

## What was checked

Core `western-ghost.test.ts` (44): the helper (wrap, half a turn, sign, minutes and the carry, presence, order, withheld, no natal, determinism); ten goldens
(`fixtures/charts/golden/western-ghost-*.svg`: equal, shift in light, dark and print, wrap, missing, reference with houses and live without, the reverse, withheld reference, withheld live);
the layer's contents and order; the layer switches; the roles, keys and the absence of text; the invariants (a) to (e) of the brief (no reference is the scene of before; everything but the
ghost layer is the live scene; a withheld place; no personal data; the same bytes twice in every theme; no `Math.random`, `Date.now` or `new Date`, also in the source); the tone in the built-in
palette and the three packs, an older pack, a too-faint ghost, and a style drawn into a file. Server `charts-export-ghost.test.ts` (4). Web `ChartWheel.ghost.svelte.test.ts` (10, including
axe in en and zh-CN). E2E `e2e/tests/m85-ghost.spec.ts` (13) on a harness page that is built on its own and proved absent from the production build (the marker, the title and the folder name
are not in `apps/web/build`): shown, hidden and absent; follows a moving live chart; ticks of length zero left out; one tab stop; the accessibility tree of the figure identical with and without
the reference; 3:1 in light, dark and forced colours; axe in light, dark, zh-CN, forced colours and at 390 px; reduced motion; nothing leaves the page.

## Not decided here / not built

- A legend line for the ghost (the lab labels its own switch); a ghost for the 紫微 or 八字 pictures; ghost cusps of a second house system (the plan's "compare two house systems", SHOULD, L5);
  nudging overlapping ghost glyphs; ghost aspect lines. None is in A1.
- Hiding the ghost by a layer toggle of the figure (the `layers` of `WESTERN_LAYERS`): `showGhost` is the caller's switch.
- Whether a reference in another zodiac (sidereal against tropical) should be refused: it is drawn at its own longitudes, as given.

## Notes for the older documents

- ADR-0064, `scene.ts`: a node may carry `data` (numbers), a role `ghost` and a layer `ghost` exist. ADR-0066: `WesternSceneOptions.reference`.
- ADR-0075 and `docs/CHART-STYLE-PACKS.md`: the palette has one more tone, `ghost`, optional in a pack (default: its `faint` row).
- `docs/CHART-TERMS.md`: nothing; a ghost node has no term (it names nothing).
