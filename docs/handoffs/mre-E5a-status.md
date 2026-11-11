# MRE E5a status: golden synthetic people

Done and green: `packages/core/src/rectify/testing/golden.ts` and `golden.test.ts` (8 tests; also run once with 400 people, all green).
Biome, `corepack pnpm --filter @seshatlas/core typecheck`, `corepack pnpm guard` and `portability` clean.

## What exists
- `goldenPeople(n)`: person `i` depends only on `i` (own `mulberry32(GOLDEN_SEED + i * 7919)` stream), so `goldenPeople(5)[4]` equals `goldenPeople(50)[4]`. The first four are the forced cases: `kl-1982` (01:15 on 1982-01-01, just after UTC+7:30 became +8), `shanghai-1988` (summer time, UTC+9), `hammerfest-1995` (70.66 N, midnight sun), `new-york-1957` (negative epoch). The rest: 1950 to 2005, eleven places, whole-minute instants with minute of the hour 1..58 (so no edge of an hour, a midnight or a clock span).
- Person: `{ id, label, instant, place (id p1), gender, local, zodiac_gap, facts }`. `facts` is `Record<questionId, AnswerValue>` for `GOLDEN_FACT_KEYS`: `pillar_year/month/day/hour`, `hour_branch`, `sun_state`, `weekday`, `lunar_date`, `zodiac_animal`, `yun_age`, `moon_sign`, `clock_span` (a 90 minute span), `date_span` (the local date +-60 days).
- Providers: `baziFacts` (pillars, 起运; `late_zi_next_day: true`, the `common` school), `lunarFacts` (农历, 生肖, 时辰), `zonedTimestamp` (instant from the place's clock), `wallParts` (weekday), `astronomyEngineBackend` (Moon sign), astronomy-engine `Equator`/`Horizon` (Sun).
- `degrade(person, keep, order = keep)` gives an `AnswersMap` (certain, no history, fixed `answered_at`); `permute(xs, next)` is the seeded permutation; `falseFact(person)` returns `{ key: 'weekday', entry }`, a weekday three days off, to be put over the true one; `goldenEntry(value)`; `goldenPack()` (15 questions, 12 hard kinds, parsed by `QuestionPack`, hash by `contentHash`; it does not import P1's builder, which is in the same wave).
- Tests: determinism and prefix stability; forced cases; clock stamps; every fact against an independent route (textbook pillars from the Sun's longitude and the Julian day, `lunar-typescript` directly for 农历/生肖/起运, `SearchRiseSet` for the Sun, `moonFacts` for the Moon); degrade order and subset; `permute`; `falseFact`; the pack covers the 12 kinds and every fact fits `PREDICATE_VALUE_KINDS` and the pack options.

## Notes for E5b and the kernels
- A sun fact is left out when the Sun's centre is within 0.5 degrees of -6 or -0.833; a Moon fact within 0.05 degrees of a sign edge. `degrade` skips a key with no fact. Sun is derived from the altitude of the centre (the thresholds of `sun_state`), `SearchRiseSet` is the cross-check in the test, not the generator (it cannot express -6).
- `falseFact` contradicts only a set that pins the date (year, month and day pillars together); with loose facts it only moves the search.
- `zodiac_animal` is the 生肖 of the 农历 year (正月初一). It differs from the branch of the 立春 year pillar for people born between the two (`zodiac_gap: true`, 2 or 3 in 100 (10 of 400 measured)). E1/K2a must read `zodiac_animal` on the 农历 year whatever the school, or E5b must skip `zodiac_animal` for `zodiac_gap` people. This is a decision for K2a/E1, not settled here.
- The Moon sign uses `astronomyEngineBackend` explicitly (the default of `getEphemerisBackend()`, no global state).

## Contract changes needed
None.

## Deferred
`asc_sign` and `mc_sign` facts (E5b, from K3's `ascMc`).
