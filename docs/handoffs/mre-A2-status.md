# MRE A2 status: Adopt server (MRE.5, 2026-11-12)

Brief A2 of `docs/handoffs/mre-contracts.md` section 10. Done: all deliverables and tests green. ADR: `docs/adr/0108-mre-adopt.md`.

## What exists
- `apps/server/src/rectify/adopt.ts`: replaces S1's stub whole. `POST .../adopt` and `POST .../adopt/undo` (one transaction each: revision, birth, case status, audit).
- `apps/server/src/entities/birth.ts`: `storedBirth` copies `reliability` (additive hunk, one line).
- Tests: `rectify/adopt.test.ts` (13: write, ticks, charts refreshed, window edges, typed confirm, AA/A/C grades, NO_ENTITY, trashed person, unknown place, atomicity, audit/log content, undo solar and lunar and null, newest-first, other user and trashed case); `entities/birth.test.ts` (reliability kept or absent).

## Checked
Biome on my five paths, server `tsc` (no error in my files), `vitest run src/rectify/adopt.test.ts src/entities/birth.test.ts src/rectify/routes.test.ts`, `corepack pnpm guard`, `corepack pnpm portability`. Full `corepack pnpm check` not run: other briefs have unfinished hunks in the tree (pack.ts, purge.ts, case-trash.ts, ...).

## Decisions inside the brief (details in the ADR)
- The window is `[start, end)`; the server checks only the body (derived windows are not stored).
- `ADOPT_REPLACES_DOCUMENTED` when `confirm_replace` is absent, `CONFIRM_MISMATCH` when wrong.
- Undo needs `status: adopted` and an `adopt` revision with `previous_birth`; it overwrites later manual edits of the birth (explicit act).
- A revision of reason `adopt` is written with the case as it was before the status change.

## Contract changes needed
Nothing blocks. One cosmetic addition to the frozen `packages/core/src/rectify/api.ts`, after the `AdoptUndoResult` const (the other results have it):
```ts
export type AdoptUndoResult = z.infer<typeof AdoptUndoResult>;
```
A2 works without it (`z.output<typeof AdoptUndoResult>`).

## For other briefs
- U7: send `confirm_replace` (the entity's `shortId`) only after the typed confirm; `place_id` is a `settings.places[].id` and is required when `write_tz` or `write_location` is true; the response `birth` is the stored form.
- D3 (mirror): `previous_birth` lives in `adopt` revision snapshots as an `EntityBirth` or null.

## Open questions
None.
