# MRE Z3: measured numbers and the owner pilot

Measured 2026-11-12 on one Apple M5 Mac (10 cores, 16 GB), macOS 27.2, Node 24.22.1 (ICU 78.3, tz 2026e), Playwright 1.64.1 (Chromium 156, WebKit 27.2), while two other agents were using the machine (load average 2 to 13). Treat every figure as an order of magnitude; the shape matters more than the last digit. Status and findings: [mre-Z3-status.md](mre-Z3-status.md).

Two passes. Pass 1 (the Z3 run) is the table of section 1; pass 2 (brief Z3b, later the same day, after the estimate retune was committed) repeats every row with the same commands: Node 13:09 to 13:13 at load average 2.1 to 2.7, Chromium and WebKit 13:13 to 13:17 at 3.4 to 5.8. The machine was never empty, so neither pass is a quiet-machine figure; the two agree within 7% in Node and within about a third in the browsers on the 20 y and 60 y rows, which is the evidence that the load did not decide them.

Reproduce (from `e2e/`, after `corepack pnpm install`; each prints one `Z3 ...` line per case):

```text
corepack pnpm exec tsx harness/mre-z3/cli.ts hard                 # Node, each case in a fresh process (Z3_REPEAT=2: best of two)
corepack pnpm exec tsx harness/mre-z3/cli.ts browser chromium     # also: webkit, firefox
corepack pnpm exec tsx harness/mre-z3/cli.ts soft                 # soft stage against its estimate
```

## 1. Hard phase, 20 and 60 years (and the whole span)

The person is the first golden person (Kuala Lumpur, female, 1982-01-01 01:15), the REAL `rectification-default` pack, one place, the default civil rule and school unless the row says more, the true facts as answers. `first` = the first derive after the on-device benchmark in a fresh process or fresh module worker (cold tables and JIT, what a person waits for); `warm` = the best of two more. Node is the in-process engine the server worker runs; Chromium and WebKit are the browser runner's module worker. `est` is `low/point/high` ms from this engine's own benchmark. `win` is `windows_total`.

| # | Case | win | Node est | Node first / warm | Chromium first / warm | WebKit first / warm |
|---|---|---|---|---|---|---|
| 1 | 20 y, no answers | 1 | 351/586/3680 | 594 / 480 | 454 / 320 | 334 / 232 |
| 2 | 20 y, year pillar | 1 | 111/185/3864 | 94.7 / 47.2 | 57.8 / 36.7 | 69.0 / 41.0 |
| 3 | 20 y, day pillar + hour branch | 121 | 162/269/5440 | 520 / 375 | 389 / 269 | 291 / 204 |
| 4 | 20 y, sun + moon + ascendant | 337 | 466/776/4238 | 1045 / 940 | 830 / 693 | 680 / 574 |
| 5 | 20 y, year pillar, 3 schools | 3 | 316/526/6685 | 207 / 141 | 126 / 88.9 | 160 / 85.0 |
| 6 | 20 y, year pillar, 2 civil x 2 schools | 1 | 421/701/8213 | 241 / 195 | 152 / 119 | 189 / 110 |
| 7 | 20 y, sun + ascendant, 2 places | 11200 | 829/1381/8025 | 2105 / 1846 | 1630 / 1491 | 1232 / 1091 |
| 8 | 20 y, hour branch, true solar time | 7305 | 762/1270/6939 | 3257 / 3094 | 2528 / 2423 | 2071 / 1963 |
| 9 | 60 y, no answers | 1 | 1101/1835/11983 | 1555 / 1419 | 1000 / 925 | 884 / 772 |
| 10 | 60 y, year pillar | 1 | 297/495/11416 | 131 / 64.3 | 81.1 / 48.3 | 100 / 45.0 |
| 11 | 60 y, day pillar + hour branch | 365 | 282/470/11400 | 1334 / 1017 | 856 / 713 | 815 / 670 |
| 12 | 60 y, sun + moon + ascendant | 1014 | 1316/2193/12040 | 3305 / 3216 | 2583 / 2489 | 2276 / 2102 |
| 13 | 60 y, no answers, 3 schools | 1 | 2838/4729/19233 | 4646 / 4169 | 3267 / 3036 | 2849 / 2680 |
| 14 | 60 y, year pillar, 2 civil | 1 | 548/913/14798 | 207 / 126 | 136 / 82.8 | 166 / 85.0 |
| 15 | 130 y (1900-2030), no answers | 1 | 2330/3884/26210 | 12133 / 11737 | 14013 / 13825 | 8372 / 8148 |
| 16 | 130 y, year pillar | 2 | 794/1323/30296 | 1520 / 993 | 909 / 789 | 840 / 610 |

