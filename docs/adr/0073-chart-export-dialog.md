# ADR-0073: The "Save as a picture" dialog (M7.5b)

Status: accepted, 2026-11-07. Step M7.5b of `docs/ideas/m7-chart-svgs.md` (sections 7, 8.2, 8.4, 11): the web end of the route of
[ADR-0071](0071-static-chart-svg-export.md). Web only: no change in core or the server. SPEC.md and README.md were not touched. It builds on
ADR-0050 (the copy record), ADR-0056 (the birth place) and the figure layer (ADR-0068 to 0070). Amended 2026-11-07 (M7.6b, in place): the dialog now offers SVG or PNG
and the two ways to draw SVG text, on the route of [ADR-0074](0074-outlined-text-and-png-export.md); the amended parts say "(M7.6b)".

## What it is

A button on every chart tab ("Save as a picture", not for a trashed person) opens a modal `<dialog>` (the app's own `Dialog`: focus moves in and
is trapped, Esc closes, focus returns to the button). Choices: for 八字 which picture (pillars or sky at birth), the header (minimal, with label,
full), the colours (light, dark, print) and, since M7.6b, the file type (SVG or PNG). The Western layers and detail, the 紫微 period, layout, 神煞 rows and 飞化 palace and the 八字 pillar
order are not controls here: each picture publishes what it shows now (`picture-state.svelte.ts`, by context) and the dialog sends exactly that.
`as_of` and the language are the page's. The preview is the route with `preview: true`, asked again 300 ms after a change.

