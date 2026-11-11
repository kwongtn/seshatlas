# MRE R2b status: derive routes and quotas (MRE.2b)

Done 2026-11-12. Commit scope `feat(server): MRE derive routes, quotas, estimate route (MRE.2b R2b)`. No ADR (the brief names none; the decisions are ADR-0107's). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists
`apps/server/src/rectify/derive.ts` (replaces S1's stub whole) and `derive.test.ts` (17 tests, real server, real built-in packs, real worker thread).
- Order of a derive: own the case, `computeAvailable` (`COMPUTE_DISABLED`, finding `OPERATOR_DISABLED` or `PERSON_DISABLED`), body checks, quotas, estimate gate (`COMPUTE_TOO_LARGE` when `point_ms > max_job_seconds*1000`), `serverDeriveInput`, `jobsOf(app).start`.
- Quotas: process cap is `jobs.start`'s (`COMPUTE_BUSY`, Retry-After 5). Per person: `PER_USER_CONCURRENT` (Retry-After 5) and `JOBS_PER_DAY`, counted from `audit_events` (action `rectify.derive`, `created_at` text range on the owner's local date, no LIKE, no JSON) plus the person's running jobs; Retry-After is the time to local midnight.
- Inline when `point_ms < server_inline_ms`, waiting at most that long; else (or when it outruns the wait, or fails) `mode: job` with a `JobView`.
- Job get and cancel need only the case (trashed too), no compute gate; a job of another person or case is `NOT_FOUND`.
- `tz-segments`: no gate; `from` start of day, `to` inclusive date (so `to + 1 day` exclusive), 2000 segments max, unknown zone `TZ_UNKNOWN`.
- After every job (done, failed, cancelled): one audit row `{runner, stage, ms, windows, code}` and one log line (ids, counts, code). A finished HARD job also writes the summary cache, only if answers, settings and packs are unchanged since it started (compared as JSON, not by clock); `updated_at` is not touched.

## Decisions and deviations (none needs a contract change)
1. A soft request WITHOUT `windows` is refused (`WINDOWS_REQUIRED`); the `api.ts` comment says the server would run its own hard stage. The web always has the survivors. Windows must lie in the span +- 400 days; unknown technique ids are `TECHNIQUE_UNKNOWN`; `windows`/`technique_ids` on a hard stage are refused. `technique_ids` absent = the case's ticked techniques.
2. A failed inline search (bad caller `tz` -> `INPUT_INVALID`, `TIME_BUDGET`, `MEMORY`) is a `job` view with `state: failed`, not an HTTP error: one error path for the web.
3. Summary only for the hard stage (a soft summary would carry a different `input_hash` and flap the list). The audit row is written when a job ends, so the daily count is finished plus running searches.
4. `tz-segments` allows the span +- 400 days (R1 asks for the range +- 400 days). The estimate route runs no quotas and no too-large gate (its only declared error is `COMPUTE_DISABLED`).
5. A caller `tz` is used as given. A server-resolved `TzSet` covers exactly the padded effective range, a browser one fetched from `tz-segments` covers whole days: their `input_hash` differs unless the browser sends its `tz` in the derive body. T1b / U0b should send it.

## Checked
Biome, server `tsc`, `vitest run src/rectify src/api src/http` (16 files, 153 tests), `guard`, `portability`: green. Full `corepack pnpm check` not run (other briefs have unfinished hunks in the tree). Not run: a derive route under `tsx src/main.ts` or in Docker (T1b); `Retry-After` for the concurrency limits is a fixed 5 s.

## For others
- Orchestrator: nothing calls `serverBenchmark()` at boot (see R2a); the first estimate pays about 200 ms. One call after listen in `main.ts` fixes it.
- U0b: `COMPUTE_DISABLED` carries `errors[0].code` `OPERATOR_DISABLED` or `PERSON_DISABLED`; `COMPUTE_BUSY` carries `PER_USER_CONCURRENT` or `JOBS_PER_DAY` (none for the process cap). Web strings for these finding codes are the web owners' call.

## Contract changes needed
None.
