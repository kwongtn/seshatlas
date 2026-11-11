# MRE.0 browser spike: numbers (brief B1)

Date: 2026-11-12. Node 24.22, Playwright 1.64.1 (Chromium 1248, WebKit 2370), one Mac, one run each; treat as orders of magnitude. Status and findings: [mre-B1-status.md](mre-B1-status.md). Reproduce:
`E2E_WEBKIT=1 E2E_SKIP_BUILD=1 corepack pnpm e2e tests/mre-parity.spec.ts --project=chromium --project=webkit` (Firefox: `E2E_FIREFOX=1 ... --project=firefox`, not run, see status).

## Parity: the same files, Node against the engine (500 seeded cases per kernel)

Whole-second boundaries equal exactly; root-found edges (sun, angle signs) within 1000 ms; angles within 1e-6 degrees. `ziwei` is the production `ziweiFacts` payload, hashed.

| Kernel | Chromium mismatches / ms | WebKit mismatches / ms | Node ms |
|---|---|---|---|
| interval (algebra, 8 operations) | 0 / 3 | 0 / 3 | 2 |
| sun (rise/set, `sunStateIntervals`) | 0 / 66 | 0 / 58 | 73 |
| tz (`buildTzSegments`, 4-year ranges, 33 zones) | 0 / 1166 | 1 data difference / 1036 | 1593 |
| civil (utc/local, clock, weekday, variants, hash) | 0 / 26 | 0 / 39 | 32 |
| pillars (3-day walks, both 子时, 真太阳时, both year starts) | 0 / 123 | 0 / 123 | 187 |
| calendar (农历 dates, 起运 ages, both sects) | 0 / 212 | 0 / 275 | 433 |
| angles degrees (GMST, ASC, MC; largest difference 5.7e-14) | 0 / 1 | 0 / 1 | 0 |
| angles edges (ASC/MC/Moon signs; largest difference 0 ms) | 0 / 52 | 0 / 53 | 46 |
| ziwei (500 charts) | 0 / 5989 | 0 / 3284 | 8005 |

The tz case: `America/Sao_Paulo` 1965-68, one transition a day later in WebKit than in Node. WebKit's segments agree with WebKit's own `Intl` at the first and last second of each segment (checked in the engine for all 500), so this is tz data, not the kernel. The test fails on a kernel that disagrees with its own engine and lists, but does not fail on, a difference from Node's data.

## Bundle (esbuild, platform browser, esm, minified, code splitting; raw / gzip / brotli KB)

| Chunk | Loads | Raw | Gzip | Brotli | Largest contents |
|---|---|---|---|---|---|
| worker chunk | worker | 337.2 | 105.6 | 87.1 | lunar-typescript 317, the six kernel folders about 15 |
| astronomy chunk | worker | 61.9 | 26.7 | 22.8 | astronomy-engine 53 (tree-shaken from 107), @noble/hashes 6 |
| 紫微 chunk | lazy | 506.8 | 147.7 | 121.6 | lunar-typescript 319 (second copy), iztro 128, i18next 47, dayjs 7 |
| provider chunk | lazy | 19.4 | 8.0 | 7.1 | `providers/ziwei.ts` |

Worker first load: 400 KB raw, 133 KB gzip, 109 KB brotli, on `/rectify` only (not the app's first load of SPEC 14.6). The plan's estimate (lunar 100 + astronomy 44 + iztro 151 = 295 KB gzip) holds as an upper bound: 133 KB at first, 156 KB more when a 紫微 chart is first made. No `node:` import (esbuild refuses one for a browser build). Worker start to ready: 11 to 13 ms on loopback; network time not measured.

## Benchmark prototype (R3): unit costs inside the worker, about 300 ms in all (`bench.ts`, 60 ms per unit, `now` injected)

| Engine | pillar segment (us) | sun day, one threshold (us) | ASC sign search per day (us) | 紫微 chart (ms) | first chart, with lazy load (ms) |
|---|---|---|---|---|---|
| Node | 0.04 | 98 | 9.3 | 17 | 75 |
| Chromium worker | 0.03 | 87 | 7.4 | 11.3 | 37.5 |
| WebKit worker | 0.05 | 85 | 5.9 | 8.1 | 34 |

CDP 4x CPU throttle (Chromium), ratio to unthrottled: **worker 0.87 to 1.11 (not slowed)**; main thread 3.8 to 4.7 (pillar 4.7, sun 3.8, angle 4.2, chart 4.3; first chart 1.5 because it is mostly load). The throttle does not reach a dedicated worker; the main-thread control shows the units scale together, so one slowdown factor is enough for R3.
These costs are lower than plan 6.3 for pillars (0.03 us against 5 us per sample: K2a's segments are not samples) and about the same for sun and charts.
