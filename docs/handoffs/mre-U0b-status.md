# MRE U0b status: run store and case frame (MRE.3)

Done 2026-11-12. ADR: `docs/adr/0109-mre-web-run-store-and-shell.md` (the decisions; read it). Commit scope `feat(web): MRE run store and shell (MRE.3 U0b)`. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists
- `lib/rectify/run/run.svelte.ts`: `RunStore`, `provideRunStore`/`useRunStore`, `apiRunClient`. `new RunStore({ cases })` (fakes for `client`, `runner`, `resolveTz` in tests).
  Read: `status` (`preparing|ready|running|done|failed|blocked`), `blockedBy` (`unsaved|no_pack|no_runner|range_out_of_span|too_many_variants|prepare_failed`), `estimate`, `level`, `runner`, `plan`, `unavailable` (R4 reasons), `serverOff`, `offline`, `tzDiffers`, `result`, `resultCurrent`, `ranOn`, `stale`, `progress`, `remainingMs`, `failure` (`{code, detail?, runner}`), `lost`, `pack`, `capabilities`, `preferred`.
  Do: `start()`, `schedule()`, `refresh()`, `run({confirmed?})`, `cancel()`, `use(runner|null)`, `retry()`, `destroy()`.
- `lib/rectify/shared/EstimateBox.svelte` (`{ estimate, busy? }`): one line "Estimated time in this browser: about 1 to 7 seconds." plus the notes.
- `routes/rectify/[id]/`: `+layout.svelte` (keyed), `CaseFrame.svelte`, `+page.svelte` (resume), `screen.ts` (steps, `recent:rectify-screen:<id>`). Keys `rectify.shell|tab|estimate.*` in `rectify` (en, zh-CN, generated zh-TW).
- Test-only: `run.fixtures.ts`, `src/test/RectifyCaseHarness.svelte`.

## Tests (all green)
`run.test.ts` 29 (levels from the real estimate, auto only at `auto`, confirm needs `confirmed`, cancel keeps the previous result, supersede, lost worker, failed derive, progress, summary write, stale prompts a rerun, COMPUTE_DISABLED falls back, server job poll and cancel, offline, no runner, blocked reasons, tz_source), `estimate-box.test.ts` 8, `shell.test.ts` 10 (frame over the fake API, so the requests pass the contract; axe en and zh-CN; resume; blocked storage). Web `svelte-check` 0 errors 0 warnings, Biome on my paths, `guard`, `portability`, `i18n:zh-tw --check`. Mutation-checked: the `auto` gate and the `confirmed` gate each fail a test.

## For U3 to U6
- Mount nothing for the store: `useRunStore()`. Word `failure.code` (`WORKER_LOST`, `TIME_BUDGET`, `MEMORY`, `INTERNAL`, `COMPUTE_TOO_LARGE`, `COMPUTE_BUSY` with `detail` `PER_USER_CONCURRENT|JOBS_PER_DAY`, `COMPUTE_DISABLED`), `blockedBy` and `status`; `CANCELLED` never appears as a failure.
- A `confirm` level: show the estimate twice, then `run({ confirmed: true })`; offer `use('server')`. `run()` resolves true when a result arrived.
- `result` can be older than the answers: check `resultCurrent` (U6's live diff, U5's list). `remainingMs` is null until a phase moved.

## Deviations
- `CaseFrame.svelte`, `screen.ts` and the harness are files the brief did not list (the frame must be keyed; the harness is the repo's pattern). `routes/rectify/rectify.test.ts` (S3) lost its `case` row: the page needs the case store in context.
- Soft stage not run: the store runs the hard stage only. It plans techniques (so `unavailable` lists them) but no screen can start a soft run yet; it needs a per-runner merge rule the contract does not give. Brief SO6/U5 follow-up.
- Not measured: a real browser at 390 px (jsdom axe only), the frame in Chromium/WebKit. Bundle: `app.js` entry 22,194 B (R1 had 21,890), the frame's node chunk about 11 KB, the worker 558 KB as in R1.

## Outside my paths, for the orchestrator
- `lib/rectify/setup/setup.svelte.test.ts` (U2) has 4 failing tests since SO6 replaced `SoftToggle` (it expects the stub `data-stub="soft-toggle"` and one `role=note`). Not caused by this brief.
- X1's P2 test: my new keys have no finding.

## Contract changes needed
None. Optional: type aliases `RectifyPackView`, `DeriveRequest`, `EstimateQuery` in `api.ts`.

## Open questions
None for the owner.
