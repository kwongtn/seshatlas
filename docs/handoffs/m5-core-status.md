# M5 stream C: core method adapters (status and API)

Done 2026-11-05. Design, fact definitions and decisions: [ADR-0037](../adr/0037-method-adapters.md). Code: `packages/core/src/methods/`
(exported from `@seshatlas/core`; all browser-safe, no Node imports). Nothing draws or casts: the person supplies the placements or
the six line values.

## Calls

```ts
import {
  validateReading, deriveFacts, renderBundleSection,        // by reading.method
  adapterSpread, mergeMethodData,                           // build the context from loaded packs
  describeCast, castLinesValid, CAST_TECHNIQUES,            // I Ching, live display
  adapters, adapterIds, getAdapter,
  type AdapterContext, type ReadingLike, type ValidationResult, type MethodData,
} from '@seshatlas/core';

const ctx: AdapterContext = {
  decks: { 'petit-lenormand-36': deckManifest },            // by deck id (the pinned version); every deck the placements use
  spread: adapterSpread(spreadManifest, { cardCount }),     // cardCount only for min_cards/max_cards spreads; null if none
  method: mergeMethodData(loadedMethod.data),               // { hexagrams: [...], trigrams: [...] } for iching; null otherwise
};
validateReading(readingOrDraft, ctx);                       // { ok, issues: [{ severity, code, pointer, message }] }
deriveFacts(reading, ctx);                                  // facts object, or null (freeform, unusable cast)
renderBundleSection(reading, facts, { locale_chain, include_nuclear });   // Markdown body of "## Method facts"
describeCast(lines, ctx.method, technique?);                // IChingFacts | null; pure, call on every keystroke
```

`ReadingLike` is satisfied by a stored `Reading` and by a `ReadingDraft` (`method`, `deck_ref`, `spread_ref`, `cast`, `placements`).
Messages in `issues` are fixed English text without user input; show them under the control named by `pointer` (JSON pointer into the
reading, e.g. `/placements/2/position_key`, `/cast/lines/4`) and map `code` to your own localized string. Error codes: ADR-0037.

## Stream S (server)

- On create/patch: build the context (above) and call `validateReading(draft, ctx)`; refuse with 422 and the issues when `ok` is false;
  warnings are returned, not blocking. Zod (`CreateReading`) still runs first. For `iching` there are no placements and `deck_ref` is null;
  `spread_ref` may be `iching-cast`. The cast lives in `Reading.cast` as `{ technique, lines: [6|7|8|9 x 6], note? }`.
- Bundles: `BundleInput.reading.cast` (pass `reading.cast`), `BundleInput.method_data` (`mergeMethodData(loadedMethod.data)`, iching only),
  and `BundleInput.spread.positions` should be `expandSpread` output (it carries `row`, `col`, `house`, `x`, `y`; the Lenormand facts need
  them). Placements already carry `card`, `orientation_model` and `position_key`; numbers (`card.number`) must be filled for Lenormand houses.
  `renderBundle` does the rest; the sidecar `facts` is `{ adapter, ... }` for every adapter except tarot.
- Stats: `StatsPlacement.row/col/house` are filled as before; `lenormandStats` now uses the shared `isAdjacent`.
- Lenormand significator: the person marks one by adding a placement `role: 'significator'` with the same `card_ref` as a laid card and no
  `position_key`. Validation accepts it on spreads with `allow_extra_cards: false` and without a duplicate warning.

## Stream W (web)

- Enter-by-hand flows only. I Ching: six line selectors (6/7/8/9, bottom first) and a technique select; show `describeCast(lines, methodData)`
  live: `primary`/`relating`/`nuclear` have `number`, `name` (i18n), `lines` (1 yang, 0 yin, bottom to top, for drawing the glyph), `lower`/`upper`
  trigram; `changing` is 1-based. Names are pack i18n: resolve with the locale chain (`resolveI18n`). `validateReading` can run in the browser
  with the same context for inline errors.
- Do not echo `cast.note` into facts or the bundle; it is the person's text.
- Cards: `validateReading` covers deck/card/position/rotation/extras; use its pointers to mark fields.

## Stream X (composer)

Nothing to call: `renderBundle` already includes the adapter section for every method (the full variant only; `minimal`, `continue`
and `history` do not carry facts, as for tarot). A template that wants to mention the facts has none to reference; they are always the
`## Method facts` section.

## Known limits and risks

- Fixed bundle text is English (SPEC §10.1 machine-stable headings); only pack names follow the locale chain.
- A 36-card Grand Tableau adds about 1,000 tokens of facts; the facts are not part of the budget trimming order.
- `hexagrams.yaml` rows are read leniently (`number`, `lines` as six 0/1 bottom to top, optional `name`, `canonical`, `trigrams`,
  `lines_zh`); a bad row is skipped, so a damaged table shows as `number: null` rather than an error.
- Tests use small inline fixtures (`methods/test-data.ts`), not the real packs: stream P's `hexagrams.yaml` is checked only through
  the table shape, so P should add a test that all 64 rows agree with the King Wen matrix.
