# LLM-core handoff (bundle, paste-back, horizons, redaction)

For the SERVER agent (and WEB for previews). Exports of `@seshatlas/core`; details in
`packages/core/README.md` § LLM core. Decisions: ADR-0006. Everything here is pure: you pass time,
ids and settings in.

## 1. Rendering a bundle (`POST /readings/:id/bundle-preview`, `POST /readings/:id/exports`)

Parse the body with `BundleOptions` / `ExportBody` first. Then assemble a `BundleInput`:

| Field | Source | Notes |
|---|---|---|
| `reading` | the `Reading` row | Pass the object; only `id, kind, method, occurred_at, tz, location, querent, question, question_category, context_notes, tags, revision, deck_ref, spread_ref` are read. `null` only for `variant: history`. |
| `deck` | installed deck pinned by `deck_ref` | `{ ref, name: manifest.name, default_locale, orientation_model: manifest.orientation_model, meanings_in_bundle: export_policy.meanings_in_bundle ?? true }`; `null` without a deck. |
| `spread` | pinned spread | `{ ref, name, default_locale, positions: expandSpread(manifest, { cardCount }) }`; `null` without a spread. |
| `placements[]` | `reading.placements` | Each: the placement fields as stored, plus `card` (the deck card: `{ key, canonical, name (i18n object), default_locale, arcana, suit, rank, number, correspondences }`, or `null` when the pinned version or key is missing), `orientation_model: orientationModelFor(deck, card)`, `meaning: resolveMeaning({ deck, meanings, overlays, personal, cardKey, orientationKey: p.orientation_key, localeChain, spread: role === 'position' ? { id: spreadId, position_key } : undefined })` or `null`. For a `deck_override` placement use that deck. |
| `querent` | entity row when `reading.querent.type === 'entity'` (M3) | `RedactableEntity` (the domain `Entity` fits). `null` otherwise. |
| `entities[]` | `reading.mentions` minus the querent (M3) | `RedactableEntity[]`; pass `stories` already chosen (most relevant), any order (sorted by date in the bundle). |
| `related_entities[]` | entities named in `related` or `previous` but not in this reading (M3) | Not rendered; their names are redacted and their consent applies (a refusal names them). `[]` in M2. |
| `related[]` | up to 20 readings sharing querent, tags or a mention, most recent first, excluding this reading, **excluding any whose querent or mentions include an entity that `mayExport()` rejects** | `{ id, occurred_at, tz, question, spread_name (i18n), cards: [{ name (i18n), orientation_key }] in sequence order, outcome: latest follow-up { outcome, text } or null, rating: that follow-up's rating }`. Accepted interpretations only. |
| `calendar[]` | context snapshots of `lunar`, `moon` | `{ provider_id, provider_version, text: resolveI18n(rendered_text, chain) }`. Always shown. |
| `astro[]` | planet snapshots | shown with toggle `astro`. Empty in M2. |
| `charts[]` | querent's derived charts | shown with toggle `charts`. Empty in M2. |
| `attachments[]` | the reading's photos | `{ name, caption }`, e.g. `photo-2026-10-31-1748.webp`. With `coarsen_dates` use names without dates. |
| `prompt` | template `options.template_id ?? settings.bundle_defaults.template_id ?? 'tpl.standard-tarot'`, newest version unless `template_version` | `{ template, blocks }`: `blocks` = every installed block, the template's own pack first (first id wins). |
| `previous` | `variant: continue`: `options.interpretation_id` or the latest accepted interpretation | `{ id, created_at, author, body_markdown, summary: structured?.summary ?? null }`; else `null`. |
| `history_label` | `variant: history`: a short description of `history_filter` | e.g. `querent Project Lighthouse · 2026`; else `null`. For history, `related` holds the filtered readings. |
| `locale_chain` | `settings.locale_chain` | |
| `user` | `{ name: settings.name, locale: settings.ui_locale }` | |
| `now` | `toOffsetTimestamp(Date.now(), settings.tz)` | Only `{{now}}` reads it. |
| `redaction` | `{ destination_default: settings.redaction_defaults[destination], options? }` | Preview: use the `clipboard` default. MCP (M4): the client's default. `options` (`keep_birth_data`, `keep_locations`, `coarsen_dates`) have no settings fields yet; omit. |
| `variables` | provider variables, e.g. `{ ziwei: { yearly } }` (M3+) | optional |

