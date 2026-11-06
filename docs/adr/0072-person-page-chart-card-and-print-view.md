# ADR-0072: The chart card on the person page and the print view (M7.4)

Status: accepted, 2026-11-07. Step M7.4 of `docs/ideas/m7-chart-svgs.md` (sections 10 and 11). Web only: no change in core or the server.
SPEC.md and README.md were not touched. Builds on the scenes of ADR-0064 to 0067 and the figure layer of ADR-0068 to 0070. The export
dialog (M7.5b) is a separate piece of work; the print view below is **not** an export. Everything is a calculation, never an interpretation (P2).

## The card (`ChartCard.svelte`, between About and the exports card)

- A named region, "The chart at a glance": the name of the chart (Western natal, 紫微斗数, 八字), a small picture, 3 or 4 plain facts, **Open
  charts** and the footer "Computed by ... This is a calculation, not an interpretation." Facts are texts, not readings: Sun, Moon, Ascendant
  sign (the Ascendant only when the houses were calculated); 命宫 (stem and branch), 五行局, 命主; 日主 and the four pillars.
- **Which chart:** the one last looked at in the Charts section (`seshatlas.charts.last` in `localStorage`, read and written in try/catch, so a
  blocked store means no memory), if it can be had; else Western, else 紫微, else 八字 (`preferredChart`). The Charts section opens on the same
  remembered tab, writes it when a tab is chosen, and follows it when the card changes it: "Open charts" sets the choice and the page jumps to
  `#birth-charts` with that tab selected (a small shared store, `last-chart.svelte.ts`).
- **Live and lazy.** The picture is built in the browser from the same `GET /api/entities/:id/charts` payload, **only after an
  `IntersectionObserver` reports the card on screen**: before that nothing is fetched or computed (a test holds it). No thumbnail or image is
  stored anywhere, so purge and cache invalidation need nothing. The fetch is the card's own (one extra request on the page, answered from the
  server's stored snapshots); it is made once and the chart shown can change without asking again. The picture is the scene of the full chart
  (the wheel with signs, bodies, angles and major aspects; the palace grid; the pillars), `aria-hidden` because the facts and the link carry
  the meaning; it has no marks and takes no focus. The only tab stop is **Open charts** (and the fix links).
- The words of the picture and the facts are in the chart language (ADR-0058), the card's own words in the interface language.

## States (plan section 10)

| Situation | The card shows |
|---|---|
| No birth data, or unknown time | The existing `charts.reason` text ("No birth data is recorded. Add the birth date and time ...", "The birth time is not known ... Seshatlas never guesses one.") and the exact link (`/entities/:id/edit#birth`). No picture, no empty frame, nothing fetched |
| Approximate time | The chart, and a note "Approximate birth time: the double hour and what depends on it may be wrong." **beside** the picture, not on its face (see below) |
| Gender or longitude missing, other reasons | Each distinct reason once, with its fix links (`chartFixes`, lifted out of `EntityCharts` unchanged). If Western can be had, it is drawn and the rest is not mentioned: the card shows what is computable |
| Houses unavailable | A planets-only wheel, no Ascendant fact, the `charts.we.houseState` line and, when a place fixes it, the link to the birth place |
| Not a person (pet, event, organisation) | The same machinery: whatever is computable |
| Trashed | The existing sentence "This person is in the trash ...", no fetch, no picture, no link |

## The print view (`/entities/:id/chart/print?kind=western|ziwei|bazi&as_of=YYYY-MM-DD`)

- A route of the same shape as `/entities/[id]` (adapter-static, SPA fallback). The root layout leaves the app shell out for this path (no
  navigation or other chrome). Page: a bar (**Back to the person**, **Print or save as PDF** which calls `window.print()`, one sentence) that
  is hidden on paper; a header (the name, the chart, "Read as of" the date used); the chart (the same `ChartView` as the Charts section with a
  `print` flag: Western always shows the written details, 紫微 always shows picture and table, 八字 as always); the footer.
  An unknown `kind` falls back to the chart last looked at; an `as_of` outside 1900 to 2100 is ignored (today).
- **Print palette:** the paper is white and the ink black. The picture's tones are set on the page from core's `TONE_PALETTE.print` through
  the CSSOM (`style.setProperty`, which the CSP allows; no style attribute, no inline style), so the same scene is drawn with greys and
  black instead of hues, and aspects, 四化 and elements still differ by dash, weight and character. The root takes the light theme while the
  page is open (the theme attribute; a `color-scheme` set by hand did not re-resolve the `light-dark()` tokens in Chromium) so a dark app
  still shows a white sheet. `@page` is A4 with 14 mm margins; the controls, the chips, the zoom, the layer switches and the key help are
  hidden; a tall picture (the wheel with its grid) is scaled to one sheet; tables wrap their cells; rows and pictures are not split.
- **It is not an export and is not recorded**, like reading the screen: the owner's own page, the name and birth data show as they do on
  the person page, no gate applies, no `export_records` row and no audit event are written, and the page says so in one sentence. The
  browser, not the app, makes the PDF; a stored PDF would be an export (M7.8). A test checks that only `GET` requests are made.
- **Checked with a browser:** `page.emulateMedia({media:'print'})` and `page.pdf()` for each kind (Western one sheet with the wheel and
  grid, then the tables; 紫微 the summary, the picture, the table; 八字 pictures and tables), screenshots at 390 and 1280 px, light and dark,
  en and zh-CN. Found and fixed: a wheel with its grid pushed to a third sheet, a wide 紫微 table running off the paper, a beige canvas
  under the last sheet, a dark theme leaving the bar unreadable.

## Not done, said plainly

- **No "approximate time" mark on the face:** the scene builders in core do not take it, and this step does not change core. It is shown as a
  sentence beside the picture on the card and above the chart in both places (the Charts section and the print view had it already). A
  `<desc>` and face mark need a core change (one optional field on the builders).
- The header of the print page does not repeat "Options used": each chart's own "Options used" line is printed with its tables.
- The Western tab has no Picture / Tables / Both switch (ADR-0055, the owner's rule) and the 紫微 tab keeps its Table / Picture and table
  switch; the 八字 pictures stay above their tables. The card and the print view do not change that.
- shortcut: a browser without `IntersectionObserver` draws the card at once. shortcut: the phone print preview scrolls the picture sideways
  inside its labelled region (its hint still says "zoom", whose buttons are hidden there).
