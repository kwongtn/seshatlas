# MRE E5b status: golden-case properties of the hard-fact engine (MRE.1)

Done 2026-11-12. Owns only `packages/core/src/rectify/engine/golden.test.ts` (15 tests, 19 s on this laptop). Green: that file, Biome, `@seshatlas/core` typecheck, `guard`, `portability`. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched. No engine bug surfaced: every property held on the first run. A mutation check (looking for the instant 7 h off) failed 7 of 15 tests, so the assertions are live.

## What is tested (12 golden people, the first four are the forced cases; range = birth date +-30 days; odd-numbered people leave the gender unknown, so both genders are searched)
| Property | How |
|---|---|
| Truth stays inside | every prefix size k = 0..15 of the person's facts, in the given order and two seeded orders, 12 people (about 580 derives): the true instant is in a listed window |
| Monotone shrink | along a seeded order each added true fact leaves `measure_after` no larger, the new windows inside the old ones (interval algebra), every audit row `after <= before`; all facts leave under a day of 61 |
| Order invariance | 3 subset sizes x 5 insertion orders x 12 people: `canonicalJson` of the result and `deriveInputHash` are identical |
| Selection deterministic | `selectNext`/`settleList` twice and for permuted answer order on 4 people, rank non-increasing, answered question absent; `derive` twice; `next_questions: 2` is the prefix of 5 |
| False fact | `falseFact` over year, month, day pillars and 时辰, all 12 people: 0 windows, a conflict with `weekday` in it and cause `memory`; ignoring it restores the truth and the audit says `ignored`; with a loose set no conflict is invented |
| Low input | plan 6.2 table for all 12: nothing / place only / no place (`nothing`), 时辰 only (`time_axis_only`, 120 min), pillar only (`no_range`), year only (`ok`, 365 or 366 days, truth in, a further fact narrows); a Sun fact without a place |
| Forced cases | KL 1982 (window clock UTC+8; with the old +7:30 rule added, the true rule's window is listed), Shanghai 1988 (UTC+9), Hammerfest 70 N (MC prunes, ASC set aside as `polar_latitude`, the midnight Sun cuts nothing), New York 1957 (negative epoch, UTC-4); each with every fact: truth in, under 3 h left |

ASC and MC facts are added here from K3's `ascMc` (`asc_sign`, `mc_sign`; left out within 0.02 degrees of a sign edge, and the Ascendant above 66.5 N). Seeded streams only (`mulberry32`, `permute`).

## Not covered (so nobody assumes it is)
Ranges of years (the question phase takes seconds there; E2b measured it), the 真太阳时 and other school presets, `lmt` variants, southern polar latitudes, the soft stage, browser engines (B2 runs the derive parity), a 1582-style calendar gap.

## Contract changes needed
None.

## Open questions
None for the owner.
