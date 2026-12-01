# Chart style packs: a guide for pack authors

A chart style pack is a method pack (`method.yaml`) with `adapter: chart-style` and `input_kind: chart`. It changes how the **chart pictures**
(the Western wheel and its element and modality counts, the 紫微斗数 palaces, the 八字 pillars and sky ring, the North and South Indian squares of the Vedic chart and the other Vedic and KP pictures, and the Mesoamerican birth-day picture and the Feng Shui pictures) are drawn: the colours, some of the symbols, the line widths and a few short
labels. It never changes a calculation, and what a chart says is not in it: the same stored chart can be drawn in any style, and choosing a style
never makes a stored chart stale. Several styles can be installed side by side; **Settings > Charts > Appearance** lets the person pick one for each of
the five families (Western, 紫微斗数, 八字, Vedic, Calendar and cycle diagrams) and shows a made-up sample chart in light and dark. Nothing picks a style automatically, and installing a
pack never changes the choice. Design and decisions: ADR-0075.

The built-in styles `chart-style-default` (the look the app has always had), `chart-style-print` (greys only; the six aspect kinds are told apart by dash
and width) and `chart-style-high-contrast` (letters at 7:1 or more) live in `packages/packs/methods/`. **Do not edit them.** Copy the folder, give the copy
its own `id`, and change the copy.

## What a pack can and cannot carry

A pack is **data**: four small YAML files with numbers, `#rrggbb` colours, short words and path data for glyphs. It cannot carry an SVG element, CSS, a
font, a URL, a script or a layout algorithm, and a file with any key the validator does not know is **refused, not ignored**. New picture layouts
(an East Indian square chart, say) are code: a pack can only choose between the layouts the app has, by name, and tune their numbers.
The **Vedic** family styles both square pictures (`vedic-north` and `vedic-south`), the dasha periods picture (`vedic-dasha`), the nakshatra ring (`vedic-nakshatra`), the Ashtakavarga points picture (`vedic-ashtakavarga`) and the KP sub lord picture (`kp-sublords`); they draw with the existing tones only (the frame in `line.strong`,
the numerals and degrees in `muted`, the grahas and the marks in `ink`), so a palette written for the other families already covers them.
The **Western** family also styles the element and modality counts (`western-counts`): it draws the sign symbols of the cells (the glyph keys `sign.aries` ... `sign.pisces` of the wheel, and the sign names `western.sign.<sign>` of the label table) and nothing else a pack could replace; the palette is the neutral tones of the wheel.
The **Calendar and cycle diagrams** family (`cycles`) styles the Mesoamerican birth-day picture (`mesoamerican-birth`), the Mesoamerican cycles picture (`mesoamerican-cycles`), the two Feng Shui pictures (`fengshui-mansions` and `fengshui-plate`), the numerology pinnacles picture (`numerology-pinnacles`), the Hebrew year picture (`hebrew-year`), the Feng Shui facing ring of the 24 mountains (`fengshui-facing`) and the Human Design centres and channels picture (`human-design-centres`: the nine centres on a ring of our own, a defined centre told by a second ring and a defined channel by a solid line against a dashed one, the same tone and width for all).
It uses **neutral tones only**, `ink`, `muted`, `faint`, `line`, `line.strong`, `paper` and `face`: a mark is told by a word, a stroke or an inverted cell and never by a hue (no colour marks good or bad, strong or weak, or an element), so
a palette written for the other families already covers it and a pack cannot make these pictures say more by colour. It has **no replaceable words** at first: a `labels.yaml` key that starts with `cycles.` is refused like any unknown label.

## How a style is applied

- **Palette:** every drawn thing has a *tone* (`ink`, `aspect.trine`, `element.wood` ...), never a colour. The picture on screen reads the tone's colour from
  the style (as `light-dark(light, dark)`, so the theme still follows) and falls back to the app's own colour; a file (SVG or PNG) gets the literal
  `#rrggbb` of the theme the person chose for the export (light, dark or print). The print view of a page prints the light column on white.
- **Glyphs:** a glyph key (`body.sun`) is replaced by your path, drawn at the same place and size.
- **Layout:** the numbers and words in `layout.yaml` replace the built-in layout's constants (ring radii, line widths, dashes) or supply a default for
  something the person did not choose (the 紫微 text direction, the 八字 column order, the detail, the layers). What the person chose on the page or in the
  export dialog always wins.
