# MRE T0 status: e2e harness (MRE.3)

Done 2026-11-12. Brief T0 of `docs/handoffs/mre-contracts.md` section 10 (W4). Commit scope `test(e2e): MRE harness (MRE.3 T0)`.

## What exists
- `e2e/harness/mre.ts`: helpers on the `m85.ts` pattern.
  - `installClock` (re-export of `startClock` from `m85-clock.ts`, the clock rule of contracts 11.12).
  - `COMPUTE_SERVER_OFF` (`SESHATLAS_COMPUTE_SERVER_ENABLED=false`) for `test.use({ serverEnv })`; `fixtures.ts` already starts the server with that option.
  - `KL` (one place, id `p1`, Kuala Lumpur) and `SETTINGS` (`noPlace`, `kualaLumpur1990`).
  - `GOLDEN`: four literal answer sets (`yearPillar`, `dateAndClock`, `darkOrLight`, `skipped`), each checked against `rectification-default`.
  - `createCase`, `readCase`, `patchCase`, `capabilities`: thin wrappers over `diary.send` on the real `/api/rectify/*` routes.
- `e2e/tests/mre-harness.spec.ts`: four tests. Create with answers, settings and a place, then read back; every golden set is accepted by the server; autosave merges by key and keeps the replaced value in history; the operator switch reaches `GET /api/rectify/capabilities`.

## Checked
- `corepack pnpm exec biome check --write` on the two files: clean.
- `corepack pnpm --filter @seshatlas/e2e typecheck`: green (it was green before this change too).
- `E2E_SKIP_BUILD=1 corepack pnpm exec playwright test tests/mre-harness.spec.ts --project=chromium`: 4 of 4 pass (about 2.7 s). Chromium only; the spec makes API calls and uses no page flow, so WebKit was not run.
- `corepack pnpm guard` and `corepack pnpm portability`: green.
- `corepack pnpm check` not run in full: other briefs have unfinished hunks in the tree (for example `apps/web/src/lib/entities/entity.ts` is modified by another agent and is not mine).

## Deviations and notes
- No change to `packages/core/src/rectify/types.ts` or `api.ts`; the harness only imports their types by relative path (`import type`, erased at run time).
- Golden answer sets are plain literals. The `darkOrLight` set needs a place (`SETTINGS.kualaLumpur1990`); the others do not.
- The harness does not start its own server: the `diary` and `server` fixtures do it, and `test.use({ serverEnv })` sets the environment. A test that needs a server without the fixtures would have to call `startServer` from `harness/server.ts` itself.
- Commit trailer: contracts section 11.13 and decision 3 require `Co-Authored-By: Claude Code <noreply@anthropic.com>` for MRE commits, which is the trailer used here. The attribution reminder in this session names a different model line; the contract's line was kept because it is the project's recorded decision for this milestone.

## Contract changes needed
None.

## Open questions
None.
