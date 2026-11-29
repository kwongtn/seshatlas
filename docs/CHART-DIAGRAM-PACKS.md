# Diagram packs: a guide for pack authors (the format as a public contract)

A diagram pack is a method pack (`method.yaml`) with `adapter: chart-diagram` and `input_kind: chart`. It draws one **picture** of one chart
provider's payload (a Maya numeral, a compass, a diagram of centres and channels) from a **template**: data over the scene model the app already
has, with no code in it. The picture shows on screen, in print and in every saved file (SVG and PNG) through the same export route and gates as the
built-in pictures. Design and decisions: [ADR-0134](adr/0134-cp-diagram-packs.md); the study behind it: [chart-plugins.md](ideas/chart-plugins.md).

**Status.** This guide describes the core engine (phase 2 of the chart plugins): the format, the validator, the evaluator, the converter and three
example packs. Importing a pack, choosing one in Settings, drawing it on a page and saving it from the export dialog are phase 3 and are **not built yet**
(see "What phase 3 does" at the end). The format below is the contract those phases and every pack are held to; it is versioned (`schema:
seshatlas/diagram/v1`, grammar release 1) and a newer pack on an older build is **refused, not half-read**.

## The licence stance (a reading, not legal advice)

- **The project ships** the engine, the grammar, this guide, the converter script and **neutral example packs it drew itself** (CC0). It never ships
  third-party art or a third-party arrangement of a figure: the arrangement (the coordinates of a conventional layout) is as licensable as the art, so a
  pack carries its layout and its art together, and a person imports a whole pack.
- **The importer** is responsible for having the right to use and store what they import ([LICENSING.md](LICENSING.md)). The program's licence does not
  change a pack's, nor the reverse. The project hosts nothing, has no store and fetches nothing; the converter runs on the person's own machine.
- **The credits travel with the pack** and cannot be hidden: shown at import, in the picker, under the picture, in the export dialog and the print view,
  and as one **non-removable line in the footer and in the `<desc>` of every saved file** (see "Credits"). The credit line is the only carrier in a PNG.
- A pack's name may be somebody's trademark; the example packs are never named after a trademark, and the app never calls a built-in neutral diagram by
  the conventional figure's name.
