# M8.5 L0 status: spike and budgets (interpolation, sweph cost, per-frame cost, A1-A6)

Date: 2026-11-10. Slice L0 of `docs/ideas/m8-5-learners-section.md` (sections 6, 11, 12, 13). Decisions and verdicts: [ADR-0089](../adr/0089-learners-spike-and-budgets.md).
Nothing is visible to users. SPEC.md, README.md, `docs/IMPLEMENTATION.md`, M7 and M8 code, the 八字 and 紫微 providers, `packages/packs` were not touched. The M7 amendments
A1-A10 are not adopted (decision 28/29), so everything was measured against M7 as built.

## What was built (3 commits)

| Path | What |
|---|---|
| `packages/core/src/learn/interpolate.ts` (+ `index.ts`, exported from `packages/core/src/index.ts`) | Pure and isomorphic: `unwrapAngles`, `wrap360`, `makeAngleSeries` (cubic Hermite with node speeds, or Catmull-Rom without), `sampleAngleSeries` (value, speed, retrograde flag, typed refusals), `findBreaks` (tag change and third-difference limit), `HOUSE_CURVE_LIMIT = 0.01`. No `node:`, no clock, no randomness (P1 guard green), `sideEffects` still false |
| `packages/core/src/learn/interpolate.test.ts` | 21 tests: exact equality at node instants (to the last bit, also for wrapped nodes), a quadratic reproduced exactly (Hermite and Catmull-Rom, interior and ends, non-uniform grid), wrap crossing both ways, a station (speed changes sign, flag follows), breaks (refused with `from`/`to`, nodes on both sides exact, one-node runs, Hermite breaks, `findBreaks` on tags and on a jump), bad input (every typed refusal, outside the window, non-finite instant, no shared arrays) |
| `apps/server/src/learn/interpolate-budget.test.ts` | 19 tests, about 3 s, real Swiss backend with the bundled data files: the error-budget test of plan section 12 (every case of plan 6.2, 500 golden-ratio instants plus every segment middle, budgets 0.001 and 0.002, breaks asserted at the polar fallback and at the 1800 mode change, exact equality at node instants), plus the longitude-as-time-shift check, the latitude-axis window, the polar-circle break on a latitude axis, and the pipeline check (a window served as an `EphemerisBackend` through `westernFacts`). `LEARN_BUDGET_REPORT=1` prints the measured errors |
| `docs/adr/0089-learners-spike-and-budgets.md`, this file | Decisions and numbers |