Then:

```ts
const r = renderBundle(input, options); // options = the parsed BundleOptions (variant, toggles, max_tokens, redaction_profile, question)
if (!r.ok) throw new AppError('CONSENT_REQUIRED', ...); // r.code === 'CONSENT_REQUIRED', r.entity_ids (see §4)
r.render;      // BundleRender: markdown, json, bundle_hash, token_estimate, token_budget, trimmed, warnings, redaction_profile, prompt_ref
r.entity_ids;  // ExportRecord.entity_ids
```

Export: `const { content, content_type, extension } = exportContent(r.render, body.format)`; write the
ExportRecord with `bundle_hash: r.render.bundle_hash`, `variant: r.render.prompt_ref.bundle_variant`,
`redaction_profile: r.render.redaction_profile`, `prompt_ref: r.render.prompt_ref`, `reading_revision`,
`entity_ids: r.entity_ids`, `bytes` = UTF-8 length of `content`. Preview writes nothing.

Byte stability: the same input gives the same bytes. Keep list orders stable (sort `related` by
`occurred_at` desc then id; `placements` any order). `BUNDLE_RENDERER_VERSION` is in the sidecar.

## 2. Paste-back (`POST /readings/:id/interpretations`, `channel: paste`), in order

1. `const t = extractTrailer(body.body_markdown)` → store `body_markdown: t.body`, `structured: t.structured`,
   `trailer_error: t.trailer_error`. Never fails; a broken trailer keeps the full text in `t.body`.
2. `language: body.language ?? detectLanguage(t.body)` (`und` when unsure).
3. Status from `initialInterpretationStatus(channel)` (contract).
4. Only when the status is `accepted` and `t.structured` is set:
   `predictionDrafts(t.structured, { occurred_at: reading.occurred_at, tz: reading.tz })` → one Prediction per
   draft (`text, horizon, confidence, check_in_at`, `status: 'open'`). Pending (M4) items create none.
5. `InterpretationView.invented_cards`: `crossCheckCards(structured, drawnCards).invented_cards`, where
   `drawnCards = placements.map(p => ({ card_ref: p.card_ref, canonical: card?.canonical, names: Object.values(card?.name_i18n ?? {}) }))`.
   Compute on read (the draw can be revised) or at save time; it is cheap.

Manual predictions (`POST /interpretations/:id/predictions`): `horizon = resolveHorizon(body.horizon, anchor)`,
`check_in_at = body.check_in_at === undefined ? defaultCheckInAt(horizon, anchor) : body.check_in_at` with
`anchor = { occurred_at: reading.occurred_at, tz: reading.tz }`.

## 3. Redaction outside bundles

Anything else that leaves the system (MCP read tools in M4, mirror is local and exempt) goes through
`createRedactor(profile, entities, options).text(s)` after `resolveProfile(destinationDefault, clientSetting, entities)`.

## 4. Requests to other owners

- **Engine (`packages/core/src/packs/meta.test.ts`, "the main entry is browser-safe"):** add
  `@noble/hashes\/(?:sha2|utils)\.js` to `ALLOWED`. The bundle hash needs a synchronous sha256 that is
  identical in browser and Node (ADR-0006); `@noble/hashes` is pure JS with no dependencies. This test
  fails until then.
- **Contract:** add `CONSENT_REQUIRED` (409 or 422, "An entity in this export has not consented to LLM
  export.") to `ERRORS` and to the bundle-preview/export routes; reference `BundleSidecar` (exported from
  the bundle module) in `api/views/llm.ts` instead of the loose `BundleJson` when convenient (the
  shapes agree; `BundleSidecar` is stricter).
- **Settings (contract, later):** `keep_birth_data`, `keep_locations`, `coarsen_dates` have no settings
  fields yet; the renderer takes them in `redaction.options`.
