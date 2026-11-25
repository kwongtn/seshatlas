# MM.4a Western timing: evidence status

Written 2026-11-24 by the Sonnet consolidator of the evidence step. Two Haiku collectors gathered the notes (code and sources); this file re-checked what matters against the cited texts and re-ran the numbers on three computation paths. Read first: `docs/handoffs/mm-contracts.md` sections 2.2, 2.3, 3, 5.6, 5.9, 6.4, 9 and `docs/ideas/more-methods.md` 5.4 and 6.4. Calculation only (P2): no meaning, advice or forecast appears here or in the draft pack.

## 1. Status
| Item | State |
|---|---|
| Evidence step (5.6) | done 2026-11-24 |
| Round R-4a (plan E3: a section for `western-timing`, E4) | **authorised and applied 2026-11-25** (SPEC 12.11 and the 12.8 paragraph; `spec-edit-log.md`) |
| Build (provider, kernel extraction, route, panel, switch) | **built 2026-11-25**: section 10 below; decisions in `docs/adr/0123-mm4a-western-timing.md` |
| Owner questions | 10 below (section 6): answered "as drafted" on 2026-11-25 (the recommended default of each, plus the new codes `TARGET_REQUIRED` and `RETURN_NOT_FOUND`) |
| MRE baseline before and after the extraction | 4 files, 76 tests pass, both times (command in section 3) |

## 2. Evidence
Tags: **CONFIRMED (source)** read in the cited text this session; **COMPUTED ONLY (method)** produced by a script, no published value; **NOT CONFIRMED** a lead only; `OWNER?` no clear common convention.
Sources (short ids): **[PTO]** Ptolemy, *Tetrabiblos*, tr. J. M. Ashmand (London: W. Foulsham, new ed.; 1st 1822), `archive.org/details/ptolemystetrabib00ptol`, OCR read 2026-11-24. **[LEO]** Alan Leo, *The Progressed Horoscope* (London: Fowler, 1906), `archive.org/details/bub_gb_OY7ZLx4jQmcC`, OCR read 2026-11-24. **[LIL]** William Lilly, *Christian Astrology* (1647), `archive.org/details/b30338724`, OCR, partly read. **[NASA]** NSSDC fact sheets (Earth, Saturn), read 2026-11-24. **[USNO]** `aa.usno.navy.mil/api/seasons?year=`, read 2026-11-24. **[WP]** English Wikipedia as a pointer only (pages named where used). **[BRE]** C. Brennan, *The Astrology Podcast* ep. 153 transcript, a practitioner's teaching (see Q8). **[REPO]** this repository.
Scripts (scratch, not in the repo): `/private/tmp/claude-501/-Users-kwongtn-seshatlas/e858a69e-a7b4-48d7-9f74-4f72f791e9d8/scratchpad/4a-xcheck/xcheck.mjs`, `usno.mjs`, `asc.mjs`, `year.mjs` (this step); collector scripts `.../scratchpad/mm-evidence/4a-compute.mjs`, `4a-compute2.mjs`, `4a-compute3.mjs`, `4a-compute5.mjs`. Paths: **M** = `sweph` 2.10.3-8 Moshier mode, **S** = `sweph` with the bundled `apps/server/ephemeris-data/` files (SWIEPH, as the server runs), **A** = `astronomy-engine` 2.1.19 (the core default and the fallback). Times are UT.

### 2.1 Common to all six techniques
| Claim | Status | Source |
|---|---|---|
| The provider reads positions only through `EphemerisBackend.body` (`lon`, `speed`, `ayanamsa` argument); no interface change is needed for returns, progressions, solar arc or profections | CONFIRMED (code) | `packages/core/src/providers/ephemeris.ts:58-69,96`; `ephemeris-astronomy.ts:19-69`; `apps/server/src/ephemeris/swiss.ts:124-139` |
| Western span is years 1000 to 3000; out of it `DATE_OUT_OF_RANGE` | CONFIRMED (code) | `providers/western.ts:363-372` (`inSpan`, `outOfSpan`), checked at `:523` and `:544` |
| `body` returns longitude in [0, 360) and speed in degrees per day (negative = retrograde) on both backends; Swiss sets `SEFLG_SPEED` | CONFIRMED (code) | `ephemeris.ts:58-69`; `swiss.ts:105,129`; `ephemeris-astronomy.ts:55-63` |
| The astronomy fallback has no houses, no sidereal longitude, no body beyond Sun to Pluto; `westernFacts` then refuses sidereal with `EPHEMERIS_UNAVAILABLE` | CONFIRMED (code) | `ephemeris-astronomy.ts:52,67-68`; `western.ts:526-532` |
| No `solcross`, `mooncross`, return or profection code exists in the repo; progressions and the true solar arc exist only inside the MRE closure | CONFIRMED (grep) | collector `4a-code.md` section 4; `rectify/soft/western/western.ts:196,208-216` |
| Root finding: the repo's convention is `wrap180(lon - target)`; it jumps at 180 degrees, so a bracket must hold less than half a turn of relative motion (Moon at most 15.4 degrees a day, so a step of 0.25 day is safe) | CONFIRMED (code) | `rectify/angles/angles.ts:126,175-176`; `western.ts:54` |
| A body that turns (Mercury to Pluto) can cross one longitude up to 3 times in a year; a scan step can step over a loop that crosses twice inside one step. The finder must also test the sign of `speed` per step and split the step at the zero of `speed` | COMPUTED ONLY (A: 6-hour sampling 1950-2050, collector `4a-code.md` 3.4) | reasoning, not a published value |
| Cost: one `body()` call is about 8 to 17 microseconds; a scan of one year at 1-day steps is about 730 calls | COMPUTED ONLY (collector `4a-code.md` 3.3) | scratch probe |
| **Typed target, no default** (contract 6.4): year or date typed by the person; never prefilled | contract | `mm-contracts.md:350` |

