# MM.5c KP (Krishnamurti Paddhati, `kp`): evidence status

Written 2026-11-26 by the Sonnet consolidator of the evidence step, from one Haiku collector's note (K1, kept in the scratchpad). This file re-ran the derivation of the 249-part table in integer arcseconds, read the pack loader's limits, computed every fixture on our own Swiss backend, re-checked the collector's claims against the files (one was wrong, the Ascendant row of section 7.4) and compared our output with the printed output of an open-source program (32 rows, section 7.4). **Read first:** `docs/handoffs/mm-contracts.md` (2.2, 2.3, 3, 5.1 to 5.9, 6.6 "5c KP"), `docs/handoffs/mm-5a-status.md` and ADR-0126 (the Vedic provider that KP sits beside: the sidereal positions, the nakshatra arithmetic, the Vimshottari proportions, the place gate of a stored chart), `docs/handoffs/mm-6-status.md` (the model of this file). Calculation only (P2): nothing here or in the draft pack says what a lord, a cusp or a body means for a person. Nothing under `packages/`, `apps/`, `schemas/`, `SPEC.md` or `README.md` was touched, no YAML was added to the repository (the draft pack is inside this file, section 6) and nothing was committed.

Third-party files that the collector downloaded (repositories, notebooks, a CSV) are untrusted data. They were read only to check a number, a name or an order; no code or text was copied and nothing from them was run (the two notebooks were parsed as JSON by a script of ours). **No KP primary text was read** (the KP Reader volumes are copyrighted and were not accessible), so every KP-specific statement about houses, nodes and ruling planets rests on code, notebooks or search snippets, and is marked so. The commercial astrology SDK and API products found in search results were not read, opened or cited (plan decision of 2026-11-18, contract 5.6).

Tags: **CONFIRMED (source)** read in the cited text or code; **COMPUTED (method)** produced by a script here, never a published value; **NOT CONFIRMED** a lead or sources that disagree; **SNIPPET ONLY** a search result's text, page not read; **OWNER?** a choice that is not clearly the common convention (contract 2.3).
Sources (short ids; read dates 2026-11-26): **[K1]** the collector's note. **[SW]** the Swiss Ephemeris documentation (swisseph.htm section 2.8.6, swephprg.htm, the `#define` lines). **[VA]** VedicAstro (diliprk, commit a527866, 2026-01-07): `vedicastro/VedicAstro.py`, `vedicastro/data/KP_SL_Divisions.csv`, two study notebooks; `setup.py` says MIT, there is no LICENSE file. **[PJ]** PyJHora (naturalstupid, commit 12d4e78, AGPL-3.0-or-later). **[V5a]** `docs/handoffs/mm-5a-status.md` (its Vimshottari, nakshatra and ayanamsa evidence is reused, not repeated). **[JG]** jyotishganit (MIT; no KP code in it).
Scratch scripts (not in the repository): `/private/tmp/claude-501/-Users-kwongtn-seshatlas/e858a69e-a7b4-48d7-9f74-4f72f791e9d8/scratchpad/mm5c-run/` holds `derive.py` (the table in integer arcseconds, with every check of 3.1), `lookup.py` (our exact lookup), `fx.ts` (positions and cusps on the Swiss backend), `cmp.py` (the cross-check of 7.4), `eff.ts` (the effect sizes of 3.3 and 3.5), `check_yaml.py` (parses the draft YAML of section 6 as written in this file and runs the checks of 6.8). The collector's files are in `.../scratchpad/mm5c-evidence/` (`K1-kp.md`, `k1_249.py`, `k1_249_table.tsv`).

## 1. Status

| Item | State |
|---|---|
| Evidence step (5.6) | done 2026-11-26 |
| **Licence** (contract 2.3) | **No stop on the table.** The 249 parts are derived here by arithmetic from the Vimshottari proportions, row by row, with no table or text copied; the one open table found has four wrong boundaries and is not used. Owner question 7 asks for the pack licence and attribution as for 5a. The KP books are copyrighted: facts only |
| **Contract 2.3 stops** | **Two, both departures from the contract (section 10):** ruling planets are **not built** (the list, the day boundary and the Rahu and Ketu rule were not confirmed in any source read: owner question 1); the second Krishnamurti ayanamsa (Swiss mode 45) **needs an interface change** (`AYANAMSAS`, `swiss.ts`) and is not offered (owner question 2) |
| Round R-5c (E3 a new section 12.17, E4 the 12.8 pack-files bullet; E2 not needed) | **drafted** at the end of `docs/handoffs/mm-spec-proposal.md`, validated on a copy, **not authorised**; every round it follows is applied, so it needs no other round first |
| Build | **built 2026-11-26** after the owner authorised R-5c (section 14; ADR-0129) |
| Owner questions | 10, in section 11, each with a recommended answer |
| New error code | none (section 8.1); no new part-level reason |
| Existing tests changed | none expected; two existing lists gain a row by design (the provider ids in `snapshot.test.ts`, the pack-folder count) |
| Departures from contract 6.6 | three, marked in section 10 (ruling planets not built; the 249 rows are data and the derivation is a test; the ayanamsa and the house system are fixed, not options) |

## 2. Scope: what 5c is and is not (contract 6.6 "5c KP")
**In 5c** (contract 6.6, quoted in substance): provider `kp`, the Krishnamurti ayanamsa and the Placidus cusps (both exist in the backend), the 249-part table of star, sub and sub-sub lords as a pack whose derivation from the dasha proportions is checked by a test, and the lords of each planet and each cusp. Nothing but the four lords, the sign and the degree of a point is computed: **sign lord, star lord, sub lord, sub-sub lord**.
**Not in 5c** (later, or never; not part of this evidence step): **ruling planets** (section 3.6, owner question 1), **significators** of a house or a body, any rule for an event, any list of "houses signified" (interpretation, P2), horary and the horary number as an input (the contract says no horary), a dasha (the Vedic provider has it, §12.13), divisional charts (5b), Ashtakavarga and "rule held" lines (5d), square layouts (5f), matching, outer planets and Chiron, a glossary. The sookshma (fifth) level and deeper are not built (section 3.2).

## 3. Evidence

### 3.1 The 249 parts: how they arise (COMPUTED, re-run here in integer arcseconds)

| Claim | Status | Source |
|---|---|---|
| A nakshatra is 13 degrees 20 minutes, **48,000 arcseconds**; one Vimshottari year is therefore **400 arcseconds** (48,000 / 120). The lord of nakshatra n (0 = Ashvini) is `ring[n mod 9]` with the ring Ketu, Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury (years 7, 20, 6, 10, 7, 18, 16, 19, 17, total 120) | CONFIRMED for the ring and the years (BPHS 46.12 to 15 and four libraries, [V5a] 3.3); the arithmetic is ours | here |
| The nine **sub parts** of nakshatra n start from its own lord and follow the ring: sub k has lord `ring[(n + k) mod 9]` and span `400 x years`. That is 27 x 9 = **243** sub parts; each nakshatra's subs sum to 48,000 and the whole to **1,296,000** (asserted) | COMPUTED. Every source read that exposes a sub-lord starts the ring at the nakshatra's own lord ([VA] code and CSV, [PJ] code): no school differs on the start | here, `derive.py`; [K1] |

A sign boundary (a multiple of 108,000) that falls strictly inside a sub part **cuts it in two**. Checked for all 243 (COMPUTED, `derive.py`): exactly **6** do, so the table has 243 + 6 = **249 rows** (12 rows are the halves of 6 sub parts). The cuts, with our row numbers:

| Sign boundary | Nakshatra cut | Sub lord cut | Into the sub part | Rows |
|---|---|---|---|---|
| 30 degrees (Mesha / Vrishabha) | Krittika | Rahu | 2,800" (46'40") | 22 and 23 |
| 90 degrees (Mithuna / Karka) | Punarvasu | Moon | 2,000" (33'20") | 62 and 63 |
| 150 degrees (Simha / Kanya) | Uttara Phalguni | Rahu | 2,800" | 105 and 106 |
| 210 degrees (Tula / Vrischika) | Vishakha | Moon | 2,000" | 145 and 146 |
| 270 degrees (Dhanu / Makara) | Uttara Ashadha | Rahu | 2,800" | 188 and 189 |
| 330 degrees (Kumbha / Meena) | Purva Bhadrapada | Moon | 2,000" | 228 and 229 |

