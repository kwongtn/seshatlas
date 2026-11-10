# ADR-0089: The learners' section spike (M8.5 L0): interpolation, step tiers, caps, per-frame budget, and the verdict on the M7 amendments A1-A6

Status: accepted, 2026-11-10. Slice L0 of `docs/ideas/m8-5-learners-section.md` (sections 6.1 to 6.5, 11, 12, 13). It proves the window route and measures it. Nothing is
visible to users. SPEC.md and README.md were not touched. M7 and M8 code was only read; the owner has NOT adopted the M7 amendments A1-A10 (decision 28/29), so
everything here is measured against M7 **as built**. Numbers: Apple M5 (10 cores), Node 24.22.1, Chromium from the repo's Playwright (headless), a machine shared with other
agents, so every timing is a range and was repeated (status file: `docs/handoffs/m85-l0-status.md`). Nothing here draws, shuffles, picks or interprets (P1, P2).

## Decisions

### 1. The window route is sound: Swiss nodes, interpolated in the browser, inside the error budget

`packages/core/src/learn/interpolate.ts` (pure, isomorphic, exported from `@seshatlas/core`; no `node:` import, no clock, no randomness, `sideEffects` stays false):

| Piece | Rule |
|---|---|
| Angles | `unwrapAngles` makes a series continuous across 0/360; the answer is wrapped again (`wrap360`). A node instant returns the node's own value, exactly (to the last bit). Steps between neighbouring nodes must be below 180 degrees (the tiers keep them far below) |
| Bodies | **Cubic Hermite spline** through the nodes with the speed Swiss gives for each node. The speed of the answer is the derivative of the curve, so `retrograde` (= speed below 0) is right at any instant, also through a station |
| Asc, MC, Vertex, 12 cusps | **Catmull-Rom** (a Hermite spline whose tangents are a three-point slope of the neighbouring nodes; one-sided at the ends of a run). No speeds are needed in the response |
| Break | A segment the curve must not cross: `sampleAngleSeries` answers `{ok:false, reason:'break', from, to}` there, never a guess. `findBreaks` flags (1) a changed tag (the house system actually used; the data mode) and (2) **a third difference of the node values above `HOUSE_CURVE_LIMIT = 0.01` degrees** around the segment (also the segment before and after). Rule (2) covers the Ascendant that jumps inside the polar circle, the Vertex that flips near the equator and cusps that race near the polar circle, whatever the cause |
| Input | `makeAngleSeries` returns a typed refusal (`too_few_nodes`, `length_mismatch`, `not_finite`, `not_increasing`) and keeps no reference to the caller's arrays; a sample outside the window or at a non-finite instant is refused |

`HOUSE_CURVE_LIMIT` was calibrated, not guessed: 1.19 million segments (21 latitudes from 85 N to 67.5 S, three dates, steps of 1, 2 and 4 minutes, all 15 series). Every
segment kept at 0.01 was within 0.00055 degrees of a direct Swiss call (the budget is 0.002); at 0.02 one case reached 0.0007, at 0.05 0.00095; without the rule the Ascendant at 66 N with 4 minute nodes
misses the budget by two orders of magnitude (0.42 degrees).

**Error budget, enforced** by `apps/server/src/learn/interpolate-budget.test.ts` (real Swiss backend with the bundled data files, the same core functions the browser runs, 500 instants
from a golden-ratio sequence written in the test plus the middle of every segment, compared with direct `backend.body` / `backend.houses`; budgets 0.001 degrees for bodies,
0.002 for Asc, MC, Vertex and cusps; a segment refused as a break is counted, not compared, and each case also bounds how much may be refused):

