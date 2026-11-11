# MRE A1 status: adopt core and EntityBirth.reliability (MRE.5, 2026-11-12)

Brief A1 of `docs/handoffs/mre-contracts.md` section 10. Done: all deliverables and tests green.

## What exists
- `packages/core/src/domain/entity.ts`: `BirthReliability` (AA, A, B, C, DD, X, XX); optional `reliability` on
  `EntityBirth` and on `BirthInput`. Both stay `strictObject`.
- `packages/core/src/rectify/adopt/adopt.ts` (barrel `index.ts`): `adoptSource`, `defaultAdoptTime`,
  `isDocumentedBirth`, `roddenOf`, type `RoddenSource`.
- Tests: `rectify/adopt/adopt.test.ts` (roddenOf table, documented cases, adoptSource text, defaultAdoptTime
  including 1000 seeded windows); `domain/parity.test.ts` (grades parity with `schemas/entity.v1.json`, `Z`
  refused in both; BirthInput takes a grade, refuses `Z` and an unknown key).

## Decisions taken inside the brief
- `roddenOf`: biography maps to `B` (the schema's A.10 wording). Plan section 5 said "B or C"; `C` is the MRE grade.
- `adoptSource`: window written as `<start>-<end>` in epoch ms (the `TimeWindow.id` form). The support clause is
  left out when `support` is not given.
- `defaultAdoptTime`: the window is half-open `[start, end)`. A window of 5 minutes or more gives the 5-minute
  multiple nearest the middle that lies inside; a narrower window gives its middle, unrounded. Rounding is on UTC
  epoch, so a zone with a seconds-level (LMT) offset does not get a whole 5-minute local clock.
- `isDocumentedBirth`: `time_known` exact, or grade AA or A. A null birth is not documented.

## Numbers
- `vitest run src/rectify src/domain`: 143 tests pass (adopt and parity: 105 of them).
- `corepack pnpm --filter @seshatlas/core typecheck`, `corepack pnpm guard`, `corepack pnpm portability`: green.
- Biome clean on the five owned paths.

## Contract changes needed
- None. `rectify/types.ts` and `rectify/api.ts` are untouched.

## Known gap for other briefs
- `apps/server/src/entities/birth.ts` `storedBirth` builds the birth field by field, so until A2 adds the copy, a
  `reliability` sent to POST/PATCH `/api/entities` passes `BirthInput` and is dropped silently. A2 owns that seam.
- The `BirthDataField.svelte` round trip is U7.

## Deferred or not done
- No ADR (the brief names none).
- No owner questions.