**M7.6b, how the file is made.** *SVG*: "Text drawn as shapes" (the default, looks the same everywhere) or "Editable text" (may look different in other programs). The
body carries `text_mode: "live"` only for editable text; otherwise the field is absent and the server's default (outlines) applies. *PNG*: a size (small 1200, medium 2400,
large 4096 px on the long side) and a background (paper colour or transparent), sent as `png_size` and `background`; no text choice, because the server refuses live text for a
PNG, and the dialog says a PNG always has its text drawn as shapes. Each group of fields is sent only with its own file type (an SVG refuses the PNG fields), so a choice left over
from the other type never travels. The last file choices (type, editable text, size, background) are remembered per viewer in `localStorage` under
`seshatlas.charts.export.file`, read when the dialog opens, written when a radio is chosen, and every read and write is in `try/catch`: blocked or junk storage gives the defaults and
nothing else depends on it. The header and colours are not remembered (a remembered `full` header would be a privacy choice made for a different person). The preview shows the PNG's own
bytes in the same `<img src="blob:...">`; the raw fetch takes `image/png` only when a PNG was asked for (an SVG answer to a PNG request is `RESPONSE_INVALID`, never saved under the wrong
name), and Download saves under the server's file name, whose extension is `.svg` or `.png`.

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
   **M7.6b:** `OUTLINE_MISSING_GLYPH` (a character of the label or the birth place line, or of a chart data pack's name, that drawn text does not include) is shown with its
   cause, read from the finding's pointer (`/body/header`: the label for "With label", the label or the birth place line for "Full"; `/body/text_mode`: a pack's name) and two
   buttons that each change one choice and ask for the preview again: "Use the short header" (not for a pack's name) and, for an SVG only, "Use editable text". Neither is ever
   pressed for the person, and neither is remembered: they are a way out of this picture, not a new habit. A PNG offers the short header only, because live text is SVG only.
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
| Saving is recorded under "What has left the system": when, which chart, the file type, the colours and the header (M7.6b: file type added); the record holds no picture; the preview records nothing | record tests of ADR-0071; `records.test.ts` (the wording by `format`); e2e |
| No name, no alias, (no place name unless the header is full) and no latitude or longitude | `expectNoPerson` and the place-text check on every file the matrix lets out |
| SVG: only drawn shapes and text: no script, links, hidden data fields or metadata | `expectClosed`: the closed vocabulary grep on every file; e2e greps the downloaded file |
| PNG (M7.6b): only pixels, with no embedded metadata: no EXIF, no XMP, no colour profile and no text chunks | ADR-0074: the server test decodes the PNG with sharp and finds no EXIF, XMP, ICC, text or time chunk; e2e reads the downloaded bytes' chunk list for `tEXt`, `zTXt`, `iTXt`, `eXIf`, `iCCP`, `tIME` |
| Text drawn as shapes (SVG default, and every PNG): the letters cannot be selected or searched; only the title and description, which screen readers use, are plain text (M7.6b) | ADR-0074: the outlined file has no `<text>` and no `font-family`, `<title>` and `<desc>` stay real text (core tests); e2e saves the default SVG and finds no `<text` and no `font-family` |
| Editable text: real text that another program may show in a different font, and that can be selected and searched (M7.6b) | ADR-0074 live mode keeps `<text>` with a font stack; e2e saves a file with editable text and finds `<text` and the header's words |
| A PNG always has its text drawn as shapes (M7.6b) | the route refuses live text for a PNG (`TEXT_MODE_NOT_FOR_PNG`); the dialog has no text choice for a PNG and never sends `text_mode` with one (component test) |
| The size is the long side in pixels, 1200, 2400 or 4096; "Transparent" leaves out the paper colour (M7.6b) | ADR-0074: decoded size and a transparent and a paper corner (server); e2e reads the chosen size from the downloaded file's header and finds a clear corner |
| One line in the footer, always in view: anyone who gets the file can read the birth date and time it shows | the first two rows |

Not promised: that the picture cannot be traced to the person by its content (a chart is its own fingerprint), or anything about a file after it
leaves. "Within about a kilometre" is the review's finding, not a test of this dialog.

## What has left the system

A record with `destination: file` and a `chart_ref.format` reads "Saved as an SVG file" or (M7.6b) "Saved as a PNG picture", then the chart, the colours, the header and the date it was
read at (`records.ts`). A copy keeps "Copied" and "Birth chart as Markdown". Nothing else of the record is shown. After a save the page reads the
list again (`onrecorded`).

## Accessibility and layout

Radio groups with their hints and reasons wired by `aria-describedby`; a greyed-out choice keeps its reason as visible text with real links (a link
closes the dialog so the page behind can be seen); a polite status says "Preview updated."; a refusal is an alert. At 390 px the controls stack and
the dialog body scrolls; forced-colours borders, no motion of its own. axe passes open and with the place held back in en and zh-CN, light and dark.
M7.6b: from 48 rem the preview stays in view (sticky inside its own box, so it never covers "What this file shows") while the long column of choices scrolls; a refusal is
scrolled into view (`block: nearest`, no animation), because on a phone the preview sits under the controls and a choice at the top would otherwise refuse out of sight; after a
refusal's button the focus goes to the choice that changed. Seen at 390 and 1280 px, light and dark, en and zh-CN (the SVG and PNG states, the missing-glyph refusal, a consent refusal).

## Shortcuts

- The download's object URL is revoked after a minute (a click cannot tell us the browser has the file).
- zh-TW is generated from zh-CN (ADR-0044), not hand-reviewed.
- Layers, period and the rest are changed on the page, not in the dialog; a picture that is not on screen (a closed tab) sends the defaults.
- (M7.6b) The refusal for a character that cannot be drawn cannot say whether the label or the birth place line is the one with it when the header is "Full" (the route reports one
  finding for both); the dialog says "the label or the birth place line". A refusal caused by a chart data pack's name on a PNG has no button (the sentence says to choose an SVG with
  editable text; the controls are beside it).
- (M7.6b) The font of editable text is whatever the program that opens the file picks; the dialog says so and promises nothing about it.

## Tests

`ChartExportButton.svelte.test.ts` (45: 28 of M7.5b and, since M7.6b, 17 on SVG or PNG, the request bodies, the PNG preview and download, remembered choices, the missing-glyph
refusal and its buttons, axe in light and dark in en and zh-CN with the PNG options open), `export.test.ts` (24), `records.test.ts` (6), `api/binary.test.ts` (7), the `EntityDetail`
test (picture record) and `e2e/tests/m75-chart-export.spec.ts` (9: download and file grep, Esc and focus, planets-only, now with editable text so its greps read words, a client,
390 px, axe x4, now also with the PNG options open) and `m76b-chart-export-formats.spec.ts` (3: a PNG downloaded and read, an SVG with default text and no `<text>`, the
missing-glyph refusal). The assertions of M7.5b that changed: the planets-only e2e asks for editable text (the default text is shapes, so a grep for words would pass for nothing).
