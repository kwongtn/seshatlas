# ADR-0064: The chart scene in core (M7.0): one drawing for the app, the exports and the tests

Status: accepted, 2026-11-06. Step M7.0a of `docs/ideas/m7-chart-svgs.md` (sections 5.3, 5.4, 6, 7, 8): the owner accepted every default of
section 13 and gave the go for M7. Core only: no Svelte, no server. The Svelte renderer on this scene is M7.0b (section "Web renderer" below).
SPEC.md and README.md were not touched. Charts stay calculations (P1, P2): nothing here writes or implies an interpretation.

## The scene model (`packages/core/src/chartviz/`, import `@seshatlas/core/chartviz`)

- **A pure tree of a closed node set**: `g`, `path`, `line`, `circle`, `rect`, `text`. Every node has a stable, language independent
  `key` (`western.body.sun`, `western.sign.aries`, `western.house.4`, `western.angle.asc`, `western.aspect.sun.trine.moon`; children
  append `.tick`, `.glyph`, `.name`, ...), a `tone`, and optionally `role`, `label` (short accessible text, names only: M8 adds the long
  texts), `title` (tooltip) and `links` (keys it belongs with, for pin and hover: a body links its aspects, an aspect its two bodies).
- A `Scene` has `width`, `height`, `viewBox`, `title`, `desc`, `density` (`glyphs`, `labelled`, `full`) and `layers`: named groups
  (`background`, `signs`, `houses`, `angles`, `aspects`, `bodies`, `degrees`), empty ones dropped. `makeScene` refuses duplicate keys.
- `scene.id` is `s` plus 8 hex of a SHA-256 of the keys, so it is stable for the same content and the same in every language. It is the
  prefix for DOM ids (the app) and for the `aria-labelledby` ids (the file). Never `Math.random` or `Date.now`.
- `buildWesternScene(payload, {strings, density?, label?, language?})` returns a `Scene` or null (no natal chart). It takes no entity
  name: `label` is an already redacted string, `strings` carries the words core has no catalog for (title, description, Asc, MC, the
  retrograde name, the short sign names; `WESTERN_STRINGS_EN` is a ready set). Names of bodies and aspects come from `payload.labels`.
- The geometry moved here from `apps/web/src/lib/charts/wheel.ts` unchanged (`geometry.ts`: `wheelAngle`, `polar`, `sectorPath`,
  `layoutBodies`, `radialLabel`, `shortName`, `R`, `SIZE`, ...); `wheel.ts` re-exports it, so the screen wheel and its tests are untouched.
  Parity with the wheel (ADR-0055): sign ring, tick and nudged label per body, house spokes and numbers, heavy angle spokes, aspect
  lines coloured AND dashed (`ASPECT_STYLE`), the retrograde mark, planets-only without houses (0 Aries at 9 o'clock, no spokes, numbers
  or angles), and `glyphs` = symbols only. `full` draws as `labelled` until M7.1 adds degree labels (a `shortcut:` in the code).

## Tones, not colours

A node carries a tone (`ink`, `muted`, `faint`, `line`, `line.strong`, `paper`, `face`, `fill.sign.alt`, `aspect.conjunction` ...
`aspect.minor`), never a hex. On screen a tone maps to the app token (`TONE_VAR`, e.g. `aspect.trine` is `--c-success`), so
`light-dark()` follows the theme. In a file `TONE_PALETTE` gives literal `#rrggbb` for `light`, `dark` and `print` (black on white,
greys instead of hues). Tests: the light and dark columns equal `tokens.css`; text is at least 4.5:1 and meaningful lines 3:1 against
the paper tones in every theme; the six aspect styles differ by shape, width or dash, so colour is never the only cue (print has fewer
distinct colours than aspects on purpose). The element tones wait for the element table (M7.1).

## Our own glyphs

42 stroke paths on a 24 x 24 box, drawn for this project from circles, arcs, lines and crosses, **CC0** (header in `glyph-data.ts`),
not copied from any font: 12 signs, 18 bodies (Sun to Pluto, both nodes, Lilith, Chiron, Ceres, Pallas, Juno, Vesta), the 5 major and 6
minor aspects, the retrograde mark. Checked on a rendered contact sheet at 90, 28 and 16 px (Mercury and Venus, Jupiter and Saturn,
Virgo and Scorpio, Lilith and Pluto are told apart). A glyph is scaled and moved when the scene is built (`glyphPath`), so the file
needs no `<use>`, no `<defs>` and no transform. The 四化 marks are not drawn yet.

## Closed vocabulary and limits

- Path data is a closed grammar (`path-data.ts`): `M L H V C S Q T A Z`, plain decimal numbers, arc flags as separate tokens, at most
  400 segments and 4 KB, the first command `M`. The serializer checks every `d` it prints, so a later style pack can bring path data
  and nothing else.