Errors every technique can raise (codes exist today unless marked new): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN` (`time_known` not exact or approximate: `western.ts:540`), `TARGET_REQUIRED` (**new**, contract 6.4), `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `CHART_DATA_INVALID`, `EPHEMERIS_UNAVAILABLE`, `LONGITUDE_REQUIRED` (a chart at a place is asked and the birth has no place and none was typed).

### 2.2 Per technique
| Technique | Rule and formula | Options and schools | Errors it adds |
|---|---|---|---|
| **solar-return** | The instant `t` in the target window where the Sun's tropical longitude of date equals its natal longitude: `wrap180(L(t) - L(birth)) = 0`, rising through 0. Bracket by a 0.5-day scan, bisect to the whole millisecond. The chart (positions, aspects, houses, angles) is cast for `t` at the place. Definition CONFIRMED: [LEO] p. 287, "the Solar Revolution ... is made from a map erected for the time the Sun reaches the exact degree and minute of longitude in the sign it possessed at birth". Sun never retrogrades, one crossing a year (A, M, S) | `zodiac` (tropical default; sidereal only on Swiss). A sidereal return falls 12 h 35 min after the tropical one in 2026 for the fixture birth (COMPUTED ONLY, M, collector `4a-compute.mjs`, not re-run). Place: birth place (contract) or a typed place: `OWNER?` (Q3). Which crossing "year Y" means: `OWNER?` (Q2). Convention for either: NOT CONFIRMED in a read source | `TARGET_REQUIRED`, `LONGITUDE_REQUIRED` (no place for houses) |
| **lunar-return** | Same with the Moon: `wrap180(L_moon(t) - L_moon(birth)) = 0`, 0.25-day scan. About 13 crossings a year; gaps 27.230 to 27.415 days, mean 27.332 over 12 gaps in 2026 (COMPUTED ONLY, M, S, A agree). Sidereal period 27.3217 days (CONFIRMED [NASA] Moon fact sheet, read by the collector, not re-read). The definition by analogy with the solar return: NOT CONFIRMED in a read source | Target must be a date (a year holds about 13 returns): `OWNER?` (Q2). `zodiac`, place as above | `TARGET_REQUIRED` (wrong shape: year only) |
| **planetary-return** | Body in Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, Pluto: crossings of its natal longitude. Direction = sign of `speed` at the crossing. A year can hold 1 to 3 crossings for Mars to Pluto; geocentric Mercury and Venus pass a fixed point about 1.1 to 1.2 times a year because they follow the Sun (COMPUTED ONLY, collector `4a-compute5.mjs`, approximate). Tropical periods CONFIRMED [NASA]: Saturn 10,746.940 d (sidereal 10,755.699 d), Earth 365.242 d. A heliocentric Mercury or Venus return (88 or 225 days) is **not computable** through `body` (geocentric only): do not offer it | Which pass counts: `OWNER?` (Q1), no source ranks the options. Whether Mercury and Venus are offered: `OWNER?` (Q1) | `OPTION_INVALID` (unknown body), new code for no crossing in the searched span: Q10 |
| **secondary-progression** | Progressed instant `P = birth + (target - birth) / L`, `L` = year length in days; the chart is the sky at `P` (houses and angles at `P` for the place). A day after birth stands for a year: CONFIRMED [LEO] Chapter V ("Each day after birth represents one whole year of life", OCR) and [WP] "Astrological progression" (read 2026-11-24). Starting "from the birthday of that year": [LEO] an appendix (OCR) quoting the 23rd day for the 23rd year | `progression_year_length` rows below. No read source states a year length for progressions, so "the sources differ" is NOT CONFIRMED; the rows come from arithmetic and the repo | `BIRTH_TIME_UNKNOWN`, `LONGITUDE_REQUIRED`, `DATE_OUT_OF_RANGE` (also for `P`) |
| **solar-arc** | True arc: progressed Sun minus natal Sun, `norm360(L(P) - L(birth))`, added to every natal longitude (planets and angles). Naibod arc: `age_years * 0.9856473` degrees, where 0.9856473 = 360 / 365.2422 = 0 deg 59 min 8.33 s a year, the Sun's mean daily motion. CONFIRMED [LEO] p. 261 ("the mean daily motion of the Sun to represent one year of life, and a minute to equal six days four hours", OCR; 1 minute = 6.18 days by arithmetic) and [WP] "Valentin Naboth" (0 deg 59' 8 1/3", Enarratio elementorum astrologiae, 1560; the primary text was not read). A third row, 1 degree a year (Ptolemy's value), appears in [WP] "Astrological progression" and "Valentin Naboth"; it is **not** in the contract | `solar_arc`: `true` or `naibod` (contract). Which is the common one: `OWNER?` (Q5) | as progression |
| **profection** | Age = completed birthdays at the target date (civil, birth zone). Profected house `h = (age mod 12) + 1`, counted in whole signs from the Ascendant sign (house 1 at age 0, age 12 back to house 1). Year lord = ruler of that sign from the rulership set. One sign a year CONFIRMED [PTO] Book IV chapter X, "The Periodical Divisions of Time": "the amount is to be projected from each place of prorogation, in the succession of the signs, at the rate of one sign for a year, and the lord of the last sign is to be assumed as arbiter". The Ascendant as the start, the birthday as the change, and the domicile lord: CONFIRMED [BRE] only (secondary, Q8). Valens, Anthology Book IV chapter: NOT CONFIRMED | `profection_rulers`: `traditional` (default) or `modern` (section 4). Needs the Ascendant sign, so needs a place | `LONGITUDE_REQUIRED` (no place); target before birth: ADR table |

Also in [PTO] IV.X, not built here: months are projected "twenty-eight days per sign" and days "two days and a third" per sign. This contradicts the collector's unconfirmed "2.5 days per house"; use 28 and 2 1/3 if monthly or daily profection is ever added.

