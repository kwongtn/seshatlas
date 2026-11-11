# MRE F2 status: tz-segments accepts the padded span (MRE.2b)

Done 2026-11-12. Fixes T2 finding 3 and the open tz-coverage rule (DS2). No ADR (none named). SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched.

## What changed
- The route `GET /api/rectify/tz-segments` (`apps/server/src/rectify/derive.ts`) now serves dates from `span.from - 401 days` to `span.to + 401 days` (1898-11-26 to 2032-02-05), the same pad on both sides. 400 is `TZ_PAD_DAYS`; the extra day is because the search range already reaches 14 h before and 12 h after the span (`effectiveRange`), so the browser's `isoDay(range.start - 400 d)` falls on the day before the old edge. The old edge refused the whole-span request on BOTH sides (1898-11-26 and 2032-02-05), not only the lower one.
- Kept as they were: 2000 segments (`TOO_MANY_SEGMENTS`), `from <= to` (`RANGE_INVALID`), dates only (the Zod query), the maximum length (the padded span itself), `TZ_UNKNOWN`. Beyond the padded span is still 422 `RANGE_OUT_OF_SPAN`.
- `TZ_PAD_DAYS` now lives once in core (`packages/core/src/rectify/engine/range.ts`, exported by the engine barrel; additive, two hunks). The web `tz-source.ts` imports and re-exports it (its test imports it from there); the server route imports it.
- The soft-stage window check in `derive.ts` shares the two edge constants, so it is one day laxer on the upper edge. Windows come from `effectiveRange`, well inside, so nothing real changes.
- Contract 6.1: the `GET tz-segments` sentence only.

## Tests
- `apps/server/src/rectify/derive.test.ts`: `from=1898-11-26` and `to=2032-02-05` served (New York over the whole padded span: under 2000 segments, first/last segment at the edges); one day further either way refused `RANGE_OUT_OF_SPAN`; reversed, unknown zone, a time of day in a date refused; the 2000 bound (a mocked `buildTzSegments` for a made-up zone, since no real zone reaches it); the server runner derives a search that starts on 1900-01-01 (zone data from `effectiveRange`, before the span edge).
- `e2e/tests/mre-runners.spec.ts` (+1, "the whole span"): the Set-up offer "Use the whole span", Run it anyway, done in the browser; every `tz-segments` answer is 200 (one is `from=1898-11-26&to=2032-02-05`) and the case records `tz_source.kind = server`. Mutation check: with the old pad the test fails with two 422 and passes again with the fix. Chromium only, 11 s.
- Server `derive.test.ts` + `tz.test.ts` 26/26, web `tz-source.test.ts` 8/8, core, server, web (svelte-check) and e2e typecheck clean, Biome clean on the paths.

## Not done / for the owner
- The browser used to fall back silently to its own ICU when the route refused (`resolveTz` catches), so T2's "the search fails" was really "the search quietly ran on browser zone data". The new e2e test asserts the source is `server`.
- `serverTzSet` (`tz.ts`, R2a, outside this brief) covers exactly `effectiveRange`, not range +- 400 days like the browser, so a server search has edge windows built on less look-around data than a browser search. Not changed (not my file); parity tests pass. One line in `tz.ts` would pad it if the owner wants exact parity at the edges.

## Contract changes needed
None.
