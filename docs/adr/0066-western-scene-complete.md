# ADR-0066: The Western scene, complete: layers, density, links, aspect grid, counts, transit ring (M7.1a)

Status: accepted, 2026-11-06. Step M7.1a of `docs/ideas/m7-chart-svgs.md` (4.1, 5.1, 5.3, 5.4, 8.1, 8.2, 11). Core only: the Svelte layer
toggles, pin, chips and bars are the web steps. SPEC.md and README.md were not touched. A picture is a calculation (P2): it carries no
word such as "strong" and no fact the tables (`PositionsTable`, `AspectsTable`, `HousesTable`) lack. Builds on ADR-0064.

## Two modes, on purpose

`buildWesternScene(payload, options)` **without `layers`** draws exactly the wheel of ADR-0064 (every aspect in one `aspects` layer, the
retrograde marks inside the body groups, no grid, no ring, 400 x 400; the nine old goldens are unchanged, and the web wheel tests pass).
**With `layers`** (even `{}`) it uses the layer model below. `ChartWheel.svelte` passes no `layers` yet, and a defaults change under
it would have broken the screen wheel, which this step may not touch. shortcut: the classic mode goes when `ChartWheel` passes `layers` (M7.1b).

## Layers (`western-layers.ts`)

`WESTERN_LAYERS` is the toggle order: `signs`, `houses` (spokes and numbers), `angles`, `aspects-major`, `aspects-minor`, `degrees`,
`retrograde`, `aspect-grid`, `transit`. `DEFAULT_WESTERN_LAYERS`: all on except `aspects-minor`, `degrees` and `transit` (the caller asks).
`degrees` is on by default for the `full` density. Option `layers?: Partial<Record<WesternLayer, boolean>>`. Scene layers are drawn in the
same order with the always-on `bodies` after the aspects: `background`, `signs`, `houses`, `angles`, `aspects-major`, `aspects-minor`,
`bodies`, `degrees`, `retrograde`, `aspect-grid`, `transit` (new `LayerName`s in `scene.ts`). The aspect circle belongs to `signs`.
Major or minor is the aspect id's (`aspectKind`: the five classic ids, else minor); the payload carries no `kind`. shortcut: a pack that
declares a new major aspect id draws it as minor; carry `kind` in `labels.aspects` if a pack needs it.

**Hidden.** `Layer` has `hidden?: boolean`. `hiddenLayers: 'omit'` (default) leaves an off layer out of the scene; `'keep'` builds it with
`hidden: true` so the app flips it without a rebuild. `sceneToSvg` never prints a hidden layer (and does not count its nodes), so a file
carries only what is on. `aspect-grid` and `transit` change the size of the picture (a ring outside, a grid below), so they are never kept:
rebuild the scene when one of those two is switched. The scene id hashes the keys of every built node, so showing a kept layer does not
change it.

## Density

