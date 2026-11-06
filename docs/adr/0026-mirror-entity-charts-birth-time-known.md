# ADR-0026: Entity charts travel in the mirror; the 12:00 placeholder of an unknown birth time

Status: accepted, 2026-11-01 (ops-and-gaps work package). Amends ADR-0018 ("Not covered, on purpose").

Two items from the M3 known-gaps list were checked and decided.

## 1. Derived charts of an entity are carried by the mirror (a real, small defect)

- **Finding:** ADR-0018 left an entity's derived charts to be recomputed on import. The content is identical, but the
  `id` and `created_at` of each snapshot are minted at import time, so `GET /api/entities/:id` after a rebuild differs
  from the one before: the same inconsistency E2E-016 found for readings.
- **Decision:** the mirror writes them in the entity file's front matter as `derived_charts` (the field the strict
  `seshatlas/entity/v1` schema already has), and the importer keeps each one that is still current (same provider
  version and `input_hash`) and computes the others, exactly the rule of ADR-0018 (`freshSnapshots`). Snapshot ids must be
  unique across the whole mirror (readings and entities). A mirror without the field (written before) recomputes.
- **The per-entity export (`GET /api/entities/:id/export`) does not include them:** it holds what the person wrote, and
  `entityDocs(app)` defaults to no charts. `birth_lunar` stays derived and unwritten (it has no id; import recomputes it).
- Same format version (`seshatlas/mirror/v1`); an older build accepts such a file (the schema already allows the
  field) and simply recomputes the charts. Export -> import -> export is byte-identical and the entity API views are equal,
  ids and times included (`mirror.test.ts`, `import.test.ts`).

## 2. "Date only" and "time unknown" births stored at 12:00 (not a defect; now pinned)

- **Why 12:00:** a birth is one instant (`EntityBirth.datetime`, SPEC §9, a required RFC 3339 timestamp), and the entity
  JSON, mirror and per-entity export all carry it. A date alone cannot be that; noon avoids a wrong civil date in any
  zone near the entered one and is the middle of the day for the 农历 date.
- **The flag is the truth.** Every consumer already reads `time_known` and none reads an hour from the placeholder:
  the server computes **no derived chart** for `date_only` / `unknown` (`chartInput` returns null: no 时柱, no 时辰, and
  recomputing cannot make one; a previously timed chart is deleted when the time becomes unknown); `birth_lunar` is the
  day-level 农历 date only; redaction includes a birth time only for `exact` or `approximate` (core tests); the web
  form hides the time, and the entity page prints the date only. The mirror and the export carry `datetime` and
  `time_known` together.
- **Decision:** keep the convention; do not change the schema. What was missing was a test at the server: added
  (`context/time-known.test.ts`: charts by flag, stale chart removal, 农历 input with an unknown time, mirror round trip).
  Rule for M6 and later providers (八字, 紫微斗数): read `time_known` first; a placeholder 12:00 is never an input.
- **Not done:** day-level facts for a date-only birth (day pillar, moon phase at the date) are not computed as charts;
  the person sees the 农历 date and the reason ("charts need a time") instead. It would be an addition, not a fix.
