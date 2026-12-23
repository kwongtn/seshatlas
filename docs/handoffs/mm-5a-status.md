# MM.5a Vedic core (`vedic`): evidence status

Written 2026-11-26 by the Sonnet consolidator of the evidence step, from four Haiku collectors' notes (V1 tables and names, V2 dasha, V3 panchang, V4 conventions and licence). This file re-checked what matters against downloaded text (numbers only), re-read the repository, and re-ran the arithmetic and every fixture on our own Swiss backend. **Read first:** `docs/handoffs/mm-contracts.md` (2.2, 2.3, 3, 5.1 to 5.9, 6.6 "5a Core"), `docs/handoffs/mm-6-status.md` (the model of this file), `docs/handoffs/mm-3b-status.md` section 9 and ADR-0120 (the place gate of a stored chart), ADR-0123 (root finding). Calculation only (P2): nothing here or in the draft pack says what a placement, a dignity, a dasha lord or a panchang element means for a person. Nothing under `packages/`, `apps/`, `schemas/`, `SPEC.md` or `README.md` was touched, no YAML was added to the repository (the draft pack is inside this file, section 6) and nothing was committed.

Third-party files that the collectors downloaded (repositories, scans, web pages) are untrusted data. They were read only to check a number, a name or an order; no code or text was copied and nothing from them was run. The commercial astrology SDK and API products found in search results were not read, opened or cited (plan decision of 2026-11-18, contract 5.6).

