# ADR-0070: The 八字 pictures re-based on the core scenes and the generic layer (M7.3b)

Status: accepted, 2026-11-06. Step M7.3b of `docs/ideas/m7-chart-svgs.md` (4.3, 5.1 to 5.3, 11). Web only: no change in core or the server.
SPEC.md and README.md were not touched. The pictures state positions and counts, never a reading (P2). They replace the Svelte-native ones of
ADR-0063 (its data-source decision, notes and words stand) and sit on the scenes of ADR-0067 and the layer of ADR-0068.

## What changed

- `BaziPillars.svelte` and `BaziSky.svelte` are now thin: they build `buildBaziPillarsScene` / `buildBaziSkyScene` in `$derived` (strings from the
  catalogs through `baziWords().strings()`, `charts.bz.fig.*`, in the chart language) and hand the scene to `SceneFigure`. The hand-drawn HTML/CSS
  pillars, the hand-drawn SVG ring and their CSS are gone, and so are `ELEMENT_KEY` and the geometry exports `bazi-sky.ts` no longer needs: it
  stays as a four-name re-export of core (`baziSkyRows`, `skyOf`, `SKY_R`, `skyAngle`). `bazi-words.ts` stays (the tables use it).
- **The tables are unchanged in content.** `BaziChart` wraps the pillars table, the counts and the 大运 table in one block (the pillars picture's
  skip link leads there); the sky's table and notes are the block of its own picture. The sky table is `baziSkyRows(western)` of core, the rows the
  scene is drawn from; the web formula is deleted, and a test holds the table cells to those rows.
- Default visibility is as before: both pictures above the tables (M7.4 unifies the picture/table switch across tabs). Without a Western chart the
  sky picture is the existing one-line note; a scene the builder refuses leaves the tables and no picture.
- The English glosses follow ADR-0058 as before: an English interface left on `auto` keeps the characters alone in the pillars (`gloss()`); the sky
  names bodies in the chart language as the old ring did. 丑 stays 丑 in zh-TW (core's rule, tested through the screen).

## Marks, labels, keyboard

A mark's label is the text of its table row, built from the same cards the phone blocks use (`rowText`): `年柱 · year 庚辰: 十神 ...; 藏干 ...`,
`辛巳 (current): 十神 ...; 虚岁 ...; Years ...`, `Sun 太阳: Longitude ... ; 月支 ...; 节气 ...`. Pillars picture: four pillars in the order drawn,
then the ten 大运; sky: seven bodies in longitude order. Tests compare the labels with the DOM rows. One tab stop per picture (ADR-0068).

| Key | Pillars picture | Sky ring |
|---|---|---|
| Left, Right | along the pillars as drawn (so right to left follows the eye), or along the strip (reads on into its second row); the ends stay | previous, next in longitude |
| Down, Up | pillar to the cycle of the first row under it (nearest by x), first row up to the pillar above, row to row of the strip | stay |
| Home, End | first, last of the row the focus is in | first, last |
| Enter, Space, click | pin (again: unpin); Esc or a click on the background clears | same |

`pillarsNavigate` and `skyNavigate` are pure (`bazi-figure.ts`, unit tested). Home and End are local to a row, not to the whole picture, so End on a
pillar does not jump a screen away.

## Pin and light

Core's `links` do the work: a pillar lights its stem, branch, hidden stems and ten god; a body its month branch and 节气. A 大运 links the ten god and
`bazi.pillar.day.stem`; but a lit stem inside a dimmed pillar would be dimmed with it (opacity multiplies), so `also` adds the whole day pillar for a
cycle. That is the one place the web adds to a link: the plan's "the pillar it is measured from" is read as the day pillar (ADR-0067's reading).
Core could link `bazi.pillar.day` instead of its stem and `also` would go.

## Order of the pillars

A small segmented control in the figure's toolbar: 年月日时 (default) or 时日月年, `seshatlas.charts.bazi.order` in `localStorage`, read and written in
try/catch (blocked storage means the default). The scene is rebuilt with `order`; keys do not change with it.

## Sizes, phones, modes

The pillars scene is 652 units wide and is never drawn narrower than that: at 390 px it scrolls sideways inside its own labelled region (not a tab
stop, the marks scroll themselves in) and 2x zooms, as 紫微 does. The ring may shrink to 340 px (a phone fits it without scrolling; its text is
7.6 to 15 px) and grows to 520 px on a desktop. Hit boxes are at least 24 x 24 CSS px (measured in e2e: 29 for the bodies). Forced colours, print
and reduced motion come from the layer; the element is always written as a character and the pin is a ring, so colour is never the only cue.

## Found on the way

`.skip-link` of `base.css` is placed 100 px above its positioned parent; inside `SceneFigure` that is the middle of the page, so the link was visible
over the tabs when not focused. `SceneFigure` now hides it until it takes the focus (a clip rule).

## Shortcuts and not done

- shortcut: the box of a body on the ring uses core's 11 degree nudge (`MIN_GAP`) and a 22 unit square; neighbours in a tight cluster (Sun, Mercury,
  Venus) overlap by a few pixels at 1x. A `<key>.frame` on the body groups in core would replace both.
- shortcut: the strip's two rows of five and its ten cycles are mirrored in `bazi-figure.ts` from core's layout.
- Not done: layer toggles (the pictures have none), the 流年 box, 神煞 and 合冲刑害 (not calculated), the person-page card and the unified switch
  (M7.4), export (M7.5, ADR-0071).
