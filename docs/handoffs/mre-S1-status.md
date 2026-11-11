# MRE S1 status: route contract and server stubs

Done 2026-11-12. Commit scope: `feat(core): MRE route contract and server stubs (MRE.2 S1)`.

## What exists
- `packages/core/src/api/routes-rectify.ts`: the 22 routes of contract section 6 (`rectifyRoutes`), session auth, `csrf` true for every non-GET, the extra `errors` lists exactly as the table, `status: 201` on `POST cases` and `POST revisions`. Shapes come only from `rectify/api.ts` and `rectify/types.ts` (`Estimate` is the `GET .../estimate` response). One spread line `...rectifyRoutes` in `api/routes.ts`. Like `routes-mcp.ts` it is not re-exported from the core barrel; tests import it by path.
- `packages/core/src/errors.ts`: `COMPUTE_DISABLED` 403, `ADOPT_REPLACES_DOCUMENTED` 409, `COMPUTE_TOO_LARGE` 422, `COMPUTE_BUSY` 429, with the contract wording.
- Web: the four codes in `KNOWN` (`lib/errors.ts`) and `error.<CODE>` strings in `i18n/en/ops.ts`, `zh-CN/ops.ts`, generated `zh-TW/ops.ts` (the real home of the error strings is `ops.ts`, as the contract says; `common.ts` holds the older ones).
- Server `apps/server/src/rectify/`: `routes.ts` (aggregator, export `rectifyHandlers`, one spread in `app.ts`) and the stub files. Each stub starts with the marker `Stub (MRE S1)` and its handlers throw `AppError('NOT_FOUND', { detail: 'not implemented yet' })`.

## Export names the owners must keep (routes.ts imports them)
`capabilitiesHandlers`, `casesHandlers`, `caseTrashHandlers`, `revisionsHandlers`, `summaryHandlers`, `rectifyPackHandlers` (not `packHandlers`: that name is taken by `packs/routes.ts`), `deriveHandlers`, `adoptHandlers`. `pack.ts` also exports `loadQuestionPack(app, ref)` and `currentPackHash(app, ref)` (both null); `pack-choice.ts` exports `activePackRef(app, userId)` (null).
Route to file: capabilities; cases (list, create, get, patch, answer undo); case-trash (delete, restore, purge); revisions (4); summary (put); pack (get pack); derive (tz-segments, estimate, derive, job get, job cancel); adopt (adopt, undo).

## Tests
- `packages/core/src/api/routes-rectify.test.ts`: the 22 keys, session/CSRF, extra errors and status per key, not in `mcpRoutes`, the four codes.
- `apps/server/src/rectify/routes.test.ts`: every key has a handler, anonymous and bearer requests get 401 on all 22, no MCP tool mentions rectification, every stub throws `NOT_FOUND`. The stub check reads each file for the marker, so a file an owner replaces whole drops out of it by itself (no test edit needed). The one HTTP 404 check does the same for `capabilities.ts` (S4 replaces it).

## Checked
Biome on my paths, `tsc` for core and server, `svelte-check` (0 errors), `vitest` for `src/api` (core), `src/rectify` (server), `src/lib/i18n` and `src/lib/errors` (web), `corepack pnpm guard`, `portability`, `schemas` check and `i18n:zh-tw --check`: all green. Full `corepack pnpm check` not run: other briefs have unfinished hunks in the tree.

## Notes for later briefs
- `rateLimited(ms)` in `http/dispatch.ts` builds code `RATE_LIMITED`. R2b needs `COMPUTE_BUSY`: make `new AppError('COMPUTE_BUSY')` and set `retryAfterS` on it the same way (dispatcher reads that field).
- An answer key such as `events#1` reaches the handler decoded; a stub test with such a key is not needed here.

## Contract changes needed
None.

## Open questions
None.
