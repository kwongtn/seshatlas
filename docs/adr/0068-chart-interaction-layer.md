# ADR-0068: The chart interaction layer, and the 紫微 picture on it (M7.2b)

Status: accepted, 2026-11-06. Step M7.2b of `docs/ideas/m7-chart-svgs.md` (4.2, 5.1 to 5.4, 10). Web only: no change in core or the server.
SPEC.md and README.md were not touched. The picture is a calculation, never an interpretation (P2). The generic layer is written so that
the Western wheel (M7.1b) and the 八字 pictures reuse it unchanged; only what a chart alone knows is supplied by that chart.

## The generic layer (`apps/web/src/lib/charts/`)

- **`SceneFigure.svelte`** is a `<figure>` around `SceneSvg`: a visible `<figcaption>`, a "Skip to the table" link, the caller's own
  controls (a `toolbar` snippet), 1x / 2x zoom buttons, the picture inside `ScrollRegion` (the container scrolls; the wheel is never
  taken over), a polite live line, the layer toggles, a keyboard help line and a plain `note`. **`SceneSvg.svelte`** gained an overlay:
  with `marks` it draws one `<g role="button" tabindex aria-label aria-pressed data-mark>` per mark on top of every layer, each
  holding one transparent hit rectangle that is also the focus ring and the pin ring. The svg becomes `role="group"` named by its
  title and described by its desc (a `role="img"` would hide the buttons), never `aria-hidden`.
- **`figure.ts`** is the pure part (tested alone): `litKeys`, `frameBox`, `atLeast`, `readStored` and `writeStored`.

## What a caller supplies

| Prop | Meaning |
|---|---|
| `scene`, `caption`, `tableId` | the core scene; the visible caption; the id of the table twin (or a block holding it), the skip link's target |
| `marks: {key, label, box?}[]` | the focusable marks in reading order, the first is where Tab enters; `label` is the text of the mark's table row (it is the `aria-label` and the tooltip); `box` (scene units) defaults to the scene's `<key>.frame` rectangle |
| `navigate(active, 'Left'\|'Right'\|'Up'\|'Down'\|'Home'\|'End') -> key` | where a key leads; the same key (or one not in `marks`) means stay. 紫微 follows the grid (`neighbour`), Home is 命宫, End stays. The Western wheel will pass longitude order |
| `also?(key) -> keys` | more to light with a mark, beyond its scene `links` (飞化 lines; the Western partner body of an aspect) |
| `layers?`, `storageKey` | toggles `{name, label, on?}` for scene layers; remembered as `seshatlas.charts.<storageKey>.layers` |
| `pinned` (bindable), `minWidth?`, `toolbar?`, `note?` | the pinned key, so the caller can draw for it; the narrowest 1x width in CSS px; own controls; a plain line |

The generic words (skip link, zoom, layers, "Pinned: ...", the keyboard help) are `charts.fig.*` in the catalogs, in the chart language.

## Behaviour and keyboard model

- **One tab stop** for the picture: a roving `tabindex` (0 on the current mark, -1 on the others); `ScrollRegion` gained `tabStop=false`
  so the scrolling box adds no second one (the marks scroll themselves into view). Arrow keys, Home and End ask `navigate`; Alt, Ctrl or
  Meta with a key is left to the browser. Enter or Space pins (a second press unpins; `aria-pressed`), Esc clears and hides the tip,
  a click pins, a click on the background clears. No single-letter shortcut exists (WCAG 2.1.4). Nothing is pinned by default.
- **Lit and dim** (classes `lit`, `dim`, a 120 ms opacity change, none under `prefers-reduced-motion`): the active mark, what its `links` and
  `also` name, their children (keys that continue theirs with a dot, group children) and every node whose own links are all among them
  (a star of a lit palace) are lit, the rest dim. One step only: pinning an aspect lights its two bodies, not all their other aspects.
  The pinned mark wins over hover and focus; with none pinned they preview; Esc ends a preview.
- **Tooltip** on hover and focus: the mark's label, placed with percentages of the picture (no measuring), `aria-hidden` (the label is
  already the name), dismissed by Esc (WCAG 1.4.13). The scene nodes keep their native `<title>`, the fallback in every serialisation.
- **Live line** (`aria-live="polite"`): "Pinned: <row text>" or "Selection cleared." **Layer toggles**: real labelled checkboxes in a
  fieldset; a switched-off layer keeps its group with `hidden` and `display="none"`; the choice is kept per viewer in `localStorage`
  inside try/catch (blocked or junk storage means the defaults).
- **Hit areas** are at least 24 x 24 CSS px: `atLeast` grows a box using the measured width of the picture (the Western wheel's small marks).
- **Forced colours**: strokes `CanvasText`, text `CanvasText`, a lit or pinned mark `Highlight`. **Print**: controls, help and tips are hidden, the
  figure is on white (`color-scheme: light`), scrolling is off. Colour is never the only cue: 四化 are characters, the pin is a ring.
- **CSP**: no `style` attribute and no `{@html}`; the two measured values (picture width, tooltip place) are set through the CSSOM
  (`style.setProperty`), which the policy allows.

## The 紫微 tab (`ZiweiChart.svelte`)

- The grid made of HTML and CSS is gone; the **table stays** (the text twin; the skip link leads to the block holding it). The view switch
  keeps its storage key: **Table** or **Picture and table** (the picture above the table). The default is still the table, so a phone
  and a screen reader meet the same page as before until the person chooses.
- `buildZiweiScene` runs in `$derived` with strings from the catalogs (`charts.zw.fig.*`, in the chart language; the 四化 characters
  follow the calculation's language, as the table does) and options shown in the settings' words. A refusal leaves the table and no picture.
- Controls: **period** (本命, 大限, 小限, 流年, 流月, 流日, 流时; the existing `Segmented`; read at the as-of date already in the page),
  **star names** horizontal (default) or vertical, **show 神煞**, both remembered per viewer; the **飞化** layer (off by default) draws the
  lines of the pinned palace (`flyFrom` is the pinned palace) and they stay lit with it. Pinning lights 三方四正 (`links`).
- A mark's label is its table row; in a period view the period's name for the palace comes first.

## Phones (390 px)

704 scene units at 390 px are 0.5 px per unit: 9 to 12 unit text becomes 5 to 6 px. The picture is therefore never shrunk below `minWidth`
(the scene's own width, 1 px per unit); on a phone it **scrolls sideways inside its own labelled region** (the cue and the hint show while
it overflows) and 2x gives 20 px text. The stacked blocks stay the primary text twin; the page does not scroll sideways (e2e).

## Not done, said plainly

The Western wheel's marks, order and chips row (M7.1b); the aspect grid; the 八字 picture on this layer; the person-page card (M7.4);
export (M7.5). A trashed person still shows the explanation only, as before: the charts are not fetched for it, so there is no picture.
Pinch and wheel zoom are the browser's. shortcut: a duplicate key suffix (`ziwei.star.X.2`) lights with `ziwei.star.X`.
