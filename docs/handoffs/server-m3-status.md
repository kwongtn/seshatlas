# Server status, M3 (entities, mentions, consent, statistics, context providers)

For the web agent. Every route is in the contract (`packages/core/src/api/routes.ts`), so
`api.call(...)` is typed; shapes are in `api/views/{entities,stats,context}.ts` and
`domain/entity.ts`. Decisions: [ADR-0017](../adr/0017-entities-consent-purge.md). All routes need a
session; every non-GET needs the CSRF header (as before). Errors are problem+json with stable codes;
field errors carry `errors[].pointer` (`/body/...`, `/query/...`).

## Routes

| Route | Body / query | Response | Errors beyond the common ones |
|---|---|---|---|
| `GET /api/entities` | `q?` (full text: name, aliases, summary, live stories), `type?` (repeatable), `is_client?`, `deleted=exclude\|only`, `cursor`, `limit` | `{ items: EntitySummary[], next_cursor }`, by name | |
| `GET /api/entity-suggestions` | `q?` (max 100), `limit` (default 8, max 20) | `EntitySuggestion[]` `{ id, type, name, aliases }` | |
| `POST /api/entities` | `CreateEntity` | `EntityView` (201) | `PSEUDONYM_TAKEN` 409; 422 `PSEUDONYM_IS_NAME`, `LUNAR_DATE_INVALID` |
| `GET /api/entities/:id` | `cursor`, `limit` (page through its readings) | `EntityDetail` | 404 |
| `PATCH /api/entities/:id` | `PatchEntity` (any subset) | `EntityView` | as create; 404 when trashed |
| `DELETE /api/entities/:id` / `POST …/restore` | | `{ id, deleted_at }` | |
| `POST /api/entities/:id/purge` | `{ confirm, replace_with: 'placeholder'\|'anonymous', scrub: { mentions, plain_names } }` (all required, ADR-0024) | `{ id, replaced_with, purged: { stories, links, consent_records, snapshots, readings_unlinked, attachments }, changed: {…counts} }` | `ENTITY_NOT_DELETED` 409, `PURGE_CONFIRMATION_MISMATCH` 422 (`ENTITY_IN_USE` is gone) |
| `POST /api/entities/:id/purge-preview` | `{ scrub }` | `{ id, placeholder, changes: { readings, as_querent, as_reader, mentioned_in, revisions, interpretations, predictions, followups, other_entities, stories, captions, skipped_terms }, removed }`; dry run, writes nothing | `ENTITY_NOT_DELETED` 409 |
| `GET /api/entities/:id/export` | (binary) | `application/zip` | 403 `CSRF_FAILED` from another site |
| `POST /api/entities/:id/stories` | `{ date: 'YYYY-MM-DD', text, tags? }` | `EntityStoryView` (201) | |
| `PATCH /api/stories/:id` | any of `date`, `text`, `tags` | `EntityStoryView` | 404 |
| `DELETE /api/stories/:id` / `POST …/restore` | | `{ id, deleted_at }` | |
| `PUT /api/entities/:id/links` | `{ links: [{ entity_id, relation, note? }] }` (the whole list) | `EntityView` | 422 `REFERENCE_INVALID` (`ENTITY_UNKNOWN`, `LINK_SELF`) |
| `POST /api/entities/:id/consent` | `{ llm_export, redaction_min?, recorded_at?, note? }` | `EntityConsentState` (201) | |
| `POST /api/entities/:id/charts/recompute` | | `{ derived_charts: ContextSnapshot[] }` | |
| `GET /api/stats` | `method?`, `deck?` (id), `canonical?`, `querent?` (`self`, `anonymous`, entity id), `from?`, `to?`, `tags?`, `include_roles?`, `granularity=month\|iso_week` | `StatsResult` (= core `StatsReport`) | 422 for `from >= to` |
| `GET /api/readings/:id/context` | | `{ providers, snapshots }` | 404 |
| `POST /api/readings/:id/context/recompute` | | `{ providers, snapshots }` | 404 |
| `GET /api/context` | `datetime` (RFC 3339 with the offset of `tz`), `tz` | `{ providers, snapshots }` without ids; nothing stored | 422 `OFFSET_TZ_MISMATCH` |

