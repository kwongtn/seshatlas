# ADR-0013: P10 write-path review (server)

Status: accepted, 2026-11-01 (server agent). SPEC §15 "Human presence" asks for this review to be recorded.

Every server write to placements, casts, interpretations, predictions and follow-ups, and its origin:

| Write | Where | Origin |
|---|---|---|
| Reading + placements (create, edit) | `readings/store.ts` `createReading`, `patchReading` | an authenticated, CSRF-checked request carrying the cards the person named. The adapter only checks; nothing proposes, completes or reorders a card. `orientation_key`/`canonical` are derived from the person's `rotation_deg` and card (P3) |
| Placement `orientation_key`/`canonical` re-derivation | `readings/store.ts` `rederivePlacements` | the person replacing a deck pack (`POST /api/packs/import` with `on_conflict: replace`); recomputes caches from stored observations, never changes a card or rotation |
| `cast` | refused (`METHOD_UNSUPPORTED`) until cast adapters exist | n/a |
| Interpretation (insert) | `llm/routes.ts` `POST /readings/:id/interpretations` | the person typing (`manual`) or pasting (`paste`); both start `accepted` via `initialInterpretationStatus`; `mcp` has no REST route |
| Interpretation (rating, language, own text, soft delete, restore) | `llm/routes.ts` | the person; pasted text is immutable (`INTERPRETATION_IMMUTABLE`) |
| Prediction (insert from trailer) | same transaction as the interpretation | only when that interpretation is `accepted` |
| Prediction (manual, edit, withdraw) | `llm/routes.ts` | the person, on an accepted interpretation only (`ownInterpretation`) |
| Prediction status | `llm/routes.ts` follow-up routes, `llm/records.ts` `syncPredictionStatus` | derived from follow-ups the person recorded; a withdrawn prediction stays withdrawn unless the person records a new outcome |
| Follow-up (insert, edit, soft delete, restore) | `llm/routes.ts` | the person; `prediction_id` must belong to the same reading and an accepted interpretation |
| Mirror import | `mirror/import.ts` | the person running `seshatctl import mirror` into an empty database; restores records exactly as exported, statuses included |
| Seed data | `perf/seed.ts` | opt-in performance tests only, never reachable from the API |

Reads: every surface reads interpretations through `acceptedInterpretation` (`status = 'accepted' AND deleted_at
IS NULL`) and predictions through accepted interpretations of live readings: reading detail and lists, search
(the FTS row holds accepted, non-deleted bodies only), card pages, bundles (previous interpretation, related
readings), open loops and the ICS feed. Tests in `llm/llm.test.ts` and `search/search.test.ts` insert pending,
rejected and deleted rows directly and assert they appear nowhere.