- The boundaries at 60, 180 and 300 degrees coincide with the end of a Saturn sub part (rows 41, 124 and 207: Mrigashira, Chitra, Dhanishta) and cut nothing; 0, 120 and 240 are nakshatra starts. (COMPUTED)
- Checks, all asserted by `derive.py`: 249 rows, contiguous from 0 to 1,296,000 with no gap or overlap; no row crosses a sign; each row lies inside one nakshatra; the span of each unsplit row equals 48,000 x years / 120; each sub lord's rows total 27 x 400 x its years (Ketu 75,600", Venus 216,000", Sun 64,800", Moon 108,000", Mars 75,600", Rahu 194,400", Jupiter 172,800", Saturn 205,200", Mercury 183,600"); the Sun and Jupiter are star lords of 30 rows each (27 and the three cut ones) and every other lord of 27. Row 1: Mesha, Ashvini, star Ketu, sub Ketu, 0 to 2,800"; row 249: Meena, Revati, star Mercury, sub Saturn, 1,288,400" to 1,296,000".
- **Boundary ownership** is the same in every source read (a point on a boundary belongs to the later part) and ours is `from <= x < to`. VedicAstro's own notebook output agrees: a cusp at 201 degrees 46'40" exactly (a sub boundary) is printed with the later sub lord, Saturn (section 7.4). ([K1] 1.1)
- **The open 249-row table, and why it is not copied.** [VA]'s CSV (249 rows; columns Sign, Nakshatra, From_DMS, To_DMS, RasiLord, NakshatraLord, SubLord) was compared with ours **by a script of ours over its numbers** (not run, not copied): 241 of 249 rows agree on sign, star lord, sub lord and both boundaries. The 8 others are **four wrong boundaries**, each seen from both sides: rows 75/76 at 108d 33'21" (exact 108d 33'20", 1" off); rows 171/172 at 245d 53'20" (exact 245d 33'20": Mars is given 10 years' length and Rahu 15, against 7 and 18); rows 201/202 at 290d 46'40" (exact 290d 26'40": Ketu is given 10 years' length, against 7); rows 212/213 at 306d 40'20" (exact 306d 40'00", a nakshatra boundary, 20" off). It also has nine fields with a stray trailing colon (rows 24, 70, 71, 72, 87, 88, 130, 131). These are defects, not a school: the derivation of this section is the rule the CSV follows everywhere else. ([K1] 1.3, **re-run here** with a second script; the same 8 rows)
- **The 1 to 249 number** is the "horary number" of published KP tables; horary is not built, and PyJHora's "KP number" is a different thing: `int(lon x 249 / 360) + 1`, an equal split of 1.4458 degrees, which differs from the table at 52.0 percent of 185,143 longitudes ([K1] 1.4, COMPUTED by the collector, not re-run here). The row number is kept in the pack and **not shown in the payload** (owner question 6).

### 3.2 The four lords of a longitude, and the sub-sub level (COMPUTED)

| Level | Name here | Rule |
|---|---|---|
| 1 | sign lord | fixed by the sign: Mars, Venus, Mercury, Moon, Sun, Mercury, Venus, Mars, Jupiter, Saturn, Saturn, Jupiter from Mesha (the classical lordship; [VA]'s CSV column agrees) |
| 2 | star lord | `ring[(nakshatra - 1) mod 9]` (1-based nakshatra), the same as the Vimshottari lord of the Moon's nakshatra |
| 3 | sub lord | the lord of the table row that holds the longitude |
| 4 | sub-sub lord | the whole sub part (the `whole` of a cut row, else the row) is divided into nine parts in the ring from the sub lord, each of the share `years / 120` of it |
| 5 and deeper | not built | the same rule again; the spans are not whole numbers of anything useful (below) |

- **Exact arithmetic.** In **thirds of an arcsecond** (call one a tick; a degree is 10,800 ticks) a sub part of lord years `y` spans `1,200 y` ticks and a sub-sub part of lord years `y'` inside it spans `1,200 y y' / 120 = 10 y y'` ticks: **a whole number, always**. All 2,187 sub-sub boundaries (243 x 9) are whole numbers of ticks; **1,080 of them are not whole arcseconds** (the first Ketu sub part's Ketu sub-sub part ends at 163 1/3 arcseconds), so a table in whole arcseconds, like [VA]'s CSV, cannot hold them. The fifth level (`y y' y'' / 12` ticks) is not whole, which is why the build stops at the fourth. (COMPUTED, `derive.py`)
- **The rounding rule that makes the lookup deterministic.** A longitude is a double. The lookup computes `x = longitude x 10,800` and rounds it to the nearest millionth of a tick (`Math.round(x x 1e6) / 1e6`, about 9e-11 degree), takes it modulo 3,888,000 (so a longitude a hair below 360 degrees is in row 1) and finds the row with `from x 3 <= x < to x 3` (the pack holds arcseconds; the code multiplies by 3). A longitude within a millionth of a tick below a boundary is treated as on it, so that a boundary written as `ticks / 10,800` lands in the later part. **All 2,194 distinct boundaries (rows and sub-sub parts) come back exactly** under this rule (0 failures); 62 of them are exact doubles (a multiple of 675 ticks) and are the ones the hand-worked tests use. The rule changes no lord for any real longitude (an ephemeris is not exact to 1e-10 degree) and is stated here so a test can pin it. This is a precision choice, not a school: no source sets another rule. ([K1] 1.5 said rounding "is a real choice"; thirds make it unnecessary below the fifth level.)
- [VA] and [PJ] work in floating-point degrees or arcminutes. Neither source was run at an exact boundary.
- **Placement of this lookup:** it reads the sidereal longitude only; it is independent of the ephemeris, so it can be tested with no backend.

### 3.3 The ayanamsa (CONFIRMED in documentation and code; the second mode is COMPUTED)
- The Swiss library has two modes with Krishnamurti's name: `SE_SIDM_KRISHNAMURTI` (5), "derived from his ayanamsha table" with `t0` 1 Jan 1900 and value 22.363889, which the documentation says came from a third party (a program's author) and that its own developer is not known; and `SE_SIDM_KRISHNAMURTI_VP291` (45, "Krishnamurti/Senthilathiban"), zero in 291 CE, whose uncertainty the documentation puts at about 50 arcseconds ([SW] 2.8.6, `#define` lines). In both code bases that expose KP, the KP setting maps to **mode 5** ([VA] `VedicAstro.py` line 55 default `Krishnamurti`, mapped by its flatlib fork to mode 5, the Senthilathiban name to 45; [PJ] `const.py` lines 325 and 333, `KP` to 5 and `KP-SENTHIL` to 45). Our backend's mode `krishnamurti` is mode 5 (`swiss.ts`, the `SIDM` map; `AYANAMSAS` in `providers/ephemeris.ts` has six modes and **no mode 45**).
- **The two modes differ by 72.45 arcseconds on our library, not 54.** The 54 arcseconds in the brief of this step is the documentation's difference under Newcomb precession; the documentation also says 72 to 73 with modern precession ([SW] 2.8.6), which [K1] 3.1 already records. Computed here with the library at 1900, 1950, 1990, 2000, 2024 and 2050 (mean plus nutation, `get_ayanamsa_ex_ut`): mode 45 minus mode 5 is 72.47, 72.46, 72.45, 72.45, 72.44 and 72.44 arcseconds. (COMPUTED, `eff.ts`; it confirms the modern-precession figure.))
- **The effect of the choice:** shifting the zodiac by 72.45 arcseconds changes the star lord of 0.15 percent, the sub lord of **1.37 percent** and the sub-sub lord of **12.26 percent** of the circle (185,143 longitudes at a stride of 7 arcseconds; COMPUTED). The Moon's sub lord differs between the Krishnamurti ayanamsa and Lahiri in 6.2 percent of 11,875 births (sub-sub 52.4 percent; a grid from 1930-01-01 at a fixed stride of 2.3377 days, not a random draw; COMPUTED), which is why the ayanamsa of this provider is fixed (owner question 2).
- Values (COMPUTED, not published): mode 5 at J2000 23.756370 degrees (the library's true value; ADR-0051), at the probe instant 1990-01-15 06:30 UT 23.624602 degrees (Lahiri 23.721454, [V5a] 3.1); mean ayanamsa of mode 5 at JD 2415020.0 (1900-01-01 12:00 UT) 22.363659, which is **0.83 arcsecond below** the documented 22.363889 (not investigated: the epoch convention of the documentation is not stated precisely); mode 45 at 291-03-21 04:02:45 UT (Julian calendar, the documented zero) 1.9e-7 degree, which reproduces the documented zero to 0.001 arcsecond.
- A practitioner FAQ names "KP (New)" and "KP (Old)" ayanamsas, one computed for the date and one a flat yearly table. SNIPPET ONLY ([K1] 3.2); not compared with the Swiss modes and not built.

### 3.4 The house system (NOT CONFIRMED against a KP primary text; COMPUTED on our backend)
- **Placidus** is the default of [VA] (`house_system = "Placidus"`, notebook comments "Default House for KP system") and of [PJ]'s `bhaava_madhya_kp` (Swiss system code `P`, docstring "KP is same as Swiss ephemeris Placidus method"). [PJ]'s own default is KN Rao (cusp minus 15, cusp, cusp plus 15) and its KP page calls the routine with that method, not with Placidus (`kpinfo_tab.py` line 60). Practitioner FAQs say KP software uses Placidus (SNIPPET ONLY). No KP primary text was read: owner question 4.
- **Sidereal Placidus on our backend** (`houses({ system: 'placidus', ayanamsa: 'krishnamurti' })`, Swiss `houses_ex2` with the sidereal flag) **equals the tropical Placidus cusps minus the ayanamsa**, to the fourth decimal at the probe: Ascendant 9.1200 degrees, cusps 9.1200, 39.9458, 64.8771, 88.7383, 115.4947, 148.9221 and the opposites. (COMPUTED, `fx.ts`.) The Swiss documentation says sidereal Koch makes no sense ([V5a] 3.7); it says nothing against sidereal Placidus.
- **The polar fallback.** Inside the polar circle Placidus is undefined and the backend returns **Porphyry** cusps with `used: 'porphyry'` (Tromso, 69.65 N 18.96 E, 1990-01-15 06:30 UT: `used` porphyry, Ascendant 216.6182). SPEC §12.4 already says this for the Western chart ("Placidus and Koch are undefined inside the polar circle, where Porphyry is used and the chart says so"); the Western provider records `used` and a `fallback` of `polar_latitude`. The same rule is recommended here: the cusps are computed, labelled with the system actually used, never refused and never presented as Placidus (owner question 4).
- The cusps need a place; the nine bodies' lords do not (section 8.1).

### 3.5 The node (NOT CONFIRMED for KP; the effect COMPUTED)
[VA] uses the **mean** node (flatlib's `NORTH_NODE` is Swiss id 10); [PJ] defaults to the **true** node (its own tests exist for both); a practitioner snippet says KP prefers the mean node (SNIPPET ONLY). The Vedic provider of this project and the Western one default to `true` ([V5a] 3.7). **The effect in KP is large** (11,875 births on the grid above; COMPUTED, `eff.ts`): Rahu's sign lord differs between the two nodes in 2.9 percent of births, its star lord in 7.3, its **sub lord in 55.9** and its sub-sub lord in 86.8 percent. The F1 fixture of 7.4 uses the mean node (its program does) and agrees with it; the probe chart of 7.3 shows both. Option `node`, default `true`, the owner decides (owner question 3).

### 3.6 Ruling planets: NOT BUILT (NOT CONFIRMED in every source read)
Neither [VA], [PJ] nor [JG] implements ruling planets. The variants found are all SNIPPET ONLY or a summariser's text: five (the weekday lord, the lords of the Moon's sign and star, the lords of the Ascendant's sign and star); seven (the five and the two sub lords, or another seven with no star lord of the Moon); the day lord from sunrise or from the calendar date (the Vedic `day_begins` option has both readings, [V5a] 5 item 10); and the **substitution rule for Rahu and Ketu was found in no source read**. A weighting or ranking of the planets was seen and is a significator ranking (not recorded). The procedure is therefore **not confirmed** and is not built from memory: owner question 1, recommended **not built in 5c**. What the chart does show is the lords of the Moon and of cusp 1 at birth as ordinary rows; no list is labelled "ruling planets". ([K1] 4)

### 3.7 The licence state (contract 2.3; not legal advice)
- **The table**: derived here by arithmetic from the Vimshottari years, which the project already ships as facts with their sources (the `vedic-default` pack, question 1 of [V5a]); nothing of any KP book, table or program is copied. The K. S. Krishnamurti KP Reader books are treated as copyrighted; no page of them was read. The pack is proposed `CC0-1.0` as the other method packs (owner question 7).
- **[VA]**: `setup.py` line 12 `license="MIT"` and the README badge, **no LICENSE file in the tree**; the claim is NOT CONFIRMED as a grant. Its CSV and its notebooks were read as data (numbers only) and nothing is shipped from them; the notebooks' printed longitudes and lords are used once as a cross-check (7.4) and are not a fixture of the test suite. **[PJ]** is AGPL-3.0-or-later: facts compared as text, no code or table copied. **[JG]** MIT, no KP code. **flatlib** (the sidereal fork [VA] installs) is MIT.
- **Names.** "KP", "Krishnamurti Paddhati", "sub lord", "star lord" and the nakshatra names are classical or descriptive; one search for a trademark on "Krishnamurti Paddhati" found only marks of Jiddu Krishnamurti's own works and an unrelated Indian "KP" book-class application; **not checked at the Indian register** ([K1] 6). The tab label is a name, not a claim (owner question 8).
- **Swiss Ephemeris** under its AGPL option as the project already does (`docs/LICENSING.md`); no new data file is needed.

## 4. The algorithm (what the provider computes)
Input: `birth.datetime` as an instant (`exact` or `approximate`, computed and flagged as Western does), `birth.tz` (not read), the optional `birth.location`. No as-of instant is read. All steps are pure core code over `EphemerisBackend` (no clock, no random call, no `node:` import).
1. **Guards.** The birth year outside 1000 to 3000: `DATE_OUT_OF_RANGE`. `backend.ayanamsa(jd, 'krishnamurti')` null (the astronomy-engine fallback has no sidereal zodiac): `EPHEMERIS_UNAVAILABLE` for the whole chart.
2. **Nine bodies.** For Sun, Moon, Mars, Mercury, Jupiter, Venus and Saturn: `body({ body, jd, ayanamsa: 'krishnamurti' })` (sidereal longitude). Rahu is `${node}_node` with the same ayanamsa and Ketu is Rahu plus 180 degrees. A body the backend cannot answer is `EPHEMERIS_UNAVAILABLE` for the whole chart (never a chart without Rahu and Ketu).
3. **Sign, degree, nakshatra.** The sign is `floor(longitude / 30) + 1`, the degree the longitude minus 30 times the sign minus 1, shown to 4 decimals; the nakshatra is the `nak` of the row that holds the longitude (step 4).
4. **Lookup** (3.2): `x = round(longitude x 10,800, 1e-6)` ticks, modulo 3,888,000; the row with `from x 3 <= x < to x 3`; `sign_lord` from the sign; `star_lord = ring[(nak - 1) mod 9]`; `sub_lord = row.sub`; with the option `sub_sub` on, the sub-sub lord: `[a, b] = row.whole ?? [row.from, row.to]`, `p = x - 3a`, then the nine lords in the ring from `row.sub`, the part of lord `L` being `10 x years(sub) x years(L)` ticks long, the first part whose end is above `p` being the answer (`null` when the option is off).
5. **Cusps (place).** `houses({ jd, lat, lon, system: 'placidus', ayanamsa: 'krishnamurti' })`; `used` and, when it is not `placidus`, `fallback: 'polar_latitude'`; the twelve cusps go through steps 3 and 4. No place: `{ status: 'unavailable', reason: 'location_required' }`; the place withheld by the gate: the same with `place_withheld`.
6. **Record** the backend and its version in `library`, the resolved options (`ayanamsa`, `ayanamsa_degrees` at the birth instant, `node`, `sub_sub`, `house_system`), the pack `{ id@version, hash, school }`, `approximate_time` and the names the render needs in `labels`.
Cost: 9 `body()` calls, one `houses()` call, 21 lookups of at most 249 rows each (a millisecond on Swiss).

## 5. Disagreements and choices, each with a recommended default

| # | Item | What differs | Recommended default | Where it goes |
|---|---|---|---|---|
| 1 | Where the 249 rows come from | an open CSV (four wrong boundaries, nine malformed fields) against the derivation | **derive**; the CSV is not copied; a test re-derives every row | pack `table.yaml`; owner question 7 |
| 2 | The sub-lord start point | no source differs (all start at the nakshatra's own lord) | the nakshatra's lord | none (no school) |
| 3 | The 1 to 249 number | the table (rows) against an equal split of 360/249 degrees ([PJ]) | the table's row number, kept in the pack, **not shown** | owner question 6 |
| 4 | Rounding and boundary ownership | whole arcseconds ([VA] CSV), floats (both libraries), exact rationals | exact in thirds of an arcsecond, rounded to a millionth of a tick; a boundary belongs to the later part | section 3.2; owner question 5 |
| 5 | The ayanamsa | Swiss mode 5 against mode 45 (72.45" apart); "KP new and old" (a snippet) | mode 5 only, fixed and recorded; mode 45 needs an interface change | owner question 2 (a 2.3 stop) |
| 6 | The node | mean ([VA]), true ([PJ]); a snippet says mean | `true`, option `mean` | owner question 3 |
| 7 | The house system | Placidus ([VA], [PJ] method 3); KN Rao ([PJ]'s KP page and default) | Placidus fixed; Porphyry where the backend falls back, recorded | owner question 4 |
| 8 | Ruling planets | five or seven; Rahu and Ketu rule not found; day boundary | **not built** | owner question 1 (a 2.3 stop) |
| 9 | The depth | the fourth level (sub-sub) is whole in thirds; the fifth is not | the fourth, as an option, default on | owner question 5 |
| 10 | What a planet row carries | the house of the planet, a retrograde flag, the row number | none of the three | owner question 6 |

## 6. Draft pack `kp-default` (NOT written to `packages/`)
Licence `CC0-1.0` (owner question 7). Parser notes (to be `packages/core/src/providers/chart-data-kp.ts`, after `chart-data-bazi.ts`): `filesByName(files, ['schools','signs','nakshatras','proportions','table'], issues)` runs `hostile` (reserved keys and at most 200,000 nodes in all, `chart-data.ts` lines 35 and 48 to 62); each table file has the top key `tables`, a map of table ids (`^[a-z][a-z0-9-]{0,39}$`, **at most 60 entries a map**: `MAX_ITEMS`, `entries()`, lines 36 and 103 to 121, which counts the keys of a map and **not the length of a list**); a list, such as the 249 rows, is a plain array and is limited only by the node count (the 249 rows are about 1,800 nodes; the Human Design wheel holds its 64 gates in one list the same way). `name` and `source` are read as in `head()` (a `source` is plain text of at most **600 characters**, `MAX_SOURCE`, line 38: the long derivation lives in `ATTRIBUTION.md`); `schools.yaml` by `schoolsOf` and `pickSchool`; `contentHash` is `pack.hash`. A row key is `row`, not `n`, so no YAML 1.1 reader takes it for a boolean. The folder is `packages/packs/methods/kp-default/` with an `ATTRIBUTION.md` (section 13) and a section in `docs/CHART-DATA-PACKS.md` with `# example-pack:` blocks.

### 6.1 `method.yaml`
```yaml
schema: seshatlas/method/v1
id: kp-default
version: 1.0.0
name: { en: "KP (Krishnamurti Paddhati): the 249-part table of sign, star, sub and sub-sub lords" }
description: { en: "The zodiac cut into 249 parts by the proportions of the Vimshottari years (each of the 27 nakshatras into nine sub parts, each sign boundary that falls inside a part cutting it in two), the nine lords with their years, the sign lords and the 27 nakshatra names, written out as data. Names and numbers only; nothing is interpreted." }
publisher: builtin
license:
  spdx: "CC0-1.0"
  note: "Names, numbers and arithmetic only. The table is derived from the Vimshottari proportions and re-derived row by row by a test; no table, text or code of any book or program is copied. See ATTRIBUTION.md."
adapter: kp
input_kind: chart
data:
  - ./schools.yaml
  - ./signs.yaml
  - ./nakshatras.yaml
  - ./proportions.yaml
  - ./table.yaml
```

### 6.2 `signs.yaml`
```yaml
# signs.yaml: the twelve signs in order from 0 degrees sidereal, each with its lord (the first level of a KP lookup).
# The lord is the classical one; nothing else about a sign is stored here. Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/kp-signs/v1
tables:
  default:
    name: { en: "The twelve signs and their lords" }
    source: "The order and the twelve names (Mesha to Meena) in two English editions of Brihat Parashara Hora Shastra, read 2026-11-26. The lords are the classical lordships, Mars for Mesha and Vrischika, Venus for Vrishabha and Tula, Mercury for Mithuna and Kanya, the Moon for Karka, the Sun for Simha, Jupiter for Dhanu and Meena, Saturn for Makara and Kumbha, on which every table read agrees (mm-5a-status.md 3.2). Facts only; no sentence of any edition is copied."
    signs:
      - { id: mesha, latin: Mesha, lord: mars }
      - { id: vrishabha, latin: Vrishabha, lord: venus }
      - { id: mithuna, latin: Mithuna, lord: mercury }
      - { id: karka, latin: Karka, lord: moon }
      - { id: simha, latin: Simha, lord: sun }
      - { id: kanya, latin: Kanya, lord: mercury }
      - { id: tula, latin: Tula, lord: venus }
      - { id: vrischika, latin: Vrischika, lord: mars }
      - { id: dhanu, latin: Dhanu, lord: jupiter }
      - { id: makara, latin: Makara, lord: saturn }
      - { id: kumbha, latin: Kumbha, lord: saturn }
      - { id: meena, latin: Meena, lord: jupiter }
```

### 6.3 `nakshatras.yaml`
```yaml
# nakshatras.yaml: the 27 nakshatras of equal width (13 degrees 20 minutes) from 0 degrees sidereal Aries; the same list as vedic-default.
# Only the names are stored: the lord of a nakshatra follows from proportions.yaml, and its position from table.yaml. Hand-written.
schema: seshatlas/kp-nakshatras/v1
tables:
  default:
    name: { en: "27 nakshatras" }
    source: "The 27 names in order from Ashvini to Revati, each 13 degrees 20 minutes from 0 degrees sidereal Aries: two English editions of Brihat Parashara Hora Shastra and Sewell and Dikshit, The Indian Calendar (1896, public domain), read 2026-11-26; the same list as the vedic-default pack (mm-5a-status.md 3.2). The spellings are the common Latin letters; the editions spell the same names differently."
    count: 27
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

### 6.4 `proportions.yaml`
```yaml
# proportions.yaml: the nine lords in ring order with the years whose proportions divide a whole into parts. The lord of nakshatra n (1 to 27) is the lord at
# position (first_star_lord + n - 1) modulo the length of the ring. The nine parts of a nakshatra (the sub parts) and the nine parts of a sub part (the sub-sub parts)
# start with the lord of the whole they divide and follow the ring, each part having the share years / total_years of the whole. Hand-written.
schema: seshatlas/kp-proportions/v1
tables:
  default:
    name: { en: "The nine lords and the proportions of their years" }
    source: "The order Ketu, Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury and the years 7, 20, 6, 10, 7, 18, 16, 19, 17 (120 in all): Brihat Parashara Hora Shastra chapter 46 verses 12 to 15 and four open-source calculators that agree (mm-5a-status.md 3.3). Ashvini belongs to the first lord. The same proportions divide a nakshatra into its sub parts and a sub part into its sub-sub parts: derived and checked here (mm-5c-status.md 3.1), no KP text was read."
    total_years: 120
    first_star_lord: 0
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
```

### 6.5 `table.yaml`
```yaml
# table.yaml: the 249-part table. A row is a stretch of the sidereal zodiac in ARCSECONDS from 0 degrees (1,296,000 round the circle): `from` (inclusive) to `to`
# (exclusive), the nakshatra `nak` (1 to 27) it lies in and its sub lord `sub`. The star lord follows from `nak` and proportions.yaml; the sign from `from`.
# `whole` is present only on a row that a sign boundary cut: the stretch of the whole sub part before the cut (the sub-sub parts divide that stretch).
# A longitude on a boundary belongs to the later row. The table is derived from proportions.yaml and checked row by row by a test. Hand-written.
schema: seshatlas/kp-table/v1
tables:
  default:
    name: { en: "The 249-part table" }
    source: "Derived in arcseconds from proportions.yaml: nakshatra n (0 to 26) is 48,000 arcseconds from n times 48,000; its nine sub parts start with the star lord and follow the ring, each 400 times its lord's years; a sign boundary (a multiple of 108,000) inside a sub part cuts it in two, six times (243 + 6 = 249 rows). A test re-derives every row. No table or book is copied; an open table read for a cross-check has four wrong boundaries (mm-5c-status.md 3.1) and is not used."
    unit: arcsecond
    total: 1296000
    rows:
      - { row: 1, from: 0, to: 2800, nak: 1, sub: ketu }
      - { row: 2, from: 2800, to: 10800, nak: 1, sub: venus }
      - { row: 3, from: 10800, to: 13200, nak: 1, sub: sun }
      - { row: 4, from: 13200, to: 17200, nak: 1, sub: moon }
      - { row: 5, from: 17200, to: 20000, nak: 1, sub: mars }
      - { row: 6, from: 20000, to: 27200, nak: 1, sub: rahu }
      - { row: 7, from: 27200, to: 33600, nak: 1, sub: jupiter }
      - { row: 8, from: 33600, to: 41200, nak: 1, sub: saturn }
      - { row: 9, from: 41200, to: 48000, nak: 1, sub: mercury }
      - { row: 10, from: 48000, to: 56000, nak: 2, sub: venus }
      - { row: 11, from: 56000, to: 58400, nak: 2, sub: sun }
      - { row: 12, from: 58400, to: 62400, nak: 2, sub: moon }
      - { row: 13, from: 62400, to: 65200, nak: 2, sub: mars }
      - { row: 14, from: 65200, to: 72400, nak: 2, sub: rahu }
      - { row: 15, from: 72400, to: 78800, nak: 2, sub: jupiter }
      - { row: 16, from: 78800, to: 86400, nak: 2, sub: saturn }
      - { row: 17, from: 86400, to: 93200, nak: 2, sub: mercury }
      - { row: 18, from: 93200, to: 96000, nak: 2, sub: ketu }
      - { row: 19, from: 96000, to: 98400, nak: 3, sub: sun }
      - { row: 20, from: 98400, to: 102400, nak: 3, sub: moon }
      - { row: 21, from: 102400, to: 105200, nak: 3, sub: mars }
      - { row: 22, from: 105200, to: 108000, nak: 3, sub: rahu, whole: [105200, 112400] }
      - { row: 23, from: 108000, to: 112400, nak: 3, sub: rahu, whole: [105200, 112400] }
      - { row: 24, from: 112400, to: 118800, nak: 3, sub: jupiter }
      - { row: 25, from: 118800, to: 126400, nak: 3, sub: saturn }
      - { row: 26, from: 126400, to: 133200, nak: 3, sub: mercury }
      - { row: 27, from: 133200, to: 136000, nak: 3, sub: ketu }
      - { row: 28, from: 136000, to: 144000, nak: 3, sub: venus }
      - { row: 29, from: 144000, to: 148000, nak: 4, sub: moon }
      - { row: 30, from: 148000, to: 150800, nak: 4, sub: mars }
      - { row: 31, from: 150800, to: 158000, nak: 4, sub: rahu }
      - { row: 32, from: 158000, to: 164400, nak: 4, sub: jupiter }
      - { row: 33, from: 164400, to: 172000, nak: 4, sub: saturn }
      - { row: 34, from: 172000, to: 178800, nak: 4, sub: mercury }
      - { row: 35, from: 178800, to: 181600, nak: 4, sub: ketu }
      - { row: 36, from: 181600, to: 189600, nak: 4, sub: venus }
      - { row: 37, from: 189600, to: 192000, nak: 4, sub: sun }
      - { row: 38, from: 192000, to: 194800, nak: 5, sub: mars }
      - { row: 39, from: 194800, to: 202000, nak: 5, sub: rahu }
      - { row: 40, from: 202000, to: 208400, nak: 5, sub: jupiter }
      - { row: 41, from: 208400, to: 216000, nak: 5, sub: saturn }
      - { row: 42, from: 216000, to: 222800, nak: 5, sub: mercury }
      - { row: 43, from: 222800, to: 225600, nak: 5, sub: ketu }
      - { row: 44, from: 225600, to: 233600, nak: 5, sub: venus }
      - { row: 45, from: 233600, to: 236000, nak: 5, sub: sun }
      - { row: 46, from: 236000, to: 240000, nak: 5, sub: moon }
      - { row: 47, from: 240000, to: 247200, nak: 6, sub: rahu }
      - { row: 48, from: 247200, to: 253600, nak: 6, sub: jupiter }
      - { row: 49, from: 253600, to: 261200, nak: 6, sub: saturn }
      - { row: 50, from: 261200, to: 268000, nak: 6, sub: mercury }
      - { row: 51, from: 268000, to: 270800, nak: 6, sub: ketu }
      - { row: 52, from: 270800, to: 278800, nak: 6, sub: venus }
      - { row: 53, from: 278800, to: 281200, nak: 6, sub: sun }
      - { row: 54, from: 281200, to: 285200, nak: 6, sub: moon }
      - { row: 55, from: 285200, to: 288000, nak: 6, sub: mars }
      - { row: 56, from: 288000, to: 294400, nak: 7, sub: jupiter }
      - { row: 57, from: 294400, to: 302000, nak: 7, sub: saturn }
      - { row: 58, from: 302000, to: 308800, nak: 7, sub: mercury }
      - { row: 59, from: 308800, to: 311600, nak: 7, sub: ketu }
      - { row: 60, from: 311600, to: 319600, nak: 7, sub: venus }
      - { row: 61, from: 319600, to: 322000, nak: 7, sub: sun }
      - { row: 62, from: 322000, to: 324000, nak: 7, sub: moon, whole: [322000, 326000] }
      - { row: 63, from: 324000, to: 326000, nak: 7, sub: moon, whole: [322000, 326000] }
      - { row: 64, from: 326000, to: 328800, nak: 7, sub: mars }
      - { row: 65, from: 328800, to: 336000, nak: 7, sub: rahu }
      - { row: 66, from: 336000, to: 343600, nak: 8, sub: saturn }
      - { row: 67, from: 343600, to: 350400, nak: 8, sub: mercury }
      - { row: 68, from: 350400, to: 353200, nak: 8, sub: ketu }
      - { row: 69, from: 353200, to: 361200, nak: 8, sub: venus }
      - { row: 70, from: 361200, to: 363600, nak: 8, sub: sun }
      - { row: 71, from: 363600, to: 367600, nak: 8, sub: moon }
      - { row: 72, from: 367600, to: 370400, nak: 8, sub: mars }
      - { row: 73, from: 370400, to: 377600, nak: 8, sub: rahu }
      - { row: 74, from: 377600, to: 384000, nak: 8, sub: jupiter }
      - { row: 75, from: 384000, to: 390800, nak: 9, sub: mercury }
      - { row: 76, from: 390800, to: 393600, nak: 9, sub: ketu }
      - { row: 77, from: 393600, to: 401600, nak: 9, sub: venus }
      - { row: 78, from: 401600, to: 404000, nak: 9, sub: sun }
      - { row: 79, from: 404000, to: 408000, nak: 9, sub: moon }
      - { row: 80, from: 408000, to: 410800, nak: 9, sub: mars }
      - { row: 81, from: 410800, to: 418000, nak: 9, sub: rahu }
      - { row: 82, from: 418000, to: 424400, nak: 9, sub: jupiter }
      - { row: 83, from: 424400, to: 432000, nak: 9, sub: saturn }
      - { row: 84, from: 432000, to: 434800, nak: 10, sub: ketu }
      - { row: 85, from: 434800, to: 442800, nak: 10, sub: venus }
      - { row: 86, from: 442800, to: 445200, nak: 10, sub: sun }
      - { row: 87, from: 445200, to: 449200, nak: 10, sub: moon }
      - { row: 88, from: 449200, to: 452000, nak: 10, sub: mars }
      - { row: 89, from: 452000, to: 459200, nak: 10, sub: rahu }
      - { row: 90, from: 459200, to: 465600, nak: 10, sub: jupiter }
      - { row: 91, from: 465600, to: 473200, nak: 10, sub: saturn }
      - { row: 92, from: 473200, to: 480000, nak: 10, sub: mercury }
      - { row: 93, from: 480000, to: 488000, nak: 11, sub: venus }
      - { row: 94, from: 488000, to: 490400, nak: 11, sub: sun }
      - { row: 95, from: 490400, to: 494400, nak: 11, sub: moon }
      - { row: 96, from: 494400, to: 497200, nak: 11, sub: mars }
      - { row: 97, from: 497200, to: 504400, nak: 11, sub: rahu }
      - { row: 98, from: 504400, to: 510800, nak: 11, sub: jupiter }
      - { row: 99, from: 510800, to: 518400, nak: 11, sub: saturn }
      - { row: 100, from: 518400, to: 525200, nak: 11, sub: mercury }
      - { row: 101, from: 525200, to: 528000, nak: 11, sub: ketu }
      - { row: 102, from: 528000, to: 530400, nak: 12, sub: sun }
      - { row: 103, from: 530400, to: 534400, nak: 12, sub: moon }
      - { row: 104, from: 534400, to: 537200, nak: 12, sub: mars }
      - { row: 105, from: 537200, to: 540000, nak: 12, sub: rahu, whole: [537200, 544400] }
      - { row: 106, from: 540000, to: 544400, nak: 12, sub: rahu, whole: [537200, 544400] }
      - { row: 107, from: 544400, to: 550800, nak: 12, sub: jupiter }
      - { row: 108, from: 550800, to: 558400, nak: 12, sub: saturn }
      - { row: 109, from: 558400, to: 565200, nak: 12, sub: mercury }
      - { row: 110, from: 565200, to: 568000, nak: 12, sub: ketu }
      - { row: 111, from: 568000, to: 576000, nak: 12, sub: venus }
      - { row: 112, from: 576000, to: 580000, nak: 13, sub: moon }
      - { row: 113, from: 580000, to: 582800, nak: 13, sub: mars }
      - { row: 114, from: 582800, to: 590000, nak: 13, sub: rahu }
      - { row: 115, from: 590000, to: 596400, nak: 13, sub: jupiter }
      - { row: 116, from: 596400, to: 604000, nak: 13, sub: saturn }
      - { row: 117, from: 604000, to: 610800, nak: 13, sub: mercury }
      - { row: 118, from: 610800, to: 613600, nak: 13, sub: ketu }
      - { row: 119, from: 613600, to: 621600, nak: 13, sub: venus }
      - { row: 120, from: 621600, to: 624000, nak: 13, sub: sun }
      - { row: 121, from: 624000, to: 626800, nak: 14, sub: mars }
      - { row: 122, from: 626800, to: 634000, nak: 14, sub: rahu }
      - { row: 123, from: 634000, to: 640400, nak: 14, sub: jupiter }
      - { row: 124, from: 640400, to: 648000, nak: 14, sub: saturn }
      - { row: 125, from: 648000, to: 654800, nak: 14, sub: mercury }
      - { row: 126, from: 654800, to: 657600, nak: 14, sub: ketu }
      - { row: 127, from: 657600, to: 665600, nak: 14, sub: venus }
      - { row: 128, from: 665600, to: 668000, nak: 14, sub: sun }
      - { row: 129, from: 668000, to: 672000, nak: 14, sub: moon }
      - { row: 130, from: 672000, to: 679200, nak: 15, sub: rahu }
      - { row: 131, from: 679200, to: 685600, nak: 15, sub: jupiter }
      - { row: 132, from: 685600, to: 693200, nak: 15, sub: saturn }
      - { row: 133, from: 693200, to: 700000, nak: 15, sub: mercury }
      - { row: 134, from: 700000, to: 702800, nak: 15, sub: ketu }
      - { row: 135, from: 702800, to: 710800, nak: 15, sub: venus }
      - { row: 136, from: 710800, to: 713200, nak: 15, sub: sun }
      - { row: 137, from: 713200, to: 717200, nak: 15, sub: moon }
      - { row: 138, from: 717200, to: 720000, nak: 15, sub: mars }
      - { row: 139, from: 720000, to: 726400, nak: 16, sub: jupiter }
      - { row: 140, from: 726400, to: 734000, nak: 16, sub: saturn }
      - { row: 141, from: 734000, to: 740800, nak: 16, sub: mercury }
      - { row: 142, from: 740800, to: 743600, nak: 16, sub: ketu }
      - { row: 143, from: 743600, to: 751600, nak: 16, sub: venus }
      - { row: 144, from: 751600, to: 754000, nak: 16, sub: sun }
      - { row: 145, from: 754000, to: 756000, nak: 16, sub: moon, whole: [754000, 758000] }
      - { row: 146, from: 756000, to: 758000, nak: 16, sub: moon, whole: [754000, 758000] }
      - { row: 147, from: 758000, to: 760800, nak: 16, sub: mars }
      - { row: 148, from: 760800, to: 768000, nak: 16, sub: rahu }
      - { row: 149, from: 768000, to: 775600, nak: 17, sub: saturn }
      - { row: 150, from: 775600, to: 782400, nak: 17, sub: mercury }
      - { row: 151, from: 782400, to: 785200, nak: 17, sub: ketu }
      - { row: 152, from: 785200, to: 793200, nak: 17, sub: venus }
      - { row: 153, from: 793200, to: 795600, nak: 17, sub: sun }
      - { row: 154, from: 795600, to: 799600, nak: 17, sub: moon }
      - { row: 155, from: 799600, to: 802400, nak: 17, sub: mars }
      - { row: 156, from: 802400, to: 809600, nak: 17, sub: rahu }
      - { row: 157, from: 809600, to: 816000, nak: 17, sub: jupiter }
      - { row: 158, from: 816000, to: 822800, nak: 18, sub: mercury }
      - { row: 159, from: 822800, to: 825600, nak: 18, sub: ketu }
      - { row: 160, from: 825600, to: 833600, nak: 18, sub: venus }
      - { row: 161, from: 833600, to: 836000, nak: 18, sub: sun }
      - { row: 162, from: 836000, to: 840000, nak: 18, sub: moon }
      - { row: 163, from: 840000, to: 842800, nak: 18, sub: mars }
      - { row: 164, from: 842800, to: 850000, nak: 18, sub: rahu }
      - { row: 165, from: 850000, to: 856400, nak: 18, sub: jupiter }
      - { row: 166, from: 856400, to: 864000, nak: 18, sub: saturn }
      - { row: 167, from: 864000, to: 866800, nak: 19, sub: ketu }
      - { row: 168, from: 866800, to: 874800, nak: 19, sub: venus }
      - { row: 169, from: 874800, to: 877200, nak: 19, sub: sun }
      - { row: 170, from: 877200, to: 881200, nak: 19, sub: moon }
      - { row: 171, from: 881200, to: 884000, nak: 19, sub: mars }
      - { row: 172, from: 884000, to: 891200, nak: 19, sub: rahu }
      - { row: 173, from: 891200, to: 897600, nak: 19, sub: jupiter }
      - { row: 174, from: 897600, to: 905200, nak: 19, sub: saturn }
      - { row: 175, from: 905200, to: 912000, nak: 19, sub: mercury }
      - { row: 176, from: 912000, to: 920000, nak: 20, sub: venus }
      - { row: 177, from: 920000, to: 922400, nak: 20, sub: sun }
      - { row: 178, from: 922400, to: 926400, nak: 20, sub: moon }
      - { row: 179, from: 926400, to: 929200, nak: 20, sub: mars }
      - { row: 180, from: 929200, to: 936400, nak: 20, sub: rahu }
      - { row: 181, from: 936400, to: 942800, nak: 20, sub: jupiter }
      - { row: 182, from: 942800, to: 950400, nak: 20, sub: saturn }
      - { row: 183, from: 950400, to: 957200, nak: 20, sub: mercury }
      - { row: 184, from: 957200, to: 960000, nak: 20, sub: ketu }
      - { row: 185, from: 960000, to: 962400, nak: 21, sub: sun }
      - { row: 186, from: 962400, to: 966400, nak: 21, sub: moon }
      - { row: 187, from: 966400, to: 969200, nak: 21, sub: mars }
      - { row: 188, from: 969200, to: 972000, nak: 21, sub: rahu, whole: [969200, 976400] }
      - { row: 189, from: 972000, to: 976400, nak: 21, sub: rahu, whole: [969200, 976400] }
      - { row: 190, from: 976400, to: 982800, nak: 21, sub: jupiter }
      - { row: 191, from: 982800, to: 990400, nak: 21, sub: saturn }
      - { row: 192, from: 990400, to: 997200, nak: 21, sub: mercury }
      - { row: 193, from: 997200, to: 1000000, nak: 21, sub: ketu }
      - { row: 194, from: 1000000, to: 1008000, nak: 21, sub: venus }
      - { row: 195, from: 1008000, to: 1012000, nak: 22, sub: moon }
      - { row: 196, from: 1012000, to: 1014800, nak: 22, sub: mars }
      - { row: 197, from: 1014800, to: 1022000, nak: 22, sub: rahu }
      - { row: 198, from: 1022000, to: 1028400, nak: 22, sub: jupiter }
      - { row: 199, from: 1028400, to: 1036000, nak: 22, sub: saturn }
      - { row: 200, from: 1036000, to: 1042800, nak: 22, sub: mercury }
      - { row: 201, from: 1042800, to: 1045600, nak: 22, sub: ketu }
      - { row: 202, from: 1045600, to: 1053600, nak: 22, sub: venus }
      - { row: 203, from: 1053600, to: 1056000, nak: 22, sub: sun }
      - { row: 204, from: 1056000, to: 1058800, nak: 23, sub: mars }
      - { row: 205, from: 1058800, to: 1066000, nak: 23, sub: rahu }
      - { row: 206, from: 1066000, to: 1072400, nak: 23, sub: jupiter }
      - { row: 207, from: 1072400, to: 1080000, nak: 23, sub: saturn }
      - { row: 208, from: 1080000, to: 1086800, nak: 23, sub: mercury }
      - { row: 209, from: 1086800, to: 1089600, nak: 23, sub: ketu }
      - { row: 210, from: 1089600, to: 1097600, nak: 23, sub: venus }
      - { row: 211, from: 1097600, to: 1100000, nak: 23, sub: sun }
      - { row: 212, from: 1100000, to: 1104000, nak: 23, sub: moon }
      - { row: 213, from: 1104000, to: 1111200, nak: 24, sub: rahu }
      - { row: 214, from: 1111200, to: 1117600, nak: 24, sub: jupiter }
      - { row: 215, from: 1117600, to: 1125200, nak: 24, sub: saturn }
      - { row: 216, from: 1125200, to: 1132000, nak: 24, sub: mercury }
      - { row: 217, from: 1132000, to: 1134800, nak: 24, sub: ketu }
      - { row: 218, from: 1134800, to: 1142800, nak: 24, sub: venus }
      - { row: 219, from: 1142800, to: 1145200, nak: 24, sub: sun }
      - { row: 220, from: 1145200, to: 1149200, nak: 24, sub: moon }
      - { row: 221, from: 1149200, to: 1152000, nak: 24, sub: mars }
      - { row: 222, from: 1152000, to: 1158400, nak: 25, sub: jupiter }
      - { row: 223, from: 1158400, to: 1166000, nak: 25, sub: saturn }
      - { row: 224, from: 1166000, to: 1172800, nak: 25, sub: mercury }
      - { row: 225, from: 1172800, to: 1175600, nak: 25, sub: ketu }
      - { row: 226, from: 1175600, to: 1183600, nak: 25, sub: venus }
      - { row: 227, from: 1183600, to: 1186000, nak: 25, sub: sun }
      - { row: 228, from: 1186000, to: 1188000, nak: 25, sub: moon, whole: [1186000, 1190000] }
      - { row: 229, from: 1188000, to: 1190000, nak: 25, sub: moon, whole: [1186000, 1190000] }
      - { row: 230, from: 1190000, to: 1192800, nak: 25, sub: mars }
      - { row: 231, from: 1192800, to: 1200000, nak: 25, sub: rahu }
      - { row: 232, from: 1200000, to: 1207600, nak: 26, sub: saturn }
      - { row: 233, from: 1207600, to: 1214400, nak: 26, sub: mercury }
      - { row: 234, from: 1214400, to: 1217200, nak: 26, sub: ketu }
      - { row: 235, from: 1217200, to: 1225200, nak: 26, sub: venus }
      - { row: 236, from: 1225200, to: 1227600, nak: 26, sub: sun }
      - { row: 237, from: 1227600, to: 1231600, nak: 26, sub: moon }
      - { row: 238, from: 1231600, to: 1234400, nak: 26, sub: mars }
      - { row: 239, from: 1234400, to: 1241600, nak: 26, sub: rahu }
      - { row: 240, from: 1241600, to: 1248000, nak: 26, sub: jupiter }
      - { row: 241, from: 1248000, to: 1254800, nak: 27, sub: mercury }
      - { row: 242, from: 1254800, to: 1257600, nak: 27, sub: ketu }
      - { row: 243, from: 1257600, to: 1265600, nak: 27, sub: venus }
      - { row: 244, from: 1265600, to: 1268000, nak: 27, sub: sun }
      - { row: 245, from: 1268000, to: 1272000, nak: 27, sub: moon }
      - { row: 246, from: 1272000, to: 1274800, nak: 27, sub: mars }
      - { row: 247, from: 1274800, to: 1282000, nak: 27, sub: rahu }
      - { row: 248, from: 1282000, to: 1288400, nak: 27, sub: jupiter }
      - { row: 249, from: 1288400, to: 1296000, nak: 27, sub: saturn }
```

### 6.6 `schools.yaml`
```yaml
# schools.yaml: the named schools. Each names the table it uses; a value the person set in Settings wins over the school.
# The node and the sub-sub switch are options, not schools. Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/kp-schools/v1
default: default
schools:
  default:
    name: { en: "Common" }
    description: { en: "The 249-part table derived from the Vimshottari proportions; the classical sign lords." }
    source: "The one table that every source read agrees on, apart from four boundaries of one open file that are wrong by arithmetic (mm-5c-status.md 3.1). No other table was found."
    table: default
```
A school that names a table the pack lacks is `CHART_DATA_INVALID`. There is **one** school: no source read gives a second table, so none is invented; a second school would be a second `table.yaml` table (for instance a table built on another proportion) added by its own round.

### 6.7 `ATTRIBUTION.md` (draft; the long derivation text that does not fit a `source` note)
"The figures of this pack are facts. The order of the nine lords and the years 7, 20, 6, 10, 7, 18, 16, 19 and 17 (120 in all) are given in Brihat Parashara Hora Shastra (chapter 46) and in the open-source calculators PyJHora, dashaflow, jyotishganit and jyotishyamitra, which were read as text; the same proportions divide a nakshatra into nine sub parts and each of those into nine sub-sub parts. The 249 rows of `table.yaml` were derived here by arithmetic in whole arcseconds (a nakshatra is 48,000 arcseconds, a Vimshottari year 400, a sign 108,000), cut at the six sign boundaries that fall inside a sub part, and checked against the proportions row by row by a test; the sub-sub boundaries are whole numbers in thirds of an arcsecond. An open table of the same division (VedicAstro, `KP_SL_Divisions.csv`) was compared by its numbers only and differs at four boundaries, each of which the arithmetic settles (rows 75 and 76, 171 and 172, 201 and 202, 212 and 213); it is not copied. No book of K. S. Krishnamurti was read and nothing of the KP Reader volumes is copied. The sign lords are the classical lordships; the nakshatra names are common Latin letters. The pack holds names and numbers only: nothing says what a lord, a cusp or a point means."

### 6.8 What each table is checked by in a test

| File | Check |
|---|---|
| `method.yaml` | adapter `kp`, `input_kind: chart`, id `kp-default`; the five data files exist |
| `signs.yaml` | 12 distinct ids in the order Mesha to Meena, **equal to the ids of `vedic-default`'s `rashi.yaml`**; the lords are Mars, Venus, Mercury, Moon, Sun, Mercury, Venus, Mars, Jupiter, Saturn, Saturn, Jupiter; each of the seven grahas rules two signs except the Sun and the Moon, one each; no lord is Rahu or Ketu |
| `nakshatras.yaml` | `count` 27, 27 distinct ids matching the id pattern, **equal to the ids of `vedic-default`'s `nakshatras.yaml`**; Ashvini first, Purva Phalguni eleventh, Revati last |
| `proportions.yaml` | nine lords with years 7, 20, 6, 10, 7, 18, 16, 19, 17 in the order Ketu to Mercury, **total 120** (the contract's test), `total_years` equal to the sum, `first_star_lord` in the ring; **equal to `vedic-default`'s Vimshottari table** (ids and years, in order); the ring gives the lord of each of the 27 nakshatras as the Vimshottari lords |
| `table.yaml` | **the derivation:** from the pack's own ring, 27 nakshatras of 48,000 arcseconds (`total / 27`) are cut into 243 sub parts of `400 x years` and then at every multiple of 108,000 (`total / 12`) strictly inside a part, and the result equals the 249 rows **field for field** (`row` 1 to 249, `from`, `to`, `nak`, `sub`, and `whole` on exactly the 12 cut rows); 249 rows, contiguous, the first from 0 and the last to 1,296,000; the six cuts at 30, 90, 150, 210, 270 and 330 degrees in Krittika, Punarvasu, Uttara Phalguni, Vishakha, Uttara Ashadha and Purva Bhadrapada (rows 22/23, 62/63, 105/106, 145/146, 188/189, 228/229); 60, 180 and 300 degrees are row starts that follow a sub end; each unsplit row spans `48,000 x years / 120`; each sub lord's rows total `27 x 400 x years`; every row lies in one nakshatra and one sign; every sub-sub boundary (2,187) is a whole number of thirds of an arcsecond and 1,080 are not whole arcseconds; the nine sub-sub parts of a sub part tile it exactly (`10 x y x y'` ticks) |
| the lookup rule | all 2,194 distinct boundaries (249 row starts and ends and the sub-sub boundaries) come back exactly under `x = round(longitude x 10,800, 1e-6) mod 3,888,000`; the 62 exactly representable ones are the hand-worked cases of 7.2; a longitude a millionth of a degree below a boundary is in the earlier part |
| `schools.yaml` | `default` exists; the table it names exists |
| hostile input | a reserved key; an oversized table (200,000 nodes; 60 entries a map); an id that is not `^[a-z][a-z0-9-]{0,39}$`; a missing table; a school naming a missing table; a row list that is not contiguous or does not run from 0 to `total`, with a `nak` outside 1 to 27 or a `sub` not in the ring, a `whole` that does not contain its row, a row that crosses a sign, or a `nak` that does not match its `from`; a ring whose years do not total `total_years`; a `first_star_lord` not in the ring; a sign lord not in the ring |
| P2 | every name and note is scanned with the P2 word lists and with the zh lint's list of rejected characters; outside `source:` notes the data holds none of: auspicious, lucky, benefic, malefic, strong, weak, good, bad, harm, danger, evil, significator, ruling |

**Checked here, on the YAML exactly as written in this file** (`check_yaml.py` with the `mm-venv` Python and `-I`): all six blocks parse; all six blocks parse; 50,284 assertions pass, among them: the `source` notes are 456, 395, 456 and 471 characters (the cap is 600); the ring 7+20+6+10+7+18+16+19+17 = 120 and equal to `vedic-default`'s Vimshottari table, and the signs and the 27 nakshatra names equal to its rashi and nakshatra files; the 249 rows re-derived from the pack's own ring field for field (243 sub parts, 6 cuts, `whole` on exactly the 12 cut rows), contiguous from 0 to 1,296,000, the span law, the per-lord totals and the star-lord counts (Sun and Jupiter 30, the others 27); the 2,187 sub-sub boundaries all whole in thirds of an arcsecond and 1,080 of them not whole in arcseconds; all 2,194 distinct boundaries recovered by the rounding rule and 62 of them exact doubles; a sweep of the zodiac every 0.01 degree reaching all 249 rows; the hand-worked cases of 7.2; the 23 lord rows of 7.3 looked up again from the longitudes as printed; no meaning word in any data outside the `source:` notes. Per-file `source` notes are in the YAML above; a wrong but valid table cannot be caught by a parser, which is why the table is re-derived from the ring by a second computation and the ring, the signs and the nakshatra names are compared with the `vedic-default` pack.

## 7. Golden fixtures (every vector is hand-worked, computed, or a regression value; the label is on each)
**No published KP table with birth data, cusps and sub lords was found** (contract 5.6: none is invented). Tolerances: the lookup is exact (integers); longitudes 1e-5 degree between two paths on one backend; the cross-check against a program's printed output 0.0005 degree (its three decimals). Every value is **computed, not a published value** unless the label says otherwise. The coordinates are places chosen as coordinate pairs, not a person's place.

### 7.1 Published

| What | Published value | Source | Our backend |
|---|---|---|---|
| The zero of the second Krishnamurti mode (mode 45): the ayanamsa at 21 March 291 CE, 4:02:45 UT | 0 | [SW] 2.8.6 | 1.9e-7 degree (0.0007 arcsecond); a note, not a test (mode 45 is not offered) |
| The Krishnamurti mode 5 mean ayanamsa at 1 Jan 1900 | 22.363889 degrees | [SW] 2.8.6 | 22.363659 at JD 2415020.0, **0.83 arcsecond lower**; not reproduced exactly and not investigated: **not a fixture** |
| The number of parts | 249 | every code source read and the open CSV (the KP books were not read) | 249 = 243 + 6, derived (3.1) |

### 7.2 Hand-worked cases: a longitude to its four lords (steps written out; each is **hand-worked, not a published value**)
Units: `x` in thirds of an arcsecond = degrees x 10,800; the pack row is `from x 3 <= x < to x 3`.

| Longitude | Steps | Result |
|---|---|---|
| 0.0 | x = 0; row 1 (from 0); Ashvini, star lord `ring[0]` Ketu, sub Ketu; the whole sub is 0 to 2,800", sub-sub parts from Ketu of `10 x 7 x y'` ticks, the first (Ketu, 490 ticks) holds 0 | Mesha (sign lord Mars), row 1, star Ketu, sub Ketu, sub-sub Ketu |
| 0.04537037037037037 (490 ticks, the end of the first sub-sub part, 163 1/3 arcseconds) | x = 490.000000; the first part of Ketu in Ketu has span 10 x 7 x 7 = 490 ticks and ends at 490: the boundary belongs to the next part, Venus (span 10 x 7 x 20 = 1,400) | sub-sub **Venus**; at 0.04536 (a hundred-thousandth of a degree lower) it is Ketu |
| 3.0 (10,800", the sub boundary between rows 2 and 3) | x = 32,400 = 3 x 10,800; row 2 ends at 10,800" = 32,400 ticks and the boundary belongs to the later part | row **3**, sub **Sun**, star Ketu, sub-sub Sun (the first part of the Sun sub is the Sun's) |
| 14.0 (50,400", a sub-sub boundary inside row 10, an exact double) | Bharani is nakshatra 2 (48,000" to 96,000"), star lord Venus; the first sub is Venus, 48,000" to 56,000" (8,000" = 24,000 ticks); its sub-sub parts from Venus have spans 10 x 20 x y' ticks: Venus 4,000, Sun 1,200, Moon 2,000 (cumulative 7,200 ticks = 2,400" from 48,000" = 50,400"), then Mars | row 10, star Venus, sub Venus, sub-sub **Mars** (the later part); 14.0 minus a millionth of a degree: Moon |
| 30.0 (108,000", the Mesha / Vrishabha boundary, inside the Rahu sub part of Krittika) | rows 22 (105,200" to 108,000") and 23 (108,000" to 112,400") are the halves of one sub part `whole` 105,200" to 112,400" (7,200" = 21,600 ticks); x = 324,000 is the start of row 23; the sub-sub position is `p = 324,000 - 315,600 = 8,400` ticks into the whole; the parts from Rahu are Rahu 10 x 18 x 18 = 3,240, Jupiter 2,880 (cumulative 6,120), Saturn 10 x 18 x 19 = 3,420 (cumulative 9,540): 8,400 lies in Saturn's | row **23** (the later row), Vrishabha, Krittika, star Sun, sub Rahu, sub-sub **Saturn** (the sub-sub lord is found in the whole sub part, not in the piece) |
| 90.0 and 270.0 | the same shape: rows 63 (Punarvasu, Moon, sub-sub Saturn) and 189 (Uttara Ashadha, Rahu, sub-sub Saturn) | the later row of the cut |
| 120.0 (a nakshatra boundary and a sign boundary together) | row 84, Magha, star Ketu, sub Ketu, sub-sub Ketu | Simha, Magha |
| 359.99999999 | row 249 (1,288,400" to 1,296,000"), Revati, star Mercury, sub Saturn; the sub-sub parts from Saturn end with Jupiter | Meena, row 249, Mercury, Saturn, sub-sub Jupiter |
`check_yaml.py` computes each of these from the pack's rows as written in section 6 (the results above are its output).

### 7.3 The probe chart on our backend (COMPUTED, not a published value)
Instant **1990-01-15 06:30 UT** (the plan's probe; 12:00 IST), the Krishnamurti ayanamsa 23.624602 degrees, the true node, Placidus, the place 26.7922 N, 82.1998 E (a coordinate pair). The sidereal longitudes equal the Lahiri chart of [V5a] 7.4 plus 0.0968 degree. Columns: longitude, sign (number), degree in the sign, nakshatra, row of the 249-part table (not shown by the provider), then the four lords.

| Body | Longitude | Sign | Degree | Nakshatra | Row | Sign lord | Star lord | Sub lord | Sub-sub lord |
|---|---|---|---|---|---|---|---|---|---|
| Sun | 271.2203 | Makara (10) | 1.2203 | Uttara Ashadha | 189 | Saturn | Sun | Rahu | Mars |
| Moon | 141.0062 | Simha (5) | 21.0062 | Purva Phalguni | 98 | Sun | Venus | Jupiter | Venus |
| Mars | 236.1214 | Vrischika (8) | 26.1214 | Jyeshtha | 165 | Mars | Mercury | Jupiter | Jupiter |
| Mercury | 257.8890 | Dhanu (9) | 17.8890 | Purva Ashadha | 179 | Jupiter | Venus | Mars | Venus |
| Jupiter | 69.7684 | Mithuna (3) | 9.7684 | Ardra | 48 | Mercury | Rahu | Jupiter | Venus |
| Venus | 277.1969 | Makara (10) | 7.1969 | Uttara Ashadha | 193 | Saturn | Sun | Ketu | Sun |
| Saturn | 263.6629 | Dhanu (9) | 23.6629 | Purva Ashadha | 182 | Jupiter | Venus | Saturn | Rahu |
| Rahu (true) | 292.9481 | Makara (10) | 22.9481 | Shravana | 203 | Saturn | Moon | Sun | Jupiter |
| Ketu (true) | 112.9481 | Karka (4) | 22.9481 | Ashlesha | 79 | Moon | Mercury | Moon | Mercury |
| Rahu (mean) | 294.0814 | Makara (10) | 24.0814 | Dhanishta | 204 | Saturn | Mars | Mars | Moon |
| Ketu (mean) | 114.0814 | Karka (4) | 24.0814 | Ashlesha | 80 | Moon | Mercury | Mars | Moon |
Cusps (Placidus, `used` placidus; cusp 1 is the Ascendant 9.1200 and cusp 10 the Midheaven 268.7383):

| Cusp | Longitude | Sign | Degree | Nakshatra | Row | Sign lord | Star lord | Sub lord | Sub-sub lord |
|---|---|---|---|---|---|---|---|---|---|
| Cusp 1 | 9.1200 | Mesha (1) | 9.1200 | Ashvini | 7 | Mars | Ketu | Jupiter | Rahu |
| Cusp 2 | 39.9458 | Vrishabha (2) | 9.9458 | Krittika | 28 | Venus | Sun | Venus | Ketu |
| Cusp 3 | 64.8771 | Mithuna (3) | 4.8771 | Mrigashira | 44 | Mercury | Mars | Venus | Ketu |
| Cusp 4 | 88.7383 | Mithuna (3) | 28.7383 | Punarvasu | 60 | Mercury | Jupiter | Venus | Ketu |
| Cusp 5 | 115.4947 | Karka (4) | 25.4947 | Ashlesha | 81 | Moon | Mercury | Rahu | Venus |
| Cusp 6 | 148.9221 | Simha (5) | 28.9221 | Uttara Phalguni | 104 | Sun | Sun | Mars | Mercury |
| Cusp 7 | 189.1200 | Tula (7) | 9.1200 | Swati | 131 | Venus | Rahu | Jupiter | Saturn |
| Cusp 8 | 219.9458 | Vrischika (8) | 9.9458 | Anuradha | 152 | Mars | Saturn | Venus | Mercury |
| Cusp 9 | 244.8771 | Dhanu (9) | 4.8771 | Mula | 171 | Jupiter | Ketu | Mars | Rahu |
| Cusp 10 | 268.7383 | Dhanu (9) | 28.7383 | Uttara Ashadha | 187 | Jupiter | Sun | Mars | Saturn |
| Cusp 11 | 295.4947 | Makara (10) | 25.4947 | Dhanishta | 205 | Saturn | Mars | Rahu | Venus |
| Cusp 12 | 328.9221 | Kumbha (11) | 28.9221 | Purva Bhadrapada | 227 | Saturn | Jupiter | Sun | Rahu |
The Sun at 271.2203 lies 6.9 arcseconds before the end of row 189 (a sub boundary): the sub lord is Rahu and the sub-sub lord Mars. The same instant **without a place**: the nine rows above unchanged and `cusps` unavailable with `location_required`. The same instant at **Tromso (69.65 N, 18.96 E)**: `used` porphyry, `fallback` polar_latitude, cusp 1 216.618 and cusp 10 209.680 (COMPUTED). The two node choices give different cells for Rahu (Shravana against Dhanishta, sub lord Sun against Mars).

### 7.4 Cross-check against an open-source program's printed output (captured once, not run in CI)
The two study notebooks of [VA] print tables of longitudes and lords (read as JSON data; nothing was run). Inputs: **F1** Coimbatore (11.020085773931049 N, 76.98319647719487 E), UTC+5:30, ayanamsa Krishnamurti, Placidus, the mean node. **F1 is two instants, not one:** the planets table is computed at the typed time **2024-02-05 15:51:00 +05:30** (10:21:00 UTC) and the house table at the instant that the notebook's horary routine matched for its horary number 140, **2024-02-05 00:31:13.321576 +05:30** (2024-02-04 19:01:13.321576 UTC; the horary routine itself is out of scope). **F2** New York (40.707013856558156 N, -74.01123260406254 E), 2024-01-01 09:15:00 -5:00 (14:15 UTC), ayanamsa **Lahiri**, Placidus: it checks the backend and the lookup only, not the KP ayanamsa.
- **Result (COMPUTED, `cmp.py`): 32 rows compared, 0 differences.** Each row's longitude on our backend is within **0.0005 degree** of the printed value (the notebook prints three decimals), and **all four lords equal the printed ones in all 32 rows**: F1 planets (the Ascendant and nine bodies; the mean node: Rahu 354.905329 against 354.905), F1 cusps (twelve), F2 (the Ascendant and nine bodies, Lahiri). Both programs read the sidereal Placidus cusps the same way.
- **A correction of [K1] 5.** The collector read the planets table's "Asc 76.98" as the observer's longitude and a defect of the notebook. It is **not**: our backend gives the Placidus Ascendant at 2024-02-05 15:51:00 +05:30 as **76.979977**, the printed value, which happens to lie within 0.003 degree of the observer's longitude (76.9832). The planets table and the houses table are simply two instants. The row 52 lords (Mercury, Rahu, Venus, Saturn) agree.
- F1's cusp I is **exactly a sub boundary** (201 degrees 46'40" = 201.777778): the printed longitude 201.778 and ours (201.777802, 0.09 arcsecond above it) are both in the later part, **Saturn**, as the rule says.
- The F1 house table, with ours (cusp, printed longitude, our longitude, row, then the lords, equal in the printed table and in ours):

| Cusp | Printed | Ours | Row | Sign lord | Star lord | Sub lord | Sub-sub lord |
|---|---|---|---|---|---|---|---|
| 1 | 201.778 | 201.777802 | 140 | Venus | Jupiter | Saturn | Saturn |
| 2 | 230.826 | 230.826286 | 160 | Mars | Mercury | Venus | Saturn |
| 3 | 259.879 | 259.878744 | 180 | Jupiter | Venus | Rahu | Moon |
| 4 | 290.172 | 290.171832 | 201 | Saturn | Moon | Ketu | Jupiter |
| 5 | 321.881 | 321.881232 | 223 | Saturn | Jupiter | Saturn | Saturn |
| 6 | 353.101 | 353.101478 | 245 | Jupiter | Mercury | Moon | Venus |
| 7 | 21.778 | 21.777802 | 15 | Mars | Venus | Jupiter | Rahu |
| 8 | 50.826 | 50.826286 | 36 | Venus | Moon | Venus | Sun |
| 9 | 79.879 | 79.878744 | 55 | Mercury | Rahu | Mars | Venus |
| 10 | 110.172 | 110.171832 | 77 | Moon | Mercury | Venus | Rahu |
| 11 | 141.881 | 141.881232 | 98 | Sun | Venus | Jupiter | Rahu |
| 12 | 173.101 | 173.101478 | 120 | Mercury | Moon | Sun | Mercury |
These values are a **regression value of one program**, read from a file whose licence is not confirmed ([VA], no LICENSE file); they are not a fixture of the test suite (contract 5.9, item 1: an independent cross-check is captured once in the status file) and nothing of the program is shipped.

### 7.5 What the provider tests also pin (counts, not fixtures)
The 249-row derivation of 6.8; the 2,194 boundaries; the sub-sub parts tile each sub part; a sweep of the zodiac every 0.01 degree reaches every one of the 249 rows and every nakshatra's lord is the ring's; a longitude and the same longitude plus 360 give the same lords (the lookup wraps with `mod 360`); the same inputs give a byte-identical payload and Markdown; `cacheKey` changes with `node`, `sub_sub`, `school`, `enabled`, the pack hash, the backend and the place, and with `withhold_place` only when it is true; a place-free chart has the same `planets` as the chart with a place; `withhold_place` gives exactly the place-free parts; **the render under `pseudonymize` with `keep_birth_data` has no `[phone]`** (below).

## 8. Applicability, the switch, payload, egress, the registration
### 8.1 Applicability and the typed states
- `requires: ['birth']`; `CHART_NEEDS.kp = { time: 'time', gender: false, place: 'optional' }` (`providers/chart.ts`, beside the Vedic row). The time is needed (the Moon moves 0.55 degree an hour and a sub part is as short as 0.67 degree; the cusps move a degree in four minutes): `BIRTH_REQUIRED` for no birth and **`BIRTH_TIME_UNKNOWN` for a date-only or unknown time**; `approximate` is computed and flagged. No gender.
- **The place is optional.** `LONGITUDE_REQUIRED` is **never thrown**: a missing place makes `cusps` `{ status: 'unavailable', reason: 'location_required' }` and the nine bodies still have their lords.
- **Codes, existing only:** `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `DATE_OUT_OF_RANGE` (the birth outside the years 1000 to 3000), `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`, `EPHEMERIS_UNAVAILABLE` (the astronomy-engine fallback: no sidereal zodiac, no node, no houses; or a body failed). Each has a typed-state test with the exact `code` and `reason`. **No new code, no new part-level reason** (`location_required` and `place_withheld` exist; their web text exists for the Vedic tab and needs wording for this tab).

### 8.2 The switch and the settings (contract 5.3; ADR-0119 decisions 1, 5 and 9, ADR-0120 decision 7)
Group `charts.kp` `{ enabled?: boolean | null, node?, sub_sub?, school? }`; unset is **off**, each other key unset is the default; `node` is `true` or `mean`, `sub_sub` a boolean (default `true`): closed values that the request schema refuses; `school` is checked against the pack (`CHART_SCHOOL_UNKNOWN`). **The ayanamsa and the house system are not keys** (fixed, recorded in `options`). While off: no state, no tab, no snapshot read, no bundle text, no variable, no MCP output, no export, no `derived_charts` in the mirror (a stored snapshot is filtered at read, ADR-0119). Prompt prefix `kp`. The options are shown in the Charts form only while the switch is on. **Not built:** an operator environment variable.

### 8.3 Payload (keys in this order; the proposal that R-5c words)
`planets` (9 rows in the order Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu, each `{ body, longitude, rashi, degree, nakshatra, sign_lord, star_lord, sub_lord, sub_sub_lord }`: `rashi`, `nakshatra` and the four lords are pack keys, `sub_sub_lord` is `null` while `sub_sub` is off), `cusps` (`{ status: 'ok', system: 'placidus', used, fallback, rows }` with `rows` twelve entries `{ cusp, longitude, rashi, degree, nakshatra, sign_lord, star_lord, sub_lord, sub_sub_lord }`, cusp 1 first, `fallback` null or `polar_latitude`; or `{ status: 'unavailable', reason }`), `library` (a record of library name to version: the ephemeris backend), `options` (`ayanamsa`, `ayanamsa_degrees` at the birth instant, `node`, `sub_sub`, `house_system`), `pack` (`{ id@version, hash, school }`), `approximate_time` (boolean, as the Vedic payload has it) and last **`labels`** (the names, by pack key, that the render needs: rashi, nakshatra and graha names; a label is a name and never a meaning). Longitudes are shown to 6 decimals in the payload and 4 in the render. **Not in the payload:** the row number, the house of a planet, a retrograde flag, a dasha, a ruling planet, a significator (owner questions 1 and 6).

### 8.4 The render and the redaction trap
Markdown, deterministic, one section for each of `planets` and `cusps`, then the footer exactly `Computed by kp v1. This is a calculation, not an interpretation.` The sections are also the prompt variables `{{kp.planets}}`, `{{kp.cusps}}` and `{{kp.footer}}`. **Redaction trap (the lesson of ADR-0119, mm-6 8.5 and mm-5a 8.4).** The redactor's phone pattern (`redaction/patterns.ts`, 8 to 15 digits with up to two separators between digits) was run here (`stripPhones`) over strings this render could contain. **Turned into `[phone]`:** `271.2203 292.9481 112.9481` (numbers separated by single spaces: `[phone] 112.9481`), `9.1200 39.9458 64.8771 88.7383` (`[phone].[phone]`), `972000 976400` and `0 2800 10800 13200` (arcsecond boundaries). **Left alone:** every table row of the layout below (`| Sun | 271.2203 | Makara | 1.2203 | Uttara Ashadha | Saturn | Sun | Rahu | Mars |`, a cusp row, `| 189 | 270.0000 | 271.2222 |`), `Ayanamsa 23.624602 degrees`, `1990-01-15T06:30:00Z`. So the render puts each value in its own table cell, never a list of longitudes or arcsecond positions separated by spaces (the pack's arcseconds are never rendered), and a test renders the probe under `pseudonymize` with `keep_birth_data` and expects no `[phone]`.

### 8.5 Egress (contract 5.5) and the place gate
- **Every part is birth data and passes `chartsMayLeave`** (profile `none`; or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`) at the bundle `charts` section, the prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`: the nine longitudes give the instant of birth to within minutes (the Moon alone, to a few minutes). The render must not be added to the bundle's ungated `texts(charts, ['lunar','moon'])` list.
- **The cusps pass `chartPlaceMayLeave`** (profile `none`, or `keep_locations`): without it `cusps` is `{ status: 'unavailable', reason: 'place_withheld' }`, nothing is computed from the place, and no part is replaced by a place-free reading. The nine bodies read no place.
- **The leak that ADR-0120 decision 3 found and ADR-0126 decision 4 repeated applies again, so three things are part of the build:** (1) `kp` joins `PLACE_GATED` in `apps/server/src/context/charts.ts`; (2) the **bundle's stored-snapshot filter**, which already drops Western, Hebrew and Vedic snapshots, drops `kp` too (a stored `kp` snapshot is computed with the place and would win over the withheld recomputation); (3) `withhold_place` enters the cache key **only when it is `true`**. The gate-matrix test runs every profile (`none`; `pseudonymize` with and without `keep_birth_data`, with and without `keep_locations`, with and without `coarsen_dates: month`; `strip`) against the five sites, and includes the mutation of reverting the filter.
- A copy writes an `ExportRecord` with `chart_ref: { kind: 'entity_chart', providers: ['kp'] }` and no `view`; if it cannot be written nothing is copied.

### 8.6 The registration and the build notes
- `kp` goes in `CHART_PROVIDER_IDS` after the last id present when it is built; then every list of contract 5.2 and of ADR-0119, 0120, 0125 and 0126: core registry and `CHART_NEEDS`, the settings group, the pack parser `chart-data-kp.ts`, `packs/check-other.ts`, `packs/context.ts`, `BUILTIN_PACK_ID`, a section of `docs/CHART-DATA-PACKS.md` with `# example-pack:` blocks; server `CHART_VARIABLES` and `VARIABLE_GROUP` with the group `kp`, `chartText`, `chart-options.ts`, `chart-packs.ts`, `packs/chart-choices.ts`, the bundle, MCP, mirror; web `KpChart.svelte` (tables only), `charts/payload.ts`, `CHART_TAB` (`charts.tab.kp`), `charts/language.ts`, `fixes.ts`, `EXPORT_KINDS.kp = []`, the Charts form row, the Composer variables. The registration guards of MM.0 fail until each is done. Tests that gain a row by design: `snapshot.test.ts` (provider ids), `packs.test.ts` (the pack-folder count, +1), `enabled-charts.test.ts`, `export.test.ts`; none changes an expected value.
- **The code that KP reuses from 5a** is arithmetic only (`wrap360`; the sign and degree of a longitude); it does not call the Vedic provider, and a KP chart does not need the Vedic switch. The 249-row lookup is its own module and is tested with no backend.
- **No picture:** a tab of tables, copy as text, no print view (the square layouts are slice 5f). The astronomy-engine fallback cannot make this chart (no sidereal zodiac, no nodes, no houses): the tab says so with the existing `ephemeris_unavailable` reason.
- **Docker:** a new built-in pack folder: rebuild the image on OrbStack, boot it read-only, run the chart smokes and a new `docker-kp-smoke.mjs` (the probe of 7.3: the Moon's row 98 and the four lords Sun, Venus, Jupiter, Venus; cusp 1 at 9.1200).
- **Where a test finds the lords of a body that sits on a cut** (rows 22/23 and the five others): the sub-sub lord is found in the `whole` stretch, not in the piece (7.2).

## 9. The wording (P2)
**What the render shows** (names and numbers; no sentence about a meaning): a heading with the system and the version and one line with the ayanamsa name and its value in degrees and the node; a table of the nine bodies with `Longitude`, `Sign`, `Degree`, `Nakshatra` and the four lords; the cusps table (the system actually used, and a line that says so when it is Porphyry); for an `approximate` time the existing line that says the hour-dependent parts may be wrong; the footer.
**Strings the product refuses to carry, in this version and any later one:** any sentence about what a lord, a cusp, a body or a part of the table means for a person; the words significator, ruling planet, sub-lord "of an event", "houses signified", and any list of houses that a lord is said to give; "horary" as a feature; a score, a verdict, a remedy, a forecast; the words of the P2 lists.
**Strings that need a native reader** (to be added to `docs/WORDING-REVIEW.md` as "MM.5c" when built; that file is not edited here). Candidates are suggestions, not decisions:

| String (en) | Where | Concern |
|---|---|---|
| "KP (Krishnamurti Paddhati)" (tab, Settings) | tab, copy | a person's name used as a system's name; the Chinese usual name is for a reader to give (owner question 8) |
| Sign lord, star lord, sub lord, sub-sub lord | tables | four level names; **主星 is a 紫微 term (main star) and 宫 is a 紫微 word for a house: neither is reused**; reuse the Vedic tab's words for nakshatra and the Western catalogue's for houses and sign names |
| Nakshatra | tables | 星宿 and 宿 are also the Chinese 二十八宿, a different set of 28 (as in MM.5a) |
| "Placidus", "Porphyry", "cusp" | tables, settings | reuse the Western catalogue's words |
| "Krishnamurti ayanamsa" | tables | reuse the word chosen for ayanamsa in the Vedic tab |
| Fix texts: "Add a time of birth: the chart needs it"; "Add a birth place for the house cusps"; "Not shown: the birth place is not part of this export"; an `ephemeris_unavailable` sentence for this tab | tab | zh |
| The settings hint "While it is off, nothing changes" | Charts form | reuse the existing string |
| Option names and values: `Node` (true, mean), `Sub-sub lord` (on, off) | Charts form | plain words |

## 10. Contract corrections and departures (proposed text; the contract is an agent-owned file and is not edited here)
`docs/handoffs/mm-contracts.md` section 6.6, "5c KP" (old, then new):
- **The 5c line.** Old: "**5c KP (`kp`).** The Krishnamurti ayanamsa and Placidus cusps exist. Add the 249-part star, sub and sub-sub lord table (derived from the dasha proportions; a pack, with the derivation checked by a test), lords per planet and cusp, and ruling planets at a moment. **No horary.**" New: "**5c KP (`kp`).** The Krishnamurti ayanamsa (Swiss mode 5) and Placidus cusps exist. Add the 249-part table of sign, star, sub and sub-sub lords (`kp-default`: the 249 rows as data in arcseconds, derived from the Vimshottari proportions, the derivation re-run row by row by a test) and the lords of each of nine bodies and, with a place, of each of twelve cusps. Options `node` and `sub_sub`; the ayanamsa and the house system are fixed. **Not built here: ruling planets (the list and the Rahu and Ketu rule were not confirmed in any source read, owner question 1), any significator or rule for an event, horary and a dasha.**" **A departure: ruling planets.** (The contract says "ruling planets at a moment"; a contract 2.3 stop: two sources differ and neither is the common convention, and the Rahu and Ketu rule is in none.)
- **Ayanamsa.** Add to 6.6 or the plan: "The second Swiss Krishnamurti mode (45, Senthilathiban) is 72.45 arcseconds from mode 5 on our library; offering it needs a seventh row of `AYANAMSAS` and of the `SIDM` map in `swiss.ts` (an interface change: contract 2.3) and its own round."
- **Contract 5.1 table.** No change: `kp` is already in the table (settings group `kp`, prompt prefix `kp`).
- **Contract 5.5.** The sentence proposed in [V5a] section 10 (every provider whose parts depend on the place joins `PLACE_GATED`, the bundle's snapshot filter and `withhold_place` in its key) is the rule that this slice follows too.
- **The 249 numbering.** Add one sentence to 6.6: "The 249-part table is derived, not copied; its rows are numbered 1 to 249 in zodiac order (the number the horary tables use); the number is not shown."
`docs/ideas/more-methods.md` plan 6.5 was not read by this step and no correction to it is proposed. The one claim of the collector corrected here is in 7.4 (the Ascendant row); 3.3 only measures the 72.45 arcseconds that [K1] 3.1 gives as 72 to 73.

## 11. Owner questions (each with a recommended answer)
1. **CONTRACT 2.3 STOP: ruling planets, significators and anything that ranks.** No KP primary text was read; the five-planet and seven-planet lists, the day boundary and the substitution rule for Rahu and Ketu are not confirmed (3.6), and a ranking of the planets is interpretation. **(a)** not built in 5c; the Moon's and cusp 1's lords are ordinary rows and no list is called "ruling planets"; **(b)** build the list of lords of a typed instant with no substitution rule and no ranking, once the owner names the list (a new on-demand view, its own gate matrix and a round); **(c)** wait for a KP text to be read, then a round R-5c2. **Recommended: (a).**
2. **CONTRACT 2.3 STOP: the ayanamsa.** Swiss mode 5 (default in [VA] and [PJ]) or mode 45 (the Senthilathiban variant, **72.45 arcseconds** away on our library; 1.37 percent of sub lords and 12.26 percent of sub-sub lords differ), or any of the six modes. **(a)** mode 5 only, fixed, its value in degrees recorded; **(b)** also mode 45 as a school or option, which needs a change to `AYANAMSAS`, `swiss.ts` and a round; **(c)** any of the six modes as an option. **Recommended: (a).**
3. **The node.** `true` (the Vedic and Western default; [PJ]) or `mean` ([VA]; a snippet says KP prefers it). The effect is large: Rahu's sub lord differs in 55.9 percent of births. **(a)** option `node`, default `true`; **(b)** default `mean`. **Recommended: (a)** for one default across the three providers; the owner decides, and no primary text settles it.
4. **Houses.** Placidus (two code sources; [PJ]'s KP page uses another system; no primary text), and the polar fallback. **(a)** Placidus fixed; inside the polar circle the backend's Porphyry cusps are shown labelled `porphyry` with `fallback: polar_latitude`, as the Western chart does; **(b)** refuse the chart inside the polar circle (a new error code: a 2.3 stop); **(c)** offer other systems. **Recommended: (a).**
5. **The sub-sub level, and the arithmetic of a boundary.** **(a)** option `sub_sub`, default on, four lords for every row; positions in thirds of an arcsecond (every sub-sub boundary is whole there, so no lord is decided by rounding), `x` rounded to a millionth of a tick, the later part owns a boundary; the fifth level is not built; **(b)** off by default; **(c)** no option, always four lords. **Recommended: (a).**
6. **What a row carries.** The 1 to 249 row number (the horary number), the house of each planet and a retrograde flag are **not** in the payload (horary is not built; a house adds a place-gated part next to significator territory; neither was asked). **(a)** as stated, one key each if added later; **(b)** add the house of each planet (one line, place-gated); **(c)** add the row number. **Recommended: (a).**
7. **The pack, the table's origin and the licence.** `kp-default`, `CC0-1.0`, names and numbers only; the 249 rows derived by arithmetic and re-derived by a test; the open CSV not copied (four boundaries wrong); the KP books not read; attribution as in 6.7. **(a)** yes; **(b)** hold the pack until a KP primary text is read. **Recommended: (a).**
8. **The tab's label.** "KP (Krishnamurti Paddhati)" as a name, with no claim to the system; no trademark was found, the Indian register was not searched. **(a)** yes; **(b)** "KP" only. **Recommended: (a).** The Chinese goes to a native reader (section 9).
9. **A glossary, an (i) button and a Background** for this tab: they need meanings of sub lords and cusps, which this step does not write. **Recommended: none in this slice** (a tab may ship before its glossary, contract 5.6); the tab shows no (i) without a term behind it.
10. **Round R-5c itself** (E3 the new SPEC section 12.17, E4 the 12.8 pack-files bullet; E2 not needed). The text is drafted on the recommended answers of 1 to 9. **Authorisation sentence:** "Round R-5c of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted." Do not build before it.

## 12. What was not verified
- **No KP primary text was read** (3.4 to 3.6): the house system, the node, the ayanamsa a KP practitioner uses, and every ruling-planet statement rest on code, notebooks and snippets.
- The **ruling planets** (the lists, the Rahu and Ketu rule, the day boundary) and every significator rule: not read, not built.
- **Mode 5's documented epoch value** (22.363889 at 1 Jan 1900) is 0.83 arcsecond away from the library's mean value at JD 2415020.0; the epoch convention was not investigated, and mode 5 is held to the library's own values, which the tests call computed.
- **The licence of [VA]** (no LICENSE file; MIT in `setup.py` only) and of its CSV; the trademark position of "KP" (not searched at the Indian register); the copyright of the KP Reader volumes (assumed).
- **Accuracy outside 1800 to 2399** (Moshier mode: the planets to about 1 arcsecond, the Moon less) and at the ends of the span 1000 to 3000; a sub-sub part is at least 120 arcseconds long (0.0333 degree: 10 x 6 x 6 = 360 ticks, the Sun's part of a Sun sub part), which the Moon crosses in about 3.6 minutes, so a sub-sub lord of the Moon is not stable to an ephemeris or ayanamsa difference of a few arcseconds.
- **PyJHora's 52 percent mismatch** of the equal-split number and [VA]'s KP-page behaviour were taken from [K1]; PyJHora's routine for its KP page was not traced and no program was run.
- **The cross-check of 7.4** is against the printed output of one program at two instants; the program's own Swiss version and the library's precession model were not compared; the agreement (0.0005 degree, 32 of 32) is consistent with the same ephemeris and ayanamsa, not a proof of either.
- The size of the render is not measured; no test of the repository, no `corepack pnpm check`, Docker or browser was run. Nothing is built; the glossary and the WORDING-REVIEW entries are not written.
- Not read, by the brief: any commercial astrology SDK or its documentation.

## 13. Licence notes and attribution strings (for the pack's `ATTRIBUTION.md` and `docs/ATTRIBUTION-deps.md` when built)

| Source | Licence | Used for |
|---|---|---|
| Brihat Parashara Hora Shastra, English editions (R. Santhanam, 1984; an unnamed translator) | in copyright / unknown | the order and years of the nine lords, the sign order and names, read as facts through [V5a]; no sentence copied |
| Sewell and Dikshit, The Indian Calendar (1896) | public domain by age | the width of a nakshatra |
| Swiss Ephemeris documentation and library (`sweph` 2.10.3-8) | AGPL option (`docs/LICENSING.md`) | the Krishnamurti ayanamsa modes and the computed fixtures |
| VedicAstro (diliprk) | MIT claimed in `setup.py`, no LICENSE file | its CSV and notebooks compared as numbers (7.4, 3.1); nothing copied or run |
| PyJHora (AGPL-3.0-or-later) | AGPL-3.0 | the KP settings and the equal-split number read as text; no code copied |
| jyotishganit, flatlib fork (MIT) | MIT | no KP code in the first; the second maps the Swiss modes |
| K. S. Krishnamurti, the KP Reader volumes | copyright (assumed) | not read; nothing used |
**Draft attribution line for the pack's `ATTRIBUTION.md`:** the paragraph of 6.7.

## 14. Build
Not started. Decisions and deviations go in the next free ADR at commit time; this section is filled when the slice is built.

## 14. Build (2026-11-26)
Decisions and deviations: `docs/adr/0129-mm5c-kp.md`. SPEC 12.17 and 12.8 (R-5c, applied 2026-11-26, `spec-edit-log.md`) are the text built to. The owner answered the questions as recommended: ruling planets are not built, Swiss mode 45 is not added.

### What exists
| Area | Where |
|---|---|
| Core | `packages/core/src/providers/{kp.ts, kp-kernel.ts, kp-render.ts, chart-data-kp.ts, kp-test-util.ts}`; registration in `registry.ts`, `chart.ts`, `api/views/context.ts`, `packs/*`, `domain/settings.ts` (group `kp`) (commits b3979f0 and 4d3eafd) |
| Pack | `packages/packs/methods/kp-default/` (method, schools, signs, nakshatras, proportions, the 249-row table, `ATTRIBUTION.md`; CC0-1.0); `packages/packs/kp-pack.test.ts` (30 tests) |
| Server | `context/{chart-options,chart-packs,charts}.ts`, `packs/chart-choices.ts`; tests `kp-{vectors,states,switch,gate,wiring}.test.ts` (120) (commit 54321cc) |
| Web | `charts/KpChart.svelte` and the chart registrations, the `KP` Settings group, the Composer variables, en and zh-CN (zh-TW generated) (commit 6573b81) |
| E2E and Docker | `e2e/tests/mm-kp.spec.ts` (12 tests), `scripts/docker-kp-smoke.mjs`; stale counts in `m61-a11y.spec.ts` (Charts groups 12 to 13, pack list 16 to 17) and `m61-chart-packs.spec.ts` |

### Proof
- The 249-part table is re-derived in integer arcseconds by a test (243 + 6 rows, every unsplit row equals the nakshatra span x years / 120, the rows total 360 degrees); core and packs 5,369 tests; server area 145 of 150 files at first (the 5 failures were hook timeouts at load 30 to 55 and pass alone); `tsc`, Biome, `pnpm guard`, `check-user-scope` green; mutations caught (dropping `kp` from `PLACE_GATED` fails 7 test groups; changing the lookup's `<` to `<=` fails 10 tests).
- e2e: `mm-kp.spec.ts` 24 of 24 with `--repeat-each=2`; with `m61-a11y` and `m61-chart-packs`, 24 passed and 4 skipped (the opt-in screenshot tests).
- Docker (OrbStack): `seshatlas:mm5c` was built from a `git archive` snapshot of HEAD, boots read-only and holds `methods/kp-default` (7 files); `docker-kp-smoke.mjs` OK; the vedic, numerology, feng-shui, human-design, hebrew, western-blocks, western-timing, chart-style, guide and mesoamerican smokes OK on the same image.
- Fixtures: the derivation checks are exact; the probe chart's lords and a boundary case are **computed, not published values**. No open published KP table with birth data was found, and the comparison with a notebook of unconfirmed licence was dropped.

### Not run or not done
Firefox, WebKit, a real phone and a screen reader; the whole Chromium suite and `corepack pnpm check` after MM.5c (area runs only); ruling planets, significators, the horary number, mode 45 and a glossary (by decision).

