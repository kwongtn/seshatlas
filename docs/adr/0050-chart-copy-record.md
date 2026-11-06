# ADR-0050: Copying a birth chart is an export and is recorded

Status: accepted, 2026-11-05. Closes the open point in [m6-web-status](../handoffs/m6-web-status.md) ("Copy is not recorded"). SPEC.md and
README.md were not touched.

## Decision

1. **`POST /api/entities/:id/charts/copy`** (session, CSRF, own live entity, else 404) with `{ provider_id, language: 'zh-CN'|'zh-TW'|'en', as_of? }`
   answers `201 { export_record, content }`: the Markdown of that chart (the text `GET .../charts` shows) and the record of this copy.
   `GET .../charts` stays free of records: showing a chart on the owner's own screen is not an export (as with the reading page).
2. **The same gates as every chart egress.** Profile = `resolveProfile(settings.redaction_defaults.clipboard, null, [entity])`; an entity that
   may not leave answers `409 CONSENT_REQUIRED` (finding `CONSENT_REQUIRED`, detail the entity id, as a bundle does). Then `chartsMayLeave(profile,
   redaction_options, profile != none && coarsen_dates == month)` (ADR-0049): refused with `409 CONSENT_REQUIRED`, finding `CHARTS_WITHHELD`.
   No new error code. A chart that cannot be calculated is `422 VALIDATION_FAILED`, finding `CHART_NOT_COMPUTABLE`. A refusal writes nothing.
3. **One transaction** writes the ExportRecord and the AuditEvent `entity.chart_copy`. The record has `destination: 'clipboard'`, `reading_id: null`,
   `entity_ids: [id]`, `redaction_profile`, `bundle_hash = sha256:<hash of the Markdown>`, `bytes`, `variant: 'minimal'` (the column is required; the
   page does not show it for a chart) and the new column **`export_records.chart_ref`** (migration `0011`):
   `{ kind: 'entity_chart', providers: [...], as_of, language }`. Neither the record nor the audit entry holds the text, the birth data or a name.
4. **The entity page** ("What has left the system about this entry") lists it with the other exports: when, "Copied", the chart, the date it was
   read at, the language, the redaction profile. `ExportRecord.chart_ref` is optional in the core schema, so mirrors written before and bundle
   records stay valid; the mirror carries the record like any other loose export record.
5. **Web.** Copy calls the route, then writes the returned text to the clipboard. If the call fails (record not written, or refused) nothing is
   copied and a plain message says why (fail closed). If only the browser refuses the clipboard, the text is shown to copy by hand: the copy
   is already recorded. The confirm dialog says a record is kept and what it holds.

## Consequences

- A copy that was made before this change left no record and cannot be reconstructed.
- `variant: 'minimal'` on a chart record is a placeholder; a future `kind` column could replace `chart_ref` for other copy types.
- A purge removes the entity id from `entity_ids` of these records like any other.
