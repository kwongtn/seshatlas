# MRE R2a status: server worker, jobs, estimate, zone data (MRE.2b)

Done 2026-11-12. ADR: `docs/adr/0107-mre-runners-and-estimate.md` (the decisions; read it). Commit scope: `feat(server): MRE server worker, jobs and estimate (MRE.2b R2a)`. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists (`apps/server/src/rectify/`)
| File | What |
|---|---|
| `worker.ts` | the `worker_threads` entry: `ready`, `progress`, `heartbeat` (500 ms of silence), `result`, `error`; runs core `derive`; registers Swiss only for a job that needs `ephemeris.swiss` |
| `runner.ts` | `startRun(job, input, opts)` -> `{ done, cancel }`; time budget, memory limit (512 MB), silence watchdog, error mapping; worker file from source (tsx loader) or bundle |
| `jobs.ts` | `RectifyJobs`/`jobsOf(app)`: `start` (cap `max_concurrent`, `COMPUTE_BUSY`), `get`, `cancel`, `running(userId?)`, 10-minute keep; `serverBenchmark()`, `serverChartMs()` cached |
| `estimate.ts` | `serverEstimate(CountArgs)` (R3 arithmetic, this machine's benchmark) |
| `tz.ts` | `serverTzSet`, `serverDeriveInput`, `tzDataVersion` |
| `swiss-backend.ts` | `installSwissBackend(dirs)` (small, shared by the worker and a test fixture) |
| `apps/server/scripts/build.mjs` | third entry `rectify-worker` (dist/rectify-worker.js, 2.3 MB) |
| `scripts/docker-mre-smoke.mjs` | boots the image read-only, runs the BUILT worker with plain node: a hard job and a soft job that requires Swiss |
Test helpers (not shipped): `runner.fixtures.ts`, `runner.fixture-worker.ts`, `runner.spawn.ts`.

## Tests (all pass; `vitest run src/rectify` 14 files, 125 tests)
`runner.test.ts` 13: parity with in-process `derive` (golden people 0..2, canonical JSON equal, phases in order), INPUT_INVALID, Swiss in a worker, cancel mid-derive, TIME_BUDGET, MEMORY (24 MB limit, fixture worker), WORKER_LOST (silence and exit), progress/heartbeat forwarding. `jobs.test.ts` 8: done and kept 10 min then NOT_FOUND, other person/case NOT_FOUND, COMPUTE_BUSY, cancel frees the slot, operator budget, memory, estimate. `tz.test.ts` 7. `runner.spawn.test.ts`: the worker under `tsx` CLI.
Three places: vitest (yes), tsx CLI (spawn test; not literally `src/main.ts`, there is no derive route until R2b), Docker (`docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:mre .` then `node scripts/docker-mre-smoke.mjs --image seshatlas:mre`: OK, hard 2 windows, soft with Swiss ran). Also checked: a bundled `runner.ts` finds `rectify-worker.js` beside it.
Biome, `tsc` (server), `guard`, `portability`: green on my paths.

## For other briefs
- **R2b**: gate `computeAvailable` -> quotas (`running(userId)`) -> `serverEstimate` -> `serverDeriveInput` -> `jobsOf(app).start`; `finished` for inline mode. `RectifyRangeError` from `serverTzSet`/`serverEstimate` is yours to map. `JobRecord` times are epoch ms (`startedMs`, `finishedMs`); `JobView` wants RFC 3339.
- **R1**: `serverTzSet` covers the PADDED `effectiveRange`; ask `tz-segments` for the same range if the hash must match.
- **Orchestrator**: nothing calls `serverBenchmark()` at boot (the brief gives me no `main.ts`). Add one call after listen, or R2b calls it on its first handler; until then the first estimate pays ~200 ms.

## Contract changes needed
None to `types.ts` or `api.ts`. Wording: section 2.2 gains `swiss-backend.ts`; section 7.5 "once at boot" is "once per process, on first use or by an explicit call".

## Deferred / not checked
Not run: a real `tsx src/main.ts` server job (T1b, after R2b); the through-the-route Docker path (R2b/T1b). `Retry-After` for COMPUTE_BUSY is a fixed 5 s. Memory limit is proved on a fixture that hogs memory, not on a real derive.