- `sceneToSvg(scene, {mode: 'file', theme})` prints one `<svg>` with `xmlns`, `viewBox`, `role="img"`, `aria-labelledby` and a
  font stack with CJK fallbacks; `<title>`, `<desc>`; one `<g id="signs">` per layer; `path`, `line`, `circle`, `rect`, `text`
  with literal hex colours. Never: script, style (element or attribute), href, image, foreignObject, metadata, comments, `data-*`,
  `var()`, `light-dark()`, `<use>`, `<defs>`. Keys, labels, titles and links are not printed (so no `data-*` can leak a longitude).
- Every text and attribute is escaped (`& < > " '`); control characters, bidi controls, line separators, the BOM, noncharacters and
  lone surrogates are refused. Limits: 5,000 nodes, 2 MB of SVG, 500 characters per text, 2,000 for title and description. A refusal is
  a `SceneError` with a code (`too_many_nodes`, `too_large`, `bad_text`, `bad_path`, `bad_number`, `bad_node`, `duplicate_key`) and a
  message that never echoes the content. A 10 MB label is refused before it is copied.
- The description lists each body with its whole degree and sign; it carries nothing the face does not show to about a degree.

## Determinism

Numbers rounded to 2 decimals before printing (-0 becomes 0), fixed element and attribute order, no timestamps, no randomness, no
metadata; the same payload and options give the same bytes (tested), and `corepack pnpm guard` stays green. Goldens: `fixtures/charts/golden/`
(`western-natal`, `western-planets-only`, `western-glyphs`, each in `light`, `dark`, `print`) via `toMatchFileSnapshot`, about 20-30 KB each.

## Deferred

The aspect grid, element and modality table, transit ring, layer toggles, pin, hover and keyboard (M7.1); 紫微 and 八字 scenes
(M7.2, M7.3); outlined text (`script: 'latin' | 'cjk'` on a text node is the hook; M7.6); the export route, record and gates (M7.5); style packs (M7.7). `full` density is
the same as `labelled`. zh-TW names missing from a pack show the zh-CN text as written; the app converts it. The glyphs are first
drawings: the owner may replace any `d` in `glyph-data.ts` without touching anything else.

## Web renderer (M7.0b: `apps/web/src/lib/charts/SceneSvg.svelte`)

- **One generic component draws any scene**: `SceneSvg` takes a `Scene` and renders each layer as a `<g>` and each node with `{#each}`
  and attributes only. There is no raw HTML insertion anywhere in it and no `style` attribute or directive (the CSP allows style
  attributes only by hash); a test greps both files and a hostile label, title or key is shown as text. Svelte escapes every text
  and attribute, so the screen path needs no sanitiser, the same way `sceneToSvg` escapes for a file.
- **Tones become CSS variables**: a tone is drawn as `fill="var(--c-ink)"`, `stroke="var(--c-success)"` and so on through core's
  `TONE_VAR`, as presentation attributes, so `light-dark()` in `tokens.css` follows the theme with no code. Every tone already had a
  token, so none was added. A legend sample is drawn from the same `ASPECT_STYLE` as the aspect lines, so the two cannot drift.
- **Every node has `data-key` and a DOM id**: `id` is the instance prefix (`$props.id()`) plus the key, so two charts can share a
  page; the scene's own hash id is for the file. The class is `r-<role>` (`r-house`, `r-aspect`, `r-tick`, ...), which is what the
  tests and later CSS select. Numbers are rounded to 2 decimals as in the file. The node `title` becomes a `<title>` child (a native
  tooltip); `label` and `links` are for M7.1 and are not drawn. The `background` layer is skipped: the page is the background.
- **Props for M7.1, no behaviour yet**: `activeKey` and `linkedKeys` put `lit` and `dim` on the nodes (nothing styles them yet),
  and `decorative` hides the picture from assistive technology (`aria-hidden`, as the wheel is today) or makes it
  `role="img"` named by its `<title>` and `<desc>`.
- **The two serialisers agree**: a test renders the labelled, glyphs and planets-only scenes and compares, layer by layer, the
  elements, their geometry and their text with the parsed output of `sceneToSvg`, plus the title and description.
- **`ChartWheel.svelte`** is now `buildWesternScene` (density `glyphs` for `minimal`, else `labelled`) drawn by `SceneSvg`. Its props,
  the legend, the caption, the planets-only fallback and `aria-hidden` are unchanged. The words the scene needs (title, description,
  ASC, MC, the retrograde letter, the short sign names) come from the web catalogs in the chart language; the body names are resolved
  first, so a Traditional rendering of a Simplified pack name still works. Glyphs are drawn paths, not font characters, so the
  picture looks the same on every device and no emoji presentation can creep in.
- Not done here: pin, hover, keyboard and the accessibility model (M7.1); the 紫微 and 八字 pictures (M7.2, M7.3).