Purge, ADR-0024: where the person is the querent or reader the reading gets `{ type: 'anonymous', label }`
(`label` is `anonymous` or 8 hex characters derived from the id and the install secret; a reader can be
`anonymous` too, only through a purge), in every revision snapshot too. `scrub` rewrites `@Name` (and with
`plain_names` plain names, aliases and the pseudonym) in readings, revisions, interpretations, predictions,
follow-ups, captions and other entries' text: an irreversible, confirmed exception to P3 with an audit event
that holds counts and the two choices only. One transaction; the preview and the purge share one plan.
`export_records.entity_ids` loses the id. The entity's `consent.redaction_min` is also the person's own "In
exports" choice for a non-client; a client's recorded `none` is raised to `pseudonymize` at the gate.
`Settings` gains `default_entity_redaction` (`none` default; send it back in `PUT /api/settings`).

Changed (additive): `POST/PATCH /api/readings` now accept `querent: { type: 'entity', id }`,
`reader: { type: 'entity', id }` and `mentions`. An unknown or trashed entity is 422
`REFERENCE_INVALID` with `ENTITY_UNKNOWN` at `/body/querent/id`, `/body/reader/id` or
`/body/mentions/<i>`; more than 100 mentions is `MENTIONS_TOO_MANY`. `ReadingSummary.querent_name` and
`ReadingDetail.querent_name` now carry a live entity querent's name (null when trashed). `reading.
context_snapshots` is filled (lunar, moon). `GET /api/readings` takes `entity_id` (querent, reader or
mention). The search `Snippet.field` can be `entities` (the match was an entity name or alias).
`Settings` gains `late_zi_next_day`, `redaction_options { keep_birth_data, keep_locations,
coarsen_dates: 'month' | null }` (both default off) and read-only `providers`. Send the new fields back
in `PUT /api/settings`; when they are missing, they reset to the defaults.

## Samples

```http
POST /api/entities
{ "type": "person", "name": "Alex Tan", "aliases": ["Alex", "小亚"], "relationship": "colleague",
  "birth": { "calendar": "lunar", "lunar": { "year": 2025, "month": 6, "day": 1, "leap_month": true },
             "time": "09:30", "tz": "Asia/Kuala_Lumpur", "time_known": "exact" } }
→ 201 { "id": "019…", "type": "person", "name": "Alex Tan", "aliases": ["Alex", "小亚"],
        "relationship": "colleague", "summary": "", "pseudonym": "Person A", "privacy_class": "private",
        "is_client": false, "consent": null, "gender": null,
        "birth": { "datetime": "2025-07-25T09:30:00+08:00", "tz": "Asia/Kuala_Lumpur",
                   "time_known": "exact", "calendar": "lunar" },
        "birth_lunar": { "year": 2025, "month": 6, "day": 1, "leap_month": true },
        "links": [], "created_at": "…", "updated_at": "…", "deleted_at": null }

GET /api/entity-suggestions?q=al
→ 200 [{ "id": "019…", "type": "person", "name": "Alex Tan", "aliases": ["Alex", "小亚"] }]

POST /api/readings/:id/exports      (the reading mentions a client without consent)
→ 409 { "code": "CONSENT_REQUIRED", "title": "An entity in this export has not consented to LLM export.",
        "detail": "Consent to LLM export is missing for an entity in this bundle",
        "errors": [{ "code": "CONSENT_REQUIRED", "detail": "<entity id>" }] }