- Questions this guide cannot answer (a layout's protectability apart from the art; exposure of an engine that imported an infringing pack; whether an
  on-screen credit plus a footer line satisfies a given licence's attribution terms) are for a lawyer. They are listed in chart-plugins.md section 7.

## What a pack contains

| File | Holds | Listed in `data:` |
|---|---|---|
| `method.yaml` | the usual manifest: `id`, `version`, `name`, `publisher`, `license` (SPDX), `adapter: chart-diagram`, `input_kind: chart`, `data:` | |
| `diagram.yaml` | the template (this guide) | yes, exactly one |
| `art.yaml` | path data for art (optional) | yes |
| `samples/<name>.json` | fictional or computed payloads of the provider: the pack's own tests (at most 8, 256 KiB each) | yes |
| `ATTRIBUTION.md` | free text for people | no |

Nothing else is a data file. **SVG and raster images cannot be in a pack**: the pack reader refuses them (`FILE_TYPE_NOT_ALLOWED`), and the template has
no field that can take an address or an image. The golden SVGs of a pack are therefore kept beside the tests, not in the pack (the example packs' are in
`packages/core/src/chartviz/diagram-pack/golden/`). A pack is **not installed at boot**: the examples live in `packages/packs/examples/diagram/`, not in
`methods/`, and the import path is phase 3.

The pack's kind id is `pack:<pack id>/<kind>` (the `kind` word of `diagram.yaml`; **at most 64 characters in all**, ADR-0132: a pack whose id and kind would make a longer one is refused when it is installed, because a stored record could never hold it). Check a pack with the pack
reader (`parsePack`, which runs the validator) or, in code, `chartDiagramProblems(files)`.

## `diagram.yaml`

Unknown keys are refused at every level. Top level:

| Key | Value |
|---|---|
| `schema` | `seshatlas/diagram/v1` |
| `kind` | the diagram's name in the kind id: `^[a-z][a-z0-9-]{0,39}$` |
| `name`, `description` | one plain line (120 and 300 characters), or a table of locale -> line (at most 20 locales); no control or bidi character, no `\|`, no run of 8 or more digits |
| `provider` | one of the eleven chart providers: `ziwei bazi western-astrology mesoamerican hebrew human-design vedic feng-shui numerology gematria kp` (never `moon` or `lunar`) |
| `requires` | `{ provider_version: "1" }`: the version of the provider's payload the pack was written for; an exact match, checked when a version is given (reason `incompatible`) |
| `reads` | 1 to 200 **pointer patterns**: the only fields the template can read (`/kua/mansions/*/id`; `*` is one segment; at most 8 segments) |
| `reads_place` | `true` or `false`, always written: see "The place check" |
| `family` | `western ziwei bazi vedic cycles`: which style family's palette colours the pack. A pack cannot make a family |
| `canvas` | `{ w, h }`, each 50 to 2000 |
| `options` | up to 4 named options, each `{ values: [2 to 8 words], default }` (`density` is built in and reserved) |
| `tables` | up to 16 named **literal tables**, read with `{var: name}` (write a lookup table once, use it many times) |
| `credits` | see "Credits" |
| `table` | `{ caption, columns: [1 to 8 names] }`: the **table twin** every picture needs |
| `nodes` | the template: a list of entries |

### Entries and nodes

An entry is a **node** or a **`for`** that repeats nodes. Both may carry `when:` (a condition; false skips the entry). Inside a `for`, `when` is read with
the loop variable in scope, so it is per iteration.

```yaml
nodes:
  - for: i                         # a new variable name (lower-case letters, digits, _)
    over: [0, 1, 2]                # a literal list of 1 to 64 numbers, strings or booleans ...
    # over: { count: 8 }           # ... or a literal count from 1 to 64 (0 .. count-1)
    # over: { count: <expr>, max: 5 }   # ... or a count from the payload or from arithmetic, with the static maximum the evaluator may not pass
    layer: palaces                 # inherited by the entries below
    when: <expr>                   # optional
    nodes:
      - { type: circle, key: "c.{i}", at: [<expr>, <expr>], r: 4, tone: ink, fill: face }
```

A runtime count that is not a **whole number from 0 to `max`** is a typed error (`bad_count`): never floored, never clamped.

A node is one of **six types and nothing else**: `g path line circle rect text`. Common keys: `type`, `key`, `layer`, `role`, `mark`, `term`, `when`.

| Type | Fields |
|---|---|
| `g` | `nodes` (children, in the group's layer) |
| `circle` | `at`, `r` + look |
| `rect` | `at` (top-left), `w`, `h` + look |
| `line` | `from`, `to` + look |
| `path` | `d` (path data **written in the template**) with optional `at` (a shift) and `scale`; or `art` (an item of `art.yaml`), `at` (the centre) and `size` (the width) + look for a `d` path (art carries its own tones) |
| `text` | `at`, `text`, `size`, `tone`, `anchor` (`start middle end`), optional `weight` (`normal bold`), `halo`, `rotate`, `dy` |

*Look* is `tone` (required), optional `fill`, `width` (above 0, at most 100), `dash` (1 to 8 numbers) and `cap` (`round butt`).

- **`key`** is text with `{loop variable}` holes, 1 to 120 characters of `A-Za-z0-9._-`. It must hold **every enclosing loop variable**, so two iterations
  never share a key. Keys are for the interactive renderer; they are not printed in a file.
- **`layer`** is one of the 25 layer names, on the entry or inherited. Not `header` or `footer` (the engine's: the credit footer is not a pack's to draw),
  and not `houses` or `angles` unless `reads_place: true`. Layers print in the scene's canonical order whatever the order in the template; nodes keep the
  template order inside a layer.
- **`role`** is one of the roles of the scene model **except `background`**: the **engine draws the paper** (a canvas-sized rectangle, key
  `diagram.paper`), so a saved file's credit footer always lands on a background. A pack may not draw one.
- **`tone`, `fill`, `halo`** are tones, never colours: the 25 tones of the scene model. Hue comes from the person's chart style for the pack's family.
  A tone chosen by the payload (`if(...)`) is the pack's choice and is shown as such; the engine itself stays neutral.
- **`term`** is a glossary term id, `<ns>:<name>`, written out (with loop holes). The text of the (i) comes from a guide pack the person imports.
- **`mark`** is `{ label: <expr>, row: [<expr> ...] }`: the node is a focusable mark of the figure, and its `row` (one cell for each table column) is its
  line in the table twin. The marks and the table rows come out in drawing order.
- **Text** is a literal, a `label` or one `fmt` number, at most 200 characters, with no control or bidi character and no run of 8 or more digits (the
  redactor would turn it into `[phone]`). Every final string is checked again at run time (text, table cells, title, description).

### Expressions

An expression is a scalar literal; a list of scalars (`[1, 2, 3]`: a literal list); `{ ptr: "/a/b/{i}" }`; `{ var: name }`; or
`{ fn: name, args: [...] }`. A table or a list of tables goes through `{ fn: lit, args: [ ... ] }` or the top-level `tables:`. A point is `[x, y]` (two
expressions) or an expression that gives one (`polar`).

- **Pointers** read **own properties only**; an array by canonical index (`0`, not `00`); the segments `__proto__`, `constructor`, `prototype`, `..`, an
  empty segment or any odd character are refused when the pack is loaded; the pointer must lie inside `reads` (a `{i}` hole stands for any one segment, so
  `reads` then writes `*`); a missing field reads as `null` (never an error), and arithmetic on `null` is a typed error, so a template guards a typed state
  with `when: { fn: eq, args: [ { ptr: /x/status }, ok ] }`.
- **Variables** are the loop variables, the declared options (a word), `density` (`glyphs`, `labelled`, `full`) and the `tables`.
- **No string building from data**, no regex, no user functions, no assignment, no loop but the bounded `for`.

**Library v1** (grammar release 1; the library is exactly these 23 names, `ptr` being also written as its own form `{ptr: p}`; there is **no `lt` and
no `gt`**, because a threshold is the danger the typing rule below keeps out):

| Function | Meaning (all total, pure, finite) |
|---|---|
| `ptr(p)` | the value at a pointer: `{ fn: ptr, args: ["/a/b"] }` and `{ ptr: "/a/b" }` are the same thing |
| `lit(v)` | a literal of any shape (a table, a list); keys are plain words, at most 4 levels and 2000 values |
| `add sub mul div mod` | arithmetic on two numbers. `div` is **real** division; `mod` is **floored** (never negative for a positive divisor: `mod(-1, 5)` is 4, unlike `%`); a zero divisor is `divide_by_zero` |
| `min max` | of 2 to 8 numbers |
| `round(x, d?)` | half up, `d` = 0 to 3 decimals |
| `index(list, i)` | the element, or `null` outside the list (`i` must be a whole number) |
| `len(x)` | the length of a list or the number of keys of a table |
| `lookup(table, key)` | the value at an own key of a table, or `null`; the key is a plain word or a whole number |
| `eq(a, b)` | equal (numbers, strings, booleans, `null`); strict |
| `in(v, list)` | membership; with `in(v, [0, 1, 2, ... 19])` a pack writes the range guard it has no `lt` for |
| `not and or` | booleans only (a non-boolean is `bad_type`); `and`/`or` stop at the first answer, so a guarded pointer is not read |
| `if(c, a, b)` | `c` is a boolean; only the chosen branch is evaluated |
| `fmt(n, mode)` | a number as text: `int` (rounded), `fixed1`, `fixed2`; never `-0` |
| `label(ns, key)` | the **name the payload itself carries** at `/labels/<ns>/<key>`, in the picture's language: a string, a table of locales, or `{ name: ... }`; zh-TW falls back to zh-CN, then English; a missing label is `bad_label`; `reads` must cover `/labels/<ns>` |
| `polar(cx, cy, r, deg)` | a point: 0 degrees is straight up, clockwise, 2 decimals |
| `scale(v, d0, d1, r0, r1)` | the linear map of a domain onto a range (`d0 = d1` is `divide_by_zero`) |

Every number that results must be **finite and within 100,000**, else `bad_number`; `-0` is written `0`; numbers in a scene are rounded to 2 decimals.

**The typing rule keeps calculation in the providers.** Every expression has a class: **lit** (written in the template), **payload** (a pointer, or a
`label`, `fmt`, `lookup`, `index`, `len`, `eq`, `in`, `if` of payload things) or **computed** (arithmetic, `polar`, `scale`, `round` over anything that is
not literal). A `computed` value may drive **coordinates, sizes, widths, rotations and repeat counts only**. It may never reach a **text, a table cell, a
`label` or `lookup` key, `fmt`, a tone, a `term`, or a condition** (`when`, `if`, `eq`, `in`, `not`, `and`, `or`); the loader refuses the pack. So a pack can
draw seven dots because a payload number is 7, and cannot print a number it worked out itself, nor choose a text, a key, a tone or a branch by one. One
more consequence is enforced as well: a `for` whose count is computed repeats **shapes only**: no text, no mark, no term, and no tone chosen from the
payload inside it (otherwise a count of `mod(x, 2)` would act as a condition). **What the rule does not do:** computed geometry can still show or hide a
literal text (a computed `size`, or a position that moves it off the canvas or under a filled shape). The rule keeps computed values out of the things a
reader reads as a statement; it is not a proof that a pack says nothing it should not. That is why the words of an imported pack are linted when it is
imported and why what a pack chooses is shown as the pack's choice.

### Limits (all checked when the pack is loaded; the evaluator enforces the run-time ones again)

| Limit | Value |
|---|---|
| nested function calls in one expression | 6 (a literal or pointer at the bottom is not a level) |
| `for` inside `for` | 3 |
| iterations of one `for` | 64 (the list, the count, the declared `max`) |
| `g` and `for` nested | 8 |
| pointer segments | 8 |
| nodes a template can draw | **4900** by a static bound: the loops' declared maxima multiply, a group counts itself and its children, an art node counts itself and each path. A `for` of 64 x 64 x 64 is refused when loaded |
| evaluations in one build | **20,000** (pointers, calls and pairs; a literal or a variable costs nothing) |
| template entries / expression nodes in one pack | 2000 / 20,000 |
| text, `reads`, credits, options, tables, samples, table columns | 200 characters, 200, 16, 4, 16, 8, 8 |
| scene (the serializer's own) | 5000 nodes, 2 MiB, text 500 characters |

## `art.yaml`: path data only

```yaml
schema: seshatlas/diagram-art/v1
items:
  shell:                          # ^[a-z0-9][a-z0-9-]{0,39}$
    box: [38, 18]                 # [w, h], each above 0 and at most 1000
    source: "sha256:... diagram-pack-from-svg/1"   # optional, one plain ASCII line (the converter writes it)
    paths:                        # 1 to 64
      - { d: "M2 9A17 9 0 1 1 36 9Z", fill: face, stroke: ink, width: 1.5 }
```

A path has `d`, a `fill` and/or a `stroke` tone, and a `width`. **No raster, no `<image>`, no `href`, no gradient, no clip, no `fill-rule`, no
transform, no colour**: any other key is refused, naming it. Each `d` is in the closed grammar of the scene (commands `M L H V C S Q T A Z`, plain
decimals, no exponent, at most 400 segments and 4 KB), every number lies within `-box` to `2 x box` (the larger side), and it is **re-serialised by us**
from the parsed form (2 decimals), never copied through. A node places an item with `art`, `at` (its centre) and `size` (its width); it becomes a group of
`path` nodes (key `<key>.<n>`), the width of each scaled with the item, a fill-only path drawn with a hairline in its own tone.

**The art budget, and why.** The scene already caps a path at 400 segments and 4 KB and the expanded picture at 5000 nodes and 2 MiB, but nothing bounds
the *load* work or the review effort of the pack itself (the zip limits are 4 MiB a text file and 256 MiB a pack). So a pack is held to:

| Per | Limit | Reason |
|---|---|---|
| item | **64 paths** | the real day-sign files have 5 to 60 `<path>` elements (chart-plugins.md section 2); the study's "16" contradicted its own measurement |
| item | **16 KiB** of path text | the largest real file is 14.4 KiB |
| pack | **128 items** | the style-glyph cap |
| pack | **256 KiB** of path text (art and `d` strings in the template together) | twice the 126 KB of a complete real 20-sign set |
| pack | **8192 segments** | about 35 bytes a segment: 256 KiB is some 7500 |

A bigger set is possible and needs a reason (the limits are constants in `diagram-pack/types.ts`, `ART_LIMITS`, which a test can lower, like the export
limits). What the real art loses in this closed model: `fill-rule: evenodd`, clip and `use`, rotation of a path, and colour; art that depends on them is
refused by the converter, not drawn wrongly (below).

## Credits

`credits:` is a list of 1 to 16 entries, each `{ what, licence, author, source?, attribution, use }`. There must be one for the **`layout`** (the template
is somebody's drawing) and one for the **`art`** when the pack has `art.yaml`; `text` is the third kind. They may differ (a layout under one licence, art
under another).

- `licence`: an SPDX id, a short expression (`CC-BY-4.0 AND MIT`) or `LicenseRef-...`. Only the shape is checked, not whether the licence is true.
- `author`: one plain line, 120 characters. `source`: an `https` address, **shown as text only**.
- `attribution`: **one plain line of 1 to 200 printable ASCII characters** (no digit run of 8 or more, no address, no `|`). It is the line that goes into
  the footer of every saved file, and a saved file's text is drawn as outlined shapes from a closed character set in which all 95 printable ASCII
  characters are present and the copyright sign and accented letters are not. (`chartDiagramProblems(files, { outlineMissing })` accepts a wider line when
  the caller passes the checker of the outlined set; the pack check does not, so write ASCII.)
- `use`: `shared` or `personal`. A pack with any `personal` entry is **not shareable**: the mirror export leaves out its files and writes a `NOT-SHARED.yaml` stub with the credits in their place ([ADR-0135](adr/0135-mirror-leaves-out-unshared-packs.md); the backup keeps them), and the picker says so.

**The credit line** (`diagramCreditLine({ id, version }, credits)`) is `diagram <id>@<version> <what> <licence> <attribution>; ...`, with
` (personal use)` after an entry that says so, for example
`diagram diagram-maya-numerals@1.0.0 layout CC0-1.0 Layout by the Seshatlas project, CC0; art CC0-1.0 Shell drawn by the Seshatlas project, CC0`.
It cannot be switched off. In outlined text an export that cannot draw it is refused with a typed reason pointing to editable text.

## The place check

An export may leave without the birth place, and the server then builds the payload without it. A pack chooses its own node keys, so the key scan of
the built-in pictures does not carry over; the check is on **what the template can read**. `reads` is the whole list of pointers (the compiler refuses
any pointer outside it), so a pack that can read a place-derived field must say `reads_place: true`; the loader derives the answer from `reads` and
refuses a pack that says `false` when it can reach one. The four providers the server gates (`western-astrology`, `hebrew`, `vedic`, `kp`) **fail
closed**: a `reads` pattern is place-derived unless it lies inside a short allow-list of fields known to be place-free (`diagram-pack/place.ts`: the
bodies' longitudes and signs, the names, the options). A new payload field is place-derived until somebody reads it and adds it. Every other provider
never carries a place. A pack with `reads_place: true` takes the place gate in the export route and must have an absent branch for a payload without
the place (phase 3 turns a template without one into `CHART_NEEDS_PLACE`). `houses` and `angles` layers need `reads_place: true`.

## The evaluator

`buildDiagramScene(pack, payload, { language?, density?, options?, providerVersion? })` is a **pure function** of its arguments (no clock, no
randomness) that returns a `Scene` of the closed model; `evaluateDiagram` also returns the marks and the table twin. The same bytes twice. A failure is
a `DiagramError` with one code: `incompatible bad_option bad_pointer bad_type bad_count bad_number bad_text bad_label divide_by_zero budget
too_many_nodes no_art`; the scene's own `SceneError` (`duplicate_key`, `bad_node` ...) passes through. Messages never carry payload content. The scene
passes `makeScene` and prints through `sceneToSvg` like any other, so a file holds only the elements and attributes the serializer prints.

A pack whose own samples it cannot draw (at every density with the default options, then every other option value, then serialised) is **refused when loaded**.

## The converter: `scripts/diagram-pack-from-svg.mjs`

A local script, run on the person's own machine, reads **their own** SVG and writes `art.yaml` path data by an **allowlist**. Default is a dry run;
`--write` needs `--licence <SPDX>` and `--author <name>` or `--own-work`, and refuses in CI or a container. No network, no dependency beyond node
built-ins. Elements: `svg g path rect circle ellipse line polyline polygon` (`title` and `desc` dropped); `transform` only as `translate` and a
**uniform** `scale`, flattened into the path data; plain colours mapped to tones by `--tone <colour>=<tone>` (default `ink`; the report lists every colour
that fell to the default). Everything else is refused, **by name**, per file: `use image text defs style script` gradients, filters, clip and mask,
`fill-rule: evenodd`, opacity, dashes, rotate, skew, matrix, rounded rectangles, entities, DOCTYPE, CDATA, processing instructions. It stamps the input's
sha256 into the item and writes an `ATTRIBUTION.md` stub that the author must complete. The server never parses SVG: what the converter writes is
re-validated by the loader anyway, so the script is for fidelity and honesty, not the trust boundary.

**What it did to the 20 real public-domain day-sign files** (`apps/web/static/glyphs/mesoamerican-daysign/`, read-only): all 20 are refused: every file
uses `fill-rule="evenodd"`, and 16 use `defs`, `use` and `clipPath`. The closed model cannot draw them as they are; that is the honest first fidelity test
of chart-plugins.md section 11.

## The example packs (`packages/packs/examples/diagram/`)

All CC0, our own geometry, written **before** the grammar was frozen as its acceptance test:

- `maya-numerals`: the five positions of the Long Count as bar-and-dot numerals built from the payload number (`div`, `mod`, computed counts, `in` as the
  range guard 1 to 19, `lookup`, `fmt`, `tables`, an art item for the zero shell).
- `feng-shui-compass`: an eight-sector ring from `kua.mansions` with a view option (`orientation`: `south_up` default, `north_up`), `for` over fixed
  slots, `lookup` from a direction to an angle, `polar`, `label`, the `density` variable and an absent branch for a payload without a Kua block.
- `human-design-centres`: a **neutral** nine-centre, 36-channel diagram on a ring of our own (not the conventional figure, never named after a
  trademark). A channel or centre the payload lists is told by a **pattern and a word** (a solid line rather than a dashed one, a second ring, and
  "Defined" in the table twin), **never by colour or weight**: every channel line and centre circle has the same tone and width whatever the payload says
  (a test holds this). Whether the project ever ships the conventional template is the owner's later decision.

What they showed: the grammar needed **named literal tables** (`tables:`), which 5.2 did not list (without them the Human Design pack repeated a
36-row table ten times, 26 KB; YAML anchors could share it, up to the loader's 100 alias expansions, but a pack written as JSON has no anchors and a
table written once reads better); needed **no `lt`/`gt`** (`in` and `eq` carry
every guard); and showed the typing rule working: a first draft of the Maya pack chose its dots by `eq(mod(x, 5), n)`, which the rule refuses (a
computed value is not a condition), and the rewrite with a computed repeat count is simpler. They also showed the cost of no binding: a derived value
used twice is written twice, and the depth limit of 6 calls bites. A `with` binding was considered and **not** added (more surface for no pack that
needs it).

## Upgrading the grammar

The library is versioned. A new function or form is a new grammar release (`schema: seshatlas/diagram/v2` for a pack that uses it); a pack on a newer
release than the build knows is refused with a finding. Release 1 is exactly this page. A restricted expression language (JSON-Logic or Vega style) is
considered only if a real pack cannot be expressed here.

## What phase 3 does (not built)

The export route branch (`chart` widened from the built-in enum to the pack pattern, `DIAGRAM_PACK_UNKNOWN` with the reasons `not_installed disabled
invalid incompatible`, the place gate for `reads_place`, the footer and `<desc>` credit line, `chart_ref.pack` = id, version and checksum); the
`familyOf`, `fileKindOf`, `providersOf` and `kindRow` pack branches of ADR-0132; the web view and table twin (`SceneFigure` with the pack's marks); the
import review with the credits, the "you are responsible" sentence and a stored acknowledgement; the per-user `chart_diagrams` choice and the picker;
admin-only instance-wide import with a flag; the mirror skipping `share_pack: false` and `personal` packs; and `seshatctl pack validate` over the
samples. See ADR-0134 for the exact list.