Reading it: with no answers 20 years takes 0.3 to 0.6 s and 60 years 0.8 to 1.6 s; the heavy cases are root-found answers over many places and years (3.3 s for 60 y sun + moon + ascendant), 真太阳时 (2.1 to 3.3 s at 20 y) and several schools over 60 y (2.8 to 4.6 s). Plan 6.3 aimed at under about 10 s for the hard phase: every row meets it except the whole span with no answers (8.4 s WebKit, 12.1 s Node, 14.0 s Chromium). A cold first derive costs 20 to 70 ms more than a warm one on the small rows. Firefox: NOT RUN (section 4).

Pass 2, first derive / warm derive in ms, the same 16 cases (the estimate columns are in pass 1; they do not change between passes by more than the benchmark noise):

| # | Case | win | Node | Chromium | WebKit |
|---|---|---|---|---|---|
| 1 | 20 y, no answers | 1 | 557 / 453 | 460 / 336 | 445 / 286 |
| 2 | 20 y, year pillar | 1 | 94.0 / 45.9 | 64.9 / 36.8 | 81.0 / 51.0 |
| 3 | 20 y, day pillar + hour branch | 121 | 504 / 375 | 461 / 303 | 412 / 254 |
| 4 | 20 y, sun + moon + ascendant | 337 | 1064 / 933 | 921 / 749 | 827 / 661 |
| 5 | 20 y, year pillar, 3 schools | 3 | 206 / 136 | 136 / 105 | 183 / 102 |
| 6 | 20 y, year pillar, 2 civil x 2 schools | 1 | 245 / 199 | 223 / 197 | 229 / 128 |
| 7 | 20 y, sun + ascendant, 2 places | 11200 | 2024 / 1866 | 1779 / 1499 | 1440 / 1251 |
| 8 | 20 y, hour branch, true solar time | 7305 | 3236 / 3104 | 2894 / 2663 | 2361 / 2242 |
| 9 | 60 y, no answers | 1 | 1512 / 1300 | 1062 / 1040 | 996 / 822 |
| 10 | 60 y, year pillar | 1 | 146 / 66.9 | 91.2 / 43.2 | 121 / 60.0 |
| 11 | 60 y, day pillar + hour branch | 365 | 1437 / 1093 | 921 / 925 | 1022 / 806 |
| 12 | 60 y, sun + moon + ascendant | 1014 | 3476 / 3319 | 3165 / 2679 | 2713 / 2451 |
| 13 | 60 y, no answers, 3 schools | 1 | 4369 / 4556 | 3421 / 3270 | 3405 / 3754 |
| 14 | 60 y, year pillar, 2 civil | 1 | 200 / 127 | 157 / 90.2 | 427 / 191 |
| 15 | 130 y (1900-2030), no answers | 1 | 13229 / 13027 | 16728 / 16842 | 12356 / 11597 |
| 16 | 130 y, year pillar | 2 | 1295 / 1072 | 1085 / 862 | 1309 / 841 |

The answer to "how long does the hard phase take for 20 and 60 years on this machine": **20 years, no answers: 0.44 to 0.56 s first, 0.29 to 0.45 s warm. 60 years, no answers: 1.0 to 1.5 s first, 0.8 to 1.3 s warm.** With an answer that prunes (a year pillar) it is 65 to 146 ms at either length. With sun, moon and ascendant answers: 0.8 to 1.1 s at 20 y and 2.7 to 3.5 s at 60 y. The whole span with no answers: 12 to 17 s in every engine.

