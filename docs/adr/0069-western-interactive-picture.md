# ADR-0069: The Western wheel as an interactive picture (M7.1b)

Status: accepted, 2026-11-06. Step M7.1b of `docs/ideas/m7-chart-svgs.md` (4.1, 5.1 to 5.3, 10, 11). Web only: no change in core or the server.
SPEC.md and README.md were not touched. The picture is a calculation, never an interpretation (P2). Builds on ADR-0055 (the wheel, now
amended), ADR-0066 (the scene) and ADR-0068 (the generic layer, used as it is, plus the small additions below).

## What a person sees and can do

`ChartWheel.svelte` builds `buildWesternScene` **with the layer model** (the classic no-`layers` mode is not used by the app any more) and
gives it to `SceneFigure`: a visible caption, a "Skip to the table" link (to the block of tables), zoom 1x / 2x, the wheel and, under it, the
aspect grid (the same scene), a **chips row**, the aspect-line legend, a live line, the **Layers** fieldset and a keyboard help line.
Nothing is pinned or lit by default; the angles are labelled and drawn heavy, never highlighted. The "Show written details" switch keeps its
meaning (names and tables, or symbols only with the tables visually hidden); `full` density is not a switch (the **Degrees** layer covers it).

**Marks** (`western-marks.ts`, pure and tested alone), in five groups, each named with the text of its table row (the live line says
"Pinned: Sun trine Moon, orb 1.23 degrees"):

| Group | Mark | Hit area | Label (table row) |
|---|---|---|---|
| bodies | each body, the Ascendant and the Midheaven, by longitude | glyph to the start of the name | "Sun, Pisces 24.15°, house 10, direct" |
| aspects | each drawn aspect line, in table order | an invisible 12 CSS px stroke along the line (a ring for a conjunction) | "Sun trine Moon, orb 1.23 degrees" |
| grid | each cell of the aspect grid | the cell | the same text as its line |
| signs | the 12 sectors of the sign ring | the sector | "Aries: Sun, Mars" (the bodies in it) |
| houses | the 12 house numbers | a box round the number | "House 4, cusp Taurus 8.23°" |

**Keyboard**: one tab stop (a roving tabindex, entry at the first body by longitude). Left and Right are the previous and next mark of the
group, Home and End its first and last, **Up and Down jump to the neighbouring group**, landing on the mark that goes with the one you leave
(a body's first aspect line or its sign or house, a line's first body), else on the group's first mark; the ends stay put. Enter or Space
pins (again unpins), Esc clears; a click pins, a click on the background clears. With nothing pinned, hover and focus preview; Esc ends it.
The marks of a switched-off layer are gone, and a pin, hover or focus on a mark that is gone is dropped (an element that leaves the page never
blurs; found by a test).

**Lit and dim** use core's `links` (ADR-0066) through `litKeys`: a body lights its aspect lines, partner bodies, sign, house and grid cell; a
line or a cell lights both bodies; a sign or house lights the bodies in it. `also` joins a line with its grid cell, so pinning either lights both.
One step only. **Chips**: a real button per body (the drawn symbol, `aria-hidden`, and the name), `aria-pressed`, pressing pins exactly like
the keyboard (the live line says so too); on a coarse pointer they are 44 px tall. shortcut: the chips are tab stops of their own (15 of them);
a toolbar with its own roving would be tidier, upgrade if a keyboard user complains.

## Layers

The fieldset is `WESTERN_LAYERS` in core's order with its defaults (all on except **Minor aspects**, **Degrees** and the **Transit ring**),
remembered per viewer in `localStorage` (`seshatlas.charts.western.layers`, in try/catch, junk means the defaults). A switch that would
change nothing is not offered: no houses (Houses, Angles), no minor aspect in the chart, no transit data; the transit label carries the as-of
date. **Every switch rebuilds the scene** instead of toggling `hidden`: core would keep a hidden minor line's links, so pinning a body would
light a partner through a line nobody can see. The scene is about 600 nodes, so building it again is cheap. The aspect grid (the cells are
marks) sits under the wheel; the aspects table stays its text twin. A wheel with a ring or a grid is taller or wider, so it scales.

## Counts

`CountsTable.svelte` (placed after the Natal planets table, so it is in the details block): `westernCounts` as one table, elements then
modalities, a number and a bar of one pip per body (CSS only, no inline style; the number is the text twin). Counts only: no "strong",
"weak" or ranking (a test greps for them).

## The generic layer, added to (ADR-0068 stays true)

`Mark.shape` (`line` or `path`) draws a hit stroke or sector instead of a rectangle, with a ring along a focused or pinned line; `chosen`
(bindable) lets a caller read the layer choice it must rebuild for; `below` (a snippet that receives `pin`) holds the chips and legend;
`help` replaces the keyboard line; `maxWidth` lets the wheel be wider than 1.1 times its minimum. In forced-colours the glyph **halo** (a wide
background-coloured stroke) is `Canvas`, not `CanvasText`: otherwise every symbol became a blob (seen in a screenshot).

## Words, accessibility, phones

The scene's own sentences (description, house system, the transit and grid text) are `charts.wheel.*` in en, zh-CN and the generated zh-TW,
passed through the chart-language translator; mark labels are `charts.wm.*`, layers `charts.wl.*`, counts `charts.wc.*`. The picture is no
longer `aria-hidden`: a group named by its title and described by its description, marks are buttons, the table is still the real
alternative. Hit areas of boxes grow to 24 CSS px; **an aspect line's stroke is 12 px**, below 24 by design (a thicker one would cover the
middle of the wheel); its grid cell and the keyboard are the equivalents. At 390 px the wheel is drawn at its width (no narrower than 340
px, about 0.9 px per unit), zoom 2x gives 1.7, the chips are the precise selector, and the page does not scroll sideways.

## Not done

The transit bodies are not marks; no `full` density switch; the aspects to the Descendant, IC and Vertex are in the table, not on the wheel;
the legacy no-`layers` mode of `buildWesternScene` remains in core for now (no caller in the app; its goldens still pass).
