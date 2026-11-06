# ADR-0039: M5 server: adapters in the write path, method data, facts in views and bundles (stream S)

Status: accepted, 2026-11-05. Builds on ADR-0037 (adapters) and ADR-0038 (packs). SPEC §6.6, §12.7, §10.1 item 7, M5 acceptance
"adapter facts appear in bundles". Nothing here draws, casts or interprets; the server checks and counts what the person typed (P1, P2).

## Decisions

- **One context builder.** `readings/method-context.ts` builds core's `AdapterContext` from the installed packs: the pinned decks of the
  reading (by pack id, `deck_ref` and every `deck_override`), the spread via `adapterSpread` (with `lineCardCount` for `min_cards/max_cards`
  spreads) and the method data (`mergeMethodData`, cached per loaded pack in a `WeakMap`; the newest enabled method pack whose
  `adapter` equals the reading's method). Not-installed packs are simply absent, so adapters answer with their own warnings.
- **Validation in the one write path.** `checkReading` (used by create, patch) keeps its older checks and then runs core `validateReading`
  for every method that has an adapter; an adapter error at a pointer the older checks already reported is not repeated. `cast` is no
  longer refused wholesale (`METHOD_UNSUPPORTED` is gone). Methods without an adapter (chart methods, unknown ids) behave as before.
  **Deviation from the brief:** the failure code stays `READING_INVALID` (HTTP 422, "does not fit its method, deck or spread"), not
  `VALIDATION_FAILED`. It is the code the route table lists, the web already handles and translates it, and an existing test pins it; the
  body has the same shape (`errors[{code, detail, pointer}]`, pointer `/body/...`). Zod failures (shape) remain `VALIDATION_FAILED`.
  A rune reversed although `reversible: false` is reported by the older check as `ROTATION_INVALID` (same pointer as the adapter's
  `ROTATION_NOT_ALLOWED`, which is then suppressed as a duplicate).
- **Mirror import does not run the adapters** (as before it does not run `checkReading`): a mirror is the stored record, P3.
- **Reading view.** `ReadingDetail.facts` is `{ adapter, ...facts }` from core `deriveFacts` (same object as the bundle sidecar), and
  `warnings` carries the non-blocking adapter findings (pointer relative to the reading). Both are optional in the type (offline copies and
  older fixtures still parse) and always sent. `ReadingSummary.cast` lets list rows show a hexagram label with `describeCast`.
  The facts are pure functions of the recorded placements/cast and pack data: no interpretation text can reach them (P10 test).
- **Method catalog.** `GET /api/methods` (newest enabled version per id) and `GET /api/methods/:ref/data` (`ref` = bare id or pinned
  ref) returning `mergeMethodData` of the pack. The data route returns a `Response` with a strong ETag (the pack checksum) and
  `Cache-Control: private, max-age=300`, and a 304 on `If-None-Match`. Deck JSON routes are `no-store` (the dispatcher's default);
  the method tables are static pack data (about 20 KB), so a short private cache is safe and saves the web a fetch per reading. Offline: the
  service worker already keeps every authenticated `GET /api/*` JSON (network-first), so no web change.
- **Bundles.** `renderReadingBundle` passes `method_data`; `reading.cast` and the grid fields (`expandSpread` output) were already passed.
  Clipboard/file export, bundle preview and MCP `get_context_bundle` share that function, so all of them carry `## Method facts`. Redaction,
  consent gate and export records are untouched. The relevance pre-check of unlinked names scans the method data as well (over-inclusion
  is safe). `variant` `minimal`, `continue` and `history` still carry no facts (ADR-0037).
- **Search without a migration.** The text of a cast ("Hexagram 63 第63卦 既济 Already across; completed", "changing line 3 4",
  "relating hexagram 17 第17卦 随 Following") goes into the existing `cards` FTS column and the `card` snippet field. Short tokens
  (`63`, `泰`) use the LIKE path as for any short token. The cast note is never indexed. Pinyin is not indexed (the facts do not carry it).
- **MCP.** `get_reading include:[facts]` returns the facts (was an empty list). `get_card` with `canonical` searched only the default
  deck when one is set, so `lenormand:28` or `rune:elder:fehu` were NOT_FOUND; it now tries the default deck first, then every deck.
- **Mirror and stats** needed no code: the reading file front matter already carried `cast` and import inserts it (tested); stats read grid
  `row/col/house` from the expanded spread, so Lenormand adjacency and house counts work for the new deck (tested).

## Shortcuts and risks

- A 36-card Grand Tableau adds about 1,000 tokens to a bundle; not trimmed by the token budget (ADR-0037).
- The default bundle template is still `tpl.standard-tarot` ("an experienced tarot reader") for every method. Choosing a method-aware
  template (the `method.*-core` blocks of ADR-0038) belongs to the composer (stream X); the Method facts section is independent of it.
- When a method pack is replaced, FTS text of existing cast readings is not rebuilt (names come from the pack at write time). The facts
  and bundles are computed live, so only search is stale; editing the reading reindexes it.
- Adapter rules now also bind the older card methods on write (spread card counts, extras on spreads with `allow_extra_cards: false`).
  Stored readings are not revalidated; they would be checked on their next edit.
- `ReadingSummary.cast` includes the cast note (the person's own text, like the question).
- No new migration, no change to existing snapshots.