### 2.3 `progression_year_length` rows (the option the contract names)
| Row id | Days | Evidence | Verdict |
|---|---|---|---|
| `tropical` | 365.2422 | [REPO] `rectify/soft/western/western.ts:40`, the project's existing choice; [NASA] Earth tropical orbit period 365.242 (CONFIRMED to 3 decimals, last updated 15 November 2024); mean tropical year 365.24219 in [WP] "Tropical year" (search snippet only, page not opened); COMPUTED ONLY: equinox to equinox 2000-2100 = 365.2423 (`year.mjs`, M) | default (Q4) |
| `julian` | 365.25 | arithmetic; a US patent text states a 1:365.25 ratio (collector, snippet only) | no source that a progression uses it: `OWNER?` |
| `sidereal` | 365.2564 | [NASA] Earth sidereal 365.256 (3 decimals CONFIRMED; the 4th decimal NOT CONFIRMED). One informal 2022 PDF (search snippet only) describes sidereal-key progressions | `OWNER?`, leave out unless asked |
| `calendar` | 365 | arithmetic only, no user found | `OWNER?`, leave out unless asked |

At age 36 the four rows move the progressed Sun by at most 0.0010 degree (tropical, julian, sidereal) and 0.0228 degree (calendar): fixture table 5.2.

