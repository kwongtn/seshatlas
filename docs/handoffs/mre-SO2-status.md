# MRE SO2 status: Western soft techniques (MRE.6)

Done 2026-11-12. No ADR named by the brief; the meaning of "held" is ADR-0110 item 4, unchanged. Accept met: 14 core tests + 4 server tests, Biome and typechecks (core, server) clean on my paths, `guard` and `portability` green, `boundary.test.ts` shows no new failure (its one failure is `rectify.saved.failed` in another area's catalog, second person). SPEC, README, `schemas/`, `types.ts`, `api.ts` untouched.

## What exists
- `packages/core/src/rectify/soft/western/western.ts` (+ `index.ts`, replacing SO1's stub whole): `westernSoft` / `createWesternSoft()` (a `SoftPredicateFn`) and `westernInertReason(rule, ctx)`.
- `western.test.ts` (14 tests): known answers built from the ephemeris and not from the evaluator (a birth instant is searched so that the natal Ascendant/MC sits on a planet that the test places itself: transit, Moon between two whole hours, opposition/Descendant, secondary progression = the Moon N days after birth at age N, solar arc), orb per precision and a coarser stated precision, a seeded brute-force cross-check (45 cases, all three kinds, 4 angles, 5 aspects, day/month/year; agrees wherever the reference is 0.4 degrees away from the orb edge, and needs more than 5 holds and 5 non-holds so it is not vacuous), refusals, cache independence. Two mutations (wrong year length, a 10x sampling step) were caught.
- `apps/server/src/rectify/western-soft.test.ts` (4 tests; a new file, not in the section 2 map, like K3's `angles-swiss.test.ts`): the built-in `rectification-soft` pack's three Western techniques score every rule of every event at day, month and year precision; astronomy-engine vs the Swiss Ephemeris, Sun to Pluto, 300 instants of 1900-2030: **worst gap 0.0051 degree** (budget used 0.02); 60 seeded cases give identical `{held, tried}` through Swiss and through the accepted alternative. [2026-11-12: `rectification-soft` was folded into `rectification-default`, ADR-0114.]

## How it works (for SO5)
- One call = one rule (`spec.rule`) or, with no `rule`, every rule of the event's category, summed. `tried` counts rules that apply; an event before the birth, a rule of another event, or a rule id the event does not use returns `NO_SCORE`.
- The natal chart is the window's MIDDLE instant (`ctx.window`). `shortcut:` a wide window is judged by its middle, not every instant in it; the shifted-window control just calls it with shifted windows. Upgrade: sample the window.
- A rule holds when, at some sample of the event's span (UTC day starts, the last day included), a listed planet (transiting; or the Sun-day-for-a-year progressed; or natal plus the progressed-Sun arc) is within the orb of a listed aspect (default conjunction + opposition) to a listed natal angle. Orb = `orb_by_precision` of `eventWhen(date, ctx.precision)`. Sampling step per planet is at most 2 x orb / its fastest speed (min 1 h for transits, 1 day for the others), so a pass through the orb is not missed; `shortcut:` an orb below about 0.3 degree for the Moon can fall between samples (built-in orbs are 1 to 2).
- Transit longitudes are cached per (source, planet, span, step), bounded at 256 entries; a result never depends on the cache. Numbers: cold 1.6 ms (day) and 13 ms (year, with the Moon); warm 0.01 to 0.06 ms per window and rule.
- Ephemeris by the technique's `requires`: `ephemeris.astronomy` reads astronomy-engine directly (same function as the backend; identical on every runner, so no mixing); `ephemeris.swiss` reads the registered backend, or the `accepts` astronomy alternative where `caps` lacks Swiss. Swiss offered but only astronomy-engine registered, or neither present, throws `PredicateError('missing_capability')`.
- Throws (never a silent drop): `no_place`, `polar_latitude` (rule names asc/dsc above `ASC_MAX_ABS_LAT`; MC/IC have no limit), `missing_capability` (`kernel.angles` or the ephemeris), `value_refused` (not an event, another technique's spec, unknown rule). SO5/E2b ask `westernInertReason` first and put the word in the audit.

## Deferred / not checked
- Only the Sun to Pluto, conjunction/opposition/square/trine/sextile and the four angles (ADR-0110 item 7). No houses, nodes, primary directions.
- Nothing here was checked against a practitioner's chart software; the known answers are internal consistency, not validation (the techniques are not validated).
- Firefox/WebKit parity of these files is B2/SO5's battery; they use no `node:`, clock, `Intl` or random source.

## Contract changes needed
None. Wording only: section 10 says the Western techniques go "through `getEphemerisBackend()`"; the astronomy path reads `engineLongitude` (the backend's own function) so that the capability set stays honest; only a Swiss-requiring technique reads the registry.
