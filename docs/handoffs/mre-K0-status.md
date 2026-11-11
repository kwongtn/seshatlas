# MRE K0 status: intervals and sun windows (MRE.0)

Date: 2026-11-12. Brief K0 of `docs/handoffs/mre-contracts.md` section 10. Decisions: [ADR-0102](../adr/0102-mre-kernels.md). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists

| Path | What |
|---|---|
| `packages/core/src/rectify/interval/algebra.ts` (+ `index.ts`) | `normalize union intersect subtract complement widen measure contains`, exactly the section 3 signatures. Normal form in and out; `widen` throws `RangeError` on a negative or non-finite width and rounds up to whole ms |
| `packages/core/src/rectify/sun/sun.ts` (+ `index.ts`) | `sunriseSunset` (SearchRiseSet, `polar` when neither event occurs in the 24 h), `sunStateIntervals` (SearchAltitude crossings; `dark`, `light`, `dawn_or_dusk`; margin; clipped to the range; 400-day search chunks so a polar night is crossed) |
| `interval/algebra.test.ts` | 300 seeded cases (`mulberry32`) against a point-by-point model: every result passes `IntervalSet`, all five operations, idempotence, commutativity, De Morgan inside a universe, measure additivity; plus fixed edge cases |
| `sun/sun.test.ts` | `sunriseSunset` equal to `SearchRiseSet` at 51.5 N, 3 N, 33 S, 60 N on seeded days, a published London value (within 3 min), polar day/night at 70 N (both hemispheres); `sunStateIntervals` against sampled altitude at the same four places and three states (more than 700 samples each), other thresholds, partition, a leap year, margin, +-1 s edges, 70 N and 78 N winter, a five month polar night at 80 N |

## Numbers (Node 24, one machine, one run)

- `sunStateIntervals`: about 0.2 ms per day per threshold. 20 years at 51.5 N: `light` 1.5 s, `dark` 1.7 s, `dawn_or_dusk` 2.9 s. The plan's 75 us per day is `SearchRiseSet` for rise plus set only. R3's `sun_day_us` should come from its own benchmark and count two thresholds for `dawn_or_dusk`.
- Tests: interval 305 (6 s), sun 26 (0.3 s). `corepack pnpm --filter @seshatlas/core typecheck`, Biome on both folders, `corepack pnpm guard` and `portability` are green.

## For other briefs

- E2b: a call over a long range exceeds the 100 ms checkpoint. Chunk by dates with `marginMin: 0`, union, then `widen` once (a margin inside a chunk cannot see a state just outside it). Both barrels are already exported from `rectify/index.ts`.
- E1 (`sun_state` predicate): pass `dark_below_deg`/`light_above_deg` from the spec and the margin in minutes from `resolveMargin`; a case with no place must not call it (no latitude).
- Sample altitude convention for any cross-check: Sun's centre, no refraction (`Equator(.., true, true)` then `Horizon(.., ra, dec)` with no refraction argument).

## Contract changes needed

None to `types.ts` or `api.ts`. One wording fix for `mre-contracts.md` section 2.1: the K0 row says "interval algebra and `variantKey`"; `variantKey` belongs to E2a (section 3, brief E2a) and K0 does not export it.

## Deferred / not checked

- The browser engines (Chromium, Firefox, WebKit) run these files only in B1's battery. Nothing here is Node-specific by construction (no `node:`, no clock).
- Tangency at a threshold (documented limit of `SearchAltitude`): not tested to the second, see ADR-0102 risks.