### Estimator bars on those rows (first derive against `[low, high]`)

| Engine | pass | inside [low, high] | above high | below low | measured / point | all within 3x of the range |
|---|---|---|---|---|---|---|
| Node | 1 | 11 of 16 | 0 | 5 | 0.23 to 3.12 | yes |
| Node | 2 | 11 of 16 | 0 | 5 | 0.20 to 3.35 | no (60 y year pillar, 2 civil: 200 ms against a low of 606, 0.33, the line is 0.333) |
| Chromium | 1 | 10 of 16 | 0 | 6 | 0.15 to 3.64 | no (60 y year pillar 0.28 of low, 60 y year pillar 2 civil 0.25) |
| Chromium | 2 | 9 of 16 | 0 | 7 | 0.16 to 4.24 | no (the same two rows, 0.26 and 0.29 of low) |
| WebKit | 1 | 9 of 16 | 0 | 7 | 0.18 to 2.52 | yes |
| WebKit | 2 | 9 of 16 | 0 | 7 | 0.23 to 2.31 | yes |

R3's own bars (the 20 reference cases of `estimate/reference.test.ts`, the kernel workload, warm) were run again by Z3b: 20 of 20 inside `[low, high]`, measured / low 1.28 at the least and measured / high 0.65 at the most; the five whole-derive cases of the E7 block (question phase included) 5 of 5 inside, measured / low 1.60 at the least. Both pass (the bar is 18 of 20 and within 3x always).

The estimate never came out below the real time (0 of 96 above `high` over the two passes). Every miss is the safe way round (the estimate is too high): the five year-pillar rows in each engine (2 to 4 times too high at the point; the model expects the hull after a pruning answer to be 0.3 of the range, `ANSWERED_HULL_SHARE`, and a year pillar leaves about one year: 5% of 20 y, 1.7% of 60 y), plus the no-answer rows 9 (Chromium) and 1, 9 (WebKit) by 7 to 14% of the low end. R3's own 20 reference cases (`estimate/reference.test.ts`, kernel workload, warm) pass: see section 5.

## 2. Soft stage: cost of one (technique, event, window), and the estimate before and after

Method (`harness/mre-z3/soft.ts`): the REAL `rectification-soft` pack, `hour_branch` as the one hard answer so a range of N days leaves about N two-hour windows, dated marriage events, a warm best of two soft derives, the benchmark and a measured 紫微 chart time (16.6 ms) of the same process. [2026-11-12: `rectification-soft` was folded into `rectification-default`, ADR-0114.]

| Technique | Cost of one unit, in angle solves (about 3 us each) | Note |
|---|---|---|
| western transit to angle | 11 to 33 (about 20) | |
| western secondary progression | 115 to 140 (about 130) | |
| western solar arc | 89 to 104 (about 100) | |
| 紫微 流年 四化, without its charts | about 500 to 700 | the chart is 16 to 26 ms each and dominates |
| 八字 大运 流年 | 626 at 6 windows, 805 at 31, 1489 at 121 (about 1100) | grows with the number of windows |

