# ADR-0077: M7 review of the web and drawing side: fidelity, accessibility, honesty (findings P1 to P14)

Status: accepted, 2026-11-07. An independent review of what a person sees and hears from the M7 pictures (ADR-0064 to 0075), run against the
real app (Chromium, and a WebKit smoke run), with every number compared with the payload. The server, gates and validator side was reviewed
at the same time in [ADR-0076](0076-m7-review-privacy-fixes.md) (O1 to O10). SPEC.md, README.md and docs/IMPLEMENTATION.md were not touched.

## What was checked and found clean

- **Western wheel**, 8 people x 7 settings (tropical, sidereal with five ayanamsas, Placidus, whole sign, equal, Koch, minor aspects,
  Chiron, Ceres, Pallas, Juno, Vesta, Lilith, mean node; a stellium, a polar birth, the equinox on both sides of 0 Aries): every body's tick is
  at `180 + longitude - cusp 1` (house 1 at 9 o'clock, counter-clockwise), every house spoke and angle spoke, every aspect line joins
  the two bodies the table lists with the listed type and orb (22 to 29 per chart; the Vertex, Descendant and IC are in the table only, as the ADR
  says), the retrograde marks, the grid cells and their orbs, the element and modality counts, the transit ring and its chords (the nudged
  ring bodies keep a leader to the true longitude). No houses: no spoke, angle or Asc/MC anywhere.
- **紫微**, 5 people x 3 languages x 7 periods (and both star layouts): all 12 palaces in the cell `PALACE_CELL` says, every star with its 亮度 and 四化 mark (natal
  and each period's own four), 大限 ranges, period names, centre facts; 三方四正 is `(i, i+6, i+4, i-4)` for all 12 palaces; the 飞化 lines
  equal the 四化 table for all 12 palaces.
- **八字**, 11 people x 3 languages: pillars, hidden stems and ten gods, 大运 order, ages and years, the current cycle (and none before the first),
  element counts, 子 hour (晚子时) and female and male reversed cycles; the sky ring: 7 bodies x 5 ayanamsas land at the tropical longitude (clockwise,
  午 top, 子 bottom), in the right 节气 sector; 12 branches and 24 terms are placed. Ten minutes before 立春 the Sun's rounded longitude
  reads 315.00 (寅) while the month pillar is still 丑: the picture says "Sun sector 寅; month pillar 丑" (honest by design).
- 丑 stays 丑 in zh-TW on screen and in 28 exports; no judgement word in any string of the pictures, tooltips, dialog or print view in en, zh-CN
  and zh-TW (grep over both catalogs and the core string tables); text contrast in all three built-in styles, light and dark (at least 4.5:1;
  7:1 for high contrast); the focus ring is 6 to 9:1; marks are 24 px or more (except aspect lines, below).
- **Export honesty**: 105 export requests over 5 settings (54 files, 51 refusals); every promise sentence of the dialog holds for the bytes (no name, alias, coordinate,
  time zone, `<metadata>`, script, link or `data-*`; PNG chunks are `IHDR pHYs IDAT IEND`); preview equals download byte for byte (SVG and PNG);
  one record per download, none per preview; refusals name the real cause and link the real fix (client, strip, birth data off, month-only dates,
  place kept home, trashed, no data, unknown time). A slow earlier preview never overwrites a later one; closing during a request, a network
  failure, a 500 and 429 retry all behave; tampered, blocked and throwing storage still draws; the card fetches nothing before it is visible,
  and nothing for a trashed person, a person with no data or an unknown time. WebKit: pictures, pin, SVG and PNG preview and PNG download work.
  The print view: 3 to 6 A4 pages per kind, no overflow, white in a dark app.

## Findings, and what was done

| Id | Sev | Finding | Fix |
|---|---|---|---|
| P1 | MEDIUM | A picture saved for an APPROXIMATE birth time showed the Ascendant, houses, palaces and hour pillar (and, with the full header, "Born ... 12:00") as exact; the page's note did not travel with the file. | A header line "Birth time approximate: ..." (en, zh-CN, zh-TW; characters from the closed outline set) under every header. Exact times say nothing. |
| P2 | MEDIUM | In the export dialog "Stop waiting" and "Try again" removed the focused button: focus fell to `<body>`, behind the modal. | `keepFocus` moves it to the retry button or the first checked choice. |
| P3 | MEDIUM | English 紫微: the centre line "干支 · stems and branches: geng chen - ..." ran 57 units into the 酉 palace and overprinted its name. | A centre line wider than the centre continues on a line keyed `<key>.2` (core). English keys differ only by those lines. |
| P4 | LOW | The English export wrote "Yangfemale". | A space (core). One golden regenerated. |
| P5 | LOW | Forced colours: the halo of a LIT symbol took `Highlight`, so every pinned or linked symbol was a solid blob. | The lit rule skips the halo. |
| P6 | LOW | Where reading `localStorage` throws (a browser blocking site data), `typeof localStorage` in `theme.svelte.ts` threw at load: a blank app. | `readJson` already guards; the `typeof` is gone. |
| P7 | LOW | The 14 to 20 body chips were 14 to 20 tab stops. | One stop with a roving tabindex; Left, Right, Home, End. |
| P8 | MEDIUM | The 紫微 picture drew each palace's 大限 range, 长生 stage, the 神煞 and the 来因宫 mark, none of which the text twin held (the table had 7 columns), against the rule "the picture carries no fact the text lacks". Screen-reader users could not get them. | Three columns appended (大限, 长生十二神, 神煞; also in the phone blocks and in each mark's label); the 来因宫 mark is in the palace column. |

Goldens: `fixtures/charts/golden/ziwei-en.light.svg` only (P3 and P4: the wrapped line, the lines below it moved 18 units, the space, the new scene id).

## Left open, and why

- **P9 LOW** axe (best-practice): headings jump from h2 "Birth charts" to h4 (the 紫微 summary, the two 八字 pictures, the Western tables heading) and the `bz-luck`
  section and its scroll region share a name. Pre-existing from M6; fixing it touches the heading levels and the scoped CSS of six components.
- **P10 LOW** an aspect line and its grid cell have the same accessible name ("Sun trine Moon, orb 6.89 degrees"): a screen-reader user cannot tell which is which.
- **P11 INFO** aspect-line hit strokes are 12 px (below 24); the grid cell (24 px or more) and the keyboard are the equivalent (WCAG 2.5.8). Dimmed marks are at 40 percent opacity (a transient preview; the table is full).
- **P12 LOW** print: the first sheet of the English 紫微 and 八字 is mostly empty and the caption splits from its picture (the picture is kept whole and does not fit the rest of the sheet).
- **P13 INFO** the English 紫微 shows the chart library's own translations: 长生 stages as "weak", "sick", "dead", "prime", stars as "lucky", "gifted", "gloomy". They are data under the
  existing notice that English names are a free translation; the app writes none. A glossary line would be M8's.
- **P14 LOW** after "Stop waiting" the dialog says "The picture could not be made", which is the person's own choice worded as a failure.
- **Unverified**: a real screen reader (only the accessibility tree and axe: 68 scans, no violation but the two above), a real phone (390 px emulation with touch), Safari's own focus ring and `light-dark()` on an older Safari.

## Tests

`ChartExportButton.svelte.test.ts` (P2), `ziwei.test.ts` (P3, P4, the keys), `charts-export-honesty.test.ts` (P1, server: every chart x header x language, PNG, exact time),
`theme.test.ts` (P6), `ChartWheel.interactive.svelte.test.ts` (P7), `ZiweiChart.svelte.test.ts` (P8), and `e2e/tests/m7r-review-fixes.spec.ts` (P2, P3, P5, P6, P7, P8 in Chromium). Each fails without its fix.

Also: `e2e/tests/m61-a11y.spec.ts` still expected five method packs on Settings > Packs; M7.7 added the three built-in chart styles, so eight are listed (the expectation is 8 now; the spec was red for 8 tests since M7.7).