- **Labels:** short words for the chart language replace the built-in short words (`Asc`, `Ari` ...); a locale the pack does not list keeps the app's words.
- A file records the style it was drawn in (`style chart-style-print@1.0.0`, small, in the footer, and in the export record), so a file can be told from
  another. If the style the person chose is gone, the default is used and the export says so (`x-chart-style-fallback`).

## Files

`method.yaml` lists the files in `data:`. Each is optional, and a file you leave out keeps the built-in value.

| File | Top key | Holds |
|---|---|---|
| `palette.yaml` | `tones` | every tone, with `light`, `dark` and `print` colours |
| `glyphs.yaml` | `glyphs` | replacement path data for built-in glyph keys |
| `layout.yaml` | `layout` | named numbers and words for the built-in layouts |
| `labels.yaml` | `locales` | short words per locale |

Limits and rules the validator enforces (and the finding it gives, with the file and the name of the thing at fault):

### palette.yaml

`tones:` a table of **all** these tones, each `{ light, dark, print }`: `paper face fill.sign.alt ink muted faint line line.strong aspect.conjunction
aspect.sextile aspect.square aspect.trine aspect.opposition aspect.minor mutagen.lu mutagen.quan mutagen.ke mutagen.ji element.wood element.fire
element.earth element.metal element.water transit`. A missing tone, an unknown tone, a missing or extra theme is refused.

- A colour is `#rrggbb`: six hex digits. **Three-digit forms (`#fff`), colour names (`red`), `rgb()`, `url()`, `var()` and anything else are refused**, so a
  file only ever gets six hex digits. Capitals are accepted and written back in lower case.
- **Contrast**, checked per theme against the paper (`paper` and `face`): the letters (`ink`, `muted`, the four 四化 tones, `transit` and the five
  elements) need **4.5:1**; the lines and marks that carry meaning (`ink`, `faint`, `line.strong`, the six aspect tones, the 四化 tones, `transit`,
  the elements) need **3:1**; `ink` and `muted` need 4.5:1 on `fill.sign.alt` and `line.strong` and the aspect tones 3:1 on it (the aspect grid tints
  a cell with it). A finding names the pair and the ratio: `light: ink on paper is 1.0:1, text needs 4.5:1`.
- Colour is never the only cue: aspects differ by dash, 四化 by character, elements by character. Hues are yours to choose.

### glyphs.yaml

`glyphs:` a table of glyph key -> `{ box: 24, d: "..." }`. The keys are the built-in ones and no others (an unknown key is refused):
`sign.aries` ... `sign.pisces`, `body.sun` ... `body.vesta` (sun moon mercury venus mars jupiter saturn uranus neptune pluto lilith chiron ceres pallas juno vesta),
`aspect.conjunction sextile square trine opposition quintile biquintile sesquiquadrate quincunx`, `mark.retrograde`.

- `box` must be `24`: the path is drawn in a 24 x 24 box as a **line** (no fill, round ends), at the width the app gives the glyph.
- `d` uses only the commands `M L H V C S Q T A Z` (upper or lower case) followed by plain decimal numbers: no exponent, no unit, nothing else.
  At most **400 segments** and **4 KB** per glyph, at most **128 glyphs** in the file, and every number between -100 and 100.
- The path is **re-serialised** by us from the parsed form, never copied through, so what is stored is what we wrote, not what you sent.

### layout.yaml

`layout:` a flat table of parameter -> value. Numbers have a range, words come from a short list, and there are no expressions. An unknown parameter is refused.

| Parameter | Value | Built-in |
|---|---|---|
| `western.ring.sign_in`, `western.ring.house_no`, `western.ring.inner` | share of the outer ring, 0.7-0.9, 0.35-0.6, 0.25-0.5 (rounded to whole units) | 0.8367, 0.4796, 0.4082 |
| `stroke.scale` | multiplies every line and glyph width, 0.5-3 | 1 |
| `western.aspect.width.<kind>` | line width, 0.5-6 | 1.5 (conjunction), 1.25 (sextile), 2.25 (square), 1.25 (trine), 1.5 (opposition), 1.5 (minor) |
| `western.aspect.dash.<kind>` | list of at most 6 numbers, 0.5-20; `[]` is a solid line; `[4, 2, 1, 2]` belongs to the transit ring | `[]`, `[6, 4]`, `[]`, `[]`, `[10, 3]`, `[1, 4]` |
| `density` | `glyphs`, `labelled` or `full`: the detail when nobody chose one | (not set: `labelled`) |
| `ziwei.text` | `horizontal` or `vertical` star names | `horizontal` |
| `bazi.order` | `ltr` (年月日时) or `rtl` (时日月年) pillars | `ltr` |
| `western.layers.<layer>` | `on` or `off` for `signs houses angles aspects-major aspects-minor degrees retrograde aspect-grid transit` | (not set) |