No dependency was added. No repo file holds measuring code other than the budget test: the sweph benchmark, the Chromium harness (a small Vite page that mounts the real `ChartWheel`
from `apps/web`, a Playwright script using the repo's `e2e/node_modules` Chromium) and the label-stability script were throwaway scripts in the session scratchpad, not committed.

## Interpolation error per case (degrees; worst of 500 golden-ratio instants and every segment middle)

| Case | Step | Worst | Budget | Refused |
|---|---|---|---|---|
| Moon, 30 days, 0/360 crossing | 6 h | 1.8e-6 | 0.001 | 0 |
| Moon near perigee (15.35 deg/day) | 6 h | 1.5e-6 | 0.001 | 0 |
| Mercury through the 2025-03-15 station | 1 day | 6.1e-6 | 0.001 | 0 |
| True node / mean node | 6 h | 1.3e-5 / 1.8e-9 | 0.001 | 0 |
| True Lilith / mean Lilith | 6 h | 7.6e-5 / 1.9e-8 | 0.001 | 0 |
| Sun through 0 Aries | 1 day | 5.4e-8 | 0.001 | 0 |
| Mercury, Venus, Mars, Saturn, Neptune, Pluto, one year | 1 day | 2.4e-5, 9.8e-7, 1.5e-7, 9.6e-8, 1.3e-6, 8.2e-8 | 0.001 | 0 |
| Jupiter, Uranus, one year (solar conjunction, light deflection) | 1 day | 4.3e-4, 1.8e-4 | 0.001 | 0 |
| Moon across 1800-01-01 (mode change = break) | 6 h | 2.4e-6 | 0.001 | 32 of 516 samples, all inside the one broken segment |
| London 51.5 N | 4 min | 6.8e-5 | 0.002 | 0 |
| Reykjavik 64.1 N | 2 min | 5.3e-4 | 0.002 | 1.1% |
| Reykjavik 64.1 N at the plan's 4 min, curvature rule off | 4 min | **7.8e-3** (fails; asserted in the test) | 0.002 | n/a |
| Wellington 41.3 S | 4 min | 4.6e-5 | 0.002 | 0 |
| Kuala Lumpur 3.1 N (only the Vertex flips and is refused) | 4 min | 8.4e-6 | 0.002 | 0.2% |
| 67 N polar fallback (Porphyry; the Ascendant jumps by more than 90 degrees) | 1 min | 4.5e-4 | 0.002 | 2.3% |
| Longitude slider as a time shift (London, 37,005 values) | 4 min | 9.4e-5 | 0.002 | 0 |
| Latitude slider as a window along latitude (60 S to 60 N, 3 instants) | 0.5 deg | 3.1e-4 | 0.002 | 0.24% |

Other measured facts behind the tiers: True Lilith at 24 h is 1.07e-3 (over the budget); Jupiter at 7-day nodes is 9.2e-4; a three-year scan of all planets at 1 day found the worst at Jupiter
3.9e-4, Uranus 3.4e-4, Mercury 6.4e-5; the data-file edge is JD 2378496.4998 (1799-12-31 23:59:41 UT); the polar fallback on a latitude axis switches between 66.4 and 66.8 degrees;
`HOUSE_CURVE_LIMIT` was calibrated on 1.19 million segments (every kept segment within 0.00055). The budgets were not loosened anywhere; the step tier (and the curvature rule) changed.

Two things to know when building on this: a payload from `westernFacts` rounds every longitude to 0.01 degrees (10 times the budget), so a degrees-minutes-seconds readout must come from
`sampleAngleSeries`; and along a **date** axis the angles must not be interpolated (they turn 361 degrees a day; a one-day grid is aliased, the probe returned errors of 180 degrees), so
the server sends the angles for each whole day and the client snaps.

## sweph cost on this machine (Apple M5, 10 cores, Node 24.22.1; the machine was shared, load average 2 to 20, so two bands are given)

| Operation | Quiet | Loaded (3 repeats, median) |
|---|---|---|
| One body call, p50 / p95 | 3.3 / 3.8 us | 5.0 / 8.7 us (True node, True Lilith 6.9 us p50, mean node 3.9, Chiron 6.3) |
| One houses call, Placidus 51.5 N, p50 / p95 | 5.4 / 5.7 us | 7.7 / 12.6 us (Koch, Whole Sign, Topocentric 5.2-5.5) |
| 26 h live window (12 bodies, houses at 4 min), 424 calls | 2.3 ms | 3.3 ms (p95 5.1) |
| A day, 12 bodies + houses at 4 / 2 / 1 min (394 / 754 / 1,474 calls) | 2.1 / 5.0 / 5.6 ms | 4.0 / 7.7 / 9.1 ms (p95 up to 13) |
| A month of bodies (642 calls) | 2.5 ms | 3.3 ms (p95 6.5) |
| A year of bodies, 6 h fast tier (7,677 calls) | 34 ms | 60 ms (p95 67-82) |
| A month with houses at 4 min (11,443 calls, not a planned window) | 63 ms | 100 ms (p95 124-232) |
| 20,000 body calls, one block / sliced by 500 calls | 65 ms / event-loop lag 2.3 ms | 140-155 ms / lag 6-7 ms |
| 20,000 houses calls, one block | 96 ms | 176-183 ms |
| `JSON.stringify` of 60,000 numbers | 1.7 ms (rounded to 1e-6), 2.4 ms (full precision) | |

Rule and outcome: a worker thread is needed if the largest window the caps allow blocks the loop for more than 50 ms at p95. Unbounded, a 20,000-call window fails the rule (65 to 155 ms). **Decision: no worker
thread in v1**; cap a request at 6,000 Swiss calls (20 to about 48 ms), at most 60,000 numbers, slice the loop by 500 calls with `await setImmediate`, a year of bodies at the 12 hour fast tier, house windows
of at most 36 hours. `sweph` does load and run in a `worker_threads` Worker (checked: 20,000 calls off-thread, main loop lag 0.7 ms, about 19 ms start-up), so a worker is an exit, not a surprise.

## Per-frame cost of the Western wheel as built (Chromium headless, production build of the real `ChartWheel`, 403 scene nodes, 703 SVG elements)

Each frame replaces the payload (interpolate 13 bodies and 15 house series, `westernFacts` through the window backend, `buildWesternScene`, Svelte keyed update, `flushSync`) on a
`requestAnimationFrame`; scene time moves 6 minutes per frame. Three fresh page loads per scenario (six for S3), 240 frames each, median of the per-load numbers.

| | 1x p50 / p95 script ms | 4x CPU throttle (CDP) p50 / p95 / max | Frames over 33 / 50 ms at 4x |
|---|---|---|---|
| S1 one body (Moon) moves, 105 attribute writes | 2.7 / 3.3 | 10.5 / 13.3 / 18.4 | 0 / 0 of 240 |
| S2 the Ascendant moves, 613 attribute writes | 3.6 / 4.1 | 13.0 / 17.0 / 24.7 | 1 to 6 / 0 |
| S3 whole lab frame (everything moves), 622 attribute writes | 3.6 / 4.2 | 12.1 / 16.5 / 26.0 | 0 to 5 / 0 (one frame of 50.1 ms in one of six loads) |
| B bare `SceneSvg`, same frame | 3.2 / 4.0 | 8.4 / 11.5 | 0 / 0 |
| `SceneSvg` with 48 `<title>` / stripped (scene built outside the flush) | 3.4 / 3.3 | 8.2 / 8.9 | 0 / 0 |

Median rAF rate stays 59.9 fps in every scenario, also at 4x. Parts per frame at 1x (4x): interpolation 0.001 ms; `westernFacts` 0.03 ms (0.14); `buildWesternScene` 0.96 ms (3.9);
Svelte update about 2.5 ms (8); style 0.3 ms, layout 0.2 ms (1.0, 0.8). Label stability (`layoutBodies`, ten bodies inside 20 degrees, 120 one-minute steps): 0 to 6 label jumps in two hours (mean 0.93
over 400 starts of the Moon), every one a 7.5-degree swap of two labels at a crossing; a day scrubbed at 6 minutes a frame: about 10 swaps (up to 20); no back-and-forth flicker.

**Against the plan:** the target "well under 4 ms of script per frame at about 300 nodes" is met only just (3.6 ms median, 4.2 ms p95 at 403 nodes); the acceptance bar of plan 12 (median at least 50 fps, no frame over
50 ms at 4x) is met as built with no margin (one frame of 50.1 ms in one of six loads at 4x; the bare path was clean in all three), the median frame using 73% of the frame at 4x.

## A1-A6 in one table (details and lab-side costs in the ADR)

| # | Verdict | Numbers | Amendment | Lab-side if not adopted |
|---|---|---|---|---|
| A1 reference (ghost) layer | **Needed** (the ghost is a MUST; not a speed question) | builds once (0.96 ms), nothing per frame; `ChartWheel` takes no extra layer | 2 days | +2.5 to 3.5 days (copy of the wheel glue or an overlay) |
| A2 numeric nodes + rotate group | Not needed | 510 extra attribute writes cost 0.8 ms (1x) / 2.5 ms (4x) | 4-5 days | none |
| A3 `diffScenes` | Not needed | key diff 0.05 to 0.28 ms; the sentence comes from the payload | 1 day | 0.5 day |
| A4 payload from samples | Not needed | `westernFacts` over a window backend: 0.03 ms, proved by test | 1.5-2 days | 1 day (40 lines) |
| A5 stable label layout | Nice to have | 0.93 swaps per 2 h (worst 6); about 10 per scrubbed day | 1.5 days | none possible |
| A6 frame mode | Title/desc part not needed; skipping the overlay while scrubbing is nice to have | titles: no gain; overlay and furniture 0.4 ms (1x), 4 ms (4x) | 0.5-1 day | 0.5 day |

If none is adopted, L5 and L6 add about **4.5 to 5.5 days** lab-side: the window backend adapter and `westernFacts` per frame (1), the ghost (2.5-3.5), the key and payload diff (0.5),
the scrub frame with an `aria-hidden` wrapper and a bare `SceneSvg` (0.5), plus one rAF loop and the settle request (inside L5's own estimate).

## Not verified

- No phone and no browser other than Chromium (headless shell: no GPU raster, paint cost only as main-thread task share). WebKit and Firefox untouched. No screen reader.
- The 4x throttle is CDP's simulation, not a real slow device; the two runs scale differently (the ChartWheel path 3.4 times, the bare path 2.6 times), so treat the 4x numbers as indicative.
- Timings are a shared machine with a factor 2 swing between runs; a slow ARM board was not tried (the cap and the slices are sized for it by estimate).
- Ceres, Pallas, Juno, Vesta windows (same tier assumed). Sidereal windows. Dates outside 1800-2399 other than the one edge. A real network round trip. Windows longer than a year.
- The wheel measurement uses a window around 2025-03-01 in London with default options plus Chiron and True Lilith; the minor aspects layer and the transit ring were on their defaults (aspect set unchanged between frames).
- Label jumps were counted with the pure `layoutBodies` on synthetic stelliums, not by watching a screen.

## Open questions

1. **A1-A6**: the owner decides (A1 recommended; the overlay skip of A6 if cheap; A2, A3, A4 not worth their days).
2. **L1 response shape**: the window response should carry the `used` and `mode` tags per node and let the client call `findBreaks` with `HOUSE_CURVE_LIMIT`, or send break flags; either works with the core module. The plan (6.2) names a 4-minute step, a 60,000-number cap and a "polar threshold"; the measured replacements are in the ADR (latitude bands, 6,000 calls, curvature limit). `docs/ideas/m8-5-learners-section.md` was not edited.
3. **Exact tick**: the plan's settle request returns a payload-rounded value (0.01 degrees) if it goes through `westernFacts`; a readout in minutes and seconds needs the raw backend numbers. L1 should return them unrounded for the exact tick.