## 3. Kernel extraction (MRE and the timing provider share one pure module)
**Path:** `packages/core/src/providers/western-kernel.ts` (beside `providers/western.ts`; MRE already imports from `providers/`, `western.ts:12`). **No** ephemeris import, no clock, no cache, no throw. All inputs are numbers.
```ts
export const TROPICAL_YEAR_DAYS = 365.2422; // moved verbatim from western.ts:40, with its comment
export const NAIBOD_DEG_PER_YEAR = 360 / TROPICAL_YEAR_DAYS; // 0 deg 59 min 8.33 s, the Sun's mean daily motion
export const norm360 = (x: number): number => ((x % 360) + 360) % 360; // same expression as western.ts:66
export const progressedMs = (natalMs: number, ms: number, yearDays = TROPICAL_YEAR_DAYS): number =>
  natalMs + (ms - natalMs) / yearDays; // western.ts:196
export const solarArc = (natalSun: number, progressedSun: number): number => norm360(progressedSun - natalSun); // western.ts:211
export const naibodArc = (ageYears: number): number => ageYears * NAIBOD_DEG_PER_YEAR;
export const profection = (age: number, ascIndex: number) => ({ house: (age % 12) + 1, signIndex: (ascIndex + (age % 12)) % 12 });
```
Not in the kernel (provider side, new code): the crossing finder `crossings(at, target, fromMs, toMs, stepMs)` (scan, speed-sign split, bisect to 1 ms), the instant builders, the route. Stays in MRE: `holds`, `series`, `cache`, `samples`, `MAX_SPEED`, `stepDays`, `parseRule`, `longitudeSource`, `westernInertReason`, and the local `norm360` (`:66`, used elsewhere; the kernel's copy is a deliberate one-line duplicate so that line stays untouched), `wrap180`, `dayMs`.

**Exactly what MRE changes (three edits in `packages/core/src/rectify/soft/western/western.ts`, no test file):**
1. Line 40: delete the local `const TROPICAL_YEAR_DAYS = 365.2422;` and import it from the kernel. Lines 204 and 210 keep using the name for the sampling step, unchanged.
2. Line 196: `const lifeMs = (ms: number) => progressedMs(natalMs, ms);`
3. Lines 210-211: `.map((ms) => solarArc(sunAtBirth, src.at('sun', lifeMs(ms))))`.

**Why no MRE test expectation changes.** Same literal, same IEEE operations in the same order (`natalMs + (ms - natalMs) / 365.2422`; `((x % 360) + 360) % 360`), `sunAtBirth` still computed once per call, `samples` (`:150-153`), `series`, the cache and `holds` untouched. No MRE test imports a moved name: `western.test.ts:17` imports `createWesternSoft`, `westernInertReason`, `westernSoft` from `./index.js`, and `AGE_DAYS` (`:92`) is its own literal. The only tests asserting progressed or arc values (`:131`, `:139`) and the seeded comparison (`:216`) therefore see byte-identical numbers. Stop (contract 2.3) if any of these must change: the value of the constant, the arc definition, the sampling, or a test.

**The one-line check, run before and after the extraction (same result both times, no test file in `git diff --name-only`):**
`corepack pnpm exec vitest run --testTimeout=20000 packages/core/src/rectify/soft/western packages/core/src/rectify/soft/support apps/server/src/rectify/western-soft.test.ts packages/packs/rectification.test.ts`
Baseline today (tree before any edit): **4 test files, 76 tests passed**. The four files hold `western.test.ts` (131, 139, 216, 362), `western-soft.test.ts` (87, 96, 132, 144), `support.test.ts` (kind list `:502-503`, `it.each` `:590-591`) and `rectification.test.ts` (`:262-263`, `:291-292`). Add a new `western-kernel.test.ts` that pins `progressedMs` and `solarArc` to the old inline expressions on fixed inputs (no random call: the guard forbids it).
Couplings to respect (collector `4a-code.md` 1.5): the shared module-level cache of `westernSoft` (`:266`); `natalMs` is a window midpoint in MRE and the exact birth instant here; the provider must round `progressedMs` to whole milliseconds before naming an instant or building a cache key (MRE floors only the natal instant, `:244`).

## 4. Draft pack file: `rulerships.yaml` for `packages/packs/methods/western-astrology`
Read first: `method.yaml` (adds `./rulerships.yaml` to `data:`), `orbs.yaml` (the model), `providers/western-data.ts`. The pack has **no** `schemas.yaml`; its alternatives are **presets**: a list under a top-level key, each row with an `id`, `names` and `default: true` on one row (`orbs.yaml`, `western-data.ts` presets reader). `profection_rulers` therefore takes the **id of a rulership set**: `traditional` (the row with `default: true`) or `modern`; an id the pack does not hold is `OPTION_INVALID`; the chosen id is recorded in `payload.options` and enters `cacheKey`. The payload's `pack.school` stays null for this pack (no schools). Reading rows with a per-row `source:` is harmless to the existing reader, which names the keys it reads (`western-data.ts:132-270` read, not run: add a test).
```yaml
# rulerships.yaml: the planet that rules each sign, used by the annual profection (the lord of the year). One set is chosen by
# the option `profection_rulers` (the set marked `default: true` is used otherwise). `rulers` maps each of the twelve sign ids
# (aries to pisces) to a planet id from bodies.yaml (sun to pluto). The names are shown as names only; nothing here interprets.
# Format: ADR-0051 and docs/CHART-DATA-PACKS.md. Personal sets belong in your own method pack with `adapter: western-astrology`.
rulerships:
  - id: traditional
    default: true
    names: { en: "Traditional rulers (domicile)", zh-CN: "传统守护星", zh-TW: "傳統守護星" }
    source: "Claudius Ptolemy, Tetrabiblos, tr. J. M. Ashmand (1822; public domain), Book I chapter XX (Ashmand's numbering), 'Houses of the Planets'. The same assignments for Saturn, Jupiter and Mars in William Lilly, Christian Astrology (1647), chapters VIII to X (OCR read; symbols garbled). Facts only: no text is copied."
    rulers: { aries: mars, taurus: venus, gemini: mercury, cancer: moon, leo: sun, virgo: mercury, libra: venus, scorpio: mars, sagittarius: jupiter, capricorn: saturn, aquarius: saturn, pisces: jupiter }
  - id: modern
    names: { en: "Modern rulers (Uranus, Neptune and Pluto added)", zh-CN: "现代守护星", zh-TW: "現代守護星" }
    source: "The traditional set with Uranus for Aquarius, Neptune for Pisces and Pluto for Scorpio in place of Saturn, Jupiter and Mars, as in 20th-century Western practice (English Wikipedia, 'Astrological sign', modern column, cites Hone 1978 p. 21: not read). Origin not traced; no primary source read. Facts only."
    rulers: { aries: mars, taurus: venus, gemini: mercury, cancer: moon, leo: sun, virgo: mercury, libra: venus, scorpio: pluto, sagittarius: jupiter, capricorn: saturn, aquarius: uranus, pisces: neptune }
```
**Parser requirements (new `rulerships` section in `western-data.ts`, same defaults in `western-defaults.ts`; a pack that gives none takes the built-in set, like the other sections):** exactly the twelve keys of `ZODIAC_SIGNS` (`providers/moon.ts:19-32`) and no other; every value in `WESTERN_PLANET_IDS` (`western-data.ts:12-23`; a pack cannot add a body); at most `MAX_ROWS` (64) rows; id `^[a-z][a-z0-9_-]{0,31}$`; ids unique; at most one `default`; `names` through the existing `names()` (en, zh-CN, zh-TW; no `|`, no control characters); reserved keys refused by the existing `hasForbiddenKey`. Hostile-input cases that do not apply (say so in the test): rules that start from each other in a circle and a school naming a missing table, because the rows hold no cross-references and the pack has no `schools.yaml`. Also add: `check-other.ts:138-140` already routes `western-astrology` data to `westernDataProblems`; `docs/CHART-DATA-PACKS.md` gets a Western rulerships section; the pack gets an `ATTRIBUTION.md` (it has none today: section 9); the zh names go to `docs/WORDING-REVIEW.md` for a native reader.
**Optional second file, only if the owner picks data for year lengths (Q4):** `year-lengths.yaml`, same presets pattern: `year_lengths: [ { id: tropical, default: true, days: 365.2422, names: {...}, source: "..." }, { id: julian, days: 365.25, ... } ]`, with a test that the default row equals the kernel's `TROPICAL_YEAR_DAYS` (MRE cannot read a pack).

## 5. Golden fixtures
All birth inputs are test values, not a person. Fixture birth **B**: 1990-06-15 12:00 UT; natal Sun 84.12957, Moon 345.35794, Saturn 294.03196 (M; S within 0.0001 and A within 0.0004 degrees of these). Tolerances are per backend because core tests run on A and server tests on S: Sun and Moon crossings 2 minutes, planetary crossings 15 minutes (the largest A to S spread seen was 9.5 minutes, Saturn at a station), longitudes 0.001 degree.

### 5.1 Published check (the Sun-crossing finder only)
[USNO] equinox and solstice times are the moments the Sun's longitude is 0, 90, 180 or 270 degrees: a natal Sun at those longitudes gives a solar-return fixture with a published value. Published to the minute; script `usno.mjs`.
| Natal Sun | Year | USNO (UT) | M | S | A |
|---|---|---|---|---|---|
| 0 | 2024 | 03-20 03:06 | 03:06:24 | 03:06:24 | 03:06:21 |
| 90 | 2024 | 06-20 20:51 | 20:51:00 | 20:50:59 | 20:51:06 |
| 180 | 2024 | 09-22 12:44 | 12:43:39 | 12:43:39 | 12:43:57 |
| 270 | 2024 | 12-21 09:20 | 09:20:34 | 09:20:34 | 09:20:10 |
| 0 | 2026 | 03-20 14:46 | 14:45:58 | 14:45:57 | 14:45:34 |
| 90 | 2026 | 06-21 08:24 | 08:24:30 | 08:24:30 | 08:25:08 |
| 180 | 2026 | 09-23 00:05 | 00:05:13 | 00:05:13 | 00:05:40 |
| 270 | 2026 | 12-21 20:50 | 20:50:14 | 20:50:14 | 20:50:14 |
Largest gap to the published minute: 34 s on M and S, 68 s on A. Use 1 minute on Swiss and 2 minutes on astronomy-engine.

### 5.2 COMPUTED ONLY, three paths agree, no published check
| Technique | Inputs | Expected output | Method |
|---|---|---|---|
| solar-return | B, 2026 | 2026-06-15 04:53:42 (M), 04:53:41 (S), 04:54:04 (A); one crossing in 2026 | `xcheck.mjs`, scan 0.5 d, bisection |
| lunar-return | B, natal Moon, all of 2026 | 13 crossings: 01-22 11:01, 02-18 17:47, 03-18 02:38, 04-14 12:36, 05-11 22:01, 06-08 05:46, 07-05 11:50, 08-01 17:22, 08-28 23:48, 09-25 07:56, 10-22 17:23, 11-19 02:47, 12-16 10:43 (M; S and A within 1 minute); gaps min 27.230, max 27.415, mean 27.332 d | `xcheck.mjs`, 0.25 d scan |
| planetary-return, one pass | B natal Saturn 294.03196, 2018-2021 | 2020-01-23 07:49:59 (M), 07:49:24 (S), 07:55:49 (A), direct; the only crossing | `xcheck.mjs`, 1 d scan |
| planetary-return, three passes | **a typed longitude** 265.00 (not a birth), Saturn, 2016-2018 | 2017-02-05 09:35:50 direct, 2017-06-08 16:55:20 retrograde, 2017-11-05 02:09:18 direct (M); S within 1 min; A 09:31:37, 17:04:54, 02:02:04. All three fall in calendar 2017. Test the finder `crossings(at, 265, ...)` directly, since no birth has Saturn at 265.00 | `xcheck.mjs`, collector `4a-compute3.mjs` |
| secondary-progression | B, target 2026-06-15 12:00 UT, elapsed 13,149 days (36 x 365 + 9 leap days) | age 36.00077 (365.2422), progressed moment 1990-07-21 12:01:06, progressed Sun 118.47410; julian: age 36.00000, 12:00:00, 118.47337; sidereal 365.2564: 35.99937, 11:59:05, 118.47277; calendar 365: 36.02466, **12:35:30** (the collector printed 12:36 after rounding the minute), 118.49692. Instants by plain arithmetic (`node`, same day) | `xcheck.mjs` (M, S equal to 0.00001; A within 0.0001) |
| solar-arc, true | same | 34.34454 (tropical), 34.34380 (julian), 34.34320 (sidereal), 34.36735 (calendar) degrees = progressed Sun minus 84.12957 | `xcheck.mjs` |
| solar-arc, Naibod | same, age 36.00077 | 35.48406 degrees = 36.00077 x 0.9856473 = 35 deg 29 min 02.6 s; the true arc is 1.14 degrees less | arithmetic, engine-free |

### 5.3 Hand-worked or one-engine only (nobody should read these as independently confirmed)
**Profection, hand-worked** (arithmetic of 2.2; the Ascendant is the only computed input). Test place lat 51.5, lon 0.0. Ascendant of B there: 175.423 (`houses_ex2`, whole-sign letter W, `asc.mjs`) and 175.421 (a closed formula from the sidereal time and the mean obliquity, in the same script) = Virgo 25.4 degrees. Sign index with Aries = 0: Virgo = 5.
| Target | Age | `age mod 12` | House | Sign index `(5 + age mod 12) mod 12` | Sign | Lord (traditional / modern) |
|---|---|---|---|---|---|---|
| 2026-06-15 (age 36) | 36 | 0 | 1 | 5 | Virgo | Mercury / Mercury |
| 2026-06-14 (day before the birthday) | 35 | 11 | 12 | 4 | Leo | Sun / Sun |
| year 2020 (birthday 2020-06-15) | 30 | 6 | 7 | 11 | Pisces | Jupiter / Neptune |
| 2019-06-15 | 29 | 5 | 6 | 10 | Aquarius | Saturn / Uranus |
| 2021-06-15 | 31 | 7 | 8 | 0 | Aries | Mars / Mars |
Steps for the row "year 2020": birthday of 2020 is 2020-06-15 (civil, birth zone) so completed birthdays = 2020 - 1990 = 30; 30 = 2 x 12 + 6 so the house is 6 + 1 = 7; house 7 counted from Virgo (house 1) is Virgo + 6 signs = Pisces (Virgo, Libra, Scorpio, Sagittarius, Capricorn, Aquarius, Pisces); Pisces is ruled by Jupiter in the traditional set and Neptune in the modern set ([PTO] I.20; section 4). The two sets differ only in Scorpio, Aquarius and Pisces.
**One engine, collector, not re-run:** a Lahiri sidereal solar return of B in 2026 at 2026-06-15 17:29 (M, `4a-compute.mjs`); passes per calendar year of one fixed longitude (0 Aries, 2000 to 2030): Mercury 1.13, Venus 1.19, Mars 0.55 (`4a-compute5.mjs`, approximate).
**No published value found:** any progressed, solar-arc, lunar-return or planetary-return value; any profection of a published chart. Valens's own chart (8 February 120) is NOT CONFIRMED and is not used.

## 6. Open questions for the owner
Each is a proposal of this step, not a convention, unless it says so. The contract is silent on Q1, Q2 and Q10 and the plan gives no default for any of them.
| # | Question | Options | Recommended default | Changes if the owner differs |
|---|---|---|---|---|
| 1 | Which pass counts for a planetary return, and are Mercury and Venus offered? | (a) the pass nearest the typed date, with every pass in the typed calendar year listed with its direction; (b) the first pass of the year (one practitioner; no source ranks them); (c) first to last as a window. Mercury and Venus are geocentric passes only. | (a), and the person may type a pass number to see another chart. Listing all passes keeps the provider from choosing silently (P1). Offer all eight bodies, labelled geocentric. `OWNER?` | `technique.passes` in the payload, the finder and its speed-sign split, the route query, fixture 5.2 three passes, the Compute panel |
| 2 | What does "return of year Y" mean for a typed year? | (a) the crossing nearest the birthday of Y (civil date in the birth zone); (b) the crossing inside calendar year Y (0 or 2 results possible when the return falls within about a day of 1 January: arithmetic); (c) the Moon: a date only | (a) for Sun and planets: one rule, "nearest the date", with a year standing for the birthday date; (c) for the Moon (a year holds about 13). `OWNER?`: the contract does not state this rule | target parser, `TARGET_REQUIRED` wording, the year input, 5.2 fixtures |
| 3 | Return place default | birth place (contract 6.4) or the place the person names; a relocated chart is also named by practitioners (only commercial sites said so: NOT CONFIRMED here) | birth place, and an optional typed place (decimal latitude and longitude, no geocoding) | route query, `LONGITUDE_REQUIRED` paths, panel fields |
| 4 | Progression year length default, and where the rows live | rows `tropical` 365.2422, `julian` 365.25, and optionally `sidereal`, `calendar` (2.3); rows as code constants or as `year-lengths.yaml` (P4 says data) | default `tropical` (the project's MRE value and the NASA tropical year); ship only `tropical` and `julian` unless asked; rows in a small pack file (section 4) | option values, `cacheKey`, fixture 5.2, pack file count |
| 5 | `solar_arc` default | `true` (progressed Sun minus natal Sun; what MRE computes) or `naibod`; a third row, 1 degree a year, is not in the contract | `true`; no source ranks them (`OWNER?`) | payload arc, 5.2 solar-arc rows, option list |
| 6 | Source for the modern rulers | build `modern` as in section 4 with the origin marked untraced; or leave it out until a source is named | build it (contract 6.4 names it), labelled modern, origin not traced | `rulerships.yaml` second row, `profection_rulers` values, glossary note |
| 7 | Swiss Ephemeris in `compute` | already the Western backend; no new ruling needed | confirm and close | nothing |
| 8 | Commercial astrology websites and a practitioner's transcript as pointers | the collector read three commercial astrology websites and one Vedic site; this file does not use or name them. [BRE] is a practitioner's podcast transcript | no commercial calculators, dictionaries or site pages as a source; encyclopedia pages and a practitioner's published teaching only as secondary pointers, never for a fixture value. | which claims stay NOT CONFIRMED (Ascendant start, domicile lord) |
| 9 | Ptolemy chapter citation | cite by translation and its own numbering ([PTO] Ashmand XX, XXI, XXII), or also the Loeb numbering | cite Ashmand with the edition named (section 7) | citations in the ADR and `ATTRIBUTION.md` only |
| 10 | A new code for "no crossing in the searched span" (for example a slow planet in a short span) | new `RETURN_NOT_FOUND` (contract names only `TARGET_REQUIRED` as new); reuse `DATE_OUT_OF_RANGE` (misleading); an empty `passes` list inside an `ok` state | new typed code, mapped in `REASON` (5.4) | `ChartErrorCode`, `ChartReason`, web strings, typed-state tests |

**Decisions for the ADR (not owner questions; the status file and ADR record them first, 6.4):**
| Point | Options | Proposal |
|---|---|---|
| `transit` and `transit_to_natal` halves of `westernFacts` repeat the natal half at a return | keep the usual shape, or null them | lift the natal branch (`western.ts:538-568`) into an exported `westernChartAt` and carry no transit halves |
| Solar arc has no "sky at an instant": positions are natal plus the arc | a payload from supplied longitudes | needs aspect code on given longitudes (`aspectBetween` is exported, `aspectsAmong` is not): a small export |
| Houses for a progressed chart | at the progressed instant at the birth place, or at birth | at the progressed instant |
| Birth time `approximate` | contract says exact; Western computes and flags it | follow Western |
| `deleted_at` of the new route | `ownEntity` (as `GET charts`, readable when trashed) or `liveRow` (as copy and export) | `ownEntity`, nothing leaves |
| Profection edges | birthday on 29 February; target before birth; the year boundary in the birth zone | write the rule down before building; no source read |
| Naibod age | measured with the chosen year length, rate fixed at 360 / 365.2422 | as stated; difference under 0.001 degree for the first three rows |

## 7. Corrections to the contract: there is nothing to correct
The brief said `mm-contracts.md` 6.4 and the plan cite Ptolemy I.17 to I.19 for the rulers. **They do not.** `grep -in "ptolemy\|tetrabiblos"` over `docs/handoffs/mm-contracts.md`, `docs/ideas/more-methods.md` and `docs/handoffs/mm-spec-proposal.md` returns no line (2026-11-24). The citation came with the brief, not from the files. What was verified: in the Ashmand translation [PTO] chapter XVII is "Signs Commanding and Obeying", XVIII "Signs Beholding Each Other, and of Equal Power", XIX "Signs Inconjunct", **XX "Houses of the Planets"**, XXI "The Triplicities", XXII "Exaltations". Ashmand numbers the Proem as chapter I (his tropical-signs chapter is XIV, as the existing glossary cites it, `packages/packs/guides/western-astrology-glossary/ATTRIBUTION.md:34`), so other editions number the same chapters differently. The Loeb (Robbins, 1940) numbering was **not read** and is not public domain; "I.17 to I.19" may be exactly that numbering (houses, triplicities, exaltations are three consecutive chapters): NOT CONFIRMED. So I.17 to I.19 is not shown wrong. The fix is to name the translation in every citation. Proposed **additions** (both files are the owner's or the orchestrator's; not edited here):
| File and line | Old text (exact) | New text (exact) |
|---|---|---|
| `docs/handoffs/mm-contracts.md:351` | `... \`profection_rulers\` (\`traditional\` default, \`modern\`; \`rulerships.yaml\` is added to the existing built-in \`western-astrology\` pack, which MM.4b already extends: no new adapter, no new pack folder, no pack-count change, and E8 needs no \`western-timing\` entry).` | the same, with this appended before the final full stop: `; the traditional set is Ptolemy, Tetrabiblos, tr. J. M. Ashmand (1822), Book I chapter XX (Ashmand's numbering), cited with the translation named, evidence in docs/handoffs/mm-4a-status.md` |
| `docs/ideas/more-methods.md:218` | `... the time lord comes from \`rulerships.yaml\` with \`traditional\` and \`modern\` schools). Each chart is the usual positions` | the same, with this sentence inserted between `schools).` and ` Each chart`: ` The traditional rulers are Ptolemy, Tetrabiblos, tr. J. M. Ashmand, I.20 in his numbering; the modern set has no traced source (docs/handoffs/mm-4a-status.md).` |
Also: the plan says the options are "schools" and the pack has no `schools.yaml`; the contract (6.4) already settles that as presets (section 4). The contract says the three options exist; it does not give `solar_arc` a default.

## 8. What was not verified
- Valens, *Anthology* Book IV (the chapter stating the profection rule); Dorotheus; Firmicus; Paulus; Brennan's book. The Ascendant as start, the birthday as the change and the domicile lord rest on [BRE] only (secondary).
- Naibod's 1560 text (only [LEO] and [WP]); Ptolemy's one degree a year (read only as a [WP] statement); Hone (1978) for the modern rulers; Lilly's table (pp. 101 to 104; only three planet chapters read, symbols garbled); the Gutenberg copy of Ashmand (503 at read time; the archive.org OCR was used).
- The Loeb numbering of Ptolemy (not read, not public domain).
- Any published progressed, arc, lunar-return or planetary-return value; only the Sun crossings have a published check (5.1). No second ephemeris outside `sweph` and `astronomy-engine` (both 1 arcsecond class); the Swiss documentation was not read.
- The origin of the modern rulers.
- Year lengths a progression user would choose: no source states one (2.3).
- Sub-step double crossings of a turning planet (the speed-sign split is a requirement, not tested); astronomy-engine accuracy near year 3000 (collector: Pluto about 50 ms per call, `western.ts:361-362`).
- Whether the dual-engine tolerances hold on the Docker image; no Docker build, no e2e, no `corepack pnpm check` was run. Only the four MRE test files above were run (76 pass).
- Wikipedia "Tropical year" (365.24219) and the 2022 sidereal-key PDF were seen only as search snippets.

## 9. Licence notes
| Source | Status | Used for |
|---|---|---|
| Ptolemy, tr. Ashmand (1822; the Foulsham new edition scan) | public domain (translation of 1822; the scan on archive.org) | rulers, I.20 to I.22 ordering, IV.X count. Quotes under 300 characters only |
| Leo, *The Progressed Horoscope* (1906; the scan carries Google's usage notice, a request not a copyright) | text public domain (author died 1917); scan file UNCLEAR | day for a year, Naibod, solar revolution; quotes under 300 characters only |
| Lilly, *Christian Astrology* (1647); Wellcome copy marked Public Domain (collector snippet) | public domain | second source for Saturn, Jupiter, Mars |
| [NASA] fact sheets | US government pages with no licence line: UNCLEAR for the page; numbers are facts | periods |
| [USNO] API | US government data, public domain in the US; facts only | equinox and solstice times |
| English Wikipedia pages (Astrological progression, Valentin Naboth, Astrological sign, Essential dignity, Tropical year) | CC BY-SA 4.0 text; facts and one short phrase here, none in a pack | pointers |
| [BRE] transcript | (c) its author; UNCLEAR; paraphrase only, no quote, nothing in a pack | secondary pointer |
| Rulership tables, year lengths, Naibod rate | facts only (no copyrightable expression); the YAML text is original | the pack |
| `sweph` 2.10.3-8 and the bundled Swiss data files | AGPL option (`docs/LICENSING.md:57-59`, `docs/AGENT-RULES.md:121`); fixture numbers are facts | computed fixtures |
| A Vedic-astrology page, three commercial astrology websites, a software-vendor dictionary (collector) | not used; names left out on purpose (Q8) | nothing |

**Attribution strings for the new `packages/packs/methods/western-astrology/ATTRIBUTION.md`** (the pack has none; model `bazi-default/ATTRIBUTION.md`; licence of the pack stays `CC0-1.0`):
- `rulerships.yaml`: "The assignment of the planets to the signs is a long-standing convention (facts only). The traditional set follows Claudius Ptolemy, Tetrabiblos, translated by J. M. Ashmand (London: W. Foulsham, new edition; first published 1822; translated from the Greek paraphrase of Proclus), Book I chapter XX 'Houses of the Planets', Ashmand's numbering, [Internet Archive scan](https://archive.org/details/ptolemystetrabib00ptol), public domain; Saturn, Jupiter and Mars are also checked in William Lilly, Christian Astrology (1647). The modern set gives Uranus, Neptune and Pluto the signs of Saturn, Jupiter and Mars as in 20th-century Western practice; its origin was not traced. Nothing here interprets."
- code and docs (not the pack): "Progressions and the solar arc follow Alan Leo, The Progressed Horoscope (London: Fowler, 1906) for the day for a year and the Naibod rate; Valentin Naboth, Enarratio elementorum astrologiae (1560) is named, not read. Equinox and solstice times used as test values: US Naval Observatory, Astronomical Applications Department. Positions: Swiss Ephemeris, (c) Astrodienst AG (AGPL option); astronomy-engine (MIT)."

## 10. Build (2026-11-25)

Decisions and deviations: `docs/adr/0123-mm4a-western-timing.md`. SPEC 12.11 and 12.8 (R-4a) are the text built to. The view is on-demand: never stored, bundled, copied, exported or sent to MCP; off until `charts.western_timing.enabled`.

### What exists
| Area | Where |
|---|---|
| Core | `packages/core/src/providers/western-kernel.ts` (the extracted arithmetic), `western-timing.ts` (options, target, the crossing finder `crossings`, the six techniques, payload, cache key), `western-timing-render.ts`; additive exports in `western.ts` and `western-render.ts`; the three MRE edits in `rectify/soft/western/western.ts`; the codes `TARGET_REQUIRED`, `RETURN_NOT_FOUND`; the registry entry (not a chart id); `domain/settings.ts` (group `western_timing`, `timingEnabled`); the API types and the route entry (`api/views/context.ts`, `api/routes.ts`) |
| Pack | `rulerships.yaml` (`traditional` default, `modern`) and `year-lengths.yaml` (`tropical` default, `julian`) in `packages/packs/methods/western-astrology/` (version stays 1.0.0; a new `ATTRIBUTION.md`); `parseWesternTiming` and `DEFAULT_WESTERN_TIMING` |
| Server | `context/charts-timing.ts` (the route), `routes.ts`, `chart-options.ts`, `chart-packs.ts`, `charts.ts` (two `REASON` rows), `packs/chart-choices.ts` (`year_lengths`, `rulership_sets`; new save codes `CHART_YEAR_LENGTH_UNKNOWN`, `CHART_RULERSHIP_UNKNOWN`) |
| Web | `charts/TimingPanel.svelte`, `timing.ts`, `fixes.ts`, `EntityCharts.svelte` (end of the Western tab), `settings/ChartsForm.svelte` ("Western timing" group), `sw-shared.ts` (`charts/timing` never cached), `charts.timing.*` strings (en, zh-CN, zh-TW generated) |
| Tests | core: `western-kernel.test.ts` (5), `western-timing.test.ts` (51, incl. the eight USNO fixtures), `western-timing-data.test.ts` (28), `western-timing-settings.test.ts`; server: `timing-{switch,settings,states,egress,fixtures,access}.test.ts` (81, Swiss backend, incl. the hand-worked profection table); web: `TimingPanel.svelte.test.ts` (26), `ChartsForm.timing.svelte.test.ts` (10); `e2e/tests/mm-western-timing.spec.ts` (16); `scripts/docker-western-timing-smoke.mjs` |

### Proof
- **MRE unchanged:** the one-line check of section 3 gave 4 files and 76 tests before and after the extraction, and no MRE test file is in the diff. The Western golden fixtures (`western-blocks-off`) and the no-blocks web snapshots pass untouched.
- **Fixtures.** Published: the eight USNO equinox and solstice solar returns (1 minute on Swiss, 2 on the astronomy-engine fallback). Computed on more than one path, **not published values** (named so in the tests): the solar return of fixture B (2026-06-15 04:53:41 UTC), the 2026 lunar returns, Saturn's passes, the progressed moment (1990-07-21 12:01:06) and Sun, the true arc (34.34454) and the Naibod arc (35.48406). The profection table is worked by hand, on Swiss.
- `corepack pnpm check` (2026-11-25): 10,819 of 10,820 tests passed; schemas, P1 guard, user-scope (299 statements), portability, Biome, zh-TW and every typecheck (including the web: 0 errors) were green. The one failure was the chart-outline vocabulary guard (`scripts/build-chart-outlines.test.ts`): the new zh pack names add five characters (儒 守 护 歸 護). Fixed by regenerating `packages/core/src/chartviz/outlines/{sc,tc}.generated.ts` with `corepack pnpm chart:outlines --fonts <dir>` from the pinned Noto Sans SC/TC files (fetched from the upstream commit named in the script header, sha256 checked against it; only those characters were added); the guard test passes. **A second, whole `corepack pnpm check` after that fix: exit 0, 659 test files and 10,820 tests passed, 4 skipped.**
- The whole Chromium e2e suite was run once (901 passed, 23 skipped, 4 failed): three are the `m85-perf` 4x-CPU frame budgets that fail on this machine at the commit before any MM work too, and `m85-timestack-bazi` "every unit steps" is a load flake that passes alone.
- e2e `mm-western-timing.spec.ts`: 16 of 16, and 32 of 32 with `--repeat-each=2`; with `m61-a11y` and `m61-chart-packs` 40 of 40 (Chromium). The Charts settings count in `m61-a11y.spec.ts` went from 6 groups to 7.
- Docker (OrbStack): the image built with and without the web; `docker-western-timing-smoke.mjs` (the pack rows `tropical`/`julian` and `traditional`/`modern`, switch off 404, a solar return 2026-06-15T04:53:41.747Z, profection 2020 age 30, house 7, Pisces, Jupiter / Neptune, `TARGET_REQUIRED` with `no-store`, 404 again when cleared) and the western-blocks, hebrew, mesoamerican (with its glyph step, which needs the web build), guide, chart-style and chart-PNG smokes exit 0. The image `seshatlas:mm4a` stays in OrbStack.

### Open and not verified
- **Not in SPEC:** the payload's `labels.rulership_set` and `labels.year_length` (one amendment edit, not drafted).
- A malformed query (for example `technique=nope`) gets 422 even with the switch off, because the dispatcher validates the query before the handler; a well-formed request gets the 404.
- The panel renders only when the Western chart is computable: a date-only birth shows the Western note and no panel (the route still answers `BIRTH_TIME_UNKNOWN`).
- Solar arc: the aspects among the moved points equal the natal aspects (a rigid rotation). Directed-to-natal aspects, monthly or daily profection, a heliocentric return, a wheel, a glossary and an (i) button are not built. Moments are shown in UTC.
- The profection rule rests on Ptolemy IV.X for one sign a year and on a practitioner's teaching (secondary) for the Ascendant start and the birthday; Valens was not read. No published progressed, arc or planetary-return value exists in the evidence.
- zh wording (太阳回归, 次限推运, 太阳弧, 小限, 守护星体系, 年长, 地心黄经交点, 时间推算) is in `docs/WORDING-REVIEW.md` for a native reader; 小限 is also the 紫微 name of another method and 交点 also means the lunar nodes.
- Not run: Firefox and WebKit, 390 px and forced colours by eye, a real phone, a screen reader.
