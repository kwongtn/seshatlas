# ADR-0067: The 八字 pictures as scenes in the core (M7.3a)

Status: accepted, 2026-11-06. Step M7.3a of `docs/ideas/m7-chart-svgs.md` (4.3, 5.3, 5.4, 8.2, 11). It ports the MODEL of the screen pictures of
ADR-0063 (pillars picture, sky at birth) into `packages/core/src/chartviz/` so one description serves the screen, the export and print. Core only:
the Svelte views and the person-page card come later. SPEC.md and README.md were not touched. The pictures state positions and counts: no 强弱,
no good or bad, and every `desc` ends "a calculation, not an interpretation" (P2), assembled from `strings` like the 紫微 scene (ADR-0065).

## The sky geometry moved

`bazi-sky.ts` (12 month branches of 30 degrees of the Sun's tropical longitude, 寅 from 315 degrees = 立春; 24 节气 every 15 degrees; south-up, 午 top,
子 bottom, 卯 left, 酉 right, longitude clockwise; `skyOf`, `tropical`, `locate`) is now core's; `apps/web/src/lib/charts/bazi-sky.ts` re-exports it, as
`wheel.ts` did in M7.0a. Its tests moved with it (a short web test keeps the re-export honest). New: `baziSkyRows(western)`, the rows of the
"positions in the sky" table (body, longitude, branch, 节气), or null with no sky. The table and the picture are both drawn from it.

## `buildBaziPillarsScene(payload, {strings, density?, label?, language?, order?, asOf?})`

- Four columns, 年 月 日 时 (`order: 'rtl'`: 时 日 月 年; the row labels stay on the left, the keys do not change). Rows: 十神 (stem), 天干, 地支, 藏干 each
  with its 十神, and 纳音 and 十二长生 when the chart carries them. The 日主 is the pillar whose 十神 reads 日主: written, in a bold, heavier frame.
- 大运: ten cells (two rows of five): 干支, 十神, 虚岁 range, years; the caption has the direction and the start age. The cycle of the chart's own 流年
  (`liu_nian.da_yun_index`), or with `asOf` the one holding that date's calendar year (a `shortcut:` near 立春), has a 3-unit outline AND the word.
- Five bars: element character, bar of the visible count out of the eight characters, the count and, in brackets, the count with 藏干. Counts only.
- Languages: `zh-CN`, `zh-TW`, `en` (the ten gods and elements gain their English gloss as a second line, from `tenGodIn` and `elementIn`).
  zh-TW converts with core's `toTraditional` and then puts 丑 back (the converter reads 醜), the rule of the web `bazi-words.ts`. A pack's own ten-god
  name that the tables lack shows as written (`shortcut:`). Density: `glyphs` is characters only; `full` is the same as `labelled`.

## `buildBaziSkyScene(payload, western, {...})`, or null with no Western sky

The ring: 12 sectors (the Sun's has a heavier outline), 24 节气 with spokes, the Sun, Moon and five planets with a tick, a drawn glyph and a short
name, nudged apart by `layoutBodies` (11 degrees). A sidereal chart is brought to the tropical ecliptic by adding `options.ayanamsa_degrees.natal`
(tested by hand: 10 + 23.7 = 33.7 is 辰 and 谷雨); with none there is no ring. Foot lines: the Sun's sector and 节气, the ayanamsa when sidereal,
the month pillar when it differs from the Sun's sector, the note. The face prints no longitude (the table keeps the numbers); a node `title` has it.

## Privacy

八字 uses no place, but `true_solar_time` carries a shift (open item N9). The picture prints only `strings.trueSolar` ("True solar time is used"),
never the shift, in seconds or minutes; the birth block (date, zone, shift) is never read. Tests: no text, title, description or SVG holds the shift,
and every number on the face is a number of the payload outside `birth`. The other non-default options (late 子, 节 by day, minute-counted luck)
are printed as one statement each. The picture reveals what 八字 text does (ADR-0063, plan 8.2) and needs `keep_birth_data` the same way.

## Tones, layers, keys, links

- Tones `element.wood|fire|earth|metal|water`: screen `--c-wood` ... (aliases of success, danger, warning, ink-muted, accent); the file gets their
  literals for light, dark and print (five greys), in the contrast test (text 4.5:1, bars 3:1); the token test follows alias tokens. New layers
  `pillars`, `cycles`, `elements`, `branches`, `terms` and roles `pillar`, `cycle`, `bar`, `term` (additive in `scene.ts`).
- Keys: `bazi.pillar.day` (+ `.stem`, `.branch`, `.hidden.0`, `.frame`), `bazi.god.七杀` (a repeat gets `.2`, `.3`, numbered in year, month, day, hour,
  大运 order, so they do not depend on the column order), `bazi.dayun.3` (0-based like `da_yun_index`), `bazi.element.wood`, `bazi.sky.body.sun`,
  `bazi.sky.branch.午`, `bazi.sky.term.立春`. A test checks that every link names a node that exists.
- Links: a pillar lists its stem, branch, hidden stems and ten god, and each of them links back; a 大运 links its ten god and `bazi.pillar.day.stem`,
  the 日主 its ten god is measured against (my reading of "its pillar position"; the owner may prefer the month pillar, the cycles' starting point).
  In the sky a body links its branch and 节气 and they link the bodies in them.

## Tests and limits

Goldens `fixtures/charts/golden/bazi-pillars-zh-CN` (light, print), `bazi-pillars-zh-TW-chou`, `bazi-sky-en`; same input twice gives the same bytes;
`expectClosedSvg` in every theme, language, order and density; table-vs-picture equality; both orders; hostile label and payload text; a payload
with 100,000 cycles draws ten and stays far under the 5,000-node limit; a text-fit test (every text on the canvas, none touching another).

## Not done

No Svelte view, pin, hover or keyboard (M7.3b, M7.1 layer); no 流年 box, 神煞 or 合冲刑害 (not calculated); no outlined text (M7.6). The web table
still builds its rows by its own formula (equal to `baziSkyRows`, tested) until the component switches to it.