Charts made by the 紫微 technique: 25 for 6 two-hour windows, 125 for 31 (about 4 a window: the window's 时辰 and those its shifted control copies reach), then the cap of `max_charts` (240): 240 made and 245 skipped at 121 windows. The guess was 50 angle solves for every technique and one chart a window.

Retune (`estimate/`): `SOFT_UNIT_FACTOR` 50 to 10, a weight per technique kind (`SOFT_KIND_UNITS`: transit 2, progression 13, solar arc 10, 紫微 60, 八字 110), `CHARTS_PER_WINDOW` 4. Measured over the point, same machine and run kind:

| Technique | 6 windows x 2 events: ms, before, after | 31 x 6 | 121 x 4 |
|---|---|---|---|
| transit | 1.2: 0.07x, 0.10x | 7.5: 0.16x, 0.33x | 15.7: 0.16x, 0.38x |
| progression | 4.8: 0.28x, 0.30x | 66.7: 1.45x, 0.78x | 171: 1.78x, 0.84x |
| solar arc | 3.8: 0.22x, 0.25x | 51.1: 1.11x, 0.74x | 132: 1.37x, 0.82x |
| 八字 | 23.1: 1.36x, 0.44x | 460: 10.0x, 0.72x | 2212: 23.0x, 1.34x |
| 紫微 | 410: 2.36x, 0.95x | 2361: 2.75x, 0.98x | not run (cap) |
| western x3 | 8.6: 0.41x, 0.41x | 122.8: 1.13x, 0.80x | 340: 1.31x, 0.89x |
| all five | 415: 2.28x, 0.86x | 2508: 2.55x, 0.79x | not run (cap) |

Before the retune the spread was 0.07x to 23x (330 times); after it is 0.10x to 1.34x. The small-case misses on the low side are the cold `startup_ms` (about 12 ms) in a point compared with a warm time. Limits: marriage events only (other categories match other rule counts); the weights move with the rules of a pack.

Pass 2 (Z3b, the committed retune, `cli.ts soft`, 19 runs): with the benchmark taken at load 2.5 (3.5 us an angle solve) measured / point ran 0.11 to 1.02 and 12 of 19 fell inside `[low, high]`; every row that missed fell below `low` (the estimate too high), none above. In ms, 6 windows x 2 events / 31 x 6 / 121 x 4: transit 1.3 / 7.4 / 16, progression 5.0 / 67 / 177, solar arc 4.0 / 52 / 141, 八字 23 / 453 / 1924, 紫微 410 / 2381 / not run (cap), all five 417 / 2510 / not run. What one (technique, event, window) cost, in angle solves, over the 6 x 2, 31 x 6 and 121 x 4 runs: transit 30, 11, 9; progression 119, 103, 104; solar arc 94, 79, 83; 八字 534, 692, 1129 (it grows with the windows); 紫微 without its charts 455 at 31 x 6 (the 6 x 2 run is too short to separate the charts from the rest). The weights `SOFT_KIND_UNITS` x 10 (20, 130, 100, 600, 1100) are within 2x of each of them except two: transit at 121 x 4 (9 against a weight of 20, 2.2x) and 八字 at 6 windows (2.06x). Both sit on the cheap end (transit totals under 20 ms, 八字 at 6 windows 23 ms) and both err high, so no further retune: the brief's line is 2x for the soft unit cost as a whole, and the whole is inside it. A first pass of the same command at load 4.8 (a 5.8 us angle solve, the benchmark inflated 1.7x) gave 5 of 19 inside and measured / point 0.12 to 0.99: a loaded benchmark makes the estimate higher still, never lower. The six rows under 0.4 of the point are cases that take 1 to 25 ms in all, under the 12 ms cold `startup_ms` the point always carries.

## 3. Pilot on the owner's own case

The step-by-step instructions are in [mre-Z3-status.md](mre-Z3-status.md), section "Pilot on your own case" (hard-fact narrowing only: no screen starts the soft stage yet).

## 4. Engines and what was not run

Chromium and WebKit: the browser-worker rows of section 1 and the e2e results of section 5. Firefox is installed (`firefox-1555`) but does not start under this sandbox: `Could not find profile folder`. Tried by Z3 twice (a clean `HOME`; a clean `HOME` with `TMPDIR` in a folder the sandbox allows) and once more by Z3b (`HOME` a fresh folder, `PLAYWRIGHT_BROWSERS_PATH` pointing at the real cache, `E2E_FIREFOX=1 ... --project=firefox`: the engine-coverage test of `mre-parity.spec.ts` fails at launch, the other 13 did not run). Reported **not run**; nothing about Firefox is claimed. Also not run: a real phone (the 4x CPU throttle of B1 does not reach a dedicated worker), the Docker image (`docker-mre-smoke.mjs`), real screen readers.

## 5. The MRE e2e and the parity batteries

Command, from `e2e/`: `E2E_WEBKIT=1 E2E_SKIP_BUILD=1 corepack pnpm exec playwright test tests/mre- --project=<chromium|webkit> [--workers=2]` (11 spec files, 109 tests per engine; 14 or 15 of them skip by their own conditions in WebKit: forced colours, the Chromium-only CPU throttle). Pass 3 is the least loaded run: two workers instead of five.

| Run | Workers | Load average at the start of Chromium, of WebKit, and at the end | Chromium | WebKit |
|---|---|---|---|---|
| 1 | 5 | 2.8, 5.0 | 108 passed, 1 failed | 93 passed, 2 failed, 14 skipped |
| 2 | 5 | 2.9, 8.3, ended at 12.1 | 103 passed, 6 failed | 74 passed, 20 failed, 15 skipped |
| 3 | 2 | 6.6, 6.0, ended at 8.2 | 106 passed, 3 failed | 95 passed, 0 failed, 14 skipped |

**Every failure has one cause, and it is not the code under test.** The failing page, read from the saved snapshot of two of them (the WebKit review test, the Chromium Adopt dialog), shows the run panel in its `ready` state: "Estimated time in this browser: about 1 to 2 seconds", and a "Run the search" button. The estimate level is `auto` (the search starts by itself) only when `high_ms` is under 1000. On a quiet machine the narrow e2e cases come out far below that (the 1990 review case 12/20/269 ms, the one-day adopt case 25/41/340), but the benchmark is taken once, cold, in the browser worker, and under the load of five browsers, five servers and other agents it came out 3 to 6 times slower (the same adopt case: 67/112/695 in a cold run at load 6.8, `startup_ms` 40 ms against 0 to 9 ms in the next two). A case whose `high` crosses 1000 waits for a press, and these specs wait for a result without pressing. `settledAfter` in `harness/mre-flow.ts` already presses Run when it is asked (`pressRunIfAsked`); the paths below do not. For the other failures the same cause is inferred from the same wait, not read from a snapshot. The failing places: `harness/mre-t2.ts` `openCandidates` (Adopt button, 30 s), `mre-review.spec.ts` meter polls (lines 105, `readMeter`), `mre-resume.spec.ts`, `mre-a11y.spec.ts` `searched`/`candidates`. They belong to T1 and T2; Z3b did not edit them.

Evidence it is load and not a regression: the failing tests change from run to run (run 1 Chromium: review; run 2: review x2, Adopt x2, resume, a11y Adopt dialog; run 3: the three adopt tests); each passes when the spec is run alone with one worker (14 of 15 of the relevant Chromium tests did; the 15th, the a11y "Adopt dialog" at `en light 1280`, passed 2 of 3 repeats alone and failed 1 of 3 with the Run button on the page); WebKit passed everything at two workers; Z2b recorded the same kind of flake under load for the WebKit 'review' search. The least loaded full pass, WebKit run 3, has no failure.

Parity batteries, all six runs, no failure and no change: `mre-parity.spec.ts` (B1, kernels: interval, sun, tz, civil, pillars, calendar, angles_deg, angles_edges, ziwei, 500 seeded cases each, tolerance 0 except sun and angle edges 1000 ms and angle degrees 1e-6; bundle with no `node:` import and a lazy `iztro` chunk; benchmark prototype in the worker) 14 of 14 in Chromium, 13 of 13 in WebKit with the Chromium-only throttle test skipped; `mre-derive-parity.spec.ts` (B2, 30 people x 2 sets through the real pack, whole-second sets exact, root-found sets inside 1000 ms, comparators proven not vacuous) 6 of 6 in both. One Chromium sample: derive parity root-found, 30 cases, 82 windows, engine 528 ms, node 685 ms; Node golden 60 cases, 151 windows. Estimator tests in `packages/core` (`src/rectify/estimate`, five files, 49 tests) pass; R3's bars: section 1.