`glyphs`: the symbol only. `labelled`: symbol and short name. `full`: symbol, retrograde mark, degree and minute (`24°09'`, truncated:
the payload's degree is rounded to 0.01, so the minute never overstates) and the sign's symbol; no name when the body has a symbol.
`labelled` plus the `degrees` layer writes whole degrees after the name (`24°`), which fits the ring; `full` writes minutes and the sign.
The retrograde mark is its own layer (`western.body.sun.retro`, same key as before); the degree label is a group
`western.body.sun.degree` (`.text`, `.sign`) so a renderer that lights a body's key-prefix children lights it too.

## Links

Set by one pass after the scene is assembled (`applyLinks`), from pairs entered both ways, and dropped when the target is not in the scene,
so A links B exactly when B links A and every target exists (tested on the wheel, kept layers, the classic wheel, the grid alone and the
withheld wheel). Body: its aspect lines (only those drawn), their partner bodies, its sign, its house, its grid cell and diagonal head.
Sign and house: the bodies in them. Aspect line: both bodies. Grid cell: both bodies and both diagonal heads. Transit body: its transit
lines and the natal bodies it aspects (and they link back). Ticks, glyphs, marks and names carry none: they belong to their group by key prefix.

## The aspect grid (`western-grid.ts`)

`westernAspectGrid(payload)` is the data: `rows` (natal bodies, then `asc` and `mc` only when the houses are calculated), `cells`
(`a`, `b`, `aspect`, `orb`, `kind`, `row`, `col`: the later body is the row, so a triangle). It is the rows of `natal.aspects` whose two ends are
rows; a test compares them with the table. Aspects to the Descendant, IC and Vertex are not drawn (the wheel does not place them either);
the table has them. The grid shows every aspect of the table, whatever the minor layer says. `buildAspectGridScene` is the grid alone
(26-unit cells, a glyph and `1.23°` per aspect cell tinted `fill.sign.alt`, the body's symbol on the diagonal, `Asc` and `MC` as text); with the
`aspect-grid` layer the same nodes sit centred under the wheel, and the picture is taller (and wider if the grid is). Keys:
`western.grid.<a>.<b>`, `western.grid.body.<id>`.

## Counts (`western-counts.ts`)

`westernCounts(payload)` returns `{ elements: {fire, earth, air, water}, modalities: {cardinal, fixed, mutable}, total }`, or null without a
natal chart. Bodies counted: every body of `natal.bodies` (what the positions table shows: planets, nodes, Lilith, chosen asteroids), each
once. The angles are not counted (their own table, and a count must not change with the birth place gate). Keys `western.element.fire`,
`western.modality.cardinal` (`westernElementKey`, `westernModalityKey`). Counts only, no reading. Test: hand-checked sums for the
fixture, and one body per sign gives 3 of each element and 4 of each modality.

## Transit ring (`western-transit.ts`)

Layer `transit` (off by default): the bodies of `payload.transit` on a ring outside the sign ring (34 units of room on each side, so
the wheel is moved, never redrawn), `western.transit.body.<id>` each in an **outlined circle** in the new tone `transit`
(`--c-accent-strong`; print a grey) so colour is never the only cue, with its retrograde mark; and the `transit_to_natal` aspects
as chords inside the wheel in the tone `transit`, width 1, dash `4 2 1 2` (conjunctions a dashed ring), which no natal aspect uses
(`western.transit.aspect.<t>.<aspect>.<n>`). The as-of date is the visible caption (`Transit 2026-11-05`) and in `desc`. No transit in the
payload: the layer is skipped, no room is added. `transit_to_natal` null: the ring without lines.

## Privacy (N1, ADR-0056) and the words

No houses (withheld, or never given): no cusps, spokes, numbers, Asc or MC, angle rows, and no angle key anywhere, in any density, layer
or hidden mode, whatever `natal.angles` holds (tested on the payloads the provider emits for `withhold_place` and for no place, and
on a payload that carries stray angles). The layer model adds a visible line (`western.note.place`, `strings.noPlace`) under the wheel.
Names: still only an already redacted `label`, in the title. The layer-model `desc` is assembled from `strings.facts` with the house system,
zodiac, body and aspect counts ("Western natal wheel, Placidus houses, tropical, 13 bodies, 43 aspects; the tables below hold every number."),
then the positions, then the transit sentence. New strings are optional and fall back to `WESTERN_STRINGS_EN` (`resolveStrings`), so a caller
with the old six still builds; the web step supplies all of them in en, zh-CN and zh-TW.

## Tones and tests

One new tone, `transit`, with light, dark and print values, in the contrast test as text and as a line; the contrast test also checks the aspect tones
and the orb text on the grid tint (`fill.sign.alt`). Tests (`western-full.test.ts`, 35): layers and their order, hidden and kept layers,
density, links, grid data and scene, counts, transit, privacy, strings, a 10-body cluster inside 20 degrees, limits (the full scene is about 600
nodes against 5,000), hostile and bidi labels. Goldens: `western-full`, `western-grid`, `western-withheld`, each in `light` and `print`.

## Not done

Layer toggles, pin, chips and the element bars (web); the legend of the transit dash; zoom; aspects to angles other than Asc and MC in the grid;
a transit degree label; M8 texts for the new keys.
