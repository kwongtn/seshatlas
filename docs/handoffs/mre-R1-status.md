# MRE R1 status: browser worker runner (MRE.2b)

Done 2026-11-12. No ADR (the brief names none; ADR-0107 is R2a's). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched. Web typecheck, Biome (own paths), `guard`, `portability` green; 35 new tests (3 files) and the 124 under `src/lib/rectify` pass.

## What exists (`apps/web/src/lib/rectify/runner/`)
- `derive.worker.ts`: the module worker entry (ready, handler, `MessageChannel` turn). `worker-handler.ts`: `createHandler(env)`, the testable core: runs `derive`, throttled progress (100 ms inside a phase), heartbeat from `checkpoint()` after 500 ms of no message, cooperative `cancel`, error mapping (`DeriveError` code and detail; anything else `INTERNAL` with the error NAME only).
- `browser-runner.ts`: `BrowserRunner` with `warm()`, `start(input, {progress}) -> {job, result, cancel()}`, `benchmark({chart?})`, `dispose()`, `running`; `RunnerError(code, detail)`. One job at a time (a second `start` cancels the first). Cancel and `WORKER_LOST` terminate the worker; the next job gets a fresh one. Watchdog: `RUNNER_TIMING.silence_ms`, re-armed by every message, only while something waits. Events of a terminated worker or another job are ignored.
- `tz-source.ts`: `resolveTz({settings, range, fetchSegments?}) -> {tz, differs}`. Server segments per distinct zone over `range` +/- `TZ_PAD_DAYS` (400), cached for the session (failures are not); on any failure that zone is built by `buildTzSegments` and `source.kind` becomes `browser`. `differs` = the recorded `tz_source.hash` differs AND the source kind changed (a shortcut, commented). No `tz_rule` variant or no range: nothing fetched, kind `manual`.
- `runner.fixtures.ts` (tests only).

## For U0b (the run store)
- Pass `range = effectiveRange(settings, answers)` to `resolveTz`, write `tz.source` back with `patchSettings({tz_source})`, show the note when `differs`. Call `warm()` on entering the case and `dispose()` on leaving. `await runner.benchmark()` before the first estimate; ask `{chart: true}` only when a 紫微 technique is chosen (it loads `iztro`, 7 to 12 ms per chart here). `startup_ms` is a cold-worker figure: a warm worker's derive is estimated about that much high.
- A rejected `result` is always a `RunnerError`; `CANCELLED` is not a failure to show.

## Numbers (real SvelteKit build and a scratch build; nothing committed)
| | raw | gzip |
|---|---|---|
| `workers/derive.worker-*.js` (static closure) | 558,259 | 187,750 |
| lazy `iztro` chunk (only requested by a chart) | 485,956 | 150,167 |
| client chunk with `BrowserRunner` | 3,096 | 1,405 |
| entry `app.*.js`, `start.*.js`, `payload.*.js` | 21,890 / 659 / 65 | 5,549 / 368 / 97 |

Entry chunks are unchanged in the repo: nothing imports the runner yet. With a throwaway lazy import (scratch copy of the app) `app.js` grew 485 B (the route's manifest line), `start` and `payload` stayed; the worker landed in `_app/immutable/workers/` and `_app/immutable` total grew 1,045,126 B, all of it the worker chunks. The worker closure is larger than B1's 400 KB: `derive` reaches `providers/ziwei.ts` statically (rolldown warns `INEFFECTIVE_DYNAMIC_IMPORT` for `chart-benchmark.ts`), plus the Zod schemas. Real browsers: the built worker ran a derive, the benchmark and a 紫微 chart in Chromium and WebKit (chart 11.6 and 7.4 ms); without `chart` the iztro chunk is never requested. Firefox: not run (B1 finding). B1 finding 1 (iztro CJS) does not occur with Vite.

## Contract changes needed
1. `apps/web/vite.config.ts` got `worker: { format: 'es' }` (one line, not in the 2.4 seam list). Without it Vite builds the worker as `iife`, which inlines `iztro` (1 MB worker, not lazy). Please add it to 2.4.
2. Optional: `export type TzSegmentsView = z.infer<typeof TzSegmentsView>` in api.ts (R1 has a local `TzView` of two fields).
3. Optional: the benchmark message pair (`BenchRequest`, `BenchEvent`, private to `worker-handler.ts`) belongs in `WorkerRequest`/`WorkerEvent` if another runner ever needs it.
4. For R2b: R1 asks `GET tz-segments` for the case range +/- 400 days, which can reach past 1900-2030; the route must allow that (else R1 falls back to the browser's ICU and says so). The look-around of the engine needs the data (E2b: zone data must cover `effectiveRange` padded).

## Deferred
- The duplicate `lunar-typescript` (B1 finding 4) holds in the Vite build. An alias of `lunar-typescript` to its `dist/index.mjs` cut the lazy chunk to 184,452 B (50,462 gzip), chart still fine, but needs a pnpm-store path in the shared config: left for the owner or Z3.
- Real-device timing, Firefox, and `T1b` (the cancel and lost-worker flows through the UI) are not covered here.
