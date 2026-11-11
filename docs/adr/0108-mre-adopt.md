# ADR-0108: MRE Adopt - provenance, confirm, restore (MRE.5, brief A2)

Status: accepted, 2026-11-12. Brief A2 of the MRE build ([contract](../handoffs/mre-contracts.md) sections 3, 6; plan 6.9; [ADR-0101](0101-mre-contract.md), [ADR-0103](0103-mre-cases-storage-and-routes.md)). The helpers are A1's (`rectify/adopt/`). `SPEC.md`, `README.md` and `schemas/` were NOT touched.

## Decisions

1. **The only door to a person's birth data from a case** is `POST /api/rectify/cases/:id/adopt` (cookie session, CSRF; no bearer token, no MCP: P10). The body names a window and a time; the server never takes `time_known`, `reliability` or `source` from it.
2. **What is written.** `datetime` = the chosen instant written with the offset of the zone used; `time_known: approximate` (never `exact`); `reliability: C`; `source` = `adoptSource(...)` with the case id, the window in epoch ms and the date in the owner's zone (no support clause: the hard stage has none); `calendar: solar`.
   The zone is the case place's `tz` only when `write_tz` is ticked, else the previous birth's `tz`, else the owner's `settings.tz` (the dialog says so). `location` is the place's name and coordinates only when `write_location` is ticked, else the previous one is kept. Ticking either without a place of the case (`place_id`) is `REFERENCE_INVALID` (`PLACE_UNKNOWN`).
3. **The window is half-open `[start, end)`** like every interval of the engine. The server can only check the time against the window in the body: derived windows are never stored (contract 4.3), so it cannot tell whether the window was ever a result. A time outside it, or a window with `start >= end`, is `VALIDATION_FAILED` / `BIRTH_TIME_OUTSIDE_WINDOW`.
4. **Documented values need the typed confirm.** `isDocumentedBirth` (time `exact`, or grade AA or A) without `confirm_replace` is `ADOPT_REPLACES_DOCUMENTED` (409); a wrong one is `CONFIRM_MISMATCH` (compared trimmed and case-insensitively against `shortId(entity.id)`, as the purge confirm). A birth that MRE graded C is not documented, so a second adoption needs no confirm.
5. **One transaction.** The `adopt` revision (holding `previous_birth`, or `null` when the person had none), the birth write through `patchEntity`, the case's `status: adopted` and the audit row commit together or not at all (a test makes the audit fail and finds no trace). Then, outside the transaction, the chart cache is cleared and the person's snapshots recomputed, the same two calls as `PATCH /api/entities/:id`.
6. **Undo** restores `previous_birth` from the newest `adopt` revision while the case is `adopted`, and sets it `open`. A previous birth is stored again through the same input path (`calendar: lunar` goes back as lunar input, so both calendars survive). Undo overwrites whatever the birth is at that moment, including a manual edit made after the adoption; it is an explicit act with its own confirm dialog (U7). No adoption, a case already reopened, or a revision that the cap dropped is `NOTHING_TO_UNDO`.
7. **`storedBirth` copies `reliability`** (an additive seam in `entities/birth.ts`); without it `BirthInput` accepted the grade and the store dropped it.
8. **Audit and logs.** `rectify.adopt` holds `{ window_ms, wrote_tz, wrote_location, replaced_documented }`; `rectify.adopt.undo` holds `{ had_previous_birth }`. No time, zone, place, name or source text.

## Consequences
- U7 shows the exact write, defaults the time with `defaultAdoptTime`, sends `confirm_replace` only after the typed confirm, and keeps `reliability` and `source` when the birth form is saved again.
- `api.ts` exports the value `AdoptUndoResult` but no type of that name (the other results have both); A2 uses `z.output<typeof AdoptUndoResult>`. See the status file.
