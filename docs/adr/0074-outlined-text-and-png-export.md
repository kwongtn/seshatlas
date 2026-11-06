# ADR-0074: Outlined text and PNG export (M7.6)

Status: accepted, 2026-11-07. Step M7.6 of `docs/ideas/m7-chart-svgs.md` (sections 6, 7, 11, 12); plan default 3a (exported text is outlined by default,
live text is an option) and 6a (our own CC0 glyphs, CJK outlines from an OFL font after a licence check). Builds on [ADR-0064](0064-chart-scene-core.md) (the
scene and its closed serializer) and [ADR-0071](0071-static-chart-svg-export.md) (the export route and its gates). The export dialog got the new choices in M7.6b
([ADR-0073](0073-chart-export-dialog.md), amended in place); SPEC.md, README.md and docs/IMPLEMENTATION.md were not touched.

## The fonts, and why these

**Noto Sans SC and Noto Sans TC, Regular, version 2.004**, from the official upstream `notofonts/noto-cjk` at the pinned commit
`f8d157532fbfaeda587e826d4cd5b21a49186f7c` (`Sans/SubsetOTF/SC/NotoSansSC-Regular.otf`, `.../TC/NotoSansTC-Regular.otf`, `Sans/LICENSE`). Licence: **SIL Open
Font License 1.1**, read in `Sans/LICENSE` and in each font's name table ("(c) 2014-2021 Adobe", licence URL scripts.sil.org/OFL). SC and TC are two fonts
because 禄/祿 are different characters and shared characters have regional shapes; a zh-TW picture uses TC, zh-CN and en use SC. 丑 stays 丑 (the Traditional
converter keeps it, ADR-0067, and the TC font has it). The Latin letters and digits come from the same fonts (one family, no third font). The sha256 of each file is
in the header of `scripts/build-chart-outlines.mjs`; the font files are not in the repository and not in the image.

OFL consequences, all met: the outline data is a derivative of the fonts, so it stays under the OFL and carries the copyright (`outlines/OFL.txt` beside it, and in
`THIRD-PARTY-NOTICES.txt`, which the server build now fails without); the Reserved Font Name rule is not touched (we name no font as ours); a picture drawn with the
outlines is a document and takes no licence from the font. Rows are in `docs/ATTRIBUTION-deps.md` and `docs/LICENSING.md`.

## The closed vocabulary

`scripts/build-chart-outlines.mjs` (`corepack pnpm chart:outlines --fonts <dir>`; deterministic, sorted, no clock, no randomness; `opentype.js` 2.0.0, MIT, a **dev
dependency** only) collects every character the pictures can print: the literal strings of the scene builders, `export-strings` (en, zh-CN, zh-TW), the provider and
render tables, the built-in packs (紫微, 八字, Western names), iztro's zh-CN and zh-TW tables, lunar-typescript's name tables, the Traditional form of each (the display
converter), printable ASCII and a few signs (° ′ · dashes, quotes). Result: **702 characters for SC, 730 for TC** (282 with their own outline, the rest identical to SC and
stored once). Committed data: `outlines/sc.generated.ts` 270 KB and `tc.generated.ts` 164 KB of TypeScript (1/1000 em, y down, relative path data, 1 decimal); in a bundle 428 KB.
A character the font lacks is listed in the data (`*_NOT_IN_FONT`), so a test (`scripts/build-chart-outlines.test.ts`) fails when a new word brings a new character until the
script is run again. A sweep of 24 births x 3 languages x all four charts and their options (core test, over 5,000 text nodes) draws every character: the vocabulary is closed in practice.

## The subpath, and the web bundle

The data and the layout code are reachable only through **`@seshatlas/core/chartviz/outlines`** (`createOutliner(variant)`, `outlineMissing(text, variant)`). The serializer
in `@seshatlas/core/chartviz` knows only the type `TextOutliner` and takes the function as an option, so nothing in the web bundle's import graph reaches the data (a core test
walks the graph from the entry points and greps `apps/web`). Measured with `apps/web/scripts/report-size.mjs` on the web build made inside the new image: 1,986.4 kB raw
(685.6 kB gzip), against 1,985.8 kB before: +0.6 kB, which is the serializer's new branch and the request schema, not data.

## Text mode (serializer)

