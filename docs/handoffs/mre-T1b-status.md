# MRE T1b status: e2e runners (MRE.2b)

Done 2026-11-12. Commit scope `test(e2e): MRE runners (MRE.2b T1b)`. No ADR (the brief names none). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts`, `harness/mre.ts` untouched. Only `e2e/tests/mre-runners.spec.ts` is new.

## What exists (9 tests, real server, real build, real module worker)
- Before a search: a short case starts by itself with its estimate in view (browser writes the summary); a 20-year case shows the `run` warning (where it runs, battery, stopping loses nothing) and the estimate, starts nothing (no bar, no summary, no derive/summary request) until Run; the whole span shows the strong confirmation (estimate repeated as the button's description, narrowing links) and offers the server, which moves the estimate and warning there.
- Cancel: a result from January, then Set-up "Use the whole span" inside the app, Run, Cancel in the sun phase. The panel is back to `ready`, no alert, live region "Search stopped.", the earlier windows stay (ids equal, marked earlier), a second Run starts in a fresh worker and is cancelled too; the server holds the same answers, `summary` and `input_hash` null.
- Lost worker: the page's `Worker` is wrapped by an init script that keeps every instance; the test calls `terminate()` on it mid-run. After the 10 s silence the alert shows the WORKER_LOST sentence and "answers are saved"; "Run on the server" is offered and moves the estimate; answers unchanged.
- Operator switch (`SESHATLAS_COMPUTE_SERVER_ENABLED=false`): capabilities say not available and list no server runner; `GET estimate` and `POST derive` answer 403 `COMPUTE_DISABLED` / `OPERATOR_DISABLED`; a case with the server first still warns "in this browser", derives there, makes no estimate/derive request, and the strong confirmation has no server button.
- Parity: the same case browser-first and server-first (two sets): whole-second (clock span, 8 days) gives identical ids, root-found (sun state, 4 days) within `PARITY.root_found_tolerance_ms`; both cases store the SAME `input_hash` (browser sends its tz); a direct server derive agrees on the windows.

## Numbers
Chromium 45/45 (5 repeats, 4 workers, a loaded machine), WebKit 9/9. Firefox not run (not installed). Test times 2 to 6 s; the lost-worker test 14 s (the 10 s watchdog is waited for, not faked). Whole span with a sun answer takes about 10 s on the server and in the browser, so Cancel and the kill land mid-run.

## Notes
- Levels: auto cases are a few days, run is 20 years, confirm is the whole span (the engine forces `confirm` over 60 years). On a busy machine a small case can measure above 1 s: the parity and cancel tests press Run when the warning shows; the one "starts by itself" test then SKIPS with a reason, never passes.
- No clock rule (11.12): nothing reads "now", and a fake clock would change the benchmark and the watchdog.
- Playwright runs of different agents share `e2e/test-results` and wipe each other's artifacts (ENOENT at context close): run with `--output=<private dir>`.
- `harness/mre-flow.ts` (T1, in progress) fails the e2e typecheck on `Measure`; not mine.

## Findings for others (no contract change)
1. R2b `derive.ts`: the summary is written only if "answers, settings and packs are unchanged since it started", compared as whole JSON. The run store autosaves `tz_source` (a setting) around the start, so a server run that finishes after that save leaves the case with no summary (seen intermittently). `store.ts` already excludes `tz_source` and `runner_order` from what makes a summary stale (`hashSettings`); R2b should compare the same subset. The parity test seeds `tz_source` on the second case so that no such save lands during its run.
2. A server derive without `tz` hashes another input than the browser's (documented, R2b decision 5): a direct API derive overwrites a browser summary hash.

## Contract changes needed
None.

## Open questions
None for the owner.
