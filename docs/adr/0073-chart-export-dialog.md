# ADR-0073: The "Save as a picture" dialog (M7.5b)

Status: accepted, 2026-11-07. Step M7.5b of `docs/ideas/m7-chart-svgs.md` (sections 7, 8.2, 8.4, 11): the web end of the route of
[ADR-0071](0071-static-chart-svg-export.md). Web only: no change in core or the server. SPEC.md and README.md were not touched. It builds on
ADR-0050 (the copy record), ADR-0056 (the birth place) and the figure layer (ADR-0068 to 0070). SVG only; PNG waits for M7.6.

## What it is

A button on every chart tab ("Save as a picture", not for a trashed person) opens a modal `<dialog>` (the app's own `Dialog`: focus moves in and
is trapped, Esc closes, focus returns to the button). Choices: for 八字 which picture (pillars or sky at birth), the header (minimal, with label,
full) and the colours (light, dark, print). The Western layers and detail, the 紫微 period, layout, 神煞 rows and 飞化 palace and the 八字 pillar
order are not controls here: each picture publishes what it shows now (`picture-state.svelte.ts`, by context) and the dialog sends exactly that.
`as_of` and the language are the page's. The preview is the route with `preview: true`, asked again 300 ms after a change.

## What it promises, and what makes each promise true

1. **What you see is what leaves.** The preview is the bytes of the route in `<img src="blob:...">`; Download asks again with the same body and
   `preview: false`. ADR-0071 tests that preview and download are the same bytes for every kind and header. The object URL of a preview is
   revoked on every change and on close. The image's alt text is the choices in words, never a name.
2. **Looking writes nothing; saving writes one record, and only if the file came back.** Preview writes no record (server test; e2e reads the entity
   before and after). Download is the only `preview: false` call; the record and the file are one transaction on the server (a failing write returns
   nothing, ADR-0071). A failed download stays in the dialog with the reason and says "Nothing was saved, and nothing was recorded."
3. **The server decides.** A request is always sent. The greying-out (the full header, the planets-only note) uses core's own `chartsMayLeave`
   and `chartPlaceMayLeave`, so the explanation cannot drift from the rule; a 409 is believed whatever the client thought. `CONSENT_REQUIRED`,
   `CHARTS_WITHHELD` and `HEADER_WITHHELD` are each shown in plain words with the same fix links the Copy button uses (consent form, privacy
   settings, the redaction for files), and a refusal is never retried with a weaker choice. Component tests cover every code; e2e covers a client.
4. **Nothing free-form is sent.** The body is bounded choices; a test checks every string sent is in a closed set (or a date) and that the person is
   never in it. A raw fetch (`api/binary.ts`) carries the CSRF token, retries a stale one once, and turns problem+json into the same `AppError`.
5. **A busy server is waited for, not failed.** 429 `EXPORT_BUSY` is retried after `Retry-After` (up to 8 times) with a "Stop waiting" button.

## The warning copy, sentence by sentence

| The dialog says | Backed by |
|---|---|
| The picture shows the birth date and time ("this person", with the pseudonym under the label); anyone who has the file can work them out | ADR-0071 gate 2: all four pictures pin them; plan 8.2. The real name is never printed: the label is the pseudonym under every profile |
| The full header writes the birth date and time, and the place if one is recorded | the matrix: date and place text appear only with `full` (the 紫微 face is the exception, below) |
| 紫微 writes the solar and lunar date and the double-hour on its face | ADR-0071; seen in the preview (screenshot walk) |
| Western, place may leave: the Ascendant and Midheaven show the place to about a kilometre | ADR-0056 (N1, the review recovered four cities); the matrix: angles exist iff the place may leave. Shown only when the houses were calculated |
| Place may not leave: the file shows planets only, with why and the setting to change | matrix and ADR-0071 `sceneCarriesPlace`; e2e saves the file and greps it |
| Saving is recorded under "What has left the system"; the record holds no picture; the preview records nothing | record tests of ADR-0071; e2e |
| No name, no alias, (no place name unless the header is full) and no latitude or longitude | `expectNoPerson` and the place-text check on every file the matrix lets out |
| Only drawn shapes and text: no script, links, hidden data fields or metadata | `expectClosed`: the closed vocabulary grep on every file; e2e greps the downloaded file |
| One line in the footer, always in view: anyone who gets the file can read the birth date and time it shows | the first two rows |

Not promised: that the picture cannot be traced to the person by its content (a chart is its own fingerprint), or anything about a file after it
leaves. "Within about a kilometre" is the review's finding, not a test of this dialog.

## What has left the system

A record with `destination: file` and a `chart_ref.format` reads "Saved as an SVG file", then the chart, the colours, the header and the date it was
read at (`records.ts`). A copy keeps "Copied" and "Birth chart as Markdown". Nothing else of the record is shown. After a save the page reads the
list again (`onrecorded`).

## Accessibility and layout

Radio groups with their hints and reasons wired by `aria-describedby`; a greyed-out choice keeps its reason as visible text with real links (a link
closes the dialog so the page behind can be seen); a polite status says "Preview updated."; a refusal is an alert. At 390 px the controls stack and
the dialog body scrolls; forced-colours borders, no motion of its own. axe passes open and with the place held back in en and zh-CN, light and dark.

## Shortcuts

- The download's object URL is revoked after a minute (a click cannot tell us the browser has the file).
- zh-TW is generated from zh-CN (ADR-0044), not hand-reviewed.
- Layers, period and the rest are changed on the page, not in the dialog; a picture that is not on screen (a closed tab) sends the defaults.

## Tests

`ChartExportButton.svelte.test.ts` (30), `export.test.ts` (16), `api/binary.test.ts` (6), the `EntityDetail` test (picture record) and
`e2e/tests/m75-chart-export.spec.ts` (9: download and file grep, Esc and focus, planets-only, a client, 390 px, axe x4).