`sceneToSvg(scene, { mode: 'file', theme, textMode: 'live' | 'outlines', outliner })`. The scene builders and their goldens are unchanged. In outlines mode each text node becomes
`<path>` data in the same position in the same group, laid out with the font's advance widths (a CJK character is one em) and the node's size, anchor, `dy` and rotation; colours
are the same tones. A halo becomes a second path under the text (portable: it does not rely on `paint-order`); bold is a thin stroke in the text colour (**shortcut:** the data holds
Regular only; ship a Bold subset if the owner wants true bold). `<title>` and `<desc>` stay real text for screen readers. The file has no `<text>` and no `font-family`. An unknown
character is the typed error `OUTLINE_MISSING_GLYPH` (a `SceneError`), never a box and never another font. Tests: same keys and roles and the same order of drawn text in both modes,
deterministic bytes, the closed-SVG grep (with the new `outlined` flag), three goldens (`bazi-pillars-zh-CN`, `bazi-pillars-zh-TW-chou`, `western-planets-en`, `*.light.outlined.svg`).

## The route (contract for the dialog)

`POST /api/entities/:id/charts/export`, ADR-0071 unchanged, plus three optional fields:
- `text_mode`: `"outlines"` (default) or `"live"`. For PNG only `outlines` (or absent): `"live"` is `422 TEXT_MODE_NOT_FOR_PNG`.
- `png_size`: `1200 | 2400 | 4096`, pixels on the long side, default 2400. Only with `format: "png"` (else `422 PNG_OPTION_NOT_FOR_SVG`).
- `background`: `"paper"` (default, the theme's paper colour) or `"transparent"` (the paper rectangle is left out). PNG only, same rule.
`format: "png"` answers `image/png`, file name `seshatlas-<kind>-<as-of>-<6 hex>.png` (`...-preview.png` for a preview), the same headers. `FORMAT_NOT_AVAILABLE` is gone. The record's
`chart_ref` has `format: "png"` or `"svg"` and `text_mode: "outlined"` or `"live"` (the stored word is `outlined`, the request word `outlines`); the audit event repeats both. Nothing else
in the record changed: no size, no picture, no name.
New refusal: **`422 OUTLINE_MISSING_GLYPH`** (finding code), when the label (the pseudonym) or the birth place of the `label`/`full` header has a character outside the set, or a pack's own name
has one. Nothing is written; the detail tells the way out: the minimal header, or an SVG with live text. It is never dropped or drawn in another font. The dialog should show it next to the header
choice and offer live text (SVG only). Expect it for a Chinese birth place outside the 700 characters.

## PNG

Always built from the OUTLINED SVG that the serializer produced in this process (never a client's SVG: librsvg can follow references in a hostile file). The root gets its pixel size, so the long side is
exact; sharp (already a dependency) with `limitInputPixels` of 4096 x 4096, sRGB, no metadata. Same gates in the same order, the same single slot (a raster that outlives the 10 s budget keeps the slot until it
ends), the same budget, preview semantics and size rules (SVG at most 2 MB; PNG at most 16 MB as a stop). Measured: the raster takes 17 to 98 ms for 紫微 and 八字 at 1200 to 4096 px (in process, warm);
a whole request inside the container, calculation included, 41 to 101 ms. PNGs are 140 to 920 KB. Tests: decoded with sharp (size, `image/png`, no EXIF, XMP, ICC, text or time chunk), the privacy
matrix runs every cell as live text, outlined text and PNG with the same gate answers, a transparent and a paper corner, preview equals download, limits.

## Proof that no font is needed

`apps/server/src/test/png-ink.ts` takes the live-text SVG (it says where each word goes) and counts ink in each word's box of the PNG: over 95 percent of the boxes have ink, and a blank sheet has none. The same
check runs in the **real image** by `scripts/docker-chart-png-smoke.mjs` (`docker build -f deploy/Dockerfile -t seshatlas:m76 .`, then `corepack pnpm exec tsx scripts/docker-chart-png-smoke.mjs --image seshatlas:m76`):
`--read-only`, all capabilities dropped, set up through the API, a person with a birth chart, six PNGs in zh-CN, zh-TW and en. Result on OrbStack: the image has no `fc-list`, no font directory and no font file;
the image's own sharp draws live `<text>` as 288 dark pixels (boxes) for "紫微斗数 ABC"; all six PNGs pass (every word box inked). Image: 480 MB (node:24-bookworm-slim is 412 MB); the outline data adds about 0.43 MB
to `main.js` and 5 KB of notices. The data is bundled code, so no copy step could forget it (a test bundles the subpath and checks the notices carry the OFL text).

## Not done

Chart style packs (M7.7), the self-contained HTML export and a server PDF (M7.8), the Bold weight, outlines for text outside the closed set (a free label in Chinese; the dialog explains the refusal and offers the short header or editable text, M7.6b).
