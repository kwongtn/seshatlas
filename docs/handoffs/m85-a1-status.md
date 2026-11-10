# M8.5 A1 status: the reference ("ghost") layer on the Western wheel

Date: 2026-11-10. The one M7 amendment the owner adopted (decision 30 in `docs/AGENT-RULES.md`; verdict "A1" in ADR-0089). Decisions: [ADR-0093](../adr/0093-wheel-reference-layer.md).
Nothing here is visible to a user until the Western lab (L5) passes a `reference`. SPEC.md, README.md, `docs/IMPLEMENTATION.md` and every older ADR were not touched.
A2 to A5 were NOT built (decision 30); A6 is lab-side.

Status: done (3 commits: core, web with the e2e harness, docs).

## What was built

| Where | What |
|---|---|
| `packages/core/src/chartviz/western-ghost.ts` | `ghostDisplacements(reference, live)`, `shortestArc`, `ghostNodes` (the layer), `placeWithheld`, `ghostMayShowHouses`, `GHOST_PREFIX` (`ghost:`) |
| `packages/core/src/chartviz/western.ts` | `WesternSceneOptions.reference?: WesternPayload`: a `ghost` layer right above the `signs` layer, built only when a reference is given |
| `packages/core/src/chartviz/{tones,scene,style}.ts` | tone `ghost` (token `--c-ghost`, built-in palette, the three built-in style packs; optional in a pack written before it), role `ghost`, layer name `ghost`, an optional `data` record on a node (finite numbers; no serialiser prints it) |
| `apps/web/src/lib/charts/ChartWheel.svelte` | props `reference?: WesternPayload` and `showGhost = true` |
| `apps/web/src/lib/charts/SceneSvg.svelte` | the `ghost` layer group is `aria-hidden="true"`; ghost nodes never take `lit` or `dim` |
| `apps/web/src/lib/charts/scene-words.ts` | `westernScene(..., style?, reference?)` passes it through |
| Tests | core `western-ghost.test.ts` (44), server `charts-export-ghost.test.ts` (4), web `ChartWheel.ghost.svelte.test.ts` (10), 10 new goldens `fixtures/charts/golden/western-ghost-*.svg` |

## Public API for the L5 agent

```ts
import { ghostDisplacements, type GhostDisplacement } from '@seshatlas/core/chartviz';

// Per body, reference -> live. Reference order first, then bodies only the live chart has.
ghostDisplacements(reference: WesternPayload, live: WesternPayload): GhostDisplacement[];
// { body, presence: 'both' | 'reference_only' | 'live_only', reference?, live?,        // longitudes
//   degrees?,                              // signed, shortest arc, in (-180, 180]; + = forward along the zodiac (the wheel's counter-clockwise)
//   dm?: { sign: -1 | 0 | 1, degrees, minutes } }   // whole degrees + arc-minutes of |degrees|, nearest minute
// Bodies = the payload's bodies, plus asc and mc when both charts have houses and neither place is withheld.

<ChartWheel payload={live} reference={committed} showGhost={ghostOn} tableId="..." />
```

The text twin ("moved +3 deg 12 min") is `dm`: `sign` 1 is "+", -1 is "-", `degrees` and `minutes` as written, `presence` other than `both` is "not in the other chart".
The same numbers sit on the picture as `data` of each tick node (`ghost:move.<body>`: `degrees`, `sign`, `wholeDegrees`, `minutes`).
Precision: a payload rounds longitudes to 0.01 degrees (0.6 arc-minute), so the minutes are only as exact as the two payloads. ADR-0089: for a readout in minutes and seconds the lab takes the unrounded numbers from `sampleAngleSeries`; the helper works on payloads.

## Invariants and how each is proved

