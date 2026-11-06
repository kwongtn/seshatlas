# M5 stream S: server (status and API for stream W)

Done 2026-11-05. ADR: [0039](../adr/0039-m5-server.md). All additive; nothing here draws, casts or interprets.

## API (exact shapes; code against these)

### Methods
- `GET /api/methods` -> `{ items: [{ id, name, version, ref, adapter, input_kind, source }] }`
  One row per installed, enabled method pack (newest version of each id). `name` is already resolved with the locale chain.
  `ref` is `iching@1.0.0`, `source` is `builtin | import | user`, `input_kind` is `cards | cast | chart | freeform`.
- `GET /api/methods/:ref/data` (`:ref` = bare id such as `iching` or pinned `iching@1.0.0`) ->
  `{ id, version, ref, adapter, input_kind, data: { hexagrams: [...], trigrams: [...] } }`.
  `data` is exactly `mergeMethodData(loaded.data)`: pass it as `ctx.method` / as the 2nd argument of `describeCast(lines, data, technique?)`.
  Headers: strong `ETag` (the pack checksum), `Cache-Control: private, max-age=300`, `304` on `If-None-Match`.
  Offline: the service worker already caches every authenticated `GET /api/*` JSON (network-first), so no web change is needed.

### Reading write (POST /api/readings, PATCH /api/readings/:id)
- `cast` (I Ching) is accepted: `{ technique: 'three-coin'|'yarrow'|'marbles'|'dice'|'other', lines: [6|7|8|9 x 6] (bottom first), note?: string }`.
  An I Ching reading has `method: 'iching'`, `deck_ref: null`, `placements: []`, `spread_ref: null` or the installed `iching-cast@1.0.0`.
- Card methods (`tarot | lenormand | runes | playing-cards | oracle`) must have `cast: null`.
- The adapter is chosen by `reading.method` (the deck `system` must match it, as before). Core `validateReading` runs with the pinned decks,
  the spread (expanded; `cardCount` for `min_cards/max_cards` spreads) and the method data.
- Failure: **HTTP 422, code `READING_INVALID`** (not `VALIDATION_FAILED`: that code already exists for exactly this and the web handles it; see ADR-0039).
  `errors: [{ code, detail, pointer }]`, `pointer` is `/body/<json pointer into the draft>` (`/body/cast/lines/4`, `/body/placements/2/rotation_deg`,
  `/body/placements/3/position_key`, `/body/cast`). Codes: the adapter table of ADR-0037 (`CAST_LINES`, `CAST_LINE_VALUE`, `CAST_REQUIRED`,
  `CAST_NOT_ALLOWED`, `CARD_UNKNOWN`, `POSITION_DUPLICATE`, `POSITION_COUNT`, `EXTRA_NOT_ALLOWED`, `ROTATION_NOT_ALLOWED`, ...) plus the older
  `ROTATION_INVALID`, `POSITION_TAKEN`, `CARD_UNKNOWN`, `DECK_NOT_INSTALLED`, `METHOD_MISMATCH`. Messages are fixed text, never the person's words.
  Show by `pointer`; map `code` to your own localized text.
- Lenormand significator: add a placement `role: 'significator'`, `card_ref` equal to a laid card, no `position_key`. Accepted.

### Reading read (GET /api/readings/:id, POST/PATCH responses) = `ReadingDetail`, two new fields
- `reading.cast` (already part of `Reading`).
- `facts: null | ({ adapter: string } & Record<string, unknown>)`: `deriveFacts` of the adapter, the same object as the bundle sidecar
  (`adapter` = the method id). Shapes: `IChingFacts`, `LenormandFacts`, `RunesFacts`, `PlayingCardsFacts`, `OracleFacts`, tarot facts. `null` for freeform,
  an unusable cast, or an unknown method.
- `ReadingSummary` (list rows) gains `cast` (null for card readings): show "Hexagram 63 -> 17" with `describeCast(cast.lines, methodData)`.
  Both new detail fields and the summary `cast` are optional in the TypeScript type; the server always sends them.
- `warnings: [{ severity: 'warning', code, pointer, message }]`: the non-blocking adapter findings (`CARD_DUPLICATE`, `SPREAD_UNAVAILABLE`,
  `HEXAGRAM_TABLE_MISSING`, ...). `pointer` is relative to the reading (`/placements/2/card_ref`), no `/body` prefix.

### Bundles and MCP
- `renderReadingBundle` (clipboard/file export and MCP `get_context_bundle`) now passes `method_data`, so any method yields `## Method facts`.
- MCP `get_reading include:["facts"]` returns the adapter facts; `get_deck`, `get_card`, `list_decks` work for the new decks.

### Search, mirror, stats
- Search finds a cast reading by hexagram number and names ("hexagram 11", "Peace", "泰"), by changing lines and the relating hexagram.
- Mirror export/import round-trips `cast` in the Markdown front matter.

## Tests
`apps/server/src/readings/methods.test.ts` (catalog, per-method create/read/bundle goldens, validation, search, mirror, stats, privacy, P10) and
`apps/server/src/mcp/methods.test.ts` (get_reading facts, bundles, get_deck, get_card for the new decks).

## Not done / for others
- Stream X: the default bundle template is still `tpl.standard-tarot` for every method; pick the `method.*-core` blocks by method.
- Pinyin of hexagram names is not searchable (the facts do not carry it). FTS text of cast readings is not rebuilt when the iching pack is replaced.
- `pnpm check` also fails today in stream X's in-progress work: `apps/web/src/lib/llm/test-fixtures.svelte.ts` (typecheck), the
  `user_prompts` migration test (`mcp/review-j.test.ts`) and the 401 route sweep (`auth/auth.test.ts`, new `/api/prompts/personal/:kind/:id`
  needs `kind` in the test's sample params).
