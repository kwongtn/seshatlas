# ADR-0037: Method adapters (M5 stream C)

Status: accepted, 2026-11-05. Implements SPEC §6.6 (adapter contract), §12.7 (derived facts), §7.3 to §7.7 (the methods). Code in
`packages/core/src/methods/`; the bundle renderer in `packages/core/src/bundle/` calls it. Nothing here draws, casts, shuffles or
interprets: the person types or taps what they drew or cast, and the adapters count and locate (P1, P2).

## Contract

`MethodAdapter` (`methods/types.ts`) has `id`, `inputKind`, `validate`, `deriveFacts`, `renderBundleSection` and optional `stats`, as in
SPEC §6.6, plus `derive(input)`: the same facts from placements the caller already resolved (the bundle has them; it must not resolve
them twice).

- **Context passing.** Core does no file or database access (it must run in the browser). The caller passes `AdapterContext`:
  `decks` (manifests by deck id, the pinned version), `spread` (the reading's spread, expanded with `adapterSpread(manifest, { cardCount })`)
  and `method` (the method pack's data, merged with `mergeMethodData(loaded.data)`).
- **`ReadingLike`.** The part of a reading the adapters read. A stored `Reading` and a validated `ReadingDraft` both fit, so one call
  serves the server (on write), the web UI (live, before saving) and the bundle. A draft's `orientation_key` is derived from `rotation_deg`.
- **Registry** (`methods/registry.ts`): `adapters` (tarot, lenormand, oracle, runes, playing-cards, iching, freeform), `adapterIds`,
  `getAdapter(id)`, and the three calls `validateReading`, `deriveFacts`, `renderBundleSection`. An unknown method is an issue
  (`METHOD_UNKNOWN`), never a guess. The ids live in `methods/ids.ts` (no imports); `packs/context.ts` builds `BUILTIN_ADAPTERS` from them
  (plus the chart-based `ziwei`, `bazi`, `western-astrology`), so the pack loader and the registry cannot disagree (a test checks it).
- **Validation** returns `{ ok, issues[] }`; an issue is `{ severity, code, pointer, message }`. `ok` is false only for an `error`.
  Messages are fixed text and never repeat what the person typed. Codes (they never change meaning):

| Code | Severity | When |
|---|---|---|
| `METHOD_UNKNOWN` | error | no adapter for `method` |
| `DECK_UNAVAILABLE`, `CARD_UNKNOWN` | error | the card's deck is not in the context, or has no such card |
| `POSITION_UNKNOWN`, `POSITION_DUPLICATE` | error | the spread has no such position, or it already holds a card and has no `allow_stack` |
| `POSITION_COUNT` | error | a `min_cards`/`max_cards` spread got fewer or more position cards |
| `EXTRA_NOT_ALLOWED` | error | an extra (jumper, clarifier, extra) on a spread with `allow_extra_cards: false` |
| `ROTATION_NOT_ALLOWED` | error | rotation other than 0 for a card whose effective model is `none` (runes with `reversible: false`) |
| `CAST_NOT_ALLOWED` | error | a card method with a `cast` |
| `CAST_REQUIRED`, `CAST_FIELD_UNKNOWN`, `CAST_TECHNIQUE`, `CAST_NOTE`, `CAST_LINES`, `CAST_LINE_VALUE` | error | I Ching cast shape (below) |
| `PLACEMENTS_NOT_ALLOWED`, `DECK_NOT_ALLOWED` | error | an I Ching reading with cards or a deck |
| `CARD_DUPLICATE` | warning | the same card twice (not for a Lenormand `significator` mark) |
| `DECK_SYSTEM_MISMATCH`, `SPREAD_SYSTEM_MISMATCH` | warning | deck `system` or spread `systems` differ from the method (advisory, SPEC §6.5) |
| `SPREAD_UNAVAILABLE`, `HEXAGRAM_TABLE_MISSING` | warning | data not installed, so positions are unchecked or hexagrams unnamed |

## Facts (SPEC §12.7), exactly

All are deterministic functions of the recorded draw and the pack data. Lists keep first-appearance or table order (positions by spread
`order`, then extras by `sequence`).

- **tarot**: the code that was already in `bundle/facts.ts` (suits, elements, majors, courts, missing suits, repeated numbers, orientation
  counts, major extras). Moved behind the adapter without changing a byte: the bundle snapshots are the proof.
- **lenormand** (`methods/lenormand.ts`). Cells come from the spread: grid `row`/`col`, else a line (all positions at one `y`, column =
  rank by `x`). A spread with neither gets no adjacency facts and the text says so. With `r` rows and `c` columns:
  - *significator*: the placement with role `significator` (lowest `sequence` if several); never chosen for the person. Its position is
    where the position card with the same `card_ref` lies (so in a Grand Tableau the person marks a laid card by adding a
    `significator` placement with that `card_ref` and no `position_key`; validation allows this even on spreads with
    `allow_extra_cards: false`). Not designated: `significator: null`, text "none designated". Designated but not laid:
    `position: null`, "(not in the layout)".
  - *adjacent*: left/right or above/below neighbours (Manhattan distance 1), the upper or left card first.
  - *diagonal*: corner-touching neighbours (|dr| = |dc| = 1).
  - *knight*: a knight's move apart ({|dr|, |dc|} = {1, 2}); this is the "knighted cards" fact for every pair, the ones with the
    significator being the traditional reading.
  - *mirror*: cards on opposite sides of a centre, equally far, on a straight line (row, column or diagonal). The centre is the
    significator's cell if it is laid, else the grid centre ((rows+1)/2, (cols+1)/2).
  - *houses*: each position with a `house` (from the spread: `houses.source: card_numbers` makes house n = position n; explicit
    `house` and `houses.map` win), with the card's deck number; `own_house` lists the positions where card n lies in house n.
  - *distances*: every other position card from the significator, both **Chebyshev** (king moves; diagonals count one) and
    **Manhattan** (orthogonal steps), under those names. Empty without a laid significator.
  - Markdown: up to 12 cards every pair is listed; a bigger layout lists only the pairs with the significator and counts the rest
    (a full Grand Tableau has about 180 pairs). The sidecar keeps all of them.
  - *Worked 3x3 example.* Cards 1 to 9 laid row by row, card 5 (Tree) marked as significator: 12 adjacent pairs (6 side by side, 6
    above/below), 8 diagonal, 8 knight, mirrored about r2c2: r1c1-r3c3, r1c2-r3c2, r1c3-r3c1, r2c1-r2c3. Distances from r2c2: corners
    1/2, edges 1/1 (Chebyshev/Manhattan). Marking card 3 (r1c3) instead: r3c1 is 2/4, r2c2 is 1/2, r1c2 is 1/1, and no pairs mirror
    (the row above the centre is outside the grid).
- **iching** (`methods/iching.ts`). The cast is `{ technique, lines, note? }` (`technique` one of three-coin, yarrow, marbles, dice,
  other; `lines` six values bottom to top: 6 old yin, 7 young yang, 8 young yin, 9 old yang). Yang = 7 or 9; changing = 6 or 9.
  - *primary*: the hexagram whose `lines` (1 yang, 0 yin, bottom to top) equal the yang bits. *relating*: changing lines flipped;
    **the primary itself when none change**. *nuclear*: lines 2-4 are the lower and 3-5 the upper trigram of the primary.
    *Lower/upper trigram* of each. *Changing line texts*: `lines_zh[n-1]` of the primary hexagram's changing lines, when the table has them.
  - The tables come from the method data (`hexagrams`, `trigrams`; extra keys and bad rows are ignored). With no table the lines
    and bits are still derived and `number`/`name` are null (`HEXAGRAM_TABLE_MISSING` warns).
  - Examples: `[7,7,7,7,7,7]` is 1, nothing changes, nuclear 1. `[9,9,9,9,9,9]` is 1 relating 2. `[6,6,6,6,6,6]` is 2 relating 1.
    `[9,7,7,7,7,7]` is 1, line 1 changes, relating 44, lower trigram 乾 becomes 巽. `[7,8,7,8,7,8]` is 63 with nuclear 64.
  - `describeCast(lines, data, technique?)` is the same derivation for a live display; it returns null unless `lines` is six values
    from {6, 7, 8, 9}. `cast.note` is the person's text and is never part of the facts or the bundle.
- **runes**: aett counts (`correspondences.aett`, `none` for the blank rune), the position runes whose effective model is `none` (cannot
  be reversed), reversed count, face-down count.
- **playing-cards**: suit counts, red/black, courts (J, Q, K), jokers, ranks laid twice or more (pair, triple, quad, `set` above four).
  Reads the canonical key (`playing:hearts:a`, `playing:joker:red`) before the deck's own `suit`/`rank`.
- **oracle**: counts by `correspondences.theme` and `.element`, lower-cased; orientation counts if the deck has any.
- **freeform**: nothing.

## Bundle wiring

`buildView` asks the adapter for the reading's method: `derive` over the resolved placements, then `renderBundleSection` for the body of
`## Method facts` (tarot's body is the same sentence as before). The sidecar `facts` is the tarot object as before, or
`{ adapter, ...facts }` for any other adapter (`z.union`, so `schemas/bundle.v1.json` was regenerated; it stays additive).
Additive input fields: `BundleReading.cast?`, `BundleInput.method_data?`, and `row`/`col`/`house`/`x`/`y` on `BundlePosition`
(`expandSpread` output fits). Fixed bundle text stays English and machine-stable (SPEC §10.1); the locale chain only decides pack text
(card, hexagram and trigram names: "骑士 (Rider)"). `BUNDLE_RENDERER_VERSION` is not bumped: no existing fixture's bytes change (all six
are tarot); a non-tarot bundle is new output.

## Decisions and shortcuts

- `MethodBundleOptions` replaces the SPEC's `BundleOptions`, which is already the bundle request body (`domain/export.ts`).
- The nuclear hexagram is listed by default; `include_nuclear: false` leaves it out (SPEC phrases it as opt-in; §12.7 lists it as a fact).
- Every non-tarot section ends with "Derived from the recorded draw/cast; facts only, no interpretation." Tarot's sentence is pinned by
  Appendix B and snapshots, so it does not carry it.
- The method pack's `bundle_template` (Handlebars) is not used: the adapters render in code, because the output is pinned by tests and a
  template engine would be a second renderer. Packs may keep shipping the file.
- Stats: `StatsHooks.areAdjacent` is the Lenormand adjacency test; `stats/lenormand.ts` calls the same `isAdjacent` instead of its own
  copy. No new statistics.
- `deriveFacts` returns null (not an error) for a missing or unusable cast; the bundle then omits the section. Validation is where the
  person is told.
- Not done: diagonals as long lines (only corner neighbours), significator by a name other than the `significator` role, kipper/sibilla
  specifics beyond the shared grid facts, line texts in English (left to overlays, SPEC §7.7).