| Invariant | Proof |
|---|---|
| (a) no reference: the scene is byte-identical to today | every existing golden SVG, the privacy-matrix, term and `data-*` tests pass UNCHANGED (core chartviz 257 tests before and after); new tests: no `ghost` layer or key, an explicit `undefined` is no reference, with a reference everything but the `ghost` layer equals the plain scene (layers, size, title, description), under the layer model, densities and a style too |
| (b) export, print and PNG never emit ghost nodes | `apps/server/src/context/charts-export-ghost.test.ts`: the strict request schema refuses a reference (body and options), `ExportSceneInput` has none and a stray one is ignored (same bytes), no entry point (server export, style sample, the web's export dialog, client, print view, card) names a reference, a ghost helper or a ghost key |
| (c) privacy gates | a withheld place gives no ghost houses or angles, for the reference AND for the live chart (a withheld live chart takes no cusp from another chart); two references differing only in place give identical bytes; a hostile reference (place name, person name, birth instant, coordinates) leaves none of them in the layer or the SVG; no ghost node has a label, title, links, term or text |
| (d) determinism | same input, same bytes, twice, in light, dark and print; same scene JSON |
| (e) no `Math.random`, no `Date.now` | spied during a build and a serialisation; the source is grepped too |

## Tests

core `western-ghost.test.ts` 44, server `charts-export-ghost.test.ts` 4, web `ChartWheel.ghost.svelte.test.ts` 10, e2e `m85-ghost.spec.ts` 13, 10 goldens.
Existing suites rerun: core all (2,372 passed; `orientation.test.ts` "784 tilings" timed out at 5 s under load on one run and is not related), packs 129, web charts + styles + chart-style settings 390 (a first run under
load 14 to 18 timed out on axe tests; all green with `--maxWorkers=4 --testTimeout=90000`), e2e m71, m73, m75, m76b, m7r, m61-a11y and the M8 chart-term spec m84-chart-terms: 52 passed, 4 skipped (the
m61-a11y screenshot tests, skipped by design), run with a private `--output`.

## Things to know (found while building)

- **A chart-style pack format change.** The palette gained a tone; a pack without it still loads (ghost = its `faint` row). The three built-in packs have the row. `docs/CHART-STYLE-PACKS.md` and the
  fixture pack were NOT edited (ADR-0093, section 6).
- **Axe in forced colours** reports `color-contrast` on the pressed `1x` zoom Button of every `SceneFigure` (`.primary > .label`), with or without a reference. Not caused by the ghost (the spec asserts the ghost adds nothing); not fixed here.
- The harness page for the e2e spec (`apps/web/src/lib/charts/ghost-harness/`) is a test-only entry with its own Vite config; no route imports it; the spec proves the marker, the title and the folder name are absent from `apps/web/build`.
- The ghost is drawn in the live chart's frame. If the lab wants the reference drawn as its own wheel (rotated to its own Ascendant) that is a different layer, not this one.

## Unverified / open

- **Per-frame cost with the ghost on in a browser.** The builder grows by about 15% (56 nodes on 413); the Svelte update for them was not measured. ADR-0089's frame has no margin at 4x CPU, so L5 should re-measure
  and, if needed, set `showGhost` false while a control is held. No new measuring code was kept.
- No phone, no WebKit or Firefox, no screen reader (Chromium only, as in M7). The ghost is `aria-hidden`; a screen reader was not run to hear that nothing is said.
- Forced-colours contrast was measured in Chromium's emulation (CanvasText on Canvas); a real Windows high contrast theme was not tried.
- The pictures were looked at in a browser by the author only (light and dark, 600 px): the ghost glyphs sit under the live ones and are small by design; where a body did not move they are mostly hidden by the live glyph. Not reviewed by the owner.
- A reference in another zodiac (sidereal against tropical) or with a different house system is drawn at its own longitudes; nothing refuses or labels it.
- Not done on purpose: a legend line for the ghost, a ghost for 紫微 and 八字, nudged ghost labels, ghost aspect lines, a second set of cusps for "compare two house systems" (L5).

## Open questions for the owner

None that blocks L5. One to mention: should the learner-facing words for the ghost ("committed chart", "moved +3 deg 12 min") get glossary terms in M8.4's list (plan section 4, M8 amendment b)? That is L5/L7's call.