`<kind>` is `conjunction`, `sextile`, `square`, `trine`, `opposition` or `minor`. The ring radii must leave room for the labels (`inner` well below `house_no`,
`house_no` well below `sign_in`); a layout that squeezes them is refused.

### labels.yaml

`locales:` a table of locale -> label -> text. At most **20 locales**; a locale is `en`, `zh-CN`, `zh-TW`, `pt-BR` ... ; `zh` serves `zh-CN` and `zh-TW`.
A label is **one plain line of 1 to 40 characters**: no line break, no control or direction (bidi) character, no `|`. The labels you may set:
`western.asc`, `western.mc`, `western.retrograde`, `western.sign.aries` ... `western.sign.pisces`, `ziwei.soul_mark`, `ziwei.body_mark`, `ziwei.original_mark`,
`bazi.position.year`, `bazi.position.month`, `bazi.position.day`, `bazi.position.hour`, `bazi.luck`, and for the Vedic squares `vedic.asc`, `vedic.retrograde` and the
nine abbreviations `vedic.graha.sun`, `vedic.graha.moon`, `vedic.graha.mars`, `vedic.graha.mercury`, `vedic.graha.jupiter`, `vedic.graha.venus`, `vedic.graha.saturn`,
`vedic.graha.rahu`, `vedic.graha.ketu` (the built-in words are Su Mo Ma Me Ju Ve Sa Ra Ke, so a pack can set the Sanskrit-based abbreviations). An unknown label is refused.
Pictures saved as outlined shapes (the default for files) draw every letter from a built-in character set, so a character outside it makes that export
refuse with the reason (choose editable text for the file, or a label from the common characters).

## How to write one

1. Copy `fixtures/packs/valid/chart-style-example` (or a built-in folder) to a new folder and give `method.yaml` a new `id` (lower-case letters, digits,
   hyphens), a `version`, a `name`, your `publisher` and a `license` with an SPDX identifier (`license.spdx`).
2. Keep only the files you change. A palette must be complete: copy `chart-style-default/palette.yaml` and change the colours.
3. Check it (below), zip the folder (the files at the top of the zip) and import it in Settings > Packs, or install it with `seshatctl`.
4. In Settings > Charts > Appearance choose it for a family and look at the sample in light and dark.

## Checking a pack

`seshatctl pack validate <folder>` (or importing it in Settings) reads the files and **refuses** the pack, installing nothing, for: a key or file the validator
does not know; a reserved key (`__proto__`, `constructor`, `prototype`); a missing tone or theme; a colour that is not `#rrggbb`; a contrast that is too low;
a glyph that is not in the grammar, too long, with too many segments, with a number outside -100 to 100, or for a key the app has no glyph for; a number
outside its range or a word outside its list; a label that is not one plain line; more than 128 glyphs or 20 locales. The YAML reader itself refuses duplicate keys, tags,
more than one document and alias bombs.

What it cannot check: whether a palette is *beautiful* or whether a glyph reads as the symbol it replaces. Look at the sample.

## An example pack

`fixtures/packs/valid/chart-style-example` is this pack. It moves the aspect and 四化 hues to blue, orange, teal and purple, draws the Sun as a ring with a dot,
widens the sign ring, thickens the lines, makes 紫微 star names vertical, reads the 八字 pillars right to left and abbreviates the sign names in capitals.

```yaml
# example-pack: chart-style / method.yaml
schema: seshatlas/method/v1
id: example-chart-style
version: 1.0.0
name: { en: "Example: colour-blind friendly hues", zh-CN: "示例：色盲友好的色相" }
description: { en: "An example chart style: other hues for the aspects and the 四化, a ring-and-dot Sun, a wider sign ring, short sign labels.", zh-CN: "示例图表样式：相位与四化换了色相，太阳用圆环加点，星座环更宽，星座用简短标签。" }
publisher: Example Author
license:
  spdx: "CC0-1.0"
  note: "Colours, numbers and one drawn glyph written for this example; no third-party material."
adapter: chart-style
input_kind: chart
data:
  - ./palette.yaml
  - ./glyphs.yaml
  - ./layout.yaml
  - ./labels.yaml
```

