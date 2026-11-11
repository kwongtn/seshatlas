# ADR-0107: The server runner: worker thread, job registry, server estimate, zone data (MRE.2b R2a)

Status: accepted, 2026-11-12. Brief R2a of the MRE build ([contract](../handoffs/mre-contracts.md) sections 7.2, 7.3, 7.5 and 10; [ADR-0101](0101-mre-contract.md)). Builds on S4 (compute setting), R3 (estimator), R4 (chooser), E2a (`buildDeriveInput`)
and E2b (`derive`, [ADR-0106](0106-mre-engine-and-questions.md)); their decisions are in their status files. R1 (browser), R2b (HTTP handlers, quotas) and R3 append their own sections to their status files. `SPEC.md`, `README.md`,
`schemas/`, `types.ts` and `api.ts` were NOT touched.

## Decisions

1. **One fresh `worker_threads` worker per job** (`runner.ts` `startRun`, `worker.ts`). The thread is made when the job starts and ended when it answers, so memory is released, the cold-start cost is the same every time (R3's `startup_ms` assumes a fresh
   worker) and a stuck job can be killed without a shared state to clean. A derive is a pure function, so killing it leaves nothing to undo. `resourceLimits: { maxOldGenerationSizeMb: 512 }`.
2. **Cancel is `terminate()`**, and the promise `done` settles only after the thread has exited, so whoever counts running jobs frees the slot when `done` settles. `done` never rejects: it resolves to `{ ok: true, result }` or `{ ok: false, code, detail? }`
   with a `RunnerErrorCode`. The worker also honours a cooperative `cancel` message at its next checkpoint (the checkpoint takes a turn of the event loop), but the server never relies on it.
3. **Error mapping.** `TIME_BUDGET`: `max_job_seconds`, counted from the call (loading the worker included). `MEMORY`: the worker's `ERR_WORKER_OUT_OF_MEMORY`. `WORKER_LOST`: no message for `RUNNER_TIMING.silence_ms` after `ready` (a synchronous loop that
   never checkpoints), or the thread exited without an answer. `INTERNAL`: any other uncaught error (its `code` word, never a message). `INPUT_INVALID`: the input fails `DeriveInput` in the worker, before any work. `CANCELLED`: cancel. An event
   for another job id and a message the `WorkerEvent` schema refuses (`INTERNAL`, `protocol`) are never trusted.
4. **Where the worker file is.** From source (vitest, `tsx src/main.ts`, e2e) it is `worker.ts` and the thread gets `--import <tsx loader>`; in the bundle it is `rectify-worker.js` next to the file that imports `runner.ts`
   (`scripts/build.mjs` has a third esbuild entry, `rectify-worker`; 2.3 MB, it carries its own copy of core). `execArgv` is always set explicitly, so a flag of the parent (`--input-type`, a test runner's) never leaks into the thread.
5. **The Swiss Ephemeris is registered in the worker, and only for a job that needs it.** A worker has its own registry in core, so the boot-time `initEphemeris` does not reach it. When `effectiveCapabilities(input)` contains `ephemeris.swiss` the worker calls
   `createSwissBackend` with the owner's `<data dir>/ephemeris` and the bundled `ephemeris-data/` (given by `workerData`); if that fails the job is `UNAVAILABLE` (`ephemeris.swiss`) and never runs on Moshier. A technique that requires astronomy keeps
   reading astronomy-engine (SO2). The native module loads in a worker thread: proved in vitest and in the image.
6. **The registry** (`jobs.ts` `RectifyJobs`, `jobsOf(app)`) is in memory and per app. `start` refuses a job while `compute.max_concurrent` run (`COMPUTE_BUSY`, 429, `retryAfterS` 5: a fixed hint, a `shortcut:`); there is no queue, so `queued` is
   never used. Per-person concurrency and the daily count are R2b's: `running(userId)` is the number they read. A record holds ids, state, progress, the estimate it was admitted with, times and the result or the error code. Finished jobs stay readable
   `FINISHED_KEEP_MS` (10 minutes, by the app's clock, swept on access, no timer) and then answer `NOT_FOUND`; a job of another person or another case is `NOT_FOUND` too. A job dies with the process.
7. **The benchmark** (`serverBenchmark`) is R3's `runBenchmark` on the main thread, run once and cached for the process; the 紫微 chart cost (`serverChartMs`) is measured on first use, only for a case that makes charts. Nothing calls
   `serverBenchmark()` at boot yet (the brief does not own `main.ts`): the first estimate pays about 200 ms until the orchestrator or R2b adds the one call. `serverEstimate(CountArgs)` = `countUnits` x the benchmark x `estimate`, with `estimateNotes`.
8. **Zone data** (`tz.ts`). `serverTzSet(settings, answers)` builds `buildTzSegments` for every place over exactly the padded `effectiveRange` (the engine refuses anything shorter: `tz_coverage`), with `source: { kind: 'server', data_version:
   '<icu>/<tz>', hash: tzSetHash }`. No range or no place gives empty places. `serverDeriveInput` is `buildDeriveInput` for the server runner with that zone data, or the caller's `tz` (`DeriveRequest.tz`). R1 must ask for the same range to get the same hash.

## Consequences

- R2b: gate with `computeAvailable`, the quotas and the estimate (`serverEstimate`), build the input with `serverDeriveInput`, call `jobsOf(app).start`, answer `inline` by awaiting `finished`, and map `RectifyRangeError` and the job's `error` code.
- `tsx src/main.ts` and `node dist/main.js` need nothing more than the files that exist. A deployment that copies only `main.js` loses the worker: the Dockerfile copies the whole `dist`.
- Numbers (Node 24, one laptop): a fresh bundled worker plus a two-week weekday derive, 90 ms wall including `node` itself; under tsx 0.5 s; `terminate()` of a running 20-year derive settled in 1 ms.
