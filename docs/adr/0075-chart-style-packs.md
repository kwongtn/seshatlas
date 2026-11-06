# ADR-0075: Chart style packs (M7.7)

Status: accepted, 2026-11-07. Step M7.7 of `docs/ideas/m7-chart-svgs.md` (sections 5.3, 9, 11); plan default 7a (style packs are in M7: palette, glyph paths,
layout parameters, labels; no code and no SVG in packs). Builds on [ADR-0045](0045-pluggable-method-packs.md) (several packs per adapter, the person chooses),
[ADR-0052](0052-chart-data-packs-and-schools.md) (data packs and their validators), [ADR-0064](0064-chart-scene-core.md) (the scene, tones, the closed serialiser),
[ADR-0071](0071-static-chart-svg-export.md) and [ADR-0074](0074-outlined-text-and-png-export.md). SPEC.md, README.md and docs/IMPLEMENTATION.md were not touched.
The authors' guide is `docs/CHART-STYLE-PACKS.md`.

## The adapter and its files

A style is a **method pack with `adapter: chart-style` and `input_kind: chart`**, so the installer, the zip limits, the SPDX `license` field, the Method packs
list and the enabled flag are reused; the adapter id is added to `BUILTIN_ADAPTERS` and `checkMethod` calls `chartStyleProblems` (as for `western-astrology`).
`packages/core/src/chartviz/style.ts` holds the validator, the resolver and the helpers. Four optional files, each with exactly one top-level key; anything unknown is
**refused, not ignored**, with a finding that names the file and the thing at fault:

| File | Holds | Rules |
|---|---|---|
| `palette.yaml` (`tones`) | all 24 tones, `light`, `dark`, `print` | `#rrggbb` only (a 3-digit form, a name, `url()`, `var()` are refused; capitals are written back in lower case); contrast per theme against `paper` and `face`: text 4.5:1, meaningful lines 3:1, plus `fill.sign.alt` (the rules of `tones.test.ts`, now one function) |
| `glyphs.yaml` (`glyphs`) | `{ box: 24, d }` for a **built-in** glyph key | the closed path grammar of `path-data.ts`, at most 400 segments and 4 KB each, 128 glyphs, numbers within -100..100; `d` is **re-serialised** from the parsed form (`transformPathData(d, 1, 0, 0)`) |
| `layout.yaml` (`layout`) | 28 named parameters of the built-in layouts | numbers in ranges, words from lists, dash lists of at most 6 numbers; the ring radii must leave room; `[4, 2, 1, 2]` is the transit ring's and refused for an aspect |
| `labels.yaml` (`locales`) | 23 short labels per locale | one plain line, 1 to 40 characters, no control, bidi or line-separator character, no `\|`; at most 20 locales |

The reserved-key check, YAML tags, duplicate keys, a second document and alias bombs are caught as for every pack (`hasForbiddenKey`, the pack YAML reader). A style cannot carry
an SVG element, CSS, a font, a URL, a script or a layout algorithm: a Vedic layout is code, chosen by name later.

## Built-ins

`chart-style-default` restates the built-in look as data (palette and layout) and **changes no byte**: a test builds every scene with it and compares the scenes and the files;
`chart-style-print` is greys only (the dark column is the light one turned over) with a dash or width for each aspect kind and `stroke.scale` 1.25; `chart-style-high-contrast`
is one palette file (letters 7:1, lines 4.5:1, tested) and was cheap, so it ships. All are CC0, publisher `builtin`, in `packages/packs/methods/` (copied whole into the image by `build.mjs`).

## How a style reaches the picture

- **Builders:** `buildWesternScene`, `buildZiweiScene`, `buildBaziPillarsScene`, `buildBaziSkyScene` take an optional resolved `style` (`ChartStyle`: palette or null, glyphs, a complete layout,
  the labels of the chart language). It changes how the same payload is drawn, never a calculation: ring radii (`ringsOf`), aspect widths and dashes (`aspectLook`), labels (`withLabels`),
  the defaults of density, layers, `ziwei.text` and `bazi.order` (an option the caller passes wins), glyph paths and `stroke.scale`. Keys, text nodes and their order are unchanged.
  **Shortcut:** glyph overrides are scoped module state (`withGlyphs`) around the synchronous build, because the builders have many glyph call sites.
- **Files:** `sceneToSvg` takes `palette` and prints its literal hex for the theme asked for (checked again as `#rrggbb` at the boundary). A footer line `style <id>@<version>` is added
  under the picture (`withFooter`, layer `footer`; also in the description). It is ASCII in every language because the outlined text has only a closed character set.
- **Screen:** `SceneSvg` takes the palette and sets `--t-<tone>` on the svg root from script (`style.setProperty`, which the CSP allows; no `style` attribute and no CSP change) as
  `light-dark(light, dark)`, and every colour is `var(--t-x, var(--c-x))`, so the app token is the fallback and the theme still follows. The default style (and a pack whose palette equals
  the built-in one) sets nothing. The aspect legend and the body chips follow the style too. **Not applied on screen:** the style's default density and layers (the person's own remembered
  switches win; they apply to exports and the preview), and the `print` column in the print view (printing forces the light scheme, so it prints the `light` column; export with the Print theme for the
  `print` column). `ziwei.text` and `bazi.order` are the starting direction when the person has not chosen one on that device.

## Choosing, the settings field and the fallback

`chart_styles: { western?, ziwei?, bazi? }` (pack ids) is a new optional top-level field of the settings **document** (JSON; no table or column changes, so no migration and nothing for the SQL
portability guard). It sits **outside `charts` on purpose**: `charts` feeds the providers' options and cache keys, a style must not. `PUT /api/settings` refuses an id that is not an installed, enabled,
readable chart-style pack (`CHART_STYLE_UNKNOWN` at `/body/chart_styles/<family>`); a group left out of a PUT is kept, `{}` clears it. Only the person sets it: no MCP path, and an import never changes it.
The Method packs list shows the styles without "Use this one" and points to Settings > Charts > **Appearance**, which has a style per family, the pack's name, version, publisher and licence, and a
sample chart in light and dark. The sample is drawn by `GET /api/chart-styles/preview` (SVG for an `<img>`, strict CSP, a fixed **fictional** birth, no entity read) with the export's own code.
A chosen style that is gone (`not_installed`, `disabled`, `invalid`) falls back to `chart-style-default` and says so: the settings page shows a note, the export has `x-chart-style-fallback: <reason>:<id>`.

## The record, and stale charts

The export route uses the **active style of the picture's family** (no new body field) and records `chart_ref.style = '<id>@<version>'` (the field's pattern now allows `@`; `default` if not even the built-in
pack is installed). The response has `x-chart-style`. The style is not in the payload and not in any provider key: a test changes the style of all three families and sees the same payloads, input hashes and ETag.

## Deferred

A style per person or per chart; true bold and pattern fills (the print style uses dashes and widths); the `print` column in the print view; the style's density and layers on screen; invalidation of the web's
cached style when a pack is reinstalled (shortcut: reload the page); new layouts (M7.8); `Noto` outlines for label characters outside the closed set (such an export is refused with the reason).
