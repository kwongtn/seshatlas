# MRE F6 status: server zone data padded like the browser (MRE.2b)

Done 2026-11-12. Closes the open question in `mre-F2-status.md` ("Not done / for the owner"). No ADR (none named). SPEC.md, README.md, `types.ts`, `api.ts` untouched.

## What changed
- `apps/server/src/rectify/tz.ts`: `serverTzSet` no longer covers exactly `effectiveRange`. It builds each place's segments from
  `isoDay(range.start - TZ_PAD_DAYS)` to `isoDay(range.end + TZ_PAD_DAYS)` plus one day (the last date is included). That is the browser's
  `resolveTz` request (`tz-source.ts`) and what `GET /api/rectify/tz-segments` serves for those dates, so a window near the edge of the
  range gets the same civil-time variants on both runners. `TZ_PAD_DAYS` is the one constant in core. The padded set still covers the range
  the engine demands (`tz_coverage`), so nothing is refused that was accepted before.
- `apps/server/src/rectify/tz.test.ts`: the first test now asserts the segments start and end on the padded dates (and reach more than
  399 days past the range). New test: for a case with Kuala Lumpur and New York (clock changes near both edges), the server's tz set per
  place equals the segments the real route returns for the padded dates (route started through the test harness).

## Checked
- `tz.test.ts` 8/8; all of `src/rectify` 150/151. The one failure is `jobs.test.ts` "brackets a real small case" (`level` is `run`, expected
  `auto`): it is the estimate (`packages/core/src/rectify/estimate/*`, uncommitted edits of another agent in the tree), and `estimate.ts`
  does not read `tz.ts`. Not touched.
- `e2e/tests/mre-runners.spec.ts` in Chromium (E2E_SKIP_BUILD=1): 10/10, including the whole-span offer and the browser-vs-server parity.
- `e2e/tests/mre-derive-parity.spec.ts` does not use `serverTzSet` (its harness builds zone data with `buildTzSegments` itself), so it
  cannot pin the old coverage and was not run. No e2e line changed.
- Biome clean on both paths; server `tsc --noEmit` clean.

## Not done
- `docs/adr/0107-mre-runners-and-estimate.md` and the contract may still say the server cover is exactly `effectiveRange` (not my paths).

## Contract changes needed
None.
