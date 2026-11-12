# MRE Z1 status: security and privacy review (W10)

Done 2026-11-12. Commit scope `fix(server): MRE review fixes (MRE Z1)`. ADR: `docs/adr/0112-mre-security-and-privacy-review.md` (the full record). `SPEC.md`, `README.md`, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists
- `apps/server/src/rectify/z1-review.test.ts` (7 tests, real server): all 22 routes walked from `routeEntries` (17 that name a case answer 404 for another person's case and write nothing; 13 writes refuse no/wrong CSRF token, foreign origin, cross-site); a whole-lifecycle log and audit capture with markers in every kind of case text, errors included; the three fixes below.
- Fixes: `store.ts` (own-key read: answer key `constructor` was a 500), `derive.ts` (quota check taken again before `jobs.start`; `tz-segments` charges the session allowance, 429 `RATE_LIMITED`). Each test fails without its fix.

## Checked
Server `tsc` clean, Biome clean on the three paths, `guard` and `portability` green, `vitest run src/rectify` 15 of 16 files pass at once; `jobs.test.ts` "brackets a real small case" read `run` instead of `auto` once under load (the benchmark was taken while the suite ran) and passes alone: R2a's, not changed. Web, core and e2e were not touched, so not re-run.

## Findings left (ADR-0112 has the reasons)
1. Soft `windows` are bounded in count and span, not width: contained by the worker heap and `max_job_seconds`.
2. The request log's path holds the answer key of an answer undo (a question id, not a value); fix is in the shared logger.
3. A second Adopt makes Restore return the first adoption; Restore overwrites a hand edit made since. Pinned by `adopt.test.ts`.
4. The mirror export reads all users' cases (as the other tables do): MU must scope it.
5. ADR-0111 says compare leaves "no cache entry"; the learners' route keeps a 32-entry in-memory LRU of the answer.

## Contract changes needed
None to `types.ts` or `api.ts`. Wording for the orchestrator: contract 6.1 `GET tz-segments` is charged to the session's compute allowance (150 for the whole padded span); 6.2 could say the request path holds the answer key.

## Open questions for the owner
- Purge of a person keeps the detached case's places and answers (the person's birthplace and life events). Delete the cases too, or offer the choice?
- Should the compare view follow the server-compute switch? It sends candidate instants and coordinates to the learners' routes whatever the setting.
- Adopt: refuse Restore when the person's birth was edited since, and keep the original on a second Adopt?
- Trailer question of DOC and the stale `mre-X1-status.md` (still says BLOCKED) stay with the orchestrator.