Tags: **CONFIRMED (source)** read in the cited text; **COMPUTED (method)** produced by a script here, never a published value; **NOT CONFIRMED** a lead only; **SUMMARY ONLY** a fetch tool's summary, not the page text; **OWNER?** a choice that is not clearly the common convention (contract 2.3).
Sources (short ids; read dates 2026-11-26): **[BPHS-1]** Brihat Parashara Hora Shastra, English, R. Santhanam, Ranjan Publications, 1984, vol. I (treat as in copyright). **[BPHS-2]** an English text of the same work, translator not named (Internet Archive item ParasharaHoraSastra; rights unknown; not independent of [BPHS-1] for some verses). **[BURG]** Ebenezer Burgess, Translation of the Surya-Siddhanta (1860; read in the 1935 Calcutta University reprint, archive.org item cu_pub720, public-domain mark; the reprint's introduction is not a source). **[SD]** Sewell and Dikshit, The Indian Calendar (1896; public domain by age; OCR, noisy). **[SEDOC]** the Swiss Ephemeris documentation (swisseph.htm, swephprg.htm; Appendix E quotes the Indian Astronomical Ephemeris). **[USNO]** US Naval Observatory sunrise definition (archived copy, 2019). **[PJ]** PyJHora (AGPL-3.0). **[DF]** dashaflow (MIT). **[JG]** jyotishganit (MIT). **[VV]** jyotishyamitra (MIT). **[PJS]** panchangJS (MPL-2.0). **[SA]** saravali.github.io (CC BY-SA 4.0). **[HT1]**, **[HT2]**, **[TMP]**, **[DP]**, **[ST]** five web pages read through a summarising tool (terms not read; [ST] is marked all rights reserved). **[VF]** a copyrighted panchang web page, read through a summarising tool, a cross-check only. **[WP]** Wikipedia, a pointer only and never counted as a source.
Scratch scripts (not in the repository): `/private/tmp/claude-501/-Users-kwongtn-seshatlas/e858a69e-a7b4-48d7-9f74-4f72f791e9d8/scratchpad/mm5a-run/` holds `c1.ts` to `c12.ts` (backend, sunrise, dasha, panchang and effect-size checks) and `check_yaml.py` (parses the draft YAML of section 6 as written in this file and runs the checks of 6.9). The collectors' notes are in `.../scratchpad/mm5a-evidence/` (`V1-tables.md` to `V4-conventions-licence.md`).

## 1. Status
| Item | State |
|---|---|
| Evidence step (5.6) | done 2026-11-26 |
| **Licence** (contract 2.3) | **STOPS: owner questions 1 and 2 (section 11).** The dignity, dasha and nakshatra tables were read in copyrighted English translations and in repositories; the day-part and choghadiya tables have no primary source |
| Round R-5a (E3 section 12.13, E4 the 12.8 pack-files bullet; E2 not needed) | **drafted** at the end of `docs/handoffs/mm-spec-proposal.md`, validated on a copy, **not authorised**; apply it after R-6 |
| Build | **built 2026-11-26** after the owner authorised R-5a and both licence stops (section 14) |
| Owner questions | 21, in section 11, each with a recommended answer |
| New error code | none (section 8.1); three part-level reason strings, one of them new (`no_sunrise`) |
| Existing tests changed | none expected; two existing lists gain a row by design (the provider ids in `snapshot.test.ts`, the pack-folder count) |
| Departures from contract 6.6 | five, marked in section 10 (the `running` dasha chain, the `day_begins` option, the karana-order school, the `rashi.yaml` and `year-lengths.yaml` files, the cap of the stored dasha tree at level 3) |

## 2. Scope: what 5a is and is not (contract 6.6 "5a Core")
**In 5a** (contract 6.6, quoted in substance): provider `vedic`, `requires: ['birth']`, time `'time'`, place optional but needed for the Ascendant, whole-sign houses and sunrise; **without a place the chart still gets its sidereal positions, nakshatras and dasha, and says why there are no houses**, as Western does (SPEC 12.4); the place-derived parts pass the place gate (5.5). Options `ayanamsa` (default `lahiri`), `node`, `house_system` (default whole-sign), `dasha_system`, `dasha_levels` (3 default), `year_length`. Payload: rashi and degree, nakshatra, pada and lord, houses, retrograde flag, own/exalted/debilitated state as a pack name (Q23), the Vimshottari dasha to the chosen level, and the panchang facts (tithi, nakshatra, yoga, karana, weekday; sunrise and sunset by the existing kernel; hora, choghadiya and Rahu Kaal as day-division arithmetic with the order in a pack, shown as names). Pack `vedic-default`: `dignities.yaml`, `dasha.yaml`, `nakshatras.yaml`, `panchang.yaml`, `schools.yaml`. Codes: existing.
**Not in 5a** (later slices or never; not part of this evidence step): square layouts and every picture (5f); divisional charts D2 to D60 (5b); KP, its 249-part table, Placidus cusps and ruling planets (5c); Ashtakavarga and "rule held" lines (5d); matching (5e, needs two entities); Shadbala, the yoga catalogue, combustion, aspects (graha drishti), friendship and enmity of grahas, Ashtottari (section 3.4, owner question 14), the Abhijit nakshatra (owner question 6), the outer planets and Chiron (question 17), horary, any score, verdict, remedy or forecast.

## 3. Evidence

### 3.1 The sidereal frame and the ayanamsa
| Claim | Status | Source |
|---|---|---|
| The backend gives a sidereal longitude for every body (`body({ body, jd, ayanamsa })`), sidereal houses (`houses({ ..., ayanamsa })`) and the ayanamsa itself (`ayanamsa(jd, mode)`); the six modes of `AYANAMSAS` (`lahiri`, `fagan-bradley`, `raman`, `krishnamurti`, `j2000`, `true-citra`) map to `SE_SIDM_*` constants of the same names. The astronomy-engine fallback has no sidereal zodiac, no node and no houses (`ayanamsa()` is null) | CONFIRMED (code: `providers/ephemeris.ts` 8-28, 85-106; `apps/server/src/ephemeris/swiss.ts` 38-50, 120-170; V4 1a). **Run here:** sidereal Sun, Moon, planets and both nodes equal the tropical value minus the ayanamsa to the last printed digit (23.721454 degrees at the probe of 3.1); whole-sign houses work with an ayanamsa at 64.1, 69.7 and 78.2 N (no polar fallback; the Placidus and Koch fallback of 12.4 does not touch them) and equal houses at Ayodhya | here, `c1.ts` |
| Hindu astrologers "mostly use the so-called Lahiri ayanamsha", the Western sidereal tradition the Fagan/Bradley one | CONFIRMED (the Swiss documentation's own statement, not a survey). Library defaults: Lahiri in two repositories read (VedicAstro, xalen); PyJHora's README says Lahiri while its code default is `TRUE_PUSHYA` (a mode the repository's six do not include) | V4 1d, 2b |
| The standard `SE_SIDM_LAHIRI` is the Indian Astronomical Ephemeris form: a **true** ayanamsa (it includes nutation) of 23°15'00".658 at 1956-03-21 0:00 TT (the 1985 revision of the ICRC's 23°15'00"). The separate `LAHIRI_VP285` mode carries the 285 CE zero point and `LAHIRI_ICRC` the 1955 committee's value | CONFIRMED ([SEDOC] 2.8.5 and Appendix E, V4 1b). The comment in `swiss.ts` and the note in ADR-0051 were corrected for this finding in commit `4e07ee2` (section 10) | V4 1b, 1c |
| **Published fixture, reproduced.** True Lahiri at 2019-01-01 0h UT: **24°7'5.9864"** (the first row of the 2019 table of the Indian Astronomical Ephemeris, as printed in [SEDOC] Appendix E). Our backend (`ayanamsa(julianDay(2019-01-01T00:00Z), 'lahiri')`, the default precession model) gives **24°7'5.9213"**, 0.0651 arcsecond (1.8e-5 degree) lower; with the library's `SE_SIDBIT_PREC_ORIG` flag, which the backend does not set, it gives 24°7'5.9864" exactly. At 1956-03-21 0h TT the default model gives 23°15'0.7963" against the defining 23°15'00".658 (+0.138"), exact with the flag. The **mean** Lahiri at JD 2451545.0 TT is 23°51'25.5324" in the documentation and exactly that on our library; the true value there is 23°51'11.609", 13.923" lower (nutation) | CONFIRMED published values; difference COMPUTED. A test may hold the 2019 value to **0.2 arcsecond (5.6e-5 degree)** and says in its name that the library's precession model differs from the original by that much. The effect is far below a minute of the Moon's motion (0.14" is about 0.25 s of the Moon's time) | here, `c4.ts`, `c9.ts`, `c10.ts` |
| ADR-0051 lists six J2000 values (Lahiri 23.853, Fagan-Bradley 24.736, Raman 22.407, Krishnamurti 23.756, J2000 -0.004, True Citra 23.836) | COMPUTED: our library returns exactly those (23.85322, 24.73643, 22.40692, 23.75637, -0.00387, 23.83615), so they are what the library gave, not values read in the documentation. The Lahiri figure is the true one (the documentation gives only the mean, about 23.857). The ADR note of `4e07ee2` already says so | here, `c1.ts` |
| Other ayanamsa values at the probe 1990-01-15 06:30 UT (degrees): Lahiri 23.72144, Lahiri ICRC 23.72114, Lahiri 1940 23.70667, Lahiri VP285 23.72783, Krishnamurti 23.62459, Raman 22.27514, True Citra 23.70593, Fagan-Bradley 24.60465 | COMPUTED, not published | here, `c4.ts` |
| **Effect of the choice** (11,875 births from 1930-01-01 at a fixed stride of 2.3377 days; a grid, not a random draw): the Moon's nakshatra, which is also the birth lord of the Vimshottari dasha, differs from Lahiri's in 10.8 percent of births under Raman, 6.5 under Fagan-Bradley, 0.7 under Krishnamurti and 0.1 under True Citra; the pada in 43.2, 26.9, 2.6 and 0.4 percent. The `j2000` mode (-0.004 degree, a nearly tropical frame) gives Hasta where the others give Purva Phalguni at the probe | COMPUTED | here, `c12.ts`, `c4.ts` |

### 3.2 Rashi, nakshatras, pada, dignities
| Claim | Status | Source |
|---|---|---|
| The 12 rashi, in order from 0 degrees: Mesha, Vrishabha, Mithuna, Karka, Simha, Kanya, Tula, Vrischika, Dhanu, Makara, Kumbha, Meena (BPHS prints Mesh to Meen). The lord of each sign is the classical one (Mars Mesha and Vrischika, Venus Vrishabha and Tula, Mercury Mithuna and Kanya, Moon Karka, Sun Simha, Jupiter Dhanu and Meena, Saturn Makara and Kumbha) | CONFIRMED for the names and order ([BPHS-1], [BPHS-2], [PJ], [DF]); the lordships of the Moon, Venus and Jupiter's second signs are not stated as verses in the two editions read but all libraries agree. The Sanskrit transliteration with marks is the collector's own and is not stored | V1 1, 1.2 |
| 27 nakshatras of 13°20' (800') each, four padas of 3°20' (200') each, counted from 0 degrees sidereal Aries: Ashvini ... Revati (names in the pack); the spellings of the sources differ (Aswini, Pushyami, Makha, Chitta, Sravana, Uttarabhadra ...) in letters only, never in order | CONFIRMED ([SD] "the 27th part of a circle, that is 13°20' or 800'", [BPHS-1], [BPHS-2], [PJ], [DF], [JG], MoonDasha MIT). **Index base:** [JG] counts from 0, [PJ], [DF] and [SA] from 1. The pack and the payload use the nakshatra's **key** and, where a number is shown, a 1-based number (Ashvini = 1); every fixture states its base | V1 2, V2 1.5, 5 |
| A longitude on a boundary belongs to the later part (`floor`) | CONVENTION of every source read ([JG], [DF], [PJ] code); the arithmetic is `p = floor(longitude x 3 / 10)` (0 to 107, the pada index), nakshatra index `floor(p / 4)`, pada `p mod 4 + 1`. Float note, computed here: 10, 20, 40, 120 and every multiple of 10 are exact, the other boundaries (13°20' = 40/3) are not, so exact-boundary fixtures use multiples of 10 and the others are tested a few ulps either side | here |
| **Dignity ranges** (sidereal degrees into the sign), BPHS ch. 3 verses 49 to 54: exaltation signs Aries, Taurus, Capricorn, Virgo, Cancer, Pisces, Libra for Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn; "the same degrees apply to deep fall" (so the debilitation sign is the seventh from the exaltation sign); moolatrikona: Sun Leo the first 20; Moon Taurus the rest after the first 3; Mars Aries the first 12; Mercury Virgo 15 to 20 (the first 15 are the exaltation zone, the last 10 own); Jupiter Sagittarius the first 10; Venus Libra the first 15; Saturn Aquarius as the Sun in Leo (the first 20) | CONFIRMED in [BPHS-1] and [BPHS-2] (read text, quotes in V1 7) and by [PJ]'s table, which has the same seven ranges. The two editions are not independent of each other and the translations are copyrighted or of unknown rights (owner question 1). **[DF]'s ranges differ** for five of seven (Moon 4 to 30, Mars 0 to 18, Mercury 16 to 20, Jupiter 0 to 13, Venus 0 to 10) and its own comment says "Pure BPHS has Moon 4 to 20, Mars 0 to 12, Jupiter 0 to 10, Venus 0 to 5", which the BPHS text read does not show (it says "the rest" for the Moon and "the first half" for Venus). Its source, B. V. Raman's book, was not read | V1 3, 6 D1 to D5 |
| **The two readings of an overlap.** BPHS divides a sign by degrees (the Moon in Taurus: 0 to 3 exaltation, 3 to 30 moolatrikona; Mercury in Virgo: 0 to 15 exaltation, 15 to 20 moolatrikona, 20 to 30 own). The libraries read store the exaltation of a graha **by sign** ([PJ]'s house-strength matrix, value 4 = exalted, and [DF]'s `EXALTATION` list, both by sign) and a moolatrikona range apart; **how they decide an overlap was not read.** No source read says which reading is the common one | NOT CONFIRMED; **OWNER? (question 4)** and a school (`sign-wide`) | V1 3 |
| **Nodes (Rahu, Ketu).** [BPHS-2] sl. 34 to 39 1/2: exaltation Vrishabha and Vrischika, moolatrikona Mithuna and Dhanu, own Kumbha and Vrischika ("some sages": own Kanya and Meena); [BPHS-1]: "there are different views"; [PJ]'s matrix: exalted in Taurus and Gemini, debilitated in Scorpio and Sagittarius (Ketu the reverse), moolatrikona Virgo and Pisces; [DF]: exaltation Taurus and Scorpio at 20 degrees, own Aquarius and Scorpio, no moolatrikona. **Three sources, three answers** | CONFIRMED that they differ; **OWNER? (question 3)**. The draft pack carries no node row | V1 1.1, 3, 6 D6 to D10 |
| **Abhijit.** [WP]: the 28th nakshatra from the 4th pada of Uttara Ashadha to the 1st pada of Shravana (6°40'); [BPHS-2]: "the 4th pad of Uttarashadha plus the 15th part of the beginning of Shravan" (about 4°13'); [BPHS-1]: no mention; [BURG]: the Surya Siddhanta's yogatara list leaves it out; [PJ]: a 28-star order for chakra and yoga day lists; two repositories: "Abhijit muhurta" is a time window (the 8th of 15 daytime muhurtas), a different thing | CONFIRMED that the sources give two spans and three different meanings; **OWNER? (question 6)**: not built | V1 2.1, 6 D11, D12 |

### 3.3 Vimshottari and the length of a year
| Claim | Status | Source |
|---|---|---|
| Lords in order Ketu, Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury with 7, 20, 6, 10, 7, 18, 16, 19, 17 years, **120 in all**; Ashvini belongs to Ketu, so the lord of nakshatra n (1-based) is the lord at position `(n - 1) mod 9` | CONFIRMED: BPHS ch. 46 verses 12 to 15 ([BPHS-2] English and the Sanskrit lines, V1 7 Q12 and Q13, V2 1.1 to 1.2) and [PJ], [JG], [DF], [VV], [WP]; every value agrees. **Re-checked here** against V1's 27-row table (27 of 27) | V1 2, V2 1 |
| Balance at birth: with `f` the part of the Moon's nakshatra already crossed, the first period (the lord of the nakshatra) has elapsed `f x years` and the balance is `(1 - f) x years`; the period began `f x years` before birth | CONFIRMED: BPHS 46.16 (Sanskrit, V2 1.3) and the code of [PJ], [JG], [DF], [VV]. Only the first period is prorated | V2 1.3 |
| Sub-periods: child = parent x child years / 120, in ring order starting with the parent's own lord, to any depth | CONFIRMED ([JG], [DF], [PJ] default `START_FROM_DHASA_LORD_GO_FORWARD`, [WP]; [PJ] also offers other starts, not offered here). [PJ] depth: 1 maha, 2 antara, 3 pratyantara, 4 sookshma, 5 prana (6 deha); [JG] stops at 3 | V2 1.4 |
| **Length of a dasha year.** 365.25 ([WP] and [VV] code; [VV]'s own sample output does not fit it: its 120 years span 43,829 days, 365.2417 a year, calendar arithmetic); 365.256364 ([PJ] constant, "From JHora"), 365.25636 ([JG]), 365.2563 ([DF], whose comment says Vimshottari periods are sidereal years); 365.2422 and 365.2425 (tropical, Gregorian mean); 360 (savana, [WP] citing V. B. Rele, [PJ]); [PJ]'s own default is a per-date tropical year measured from the Sun's returns. [WP] quotes a verse that defines the year as the Sun's return to its place, a sidereal year, beside the figure 365.25 (inference, not stated by a source) | CONFIRMED that every one is used; **no survey** of calculators was found, so there is no "common convention" to cite; **OWNER? (question 13)** | V2 2 |
| Cross-check of the year with a printed-book exercise (a test vector of [PJ], AGPL; the book was not read): the Mercury period of a chart born 1946-10-16 12:58 at 20°30' N, 85°50' E (+5:30), "1991-05-29 08:54:59 to 2008-05-28 17:30:47", is 6209.35819 days long = 17 x 365.256364 to 0.00001 day (V2 2.2). **Computed here**, on our backend with Lahiri: the lord at birth is Rahu (as [PJ]'s test asserts; the test's comment says the book names Mercury), and the Mercury period under the four year lengths is 1991-05-29 11:18:32 to 2008-05-28 19:54:19 local (sidereal, **+2 h 24 min at both ends**: a constant offset, which is what a Moon position about 0.7 arcsecond apart between the two programs would give, an inference); 04:29:40 to 10:29:40 (365.25, -4 h 25 min and -7 h 01 min); 1991-05-28 20:07:55 to 2008-05-27 22:56:43 (365.24219, -12 h 47 min and -18 h 34 min). The two ends move together only under the sidereal year | COMPUTED against a regression value of one program, not a published value. It supports the sidereal year as what [PJ] uses and says nothing about the book | here, `c3.ts` |
| Three more cases of the same file, computed here (Lahiri; balance in years, then as years, months of 30 days, days): chart born 1972-06-01 04:16 (+5:30, 16°15' N 81°12' E): Sun period, balance 4.74389 = **4, 8, 27.8**, expected (4, 8, 27); 1963-08-07 21:14 (+5:30, 21°27' N 83°58' E): Rahu, balance 0.03469 = **0, 0, 12.5**, expected (0, 0, 13); 1954-11-12 07:52 (+5:30, 12°30' N 78°50' E): Moon, balance 4.59168 = **4, 7, 3.0**, expected (4, 7, 3). All three agree to within one day; how the program converts years to years, months and days is not known | COMPUTED against regression values, cross-check only | here, `c3.ts`, V2 4.1 |

### 3.4 Yogini and Ashtottari
| Claim | Status | Source |
|---|---|---|
| **Yogini**, 8 lords, 36 years: Mangala (Moon) 1, Pingala (Sun) 2, Dhanya (Jupiter) 3, Bhramari (Mars) 4, Bhadrika (Mercury) 5, Ulka (Saturn) 6, Siddha (Venus) 7, Sankata (Rahu) 8. The nakshatras of each lord are those with (n + 3) mod 8 equal to the lord's number (1 to 8, 0 = 8); Ashvini is Bhramari. Sub-periods as Vimshottari | CONFIRMED by three sources that agree ([SA] CC BY-SA, [PJ], [DF]); the rule and the lists were **re-derived and compared here** (27 of 27 nakshatras, the ring with offset 3 reproduces all eight lists). A search lead that counts (N - 1) mod 8 was not read. BPHS 46.10 names the Yogini dasha but the verse gives no table | V2 3.4, D5 |
| Yogini **horizon**: one 36-year cycle ([SA]) or three, "108 years" ([DF] `YOGINI_CYCLES = 3`, [PJ] docstring) | a presentation difference of two libraries; the pack stores one cycle (question 14) | V2 D6 |
| **Ashtottari**, 8 lords, 108 years, Ketu absent: Sun 6, Moon 15, Mars 8, Mercury 17, Saturn 10, Jupiter 19, Rahu 12, Venus 21 (108); the order is BPHS 46.19 (Sanskrit as read), and the same numbers are in [PJ] and a web page [ST]. It is **block-shaped, not a ring**: each lord holds 3 or 4 consecutive nakshatras from Ardra ([PJ]: Sun 6 to 9, Moon 10 to 12, Mars 13 to 16, Mercury 17 to 19, Saturn 20 to 22, Jupiter 23 to 25, Rahu 26, 27, 1, 2, Venus 3 to 5; 4, 3, 4, 3, 3, 3, 4, 3 = 27 nakshatras) and the balance is taken over the lord's whole block, not over one nakshatra ([PJ] code) | CONFIRMED for the numbers; **disputed** for everything that decides whether and how it applies: the **applicability test** (BPHS 46.17 as read: Rahu in a kendra or kona from the lord of the Ascendant and not in the Ascendant, [PJ] the same; [SA]: "Rahu is not in Ascendant, Kendra or Trikona"; [ST]: "genuinely disputed"), the **seed** (Ardra per 46.17 and [PJ]; Krittika per [ST], a lead), the **count** (46.18 reads 4-3-4-3-4-3-4-3, 28 stars, [PJ] has 27, probably Abhijit, a hypothesis), and the **antardasha start** ([PJ]'s own comment: the book it encodes says False, the program True) | NOT CONFIRMED beyond the table; **OWNER? (question 14): later** | V2 3.1 to 3.3, D1 to D4 |
| Not tabulated (BPHS 46.1 to 20 names them): Dvadashottari, Panchottari, a 72-, 60- and 36-year system, an Ashtavarga dasha | not built | V2 3.5 |

### 3.5 Panchang: tithi, yoga, karana, vara
| Claim | Status | Source |
|---|---|---|
| **Tithi:** E = (Moon - Sun) mod 360 (apparent longitudes; the ayanamsa cancels); tithi = `floor(E / 12) + 1` (1 to 30); 1 to 15 the bright half (shukla), 16 to 30 the dark half (krishna); names Pratipada to Chaturdashi, the fifteenth Purnima (bright) or Amavasya (dark). The tithi at sunrise is the day's tithi in calendar practice; this provider reads it **at the birth instant** (drafting choice 8, question 16) | CONFIRMED ([SD] sections on the tithi and the paksha, [PJS], [PJ] test arithmetic). **Fixture, computed here** from [PJ]'s printed-book exercise (a test vector, not a published value): Moon 14°43' Leo and Sun 28°13' Capricorn give E = 196.5 and **tithi 17 (Krishna Dvitiya)**, karana 33 | V3 1, 10A; here, `c3.ts` |
| **Nakshatra of the day** is the Moon's, the same arithmetic as 3.2 | CONFIRMED | V3 2 |
| **Yoga:** S = (sidereal Sun + sidereal Moon) mod 360; yoga = `floor(S / (40/3)) + 1` (1 to 27), so it depends on the ayanamsa. The 27 names are listed by number in [BURG]'s note (1860, public domain): Vishkambha, Priti, Ayushmant, Saubhagya, Cobhana, Atiganda, Sukarman, Dhrti, (9 illegible in the OCR), Ganda, Vrddhi, Dhruva, Vyaghata, **Harshana**, Vajra, Siddhi, Vyatipata, **Variyas**, Parigha, Civa, Siddha, Sadhya, Cubha, Cukla, Brahman, Indra, Vaidhrti. [PJS] gives the same 27 with the spellings Shobhana, Shiva, Shubha, Shukla, Brahma and **Shula** for number 9; [SD]'s OCR lacks Shula, Harshana and Variyan. So 26 of 27 are in a public-domain text; number 9 rests on one repository and the Sanskrit name | CONFIRMED (26 of 27), the ninth **NOT CONFIRMED** in a public text (the name Shula is the common one). Fixtures computed here from [PJ]'s exercises: S = 72.933 gives **yoga 6 (Atiganda)**; Sun 23°50' Capricorn and Moon 17°20' Libra give S = 131.167, **yoga 10 (Ganda)** | V3 3, 10A; here, `grep` of the OCR |
| **Karana:** half a tithi (6 degrees), `floor(E / 6) + 1` (1 to 60). Seven movable names in a ring (Bava, Balava, Kaulava, Taitila, Gara, Vanij, Vishti) at karana 2 to 57 (each eight times, name at index `(n - 2) mod 7`) and four fixed: 1 Kimstughna, 58 Shakuni. **The order of the last two differs between public-domain texts:** [SD] main text ("the present practice of Western India") and [PJS] give 59 Chatushpada and 60 Naga; **[BURG] chapter II verse 67** (the Surya-Siddhanta) gives "shakuni, naga, chatushpada the third, and kinstughna" and his table lists Chatushpada as the 60th (the OCR reads Naga's number as "50th", the verse's own order is the legible evidence); [SD] footnote 1 states the same difference | CONFIRMED in two public-domain texts; **a school** (`karana-surya-siddhanta`), default the present practice (question 7). Spot checks computed here: karana 2 Bava, 8 Vishti, 32 Kaulava, 33 Taitila, 57 Vishti | V3 4, 11 (4); here |
| **Vara (weekday)** in the order Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn; the Hindu day **begins at sunrise** ([SD]: "Always remember that the Hindu week-day begins at sunrise"; [PJ] default sunrise to sunrise, option civil midnight; [DP] calendar formula). The Sanskrit names are the first of each list of [SD] (Ravi, Soma, Mangala, Budha, Guru, Sukra, Sani) | CONFIRMED; the boundary is **a convention with two readings** (option `day_begins`, question 9) | V3 5, 11 (3) |
| **Sunrise and sunset.** Common definition: the Sun's upper limb at the horizon with standard refraction, the centre 50 arcminutes (-0.8333 degree) below the horizon ([USNO]; the same constant in suncalc, astral and a panchang site). [PJ] and the Swiss header's `SE_BIT_HINDU_RISING` use the **disc centre at the geometric horizon with no refraction**. The repository's kernel `sunriseSunset` (`rectify/sun/sun.ts`, astronomy-engine `SearchRiseSet`, observer height 0) is the first | CONFIRMED (code and [USNO]); see 3.5.1 for the size of the difference | V3 6, 11 (2) |

#### 3.5.1 The kernel against the Swiss library, and the two conventions (COMPUTED)
35 cases (Ayodhya, Delhi, Chennai, Singapore, London, Oslo, Reykjavik; 1990-01-15, 1950-07-01, 2026-01-04, 2026-06-21, 2026-12-21; `c2.ts`). **Kernel (upper limb, refraction) against Swiss `rise_trans` with its default flags:** the kernel's sunrise is **later by 12 to 14 s at 1 to 28 degrees of latitude, 21 to 23 s at London, 30 to 38 s at Oslo and 41 to 75 s at Reykjavik** (the sunset earlier by the same amounts; the largest difference is 74.7 s); the cause was not investigated. **Disc centre without refraction ("Hindu rising", Swiss `SE_BIT_HINDU_RISING`) against the Swiss default:** sunrise later and sunset earlier by **227 to 270 s (about 4 minutes) in India and Singapore, 413 to 442 s at London, 595 to 707 s at Oslo and 827 to 1294 s at Reykjavik**. Sunrise and sunset from the kernel for Ayodhya (26.7922 N, 82.1998 E) on 2026-01-04: 06:50:39 and 17:21:32 IST; [VF] states 06:51 and 17:21 (SUMMARY ONLY, copyrighted, place coordinates and definition not stated): agreement to the minute with the upper-limb convention; the disc-centre convention would give 06:55 and 17:17, which disagrees. The kernel's start-dependence: the same sunrise differs by up to 1 second with the instant the search starts from (05:49:35 and 05:49:36 for one sunrise at Ayodhya), so the build anchors the search on a fixed point of the civil day (section 4, step 8).

### 3.6 Hora, the eight parts of the day, choghadiya
| Claim | Status | Source |
|---|---|---|
| **Hora:** the day's regent is found counting down from Saturn; "the regents of the hours (hora), also, occur in downward order from Saturn"; the order down from Saturn is Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon; the first hora of a day is its lord's; the day's twelve horas share sunrise to sunset equally, the night's twelve sunset to the next sunrise (unequal hours) | CONFIRMED for the order and the first hora ([BURG] chapter XII verses 78 and 79, public domain); the division of day and night into twelve unequal parts from [PJ]'s comment (one repository). **Re-derived here**: the seven first-eight lists of V3 7 equal the rule (7 of 7) and the 25th hora is the next day's lord (7 of 7) | V3 7 |
| **Rahu Kaal, Gulika, Yamaganda:** sunrise to sunset in eight equal parts, the part numbers by weekday (Sunday first): Rahu 8, 2, 7, 5, 6, 4, 3; Gulika 7, 6, 5, 4, 3, 2, 1; Yamaganda 5, 4, 3, 2, 1, 7, 6 | CONFIRMED by [PJ] (code) and [HT1] (a web table, SUMMARY ONLY) for all three, [TMP] (SUMMARY ONLY) for Gulika. **[TMP]'s Yamaganda row differs** on four weekdays (4, 5, 3, 1, 2, 7, 6). **Observed here (COMPUTED, not a source):** when the eight parts are given to the lords of the weekdays in order starting with the day's own lord, Gulika is the part of Saturn and Yamaganda the part of Jupiter on all 7 weekdays under [PJ]/[HT1]; [TMP]'s row is not the part of Jupiter on 4 of 7. No primary text for the three tables was found (question 2). [PJ] also uses Gulika as an upagraha, a different calculation, not built | V3 8 |
| **Choghadiya:** day (sunrise to sunset) and night (sunset to the next sunrise) each in eight equal slots; names Udveg, Chal, Labh, Amrit, Kaal, Shubh, Rog; the cycle of the day Udveg, Chal, Labh, Amrit, Kaal, Shubh, Rog with the day openers Udveg, Amrit, Rog, Labh, Shubh, Chal, Kaal (Sunday to Saturday); the cycle of the night Shubh, Amrit, Chal, Rog, Kaal, Labh, Udveg with the night openers Shubh, Chal, Kaal, Udveg, Amrit, Rog, Labh | CONFIRMED by [PJ] (all 14 rows of eight) and [HT2] (SUMMARY ONLY: every opener agrees). **Re-derived here**: two cycles and the openers regenerate all 14 rows of eight (14 of 14), and the day openers step by 3 and the night openers by 2 in the cycle. A search summary of another site (not fetched) said Tuesday night opens Labh and Saturday night Kaal, which contradicts the table: NOT CONFIRMED. No primary text was found. The names carry good and bad labels on the web pages ([PJ] and [HT] pages): **none is stored** (names only, Q23) | V3 9 |

### 3.7 Nodes and houses
| Claim | Status | Source |
|---|---|---|
| **Mean or true node.** True: [PJ] (code default, "to match JHora", its README, second hand), jyotisha (code). Mean: jyotishganit (code and changelog), VedicAstro (a test constant), xalen (Ketu in its CLI). The Swiss documentation names both constants and gives no default. The Western provider's default is `true` | CONFIRMED that **no common default** exists in the code read; **OWNER? (question 5)**. **Effect, computed here** (11,875 births): the rashi of Rahu differs between the two in 3.1 percent of births, the nakshatra in 7.2 and the pada in 28.7. At the probe the true node is Shravana pada 4 and the mean node Dhanishta pada 1, both in Makara. The mean node is always retrograde (speed below 0, 100 percent of 4,000 samples), the true node in 74.4 percent | V4 2, here `c1.ts`, `c12.ts` |
| **Houses.** Whole sign: "used in Hellenistic astrology and is still used in Hindu astrology" ([SEDOC] 6.2.5): the first house is the whole sign of the Ascendant, each house a sign. Others seen: equal from the Ascendant degree (VedicAstro's chart input, jyotishganit's code; its README says whole sign), KN Rao bhava chalit ([PJ]'s default), Placidus (xalen). [SEDOC]: sidereal Koch "makes no sense" | CONFIRMED that **no common default** exists across the libraries; whole sign has the Swiss documentation's statement. **Effect, computed here** (Ayodhya, eight bodies): whole-sign and equal houses give a different house number for 50.2 percent of body-house pairs and in 89.6 percent of births for at least one body | V4 3, here `c12.ts` |

### 3.8 The licence state (contract 2.3, owner questions 1 and 2)
This section states facts and inferences. **It is not legal advice.**
- **The Swiss Ephemeris** is used under its AGPL option as the project already does (`docs/LICENSING.md`); `sweph` 2.10.3-8 is `(AGPL-3.0-or-later OR LGPL-3.0-or-later)` (V4 4a). No new data file is needed for this slice (the bundled files cover 1800 to 2399, Moshier mode outside).
- **Texts read.** [BURG] (1860) and [SD] (1896) are public domain by age; the two copies are scans whose upload licence fields are set by uploaders, not by a rights holder. The Surya-Siddhanta and the BPHS Sanskrit are ancient works. **[BPHS-1] (1984) is a modern translation, treated as in copyright; the rights of [BPHS-2] are unknown.** Every table drawn from them (dignity degrees, the dasha years and order) is a **fact stated in the classical text and found in a repository, and no sentence of either translation is copied.** Whether a table of numbers read in a translation is free to ship is not settled by anything read (a US and a Berne question that V4 4d did not resolve): **owner question 1.**
- **Repositories.** [PJ] is AGPL-3.0 and ships many tables; [DF], [JG], [VV] are MIT; [PJS] is MPL-2.0. The numbers and orders were checked as text against them; no code, comment or table text was copied. The project is AGPL-3.0-or-later, so even a table taken from [PJ] would carry compatible terms; the pack is `CC0-1.0` (question 19), which is a statement about the facts, not about [PJ]'s files.
- **Web pages.** [SA] is CC BY-SA 4.0 (facts only, no text). [HT1], [HT2], [TMP] and [VF] were read through a summarising tool and their terms were not read; [VF] is "all rights reserved" and is not used as a fixture. The Rahu Kaal, Gulika, Yamaganda and choghadiya tables have **no primary text** and rest on [PJ] and these pages: **owner question 2.**
- **Names.** Sanskrit names of rashi, nakshatras, grahas, tithis, yogas, karanas and the day parts are words of a classical language; no trademark or copyright claim on any of them was found in the repositories read; one search for an Indian trademark on "Jyotish" found no standalone mark and was not checked at the register (V4 4d). The names of the choghadiya slots and of the dignities are words that carry value in the tradition's own meaning; they are shown as names with no added sentence (Q23), and no English gloss is stored.
- **Not touched, by the brief:** any commercial astrology SDK or API and its documentation (RoxyAPI and similar), Jagannatha Hora (closed freeware).

## 4. The algorithm (what the provider computes)
Input: `birth.datetime` as an instant (`exact` or `approximate`, computed and flagged as Western does), `birth.tz`, the optional `birth.location` (`lat`, `lon`), and the as-of instant (`asOfOf(input, opts)`, used by one block only). All steps are pure core code over `EphemerisBackend` and the sun kernel (no clock, no random call, no `node:` import).
1. **Guards.** The birth year outside 1000 to 3000: `DATE_OUT_OF_RANGE`. `backend.ayanamsa(jd, mode)` null (the astronomy-engine fallback has no sidereal zodiac): `EPHEMERIS_UNAVAILABLE` for the whole chart.
2. **Nine grahas.** For Sun, Moon, Mars, Mercury, Jupiter, Venus and Saturn: `body({ body, jd, ayanamsa })` (sidereal longitude and speed). Rahu is `${node}_node` (`true` or `mean`) with the ayanamsa; Ketu is Rahu plus 180 degrees, with Rahu's speed. A body the backend cannot answer is `EPHEMERIS_UNAVAILABLE` for the whole chart (never a chart without Rahu and Ketu). `retrograde` is `speed < 0`, as in 12.4 (so the true node is shown direct in about a quarter of the instants, the mean node never).
3. **Rashi, nakshatra, pada.** All on the unrounded longitude, a boundary belonging to the later part: `rashi = floor(longitude / 30) + 1`; the pada index `p = floor(longitude x 3 / 10)` (0 to 107); nakshatra `floor(p / 4) + 1`; pada `p mod 4 + 1`. Longitudes and degrees are shown rounded to 4 decimals. The nakshatra lord is the lord at ring position `(first_nakshatra_lord + nakshatra - 1) mod ring length` of the chosen dasha table (so a Yogini chart names yoginis).
4. **Dignity.** The first row of the school's dignity table for that graha whose sign is the graha's rashi and with `from <= degree < to`; none holds is `null`. Rahu and Ketu have no rows and so no dignity.
5. **Ascendant and houses (place).** `houses({ jd, lat, lon, system, ayanamsa })` with `system` `whole-sign` (default) or `equal`; the lagna is the Ascendant, with its rashi, degree, nakshatra, pada and lord. The house of a longitude is the index of the cusp interval that holds it (cusp 1 first, the last interval wrapping), so one rule serves both systems (whole-sign cusps are the sign starts). No place: `lagna` and `houses` are `{ status: 'unavailable', reason: 'location_required' }` and every `house` is `null`; the place withheld by the gate: the same with `place_withheld`.
6. **Dasha** (section 3.3 formulas). Let `x = longitudeMoon x 3 / 40`, `k = floor(x)`, `f = x - k`, ring position `r = (first + k) mod n`. Period lengths are `years x year_length_days x 86,400,000` ms. Period 0 is the lord at `r`, begun `f x length` before the birth and ending `(1 - f) x length` after it; periods 1 to n-1 follow in ring order, each beginning where the last ended: one pass through the ring (120, or 36, years from the first start, which lies before the birth). The balance is `{ years: (1 - f) x years, days }`. A period of the next level is the parent's length times the sub-lord's years over `total_years`, the sub-lords in ring order from the parent's own lord (`sub_start: parent`); the last child ends where the parent ends. The stored tree goes to level `min(dasha_levels, 3)` (9, 81 and 729 rows at levels 1, 2 and 3, 819 in all). `running` is the chain of periods that hold the as-of instant, one for each level up to `dasha_levels` (so levels 4 and 5 exist only here, never as a tree: a full tree is 6,561 and 59,049 rows at those levels); it is `null` when the as-of instant lies before the first start or after the last end. Instants are UTC, whole seconds.
7. **Panchang at the birth instant** (not at sunrise: drafting choice 8). `E = (tropical Moon - tropical Sun) mod 360` (the ayanamsa cancels); tithi `floor(E / 12) + 1`, karana `floor(E / 6) + 1`; `S = (sidereal Sun + sidereal Moon) mod 360`; yoga `floor(S x 3 / 40) + 1`; the Moon's nakshatra and pada of step 3. Names come from the pack (karana by the school's table).
8. **The Vedic day (place; sunrise convention).** The sun kernel's `sunriseSunset(lat, lon, start)` returns the first rise and first set within 24 h after `start` and moves by up to 1 s with `start`, so the build anchors each civil day: `L(c)` = the Sun's lower transit (hour angle 12 h) first after local mean midnight of civil day `c` minus 6 h (`SearchHourAngle(Body.Sun, observer, 12, ...)`, the library the kernel uses, as the Hebrew provider anchors on the upper transit), the sunrise `r(c)` = the first rise after `L(c)` and the sunset `s(c)` the first set after `r(c)`. The Vedic day of the instant `t` is the day of the last `r(c)` at or before `t` among the civil days `c - 2` to `c + 2`; `r0` is that sunrise, `s0` its sunset and `r1` the next sunrise. No sunrise (polar day or night) is `{ status: 'unavailable', reason: 'no_sunrise' }` for the weekday under `sunrise` and for the whole `day` block. **Prototype, COMPUTED, not a published value** (`c8.ts`): 8 places (Ayodhya, London, Oslo, Reykjavik, Tromso, Singapore, Wellington, Kiritimati) by 5 start dates by 3 days in 10-minute steps, 17,280 instants: `r0 <= t < r1` always, the sunrise changes exactly three times in three days, and the only holes are the 1,296 instants of Tromso in polar night or midnight sun. A first prototype that took the first rise after `t - 24 h` also gave no violation but found three false holes at the September equinox at Oslo, Reykjavik and Tromso (the previous sunrise lay just over 24 h back): that is why the anchored form is the recommended one.
9. **Weekday.** `day_begins: sunrise` (default): the weekday of the date of `r0` in `birth.tz`; `midnight`: the weekday of the civil date of the birth in `birth.tz` (needs no place). Index 0 is Sunday.
10. **Hora.** Day length `D = s0 - r0`, night length `N = r1 - s0`. Before `s0`: `i = floor((t - r0) / (D / 12))`; after: `i = 12 + floor((t - s0) / (N / 12))` (0 to 23). The lord is the hora cycle at `(position of the weekday's lord + i) mod 7` (the first hora is the day's lord). The payload holds the index (1 to 24), the lord and the hora's start and end.
11. **The eight parts.** For Rahu Kaal, Gulika and Yamaganda with part number `q` for the weekday of the Vedic day: from `r0 + (q - 1) x D / 8` to `r0 + q x D / 8`. The payload holds the three windows and **no flag that says whether the birth is inside one** (that would be a verdict-adjacent fact, Q21; the reader has both instants).
12. **Choghadiya.** Before `s0` the day cycle with slot `j = floor((t - r0) / (D / 8))` (0 to 7), after it the night cycle with `j = floor((t - s0) / (N / 8))`; the name is `cycle[(opener[weekday] + j) mod 7]`; the payload holds the period (`day` or `night`), the slot (1 to 8), the name and the slot's start and end.
13. **Record** the backend and its version (and `astronomy-engine` when a sun time was computed) in `library`, the resolved options, the pack `{ id@version, hash, school }` and the names the render needs in `labels`.
Cost: about 13 `body()` calls, one `houses()` call, about 12 kernel calls and 819 period rows (a millisecond or two on Swiss).

## 5. Disagreements and choices, each with a recommended default
| # | Item | What differs | Recommended default | Where it goes |
|---|---|---|---|---|
| 1 | Dignity: overlap of exaltation and moolatrikona (Moon in Taurus, Mercury in Virgo) | BPHS divides the sign by degrees; the libraries store exaltation by sign (their precedence was not read) | by degrees (the text read; each degree has one name) | **school** `sign-wide`; owner question 4 |
| 2 | Moolatrikona ranges | [DF] differs from BPHS and [PJ] for five of seven; its comments contradict its code | BPHS and [PJ] | [DF] not shipped; owner question 4 |
| 3 | Dignity of Rahu and Ketu | three sources, three answers; BPHS-1 says "different views" | none (no row) | owner question 3 |
| 4 | Abhijit | two spans (6°40' and about 4°13') and three meanings | not built; 27 nakshatras | owner question 6 |
| 5 | Mean or true node | no common default in the code read; true in [PJ] and jyotisha, mean in jyotishganit, VedicAstro (test), xalen (Ketu) | `true` (as the Western provider) | **option**; owner question 5 |
| 6 | House system | whole sign (Swiss documentation; "still used in Hindu astrology"), equal (VedicAstro, jyotishganit code), KN Rao bhava chalit ([PJ]), Placidus (xalen) | `whole-sign`; `equal` offered; others refused | **option**; owner question 11 |
| 7 | Yamaganda table | [PJ] = [HT1] against [TMP] on four weekdays | [PJ] = [HT1] (also the part of Jupiter by the check of 3.6) | [TMP] not shipped; owner question 8 |
| 8 | Sunrise convention | upper limb with refraction ([USNO], the kernel, suncalc, astral) against disc centre without refraction ([PJ], `SE_BIT_HINDU_RISING`); about 4 minutes in India, 7 at London, 10 to 12 at Oslo | the kernel's (upper limb, refraction) | not offered as an option (it needs a change to the kernel's signature, contract 2.3); owner question 10 |
| 9 | Karana 59 and 60 | Chatushpada 59 and Naga 60 ([SD] main text, [PJS]) against Naga 59 and Chatushpada 60 ([BURG] verse 67, [SD] footnote) | present practice (Chatushpada 59) | **school** `surya-siddhanta-karana`; owner question 7 |
| 10 | Weekday boundary | sunrise ([SD], [PJ] default) against civil midnight ([PJ] option, calendar formulas) | `sunrise` | **option** `day_begins`; owner question 9 |
| 11 | Year length of a dasha | 365.25, 365.2563 to 365.256364, 365.2422, 360 | `sidereal` 365.256364 | **option** with a pack table of four rows; owner question 13 |
| 12 | Dasha systems | Vimshottari solid; Yogini solid (3 sources); Ashtottari table solid but applicability, seed, count and sub-period start disputed | Vimshottari default; Yogini a school; Ashtottari later | **school** `yogini`; owner question 14 |
| 13 | Yogini horizon | one 36-year cycle ([SA]) or three ([DF], [PJ]) | one | owner question 14 |
| 14 | Finer dasha levels (sookshma, prana) | full trees are 6,561 and 59,049 rows; the contract says "off and marked not in common use" | stored tree to level 3; levels 4 and 5 only in the `running` chain at the as-of instant, marked "not in common use" | **departure** (section 10); owner question 15 |
| 15 | Which instant the panchang is read at | the birth instant (a birth chart) or sunrise (calendar practice, [SD]) | the birth instant | drafting choice 8; owner question 16 |
| 16 | Hora, Rahu Kaal, choghadiya in 5a | the contract says they ship, as arithmetic with the order in a pack | ship them, windows and slot names only, no "birth inside" flag, no labels | owner question 2 (the tables have no primary text) |
| 17 | Ayanamsa modes | the six of `AYANAMSAS`; PyJHora's own default, `TRUE_PUSHYA`, and the Lahiri variants are not in the interface | the six; default `lahiri`; no addition (an interface change, contract 2.3) | owner question 12 |
| 18 | Which bodies | nine grahas; Uranus, Neptune, Pluto, Chiron are not Jyotish grahas | nine | owner question 17 |
| 19 | The index base | [JG] 0-based, [PJ], [DF], [SA] 1-based | 1-based numbers, keys for names; every fixture states its base | settled by convention (no school) |
| 20 | Mean or true ayanamsa | the standard Lahiri is true (nutation included); [VF] states a value 0.0055 degree above ours and [PJS]'s sample is 1.7" above ours | the library's standard mode, whatever its own kind; the value in degrees is recorded in `options` | no school; the unexplained 20 arcseconds are listed in section 12 |

## 6. Draft pack `vedic-default` (NOT written to `packages/`)
Licence `CC0-1.0` (question 19). Parser notes (to be `packages/core/src/providers/chart-data-vedic.ts`, after `chart-data-bazi.ts`): `filesByName(files, ['schools','rashi','nakshatras','dignities','dasha','year-lengths','panchang'], issues)` runs `hostile` (reserved keys, 200,000 values); each table file has the top key `tables`, a map of table ids (`^[a-z][a-z0-9-]{0,39}$`, at most 60 entries); `year-lengths.yaml` has the top key `year_lengths`, a list, the shape of the Western pack's file of the same name; sequences are lists, because a map keyed by the numbers 1 to 60 fails the id pattern; `name` and `source` are read as in `head()`; `schools.yaml` by `schoolsOf` and `pickSchool`; `contentHash` is `pack.hash`. A school names the tables it changes (`dignities`, `karana`, `dasha`) and the conventions it presets; a kind with one table is used as it is. The code knows closed sets that a pack cannot extend (12.8): the four dignity names, the one `sub_start` value (`parent`), and the two conventions `dasha_system` and `day_begins`. The hand-written files are listed in `method.yaml`; the pack folder is `packages/packs/methods/vedic-default/` with an `ATTRIBUTION.md` (section 13) and a section in `docs/CHART-DATA-PACKS.md` with `# example-pack:` blocks.

### 6.1 `method.yaml`
```yaml
schema: seshatlas/method/v1
id: vedic-default
version: 1.0.0
name: { en: "Vedic (Jyotish): rashi, nakshatras, dignities, dasha and panchang tables" }
description: { en: "The twelve rashi, the 27 nakshatras, the dignity of a graha in a sign (as a name), the Vimshottari and Yogini dasha tables, four lengths of a year, and the panchang tables (tithi, yoga, karana, weekday, hora, Rahu Kaal, Gulika, Yamaganda, choghadiya), written out as data with named conventions. Names and numbers only; nothing is interpreted." }
publisher: builtin
license: # owner question 1: the Vimshottari and dignity tables rest on texts that were read in copyrighted translations
  spdx: "CC0-1.0"
  note: "Names, numbers and the arithmetic of the tables only. The classical figures (dignity degrees, dasha years, the order of the lords) are facts that two or more independent works give; no sentence of any translation is copied. Each table cites its own sources. See ATTRIBUTION.md."
adapter: vedic
input_kind: chart
data:
  - ./schools.yaml
  - ./rashi.yaml
  - ./nakshatras.yaml
  - ./dignities.yaml
  - ./dasha.yaml
  - ./year-lengths.yaml
  - ./panchang.yaml
```

### 6.2 `rashi.yaml`
```yaml
# rashi.yaml: the twelve sidereal signs in order from 0 degrees. Plain Latin spellings of the Sanskrit names; nothing about a sign is stored here
# (the classical lord of a sign is the graha whose "own" rows name it in dignities.yaml). The Western sign names come from the Western catalogue.
# Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-rashi/v1
tables:
  default:
    name: { en: "The twelve rashi" }
    source: "The order and the twelve names (Mesh to Meen, with the Western sign each stands for) in two English editions of Brihat Parashara Hora Shastra (R. Santhanam, 1984, vol. I; and an English text of an unnamed translator), read 2026-11-26. The spellings are the common Latin letters of the Sanskrit names (the editions print Mesh, Vrishabh and so on); the Sanskrit transliteration with marks was not verified against a read source and is not stored."
    rashis:
      - { id: mesha, latin: Mesha }
      - { id: vrishabha, latin: Vrishabha }
      - { id: mithuna, latin: Mithuna }
      - { id: karka, latin: Karka }
      - { id: simha, latin: Simha }
      - { id: kanya, latin: Kanya }
      - { id: tula, latin: Tula }
      - { id: vrischika, latin: Vrischika }
      - { id: dhanu, latin: Dhanu }
      - { id: makara, latin: Makara }
      - { id: kumbha, latin: Kumbha }
      - { id: meena, latin: Meena }
```

### 6.3 `nakshatras.yaml`
```yaml
# nakshatras.yaml: the 27 nakshatras of equal width (13 degrees 20 minutes, four padas of 3 degrees 20 minutes) from 0 degrees sidereal Aries.
# `count` and `padas` are the division; the width is 360 / count and the pada 360 / (count x padas). No 28th (Abhijit) nakshatra is stored (owner question 6).
# The dasha lord of a nakshatra is not stored here: it follows from the dasha table (dasha.yaml). Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-nakshatras/v1
tables:
  default:
    name: { en: "27 nakshatras" }
    source: "The 27 names in the order from Ashvini to Revati and the equal width of 13 degrees 20 minutes: two English editions of Brihat Parashara Hora Shastra (read 2026-11-26), Sewell and Dikshit, The Indian Calendar (1896, public domain; the 27th part of a circle, 13 degrees 20 minutes, in the explanation of the nakshatra and yoga tables), and the tables of PyJHora (AGPL-3.0), dashaflow (MIT) and MoonDasha (MIT). The spellings are the common Latin letters (the editions spell the same names differently: Aswini, Pushyami, Makha, Chitta, Sravana and so on)."
    count: 27
    padas: 4
    nakshatras:
      - { id: ashvini, latin: Ashvini }
      - { id: bharani, latin: Bharani }
      - { id: krittika, latin: Krittika }
      - { id: rohini, latin: Rohini }
      - { id: mrigashira, latin: Mrigashira }
      - { id: ardra, latin: Ardra }
      - { id: punarvasu, latin: Punarvasu }
      - { id: pushya, latin: Pushya }
      - { id: ashlesha, latin: Ashlesha }
      - { id: magha, latin: Magha }
      - { id: purva-phalguni, latin: Purva Phalguni }
      - { id: uttara-phalguni, latin: Uttara Phalguni }
      - { id: hasta, latin: Hasta }
      - { id: chitra, latin: Chitra }
      - { id: swati, latin: Swati }
      - { id: vishakha, latin: Vishakha }
      - { id: anuradha, latin: Anuradha }
      - { id: jyeshtha, latin: Jyeshtha }
      - { id: mula, latin: Mula }
      - { id: purva-ashadha, latin: Purva Ashadha }
      - { id: uttara-ashadha, latin: Uttara Ashadha }
      - { id: shravana, latin: Shravana }
      - { id: dhanishta, latin: Dhanishta }
      - { id: shatabhisha, latin: Shatabhisha }
      - { id: purva-bhadrapada, latin: Purva Bhadrapada }
      - { id: uttara-bhadrapada, latin: Uttara Bhadrapada }
      - { id: revati, latin: Revati }
```

### 6.4 `dignities.yaml`
```yaml
# dignities.yaml: the dignity of a graha at a sidereal longitude, as a NAME and nothing more (a tradition's own word, shown with no sentence). A row says: the graha `graha`,
# in rashi number `sign` (1 = Mesha), from `from` (inclusive) to `to` (exclusive) degrees into the sign, has the dignity `name` (`exalted`, `debilitated`, `moolatrikona`, `own`).
# The dignity of a graha is the name of the FIRST row of that graha that holds; none holds = no name. Rahu and Ketu have no row (owner question 3). Degrees and signs only.
# Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-dignities/v1
tables:
  bphs-degrees:
    name: { en: "By degrees of the sign, as the text divides it" }
    source: "Brihat Parashara Hora Shastra chapter 3, verses 49 to 54, in two English editions (R. Santhanam, Ranjan Publications, 1984, vol. I; and an English text of an unnamed translator), read 2026-11-26: the signs of exaltation (Aries, Taurus, Capricorn, Virgo, Cancer, Pisces, Libra for the Sun to Saturn), 'the same degrees apply to deep fall' (so the fall is the seventh sign from the exaltation), and for each graha the share of a sign that is moolatrikona and the share that is own: Sun Leo the first 20 degrees; Moon Taurus the rest after the first 3 degrees of exaltation; Mars Aries the first 12; Mercury Virgo the first 15 degrees exaltation zone, the next 5 moolatrikona, the last 10 own; Jupiter Sagittarius the first third; Venus Libra the first half; Saturn Aquarius as the Sun in Leo (the first 20). The own signs that the verses of those editions do not name (the Moon's Cancer, Venus's Taurus, Jupiter's Pisces) are the classical lordships that PyJHora (AGPL-3.0, const.py, read 2026-11-26) and dashaflow (MIT) give and the editions do not state as verses; the second own signs of Mars, Mercury and Saturn follow from statements in the editions about the sons of those grahas. The seven ranges equal those of PyJHora. dashaflow (MIT) gives other ranges for Moon, Mars, Mercury, Jupiter and Venus and its own comments contradict its code; it is not used (mm-5a-status.md 3.2). Facts only: no sentence of any edition is copied."
    rows:
      - { graha: sun, sign: 1, from: 0, to: 30, name: exalted }
      - { graha: sun, sign: 5, from: 0, to: 20, name: moolatrikona }
      - { graha: sun, sign: 5, from: 20, to: 30, name: own }
      - { graha: sun, sign: 7, from: 0, to: 30, name: debilitated }
      - { graha: moon, sign: 2, from: 0, to: 3, name: exalted }
      - { graha: moon, sign: 2, from: 3, to: 30, name: moolatrikona }
      - { graha: moon, sign: 4, from: 0, to: 30, name: own }
      - { graha: moon, sign: 8, from: 0, to: 30, name: debilitated }
      - { graha: mars, sign: 10, from: 0, to: 30, name: exalted }
      - { graha: mars, sign: 1, from: 0, to: 12, name: moolatrikona }
      - { graha: mars, sign: 1, from: 12, to: 30, name: own }
      - { graha: mars, sign: 8, from: 0, to: 30, name: own }
      - { graha: mars, sign: 4, from: 0, to: 30, name: debilitated }
      - { graha: mercury, sign: 6, from: 0, to: 15, name: exalted }
      - { graha: mercury, sign: 6, from: 15, to: 20, name: moolatrikona }
      - { graha: mercury, sign: 6, from: 20, to: 30, name: own }
      - { graha: mercury, sign: 3, from: 0, to: 30, name: own }
      - { graha: mercury, sign: 12, from: 0, to: 30, name: debilitated }
      - { graha: jupiter, sign: 4, from: 0, to: 30, name: exalted }
      - { graha: jupiter, sign: 9, from: 0, to: 10, name: moolatrikona }
      - { graha: jupiter, sign: 9, from: 10, to: 30, name: own }
      - { graha: jupiter, sign: 12, from: 0, to: 30, name: own }
      - { graha: jupiter, sign: 10, from: 0, to: 30, name: debilitated }
      - { graha: venus, sign: 12, from: 0, to: 30, name: exalted }
      - { graha: venus, sign: 7, from: 0, to: 15, name: moolatrikona }
      - { graha: venus, sign: 7, from: 15, to: 30, name: own }
      - { graha: venus, sign: 2, from: 0, to: 30, name: own }
      - { graha: venus, sign: 6, from: 0, to: 30, name: debilitated }
      - { graha: saturn, sign: 7, from: 0, to: 30, name: exalted }
      - { graha: saturn, sign: 11, from: 0, to: 20, name: moolatrikona }
      - { graha: saturn, sign: 11, from: 20, to: 30, name: own }
      - { graha: saturn, sign: 10, from: 0, to: 30, name: own }
      - { graha: saturn, sign: 1, from: 0, to: 30, name: debilitated }
  sign-wide:
    name: { en: "By the whole sign" }
    source: "As the first table, except that the exaltation of the Moon in Taurus and of Mercury in Virgo holds for the whole sign, so their moolatrikona ranges are not reached (the Moon's rows after the first three degrees and Mercury's 15 to 20 degrees are left out). PyJHora (AGPL-3.0) and dashaflow (MIT) store the exaltation of a graha by sign, and their handling of an overlap with a moolatrikona range was not read (mm-5a-status.md 3.2); no source read states which of the two readings is the common one."
    rows:
      - { graha: sun, sign: 1, from: 0, to: 30, name: exalted }
      - { graha: sun, sign: 5, from: 0, to: 20, name: moolatrikona }
      - { graha: sun, sign: 5, from: 20, to: 30, name: own }
      - { graha: sun, sign: 7, from: 0, to: 30, name: debilitated }
      - { graha: moon, sign: 2, from: 0, to: 30, name: exalted }
      - { graha: moon, sign: 4, from: 0, to: 30, name: own }
      - { graha: moon, sign: 8, from: 0, to: 30, name: debilitated }
      - { graha: mars, sign: 10, from: 0, to: 30, name: exalted }
      - { graha: mars, sign: 1, from: 0, to: 12, name: moolatrikona }
      - { graha: mars, sign: 1, from: 12, to: 30, name: own }
      - { graha: mars, sign: 8, from: 0, to: 30, name: own }
      - { graha: mars, sign: 4, from: 0, to: 30, name: debilitated }
      - { graha: mercury, sign: 6, from: 0, to: 30, name: exalted }
      - { graha: mercury, sign: 3, from: 0, to: 30, name: own }
      - { graha: mercury, sign: 12, from: 0, to: 30, name: debilitated }
      - { graha: jupiter, sign: 4, from: 0, to: 30, name: exalted }
      - { graha: jupiter, sign: 9, from: 0, to: 10, name: moolatrikona }
      - { graha: jupiter, sign: 9, from: 10, to: 30, name: own }
      - { graha: jupiter, sign: 12, from: 0, to: 30, name: own }
      - { graha: jupiter, sign: 10, from: 0, to: 30, name: debilitated }
      - { graha: venus, sign: 12, from: 0, to: 30, name: exalted }
      - { graha: venus, sign: 7, from: 0, to: 15, name: moolatrikona }
      - { graha: venus, sign: 7, from: 15, to: 30, name: own }
      - { graha: venus, sign: 2, from: 0, to: 30, name: own }
      - { graha: venus, sign: 6, from: 0, to: 30, name: debilitated }
      - { graha: saturn, sign: 7, from: 0, to: 30, name: exalted }
      - { graha: saturn, sign: 11, from: 0, to: 20, name: moolatrikona }
      - { graha: saturn, sign: 11, from: 20, to: 30, name: own }
      - { graha: saturn, sign: 10, from: 0, to: 30, name: own }
      - { graha: saturn, sign: 1, from: 0, to: 30, name: debilitated }
```

### 6.5 `dasha.yaml`
```yaml
# dasha.yaml: the dasha tables. A table is a ring of lords, each with its years; `first_nakshatra_lord` is the position in the ring of the lord of nakshatra 1 (Ashvini),
# and the lord of nakshatra n (1 to 27) is the lord at position (first_nakshatra_lord + n - 1) modulo the length of the ring. The first period at birth is the lord of the Moon's nakshatra,
# of which the part not yet passed is the balance (its share of the nakshatra not yet crossed, times the lord's years); the periods then follow in the ring.
# A period at the next level is the parent's length times the sub-lord's years over `total_years`, the sub-lords in ring order from `sub_start` (`parent` = from the parent's own lord).
# Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-dasha/v1
tables:
  vimshottari:
    name: { en: "Vimshottari (120 years)" }
    source: "The order of the lords from Ketu (Ashvini = Ketu, then Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury) and the years 7, 20, 6, 10, 7, 18, 16, 19, 17 (120 in all): Brihat Parashara Hora Shastra chapter 46 verses 12 to 15 (the English text of an unnamed translator, Internet Archive item ParasharaHoraSastra, and the Sanskrit lines of the same verses on a web page, read 2026-11-26), and the tables of PyJHora (AGPL-3.0), jyotishganit (MIT), dashaflow (MIT) and jyotishyamitra (MIT), which agree on every value (read 2026-11-26). The balance and the sub-period rules: the same verses (46.16) and the same four libraries; no disagreement on the rule, only on the length of a year (year-lengths.yaml)."
    total_years: 120
    first_nakshatra_lord: 0
    sub_start: parent
    lords:
      - { id: ketu, years: 7 }
      - { id: venus, years: 20 }
      - { id: sun, years: 6 }
      - { id: moon, years: 10 }
      - { id: mars, years: 7 }
      - { id: rahu, years: 18 }
      - { id: jupiter, years: 16 }
      - { id: saturn, years: 19 }
      - { id: mercury, years: 17 }
  yogini:
    name: { en: "Yogini (36 years)" }
    source: "Eight lords with 1 to 8 years (36 in all), each a yogini of a graha; the nakshatras of a lord are those with (n + 3) modulo 8 equal to its number (Ashvini belongs to the fourth, Bhramari): saravali.github.io (CC BY-SA 4.0, facts only), PyJHora (AGPL-3.0) and dashaflow (MIT), which agree on the table and the rule (read 2026-11-26). The sub-periods follow the Vimshottari rule (saravali). One reading cycle of 36 years is stored; two code libraries show three cycles (108 years), a presentation choice (mm-5a-status.md 3.4)."
    total_years: 36
    first_nakshatra_lord: 3
    sub_start: parent
    lords:
      - { id: mangala, graha: moon, years: 1 }
      - { id: pingala, graha: sun, years: 2 }
      - { id: dhanya, graha: jupiter, years: 3 }
      - { id: bhramari, graha: mars, years: 4 }
      - { id: bhadrika, graha: mercury, years: 5 }
      - { id: ulka, graha: saturn, years: 6 }
      - { id: siddha, graha: venus, years: 7 }
      - { id: sankata, graha: rahu, years: 8 }
```

### 6.6 `year-lengths.yaml`
```yaml
# year-lengths.yaml: the length of a year, in days, that turns the years of a dasha into days (a dasha year is "a number of years"; how long a year is, is a convention).
# One row is chosen by the option `year_length` (the row marked `default: true` is used otherwise). `days` is a number from 300 to 400. Names are shown as names only.
# Format: docs/CHART-DATA-PACKS.md. A personal row belongs in your own method pack with `adapter: vedic`.
year_lengths:
  - id: sidereal
    default: true
    days: 365.256364
    names: { en: "Sidereal year (365.256364 days)" }
    source: "The sidereal year, the Earth's return to the same place among the stars: 365.256363004 days at J2000 (Wikipedia 'Year', a pointer, read 2026-11-26); PyJHora (AGPL-3.0) uses the constant 365.256364 and its fixture of a printed-book exercise fits it to 0.0001 day, jyotishganit (MIT) 365.25636 and dashaflow (MIT) 365.2563. No source read says which is the common convention (mm-5a-status.md 3.3)."
  - id: julian
    days: 365.25
    names: { en: "Julian year (365.25 days)" }
    source: "365.25 days: the Julian year (arithmetic), given as the length of the Vimshottari year in the Wikipedia article on dasha (a pointer) and used in the code of jyotishyamitra (MIT), read 2026-11-26."
  - id: tropical
    days: 365.2422
    names: { en: "Tropical year (365.2422 days)" }
    source: "The tropical year, 365.2422 days (the value the Western pack uses; Wikipedia 'Year' gives 365.2421875). PyJHora offers a tropical year measured from the Sun's returns as its own default; this row is the mean value, not a per-date value."
  - id: savana
    days: 360
    names: { en: "Savana year (360 days)" }
    source: "360 days, twelve months of 30 days: Wikipedia 'Dasha (astrology)' (a pointer), citing V. B. Rele, and PyJHora's constant `savana_year`, read 2026-11-26."
```

### 6.7 `panchang.yaml`
```yaml
# panchang.yaml: the names and the day-division tables of the panchang. Every angle and time rule is arithmetic in the code (tithi = 12 degrees of the Moon's elongation from the Sun, yoga = 13 degrees 20 minutes of the sum of the
# sidereal longitudes of the Sun and the Moon, karana = half a tithi, hora = a twelfth of the day or of the night, the eight parts of the day); the pack holds the NAMES and the ORDERS.
# Names are shown as names only (a tradition's own word, no added sentence). Weekday lists run from Sunday (0) to Saturday (6). Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-panchang/v1
tables:
  tithi:
    name: { en: "The thirty tithi" }
    source: "A tithi is the time the Moon takes to increase its distance from the Sun by 12 degrees; the first fifteen are the bright half (shukla), the last fifteen the dark half (krishna): Sewell and Dikshit, The Indian Calendar (1896, public domain), sections on the tithi and the paksha, read 2026-11-26. Names of the fifteen: the same book (OCR, legible for all but a few) and panchangJS (MPL-2.0); the fifteenth is purnima in the bright half and amavasya in the dark half."
    parts: 30
    pakshas: [shukla, krishna]
    names: [pratipada, dvitiya, tritiya, chaturthi, panchami, shashthi, saptami, ashtami, navami, dashami, ekadashi, dvadashi, trayodashi, chaturdashi]
    last: { shukla: purnima, krishna: amavasya }
  yoga:
    name: { en: "The 27 yoga" }
    source: "The 27 names and the width of 13 degrees 20 minutes (the 27th part of a circle) of the sum of the sidereal longitudes of the Sun and the Moon: Burgess, Translation of the Surya-Siddhanta (1860, public domain; the 1935 Calcutta reprint), note on the yogas, which lists the 27 names by number (the OCR of number 9 is not legible); Sewell and Dikshit (1896, public domain) for the width; panchangJS (MPL-2.0) for the spelling of number 9, Shula. The spellings are the common Latin letters (Burgess writes Variyas, Cobhana, Dhrti)."
    parts: 27
    names: [vishkambha, priti, ayushman, saubhagya, shobhana, atiganda, sukarman, dhriti, shula, ganda, vriddhi, dhruva, vyaghata, harshana, vajra, siddhi, vyatipata, variyan, parigha, shiva, siddha, sadhya, shubha, shukla, brahma, indra, vaidhriti]
  karana-western-india:
    name: { en: "Karana, the fixed four as in present practice" }
    source: "Sixty karana a lunar month, each half a tithi (6 degrees): Sewell and Dikshit (1896) article 40. Seven movable karana in a ring from the second karana (each eight times, karana 2 to 57) and four fixed ones: Kimstughna 1, Shakuni 58, Chatushpada 59, Naga 60. That order is the main text of Sewell and Dikshit ('the present practice of Western India'), the table of panchangJS (MPL-2.0) and Wikipedia (a pointer)."
    parts: 60
    movable: [bava, balava, kaulava, taitila, gara, vanij, vishti]
    fixed:
      - { at: 1, id: kimstughna }
      - { at: 58, id: shakuni }
      - { at: 59, id: chatushpada }
      - { at: 60, id: naga }
  karana-surya-siddhanta:
    name: { en: "Karana, the fixed four as the Surya Siddhanta gives them" }
    source: "The same, with the third and fourth fixed karana the other way round: Shakuni 58, Naga 59, Chatushpada 60, Kimstughna 1. Burgess, Translation of the Surya-Siddhanta (1860, public domain), chapter II verse 67 ('shakuni, naga, chatushpada the third, and kinstughna' counted from the latter half of the fourteenth day of the dark half) and his table of the eleven karanas (Chatushpada 60th; the OCR of Naga's number reads '50th'); Sewell and Dikshit (1896) footnote 1 to article 40 states the same difference."
    parts: 60
    movable: [bava, balava, kaulava, taitila, gara, vanij, vishti]
    fixed:
      - { at: 1, id: kimstughna }
      - { at: 58, id: shakuni }
      - { at: 59, id: naga }
      - { at: 60, id: chatushpada }
  vara:
    name: { en: "The seven vara (weekdays)" }
    source: "The day of the Sun is the first, then the Moon, Mars, Mercury, Jupiter, Venus, Saturn: Sewell and Dikshit (1896), article on the vara; 'the Hindu week-day begins at sunrise' (the same book). The Sanskrit names are the first of each list in that book."
    days:
      - { id: sunday, lord: sun, latin: Ravi }
      - { id: monday, lord: moon, latin: Soma }
      - { id: tuesday, lord: mars, latin: Mangala }
      - { id: wednesday, lord: mercury, latin: Budha }
      - { id: thursday, lord: jupiter, latin: Guru }
      - { id: friday, lord: venus, latin: Shukra }
      - { id: saturday, lord: saturn, latin: Shani }
  hora:
    name: { en: "Hora: the 24 planetary hours" }
    source: "Burgess, Translation of the Surya-Siddhanta (1860, public domain), chapter XII verses 78 and 79: the regent of the day is found by counting down from Saturn, and 'the regents of the hours (hora), also, occur in downward order from Saturn'. The order downward from Saturn is Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon. The first hora of a day belongs to the lord of the day; each next hora to the next in the cycle. The day's twelve horas share the time from sunrise to sunset equally, the night's twelve the time from sunset to the next sunrise (PyJHora, AGPL-3.0, const.py comment)."
    cycle: [saturn, jupiter, mars, sun, venus, mercury, moon]
    per_day: 12
    per_night: 12
  day-parts:
    name: { en: "The eight parts of the day: Rahu Kaal, Gulika, Yamaganda" }
    source: "The time from sunrise to sunset is divided into eight equal parts, numbered from 1; the part of each of the three, by weekday (Sunday first). Rahu Kaal 8, 2, 7, 5, 6, 4, 3: PyJHora (AGPL-3.0, drik.py trikalam offsets) and hindutone.com (a web table, summary only). Gulika 7, 6, 5, 4, 3, 2, 1: PyJHora, hindutone.com and tempora.ltd (summary only). Yamaganda 5, 4, 3, 2, 1, 7, 6: PyJHora and hindutone.com; tempora.ltd gives 4, 5, 3, 1, 2, 7, 6 for Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, which differs on four weekdays and is not shipped (mm-5a-status.md 3.6). No primary text of these three tables was found. Yamaganda and Gulika equal the part of Jupiter and of Saturn when the eight parts are given to the lords in the order of the weekdays starting from the day's own lord (a check of the code, not a source)."
    parts: 8
    rows:
      - { id: rahu-kaal, latin: Rahu Kaal, part: [8, 2, 7, 5, 6, 4, 3] }
      - { id: gulika, latin: Gulika, part: [7, 6, 5, 4, 3, 2, 1] }
      - { id: yamaganda, latin: Yamaganda, part: [5, 4, 3, 2, 1, 7, 6] }
  choghadiya:
    name: { en: "Choghadiya: eight slots of the day and eight of the night" }
    source: "The day (sunrise to sunset) and the night (sunset to the next sunrise) are each divided into eight equal slots; slot i (0 to 7) of a weekday is the name at position (opener + i) modulo 7 of the cycle. Day cycle Udveg, Chal, Labh, Amrit, Kaal, Shubh, Rog with the openers Sunday Udveg, Monday Amrit, Tuesday Rog, Wednesday Labh, Thursday Shubh, Friday Chal, Saturday Kaal; night cycle Shubh, Amrit, Chal, Rog, Kaal, Labh, Udveg with the openers Sunday Shubh, Monday Chal, Tuesday Kaal, Wednesday Udveg, Thursday Amrit, Friday Rog, Saturday Labh. PyJHora (AGPL-3.0, const.py) gives all 14 rows of eight and hindutone.com (summary only) agrees on every opener; a search summary of another site (not fetched) disagreed on two night rows (not confirmed). No primary text was found. Names only: the labels that web pages add to these names are not stored."
    slots: 8
    day:
      cycle: [udveg, chal, labh, amrit, kaal, shubh, rog]
      opener: [0, 3, 6, 2, 5, 1, 4]
    night:
      cycle: [shubh, amrit, chal, rog, kaal, labh, udveg]
      opener: [0, 2, 4, 6, 1, 3, 5]
    latin: { udveg: Udveg, chal: Chal, labh: Labh, amrit: Amrit, kaal: Kaal, shubh: Shubh, rog: Rog }
```

### 6.8 `schools.yaml`
```yaml
# schools.yaml: the named schools. Each names one table of each kind and presets the conventions it lists; a value the person set in Settings wins.
# The sunrise rule, the year length, the node, the ayanamsa and the house system are options, not schools. Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-schools/v1
default: default
schools:
  default:
    name: { en: "Common" }
    description: { en: "Vimshottari dasha; the dignity ranges as the text divides a sign; the fixed karana as in present practice; the weekday begins at sunrise." }
    source: "The common tables on which the sources read agree (the dasha, the nakshatras, the names). Where they differ, the default is the reading with a primary text or the most sources, and the choice is recorded as an owner question in mm-5a-status.md (questions 4, 7 and 9)."
    dignities: bphs-degrees
    karana: karana-western-india
    dasha: vimshottari
    conventions: { dasha_system: vimshottari, day_begins: sunrise }
  yogini:
    name: { en: "Yogini dasha" }
    description: { en: "As Common, with the Yogini dasha of 36 years." }
    source: "saravali.github.io (CC BY-SA 4.0), PyJHora (AGPL-3.0), dashaflow (MIT)."
    dignities: bphs-degrees
    karana: karana-western-india
    dasha: yogini
    conventions: { dasha_system: yogini, day_begins: sunrise }
  sign-wide:
    name: { en: "Dignity by the whole sign" }
    description: { en: "As Common, with exaltation of the Moon in Taurus and of Mercury in Virgo taken for the whole sign." }
    source: "PyJHora and dashaflow store exaltation by sign (their handling of an overlap with a moolatrikona range was not read)."
    dignities: sign-wide
    karana: karana-western-india
    dasha: vimshottari
    conventions: { dasha_system: vimshottari, day_begins: sunrise }
  surya-siddhanta-karana:
    name: { en: "Karana as the Surya Siddhanta gives the fixed four" }
    description: { en: "As Common, with Naga 59 and Chatushpada 60." }
    source: "Burgess 1860, Surya Siddhanta chapter II verse 67; Sewell and Dikshit 1896, footnote 1 to article 40."
    dignities: bphs-degrees
    karana: karana-surya-siddhanta
    dasha: vimshottari
    conventions: { dasha_system: vimshottari, day_begins: sunrise }
```

A school that names a table the pack lacks is `CHART_DATA_INVALID`. The three non-default schools may be struck by the owner (questions 4, 7 and 14) without touching the rest. The Ashtottari table is **not** in the pack (question 14); its block shape would be `blocks: [{ lord: sun, years: 6, from: 6, to: 9 }, ...]` with `from` and `to` 1-based nakshatras (Rahu 26 to 2, wrapping), added with its applicability rule only after the owner has answered.

### 6.9 What each table is checked by in a test
| File | Check |
|---|---|
| `method.yaml` | adapter `vedic`, `input_kind: chart`, id `vedic-default`; the seven data files exist |
| `rashi.yaml` | 12 distinct ids in the order Mesha to Meena |
| `nakshatras.yaml` | `count` 27, `padas` 4, 27 distinct ids matching the id pattern; Ashvini first, Purva Phalguni eleventh, Revati last |
| `dignities.yaml` | every row has a known graha, a sign 1 to 12, `0 <= from < to <= 30` and one of the four names; each graha has one exaltation sign (Aries, Taurus, Capricorn, Virgo, Cancer, Pisces, Libra for Sun to Saturn) and its debilitation sign is the seventh from it; the `own` rows give each sign one classical lord (11 signs in `sign-wide`, where Virgo is Mercury's exaltation for the whole sign); in `bphs-degrees` no two rows of a graha overlap and every sign a graha has rows in is covered from 0 to 30 without a gap; 25 spot longitudes give the named dignity (Moon in Taurus 2.9999 exalted and 3.0 moolatrikona, Mercury in Virgo 14.99 exalted, 15.0 moolatrikona, 20.0 own, Sun in Leo 19.99 moolatrikona and 20.0 own, Mars 12.0 own ...); on a grid of 0.5 degree (720 points for each of 7 grahas) the two tables differ for the Moon and Mercury only; no row for Rahu or Ketu |
| `dasha.yaml` | Vimshottari years total 120 and are 7, 20, 6, 10, 7, 18, 16, 19, 17 in the order Ketu to Mercury (**the contract's test**); the ring gives the lord of each of the 27 nakshatras as V1's table does (27 of 27); Yogini years are 1 to 8 and total 36; the ring with offset 3 reproduces the eight nakshatra lists of V2 (27 of 27) and equals the rule (n + 3) mod 8; the graha of each yogini |
| `year-lengths.yaml` | 4 rows with distinct ids, exactly one `default: true` (`sidereal`), `days` from 300 to 400; the `tropical` row equals `TROPICAL_YEAR_DAYS` of `western-kernel.ts` (a test of the build) |
| `panchang.yaml` | tithi: 14 names and the two last, tithi 1, 15, 16, 17 and 30 give Pratipada (bright), Purnima, Pratipada (dark), Dvitiya, Amavasya; yoga: 27 distinct, number 6 Atiganda, 10 Ganda, 22 Sadhya, 27 Vaidhriti; karana: in both tables each movable name 8 times and each fixed name once over 1 to 60, karana 1 Kimstughna, 2 Bava, 8 Vishti, 32 Kaulava, 33 Taitila, 57 Vishti, 58 Shakuni, and the two tables differ at exactly 59 and 60; vara: the seven lords in weekday order; hora: the cycle regenerates the seven lists of V3 and the 25th hora is the next day's lord (7 of 7); day parts: the three parts of a weekday differ, Gulika is the part of Saturn and Yamaganda the part of Jupiter on all 7 weekdays (a check of the code, not a source) and [TMP]'s row fails it on 4 of 7; choghadiya: the two cycles and openers regenerate all 14 rows of eight of V3 (14 of 14) |
| `schools.yaml` | `default` exists; each table a school names exists; `conventions.dasha_system` is the id of the school's dasha table; `day_begins` is `sunrise` or `midnight` |
| hostile input | a reserved key; an oversized table (200,000 values or 60 entries a map); an id that is not `^[a-z][a-z0-9-]{0,39}$`; a missing table; a school naming a missing table; a dignity row with a sign of 13 or a range over 30; a dasha ring whose years do not total `total_years`; `first_nakshatra_lord` not in the ring; a karana table with a fixed `at` outside 1 to 60 or duplicated; a day-part number outside 1 to 8; a choghadiya opener outside 0 to 6; a weekday list that is not 7 long |
| P2 | every name and note is scanned with the P2 word lists and with the zh lint's list of rejected characters; outside `source:` notes the data holds none of: auspicious, lucky, benefic, malefic, strong, weak, good, bad, harm, danger, evil |

**Checked here, on the YAML exactly as written in this file** (`check_yaml.py` with the `mm-venv` Python): all eight blocks parse; 245 checks pass, among them: Vimshottari 7+20+6+10+7+18+16+19+17 = 120 and the 27 lords as V1; Yogini 1 to 8 = 36 and the 27 nakshatras of V2's eight lists; the four year-length rows with one default; both dignity tables (33 and 30 rows) with the exaltation, seventh-sign and lordship rules, the partition of `bphs-degrees`, 25 spot longitudes and the Moon-and-Mercury-only difference on 5,040 grid points; the tithi, yoga and karana anchors, each movable karana 8 times in both tables and the two orders differing at 59 and 60 only; the seven hora lists and the 25th-hora rule; Gulika as Saturn's part and Yamaganda as Jupiter's part on 7 of 7 weekdays; the 14 choghadiya rows of eight regenerated from the cycles and openers (14 of 14); the schools naming existing tables; no meaning word in any data outside the `source:` notes. Per-file `source` notes are in the YAML above; a wrong but valid table cannot be caught by a parser, which is why the sources of 3.2 to 3.6 were compared with separate texts and with each other.

## 7. Golden fixtures (every vector is published, a test vector, or computed; the label is on each)
Tolerances: longitudes 1e-5 degree between two paths on one backend; instants to the second; the ayanamsa fixture 0.2 arcsecond. Every value is **computed, not a published value** unless the label says otherwise. The coordinates used below are a place chosen as a coordinate pair (Ayodhya, 26.7922 N, 82.1998 E, UTC+5:30), not a person's place.

### 7.1 Published
| What | Published value | Source | Our backend |
|---|---|---|---|
| The true Lahiri ayanamsa at 2019-01-01 0h UT | 24°7'5.9864" = 24.1183296 degrees (the first row of the 2019 table of the Indian Astronomical Ephemeris, printed in the Swiss Ephemeris documentation, Appendix E; read 2026-11-26) | [SEDOC] | 24.1183115 (24°7'5.9213"), -0.0651"; **tolerance 0.2 arcsecond** |
| The mean Lahiri ayanamsa at JD 2451545.0 TT | 23°51'25.5324" (the same Appendix) | [SEDOC] | exactly, through the library's TT call; not testable through the backend (it has no TT path), so it is a note, not a test |
| The Surya-Siddhanta's list of the 27 yoga names and of the 11 karanas, with the karana order of verse 67 | the names and positions of 3.5 | [BURG] | the pack's `yoga` and `karana-surya-siddhanta` tables equal them (26 of 27 yoga names are legible) |

### 7.2 Pure arithmetic: a longitude to a cell (steps written out)
`p = floor(longitude x 3 / 10)`, nakshatra index `floor(p / 4)` (0-based), pada `p mod 4 + 1`, rashi `floor(longitude / 30) + 1`. Each is **computed by hand, not a published value**.
| Longitude | p | Steps | Result |
|---|---|---|---|
| 0.0 | 0 | index 0, pada 1; rashi 1 | **Mesha 0, Ashvini (1) pada 1** |
| 10.0 | 3 | 30/10 exactly 3; index 0, pada 4 (a boundary belongs to the later pada) | **Mesha 10, Ashvini pada 4** |
| 13.333333333333334 (40/3 as a double) | 4 | 4.000000000000001; index 1, pada 1 | **Mesha 13.33, Bharani (2) pada 1** |
| 120.0 | 36 | 120 x 3 / 10 = 36 exactly; index 9, pada 1; rashi 5 | **Simha 0, Magha (10) pada 1** (a nakshatra and a rashi boundary together) |
| 140.90938 (the probe's Moon) | 42 | 42.27; index 10, pada 42 mod 4 + 1 = 3; rashi floor(4.697) + 1 = 5; degree 20.90938 | **Simha 20.909, Purva Phalguni (11) pada 3** |
| 359.9999 | 107 | 107.99997; index 26, pada 4; rashi 12 | **Meena 29.9999, Revati (27) pada 4** |
| 29.999999 and 30.0 | 8 and 9 | 8.9999997 and 9 exactly | rashi 1 and rashi 2 |

### 7.3 Pure arithmetic: tithi, yoga, karana from two longitudes
Two cases of the exercises of a printed book encoded in [PJ]'s test file (AGPL-3.0; **a test vector, not a published value**: the book was not read, and the ayanamsa of the yoga case is not stated), and one computed on the backend.
| Case | E = Moon - Sun | Tithi | Karana | S = Moon + Sun | Yoga |
|---|---|---|---|---|---|
| Moon 14°43' Leo (134.7167), Sun 28°13' Capricorn (298.2167) | 196.5 | `floor(196.5 / 12) + 1` = **17** (dark half, number 2: Dvitiya) | `floor(196.5 / 6) + 1` = **33**: (33 - 2) mod 7 = 3 = **Taitila** | 432.9333 - 360 = 72.9333 | `floor(72.9333 x 3 / 40) + 1` = 5 + 1 = **6 Atiganda** |
| Moon 17°20' Libra (197.3333), Sun 23°50' Capricorn (293.8333) | | | | 491.1667 - 360 = 131.1667 | 9 + 1 = **10 Ganda** |
| The probe (Lahiri) | 229.7859 | **20** (dark half, number 5: Panchami) | **39**: (39 - 2) mod 7 = 2 = **Kaulava** | 52.0328 | **4 Saubhagya** |

### 7.4 The probe chart on our backend (COMPUTED, not a published value)
Instant **1990-01-15 06:30 UT** (the plan's probe; 12:00 IST), Lahiri, the place of 7.0. The plan said "index 10, pada 3": that is the **0-based** index; **1-based it is nakshatra 11, Purva Phalguni, pada 3** (the Moon at 140.909380 degrees Lahiri sidereal, ayanamsa 23.721454). The same nakshatra and pada under Fagan-Bradley, Raman, Krishnamurti and True Citra; the `j2000` mode gives Hasta pada 2.
| Graha | Longitude | Rashi | Degree | Nakshatra | Pada | Retrograde | House (whole sign) | House (equal) | Dignity |
|---|---|---|---|---|---|---|---|---|---|
| Sun | 271.1235 | Makara (10) | 1.1235 | Uttara Ashadha | 2 | no | 10 | 9 | none |
| Moon | 140.9094 | Simha (5) | 20.9094 | Purva Phalguni | 3 | no | 5 | 5 | none |
| Mars | 236.0245 | Vrischika (8) | 26.0245 | Jyeshtha | 3 | no | 8 | 8 | own |
| Mercury | 257.7921 | Dhanu (9) | 17.7921 | Purva Ashadha | 2 | yes | 9 | 9 | none |
| Jupiter | 69.6715 | Mithuna (3) | 9.6715 | Ardra | 1 | yes | 3 | 3 | none |
| Venus | 277.1001 | Makara (10) | 7.1001 | Uttara Ashadha | 4 | yes | 10 | 9 | none |
| Saturn | 263.5660 | Dhanu (9) | 23.5660 | Purva Ashadha | 4 | no | 9 | 9 | none |
| Rahu (true node) | 292.8512 | Makara (10) | 22.8512 | Shravana | 4 | no | 10 | 10 | |
| Ketu (true node) | 112.8512 | Karka (4) | 22.8512 | Ashlesha | 2 | no | 4 | 4 | |
| Rahu (mean node) | 293.9845 | Makara (10) | 23.9845 | Dhanishta | 1 | yes | 10 | 10 | |
| Ketu (mean node) | 113.9845 | Karka (4) | 23.9845 | Ashlesha | 3 | yes | 4 | 4 | |
The Ascendant (lagna) at the place: sidereal 9.0232 degrees, **Mesha, Ashvini pada 3** (whole-sign and equal give the same Ascendant; the cusps are the sign starts for whole sign and 9.02 + 30k for equal). Panchang at the instant: tithi 20, karana 39, yoga 4 (7.3). **The Vedic day at the place:** sunrise 1990-01-15 06:51:31, sunset 17:29:40, next sunrise 06:51:26 (IST), so the instant is after sunrise: weekday **Monday** (civil Monday); hora index 6, lord **Venus** (Monday's cycle Moon, Saturn, Jupiter, Mars, Sun, Venus); the day's eight parts last 4,786 s; **Rahu Kaal 08:11:17 to 09:31:03** (part 2), **Gulika 13:30:22 to 14:50:08** (part 6), **Yamaganda 10:50:49 to 12:10:36** (part 4); choghadiya: day slot 4 of Monday (Amrit, Kaal, Shubh, **Rog**). A pre-sunrise instant at the same place, 1990-01-15 05:00 IST, belongs to the Vedic day that began 1990-01-14 06:51:34: weekday **Sunday** while the civil weekday is Monday.
**Place-free parts of the same chart** (no place given): the nine rows without `house`, `lagna` and `houses` unavailable with `location_required`, the dasha, tithi, yoga, karana and the Moon's nakshatra unchanged, `vara` (under `sunrise`) and `day` unavailable with `location_required`.
The two node choices give different cells for Rahu at this instant (Shravana pada 4 against Dhanishta pada 1), and whole sign against equal houses differ for the Sun and Venus.

### 7.5 The Vimshottari dasha of the probe (worked by hand; the computed result is equal)
Moon 140.909380: `x = 140.909380 x 3 / 40 = 10.568204`, `k = 10`, `f = 0.568204`; ring position `(0 + 10) mod 9 = 1`, **Venus**, 20 years; elapsed `0.568204 x 20 = 11.36407` years, **balance 8.635929 years**. Under the sidereal year (365.256364 days): the first period began **1978-09-04T11:19:15Z** and ends **1998-09-04T14:22:32Z** (the balance is 3,154.3 days); then Sun to 2004-09-04T03:17:31Z, Moon to 2014-09-04T16:49:10Z, Mars to 2021-09-04T11:53:19Z, Rahu to 2039-09-05T02:38:16Z, Jupiter to 2055-09-05T05:04:54Z, Saturn to 2074-09-05T01:59:01Z, Mercury to 2091-09-05T10:34:48Z, Ketu to 2098-09-05T05:38:57Z. (Python and the backend script agree to the second.)
The four rows of the pack's `year-lengths.yaml` (UTC; the first column is the row's `days`):
| Year length | First period ends | Rahu begins | Ketu begins | 120 years in days |
|---|---|---|---|---|
| sidereal 365.256364 | 1998-09-04 14:22:32 | 2021-09-04 11:53:19 | 2091-09-05 10:34:48 | 43,830.76 |
| Julian 365.25 | 1998-09-04 13:03:24 | 2021-09-04 07:03:24 | 2091-09-04 19:03:24 | 43,830.00 |
| tropical 365.2422 | 1998-09-04 11:26:24 | 2021-09-04 01:08:04 | 2091-09-04 00:01:49 | 43,829.06 |
| savana 360 | 1998-07-21 04:55:46 | 2021-03-22 04:55:46 | 2090-03-20 04:55:46 | 43,200.00 |
Sub-periods of the first period (sidereal): Venus 3.3333 years (1978-09-04 to 1982-01-03), Sun 1.0, Moon 1.6667, Mars 1.1667, Rahu 3.0 (to 1988-11-03), **Jupiter 2.6667 (1988-11-03T21:52:26Z to 1991-07-05T22:16:52Z)**, Saturn 3.1667, Mercury 2.8333, Ketu 1.1667 (to 1998-09-04T14:22:32Z): 20.0 years in all. **The chain running at the birth instant to level 5:** Venus, Jupiter, Ketu (1989-12-30T23:39:01Z to 1990-02-25T19:16:26Z, 56.8 days), Sun (1990-01-12T18:27:56Z to 1990-01-15T14:38:48Z, 2.84 days), Venus (1990-01-15T03:17:00Z to 1990-01-15T14:38:48Z, 0.47 day). **The size of the tree:** 9 + 81 + 729 = 819 rows to level 3; about 45 characters a row in a table is about 33,000 characters, about 8,200 tokens by the bundle's `latin_chars / 4` estimate, the whole of the default budget of 8,000 tokens (SPEC 10.1). The render therefore lists levels 1 and 2 in full and the level-3 rows only inside the running antardasha (section 8.4).

### 7.6 Cross-checks: which agree with our backend and which do not
| Source | What it gives | Our backend | Verdict |
|---|---|---|---|
| [PJ] test file, chart born 1972-06-01 04:16 (+5:30; 16°15' N, 81°12' E) | Sun period at birth, balance (4, 8, 27) | Sun, 4.74389 years = 4, 8, 27.8 | **agrees** (within a day) |
| [PJ], 1963-08-07 21:14 (+5:30; 21°27' N, 83°58' E) | Rahu, (0, 0, 13) | Rahu, 0.03469 years = 0, 0, 12.5 | **agrees** (within a day) |
| [PJ], 1954-11-12 07:52 (+5:30; 12°30' N, 78°50' E) | Moon, (4, 7, 3) | Moon, 4.59168 years = 4, 7, 3.0 | **agrees** |
| [PJ], 1946-10-16 12:58 (+5:30; 20°30' N, 85°50' E) | Rahu at birth (the test's comment says the book says Mercury); Mercury period 1991-05-29 08:54:59 to 2008-05-28 17:30:47 | Rahu at birth; Mercury 1991-05-29 11:18:32 to 2008-05-28 19:54:19 (sidereal year) | the lord **agrees** with the program, not with the book as the comment reports it (the book was not read); the instants differ by +2 h 24 min at both ends, **do not agree to the minute** |
| [PJ] (a fifth case with a time zone of -4.0 at 81 degrees east) | four balances | not computed | **not used**: the zone looks wrong (V2 D11) |
| [PJS] README sample, 2015-05-20 IST | tithi 3 from 06:25:45 to 05:39:48 the next day; nakshatra Mrugasira; karana Taitila | tithi 3 from 06:25:55 to 05:39:55; at its start Mrigashira (the Moon at 58.65) and Taitila | **agrees** (10 s and 7 s); its yoga and sign refer to another instant and are not comparable; its ayanamsa 24°4'22" is 1.7" above our true value (24°4'20.3") |
| [VF] Ayodhya 2026-01-04 (SUMMARY ONLY, copyrighted) | sunrise 06:51, sunset 17:21; tithi 16 (Krishna Pratipada), Punarvasu pada 3, yoga 27 Vaidhriti, karana Kaulava (32); Lahiri 24.2276 | sunrise 06:50:39, sunset 17:21:32; at sunrise tithi 16, karana 32 Kaulava, Punarvasu pada 3, yoga 27 Vaidhriti; Lahiri 24.2221 (true), 24.2204 (mean) | **the five elements and both times agree**; the stated ayanamsa is 0.0055 degree (20") above ours and unexplained; at sunset the tithi is already 17 |
| [SD] 1894-08-31 (public domain; Surya-Siddhanta tables; place and sunrise not stated) | karana change at 16 gh 30 pal, tithi end at 43 gh 59 pal after sunrise (27.48 ghatika apart); nakshatra end 40 gh 16 pal and yoga change 31 gh 22 pal | the same events 26.41 ghatika apart (a ghatika is 24 minutes); the nakshatra end and the yoga change 9.43 ghatika apart against 8.90 | **does not agree** beyond about half an hour; expected, because the book's tables follow the Surya-Siddhanta's own rules; **not a fixture** |

### 7.7 Hand-worked day-division cases (no sky: a synthetic day, a test vector, not a published value)
Sunrise 06:00, sunset 18:00 and next sunrise 06:00 (a day of 12 hours, eighths of 1.5 hours, horas of 1 hour by day and by night). **Monday**, 09:00: Rahu Kaal (part 2) 07:30 to 09:00, Gulika (part 6) 13:30 to 15:00, Yamaganda (part 4) 10:30 to 12:00; the instant 09:00 is the end of the second part (the boundary belongs to the later part, so it is part 3); hora index `floor(3 / 1) = 3` (0-based), lord the cycle position of the Moon (6) + 3 = 9 mod 7 = 2 = **Mars**; choghadiya day slot `floor(3 / 1.5) = 2`, name at `(3 + 2) mod 7 = 5` = **Shubh**. **Monday 20:30**: night, `floor(2.5 / 1.5) = 1`, name at `(2 + 1) mod 7 = 3` of the night cycle = **Rog**; hora index `12 + floor(2.5 / 1) = 14`, lord position `(6 + 14) mod 7 = 6` = **Moon**. **Sunday**: Rahu Kaal part 8, 16:30 to 18:00; Gulika part 7, 15:00 to 16:30; Yamaganda part 5, 12:00 to 13:30. Ayodhya on 2026-01-04 (a Sunday, computed): sunrise 06:50:39, sunset 17:21:32, next sunrise 06:50:51; a day of 37,852 s, an eighth 4,731.5 s; **Rahu Kaal 16:02:40 to 17:21:32**, Gulika 14:43:48 to 16:02:40, Yamaganda 12:06:05 to 13:24:57; a day hora 3,154.3 s and a night hora 4,046.6 s.

### 7.8 What the provider tests also pin (counts, not fixtures)
27 nakshatras and 108 padas each reached by exactly one longitude interval (a sweep of 0.01 degree); every nakshatra of the sweep has the ring lord of the table; the dasha periods of a chart tile one pass exactly (each ends where the next begins; the children of a period tile it exactly; the sum of the first level is 120 years or 36); the same inputs give a byte-identical payload and Markdown; `cacheKey` changes with `ayanamsa`, `node`, `house_system`, `dasha_system`, `dasha_levels`, `year_length`, `day_begins`, `school`, `enabled`, the pack hash, the backend and, for the `running` block, the as-of instant; a place-free chart has the same `grahas` (but `house: null`), `dasha` and `panchang` (but `vara` and `day`) as the chart with a place; `withhold_place` gives exactly the place-free parts.

## 8. Applicability, the switch, payload, egress, the registration
### 8.1 Applicability and the typed states
- `requires: ['birth']`; `CHART_NEEDS.vedic = { time: 'time', gender: false, place: 'optional' }` (`providers/chart.ts`, beside the Western row). The time is needed (the Moon moves 0.55 degree an hour; the Ascendant moves a degree in four minutes): `requireBirth` gives `BIRTH_REQUIRED` for no birth and **`BIRTH_TIME_UNKNOWN` for a date-only or unknown time**; `approximate` is computed and flagged (`approximate_time`), as Western does. No gender (`GENDER_*` never).
- **The place is optional.** `LONGITUDE_REQUIRED` is **never thrown** by this provider: a missing place makes the place-derived parts `{ status: 'unavailable', reason: 'location_required' }` and the chart still gets its sidereal positions, nakshatras, dasha and the place-free panchang, as Western's houses do (SPEC 12.4). `PLACE_REQUIRED` exists only in the Learn API (`api/views/learn.ts:79`, a validation issue code, not a `ChartErrorCode`) and 5a has no place-only request, so it is not used and **no new `ChartErrorCode`, `ChartReason` or `REASON` entry exists** (checked in `providers/chart.ts:20-34`).
- **Codes, existing only:** `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `DATE_OUT_OF_RANGE` (the birth outside the years 1000 to 3000), `OPTION_INVALID` (any option, and at save a `dasha_system` or `year_length` the active pack does not hold, with a fixed sentence that echoes nothing, as ADR-0119 decision 5), `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` (a bad pack), `EPHEMERIS_UNAVAILABLE` (the astronomy-engine fallback: no sidereal zodiac, no lunar node, no houses; or a body failed). Each has a typed-state test with the exact `code` and `reason`.
- **Part-level reasons** (strings inside the payload, not codes): `location_required` and `place_withheld` (both already exist in the Western payload, `Missing` of `providers/western.ts`, and have web text for the houses; they need Vedic wording for the tab) and **`no_sunrise`, new**, for a day with no sunrise (polar day or night). It needs web text in en and zh-CN, a fix sentence and a typed-state test; it is not a `ChartErrorCode`, so the whole chart is never refused for it. A chart that cannot be computed is a typed state, never a guess.

### 8.2 The switch and the settings (contract 5.3; ADR-0119 decisions 1, 5 and 9, ADR-0120 decision 7)
Group `charts.vedic` `{ enabled?: boolean | null, ayanamsa?, node?, house_system?, dasha_system?, dasha_levels?, year_length?, day_begins?, school? }`; unset is **off** and each other key unset is the default; `explicitChartKeys`, `mergeCharts`, `chartsView` and the web `ChartsForm.svelte` derive their lists from the one constant of MM.3a (`CHART_SETTING_GROUPS`). `ayanamsa` is one of the six of `AYANAMSAS`, `node` `true` or `mean`, `house_system` `whole-sign` or `equal`, `dasha_levels` 1 to 5 and `day_begins` `sunrise` or `midnight`: closed values that the request schema refuses. `dasha_system` and `year_length` are ids of the active pack's tables and are checked at save against it (`OPTION_INVALID`); `school` against the pack (`CHART_SCHOOL_UNKNOWN`). While off: no state, no tab, no snapshot read, no bundle text, no variable, no MCP output, no export, no `derived_charts` in the mirror (a stored snapshot is filtered at read, ADR-0119). Prompt prefix `vedic`. The options are shown in the Charts form only while the switch is on; the `dasha_levels` select lists 4 and 5 with the label "not in common use" (as 流分 and 流秒, decision 28 b). **Not built:** an operator environment variable.

### 8.3 Payload (keys in this order; the proposal that R-5a words)
`grahas` (9 rows in the order Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu, each `{ body, longitude, rashi, degree, nakshatra, pada, nakshatra_lord, retrograde, house, dignity }`: `rashi`, `nakshatra`, `nakshatra_lord` and `dignity` are pack keys, `house` is 1 to 12 or `null`, `dignity` a key or `null`), `lagna` (`{ status: 'ok', longitude, rashi, degree, nakshatra, pada, nakshatra_lord }` or `{ status: 'unavailable', reason }`), `houses` (`{ status: 'ok', system, cusps }` with 12 longitudes, house 1 first, or unavailable), `dasha` (`{ system, year_length: { id, days }, birth_lord, balance: { years, days }, levels, periods, running }`; `periods` is the tree to level `min(levels, 3)`, each `{ lord, start, end, sub? }`; `running` is `{ as_of, chain: [{ level, lord, start, end }] }` or `null`), `panchang` (`{ tithi: { index, paksha, name }, nakshatra: { name, pada }, yoga: { index, name }, karana: { index, name }, vara, day }`, where `vara` is `{ status: 'ok', day, basis }` (`basis` `sunrise` or `midnight`) or unavailable, and `day` is `{ status: 'ok', sunrise, sunset, next_sunrise, hora: { index, lord, start, end }, choghadiya: { period, slot, name, start, end }, parts: [{ id, start, end }] }` or unavailable), `library` (a record of library name to version, sorted: the ephemeris backend, and `astronomy-engine` when a sun time was computed), `options` (the resolved options, `ayanamsa_degrees` at the birth instant, and the pack choice), `pack` (`{ id@version, hash, school }`), then last **`labels`** (the names, by pack key, that the render needs: rashi, nakshatra, graha, dignity, tithi, yoga, karana, weekday, hora lord, part and choghadiya names; a label is a name and never a meaning), as R-3a2 and R-3b2 do for the earlier providers. Instants are UTC to the second.
**Departures from the contract's wording (6.6), listed in section 10:** the stored dasha tree is capped at level 3 and levels 4 and 5 live in `running`; `day_begins` is an option the contract does not name; the pack has two more files; the payload groups the place-derived panchang parts under `day`.

### 8.4 The render and the redaction trap
Markdown, deterministic, one section for each of `grahas`, `lagna`, `houses`, `dasha`, `panchang`, then the footer exactly `Computed by vedic v1. This is a calculation, not an interpretation.` The sections are also the prompt variables `{{vedic.grahas}}` ... `{{vedic.panchang}}` and `{{vedic.footer}}`. The `dasha` section prints the periods of levels 1 and 2 for the whole pass and the `running` chain to the chosen level, one table row for each period; the level-3 rows of the payload are shown by the web tab, not by the Markdown (about 8,200 tokens, section 7.5).
**Redaction trap (found here, the Long Count lesson of ADR-0119 and mm-6 8.5).** The redactor's phone pattern (`redaction/patterns.ts:14`, 8 to 15 digits with up to two separators between digits) turns some of the strings this render could contain into `[phone]`. Run through `stripPhones` here (`c11.ts`): **turned into `[phone]`:** `Venus 1978-09-04 1998-09-04` (two dates with a space), `Venus 1978-09-04..1998-09-04` (two dots), `(1978-09-04, 1998-09-04)` (a parenthesis), `2026-01-04 06:50:39` (a date, a space and a time: `[phone]:50:39`), `271.1235 140.9094` and `271.12 140.91 236.02` (numbers separated by one space). **Left alone:** `| Venus | 1978-09-04 | 1998-09-04 |` (a table), `Venus: 1978-09-04 to 1998-09-04`, `1978-09-04 - 1998-09-04` (space, hyphen, space), `1978-09-04, 1998-09-04`, `1978-09-04T13:03:24Z` (the `T` form), `Sunrise 06:50:39, sunset 17:21:32`, `08:11:17-09:31:03`, `Moon 140.909380, nakshatra 11, pada 3`. So the render puts each instant in its own table cell or in the `T` form, each longitude in its own cell, and separates a list of numbers by commas; a test renders the probe under `pseudonymize` with `keep_birth_data` and expects no `[phone]`.

### 8.5 Egress (contract 5.5) and the place gate (the hard part)
- **Every part is birth data and passes `chartsMayLeave`** (profile `none`; or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`) at the bundle `charts` section, the prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`. The dasha dates alone give the instant of birth to within minutes (the fraction `f` of the Moon's nakshatra), so there is no part that is not birth data. The render must not be added to the bundle's ungated `texts(charts, ['lunar','moon'])` list.
- **The place-derived parts also pass `chartPlaceMayLeave`** (profile `none`, or `keep_locations`): `lagna`, `houses`, the `house` of every graha, `vara` under `day_begins: sunrise` and the whole `day` block. Without it each is `{ status: 'unavailable', reason: 'place_withheld' }`, every `house` is `null`, **nothing is computed from the place**, and no part is replaced by a place-free reading (the weekday is not replaced by the civil weekday). The chart says so, as Western's houses do (SPEC 10.5, 12.4).
- **The leak that ADR-0120 decision 3 found applies again, so three things are part of the build, not of the ADR's discretion:** (1) `vedic` joins `PLACE_GATED` in `apps/server/src/context/charts.ts` (`withholdPlace` then reaches `withhold_place`); (2) the **bundle's stored-snapshot filter**, which already drops Western and Hebrew snapshots, drops `vedic` too (a stored `vedic` snapshot is computed with the place and would win over the withheld recomputation: the Hebrew build proved this with a mutation test); (3) `withhold_place` enters the cache key **only when it is `true`** (so no stored key of another chart changes). The gate-matrix test runs every profile (`none`; `pseudonymize` with and without `keep_birth_data`, with and without `keep_locations`, with and without `coarsen_dates: month`; `strip`) against the five sites, as ADR-0120 does, and includes the mutation of reverting the filter.
- A copy writes an `ExportRecord` with `chart_ref: { kind: 'entity_chart', providers: ['vedic'] }` and no `view`; if it cannot be written nothing is copied.

### 8.6 The registration and the build notes
- `vedic` goes in `CHART_PROVIDER_IDS` after the last id present when it is built (`human-design` if MM.6 is built first); then every list of contract 5.2 and of ADR-0119, 0120 and the MM.6 notes: core registry and `CHART_NEEDS`, the settings group, the pack parser `chart-data-vedic.ts`, `packs/check-other.ts`, `packs/context.ts`, `BUILTIN_PACK_ID`, a section of `docs/CHART-DATA-PACKS.md` with `# example-pack:` blocks; server `CHART_VARIABLES` and `VARIABLE_GROUP` with the group `vedic`, `chartText`, `chart-options.ts`, `chart-packs.ts` (the school, `dasha_system` and `year_length` checks), `packs/chart-choices.ts`, the bundle, MCP, mirror; web `VedicChart.svelte` (tables only), `charts/payload.ts`, `CHART_TAB` (`charts.tab.vedic`), `charts/language.ts`, `fixes.ts` (the new reason texts), `EXPORT_KINDS.vedic = []`, the Charts form row, the Composer variables. The registration guards of MM.0 fail until each is done. Tests that gain a row by design: `snapshot.test.ts` (provider ids), `packs.test.ts` (the pack-folder count: 26 today, +1 for this pack, and +1 more if MM.6 is built first), `enabled-charts.test.ts`, `export.test.ts`; none changes an expected value.
- **No picture:** a tab of tables (`StackedRows`, `PositionsTable`, `CountsTable`), copy as text, no print view, no square layout (5f).
- **The astronomy-engine fallback** cannot make this chart (no sidereal zodiac, no nodes, no houses); the tab says so with the existing `ephemeris_unavailable` reason and a sentence for this tab (as Hebrew has its own).
- **The sun kernel anchors:** the build uses the anchored form of section 4 step 8 and rounds sunrise and sunset to the second; `sunriseSunset` is not changed.
- **The first period begins before the birth** (it is the balance): the tab shows its `start` as the start of the period and the balance next to it, never as a date in the person's life.
- **`running` and the as-of instant:** the cache key carries it (as 12.4 does for the transit), so a stored snapshot is recomputed when the as-of day changes; the first level of the chain needs no ephemeris.
- **Docker:** a new built-in pack folder: rebuild the image on OrbStack, boot it read-only, run the chart smokes and a new `docker-vedic-smoke.mjs` (the probe of 7.4: Moon Purva Phalguni pada 3, Venus balance 8.6359 years, tithi 20, yoga 4).

## 9. The wording (P2)
**What the render shows** (names and numbers; no sentence about a meaning): a heading with the system and the version; a table of the nine grahas with `Rashi` and `Degree`, `Nakshatra` and `Pada` and `Lord`, `Retrograde`, `House` and `Dignity` (a name from the pack, or a dash); the Ascendant row; the houses (the rashi of each); the dasha periods as `Lord | Begins | Ends` with the balance and the year length in days; the running chain, the levels 4 and 5 labelled "not in common use"; the panchang as a list of `Tithi`, `Nakshatra`, `Yoga`, `Karana`, `Weekday`, then `Sunrise`, `Sunset`, `Hora`, `Choghadiya` and the three windows by their traditional names; for an `approximate` time the existing line that says the hour-dependent parts may be wrong; and the footer.
**Strings the product refuses to carry, in this version and any later one:** any sentence about what a placement, a dignity, a period, a tithi, a yoga, a karana, a hora, a slot or a window means for a person; the good and bad labels that web pages attach to the choghadiya names; the words in the P2 lists (auspicious, inauspicious, lucky, unlucky, favourable, fortunate, benefic, malefic, strong, weak and so on); a score, a verdict, a remedy, a forecast; "yoga" is the name of one panchang element only, never a count of combinations; "Rahu Kaal" is a name, with no gloss.
**Strings that need a native reader** (to be added to `docs/WORDING-REVIEW.md` as "MM.5a" when built; that file is not edited here). Candidates are suggestions, not decisions:
| String (en) | Where | Concern, and a candidate zh |
|---|---|---|
| "Vedic (Jyotish)" (tab, Settings) | tab, copy | the system's name used as a plain label; 吠陀占星 is the usual Chinese name |
| Rashi (sign); the twelve names | tables | the Western sign names (白羊座 and so on) with the Sanskrit transliteration beside them; reuse the Western catalogue's words |
| Nakshatra, pada | tables | 星宿 and 足 or 四分之一; **星宿 and 宿 are also the Chinese 二十八宿, a different set of 28**: a reader decides whether to keep the Sanskrit word |
| Graha names (Sun to Saturn, Rahu, Ketu) | tables | the Western names for the seven; Rahu and Ketu have the traditional 罗睺 and 计都 (the 九曜 of Chinese esoteric Buddhist texts); a reader confirms |
| Lagna (Ascendant) | tables | 上升点 is the Western term; 命度 or 命宫 is not used (命宫 is a 紫微 term) |
| Dasha, Vimshottari, Yogini; mahadasha, antardasha, pratyantardasha, sookshma, prana | tables | **大限 and 大运 are the 紫微 and 八字 words for other periods and must not be reused**; a transliteration (达萨) or a plain 行星周期; the five level names |
| The four dignity names (exalted, debilitated, moolatrikona, own) | tables | 庙旺陷 are the 紫微 亮度 words; a reader finds words that do not import them, or keeps the transliteration |
| Tithi, paksha (shukla, krishna), yoga, karana, vara, hora | panchang | 太阴日, 白半月 and 黑半月, 瑜伽 (**the exercise**: avoid; "yoga" as a panchang element needs another word), 半太阴日, 曜 (weekday), 时 |
| Rahu Kaal, Gulika, Yamaganda, the seven choghadiya names | panchang | tradition's own names, shown as names with no gloss (Q23); a transliteration |
| "Whole sign", "Equal" houses, "Sidereal", "Ayanamsa" | settings | reuse the Western catalogue's words (整宫制, 等宫制, 恒星黄道) and a word for ayanamsa (岁差) |
| "not in common use" for the dasha levels 4 and 5 | settings | reuse the 流分 and 流秒 label |
| Option names and values: `Day begins` (`sunrise`, `midnight`), `Year length` (the four names), `Dasha system`, `Dasha levels` | Charts form | plain words |
| Fix texts: "Add a time of birth: the chart needs it" (`birth_time_unknown`); "Add a birth place for the Ascendant, the houses and the sunrise" (`location_required`); "Not shown: the birth place is not part of this export" (`place_withheld`); "There is no sunrise on this day at this place (polar day or night)" (`no_sunrise`, new); an `ephemeris_unavailable` sentence for this tab (the Swiss ephemeris is needed for the sidereal zodiac and the lunar nodes) | tab | zh |
| The settings hint "While it is off, nothing changes" | Charts form | reuse the existing string |

## 10. Contract corrections and departures (proposed text; the contract is an agent-owned file and is not edited here)
The two repository comments that this step found wrong were **already corrected** by the orchestrator in commit `4e07ee2` ("Found by the MM.5a evidence step"); they are described so the next reader knows what was wrong, and **no edit of them is proposed again**:
- `apps/server/src/ephemeris/swiss.ts`, the comment above `SIDM` (about line 37), read "Lahiri is the traditional one (zero point 285 CE), not the ICRC variant". The Swiss documentation puts the 285 CE zero point on a separate mode, `SE_SIDM_LAHIRI_VP285` ("Lahiri (1972, vernal equinox 285)", swisseph.htm 2.8.5), while `SE_SIDM_LAHIRI`, the mode the repository uses, is defined by the Indian Astronomical Ephemeris value of 23°15'00".658 true at 1956-03-21 0:00 TT (and the ICRC's 23°15'00" is `SE_SIDM_LAHIRI_ICRC`). The comment now says that. Mode behaviour was never affected: the six constants map to the right `SE_SIDM_*` names.
- `docs/adr/0051-swiss-ephemeris-and-western-options.md` (lines about 122 to 123) says the six J2000 ayanamsa values are "Swiss's own documented values". The documentation gives only the mean Lahiri at J2000 (23°51'25.5324", about 23.857 degrees) and Fagan-Bradley 24°02'31.36" for 1950; the other four have no J2000 value there. This step **computed** the six on the library (3.1): they are exactly the values the ADR lists, and the Lahiri figure is the true value (the mean minus 13.923 arcseconds of nutation). So the numbers are right and the attribution was wrong; the note added to the ADR says the numbers are what the library returned.

`docs/handoffs/mm-contracts.md` section 6.6, "5a Core" (old, then new):
- **Options line.** Old: "`dasha_system` (a school: `vimshottari` default; `ashtottari`, `yogini` as further rows of the same table shape), `dasha_levels` (3 default; two finer levels off and marked "not in common use" like 流分, decision 28 b), `year_length`." New: "`dasha_system` (the id of a dasha table of the pack: `vimshottari` default, `yogini`; Ashtottari is a block-shaped table, not a ring, and waits for its own round), `dasha_levels` (1 to 5, default 3; the stored tree stops at level 3, and levels 4 and 5 are marked "not in common use" and appear only in the chain of periods running at the as-of instant), `year_length` (a row of the pack's `year-lengths.yaml`, default `sidereal`), `day_begins` (`sunrise` default or `midnight`; the weekday only)." **A departure: the `day_begins` option, the `running` chain and the level-3 cap are not in the contract.**
- **Payload line.** Old: "Vimshottari dasha to the chosen level". New: "the dasha tree to level `min(dasha_levels, 3)`, the chain running at the as-of instant to `dasha_levels`, the balance and the year length used".
- **Pack line.** Old: "`dignities.yaml`, `dasha.yaml` (the nine planet-year values; the 120-year total is asserted by a test), `nakshatras.yaml`, `panchang.yaml`, `schools.yaml`." New: the same list plus `rashi.yaml` (the twelve names) and `year-lengths.yaml` (the shape of the Western pack's file), and `dasha.yaml` holds the Vimshottari and Yogini tables (the Yogini total of 36 is asserted too). **A departure: two files.** Two schools beyond the contract's `dasha_system`: `sign-wide` (the dignity reading) and `surya-siddhanta-karana` (the order of the last two fixed karanas): **a departure**, each from a difference between public-domain or primary texts (12.8).
- **Codes line.** Old: "Codes: existing, plus `PLACE_REQUIRED` only if a place-only request exists (it already exists in the Learn API; reuse it)." New: "Codes: existing only. `PLACE_REQUIRED` is a Learn API validation code and not a `ChartErrorCode`; 5a has no place-only request. The parts that need a place are `{ status: 'unavailable', reason }` with `location_required`, `place_withheld` or the new `no_sunrise`."
- **Sunrise line.** Old (6.6, 7): "sunrise and sunset via the existing `rectify/sun/sun.ts` `sunriseSunset`" and "cross-check against Swiss once in the evidence note". New: "...via `sunriseSunset`, anchored on the Sun's lower transit of each civil day because the kernel moves by up to 1 second with its start; the kernel (upper limb, refraction) is 12 to 75 seconds later than Swiss `rise_trans` with its default flags over the 35 cases checked (3.5.1, done)".
- **Backend sentence.** Add: "The sidereal zodiac, the lunar nodes and the houses need the Swiss backend: on the astronomy-engine fallback the chart is `EPHEMERIS_UNAVAILABLE`, never a chart without the nodes."
- **Contract 5.5.** Add one sentence: "Every provider whose parts depend on the place joins `PLACE_GATED` and the bundle's stored-snapshot filter and puts `withhold_place` in its cache key (ADR-0120 decision 3); the gate-matrix test includes the revert of the filter."
- **Probe index base.** The plan's probe "index 10, pada 3" for 1990-01-15 06:30 UT under Lahiri is the **0-based** index; 1-based it is nakshatra 11, Purva Phalguni, pada 3 (7.4).
`docs/ideas/more-methods.md` plan 6.5 was not read by this step and no correction to it is proposed.

## 11. Owner questions (each with a recommended answer; licence stops first)
1. **LICENCE STOP (contract 2.3): the origin of the dignity, dasha and nakshatra tables.** Facts: the dignity degrees and the Vimshottari years and order were read in two English editions of Brihat Parashara Hora Shastra (R. Santhanam 1984, treated as in copyright; the other edition's rights unknown) and in four repositories (one AGPL, three MIT) that agree with them; no sentence of any edition is copied; the Sanskrit original is ancient; the two public-domain texts read (Burgess 1860, Sewell and Dikshit 1896) give the yoga, karana and hora names and orders, not the dignity degrees or the dasha years. Whether a table of numbers read in a translation is free to ship is not settled by anything read. **(a)** ship the figures as facts, each table with its `source` note and no translated sentence, and read the Sanskrit verses (chapters 3 and 46) from a public-domain edition as a follow-up; **(b)** hold the dignity and Yogini tables until that edition is read, shipping Vimshottari and the names only; **(c)** hold everything numeric. **Recommended: (a).**
2. **LICENCE STOP: tables with no primary text and one repository.** Rahu Kaal, Gulika and Yamaganda (the part of the day by weekday) and the choghadiya cycles and openers rest on PyJHora (AGPL-3.0) and web pages read through a summarising tool (terms not read); no primary text of any of them was found. The three day-part tables and the 14 choghadiya rows are internally consistent (two cycles and a rule regenerate them). **(a)** ship all four, with the sources in each `source` note and the other site's disagreement recorded as not confirmed; **(b)** ship Rahu Kaal and Gulika (three sources) and hold Yamaganda and the choghadiya; **(c)** hold all four. **Recommended: (a);** striking the choghadiya or the day parts later means removing their E4 words and their payload keys only.
3. **The dignity of Rahu and Ketu.** Three answers (BPHS-2: exaltation Taurus and Scorpio, moolatrikona Gemini and Sagittarius, own Aquarius and Scorpio, with "some sages" for Virgo and Pisces; BPHS-1: "different views"; PyJHora: exaltation Taurus and Gemini, moolatrikona Virgo and Pisces; dashaflow: its own). **(a)** no row: the nodes have no dignity name; **(b)** the BPHS-2 reading as a school; **(c)** one of the others. **Recommended: (a).**
4. **The dignity reading and the ranges.** Two readings of an overlap (the Moon in Taurus, Mercury in Virgo): by degrees as the text divides a sign (default) or by the whole sign (school `sign-wide`); no source read says which is common. And the moolatrikona ranges: BPHS and PyJHora agree; dashaflow differs for five of seven and contradicts itself. **(a)** `bphs-degrees` default, `sign-wide` a school, dashaflow's ranges not shipped; **(b)** `sign-wide` default; **(c)** one reading only. **Recommended: (a).**
5. **The node: true or mean, and the retrograde flag of the nodes.** No common default in the code read (true: PyJHora, jyotisha; mean: jyotishganit, VedicAstro, xalen); the Western provider defaults to true. Effect: Rahu's nakshatra differs in 7.2 percent of births, its pada in 28.7. **(a)** `true` default, `mean` an option, `retrograde` by the sign of the speed as in 12.4 (so the true node is direct in about a quarter of the instants); **(b)** `mean` default. **Recommended: (a).**
6. **Abhijit.** Two spans (6°40' and about 4°13') and three meanings across the sources. **(a)** not built, 27 nakshatras only; **(b)** a 28-nakshatra table as a school once a span is chosen. **Recommended: (a).**
7. **The order of the last two fixed karanas** (Chatushpada 59 and Naga 60 in present practice, the reverse in the Surya-Siddhanta; both in public-domain texts). **(a)** present practice default, `surya-siddhanta-karana` a school; **(b)** one order only. **Recommended: (a).**
8. **The Yamaganda table.** PyJHora and one web table (and the rule "the part of Jupiter") against a second web table that differs on four weekdays. **(a)** the first, the second not shipped; **(b)** ship the second as a school. **Recommended: (a).**
9. **The weekday boundary, and a chart with no place.** The Hindu weekday begins at sunrise (Sewell and Dikshit, PyJHora's default); some programs and calendar formulas use civil midnight. **(a)** option `day_begins`, `sunrise` default; with no place the weekday is **unavailable** (never replaced by the civil weekday), and `midnight` gives the civil weekday with no place; **(b)** the default is `midnight`, so every chart has a weekday; **(c)** with no place, show the civil weekday labelled "civil" under `sunrise`. **Recommended: (a)** (the Hebrew answer: no silent replacement).
10. **The sunrise convention.** The kernel (upper limb, standard refraction, the common definition) against the disc centre without refraction (PyJHora, Swiss `SE_BIT_HINDU_RISING`), which is later by about 4 minutes in India, 7 at London and 10 to 12 at Oslo. **(a)** the kernel's convention only; **(b)** also offer the other, which needs a change to the kernel's signature (a stop under contract 2.3, and a round). **Recommended: (a);** the other can come with its own round.
11. **Houses.** `whole-sign` default, `equal` offered (from the Ascendant degree), every other system refused with `OPTION_INVALID` (KN Rao bhava chalit is not built; Placidus belongs to KP, 5c; sidereal Koch is undefined). Effect: half of the body-house pairs differ between the two. **(a)** as stated; **(b)** offer all eight systems of `HOUSE_SYSTEMS`. **Recommended: (a).**
12. **The ayanamsa modes.** The six of `AYANAMSAS`, default `lahiri` (the Swiss documentation: "mostly" what Hindu astrologers use). `j2000` is a nearly tropical frame no Jyotish source uses and is kept because the contract names six; PyJHora's `TRUE_PUSHYA` and the Lahiri variants are not in the interface and are not added (an interface change, contract 2.3). **(a)** the six, default Lahiri; **(b)** drop `j2000` from this provider; **(c)** also add modes by their own round. **Recommended: (a).**
13. **The length of a dasha year, and the rows offered.** Four rows: `sidereal` 365.256364 (default), `julian` 365.25, `tropical` 365.2422, `savana` 360. No survey exists; three libraries use a sidereal value, one 365.25, one a per-date tropical year; the sidereal year fits the printed-book fixture to 0.0001 day. **(a)** as stated; **(b)** default `julian`; **(c)** drop `savana`. **Recommended: (a).**
14. **Dasha systems, and the Yogini horizon.** **(a)** Vimshottari default, Yogini built now as a school (the same ring shape; three sources agree), Ashtottari **later**, not now and not never (it is block-shaped, and its applicability, seed, count and sub-period start are disputed: it needs the Sanskrit verses 46.17 to 46.19 read from a public-domain edition and your answer on the rule); the Yogini table stores one 36-year cycle (two libraries show three). **(b)** build Ashtottari now with the applicability rule of BPHS 46.17 as read; **(c)** Vimshottari only. **Recommended: (a).**
15. **The finer dasha levels, and the as-of instant (a departure).** A full tree to level 4 or 5 is 6,561 or 59,049 rows and the level-3 tree is already the bundle's whole token budget. **(a)** the stored tree to level 3; levels 4 and 5 marked "not in common use" and shown only in the `running` chain at the as-of instant (the instant 12.4 already uses for the transit; the cache key carries it, so the snapshot is recomputed when the day changes); **(b)** no `running` chain: levels 4 and 5 not built and the payload independent of the as-of instant; **(c)** levels 4 and 5 as full trees (not recommended). **Recommended: (a).**
16. **The instant of the panchang.** Tithi, yoga, karana and the Moon's nakshatra are read at the instant of birth (a birth chart), not at sunrise (calendar practice). **(a)** the instant of birth; **(b)** sunrise of the Vedic day (it needs a place); **(c)** both. **Recommended: (a).**
17. **Which bodies.** The nine grahas only; no Uranus, Neptune, Pluto, Chiron, Lilith or lots. **(a)** nine; **(b)** the outer planets as extra rows. **Recommended: (a).**
18. **A glossary, an (i) button and a Background** for this tab: they need meanings and the Hindu terms, which this step does not write. **Recommended: none in this slice** (a tab may ship before its glossary, contract 5.6); the tab shows no (i) without a term behind it.
19. **The pack licence and attribution.** `CC0-1.0`, as the Western and Hebrew packs (names, numbers and orders), with the attribution of section 13. **Recommended: yes.** Whether a fixed table of facts is protectable is not settled by anything read (3.8).
20. **Names with value in the tradition's own sense** (the four dignity names, the seven choghadiya names, Rahu Kaal, Gulika, Yamaganda): shown as names with no added sentence and no gloss (Q23), the labels that web pages add not stored. **Recommended: yes.** The Chinese terms of section 9 go to a native reader.
21. **Round R-5a itself** (E3 the new SPEC section 12.13, E4 the 12.8 pack-files bullet; E2 not needed, no new code). The text is drafted on the recommended answers of 1 to 20 and **must be applied after R-6** (it anchors on lines R-6 inserts). **Authorisation sentence:** "Round R-5a of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted." Do not build before it.

## 12. What was not verified
- **No public-domain text of the dignity degrees, the dasha years or the day-part tables was read.** The BPHS Sanskrit verses (chapters 3 and 46) were read only as lines on one web page (chapter 46) and through two English editions; the Sanskrit of chapter 3 was not read; B. V. Raman's book (dashaflow's source) and Parashara's own text for the second own signs were not read.
- The **common convention** of the dignity overlap, the node, the house system, the year length, the weekday boundary and the Yamaganda table: no survey and no source states it (sections 3.2, 3.3, 3.6, 3.7).
- The **Ashtottari** applicability, seed, nakshatra count and sub-period start (3.4); the Yogini start rule against a search lead that counts differently; BPHS 46.20 onward.
- **The cause of two small differences:** the kernel against Swiss `rise_trans` (12 to 75 seconds, 3.5.1) and the Lahiri value stated by [VF] (0.0055 degree above ours) and by [PJS]'s sample (1.7 arcseconds above). The Swiss precession model differs from the original by 0.065 arcsecond in 2019 and 0.138 in 1956 (3.1), which is harmless.
- **Accuracy outside 1800 to 2399** (Moshier mode: the planets to about 1 arcsecond, the Moon less) and at the ends of the span 1000 to 3000; the sun kernel outside about 1700 to 2200; a nakshatra or a dasha balance near a boundary can differ between ephemerides.
- **The anchored sunrise** was prototyped over 17,280 instants (8 places, 5 start dates, 3 days each, 10-minute steps) with 0 violations; polar edge cases other than Tromso and the equinox cases at 60 to 65 N were not walked one by one; the year 1000 and 3000 were not run.
- **The size of the render** (8,200 tokens at level 3) is an estimate by the bundle's heuristic, not a run.
- Not run: any test of the repository, `corepack pnpm check`, Docker, a browser. Nothing is built. The glossary, the guide and the WORDING-REVIEW entries are not written. The Western and Hebrew providers were not run for this step.
- The licence facts of 3.8 are as the collectors read them on 2026-11-26; no register was searched; no lawyer was asked.
- Not read, by the brief: any commercial astrology SDK or its documentation; Jagannatha Hora.

## 13. Licence notes and attribution strings (for the pack's `ATTRIBUTION.md` and `docs/ATTRIBUTION-deps.md` when built; not applicable until the owner answers questions 1 and 2)
| Source | Licence | Used for |
|---|---|---|
| Brihat Parashara Hora Shastra, English (R. Santhanam, 1984; an edition of an unnamed translator) | in copyright / unknown | the figures (dignity degrees, dasha years and order) read as facts; no sentence copied (question 1) |
| Burgess, Translation of the Surya-Siddhanta (1860; Calcutta University reprint 1935) | public domain by age | the yoga names, the karana order of verse 67, the hora order |
| Sewell and Dikshit, The Indian Calendar (1896) | public domain by age | tithi, nakshatra width, vara, the karana text and footnote, the Hindu day beginning at sunrise |
| Swiss Ephemeris documentation and library (`sweph` 2.10.3-8) | AGPL option (`docs/LICENSING.md`) | the ayanamsa values and the computed fixtures |
| PyJHora (AGPL-3.0) | AGPL-3.0 | tables and orders compared as text (dignity ranges, dasha, Yogini, hora, day parts, choghadiya); regression values of its test file as cross-checks; no code or text copied |
| dashaflow, jyotishganit, jyotishyamitra (MIT) | MIT | tables compared as text |
| panchangJS (MPL-2.0) | MPL-2.0 | names and a README sample as a cross-check; no code copied |
| saravali.github.io | CC BY-SA 4.0 | the Yogini table, facts only |
| hindutone, tempora, satyori, dekhopanchang, VedicFeed web pages | terms not read; VedicFeed and satyori all rights reserved | numbers compared as text through a summarising tool; none stored as text; VedicFeed is a cross-check only |
| Wikipedia (Dasha, Nakshatra, Year) | CC BY-SA 4.0 | pointers only; no text in the pack |
**Draft attribution line for the pack's `ATTRIBUTION.md`:** "The figures of this pack (the signs and nakshatras and their order, the degrees of dignity of the seven grahas, the Vimshottari and Yogini years and order, the 27 yoga names, the karana orders, the order of the planetary hours, the eight parts of the day and the choghadiya cycles) are facts given in the classical works named in each table's source note (Brihat Parashara Hora Shastra, the Surya-Siddhanta in Burgess's 1860 translation, Sewell and Dikshit's The Indian Calendar of 1896) and found in the open-source calculators PyJHora, dashaflow, jyotishganit, jyotishyamitra and panchangJS, which were read as text; no code, comment or sentence of any of them or of any translation is copied. The pack holds names and numbers only: nothing says what a placement, a dignity or a period means."

## 14. Build (2026-11-26)
Decisions and deviations: `docs/adr/0126-mm5a-vedic-core.md`. SPEC 12.13 and 12.8 (R-5a, applied 2026-11-26, `spec-edit-log.md`) are the text built to. The owner answered all 21 questions as recommended, both licence stops included.

### What exists
| Area | Where |
|---|---|
| Core | `packages/core/src/providers/{vedic.ts, vedic-kernel.ts, vedic-render.ts, chart-data-vedic.ts, vedic-test-util.ts}`; registration in `registry.ts`, `chart.ts`, `api/views/context.ts`, `packs/check-other.ts`, `packs/context.ts`, `methods/pack-choice.ts`; settings group `vedic` in `domain/settings.ts` |
| Pack | `packages/packs/methods/vedic-default/` (method, rashi, nakshatras, dignities, dasha, year-lengths, panchang, schools, `ATTRIBUTION.md`); `packages/packs/vedic-pack.test.ts` (53 tests); four `source` notes shortened to the loader's 600-character cap (full text in `ATTRIBUTION.md`) |
| Server | `context/{chart-options,chart-packs,charts}.ts`, `packs/chart-choices.ts`; tests `vedic-{switch,states,gate,vectors}.test.ts` (36, 23, 110, 33), `registration.test.ts`, the cross-user recipe |
| Web | `charts/VedicChart.svelte` and the chart registrations, `settings/ChartsForm.svelte` and `ChartsSection.svelte`, the Composer variables, en and zh-CN (zh-TW generated) |
| E2E and Docker | `e2e/tests/mm-vedic.spec.ts` (11 tests), `scripts/docker-vedic-smoke.mjs`; stale counts in `m61-a11y.spec.ts` (Charts fieldsets 8 to 9, pack list 12 to 13) and `m61-chart-packs.spec.ts` |

### Proof
- Areas: core and packs (the whole of packages/core and packages/packs) green; server area 118 files and 2,387 tests; web area 101 files and 1,088 tests; `tsc`, Biome, `pnpm guard`, `check-user-scope` green; two mutations of the gate (dropping `vedic` from `PLACE_GATED`, reverting the bundle filter) make the gate tests fail.
- e2e: `mm-vedic.spec.ts` 11 of 11 (22 of 22 with `--repeat-each=2`); with `m61-a11y` and `m61-chart-packs`, 35 passed and 4 skipped (the screenshot walk); the other `mm-*` specs 72 of 72 and eight other settings, language and western specs 76 of 76.
- Docker (OrbStack): `seshatlas:mm5a` boots read-only with all capabilities dropped; `/api/methods` lists `vedic-default@1.0.0`; `docker-vedic-smoke.mjs` OK; the human-design, hebrew, western-blocks, western-timing, chart-style, guide and mesoamerican smokes pass on the same image.
- Fixtures: the Lahiri value at 2019-01-01 is held to 0.2 arcsecond against the published table; every other pin (the probe chart's cells, the Venus dasha dates, sunrise and the day parts, to the second) is **computed, not a published value**, and each test name says so.

### Notes for the owner
- **The Yogini dasha stores one 36-year cycle.** For the probe birth (1990) the cycle ended about 2022, so the `running` chain is empty today and the tab says "None". Two libraries show three cycles (108 years): a choice you may want to revisit (status 3.4; owner question 14).
- The kernel's sunrise is one second later than the consolidator's hand-run (the code's values are pinned); under `day_begins: midnight` the civil weekday serves the weekday, the hora lord, the choghadiya slot and the day parts.
- Three source or school wordings are on the wording review: the karana school name ("as the Surya Siddhanta gives the fixed four") and the tropical and Julian year source notes.

### Not run or not done
Firefox, WebKit, the whole Chromium suite after MM.5a, a real phone and a screen reader; the `corepack pnpm check` on the final tree (area runs only); Ashtottari, Abhijit, node dignities, a glossary and the square pictures (slice 5f), by decision.

