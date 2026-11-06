# ADR-0018: The mirror carries a reading's context snapshots

Status: accepted, 2026-11-01 (E2E-016)

- **Problem:** SPEC §14.3 says the mirror rebuilds the database and the readings must come back identical. A reading's
  `context_snapshots` (lunar date, moon) were not in the mirror. The importer recomputed them (ADR-0009: derived data,
  P3), which gave the same `payload`, `input_hash` and `rendered_text` but new `id` and `created_at` values, so the
  reading JSON after a rebuild differed from the one before (found by the e2e suite).
- **Options:** (a) recompute only: deterministic and offline, but ids and `created_at` are minted at import time, so
  "identical" is impossible. (b) carry only: identical, but a hand-edited `occurred_at`/`tz` or a mirror from an older
  build would keep a snapshot that no longer matches its reading. (c) carry, and keep a carried snapshot only while it is
  current. This is the rule the app already uses everywhere (`freshSnapshots`): same provider version and same
  `input_hash` for the reading's own time, zone, place and the `late_zi_next_day` setting.
- **Decision:** (c). Each reading file gets a `## Context` section with one `<!-- snapshot id=... -->` block per stored
  row; the region is a fenced JSON block holding the whole `ContextSnapshot` (schema order, so the file is
  byte-stable). On import every carried row is validated with the core schema, ids must be unique across the mirror, and
  `freshSnapshots(..., carried)` keeps each current row untouched (same id, same `created_at`) and computes the others
  (stale, missing, or from a mirror written before this change). Nothing is read from the network or the clock except
  `created_at` of a newly computed snapshot, as before.
- **Not covered, on purpose:** an entity's derived charts are still recomputed on import (new ids and `created_at`, same
  content). They are not part of a reading, `POST /api/entities/:id/charts/recompute` already replaces them, and the
  entity file doubles as the per-entity export's `entity.md`, which should not grow derived data.
- **Trust:** a carried snapshot is trusted when its provider version and input hash match; its `payload` is not
  recomputed (that would cost the 3 to 5 ms per reading the carry avoids, and the mirror is the person's own file, as
  with statuses in D8). Changing a provider's output means bumping its `version`, which makes every older snapshot stale.
  A provider that is switched off (`SESHATLAS_PROVIDERS`) drops its carried rows on import, as saving a reading would.
- **Format:** still `seshatlas/mirror/v1`; a build without this change rejects the new `snapshot` marker, and this build
  reads mirrors without it. Export -> import -> export stays byte-identical (`mirror.test.ts`).
- **Tests:** `mirror.test.ts` compares `context_snapshots` rows with ids and `created_at` for readings and the API
  views of every reading; `import.test.ts` covers stale, missing and duplicate snapshots; `e2e/tests/mirror.spec.ts`.
