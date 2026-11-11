# MRE B1 status: browser spike (MRE.0)

Date: 2026-11-12. Brief B1 of `docs/handoffs/mre-contracts.md` section 10 (W3). Numbers, tables and findings: [mre-spike-status.md](mre-spike-status.md). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists

| Path | What |
|---|---|
| `e2e/harness/mre-parity/kernels.ts` | `runCase(kernel, case)`: the nine kernels (interval, sun, tz, civil, pillars, calendar, angles_deg, angles_edges, ziwei) called as core calls them; imported by Node (golden) and by the worker bundle |
| `cases.ts`, `compare.ts` | seeded battery (`mulberry32`, 500 cases per kernel, 4,500 in all), tolerance per kernel (0; 1000 ms for root-found edges; 1e-6 degrees) |
| `worker.ts`, `host.ts`, `handle.ts`, `bench.ts` | module worker entry, page script (one worker, as R1 will), message handler, the on-device benchmark prototype |
| `bundle.ts` | `buildBundle(dir)` (esbuild: browser, esm, minified, splitting, metafile, size per chunk) and `serve(dir)` (loopback static server). B2 can reuse both |
| `e2e/tests/mre-parity.spec.ts` | 14 tests per engine: coverage, seeded battery, bundle, 9 parity tests, benchmark, benchmark at 4x CPU throttle (Chromium) |
| `e2e/playwright.config.ts` | a `firefox` project, only with `E2E_FIREFOX=1` (like `E2E_WEBKIT=1`); `e2e/package.json` + lockfile: `esbuild` ^0.28.2 as devDependency |

## Result (2026-11-12, Node 24, this Mac, one run)

- Chromium: 14 of 14 pass; 0 mismatches in 4,500 cases. WebKit (`E2E_WEBKIT=1`): 13 pass, 1 skipped (the CDP test); 0 mismatches except one tz case that is an ICU data difference (finding 3).
- **Firefox: NOT RUN.** `playwright install firefox` worked (Firefox 157, build 1555) but the binary does not start here: "Could not find profile folder", also when launched by hand with a directory that exists. It may be this tool's sandbox or macOS 27.2. Try `E2E_FIREFOX=1 corepack pnpm e2e tests/mre-parity.spec.ts --project=firefox` on another machine.
- Worker first load (static closure) 400 KB raw, 133 KB gzip; lazy 526 KB raw, 156 KB gzip (details in the spike file).

## Findings for other briefs

1. **R1:** esbuild with code splitting turns `import('iztro')` (CommonJS, `__esModule`, no `exports.default`) into a namespace with no `astro`: `ziweiFacts` fails in the worker. The harness repairs it with a plugin (`iztroNamedExports`). Vite builds the real worker: R1 must run a 紫微 chart in its bundle before trusting it.
2. **R3, T1b, Z3:** CDP `Emulation.setCPUThrottlingRate` slows the page's main thread 3.4 to 4.7x but a dedicated worker 0.9 to 1.1x (not at all). A slow-phone factor cannot be measured that way for the worker; use a real device.
3. **R1, U3:** tz data differs between engines: WebKit puts a 1966 `America/Sao_Paulo` change one day later than Node (1 of 500 cases). The kernel is faithful to the engine's own `Intl` in all 500, so the explicit tz input (server source) and the "civil-time data differs" note are needed, as designed.
4. **R1:** `lunar-typescript` is bundled twice (317 KB in the worker chunk, 319 KB in the lazy 紫微 chunk): iztro `require`s the CJS build, the kernels `import` the ESM one. About 100 KB gzip of waste once a chart is made; dedupe in R1's Vite config.

## Contract changes needed

None to `types.ts` or `api.ts`. Wording: section 7.5 says Vite builds the worker; the finding 1 caveat applies there.

## Deferred / not checked

Firefox (above); a real phone; Safari on iOS; the full `derive` in browsers (B2); network time of the bundle (loopback only).
