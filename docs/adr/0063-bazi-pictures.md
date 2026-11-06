# ADR-0063: Two pictures on the 八字 tab, screen only: the pillars and the sky at birth (天体图)

Status: accepted, 2026-11-06. Owner request: "Add a 天体图 for bazi." Asked what that means, the owner chose both a "sky at birth" ring
and a "pillars picture". This is a small slice of M7.3 (`docs/ideas/m7-chart-svgs.md`, 4.3), delivered now; M7 itself is not started.
SPEC.md and README.md were not touched.
Update (M7.3a, ADR-0067): the model of both pictures now also exists in core as scenes (`chartviz/bazi.ts`, `bazi-sky.ts`), so they can be exported; the screen components above are unchanged.
Update (M7.3b, ADR-0070): the Svelte-native pictures described under "What was built" were replaced by scene-driven ones (the core scenes, drawn and made interactive through the generic figure); the data source, the notes and the words stand.

## What was built

On the 八字 tab, above the unchanged tables (which stay the record):

1. **Pillars picture** (`BaziPillars.svelte`): four columns, year, month, day, hour, with the stem over the branch, the ten god under
   the stem, the hidden stems under the branch; the day column is framed apart (the 日主). Under it the 大运 in order with the
   current one (`liu_nian.da_yun_index`) marked, and the five element counts as labelled bars. Plain HTML and CSS, wrapping on a
   phone (no sideways scroll).
2. **Sky at birth** (`BaziSky.svelte`, geometry in `bazi-sky.ts`): a ring of the 12 month branches (each 30 degrees of the Sun's
   tropical longitude; 寅 opens at 立春, 315 degrees) inside the 24 节气 (every 15 degrees), with the Sun, the Moon and the five
   planets at their positions at birth. A visible table "Positions in the sky at birth" (body, longitude to 0.01, month branch,
   latest 节气) carries every number, as a table on a wide screen and as `StackedRows` blocks below 40rem.

Colour is never the only cue. Each stem, branch and bar is tinted by its element, with the element's name and the character written
beside it; the current 大运 and the day pillar have a heavier frame and a word. The element tints are the existing status and
accent tokens, aliased once in `tokens.css` as `--c-wood`, `--c-fire`, `--c-earth`, `--c-metal` (ink-muted) and `--c-water`, so both
themes and the contrast checks of `tokens.test.ts` apply. Under `forced-colors` the halos and fills that would blur are replaced by
system colours (bars, frames and the Sun's month keep a visible outline).

Both pictures follow the chart language (ADR-0058: en, zh-CN, zh-TW; Traditional characters for zh-TW). Both are hidden from
assistive technology (`aria-hidden`, a visible caption says what they are); the tables hold the same numbers. Neither draws any
reading: they state positions and counts (P2).

## The data-source decision: UI side, from the Western payload

The positions come from the western chart's payload that `EntityCharts` already holds (`charts.data.charts`), passed to `BaziChart`
as an optional `western` prop. **No server call, schema or API change.** Alternatives rejected: a new field in the 八字 payload (the
八字 provider would need the ephemeris, and every stored 八字 snapshot would go stale), or a new endpoint (a second round trip for
numbers the page has). The cost is a dependency of one tab on another chart's state, handled openly:

- western chart not ok, or no natal bodies: no ring, one plain note (the existing "natal chart needs a known birth time" string, or
  "the sky at birth comes from the western chart, which is not available");
- a sidereal western chart: longitudes are moved to the tropical ecliptic by adding `options.ayanamsa_degrees.natal` (the payload
  subtracts it from the tropical value), and the page says so; with no ayanamsa there is no ring and a note, never a guess;
- the payload is read as untrusted: a body without a finite longitude is left out, and without the Sun there is no ring;
- the Sun's sector against the month pillar's branch: if they differ (possible with the whole-day jie boundary, or within moments of a
  boundary) a short neutral note says so; neither is "fixed".

The 24 term names, their English gloss and the month branches are not duplicated: the English gloss is the table `lunar-render.ts`
already held (now exported as `solarTermEn`), the Chinese names are the calculation's, converted for zh-TW by the existing converter.
Body names come from the western pack's `labels` (`bodyName`), so a pack that renames a body shows its own words.

## Why south up

The ring follows the Chinese convention: 午 (夏至) at the top, 子 (冬至) at the bottom, 卯 (春分) at the left, 酉 (秋分) at the right,
longitude increasing clockwise. It is the layout of the traditional 八字 and calendar diagrams the person already reads, it puts the
sector of each month where the 地支 compass puts it, and the caption says it in words. The Western wheel keeps its own convention
(house 1 at 9 o'clock); the two are not meant to be compared by eye. In code it is one function (`skyAngle(lon) = 180 - lon`), with
the sector and term lookups, unit-tested at 0, 90, 270, 315, 359.99, the exact term boundaries and the sidereal shift.

## Side effects

- A shared helper, `bazi-words.ts`, holds the chart-language words (`t`, `zh`, ten god and element with their gloss) the three 八字
  components use; `BaziChart` reads them from it, unchanged in behaviour.
- The converter turns 丑 into 醜 (ugly). In 八字 text 丑 is only ever the branch, written the same in Traditional, so `zh()` of the
  八字 components keeps 丑. This also corrects the existing tables in a Traditional chart. Other places that convert a branch (the
  calendar panel) have the same issue and were not touched.

## What M7.3 must still do

This slice is on screen only. M7.3 (and the M7 scene core before it) still has to: build both pictures as **scenes in core**
(`chartviz/`), DOM-agnostic, so one description serves the screen, the static export and print; serialise to SVG for **export**
(with the export gates: the sky ring has no birth place in it, but it prints the date's longitudes, so `chartsMayLeave` applies);
add **interactivity** (hover and focus tooltips, pinning, the right-to-left pillar order option, 飞化 and the other LATER rows);
and take its colours, radii and fonts from **style packs** instead of the component's CSS. Golden SVGs and the table-vs-picture
equality test of M7.3 replace the component tests written here. The component code is deliberately small so the scene builder can
replace it.
