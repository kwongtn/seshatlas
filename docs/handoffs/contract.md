# Contract handoff (ids, time, errors, domain, api)

Read `packages/core/README.md` § Contract and ADR-0003 first. Names below are exports of `@seshatlas/core`.

## Server

- Register handlers from `routeEntries`; validate with `parseRequest(key, { params, query, body })`; type handlers as `{ [K in RouteKey]: (input: RouteInput<K>) => Promise<RouteOutput<K>> }`; send `spec.response.parse(out)` (strips stray columns) with `spec.status ?? 200`. Route on the encoded path (pack refs carry `%2F`).
- Server timestamps: `toOffsetTimestamp(now, settings.tz)`. Ids: `newId()`.
- Readings: new placements get `newId()`; `orientation_key` from the engine's `deriveCardOrientation`. Adapter checks Zod cannot do: deck/spread versions installed, card key in the pinned deck, `position_key` in the expanded spread, `allow_stack`, rotation `0` for `none` and `0|180` for `binary` (else `READING_INVALID` with sub-codes). Revision 1 row at create. PATCH: check `expected_revision` (`REVISION_CONFLICT`), then `mergeReadingPatch`, then `coreChanged` decides revision + Revision row with `reason`.
- Purge: only when `deleted_at` is set (`READING_NOT_DELETED`), `confirm === shortId(id)`; tombstone.
- Interpretations: `status = initialInterpretationStatus(channel)`. Manual author `{ type: 'human', name: settings.name }`; paste author `{ type: 'llm', name: name ?? model, provider, model, client_id: null }`. Paste: extract the trailer (LLM-core), store `structured`/`trailer_error`; with `export_record_id` (same reading, else `REFERENCE_INVALID`) copy its `reading_revision` and `prompt_ref`, else current revision and `prompt_ref: null`. Create predictions only for accepted items. `language` default: detect, else `und`.
- Every read surface (detail, lists, search, open loops, ICS, bundles) uses `status = 'accepted' AND deleted_at IS NULL`.
- Follow-ups set the prediction status via `predictionStatusForOutcome`; on delete, the latest remaining follow-up's outcome, else `open`.
- Exports write the ExportRecord with `reading_revision`, `prompt_ref` and `bytes` = UTF-8 length of `content`.

## Web

- `createApiClient({ getCsrfToken })`; the token comes from `GET /api/session` and every session-changing response (`SessionInfo`).
- Wizard: `occurred_at = zonedTimestamp(datetimeLocalValue, tz)` (default `toOffsetTimestamp(Date.now(), tz)`); never send `orientation_key`; keep placement `id`s when editing (`readingToDraft`); `coreChanged(reading, draft)` tells whether saving creates a revision. Display with `formatInTz(ts, reading.tz, locale)`.
- Search `snippet.highlights` are offsets into plain text: wrap them yourself, never `{@html}`.
- Undo toasts: each soft delete has a `restore` route.

## LLM-core

- Use, do not redefine (the root barrel fails on duplicate names): `Trailer`, `TrailerPrediction`, `Horizon`, `HorizonInput`, `PromptRef`, `BundleOptions`, `BundleToggles`, `BundleVariant`, `RedactionProfile`, `ExportRecord`, `BundleRender`. Default check-in: `addDays(occurred_at, 21, tz)`.
- `BundleJson` in `api/views/llm.ts` only pins `schema: 'seshatlas/bundle/v1'`; when the sidecar Zod exists, ask for it to be referenced there.

## Engine

- `ResolvedMeaningView`, `OrientationModel`, `OrientationBand` are compile-time checked against `ResolvedMeaning` (`src/meanings/resolve.ts`) and `PackSchema.OrientationModel` (`src/packs/types.ts`) in `src/domain/parity.test.ts`; tell the contract owner if those paths move.