| Case (plan 6.2) | Step | Worst error (degrees) | Refused |
|---|---|---|---|
| Moon, 30 days, crosses 0/360 | 6 h | 1.8e-6 | 0 |
| Moon near perigee (15.35 deg/day), 3 days | 6 h | 1.5e-6 | 0 |
| Mercury through its 2025-03-15 station, 20 days (flag agrees with the backend speed sign wherever the speed is above 0.002 deg/day) | 1 day | 6.1e-6 | 0 |
| True node / mean node, 30 days | 6 h | 1.3e-5 / 1.8e-9 | 0 |
| True Lilith (osculating, the worst fast body) / mean Lilith, 30 days | 6 h | **7.6e-5** / 1.9e-8 | 0 |
| Sun through 0 Aries, 10 days | 1 day | 5.4e-8 | 0 |
| Mercury, Venus, Mars, Saturn, Neptune, Pluto, one year | 1 day | 2.4e-5, 9.8e-7, 1.5e-7, 9.6e-8, 1.3e-6, 8.2e-8 | 0 |
| **Jupiter**, **Uranus**, one year (solar conjunction: Swiss applies the Sun's light deflection, a sharp feature a day wide) | 1 day | **4.3e-4**, **1.8e-4** | 0 |
| Moon across 1800-01-01 (Moshier before JD 2378496.4998, the Swiss files after): the **mode change is a break** | 6 h | 2.4e-6 each side | 32 of 516 samples (the one broken segment) |
| London 51.5 N, one day | 4 min | 6.8e-5 | 0 |
| **Reykjavik 64.1 N**, one day | **2 min** | 5.3e-4 | 1.1% |
| Wellington 41.3 S, one day | 4 min | 4.6e-5 | 0 |
| Kuala Lumpur 3.1 N, one day (the Vertex flips near the equator: only the Vertex is refused) | 4 min | 8.4e-6 | 0.2% |
| **67 N polar fallback** (Porphyry throughout, the Ascendant jumps by more than 90 degrees, breaks asserted) | **1 min** | 4.5e-4 | 2.3% |
| Longitude slider as a time shift of the same window (London, 37,005 values, shifts of -60 to +120 degrees) | 4 min | 9.4e-5 | 0 |
| Latitude slider as a window along latitude (60 S to 60 N, 0.5 degree nodes, three instants) | 0.5 deg | 3.1e-4 | 0.24% |

Three results changed the plan:

1. **The plan's 4-minute step is not enough at high latitude.** Reykjavik at 4 minutes without refusal misses the budget by a factor of four (Ascendant 7.8e-3; the test asserts it). Hence the
   latitude bands in decision 2 and the curvature rule.
2. **Jupiter and Uranus are the worst bodies, not True Lilith**, and for a physical reason. At 7-day nodes Jupiter reaches 9.2e-4, almost the budget. One day is right for every planet.
3. **The longitude slider needs no window of its own.** The houses depend on the longitude only through the sidereal time, so a longitude change is a time shift of the same window
   (`jd + d / 360.98564736629`). The latitude slider can be served by a small window along latitude. Along a **date** axis the angles must not be interpolated: Asc, MC and cusps turn
   361 degrees a day, so one-day nodes are aliased; the server sends the angles for each whole day at the chosen clock time and the client snaps to them (a year is 366 houses calls).

The whole pipeline is proved too: a window served as an `EphemerisBackend` (the lab sets it with `setEphemerisBackend`) makes `westernFacts` produce the same payload as the Swiss
backend, 775 values at 25 instants, same names and signs, almost all the same rounded number. Note: **a payload rounds every longitude to 0.01 degrees**, which is 10 times coarser than the budget. The
picture is fine with that (0.03 px on the wheel), but a readout in degrees, minutes and seconds must take its numbers from `sampleAngleSeries`, not from the payload.

### 2. Step tiers

| Series | Step | Notes |
|---|---|---|
| Moon, true node, mean node, true Lilith, mean Lilith | **6 hours** up to 31 days; **12 hours** up to a year (Moon 8.7e-6, True Lilith 1.0e-4 measured at 12 h) | True Lilith at 24 h is 1.07e-3, over the budget: never coarser than 12 h |
| Sun, Mercury to Pluto, Chiron (bundled files) | **1 day** up to a year | Ceres, Pallas, Juno, Vesta follow the same tier but were not measured on their own |
| Asc, MC, Vertex, cusps, time axis | **4 min** for `|lat|` up to 60, **2 min** from 60 to 66, **1 min** above 66; windows up to 36 hours | A 26 hour live window is 391, 781 or 1,561 nodes of 15 series |
| Asc, MC, Vertex, cusps, latitude axis | 0.5 degree, 60 S to 60 N | One window per instant |
| Asc, MC, Vertex, cusps, date axis | one node per whole day, **no interpolation** | |

The curvature rule makes the budget hold at any step; the tier only decides how much is refused. Share of segments refused over 1.5 days: London 0 at any step; 60 N 1.1% at 4 minutes, 0 at 2;
Reykjavik 3.0% at 4 minutes, 1.5% at 2, 0 at 1; 66 N 2.3% / 1.4% / 0.8%; 67 N (Porphyry, the Ascendant jumps) 7.9% / 5.5% / 3.0%.
A refused range is shown as such, and the 250 ms settle request (plan 6.2) gives exact numbers for the instant the learner stops on.

### 3. Caps, and no worker thread in v1

Rule (stated before measuring): **a worker thread is needed if the largest window the caps allow holds the event loop for more than 50 ms at p95.**

| Cost of sweph on this machine (many repeats, other agents running) | Value |
|---|---|
| One body call | p50 3.3 us (quiet) to 5.3 us (loaded); p95 3.8 to 9 us; True node and True Lilith about 1.4 times more, mean node and mean Lilith less |
| One houses call | p50 5.4 to 8.3 us; p95 6 to 13 us (Koch, Whole Sign, Topocentric about 5 us) |
| Live window, 26 h (12 bodies, houses at 4 min) | 424 calls, 2.3 to 3.7 ms |
| A day, houses at 2 min (64 N) / at 1 min (67 N) | 754 calls, 5 to 8 ms / 1,474 calls, 6 to 9 ms (p95 up to 14 ms) |
| A month of bodies | 642 calls, 2.5 to 3.8 ms |
| A year of bodies, 6 h fast tier | 7,677 calls, 34 to 62 ms (p95 up to 82 ms) |
| A year of bodies, 12 h fast tier | about 5,500 calls, about 23 to 45 ms (computed from the per-call cost, not run) |
| A month with houses at 4 min (not a planned window) | 11,443 calls, 63 to 110 ms |
| The 20,000-call worst case | 65 ms (quiet) to 140-155 ms (loaded), bodies; 96 to 183 ms, houses |
| `JSON.stringify` of 60,000 numbers | 1.7 ms rounded to 1e-6 degrees (650 KB), 2.4 ms full precision (1.1 MB) |

Decision: **no worker thread in v1.** The caps make the rule come out "no":

- at most **6,000 Swiss calls per request** (bodies plus house nodes), which is 20 ms (quiet) to 48 ms (p95, loaded; computed from the per-call cost), and at most 60,000 numbers in the response (round longitudes to 1e-6 degrees: 5e-7 of error);
- the loop runs in **slices of 500 calls with `await setImmediate` between them**: the 20,000-call test then costs the same total time but the event loop never waits more than 2.3 ms
  (quiet) to 6-7 ms (loaded) (one 1,000-call slice: 5.6 to 18 ms). This keeps a slow host (a small ARM board) responsive without a second thread;
- a year of bodies uses the 12 hour fast tier; houses windows are at most 36 hours; a request that would exceed the cap is refused with a typed error, not trimmed.

If a later feature needs more than the cap: `sweph` **does load and run in a `worker_threads` Worker** (tried: 20,000 calls off-thread, main loop lag 0.7 ms, about 19 ms start-up), so
the exit exists. It was not built.

### 4. Per-frame budget, measured on the Western wheel as built

A throwaway page (outside the repo) mounts the real `ChartWheel` (the production build, `SceneFigure`, the interactive overlay, the chips) and replaces its payload on every
`requestAnimationFrame`: sample 13 bodies and 15 house series, `westernFacts` through the window backend, `buildWesternScene`, Svelte's keyed update, `flushSync`.
403 scene nodes, 703 SVG elements (102 hit areas, 48 `<title>`), 14 bodies, 32 aspects. Scene time moves 6 minutes per frame (a day in 4 seconds). Three fresh page loads per scenario (six for S3), 240 frames each, median of the per-load numbers:

| Scenario | Script per frame, 1x p50 / p95 | 4x CPU throttle p50 / p95 / max | rAF, 4x |
|---|---|---|---|
| S1 one body moves (the Moon; 105 attribute writes) | 2.7 / 3.3 ms | 10.5 / 13.3 / 18.4 ms | 59.9 fps median, none over 33 ms |
| S2 the Ascendant moves (everything is re-aimed, house 1 stays at 9 o'clock; 613 attribute writes) | 3.6 / 4.1 ms | 13.0 / 17.0 / 24.7 ms | 59.9 fps median, 1 to 6 of 240 at 33 ms, none over 50 ms |
| S3 the whole lab frame (all bodies and houses move; 622 attribute writes) | 3.6 / 4.2 ms | 12.1 / 16.5 / 26.0 ms | 59.9 fps median, 0 to 5 of 240 at 33 ms; over six loads one frame of 50.1 ms (three frame intervals) |
| B the same frame drawn by a bare `SceneSvg` (scene derived inside, no overlay, no chips, no legend) | 3.2 / 4.0 ms | 8.4 / 11.5 ms | steady 60 fps |

The pieces, per frame at 1x (4x in brackets): interpolation of all series 0.001 ms; `westernFacts` through the window backend 0.03 ms (0.14); `buildWesternScene` 0.96 ms (3.9);
the Svelte update 2.5 ms (8); style 0.3 ms and layout 0.2 ms (1.0 and 0.8). **The plan's target ("well under 4 ms of script per frame at about 300 nodes") is met only just:
3.6 ms median and 4.2 ms p95 at 403 nodes.** The acceptance bar of plan 12 (median at least 50 fps and no frame over 50 ms at 4x) is met as built, with no margin: median 59.9 fps in every load, but in one of six loads at 4x a single frame took 50.1 ms; the bare `SceneSvg` path was clean in all three. At 4x the median frame uses 73% of
a 60 fps budget, so there is little room for more per frame work (trails, ghost, a second wheel).

### 5. Verdict on the M7 amendments A1-A6 (the owner decides; these are measurements, not edits)

| # | Verdict | The numbers behind it | Amendment | If not adopted, lab-side |
|---|---|---|---|---|
| **A1** reference (ghost) layer | **Needed**, in some form: the ghost is a MUST of the plan, and it is not a speed question | Building a scene costs 0.96 ms once; the ghost scene is built once, so nothing per frame. `ChartWheel` builds its own scene from a payload and takes no extra layer; the existing transit ring draws a second set of bodies in the live frame, but with transit words | about **2 days** (a `reference` option of the builder with `ghost` tone and prefixed keys, a pass-through prop on `ChartWheel`, goldens) | +2.5 to 3.5 days: build the lab wheel on `SceneFigure` with a copy of the `ChartWheel` glue (about 350 lines of marks, chips, legend) and add a ghost layer to the plain scene object, or draw an overlay SVG on top of the figure |
| **A2** numeric nodes + rotate group | **Not needed** | 510 more attribute writes (S2 against S1) cost 0.8 ms at 1x, about 2.5 ms at 4x, about 1.6 us each. The wheel meets the bar without it. A rotate group would save at most that | 4 to 5 days (every builder, both serialisers, `SceneSvg`, all goldens) | nothing |
| **A3** `diffScenes` | **Not needed** | A scene diff over the keys costs 0.05 ms (compare fields) to 0.28 ms (compare JSON) at 1x. The "what changed" sentence should come from the payload anyway (sign, house, aspect set) | about 1 day | about 0.5 day: a key diff plus a payload diff, no new dependency |
| **A4** payload assembled from samples | **Not needed** | `westernFacts` over a window-backed `EphemerisBackend` returns the full real payload in 0.03 ms (0.14 at 4x); proved by test, 775 values at 25 instants | 1.5 to 2 days | about 1 day: a 40 line backend over the series (the test file contains a working one), set and restored around the call; the `birth.datetime` is the scene time |
| **A5** stable label layout | **Nice to have** | Ten bodies inside 20 degrees, 120 one-minute steps: 0 to 6 label jumps in two hours (0.93 on average over 400 starts of the Moon), all of them 7.5-degree swaps of two labels at a crossing, none are back-and-forth flicker. A day scrubbed at 6 minutes a frame: about 10 swaps (up to 20) | about 1.5 days (hysteresis or a tween changes `layoutBodies` output, so the goldens move) | nothing is possible without numeric nodes (A2); accept the swaps |
| **A6** frame mode | **Title and description half: not needed.** The half that helps is skipping the interactive overlay while scrubbing: **nice to have** | 48 `<title>` elements: stripping them saves nothing (1x: 3.4 ms with, 3.3 stripped; 4x: 8.2 with, 8.9 stripped, the stripping pass costs more than it saves). The overlay, chips and legend of `ChartWheel`: 3.6 against 3.2 ms bare at 1x, **12.4 against 8.4 ms at 4x** | 0.5 to 1 day | 0.5 day: wrap the figure in an `aria-hidden`/`inert` container while a control is held, and draw the scrub frames with a bare `SceneSvg` (8 lines, used in the measurement), `ChartWheel` again on settle |

**If the owner adopts none**, L5 and L6 must add lab-side: the window backend adapter and the `westernFacts` call per frame (1 day); the ghost, either a copied wheel glue or an overlay
(2.5 to 3.5 days); a key and payload diff for the "what changed" strip (0.5 day); the scrub frame, an `aria-hidden` wrapper and a bare `SceneSvg` (0.5 day); one `requestAnimationFrame` loop that renders at most one frame
per tick and stops at rest; the settle request. That is **4.5 to 5.5 days**, a little above the plan's 3 to 5. **Recommendation:** adopt A1 (2 days) and, if cheap, the overlay skip of A6 (a third of the frame at 4x);
skip A2, A3, A4; A5 is cosmetic.

## Consequences

- L1 (routes) builds the window response from these tiers and caps: nodes for each series, the `used` and `mode` tag per node, and the break flags (or the raw nodes plus the tags, so the client can call `findBreaks`).
  The route uses `findBreaks` with `HOUSE_CURVE_LIMIT` so the server and the browser agree, and slices its loop.
- L5 may promote the window backend of the budget test to a core module; it is not in core today because the response shape belongs to L1.
- The budget test is part of `corepack pnpm check` (about 3 seconds). A new Swiss version that moves the numbers fails it before a user sees a wrong degree.
- The step tiers and the limit are code constants in the test and in core; an owner YAML pack never changes them.

## Not verified

No phone, no browser other than Chromium (headless, so no GPU raster), no screen reader. Paint and compositing are not in the per-frame numbers except as the main-thread task share.
Ceres, Pallas, Juno and Vesta windows. A real network round trip. Dates outside 1800-2399 other than the one boundary. Sidereal zodiac windows (the code path is the same, the offset is constant over a window).
Sweph on a small ARM board (the cap and the slices are chosen so a 3 times slower host stays responsive, which was estimated, not measured).