```yaml
# example-pack: chart-style / palette.yaml
# The default palette with the four aspect hues and three 四化 hues moved to blue, orange, teal and purple, which are easier to tell apart with common colour blindness.
# Every tone must be present, as #rrggbb, and pass the contrast checks (docs/CHART-STYLE-PACKS.md).
tones:
  paper: { light: "#f4ecdf", dark: "#1b1814", print: "#ffffff" }
  face: { light: "#fbf7f0", dark: "#25211c", print: "#ffffff" }
  fill.sign.alt: { light: "#ebe1d0", dark: "#141210", print: "#ededed" }
  ink: { light: "#2a2420", dark: "#ede4d4", print: "#000000" }
  muted: { light: "#5b5147", dark: "#b8ac9b", print: "#3a3a3a" }
  faint: { light: "#8a7e70", dark: "#7d7264", print: "#666666" }
  line: { light: "#ddd2c0", dark: "#38322a", print: "#cccccc" }
  line.strong: { light: "#837462", dark: "#7f7464", print: "#595959" }
  aspect.conjunction: { light: "#2a2420", dark: "#ede4d4", print: "#000000" }
  aspect.sextile: { light: "#0b4f8a", dark: "#8ec5ff", print: "#262626" }
  aspect.square: { light: "#8a3700", dark: "#ffb27a", print: "#000000" }
  aspect.trine: { light: "#00594d", dark: "#7fe0cf", print: "#000000" }
  aspect.opposition: { light: "#5e1a8a", dark: "#d9a8f0", print: "#1a1a1a" }
  aspect.minor: { light: "#8a7e70", dark: "#7d7264", print: "#595959" }
  mutagen.lu: { light: "#8a3700", dark: "#ffb27a", print: "#000000" }
  mutagen.quan: { light: "#0b4f8a", dark: "#8ec5ff", print: "#262626" }
  mutagen.ke: { light: "#00594d", dark: "#7fe0cf", print: "#404040" }
  mutagen.ji: { light: "#2a2420", dark: "#ede4d4", print: "#000000" }
  element.wood: { light: "#3b6233", dark: "#a9cf99", print: "#4a4a4a" }
  element.fire: { light: "#9a3223", dark: "#f0a492", print: "#000000" }
  element.earth: { light: "#7d5112", dark: "#e8c27e", print: "#6b6b6b" }
  element.metal: { light: "#5b5147", dark: "#b8ac9b", print: "#333333" }
  element.water: { light: "#34508a", dark: "#a3b8e6", print: "#1f1f1f" }
  transit: { light: "#263d6d", dark: "#c2d1f0", print: "#4d4d4d" }
```

```yaml
# example-pack: chart-style / glyphs.yaml
# Replace a built-in glyph: a ring with a dot for the Sun. Path data in a 24 x 24 box, drawn as a line (no fill) with round ends.
glyphs:
  body.sun:
    box: 24
    d: "M4 12A8 8 0 1 0 20 12A8 8 0 1 0 4 12ZM11.4 12L12.6 12"
```

```yaml
# example-pack: chart-style / layout.yaml
# Named numbers and words for the built-in layouts. Leave out what you do not want to change.
layout:
  western.ring.sign_in: 0.85
  western.aspect.dash.minor: [1, 5]
  stroke.scale: 1.2
  ziwei.text: vertical
  bazi.order: rtl
```

```yaml
# example-pack: chart-style / labels.yaml
# Short words per locale. A locale the pack does not list keeps the app's own words.
locales:
  en:
    western.asc: ASC
    western.mc: MC
    western.retrograde: R
    western.sign.aries: ARI
    western.sign.taurus: TAU
    western.sign.gemini: GEM
    western.sign.cancer: CAN
    western.sign.leo: LEO
    western.sign.virgo: VIR
    western.sign.libra: LIB
    western.sign.scorpio: SCO
    western.sign.sagittarius: SAG
    western.sign.capricorn: CAP
    western.sign.aquarius: AQU
    western.sign.pisces: PIS
  zh-CN:
    western.asc: 上升
    western.mc: 天顶
```

## What is not offered

No new picture layout (an East Indian square, a vertical 紫微 grid with different cells, a different 八字 arrangement): layouts are code, and a pack names one of them. The North and South Indian squares of the Vedic chart exist (MM.5f); a pack styles them and cannot change their geometry.
No fonts, no images, no CSS, no animation, no pattern fills (the print style tells things apart with dashes, widths and shapes instead). No per-chart or
per-person style, and no style that changes a chart's words other than the short labels above.
