# MRE B2 status: derive parity in real browsers (MRE.2b)

Done 2026-11-12. No ADR (the brief names none). Accept met: `tests/mre-derive-parity.spec.ts` 6 tests per engine, Biome and `tsc -p e2e/tsconfig.json` clean on my paths, `guard` and `portability` green. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts`, B1's files untouched.

## What exists
| Path | What |
|---|---|
| `e2e/harness/mre-parity/derive/run.ts` | `runDerive(params)`: `buildDeriveInput` + `derive` + `deriveInputHash`, result as JSON text. Node and the worker import this one file |
| `worker.ts`, `host.ts`, `bundle.ts` | module worker, page script, B1's esbuild options + `iztroNamedExports` + `serve` reused (own entries, since B1's `buildBundle` has fixed ones) |
| `cases.ts` | 30 golden people (`goldenPeople`, E5a) x 2 sets = 60 cases, through the REAL `rectification-default` pack (`readPackDir`, YAML reader of the pack loader, `buildQuestionPack`). `whole`: `pillar_day`, `date_span` + 2 seeded picks from nine whole-second kinds. `root`: month pillar + sun, Moon, ASC, MC (ASC/MC made here from `ascMc`, left out within 0.05 degrees of a sign edge and above 66.5 N). Odd people also run the `late_zi_same_day` school. Range: local birth date +-183 days |
| `compare.ts` | `compareWhole` (JSON text byte-equal), `compareRoot` (same structure; window `start`/`end` and `total_ms` of a measure within 1000 ms, derived `days`/`hours_per_day`/`gain_bits`/`rank` within a stated slack; `id` checked against start-end) |
| `e2e/tests/mre-derive-parity.spec.ts` | engine coverage line, battery (seeded, 60 cases, all truths inside in Node, hash independent of runner kind), bundle sizes, comparator control (1 ms fails whole, 500 ms passes root, 5 s fails root), parity whole, parity root |

Node runs the in-process `derive` as the SERVER runner (`runner: 'server'`); the engine runs the BROWSER-WORKER runner on the same JSON. That is the SPEC sentence "the browser and server runners give identical candidate sets".

## Result (2026-11-12, Node 24, this Mac, one run)
- **Chromium: 6 of 6.** 60 of 60 cases: `input_hash` equal, windows byte-identical (ids too), true instant inside a listed window (151 windows in all, none unlisted). Root-found sets: tolerance used 0 ms (no difference at all). Engine 1.8 s for 60 derives, Node 2.2 s.
- **WebKit (`E2E_WEBKIT=1`): 6 of 6**, same numbers (tolerance used 0 ms).
- **Firefox: NOT RUN.** `E2E_FIREFOX=1 ... --project=firefox` fails at launch ("Could not find profile folder"), as in B1. Not reported as passed.
- Worker bundle (derive + `buildDeriveInput` + Zod + pack types): 919 KB raw, 250 KB gzip static, plus a 507 KB lazy chunk (iztro, from SO5's soft stage) the hard stage never loads. R1 reuses this size as a baseline; B1's kernels-only worker was 400 KB raw.

## Notes for others
- **R1/R2a:** the tz input is explicit (built in Node here, one data set for both runners). That is why WebKit's different Sao Paulo 1966 ICU data (B1 finding 3) cannot show up in this battery; it only matters when `tz-source.ts` falls back to the browser's own `Intl`.
- **E5b/SO5:** the working tree held SO5's unfinished `soft-stage.ts` while I ran; the hard stage does not use it.
- Reproduce: `E2E_WEBKIT=1 E2E_SKIP_BUILD=1 corepack pnpm e2e tests/mre-derive-parity.spec.ts --project=chromium --project=webkit`.

## Contract changes needed
None.

## Deferred / not checked
Firefox; the soft stage in browsers (SO5/SO6 own it); a real phone; ranges above one year (the question phase is cheap here, 5 s at 20 years in Node); `true_solar` school (heavier question phase, E2b ADR item 10).
