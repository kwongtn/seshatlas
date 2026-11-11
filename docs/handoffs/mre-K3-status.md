# MRE K3 status: angle kernel (MRE.0)

Date: 2026-11-12. Brief K3 of `docs/handoffs/mre-contracts.md` section 10; kernel decisions are recorded here, as [ADR-0102](../adr/0102-mre-kernels.md) asks of K3. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists

| Path | What |
|---|---|
| `packages/core/src/rectify/angles/angles.ts` (+ `index.ts`) | `gmstDeg`, `ascMc`, `signIntervals`, `moonSignIntervals` with the section 3 signatures, plus one constant `ASC_MAX_ABS_LAT` (66.5) |
| `angles/angles.test.ts` | 29 tests: sidereal time vs J2000 and its daily gain; ASC on the eastern horizon and MC on the upper meridian with astronomy-engine `Horizon` as oracle (300 seeded); the twelve signs partition a range **exactly** (asc and mc, 7 places incl. southern and 66.4 N; Moon over 120 days); sampling inside/outside on 1900-2030; every edge within +-1 s (`PARITY.root_found_tolerance_ms`); margins; independence of where the range starts; refusals |
| `apps/server/src/rectify/angles-swiss.test.ts` | vs Swiss `houses()` and `body`: 2,000 instants (1900-2030, |lat| <= 66.5), ASC worst 0.00028 deg, MC worst 0.000063 deg (bar 0.01); polar: `asc` null, MC still agrees; Swiss sign of ASC/MC inside our interval set (300); Moon: 642 ingress edges, worst gap to Swiss longitude 0.0007 deg; 300 instants of 1900-2030 |

## Decisions (K3 part of ADR-0102)

1. **Sidereal time is the apparent one** (`SiderealTime`, includes the equation of the equinoxes) and the obliquity is the true one (`e_tilt().tobl`): that is what Swiss uses. With mean values ASC drifted past 0.01 deg at 60 N.
2. **Edges are not bisected but Newton-solved on the sidereal time** from the closed-form inverse (ASC: `A cos t + B sin t = C`, the root the forward formula maps back; MC: `atan2`), then settled to the **first whole ms** at which the angle has reached the longitude. The result is independent of where the search began, and two signs sharing an edge share the instant, so a partition of a range is exact (tested). Better than the 500 ms bisect of the contract; the bar `PARITY.bisect_ms` holds with room.
3. **`marginDeg` is degrees of ecliptic longitude** added each side of the 30 degree sign (not minutes); 30 + 2*margin >= 360 returns the whole range.
4. **Polar:** inside the polar circle the ASC is not one-to-one with sidereal time; Swiss answers the closed form's point or its antipode (measured: 0 of 400 disagree up to 66.55 N, 2% at 66.6 N, 19% at 70 N, 49% at 89 N; where it agrees, within 0.0003 deg). So `ascMc(..).asc` is `null` above `ASC_MAX_ABS_LAT = 66.5` and `signIntervals` with `body: 'asc'` **throws `RangeError`** there. E1 must check the latitude (`Math.abs(lat) <= ASC_MAX_ABS_LAT`) and report the question unavailable, never prune with it. MC has no limit. Accuracy near the limit falls (0.003 deg at 66.5 N) because the ASC is steep there.
5. **Moon** uses `engineLongitude('moon')` of the astronomy-engine backend always (capability `ephemeris.astronomy`), not the registered backend; secant search from the mean motion.

## Numbers (Node 24, one machine, 20 years, one sign, one place)

`signIntervals` asc 48 ms (7,325 bands, 6.6 us/day), mc 34 ms, `moonSignIntervals` 28 ms (268 bands). Under the 100 ms checkpoint for one place and sign; E2 still chunks by the benchmark when it loops places x variants. R3's `angle_solve_us` comes from its own benchmark.

## Contract changes needed

None to `types.ts` or `api.ts`. Wording only: section 3 says `gmstDeg` is GMST; it is the apparent time (decision 1). Section 3 `signIntervals` should say it throws for `asc` above `ASC_MAX_ABS_LAT` (decision 4).

## Deferred / not checked

- Browser engines run these files only in B1's battery (no `node:`, no clock, no `Intl` here); Moon `engineLongitude` is the one import outside `rectify/` (`providers/ephemeris-astronomy.ts`).
- Southern polar latitudes behave like northern ones in the scratch run (-70) but only the 66.5 limit is tested on both sides.
- ASC/MC are geocentric ecliptic-of-date points on the ecliptic (no latitude of the point), like Swiss.
