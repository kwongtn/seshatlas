# MRE S4 status: compute setting and capabilities

Done 2026-11-12. Commit scope: `feat(server): MRE compute setting and capabilities (MRE.2b S4)`.

## What exists
- Operator group: `apps/server/src/config.ts` gains `Config.compute: ComputeOperator`, parsed with `loadConfig`'s local `check` from the names in `COMPUTE_ENV` and the defaults of `DEFAULT_COMPUTE_OPERATOR`. Integers are `z.coerce.number().int()` with the ranges of the `ComputeOperator` Zod; the flag accepts `true/false/1/0` in any case. A bad value joins the same problem list as every other variable (the variable name is in the line). An empty value is unset.
- Person group: `packages/core/src/domain/settings.ts` gains `compute: ComputePerson.optional()` in `settingsFields` (absent = `DEFAULT_COMPUTE_PERSON`, on). `PUT /api/settings` needed no change: `keepAbsentGroups` loops over `SettingsInput.shape`, so an older client that omits it keeps the stored value.
- `apps/server/src/rectify/capabilities.ts` (replaces S1's stub whole): `computeAvailable(app, userId)` returns `{ available, operator_enabled, person_enabled, reason }` with `reason` `'operator' | 'person' | null` (the operator is named first when both are off; it is the value R4's `serverOff` takes). `GET /api/rectify/capabilities` returns `RectifyCapabilities`: `engine_version`, `compute.server` (limits are numbers while `available`, null otherwise), `runners` (the server runner only when available), `active_pack` (`activePackRef(...)?.ref ?? null`, null until E6).
- `docs/DEPLOY.md`: one appended section naming the five variables, defaults and ranges.

## Tests (`apps/server/src/rectify/capabilities.test.ts`, 19 tests)
Config defaults, all five names, flag spellings, empty = unset, every bad value reported together with a non-compute one. Settings: absent on a fresh install, an old document parses, round trip, kept when omitted, wrong type and unknown key refused with 422. Capabilities for operator on/off x person on/off (including the person switch on while the operator forbids), `computeAvailable` reasons, logged-out is 401.
Checked: Biome on my paths, `tsc` core and server, `vitest` server `src/rectify` + `src/settings`, core `src/domain` + `src/api`, `corepack pnpm guard`, `portability`. Full `corepack pnpm check` not run (other briefs have unfinished hunks in the tree).

## Notes for later briefs
- R2b: `computeAvailable` is the only gate; throw `COMPUTE_DISABLED` with a finding `OPERATOR_DISABLED` or `PERSON_DISABLED` in `errors[0].code` from `reason`. The limits are `req.app.config.compute` (`max_job_seconds`, `max_concurrent`, `per_user.concurrent`, `per_user.jobs_per_day`).
- U8 reads the person group from `GET /api/settings` (`compute?.server ?? true`) and the operator lock from `compute.server.operator_enabled` of the capabilities route.
- The session response is not touched (contract section 8).

## Contract changes needed
None.

## Open questions
None.