```

`EntityDetail` = `{ entity, consent { status, export_allowed, redaction_min, history[] }, stories[]
(live, newest date first), readings { items: ReadingSummary & { entity_roles: ('querent'|'reader'|
'mentioned')[] }, next_cursor }, reading_count, related[] { entity, relation, note, direction:
'outgoing'|'incoming' }, derived_charts[], left_system { exports: ExportRecord[], entity_exports:
[{ id, created_at, readings, attachments, bytes }] } }`.

## What the UI must do

**Consent and refused bundles**
- On `CONSENT_REQUIRED` (preview or export): show which entities block, by looking up each
  `errors[].detail` id (`GET /api/entities/:id`). Link each one to its consent form, and say that
  nothing was exported (no ExportRecord was written). For a client, the copy can be "Clara Client is
  a client and has not agreed to LLM export". Offer no "export anyway".
- Show `consent_status` on entity rows and the page: `missing` (client, no consent: blocks every
  bundle), `refused` (blocks), `granted`, `not_required` (not a client; exports at the destination
  profile, which is `none` for your own clipboard by default).
- Recording consent is the person's statement. Show `recorded_at` (editable, default now), an
  optional note, the minimum redaction and the full history. It is never a checkbox inside the export
  dialog.
- `BundleRender.redaction_profile` and `warnings` (for example "Redaction raised to pseudonymize by an
  entity's consent") belong in the export dialog. When a client is included, the profile is at least
  `pseudonymize`.
- Related readings that name a blocked entity are left out of bundles silently, and history bundles
  skip them. A short note under the history toggle helps.
- Redaction knows names and aliases only. Encourage first names and nicknames as aliases ("Clara" for
  "Clara Client"): a bare first name that is not an alias is not replaced.

**Mentions and the wizard**
- `@` autocomplete: debounce `GET /api/entity-suggestions?q=<text after @>` (about 10 ms at 200
  entities). On selection, insert `@Name` and add the id to `mentions`. Show mentions as removable
  chips. The server also adds any `@Name` it finds in the question, the notes and card notes, and a
  removed chip comes back while `@Name` is still in the text.
- Live 农历 and moon preview while the time is edited: `GET /api/context?datetime=&tz=` (build `datetime`
  with `zonedTimestamp(wall, tz)`), or compute in the browser with `lunarFacts` / `moonFacts` (see
  `docs/handoffs/stats-core.md`).

**Entity page**
- Show the stories timeline, consent, related entities, readings (`entity_roles` badges), derived
  charts (each with `provider_id` v`provider_version` and a "Recompute" button), and the "what has
  left the system" list, which includes per-entity exports.
- Trash: entities open by id with `deleted_at` set, and `PATCH` and child writes are 404 until restored.
  Purge needs `ENTITY_NOT_DELETED` handling, the dry-run counts, a required choice of replacement,
  the two scrub options with their warnings and typed confirmation (`shortId`); see ADR-0024.
- Export download: link to `GET /api/entities/:id/export` (same origin; `<a download>` or fetch then a
  blob). The file is `seshatlas-entity-<shortId>.zip`.
- Lunar birth input: year, month, `leap_month` (闰月), day, `time` HH:mm, `tz`. An impossible date is
  422 `LUNAR_DATE_INVALID` at `/body/birth/lunar`. Show `birth_lunar` next to the solar date.

**Statistics**
- Label recurring cards as a heuristic. Show `n`, `expected` and the `caveats` (`multiple_comparisons`,
  `small_sample`). Ratings and outcomes are "your own judgement". Hide the lunar-month and moon-phase
  series when `settings.providers` lacks `lunar` or `moon`.

## Performance

10 000 readings and 100 000 placements on an Apple-silicon laptop, while another agent's E2E suite
shared the machine. Opt-in test:
`SESHATLAS_PERF=1 corepack pnpm exec vitest run --project server src/perf --silent=false`.

| Measure | p95 |
|---|---|
| Search | 14 ms |
| Filtered list | 5 ms |
| Bundle (20 related) | 7 ms |
| `GET /api/stats` (unfiltered and filtered) | 313 ms |
| Entity list, suggestions and page (200 entities, one mentioned by 1 000 readings) | 10 ms |

Saving a reading now also computes its lunar and moon snapshots, about 3 to 5 ms; seeding 10 000
readings took 69 s.

## Known limits

- History bundles record only the anchor reading in `reading_id` (D7b, unchanged). `entity_ids` lists
  every entity named.
- Phone numbers and emails in full-width digits or with invisible characters inside are stripped (ADR-0024).
- A purge does not edit tags, saved searches, pack overlays or earlier mirror files and backups; the
  placeholder is only as private as the install secret (a backup plus the secret can link it to an id).
- Trashed stories stay until the entity is purged. There is no per-story purge.
