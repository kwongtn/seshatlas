# ADR-0017: Entities, mentions, consent and purge (M3 server)

Status: accepted, 2026-11-01

## Consent (SPEC §5.9, §9, §10.5, §13)

What SPEC says, implemented as written:

- **Clients** (`is_client: true`): no bundle may include them until `consent.llm_export` is `true`
  (`CONSENT_REQUIRED`), and they get at least `consent.redaction_min`, default `pseudonymize`.
- **Everyone else**: SPEC sets no consent requirement. A non-client without recorded consent may
  appear in a bundle at the destination's profile (`none` by default for the owner's clipboard and
  file). An explicit `llm_export: false` blocks them like a client. A recorded `redaction_min` raises the
  profile.
- **Owner-self**: SPEC's default `llm_export: true, redaction_min: none` is what a non-client entity
  without consent already gets. There is no "self" flag; `querent: self` is the owner and is not an
  entity.
- **Default record**: `consent` is `null` until the person records it (`POST /api/entities/:id/consent`;
  every call adds a `consent_records` row). There is no agent write path (P10). The UI shows
  `consent_status`: `not_required`, `granted`, `refused` or `missing`.

The gate covers every entity a bundle names: querent, reader, mentions, and the entities of related
readings. Trashed entities count too, so trashing a client is no way round the gate, and their names
are still redacted. A related reading (or a history bundle reading) that names a blocked entity is left
out of the bundle instead of refusing it. `ExportRecord.entity_ids` lists every entity named.

## Mentions (SPEC §9)

`mentions` = the ids the client sends, plus every `@Name` / `@Alias` found in the question, the notes
and the card notes. Matching uses NFKC, ignores case, width and invisible characters, takes the longest
name at each `@`, needs a word end, and skips emails (`a@b`). A name two entities share adds neither:
the autocomplete sends the chosen id. Removing `@Alex` from the text does not drop the mention; the
person removes the chip, and the safe side for redaction is to keep it. Renaming never rewrites text. A
new reference must be a live entity (`REFERENCE_INVALID` / `ENTITY_UNKNOWN`). A reference the reading
already had may point at a trashed entity, so trashing an entity does not lock its readings.
`reading_mentions` indexes the list kept on the reading.

## Pseudonyms

`Person A`, `Person B`, `Project A`… are assigned per type from a counter that never goes back, so a
purged entity's pseudonym is never given to someone else (the mirror carries the counters). An edited
pseudonym must be unique (`PSEUDONYM_TAKEN`). It must also not be the entity's own or another entity's
name or alias (`PSEUDONYM_IS_NAME`): pseudonymize would otherwise "replace" a name with itself.

## Purge (P7, security review D1)

> Changed by [ADR-0024](0024-entity-purge-replacement-and-exports-choice.md): a querent or reader is replaced
> instead of refusing the purge (`ENTITY_IN_USE` is no longer raised), and text can be rewritten on request.

Only a trashed entity can be purged, with `shortId` as the confirmation. If the entity is still the
querent or reader of any reading, the purge is refused with `ENTITY_IN_USE`, because those are core
fields of the reading (P3). The person changes them (which makes a revision) or purges those readings.

The purge deletes the entity, its aliases, stories, links in both directions, consent records,
snapshots and attachments. It removes the entity from other readings' `mentions` and re-indexes those
readings, so the names drop out of search. It deletes the FTS row (secure-delete) and empties the WAL.
A tombstone and an `entity.purge` AuditEvent with counts remain.

**Known limit:** text the owner wrote in a reading (`@Alex Tan` in a question) is not rewritten. It is
the owner's own record, and rewriting it would also mean editing old revisions. After a purge, that text
is no longer recognised as a name, so pseudonymize no longer replaces it. The purge result reports
`readings_unlinked`, and the UI tells the person to edit those readings if the text matters.

## Birth data and derived charts

Lunar input is converted to the solar instant with `lunar-typescript` (the lunar provider's library,
same pinned version). The result is checked by converting back with `lunarFacts`, so a date the
calendar does not have is refused (`LUNAR_DATE_INVALID`) rather than shifted. Both calendars are
stored: `birth` (solar, `calendar` says how it was entered) and `birth_lunar`. The mirror omits
`birth_lunar` and recomputes it on import.

"Derived charts" are, for now, the lunar and moon snapshots of the birth instant, computed only when
`time_known` is `exact` or `approximate`. The core providers declare `appliesTo: ['reading']`, so this
reuse is a server choice until real chart providers arrive (M6). They go into bundles only as
`charts`, which the renderer shows only with `none` or `keep_birth_data`.

## Context snapshots (SPEC §12, P3)

Each owner (reading or entity) keeps one row per provider. A row is current while its
`provider_version` and `input_hash` match: the hash covers the instant, the zone and `late_zi_next_day`.
Snapshots are computed on the write path, before the transaction, in the reading's tz. Reading detail,
the context route, bundles and the entity page recompute stale rows lazily. Lists skip snapshots.

## Route shapes (contract constraints)

- `GET /api/entity-suggestions` rather than `/api/entities/suggest`, because static and parameter
  segments may not compete.
- `PATCH|DELETE /api/stories/:id`, like interpretations.
- `GET /api/entities/:id/export`, because binary routes are GET. A GET carries no CSRF token, so the
  handler refuses `Sec-Fetch-Site: cross-site|same-site`. The export is recorded as an `entity.export`
  AuditEvent with counts and a hash, and shown on the entity page.

## Mirror

`entities/<slug>.md` per entity, trashed ones with `deleted_at`. Front matter is entity/v1 without
stories. The body holds the stories (`<!-- story -->` blocks, trashed ones under `## Trash`), the
consent history (`<!-- consent -->`) and wikilinks. Reading files get a
`Querent: … · Mentions: [[entities/…]]` line. Import refuses a tombstoned entity and any reference to an
entity that is not in the mirror. The round trip is byte-identical.
