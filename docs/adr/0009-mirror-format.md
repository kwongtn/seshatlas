# ADR-0009: Plain-file mirror details

Status: accepted, 2026-11-01 (server agent, mirror work package)

SPEC §14.3 and Appendix C fix the layout and the reading-file example; P5 requires the mirror to be enough to
rebuild the database. These are the decisions they leave open. Code: `apps/server/src/mirror/` (`format.ts` holds
rendering and parsing side by side), round-trip test `mirror.test.ts`.

## Layout

```text
mirror/
  index.yaml        schema seshatlas/mirror/v1, exported_at, counts, packs[], trashed[], tombstones[]
  settings.yaml     user (id, created_at, updated_at), settings (updated_at, data), tags[], personal_overlays[]
  records.yaml      export_records[] and attachments[] not tied to a reading, audit_events[]
  journal/<yyyy>/<yyyy-mm-dd-HHmm>[-<slug>].md     live readings
  trash/<yyyy>/<yyyy-mm-dd-HHmm>[-<slug>].md       trashed readings
  packs/{decks,overlays,spreads,prompts,methods}/<id>@<version>/   copy of each install dir ('/' in ids nests)
  attachments/<sha256[0:2]>/<sha256>.<ext>
```

- **File names**: date and time are the wall clock of `occurred_at` in the reading's `tz`. The slug is ASCII
  (NFKD, diacritics dropped, non-alphanumerics to `-`, at most 60 characters) from the spread id and the question;
  an empty slug is omitted. Readings are visited by `(occurred_ms, id)`; a taken name gets `-<shortId>`, then
  `-<id>`.
- **Trashed readings** go under `trash/` (a person browsing `journal/` should not see them as live) and are listed
  in `index.yaml` `trashed: [{ id, deleted_at }]`, because the A.7 front matter is strict and has no `deleted_at`.
  The importer requires both to agree.
- **Packs**: every installed pack, built-ins included, so readings pinned to a pack version stay readable.
  `index.yaml` `packs[]` keeps `ref, kind, source, enabled, installed_at, checksum, path`.
- **Never exported**: the passphrase hash, sessions, the ICS feed id (a feed credential, ADR-0007), the session
  secret. Thumbnails are derived and not mirrored. A reading's context snapshots are carried in a `## Context` section
  (ADR-0018); entities came in M3 (ADR-0017).

## Reading files

YAML front matter is `toReadingFile` (A.7, keys in schema order). Its `attachments` list is informational; the
Attachments section below is authoritative. The body has fixed sections, always present and in this order:
`# <title>` (first line of the question, else kind and time), `## Question`, `## Notes`, `## Interpretations`,
`## Follow-ups`, then the sections needed for a rebuild: `## Predictions`, `## Revisions`, `## Exports`,
`## Attachments`. Question and Notes are display copies; the front matter is what is read back.

Records are blocks `<!-- type attr=value ... -->\n<region>\n<!-- /type -->`:

| type | attributes | region |
|---|---|---|
| `interpretation` | `id revision channel status status_changed author name provider model client language rating template blocks toggles redaction bundle variant export trailer_error trailer created updated deleted` | body, then (`trailer=json`) a blank line and the structured trailer as a fenced json block |
| `followup` | `id prediction recorded outcome rating created updated deleted` (Appendix C) | text |
| `prediction` | `id interpretation status horizon from to relative confidence check_in created updated deleted` | text |
| `revision` | `id revision created reason` | the `ReadingCore` snapshot as fenced json |
| `export`, `attachment` | `id` | the whole row (without `user_id`) as fenced json |

- Every row of the reading is written: pending, rejected and soft-deleted interpretations, deleted predictions and
  follow-ups, every revision, every export record, attachments owned by the reading or by one of its
  interpretations. `revision` is the interpretation's `reading_revision`; `template` is `template_id@version`,
  `blocks` comma-joined, `toggles` JSON text, `export` the export record id. A null value is an omitted attribute.
- **Values**: a bare token when it matches `^[A-Za-z0-9._:@+/-]+$` and has no `--`; otherwise a JSON string
  literal with `-` written as `-`, so `--` never appears inside a comment and markers stay one line.
- **Escaping**: in every free text written to the body, `<!` followed by backslashes and `-` gets one more
  backslash (`<!--` -> `<!\--`, `<!\--` -> `<!\\--`); the importer removes one. So only real markers contain
  `<!-`, bodies round-trip byte for byte, and the first matching close marker ends a block. In fenced json,
  `<!-` (only possible inside strings) is written `<!-`. Anything else that looks like a marker is an error.
- Files are UTF-8 with LF line endings; a tool that rewrites line endings (git `autocrlf`) breaks the round trip.

## Import

`importMirror` refuses unless the database has no user and no readings. It reads and validates everything first
(front matter with `ReadingFile`, rows with the core schemas), checks each attachment file's sha256, installs packs
through `installPackFiles` (decks, methods, overlays, spreads, prompts; as `builtin` so files are not re-encoded and
no audit rows appear, then `source`, `enabled` and `installed_at` are restored; checksums must match), copies
attachment files, and inserts all rows in one transaction with their original ids, timestamps and revision numbers.
Validated values are inserted as written, not re-serialised, so JSON key order survives. Placements re-derive
`orientation_key` and `canonical` from the pinned deck when installed (P3), else keep the file's orientation. Every
reading is re-indexed. The user gets `passphrase_hash = NULL`: the app shows `needs_setup`, and setup keeps the
imported settings except the fields the setup form sets. Import writes no audit event, so export -> import -> export
gives byte-identical mirrors (only `exported_at` differs); `mirror.export` is recorded after the files are written.

## Export

Rows are read synchronously (one consistent view), rendered in memory, written to a hidden sibling temp directory
and swapped in; a non-empty target that is not a mirror is refused. Exports in one process are serialised.
