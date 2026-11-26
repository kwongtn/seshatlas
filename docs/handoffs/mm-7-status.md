# MM.7 Feng Shui (`feng-shui`): evidence status

Written 2026-11-26 by the Sonnet consolidator of the evidence step, from three Haiku collectors' notes (F1 Kua and Eight Mansions, F2 Flying Stars, F3 classical texts), plus my own reads and runs. This file re-checked what matters against downloaded text (numbers only) and re-ran every table and fixture with scripts of my own (section 7 lists them). **Read first:** `docs/handoffs/mm-contracts.md` (2.2, 2.3, 3, 5.1 to 5.9 and 6.8), `docs/handoffs/mm-6-status.md` (the model of this file), ADR-0119 and ADR-0120 (the pattern of a chart behind a switch). Calculation only (P2): nothing here or in the draft pack says what a direction, a star, a mansion or a period means for a person. Nothing under `packages/`, `apps/`, `schemas/`, `SPEC.md` or `README.md` was touched, and no YAML was added to the repository: the draft pack is inside this file (section 6).

Third-party files that the collectors and I downloaded (MIT repositories, wiki text, web pages) are untrusted data. They were read only to check a number (a table cell, a polarity sign, a chart grid) as text; no code, no sentence and no chart layout was copied, and nothing from them was run. The commercial astrology SDK and API products that appeared in search results were not read, opened or cited (plan decision of 2026-11-18, contract 5.6). The luck fields that `lunar-typescript` carries for the nine stars are never read or shown (section 3.13, owner question 11).

Tags: **CONFIRMED (source)** read in the cited text; **FITTED** a rule that reproduces published charts but whose statement was found in no classical or textbook text; **COMPUTED (method)** produced by a script here, no published value; **NOT FOUND** looked for and not found in a readable source; **ONE SOURCE** a single reference only; **OWNER?** a choice that is not clearly the common convention (contract 2.3).
Sources (short ids): **[S1] to [S13]** are F1's (kua pages, Wikipedia pointers, the local library, a library catalogue record); **[WB]** the English Wikibooks book "Feng Shui/Flying Star Feng Shui" (CC BY-SA; an index page and nine period pages, section 3.5); **[WP]** English Wikipedia "Flying Star Feng Shui" (CC BY-SA 4.0, a **pointer only**); **[MIT]** `sunnyportal/xuan-kong-flying-stars` (MIT, 2026, one author; numbers and tags only, its advice text is not used); **[LT]** `lunar-typescript` 1.8.6 (MIT, local copy); **[XJ]** 欽定協紀辨方書 (Qing, 1739 per the bibliographic record; zh.wikisource text; public domain by age); **[XZ]** 選擇紀要 (1867) and **[RD]** 入地眼全書 (quoting 八宅周書), both zh.wikisource; **[AE]** astronomy-engine 2.1.19 (MIT, in the repository). Read dates are 2026-11-26.
Scratch scripts (not in the repository): `/private/tmp/claude-501/-Users-kwongtn-seshatlas/e858a69e-a7b4-48d7-9f74-4f72f791e9d8/scratchpad/mm7-run/` holds `kua.mjs`, `stars.mjs`, `stars2.mjs`, `fx.mjs`, `lichun.mjs`, `lichun2.mjs`, `m.mjs`, `idx.mjs`, `ring5.mjs`, `gen.mjs` and `check_yaml.py` (parses the draft YAML of section 6 as written and runs the checks of 6.8 and the fixtures of section 7 against it). The collectors' notes are in `.../scratchpad/mm7-evidence/` (`F1-kua.md`, `F2-flying-stars.md`, `F3-classical.md`).

## 1. Status
| Item | State |
|---|---|
| Evidence step (5.6) | done 2026-11-26 |
| **Licence** (contract 2.3) | **one question, not a stop on the build:** the fixtures are checked against CC BY-SA text (owner question 1). The pack holds names, numbers and facts of arithmetic only |
| Stops (contract 2.3) | **two**: where the annual date is typed (owner question 10: an interface the plan did not foresee) and the value-laden names (owner questions 5 and 6, plan Q23). A third item, the replacement star, is a **gap**: no table was found, so it is not built (owner question 7) |
| Round R-7 (E2 `requires` gains `'property'`, E3 section 12.14, E4 the 12.8 pack-files bullet, **E5a the 5.9 row and E5b Appendix A.10 `property`**) | **drafted** at the end of `docs/handoffs/mm-spec-proposal.md`, validated on a copy in the chain R-6, R-5a, R-7, **not authorised** |
| Build | **not started and not allowed** until the owner answers the stops and authorises R-7 by name. **7.1 (`property` facts) cannot go green until R-7 is applied and `corepack pnpm schemas:sync` has been run** (contract 2.2) |
| Owner questions | 17, in section 12, each with a recommended answer |
| New error codes | two beyond the contract's three: `PERIOD_REQUIRED` (provider) and `PROPERTY_NOT_ALLOWED` (save); `TARGET_REQUIRED` and the others are reused (section 9.1) |
| Existing tests changed | none expected; lists that gain a row by design: `snapshot.test.ts` (provider ids), `packs.test.ts` (pack folders +1), `parity.test.ts` (new cases for `property`), the registration guards |

## 2. Sources, licences and what was not read

### 2.1 What the evidence rests on
- **Kua formula, groups, 5 rule, Eight Mansions table:** blog and popular pages ([S1] to [S8]), no classical text. 八宅明鏡, 八宅周書 and 沈氏玄空學 could not be read (F1 section 7, F3 section 6). Two full Eight Mansions tables agree cell by cell ([S1], [S2]), and **I proved the 64 cells are consistent with one structural rule** (section 3.4), which is stronger than agreement of two transcriptions.
- **Flying Stars:** one book, [WB], read as an index page and nine period pages (216 charts). Wikipedia [WP] and [MIT] confirm single facts (the polarity table, the 20-year periods, the annual star of 2026). **No classical or textbook statement of the flight-direction rule or of the star-5 rule was found** (F3 section 4). The classical lines that were read (天玉經內傳, 字字金, 地理辨正 and 青囊奧語) say only that yang goes forward and yin goes reverse; none says how to apply that to the nine stars.
- **Tai Sui and Three Killings:** [XJ] (the year table of volumes 14 to 19, volume 3 and volume 34) with [XZ] and [RD] for the eight-direction grouping.
- **Li Chun instants and the year, month and annual-star functions:** [LT], and, as an independent second path, the Sun's apparent longitude reaching 315 degrees by [AE] (section 3.8).
- **Not read, by the brief:** any commercial astrology SDK or its documentation. **Not read, not found:** the replacement-star table (替卦), any classical text for the 24-mountain degrees, any text on magnetic declination in practice (F2 section 8, F3 sections 3 and 5).

### 2.2 The licence question about the fixtures (owner question 1)
**This section states facts and inferences. It is not legal advice.**
- **Facts.** [WB] is Wikibooks text under CC BY-SA (the site licence; the raw wikitext carries no licence line, so the version of the licence is the site's current one, 4.0 as [WP]'s page states for its own text). [WP] is CC BY-SA 4.0. The project is AGPL-3.0-or-later (AGENT-RULES decision 27 c). Creative Commons has declared CC BY-SA 4.0 one-way compatible with GPLv3 (adapted material may be offered under GPLv3), and AGPLv3 section 13 lets an AGPL work be combined with a GPLv3 work. That is the compatibility chain; I did not re-read the licence texts for this note and a lawyer was not asked.
- **What the published charts are.** Each is a 3 by 3 grid of digits that follows from the period, the facing and a published rule; the numbers are facts of arithmetic. The wiki's selection, its headings, its prose and its table layout are its text. **I copied none of that.** Every fixture in section 7 was produced by my own arithmetic (section 3.5 to 3.6) and is then compared with the published chart, and the equal results are recorded here once.
- **Path proposed (owner question 1, recommended):** the tests hold fixtures **recomputed by our own arithmetic**, written as numbers in our own format, with a credit line in the test and in `ATTRIBUTION.md` ("equal to the chart published for this period and facing in the Wikibooks book Feng Shui / Flying Star Feng Shui, CC BY-SA; recomputed, not copied"). The 216-chart comparison is run once and **recorded in this file**, not in CI (contract 5.9, point 1), so no wiki chart enters the repository. Choices if the owner differs: (b) copy three charts into the tests with the share-alike notice (the owner decides whether that carries CC BY-SA obligations into the test files); (c) no published cross-check in the repository at all, hand-worked fixtures only.

## 3. Evidence

### 3.1 The Kua number (命卦): the formula
Notation: `Y` is the year used (section 3.2); `to19(n) = ((n - 1) mod 9 + 9) mod 9 + 1`, so a 0 or a multiple of 9 is 9.

| Claim | Status | Source |
|---|---|---|
| **F2: male `to19(11 - s)`, female `to19(s + 4)`, where `s` is the digit sum of `Y` reduced to one digit.** Worked examples: male 1981 gives 1, male 2000 gives 9, female 1973 gives 6 [S2]; 2005 boys give 4 and girls give 2 [S3 Epoch Times, an article about 2005]; male 1976 and female 1982 give 6 [S8] | CONFIRMED by three readable sources on **seven** worked values, all of which **I reproduced** (`kua.mjs`, 7 of 7). Popular pages, no classical text | F1 1.1; check here |
| The digit sum of a year equals the year modulo 9, so F2 is **`male = to19(11 - Y)`, `female = to19(Y + 4)`** with no digit sum at all | COMPUTED: equal to the digit-sum form for every year 1000 to 3000 (2,001 years, both sexes, 0 differences) | `kua.mjs` |
| The common "before 2000 / from 2000" statement (male 10 minus S and female S plus 5 before 2000; male 9 minus S and female S plus 6 from 2000, S the digit sum of the last two digits) | COMPUTED: equals F2 for every year 1900 to 2099 (0 differences). It appears in brief-style statements and unverified search summaries only [F1 1.2]; the closed form needs no split | `kua.mjs` |
| F1 (male 10 minus s, female s plus 5, full-year sum) | **ONE SOURCE [S1], contradicted by [S3]** (male 1981 gives 9, 2005 gives 3 and 3, where [S3] says 4 and 2) | F1 1.1; check here |
| F3 (11 minus S and S plus 4, last two digits only) | **ONE SOURCE [S8] Chinese text, contradicted by the same page's own English examples and by [S3]** | F1 1.1 |

**Decision proposed (owner question 2):** F2 only. It is the only formula the readable examples and the common pre-2000 and 2000-onward statement agree on. F1 and F3 are not schools: each has one source that the others contradict. Cost of a wrong choice: the Kua of every person changes.

### 3.2 The year the Kua reads: the boundary
| Boundary | Sources | Status |
|---|---|---|
| 立春 (the start of spring; the solar year) | [S2], [S5], [S6], [S7], [S8] (five Kua sources; [S7] says the Li Chun day depends on the exact hour); [WP] for annual stars | CONFIRMED, **the common convention** |
| 正月初一 (lunar new year) | [S3] only ("for those born at the start or end of the year, the lunar new year is the boundary") | ONE SOURCE, a school |
| 1 January | none read uses it; [S6] and [S7] reject it | not used |

The two boundaries differ for the births of about 30 days a year: of the dates 21 January to 20 February at 12:00 in 1900 to 2099 (6,200 dates), the exact 立春 instant and the lunar new year give different years on **1,482**, and the exact 立春 instant and a day-level reading (the year turns at 00:00 of the 立春 date) differ on **101** (`kua.mjs`, COMPUTED). [S2], [S5] and [S8] describe the day-level rule loosely ("February 4 or 5"; [S8] says "before February 4, 1976", yet the instant of 立春 1976 is 1976-02-05 00:39 on a UTC+8 clock), so a fixed-date rule is an approximation of the instant and is **not offered**. `year_boundary` takes **two values**, as the contract says: `lichun` (the default: the exact instant) and `lunar_new_year`. A birth on the 立春 day with no time of day is a typed state, never a guess (section 9.1).

Facts for the build (from the run):
- The library reads wall-clock time on a UTC+8 clock, as 八字 does here (`chinaWall`, `providers/wall.ts:40`); the birth is a physical instant, so a birth in another zone is converted before the comparison.
- `lunar-typescript`'s year pillar by 立春 at day level (`getYearInGanZhiByLiChun`) turns at **00:00 of the date**, the exact one (`getYearInGanZhiExact`) at the instant, and `getYearInGanZhi` at the lunar new year. On 2024-02-04 at 12:00 they give 2024, 2023 and 2023.
- 立春 2000 is 2000-02-04 20:40:24, 2024 is 2024-02-04 16:27:07 and 2025 is 2025-02-03 22:10:28 (UTC+8, the library's table). The year number I derive from that table equals the year pillars of the library on **6,030 test dates (1900 to 2100) with 0 mismatches**.

### 3.3 East and West groups and the rule for 5
| Claim | Status | Source |
|---|---|---|
| East group (東四命) Kua 1, 3, 4, 9; West group (西四命) 2, 6, 7, 8 | CONFIRMED: [S2], [S4] (explicit numbers); [S3], [S8] and [S5] (trigram level) | F1 section 3 |
| The pairing 1 坎, 2 坤, 3 震, 4 巽, 6 乾, 7 兌, 8 艮, 9 離, and the later-heaven compass of each trigram (坎 N, 艮 NE, 震 E, 巽 SE, 離 S, 坤 SW, 兌 W, 乾 NW) | CONFIRMED for 1, 2, 4, 6, 7, 8, 9 by two or more sources; **for 3 (震) by [S2] alone**; the compass by [S9] and [S3] | F1 4.3 |
| A raw Kua of 5 becomes **2 for a man and 8 for a woman** | CONFIRMED by three sources ([S2], [S4], [S6]) | F1 1.3 |
| A raw 5 becomes 2 for a woman too | **ONE SOURCE [S8]**, a page that disagrees with itself elsewhere | F1 1.3 |
| 5 as a separate centre Kua with mansions of its own | NOT FOUND | F1 1.3 |

A raw 5 occurs for 22 of the 200 male birth years and 23 of the 200 female years in 1900 to 2099 (COMPUTED). The one-source school (female 5 gives 2) is **not shipped** (owner question 4); it is one row of data to add later.

### 3.4 The Eight Mansions table (八宅): 64 cells, and a structural proof
The names are the traditional ones: 生氣, 天醫, 延年, 伏位, 禍害, 五鬼, 六煞, 絕命. **No meaning is recorded here or in the pack.** The directions by Kua number are in the draft file `mansions.yaml` (6.2). Two full tables, [S2] and [S1], agree cell by cell (64 of 64); [S5] agrees on the five cells it gives (F1 4.2). The column order is inferred for [S1] (F1 says so) and is read from the printed names for [S2].

**Structural check, COMPUTED (`kua.mjs`).** Write each trigram as three lines (bottom to top). For each of the eight names, the set of lines that differ between the Kua's own trigram and the trigram standing in the name's direction (later-heaven compass) is **one fixed pattern for all eight rows**: 伏位 none, 生氣 the top line, 禍害 the bottom line, 天醫 the bottom and middle lines, 絕命 the middle line, 五鬼 the middle and top lines, 六煞 the bottom and top lines, 延年 all three lines. So the 64 cells are one rule applied eight times, each row is a permutation of the eight directions, and each column holds each direction once. A single mistyped cell in either source would break this. The rule is an observation about the table that I computed; I read no text that states it, so it is a test of the table and not a source of it. East-group Kuas stand in the four east-group directions for their first four names (生氣, 天醫, 延年, 伏位) and west-group Kuas in the four west-group ones (checked).

**Value words.** The tradition groups these eight names into two fours by what they are said to mean for a person. **The draft pack carries no such grouping and no class**: the ids are listed in alphabetical order (not in the tradition's order, which encodes the grouping), and the render lists the eight names in compass order (section 9.3). The names stay (plan Q23, owner question 5).

### 3.5 The 24 mountains: spans, palaces, polarity
Evidence read: the [WB] index page (a table of the 24 mountains for each period with the character, the pinyin and a (+) or (-) sign, 432 entries) and nine period pages (216 charts), the [WP] table (pointer) and [MIT] (`polar` fields and sitting angles of 345 and 165 degrees).
- **Order and palaces (CONFIRMED, three sources agree):** clockwise from North the 24 mountains stand 15 degrees apart with 子 centred on 0 degrees: 子 癸 丑 艮 寅 甲 卯 乙 辰 巽 巳 丙 午 丁 未 坤 申 庚 酉 辛 戌 乾 亥 壬. Three consecutive mountains make a palace: N 壬子癸, NE 丑艮寅, E 甲卯乙, SE 辰巽巳, S 丙午丁, SW 未坤申, W 庚酉辛, NW 戌乾亥, and the palace numbers are the Lo Shu numbers (N 1, SW 2, E 3, SE 4, centre 5, NW 6, W 7, NE 8, S 9). The opposite of a mountain is 12 places on: 子-午, 癸-丁, 丑-未, 艮-坤, 寅-申, 甲-庚, 卯-酉, 乙-辛, 辰-戌, 巽-乾, 巳-亥, 丙-壬 ([WB] chart headings, [MIT]). I checked every one of the 216 headings: the facing is the opposite mountain (0 differences).
- **Degree spans: one source plus arithmetic (owner question 13).** Only [WP] (a pointer) lists all 24 start and end angles; [MIT] gives the two centres 345 and 165; [XJ] says only that the 24 directions of the compass do not change with the depth of the building (卷33); **no text read gives degree numbers** (F3 section 5). The 15-degree width and the centre of 子 at 0 degrees are a convention that I computed and did not find stated. The spans are 子 352.5 to 7.5, 癸 7.5 to 22.5, and so on by 15 (the full list is the table of `mountains.yaml`, 6.3). **A facing exactly on an edge belongs to the later mountain clockwise (start-inclusive)**, as every boundary in the other providers does: 7.5 degrees is 癸, 352.5 is 子, 337.5 is 壬. That is a convention, not a sourced rule.
- **Polarity (CONFIRMED by two counted sources and a pointer, one of them a published table with the characters):** + (yang) 甲 丙 庚 壬 寅 巳 申 亥 乾 坤 艮 巽; - (yin) 乙 丁 辛 癸 子 丑 卯 辰 午 未 酉 戌. Compared with the [WB] index (432 entries, the character and its (+) or (-)) with **0 differences** (`idx.mjs`); [MIT] and [WP] agree (F2 section 3). The pattern by palace follows: the four odd palaces (N, E, W, S) carry (+, -, -) in clockwise order and the four even palaces (SW, SE, NW, NE) carry (-, +, +); my table by character reproduces that for all eight (`stars.mjs`). **No classical statement of the polarity of each mountain was read.**
- **[WB] says what (+) and (-) mean in its words:** "the symbol (+) indicates a movement in the forward direction when plotting the flying stars, and the symbol (-) indicates a movement in the backward direction" (the index page). That is the one published statement of the sign, in a wiki, not a classical text.

### 3.6 Flight direction, the base plate and the star-5 rule: FITTED, not quoted
**What the sources say.** [WB] draws "the Original Flying Star Chart" for each period and sitting mountain, with a base digit and two small digits in each palace. [WP]: the star 5 "goes by the polarity of the Period number"; the facing and sitting stars "can fly in either ascending (Yang) order, or descending (Yin) order". The classical lines that F3 read (天玉經內傳, 字字金, 地理辨正 and 青囊奧語) say in general terms that yang is forward and yin reverse. **No text read states the rule that decides, for a given entering star and mountain, forward or reverse.**

**The rule I derived and tested (rule A).**
1. The base plate of period `P` has `P` in the centre and the other eight palaces take `P + 1`, `P + 2` and so on (wrapping 9 to 1) along the Lo Shu path: NW, W, NE, S, N, SW, E, SE.
2. For a sitting mountain `m` in palace `X` and a facing mountain `f` (the opposite mountain) in palace `Y`: the **mountain star** is the base star of `X`, the **water star** (the facing star) is the base star of `Y`.
3. A plate with centre star `s` is flown **forward** (the star increases along the path) when the mountain, **at the same position (first, second or third) in the palace whose number is `s`**, is yang, and **reverse** when it is yin. The mountain whose position is taken is the sitting mountain for the mountain plate and the facing mountain for the water plate.
4. For `s = 5` there is no palace 5 with mountains: the position is taken in the palace whose number is **the period**. (For the period 5 the star 5 is the centre of the base plate and never enters a palace.)

**Results (COMPUTED here; `stars.mjs`).** Compared with all 216 published charts of [WB] (9 periods by 24 sitting mountains; mountain digit first, water digit second in the small figures, which the source does not label and which is the usual layout): **rule A reproduces 216 of 216 charts and 432 of 432 plates, including 48 of 48 plates whose centre is the star 5.** Rules that change one thing fail, so the fit is not vacuous:
| Rule | Charts equal | Plates equal | Plates with 5 in the centre |
|---|---|---|---|
| A (above) | **216 / 216** | **432 / 432** | **48 / 48** |
| B (the star 5 takes the polarity of the mountain actually used) | 216 / 216 | 432 / 432 | 48 / 48 |
| C (the star 5 always forward) | 192 / 216 | 408 / 432 | 24 / 48 |
| D (the star 5 always reverse) | 192 / 216 | 408 / 432 | 24 / 48 |
| E (the polarity of the mountain itself decides, for every star) | 60 / 216 | 240 / 432 | 48 / 48 |

**Rules A and B are the same rule.** The palace that holds the star 5 in the base plate of period `P` is numbered `10 - P` (reduced to 1 to 9), which has the parity of `P`, and the polarity pattern of a palace depends only on the parity of its number; so "the palace numbered like the period" (what [WP] says in words and what the [WB] index prints as a "5-Yellow ring" for periods 1 to 4 and 6 to 9: N, SW, E, SE, NW, W, NE, S, each the palace numbered like the period, `ring5.mjs`), "the palace where 5 stands in the base plate" and "the mountain used" give the same direction for all 216 (period, sitting mountain) pairs (computed). The pack stores one statement (the palace numbered like the period) and a test proves the other two equal.

**What this does and does not establish (owner question 8).** Nine period pages and an index are **one book by one site**: more coverage, **not** an independent second source. The rule is **FITTED**: it reproduces every published chart and no read text states it. I did not bring in the classification of the mountains into three kinds by which the rule is sometimes explained, because no source read gives it. The recommendation is to ship it as the one rule with a `source` note that says so, with no school (no rival rule exists in anything read, and the three rival rules fail).

### 3.7 Mountain stars and water stars: what the plates are
For every one of the 216 charts the **centre of the mountain plate equals the base star of the sitting palace** and the **centre of the water plate equals the base star of the facing palace**, and both plates are valid forward or reverse flights of the Lo Shu path (216 of 216; F2 had 48 of 48 on two periods). Which small digit is the mountain star and which is the water star is **not labelled by the source**; I take the first (left) digit as the mountain star because it equals the base star of the sitting palace for all 216 charts. That reading is arithmetic, not a statement of the source.

### 3.8 Periods, the Li Chun instants and the period 9 end date
- **The cycle (CONFIRMED, two counted sources and a pointer):** nine periods of 20 years make 180 years, counted by the year that starts at 立春; the first period begins in 1864 ([MIT] README: periods 1 to 9 are 1864 to 2043 and the next cycle 2044 to 2223; [WP] table: P1 1864 to 1883, P8 2004 to 2023, P9 2024 to 2043; [WB] "starting from 2004 is a block of 20 years known as Period 8"). 1864 is a 甲子 year (`(1864 - 4) mod 60 = 0`).
- **Formula (COMPUTED):** the period of the 立春 year `Y` is `floor((Y - 1864) / 20) mod 9 + 1` with the floor taken toward minus infinity: 1863 gives 9, 1864 gives 1, 1884 gives 2, 1984 gives 7, 2004 gives 8, 2024 gives 9, 2044 gives 1.
- **Period 9 runs from 2024-02-04 16:27 to 2044-02-04 12:44, Beijing time, not to 2043-02-03** (the brief's end date gives 19 years and is wrong). The instants are the library's 立春 table: 2024-02-04 16:27:07 and 2044-02-04 12:44:21. **Second path, COMPUTED:** the instant that the Sun's apparent ecliptic longitude reaches 315 degrees by astronomy-engine gives 2024-02-04 16:26:49 and 2044-02-04 12:44:23. The two agree to within about a minute for 1900 to 2100 (201 years: largest difference 62 seconds, in 2098; mean 12 seconds) and to within 3 minutes up to 2999 (largest 49 seconds for 1600 to 1799, 41 for 1800 to 1899, 79 for 2101 to 2399 and 179 for 2400 to 2999); **a birth within a minute of a 立春 instant therefore depends on the source** (`lichun.mjs`, `lichun2.mjs`). Before 1582-10-15 the library counts in the Julian calendar, so a comparison with a Gregorian script is not meaningful there and is not claimed.
- **Completion or move-in (owner question 9):** [WP] (a pointer) takes the move-in date. The completion reading is **not sourced**. Plan 5.3 already says that the date in `birth` is "the completion or move-in date the person chose (named in `birth.source`)". So **the provider cannot know which date it was and has no need to**: it reads the date the person typed as the property's `birth`, or the period the person typed. That makes "which date counts" the person's choice at entry, **not a school**. A school would be a switch that replaces one typed date by another the provider does not have.

### 3.9 Annual stars, the Five Yellow and monthly stars
- **Annual star (CONFIRMED, formula COMPUTED against the library):** the centre star of the 立春 year `Y` is `to19(3 - (Y - 2024))` (3 in 2024, 2 in 2025, 1 in 2026), falling by one a year and wrapping from 1 to 9. Anchors: [WP] "Star 1 occupies center palace in 1999, 2008, 2017"; [MIT] README "2026 is 1 in the centre"; [S3] "2005 is 4". The formula equals `lunar-typescript`'s `getYearNineStar` for **every year 1000 to 3000 under all three of its `sect` values (6,003 checks, 0 differences)** (`stars2.mjs`).
- **The annual plate** is the Lo Shu path flown forward from that star ([MIT] README; [WP] "annual and monthly stars always follow Lo Shu path", direction not stated). **Five Yellow** is the palace that holds the star 5 in that plate (derived arithmetic: 2024 W, 2025 NE, 2026 S, 2027 N, 2028 SW; 2031 the centre). One source for the flight direction plus the pointer.
- **Monthly star (COMPUTED against the library, partial classical support):** the star of the first month (the 寅 month, beginning at 立春) is **8 for a year whose branch is 子, 午, 卯 or 酉, 5 for 辰, 戌, 丑 or 未, and 2 for 寅, 申, 巳 or 亥**, and each later month is one less (wrapping). It equals `getMonthNineStar` (sect 2 and sect 3) on **4,824 dates (12 a year, 1900 to 2100, 0 differences)**. 選擇紀要 (the 紫白 section, a related system) prints the first two groups in a snippet ("子午卯酉八白起", "辰戌丑未五黃發"), **not the third group**, so the third value 2 rests on the library and on the pattern. The month changes at the 節 (the first of the twelve solar terms of each month); the library's default switches the month at **00:00 of the 節 date** (day level) and `sect 3` at the instant (`m.mjs`).
- **The target is a date typed with no time of day (owner question 10):** a typed year or date reads the year and the month by the day-level rule, so the 立春 date and the 節 dates count from 00:00. That is the library's default and the only reading a date without a time can have; the render says so.

### 3.10 Tai Sui (太歲) and the Three Killings (三煞)
- **Tai Sui stands on the year's own branch (CONFIRMED, [XJ] volumes 14 to 19):** 56 of the 56 year blocks that carry an anchor print 太歲 followed by the year's own branch, so the Tai Sui of a 子 year stands on 子 (0 degrees), a 辰 year on 辰 (120 degrees) and so on; the opposite branch is the 歲破 (not shipped). The branch of the year is `(Y - 4) mod 12` with 子 = 0 (equal to the library's year pillar for 1000 to 3000, 0 differences).
- **The library's own table is wrong for two branches (COMPUTED, `stars2.mjs`).** `LunarUtil.POSITION_TAI_SUI_YEAR` (`dist/lib/LunarUtil.mjs` line 429) maps the twelve branches to the trigrams 坎 艮 艮 震 巽 巽 離 坤 坤 兌 坎 坎, so **戌 and 亥 are given 坎**. Three sources put 戌 and 亥 in 乾: [XZ] ("乾戌亥"), [RD] ("凡戌乾亥皆乾宅也", quoting 八宅周書) and a Qing scholar's collected works (a search snippet only); [XJ] volume 34 puts a 戌 year's point in 乾 "the same palace as 太歲". The other ten entries equal the sources'. 坎 is the north trigram and 戌 stands in the north-west: the library entries are a data error, and **a provider that read the library's trigram would show a 戌 or 亥 year in the north**. The fix proposed is not to use the library's trigram at all: the pack table gives the **mountain** (the branch's own mountain, a degree span) and the palace follows from the mountain table (owner question 6).
- **Three Killings (CONFIRMED, [XJ] volumes 3, 14 to 19 and 34):** the three branches by the triad of the year: 申子辰 gives 巳午未; 寅午戌 gives 亥子丑; 巳酉丑 gives 寅卯辰; 亥卯未 gives 申酉戌, named 劫煞, 災煞 and 歲煞 in that order. Of 60 year blocks, 59 parsed, and **58 of the 59 match** (the one that differs prints 己午未 for 巳午未, a transcription error). The 災煞 of 寅午戌 (子) rests on the monthly table of the same book; the year form prints it for the other three triads. **Structure check, COMPUTED:** each row equals "the branch opposite the cardinal branch of the triad, with the branch on each side" (子 for the first triad, 午, 酉, 卯). [XJ] 卷34: "按三煞為太歲三合之衝, 可向不可坐" (the Three Killings are the opposite of the Tai Sui's triad; may face, may not sit): that sentence is **advice**, is **not carried** into the pack and is quoted here only to date the source; it is a Qing text and public domain.
- **Transcription caveats:** zh.wikisource text of a scanned book may carry OCR errors (F3 section 7). No source other than [XJ] gave the Three Killings by year.

### 3.11 The replacement star (替卦, ti gua): NOT FOUND
The replacement-star rule, its 24-row table and its "about 3 degrees" thresholds were looked for in [WP], [WB] (the index, nine period pages), [MIT], 天玉經內傳, 字字金, 地理辨正, 青囊奧語 and 選擇紀要: **no table, no verse and no threshold was found** (F2 section 5, F3 section 3; my own search of [WB] for "replac", "substitut" and "alternat" found nothing). The one partial verse read (青囊奧語: 坤壬乙, 巨門 / 艮丙辛, 破星 / 巽辰亥, 武曲 / 甲癸申, 貪狼) covers 12 of the 24 mountains, does not use the word and is not linked to the rule by any text read; **it is not used to complete a table.** [WB] calls its charts "the Original Flying Star Chart" in every period page, which says there is another kind; it prints no other kind. **A `ti-gua` school cannot be shipped from this evidence** (owner question 7). Candidate sources for a later step: 沈氏玄空學 (an original of 沈竹礽, died 1906, public domain by age; the 2009 edition on archive.org is a lending copy and not public domain) and 玄空本義; neither could be read; ctext.org refused automated reads and was not bypassed.

### 3.12 Compass and declination
[WP] and [WB] say a Luopan is a magnetic compass. **No text read states a declination correction**, and none states that practitioners do not apply one. The plan's default (MM-18: taken as measured, no model) is consistent with everything read. The facing is stored and shown as typed, and the render says it is a compass reading with no correction (section 9.3). An idea, **not in the draft**: the distance from the facing to the nearest edge of its mountain would show how much a few degrees of uncertainty matters; it goes beyond the contract and is only noted here.

### 3.13 `lunar-typescript` 1.8.6: what the provider reads and must never read
- **Used:** `Solar.fromYmdHms`, `.getLunar()`, `getJieQiTable()` (for `立春`), `getYear()` (the lunar year number), `getYearInGanZhiExact()` and `getMonthInGanZhi()`. They are bare declarations; the `sect` argument is not documented and its effect is observed (F1 5.3 and `stars2.mjs`): `sect 1` turns the year at the lunar new year, `sect 2` (default) at 00:00 of the 立春 date, `sect 3` at the instant. The package has no Kua or Eight Mansions function.
- **Never used: `NineStar` and `NineStarUtil`.** `NineStarUtil` carries `NUMBER`, `WU_XING`, `POSITION`, `LUCK_XUAN_KONG`, `YIN_YANG_QI_MEN` and `COLOR` (`dist/index.d.ts` lines 921 to 928) and `NineStar` carries `LUCK_QI_MEN` (line 200) and a `toFullString()` that is not read here. The two luck lists are the library's **good-or-bad fields for the nine stars**; the provider must **never expose them in a payload, a render, a pack or a log**. Because the annual star and the monthly star come from arithmetic and a three-row table (section 3.9), the provider has no reason to import either class: **a source-scan test asserts that `packages/core/src/providers/feng-shui*.ts` never mentions `NineStar`, `NineStarUtil`, `getYearNineStar`, `getMonthNineStar`, `getYearPositionTaiSui` or `LUCK`**, and a render scan asserts that no payload string contains a character of the library's luck lists. (The collector brief names `LUCK_QI_MEN` and `LUCK_XUAN_KONG`; the package has `NineStar.LUCK_QI_MEN` and `NineStarUtil.LUCK_XUAN_KONG` and a third list, `YIN_YANG_QI_MEN`.)

## 4. The algorithm (what the provider computes)
Inputs: `birth` (any `time_known`), `gender`, `property` (`facing_degrees`, `period`), the options (`year_boundary`, `target`, `school`, and the pack). All steps are pure core code; the only library is `lunar-typescript` (an instant to its UTC+8 wall, the 立春 table, the year and month pillars); no clock, no random call, no network. Dates supported: owner question 15.

**kua (a person: needs a birth date and a gender)**
1. `requireBirthDate`; the gender through `requireGender` (`gender_other_as` as the existing providers). Instant `t = birth.datetime`.
2. The year `Y`: `lichun`: the year of the latest 立春 instant not after `t` (the table of the solar year of `t` on a UTC+8 clock; the previous year if `t` is earlier); `lunar_new_year`: the lunar year number of the date of `t` on a UTC+8 clock (`getYear()`).
3. **The 立春 day with no time of day.** If `lichun` and the time is `date_only` or `unknown` (`hidesTime`) and the civil date of the birth in its own zone (`civilDateOf`) is the civil date of the 立春 instant in that zone, the Kua section is `unavailable`, `birth_time_unknown`: the two candidate years always give different Kua numbers. An `approximate` time is computed and flagged.
4. `raw = to19(11 - Y)` for a man, `to19(Y + 4)` for a woman. `number = raw`, except `raw = 5`: the pack's row (a man 2, a woman 8) and `converted: true`.
5. From the pack: the row of `number` gives the trigram, the group (east or west) and the eight directions (a name to a compass direction).

**flying_stars (a property: needs `property.facing_degrees`)**
1. The facing mountain: `index = floor(((facing + 7.5) mod 360) / 15)` into the 24 mountains from 子 (a facing on an edge goes to the later mountain). The sitting mountain is the opposite one (12 places on).
2. The period: `property.period` if typed; else the period of the 立春 year of `birth.datetime` (the exact instant, as step 2 of the Kua), `floor((Y - 1864) / 20) mod 9 + 1`; if the time is unknown and the date is a 立春 day, the period is computed only if the two candidate years are in the same period, else `unavailable`, `birth_time_unknown`; with neither a typed period nor a birth, `PERIOD_REQUIRED` (new).
3. The base, mountain and water plates by the rule A of section 3.6.

**annual (needs `target`; the person types it)** a `YYYY` or a `YYYY-MM-DD`; the year read by the day-level rule (3.9); the centre star `to19(3 - (Y - 2024))` flown forward; the palace of star 5; the Tai Sui (the branch's mountain and palace); the Three Killings of the year's triad (three branches, each its mountain and palace); with a date, the month by the 節 dates (day level), its first-month star by the three-row table and its plate.

## 5. Disagreements, gaps and choices, each with a recommended default
| # | Item | What differs or is missing | Recommended default | Where it goes |
|---|---|---|---|---|
| 1 | The Kua formula | F2 has three sources; F1 and F3 one each, contradicted | F2 only, closed form | owner question 2 |
| 2 | The year boundary | 立春 in five sources, lunar new year in one; a date rule is an approximation | two values, 立春 exact by default; the 立春 day with no time is a typed state | owner question 3 (`year_boundary` option and the school `lunar-new-year`) |
| 3 | The rule for a raw 5 | man 2, woman 8 (three sources); woman 2 (one) | the first only | owner question 4 |
| 4 | The Eight Mansions names | value-laden names (plan Q23) | shown as names, compass order, no grouping, no gloss | owner question 5 |
| 5 | Tai Sui, Three Killings, Five Yellow | value-laden names; the library's 戌 and 亥 are wrong; the Three Killings are in no library | small pack tables from [XJ]; show as names | owner question 6 |
| 6 | The replacement star | no table found | not built | owner question 7 |
| 7 | The flight-direction and star-5 rules | fitted to 216 charts of one book; no text states them | ship as one rule, labelled | owner question 8 |
| 8 | The period boundary and the date that counts | the end of period 9 is 2044, not 2043; completion or move-in | 立春 exact; **not a school** | owner question 9 |
| 9 | Where the annual date is typed | the plan did not foresee an interface for it | a Settings option with no default | owner question 10 (a 2.3 stop) |
| 10 | The annual and monthly stars | the library's nine-star classes carry good-or-bad lists | arithmetic and a three-row table; the classes never imported | owner question 11 |
| 11 | New codes and small interface additions | two codes and `entity_type` are not in the contract | add them | owner question 12 |
| 12 | The facing and the spans | compass reading; a boundary convention; spans from one source | as measured, start-inclusive, 360 refused | owner question 13 |
| 13 | Where `property` may leave | only inside the Feng Shui payload | chart gate only | owner question 14 |
| 14 | Supported dates | the library's accuracy falls slowly after 2100 | 1582-10-15 to 2400-12-31 | owner question 15 |

## 6. Draft pack `feng-shui-default` (NOT written to `packages/`)
Licence `CC0-1.0` (owner question 16). **Names and numbers only: no sentence about what any name means, no class of good or bad, no luck field of the library.** Parser notes (to be `packages/core/src/providers/chart-data-feng-shui.ts`, after `chart-data-bazi.ts`): `filesByName(files, ['schools','mansions','mountains','stars','periods','killings'], issues)` runs `hostile` (reserved keys, 200,000 values); each table file has a top key `tables`, a map of table ids (`^[a-z][a-z0-9-]{0,39}$`, at most 60 an map); `name` and `source` read as in `head()`; `schools.yaml` by `schoolsOf` and `pickSchool`; `contentHash` is `pack.hash`. A map keyed by the numbers 1 to 9 fails the id pattern, so the rows are lists. Locale keys of a name follow `common.v1.json` `i18n`. The code knows a closed set of rule kinds (the flight path and the polarity rule of 3.6); a pack cannot add one (12.8).

### 6.1 `method.yaml`
```yaml
schema: seshatlas/method/v1
id: feng-shui-default
version: 1.0.0
name: { en: "Feng Shui: Eight Mansions, 24 mountains, Lo Shu palaces, periods and year positions (tables)" }
description: { en: "The Eight Mansions directions by Kua number, the 24 mountains with their spans, palaces and polarity, the Lo Shu palaces with the flight order and the nine star names, the nine 20-year periods, and the Tai Sui and Three Killings positions by year branch, written out as data with named conventions. Names and numbers only: nothing says what any of it means." }
publisher: builtin
license:
  spdx: "CC0-1.0"
  note: "Numbers, structure and traditional names only. The Eight Mansions directions, the 24 mountains with their polarity, the Lo Shu order, the period cycle and the year positions are written from tables on which two or more sources agree, each cited per table; no sentence of any source is reproduced. See ATTRIBUTION.md."
adapter: feng-shui
input_kind: chart
data:
  - ./schools.yaml
  - ./mansions.yaml
  - ./mountains.yaml
  - ./stars.yaml
  - ./periods.yaml
  - ./killings.yaml
```

### 6.2 `mansions.yaml`
```yaml
# mansions.yaml: the eight trigrams with their Lo Shu number and later-heaven compass, the eight mansion names, and for each Kua number the compass direction of each mansion. Names and numbers only.
# The ids of the names are in alphabetical order on purpose, not in the tradition's order (that order carries a grouping this pack does not store). `five` is the row for a raw Kua of 5.
schema: seshatlas/feng-shui-mansions/v1
tables:
  default:
    name: { en: "Eight Mansions by Kua number" }
    source: "Directions: two full tables that agree cell by cell (64 of 64), https://plaza.rakuten.co.jp/mew8mew/backnumber/202606/ and https://www.findyourfate.com/chineseastro/kua.htm, read 2026-11-26; a partial third (fengshuiweb.co.uk) agrees. Checked here by a structural rule: each name is the same set of changed lines between the Kua trigram and the trigram in its direction, for all eight rows (docs/handoffs/mm-7-status.md 3.4). Trigram numbers and compass: Lo Shu square and Bagua (Wikipedia, pointer) and a news article; the number 3 for zhen rests on one source. Row 5: three sources (a man 2, a woman 8). Names are the traditional ones, with no meaning stored."
    trigrams:
      - { id: kan, number: 1, compass: N, name: { zh: "坎", en: "Kan" } }
      - { id: kun, number: 2, compass: SW, name: { zh: "坤", en: "Kun" } }
      - { id: zhen, number: 3, compass: E, name: { zh: "震", en: "Zhen" } }
      - { id: xun, number: 4, compass: SE, name: { zh: "巽", en: "Xun" } }
      - { id: qian, number: 6, compass: NW, name: { zh: "乾", en: "Qian" } }
      - { id: dui, number: 7, compass: W, name: { zh: "兌", en: "Dui" } }
      - { id: gen, number: 8, compass: NE, name: { zh: "艮", en: "Gen" } }
      - { id: li, number: 9, compass: S, name: { zh: "離", en: "Li" } }
    names:
      - { id: fu-wei, name: { en: "Fu Wei", zh-CN: "伏位", zh-TW: "伏位" } }
      - { id: huo-hai, name: { en: "Huo Hai", zh-CN: "祸害", zh-TW: "禍害" } }
      - { id: jue-ming, name: { en: "Jue Ming", zh-CN: "绝命", zh-TW: "絕命" } }
      - { id: liu-sha, name: { en: "Liu Sha", zh-CN: "六煞", zh-TW: "六煞" } }
      - { id: sheng-qi, name: { en: "Sheng Qi", zh-CN: "生气", zh-TW: "生氣" } }
      - { id: tian-yi, name: { en: "Tian Yi", zh-CN: "天医", zh-TW: "天醫" } }
      - { id: wu-gui, name: { en: "Wu Gui", zh-CN: "五鬼", zh-TW: "五鬼" } }
      - { id: yan-nian, name: { en: "Yan Nian", zh-CN: "延年", zh-TW: "延年" } }
    groups:
      - { id: east, kuas: [1, 3, 4, 9], name: { en: "East group", zh-CN: "东四命", zh-TW: "東四命" } }
      - { id: west, kuas: [2, 6, 7, 8], name: { en: "West group", zh-CN: "西四命", zh-TW: "西四命" } }
    five: { male: 2, female: 8 }
    rows:
      - { kua: 1, trigram: kan, group: east, directions: { fu-wei: N, huo-hai: W, jue-ming: SW, liu-sha: NW, sheng-qi: SE, tian-yi: E, wu-gui: NE, yan-nian: S } }
      - { kua: 2, trigram: kun, group: west, directions: { fu-wei: SW, huo-hai: E, jue-ming: N, liu-sha: S, sheng-qi: NE, tian-yi: W, wu-gui: SE, yan-nian: NW } }
      - { kua: 3, trigram: zhen, group: east, directions: { fu-wei: E, huo-hai: SW, jue-ming: W, liu-sha: NE, sheng-qi: S, tian-yi: N, wu-gui: NW, yan-nian: SE } }
      - { kua: 4, trigram: xun, group: east, directions: { fu-wei: SE, huo-hai: NW, jue-ming: NE, liu-sha: W, sheng-qi: N, tian-yi: S, wu-gui: SW, yan-nian: E } }
      - { kua: 6, trigram: qian, group: west, directions: { fu-wei: NW, huo-hai: SE, jue-ming: S, liu-sha: N, sheng-qi: W, tian-yi: NE, wu-gui: E, yan-nian: SW } }
      - { kua: 7, trigram: dui, group: west, directions: { fu-wei: W, huo-hai: N, jue-ming: E, liu-sha: SE, sheng-qi: NW, tian-yi: SW, wu-gui: S, yan-nian: NE } }
      - { kua: 8, trigram: gen, group: west, directions: { fu-wei: NE, huo-hai: S, jue-ming: SE, liu-sha: E, sheng-qi: SW, tian-yi: NW, wu-gui: N, yan-nian: W } }
      - { kua: 9, trigram: li, group: east, directions: { fu-wei: S, huo-hai: NE, jue-ming: NW, liu-sha: SW, sheng-qi: E, tian-yi: SE, wu-gui: W, yan-nian: N } }
```

### 6.3 `mountains.yaml`
```yaml
# mountains.yaml: the 24 mountains clockwise from North, each 15 degrees wide, with the span, the palace, the position in the palace (1 to 3, clockwise) and the polarity.
# A facing on an edge belongs to the later mountain clockwise: a span is [from, to). Polarity is `yang` (forward) or `yin` (reverse). Numbers and names only.
# English names are plain pinyin, except 酉, written with its tone mark (id `yu`, after Wade-Giles): plain "You" is a word of the P2 list (second person) and a render scan would reject it.
schema: seshatlas/feng-shui-mountains/v1
tables:
  default:
    name: { en: "24 mountains" }
    source: "Order, palaces and opposite pairs: the Wikibooks book Feng Shui / Flying Star Feng Shui (index and nine period pages, CC BY-SA, read 2026-11-26) and the MIT repository sunnyportal/xuan-kong-flying-stars (palace fields, sitting angles 345 and 165). Polarity: the same book (a table of 432 entries with the character and a plus or minus sign, compared here with 0 differences), the MIT repository and the Wikipedia table (pointer). Spans: the Wikipedia table (pointer, one source) and arithmetic, 360 / 24 = 15 degrees with zi centred on 0; no text read gives degree numbers (docs/handoffs/mm-7-status.md 3.5)."
    width: 15
    mountains:
      - { id: zi, name: { zh: "子", en: "Zi" }, from: 352.5, to: 7.5, palace: n, position: 2, polarity: yin }
      - { id: gui, name: { zh: "癸", en: "Gui" }, from: 7.5, to: 22.5, palace: n, position: 3, polarity: yin }
      - { id: chou, name: { zh: "丑", en: "Chou" }, from: 22.5, to: 37.5, palace: ne, position: 1, polarity: yin }
      - { id: gen, name: { zh: "艮", en: "Gen" }, from: 37.5, to: 52.5, palace: ne, position: 2, polarity: yang }
      - { id: yin, name: { zh: "寅", en: "Yin" }, from: 52.5, to: 67.5, palace: ne, position: 3, polarity: yang }
      - { id: jia, name: { zh: "甲", en: "Jia" }, from: 67.5, to: 82.5, palace: e, position: 1, polarity: yang }
      - { id: mao, name: { zh: "卯", en: "Mao" }, from: 82.5, to: 97.5, palace: e, position: 2, polarity: yin }
      - { id: yi, name: { zh: "乙", en: "Yi" }, from: 97.5, to: 112.5, palace: e, position: 3, polarity: yin }
      - { id: chen, name: { zh: "辰", en: "Chen" }, from: 112.5, to: 127.5, palace: se, position: 1, polarity: yin }
      - { id: xun, name: { zh: "巽", en: "Xun" }, from: 127.5, to: 142.5, palace: se, position: 2, polarity: yang }
      - { id: si, name: { zh: "巳", en: "Si" }, from: 142.5, to: 157.5, palace: se, position: 3, polarity: yang }
      - { id: bing, name: { zh: "丙", en: "Bing" }, from: 157.5, to: 172.5, palace: s, position: 1, polarity: yang }
      - { id: wu, name: { zh: "午", en: "Wu" }, from: 172.5, to: 187.5, palace: s, position: 2, polarity: yin }
      - { id: ding, name: { zh: "丁", en: "Ding" }, from: 187.5, to: 202.5, palace: s, position: 3, polarity: yin }
      - { id: wei, name: { zh: "未", en: "Wei" }, from: 202.5, to: 217.5, palace: sw, position: 1, polarity: yin }
      - { id: kun, name: { zh: "坤", en: "Kun" }, from: 217.5, to: 232.5, palace: sw, position: 2, polarity: yang }
      - { id: shen, name: { zh: "申", en: "Shen" }, from: 232.5, to: 247.5, palace: sw, position: 3, polarity: yang }
      - { id: geng, name: { zh: "庚", en: "Geng" }, from: 247.5, to: 262.5, palace: w, position: 1, polarity: yang }
      - { id: yu, name: { zh: "酉", en: "Yǒu" }, from: 262.5, to: 277.5, palace: w, position: 2, polarity: yin }
      - { id: xin, name: { zh: "辛", en: "Xin" }, from: 277.5, to: 292.5, palace: w, position: 3, polarity: yin }
      - { id: xu, name: { zh: "戌", en: "Xu" }, from: 292.5, to: 307.5, palace: nw, position: 1, polarity: yin }
      - { id: qian, name: { zh: "乾", en: "Qian" }, from: 307.5, to: 322.5, palace: nw, position: 2, polarity: yang }
      - { id: hai, name: { zh: "亥", en: "Hai" }, from: 322.5, to: 337.5, palace: nw, position: 3, polarity: yang }
      - { id: ren, name: { zh: "壬", en: "Ren" }, from: 337.5, to: 352.5, palace: n, position: 1, polarity: yang }
```

### 6.4 `stars.yaml`
```yaml
# stars.yaml: the Lo Shu palaces with their numbers, the flight order from the centre, the order of the nine cells as a chart is drawn (South at the top), the nine star names by number,
# the annual star anchor and the first-month star by the group of the year's branch. Names and numbers only; the nine stars carry no class of any kind.
schema: seshatlas/feng-shui-stars/v1
tables:
  default:
    name: { en: "Lo Shu palaces, flight order and the nine stars" }
    source: "Palace numbers: lunar-typescript NineStarUtil.POSITION (MIT; the trigram order only) and the Lo Shu square (Wikipedia, pointer), with the MIT repository's palace fields; flight order NW, W, NE, S, N, SW, E, SE from the centre: the Wikibooks base plates of nine periods (216 charts, 0 differences, docs/handoffs/mm-7-status.md 3.6). Star names by colour: the Wikibooks book and lunar-typescript NineStarUtil.COLOR. Annual star: Wikipedia (pointer: star 1 in 1999, 2008, 2017), the MIT repository (2026 is 1) and 6,003 checks against lunar-typescript. First-month star: lunar-typescript getMonthNineStar (4,824 checks), the 8 and 5 groups also in the Qing text 選擇紀要 (a snippet); the third group, 2, rests on the library and the pattern."
    palaces:
      - { id: n, number: 1, compass: N }
      - { id: sw, number: 2, compass: SW }
      - { id: e, number: 3, compass: E }
      - { id: se, number: 4, compass: SE }
      - { id: c, number: 5, compass: centre }
      - { id: nw, number: 6, compass: NW }
      - { id: w, number: 7, compass: W }
      - { id: ne, number: 8, compass: NE }
      - { id: s, number: 9, compass: S }
    flight: [c, nw, w, ne, s, n, sw, e, se]
    grid: [se, s, sw, e, c, w, ne, n, nw]
    stars:
      - { number: 1, name: { en: "1 White", zh-CN: "一白", zh-TW: "一白" } }
      - { number: 2, name: { en: "2 Black", zh-CN: "二黑", zh-TW: "二黑" } }
      - { number: 3, name: { en: "3 Jade", zh-CN: "三碧", zh-TW: "三碧" } }
      - { number: 4, name: { en: "4 Green", zh-CN: "四绿", zh-TW: "四綠" } }
      - { number: 5, name: { en: "5 Yellow", zh-CN: "五黄", zh-TW: "五黃" } }
      - { number: 6, name: { en: "6 White", zh-CN: "六白", zh-TW: "六白" } }
      - { number: 7, name: { en: "7 Red", zh-CN: "七赤", zh-TW: "七赤" } }
      - { number: 8, name: { en: "8 White", zh-CN: "八白", zh-TW: "八白" } }
      - { number: 9, name: { en: "9 Purple", zh-CN: "九紫", zh-TW: "九紫" } }
    annual: { anchor_year: 2024, anchor_star: 3, step: -1 }
    months:
      order: [yin, mao, chen, si, wu, wei, shen, yu, xu, hai, zi, chou]
      step: -1
      groups:
        - { branches: [zi, wu, mao, yu], first: 8 }
        - { branches: [chen, xu, chou, wei], first: 5 }
        - { branches: [yin, shen, si, hai], first: 2 }
```

### 6.5 `periods.yaml`
```yaml
# periods.yaml: nine periods of 20 years counted by the 立春 year, from 1864; the cycle of 180 years repeats before 1864 and after 2043. Numbers only.
schema: seshatlas/feng-shui-periods/v1
tables:
  default:
    name: { en: "Nine periods of 20 years" }
    source: "The MIT repository sunnyportal/xuan-kong-flying-stars README (periods 1 to 9 are 1864 to 2043, the next cycle 2044 to 2223), the Wikipedia table (pointer) and the Wikibooks book (a period is a block of 20 years; 2004 begins period 8), read 2026-11-26. A period begins at the instant of 立春 of its first year (2024-02-04 16:27 UTC+8 for period 9, 2044-02-04 12:44 for the next period 1, from lunar-typescript; the Sun at 315 degrees by astronomy-engine gives 16:26:49 and 12:44:23)."
    first_year: 1864
    years: 20
    count: 9
    rows:
      - { number: 1, from: 1864, to: 1883 }
      - { number: 2, from: 1884, to: 1903 }
      - { number: 3, from: 1904, to: 1923 }
      - { number: 4, from: 1924, to: 1943 }
      - { number: 5, from: 1944, to: 1963 }
      - { number: 6, from: 1964, to: 1983 }
      - { number: 7, from: 1984, to: 2003 }
      - { number: 8, from: 2004, to: 2023 }
      - { number: 9, from: 2024, to: 2043 }
```

### 6.6 `killings.yaml`
```yaml
# killings.yaml: the twelve branches, each with the mountain it stands on (the Tai Sui of a year stands on the mountain of the year's own branch), and the three positions by the triad of the year's branch.
# Names only: no sentence, no class. The three positions are the three branches opposite the cardinal branch of the triad, in the order jie-sha, zai-sha, sui-sha.
schema: seshatlas/feng-shui-killings/v1
tables:
  default:
    name: { en: "Branches, Tai Sui and Three Killings" }
    source: "欽定協紀辨方書 (Qing, 1739 per the bibliographic record; zh.wikisource, read 2026-11-26): the year table of volumes 14 to 19 (the Tai Sui of a year is the year's own branch: 56 of 56 anchored blocks; the Three Killings by triad: 58 of 59 parsed blocks, the one that differs is an OCR slip), volume 3 (the three names and the rule) and volume 34; 選擇紀要 (1867) and 入地眼全書 (quoting 八宅周書) for the grouping of 戌 and 亥 with the north-west (lunar-typescript gives 坎 for both, a data error, docs/handoffs/mm-7-status.md 3.10). The 災煞 of the 寅午戌 triad rests on the monthly table of the same book."
    branches:
      - { id: zi, name: { zh: "子", en: "Zi" }, mountain: zi }
      - { id: chou, name: { zh: "丑", en: "Chou" }, mountain: chou }
      - { id: yin, name: { zh: "寅", en: "Yin" }, mountain: yin }
      - { id: mao, name: { zh: "卯", en: "Mao" }, mountain: mao }
      - { id: chen, name: { zh: "辰", en: "Chen" }, mountain: chen }
      - { id: si, name: { zh: "巳", en: "Si" }, mountain: si }
      - { id: wu, name: { zh: "午", en: "Wu" }, mountain: wu }
      - { id: wei, name: { zh: "未", en: "Wei" }, mountain: wei }
      - { id: shen, name: { zh: "申", en: "Shen" }, mountain: shen }
      - { id: yu, name: { zh: "酉", en: "Yǒu" }, mountain: yu }
      - { id: xu, name: { zh: "戌", en: "Xu" }, mountain: xu }
      - { id: hai, name: { zh: "亥", en: "Hai" }, mountain: hai }
    killings:
      - { id: jie-sha, name: { en: "Jie Sha", zh-CN: "劫煞", zh-TW: "劫煞" } }
      - { id: zai-sha, name: { en: "Zai Sha", zh-CN: "灾煞", zh-TW: "災煞" } }
      - { id: sui-sha, name: { en: "Sui Sha", zh-CN: "岁煞", zh-TW: "歲煞" } }
    triads:
      - { branches: [shen, zi, chen], jie-sha: si, zai-sha: wu, sui-sha: wei }
      - { branches: [yin, wu, xu], jie-sha: hai, zai-sha: zi, sui-sha: chou }
      - { branches: [si, yu, chou], jie-sha: yin, zai-sha: mao, sui-sha: chen }
      - { branches: [hai, mao, wei], jie-sha: shen, zai-sha: yu, sui-sha: xu }
```

### 6.7 `schools.yaml`
```yaml
# schools.yaml: the named schools. Each names one table of each kind and fixes the convention it presets, `year_boundary`; a value the person set in Settings wins.
# There is no school for the replacement star (no table found), for the formula of the Kua number (one source each, contradicted) or for the date that sets a period (the date is the person's entry). Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/feng-shui-schools/v1
default: default
schools:
  default:
    name: { en: "Common" }
    description: { en: "The Kua year turns at the instant of 立春; a raw 5 is 2 for a man and 8 for a woman; the original Flying Star chart." }
    source: "立春 as the boundary of the Kua year: five read Kua pages; the 5 rule: three read pages; the original chart: the Wikibooks charts of nine periods (216 of 216 reproduced), docs/handoffs/mm-7-status.md 3.2, 3.3 and 3.6."
    mansions: default
    mountains: default
    stars: default
    periods: default
    killings: default
    conventions: { year_boundary: lichun }
  lunar-new-year:
    name: { en: "Kua year from the lunar new year" }
    description: { en: "As Common, but the Kua year turns at the first day of the first lunar month." }
    source: "One read page (an Epoch Times article) says the lunar new year is the boundary for those born at the start or end of the year."
    mansions: default
    mountains: default
    stars: default
    periods: default
    killings: default
    conventions: { year_boundary: lunar_new_year }
```
A school that names a table or row the pack lacks is `CHART_DATA_INVALID`. The school `lunar-new-year` may be struck by the owner (question 3) without touching the rest.

### 6.8 What each table is checked by in a test
| File | Check |
|---|---|
| `mansions.yaml` | 8 trigrams with numbers 1, 2, 3, 4, 6, 7, 8, 9 and the eight later-heaven compass points once each; 8 names, unique ids; the groups hold Kua 1, 3, 4, 9 and 2, 6, 7, 8 once each; 8 rows with unique Kua numbers in the set above; every row's `directions` is a permutation of the eight compass points over the eight names; the trigram of a row has the row's Kua as its number; `five` is a Kua of the table; **the line-change rule: for each name the set of changed lines between the row's trigram and the trigram standing in the name's direction is the same for all 8 rows (fu-wei none, sheng-qi top, huo-hai bottom, tian-yi bottom and middle, jue-ming middle, wu-gui middle and top, liu-sha bottom and top, yan-nian all three)**; each column holds each direction once |
| `mountains.yaml` | 24 rows, unique ids and names; `width` 15; the spans `[from, to)` tile 0 to 360 once (each `from` is the previous `to`, the width is 15, `from` is a multiple of 7.5); 3 mountains for each of the 8 palaces, positions 1, 2, 3 in clockwise order; **the polarity of a palace is (yang, yin, yin) for palaces numbered 1, 3, 7, 9 and (yin, yang, yang) for 2, 4, 6, 8**; the opposite of a mountain (12 places on) is in the opposite palace at the same position; the polarity of each character equals the published table (a test constant written out in the test) |
| `stars.yaml` | 9 palaces with numbers 1 to 9 and the compass of `mansions.yaml`; `flight` is the 9 palaces once each, `c` first, and the numbers of the other eight are 6, 7, 8, 9, 1, 2, 3, 4; `grid` is the 9 once each; 9 star names; `annual` gives 3 in 2024 and 1 in 2026; the months' `order` is 12 distinct branches, `groups` cover the 12 branches once each with `first` in 1 to 9; **the first-month rule equals the library on the 4,824 dates of 3.9 (a test over a sample of 200)** |
| `periods.yaml` | `rows` are 9 consecutive blocks of `years` years from `first_year`; the number of a Li Chun year computed by the formula equals the row; 1863 gives 9 and 2044 gives 1 (the cycle) |
| `killings.yaml` | 12 branches, unique, each with a mountain of `mountains.yaml` equal to its own id; **the Tai Sui of a branch is the mountain of the same id and its palace is the mountain's palace**; 4 triads that partition the 12 branches (each branch once); each triad's three positions are the branch opposite its cardinal branch (zi, wu, yu, mao) and the branch on each side, in the order jie-sha, zai-sha, sui-sha; the 12 positions of the Three Killings of the four triads cover each branch exactly once; the triad of a branch is the one that lists it |
| `schools.yaml` | `default` exists; each named table exists; `conventions.year_boundary` is `lichun` or `lunar_new_year` |
| the pack as a whole | no value of any table contains a character of the library's luck lists or a P2 word; no id or name carries a grouping of the eight mansion names |
| hostile input | a reserved key; an oversized table (200,000 values or 60 entries a map); an id that is not `^[a-z][a-z0-9-]{0,39}$`; a missing table; a school naming a missing table; a mountain whose palace does not exist; spans that overlap or leave a gap; a mansion row that is not a permutation; a Kua number twice |

**Checked here, on the YAML exactly as written in this file** (`check_yaml.py` in the scratch directory): all seven blocks parse; the results are in section 7.8.

## 7. Golden fixtures (every vector is computed, never a published value, except where a source is named)
Every fixture below is labelled **computed, not a published value**, except the worked Kua values and the equal-to-published flying-star charts, which say where they come from. Tolerances: none needed (integers and one-decimal degrees).

### 7.1 Kua: the formula and the 5 rule
| Birth year (the year the boundary gives) | Sex | Raw | Number | Source |
|---|---|---|---|---|
| 1981 | male | 1 | 1 | published worked value, [S2] (blog) |
| 2000 | male | 9 | 9 | published, [S2] |
| 1973 | female | 6 | 6 | published, [S2] |
| 2005 | male | 4 | 4 | published, [S3] (a news article about 2005: boys 巽) |
| 2005 | female | 2 | 2 | published, [S3] (girls 坤) |
| 1976 | male | 6 | 6 | published, [S8] (blog) |
| 1982 | female | 6 | 6 | published, [S8] |
| 1995 | male | 5 | **2** (converted) | computed (3 sources state the rule) |
| 1990 | female | 5 | **8** (converted) | computed |
Steps for 1995 male: `to19(11 - 1995) = to19(-1984) = ((-1985 mod 9) + 9) mod 9 + 1`; `1995 mod 9 = 6` (1+9+9+5 = 24, 2+4 = 6), so `11 - 6 = 5`; raw 5; the pack's row gives 2.

### 7.2 Kua: the boundary and the instant (the instant is read on a UTC+8 clock)
| Birth (an RFC 3339 instant) | `lichun` year, Kua (a man) | `lunar_new_year` year, Kua (a man) | Note |
|---|---|---|---|
| 2024-02-04T12:00:00+08:00 | 2023, **4** | 2023, 4 | before the instant 16:27:07 |
| 2024-02-04T17:00:00+08:00 | 2024, **3** | 2023, **4** | the instant has passed; the lunar new year is 2024-02-10 |
| 2024-02-09T12:00:00+08:00 | 2024, 3 | 2023, 4 | |
| 2024-02-10T12:00:00+08:00 | 2024, 3 | 2024, 3 | |
| 2000-02-04T10:00:00+08:00 | 1999 | 1999 | 立春 2000 is 20:40:24 |
| 2000-02-04T21:00:00+08:00 | 2000 | 1999 | |
| 2024-02-04T09:00:00Z (17:00 UTC+8) | 2024, 3 | | a zone is converted |
| 2024-02-04T08:00:00Z (16:00 UTC+8) | 2023, 4 | | |
| 2024-02-04T03:00:00-05:00 (16:00 UTC+8, New York) | 2023, 4 | | the civil date is 2024-02-04 and the instant is before 立春 |
| 2024-02-04, `time_known: date_only` | **unavailable, `birth_time_unknown`** | 2023, 4 | the 立春 day; the two candidate years give 4 and 3 |
| 2024-02-03, `time_known: date_only` | 2023, 4 | 2023, 4 | not the 立春 day |
All computed (`kua.mjs`), not published. Kua 4 is the trigram 巽 in the east group; its row of `mansions.yaml` gives fu-wei SE, sheng-qi N, tian-yi S, yan-nian E, huo-hai NW, jue-ming NE, wu-gui SW, liu-sha W.

### 7.3 Flying stars: three charts proposed for the tests, equal to published charts, recomputed
The grids are written as the chart is drawn (South at the top): rows SE S SW / E centre W / NE N NW. The first number of each triple in a published chart is the mountain star and the last the water star (the small digits); the base star is the large digit. Each chart below is the result of **my own arithmetic** (3.6) and **equals the chart published in [WB] for the same period and mountains**; it is **recomputed, not copied** (owner question 1). All six listed in `fx.mjs` equal the published chart; three are proposed for the tests.
| # | Period, facing, sitting | Base | Mountain plate | Water plate |
|---|---|---|---|---|
| FS-1 | P9, facing 75 degrees (甲), sitting 庚 (published heading W1-E1) | 8 4 6 / 7 9 2 / 3 5 1 | centre 2, reverse: 3 7 5 / 4 2 9 / 8 6 1 | centre 7, forward: 6 2 4 / 5 7 9 / 1 3 8 |
| FS-2 | P9, facing 180 degrees (午), sitting 子 (N2-S2): the star 5 in the centre | 8 4 6 / 7 9 2 / 3 5 1 | centre 5, **reverse**: 6 1 8 / 7 5 3 / 2 9 4 | centre 4, forward: 3 8 1 / 2 4 6 / 7 9 5 |
| FS-3 | P8, facing 45 degrees (艮), sitting 坤 (SW2-NE2): the star 5 in a period 8 chart | 7 3 5 / 6 8 1 / 2 4 9 | centre 5, **forward**: 4 9 2 / 3 5 7 / 8 1 6 | centre 2, forward: 1 6 8 / 9 2 4 / 5 7 3 |
Also computed and equal to the published chart (for the build to add if it wants more): P9 facing 120 (辰), sitting 戌: mountain centre 1 forward 9 5 7 / 8 1 3 / 4 6 2, water centre 8 reverse 9 4 2 / 1 8 6 / 5 3 7; P5 facing 90 (卯), sitting 酉: mountain centre 7 reverse 8 3 1 / 9 7 5 / 4 2 6, water centre 3 reverse 4 8 6 / 5 3 1 / 9 7 2; P1 facing 270 (酉), sitting 卯: mountain centre 8 forward 7 3 5 / 6 8 1 / 2 4 9, water centre 3 reverse 4 8 6 / 5 3 1 / 9 7 2.
**The whole comparison, run once and recorded here (not in CI):** my arithmetic against the [WB] charts: **216 of 216 charts, 432 of 432 plates** (3.6). The pages read, all on 2026-11-26: `https://en.wikibooks.org/w/index.php?title=Feng_Shui/Flying_Star_Feng_Shui/Period_N&action=raw` for N = 1 to 7 (read by me; scratch copies `mm7-wb2/period1.wiki` to `period7.wiki`), the same for N = 8 and 9 (read by the collector; `mm7-evidence/wb/period8.wiki`, `period9.wiki`) and the index `https://en.wikibooks.org/w/index.php?title=Feng_Shui/Flying_Star_Feng_Shui&action=raw` (`mm7-wb2/index.wiki`). The book prints no replacement-star chart.
**Structural tests that need no published chart (CI):** for every period and every sitting mountain (216 pairs): the mountain plate's centre equals the base star of the sitting palace; the water plate's centre equals the base star of the facing palace; each of the three plates is a valid forward or reverse flight; the star 5 never enters in period 5; the three statements of the star 5 rule agree.

### 7.4 The facing to a mountain, with the boundary rule
`facing 0` is 子 (352.5 to 7.5); `7.4999` is 子; `7.5` is 癸 (start-inclusive); `352.4999` is 壬; `352.5` is 子; `359.9999` is 子; `82.5` is 卯; `97.4999` is 卯; `97.5` is 乙; `180` is 午; `337.5` and `345` are 壬 (computed, `stars.mjs`). The sitting mountain of a facing of 90 (卯, east) is 酉; of 165 (丙) is 壬. 360 is refused (section 8).

### 7.5 Periods
| Input | Result | Note |
|---|---|---|
| Li Chun year 1863, 1864, 1883, 1884 | 9, 1, 1, 2 | the cycle before the first period |
| 1983, 1984, 2003, 2004, 2023, 2024, 2043, 2044 | 6, 7, 7, 8, 8, 9, 9, 1 | [MIT] README and the Wikibooks book agree on 2004 and 2024 |
| 2024-02-04T16:26:00+08:00, 2024-02-04T16:28:00+08:00 | 8, 9 | one minute either side of the library's instant (an astronomical computation gives 16:26:49, so a test closer than a minute is not stable) |
| 2044-02-04T12:43:00+08:00, 2044-02-04T12:46:00+08:00 | 9, 1 | the end of period 9 |
| 2005-06-15, `date_only` | 8 | |
| 2024-01-15, `date_only` | 8 | the Li Chun year is 2023 |
| 2024-02-04, `date_only` | **unavailable, `birth_time_unknown`** | a 立春 day on which period 8 turns into 9 |
| 2023-02-04, `date_only` | 8 | a 立春 day, but both candidate years are in period 8: computed without a time |
All computed (`stars.mjs`, `lichun.mjs`), not published values.

### 7.6 Annual stars, the Five Yellow, Tai Sui and the Three Killings (target as a year, computed)
| Year | Centre star | Annual plate (rows SE S SW / E C W / NE N NW) | Star 5 in | Tai Sui (mountain, palace) | Three Killings (jie-sha, zai-sha, sui-sha) |
|---|---|---|---|---|---|
| 2024 (辰) | 3 | 2 7 9 / 1 3 5 / 6 8 4 | W | chen, SE | si, wu, wei |
| 2025 (巳) | 2 | 1 6 8 / 9 2 4 / 5 7 3 | NE | si, SE | yin, mao, chen |
| 2026 (午) | 1 | 9 5 7 / 8 1 3 / 4 6 2 | S | wu, S | hai, zi, chou |
| 2027 (未) | 9 | 8 4 6 / 7 9 2 / 3 5 1 | N | wei, SW | shen, yu, xu |
A year with a date: 2024-03-04 is the 寅 month (the first) of a 辰 year: the first-month star of the group of 辰 is 5, so the month's centre star is 5; 2024-03-05 is the 卯 month (节 date 2024-03-05 at 00:00): centre star 4 (the library gives 5 and 4 for those two dates, `m.mjs`). The 2026 annual plate is the one [MIT]'s README names ("2026 is 1 in the centre"); every other row is computed, not published.

### 7.7 A whole property chart (the render below uses it)
A property entity with `facing_degrees: 165` and `period: 9`, and an entity with no typed period and `birth.datetime` `2005-06-15` (period 8). For `facing 165`: mountain 丙 (157.5 to 172.5, palace S, position 1, yang), sitting 壬 (palace N, position 1, yang). Period 9 base plate 8 4 6 / 7 9 2 / 3 5 1: the mountain star is the base star of N (5) and the water star is the base star of S (4). The mountain star 5 takes the position-1 mountain of the palace numbered 9 (丙, yang): **forward**; the water star 4 takes the position-1 mountain of the palace numbered 4 (辰, yin): **reverse**. Results (computed by `stars.mjs` and by `check_yaml.py`; no published value): **period 9, typed**: base 8 4 6 / 7 9 2 / 3 5 1; mountain plate, centre 5, forward: 4 9 2 / 3 5 7 / 8 1 6; water plate, centre 4, reverse: 5 9 7 / 6 4 2 / 1 8 3. **Period 8, from the date 2005-06-15** (the same facing): base 7 3 5 / 6 8 1 / 2 4 9; mountain plate, centre 4, reverse (position 1 of the palace numbered 4 is 辰, yin): 5 9 7 / 6 4 2 / 1 8 3; water plate, centre 3, forward: 2 7 9 / 1 3 5 / 6 8 4. The grids are written South at the top: rows SE S SW / E centre W / NE N NW.

### 7.8 Results of `check_yaml.py` on the YAML of section 6 as written
`check_yaml.py` parses the seven fenced blocks of section 6 **as written in this file**, runs the checks of 6.8 and recomputes the fixtures of 7.1, 7.3, 7.5, 7.6 and 7.7 from the **parsed tables** (not from my earlier scripts). **66 checks pass, 0 fail** (2026-11-26): all seven blocks parse; no character of the library's luck lists, no character that the Chinese P2 lint rejects (U+4F1A and its traditional form among them) and no English P2 word occurs in any name, description or source; the eight trigrams, eight names, two groups and eight rows are as 6.8 says, and **the line-change rule holds for every name** (8 of 8 patterns equal); each row is a permutation and each column holds each direction once; the 24 spans tile the circle once at 15 degrees, three mountains in each of the eight palaces, **the polarity pattern holds for all eight palaces and the polarity of every character equals the published table**, and the opposite mountain is in the opposite palace at the same position; the flight order is the centre then 6, 7, 8, 9, 1, 2, 3, 4; the nine periods are consecutive blocks of 20 and the formula gives the rows and the cycle; the twelve branches carry their own mountains, the four triads partition the branches and **each gives the three positions around the branch opposite its cardinal branch**; the schools name existing tables; the three proposed fixtures FS-1 to FS-3 of 7.3 are **reproduced from the parsed tables**, and so are **all 216 published charts of the nine Wikibooks pages** (216 of 216, a second run of the comparison of 3.6 that reads the pack's tables instead of my script's constants); the four annual rows of 7.6, the Kua rows of 7.1 and the year and period values of 7.2 and 7.5 agree with the tables. The wiki pages are scratch copies read as text.

## 8. The `property` facts (MM.7.1)
**What the contract says (5.7):** `property: { facing_degrees?: number, period?: 1..9 }`, only on `type: property`; `facing_degrees` in `[0, 360)` as measured; `FACING_INVALID` and `PERIOD_INVALID` at save; `ProviderInput` gains `property?`; it leaves only inside the Feng Shui payload, through the chart gate. This section is that design, checked against the code on 2026-11-26 (commit `b575677`), and the checklist of every place the field must reach. Line numbers drift in a shared tree: read each file again right before editing it.

### 8.1 The shape and the rules
- **Stored:** a nullable `json()` column `property` on `entities` (`apps/server/src/db/schema.ts:547-581`, the table that holds `birth` and `birth_lunar`), through a Drizzle migration under the lock (AGENT-RULES; the latest migration today is `0015_mu_oauth.sql`; take the next free number at the moment you generate it, since R-3c's `spellings` column may come first). Column kinds are the existing ones only; `corepack pnpm portability` stays green with no baseline entry.
- **Core Zod** (`packages/core/src/domain/entity.ts`): `EntityProperty = z.strictObject({ facing_degrees: z.number().finite() with a refinement (0 up to but not including 360, code FACING_INVALID, the pattern of PSEUDONYM_TOO_SHORT), period: z.number().int() with a refinement (1 to 9, code PERIOD_INVALID) })`, both optional; `Entity.property: EntityProperty.nullable().optional()`; `entityFields.property: EntityProperty.nullable()`; `CreateEntity.property` defaults to `null`; `PatchEntity` takes it as the other fields (strict, partial). **`property` on a type other than `property` is refused** with `PROPERTY_NOT_ALLOWED` (new, 422, `errors.ts:101` pattern of `CLIENT_REQUIRED`), on create, on patch, on import and on transfer; a patch that changes `type` away from `property` while `property` is stored is refused the same way, unless the same patch sends `property: null`. 360 is refused (`FACING_INVALID`); the form's hint says "0 up to but not including 360".
- **Not a name, not a place:** the two values are numbers and a facing alone does not locate a building, so the field needs **no redactor term** and **no place gate**. It is birth-like data: it leaves only inside the Feng Shui payload through the chart gate (5.5). **The bundle's entity block (`llm/bundle.ts`) and the MCP entity reads (`mcp/tools-entities.ts:111`, which lists `gender` and `birth` by name) must not carry `property`**; a test asserts it (owner question 14).
- **Not indexed by search, not logged.**

### 8.2 Checklist of the places (each is a task of the build; the contract's 5.7 list is extended where marked +)
1. **core:** `domain/entity.ts` `entityFields` (`:158-176`), `Entity` (`:67-87`), `CreateEntity` (`:179`), `PatchEntity` (`:194`); `api/views/entities.ts:41-53` `EntityView` (a `z.object` that **strips**: a field missing here vanishes from every response); `errors.ts` (`PROPERTY_NOT_ALLOWED`, `FACING_INVALID`, `PERIOD_INVALID` if they are `AppError` codes) and the route error lists in `api/routes.ts` (the `CLIENT_REQUIRED` rows, `:736`); `providers/types.ts:11-21` `ProviderInput` (+ `property`, and **+ `entity_type`** for the typed state of 9.1); `providers/chart.ts` (`ChartErrorCode`, `CHART_NEEDS`, `chartApplicability`).
2. **server:** `db/schema.ts` column and migration; `entities/store.ts:395-480` (`createEntity`, `patchEntity`) and the row mapping `:180` (the `EntityRow` to `EntityView`); `entities/page.ts` (`ensureEntitySnapshots`); **+** `context/charts.ts:66-69` `ChartSubject` gains `property` and `type` (the `entity_type` of `ProviderInput`) as required keys, so the compiler lists every place that builds a subject by hand: `context/charts.ts:205` (`applicable`), `:257-262` (`inputFor`), `context/charts-timing.ts:48`, **`mirror/import.ts:531`** (the recompute check of a carried snapshot: **without `property` a carried feng-shui snapshot never equals a recomputation and is dropped on import**), and the copy, export and MCP sites (`charts-copy.ts`, `charts-export.ts`, `mcp/tools-entities.ts` `get_entity_chart`). **+** The snapshot input hash and the reuse check (`charts.ts:278,314-318`) go through the provider's `cacheKey`, so **`cacheKey` must include `property` (facing and period)**: otherwise editing the facing would serve a stale chart.
3. **mirror:** `mirror/entity-file.ts:38-72` `entityFront` (an explicit list: **an unlisted field is dropped on export**; put `property` after `birth`), `parseEntityFile` (`:155-204`, the front is read by `Entity`), `mirror/import.ts:564-565` (strict `Entity`: **an unknown key is refused on import, so an older build cannot read a newer mirror**: say so in the ADR) and `writeEntities` (`:609-633`, the row mapping that holds `gender: e.gender ?? null`). The backup and the per-entity export use `entityFront`.
4. **entity transfer:** `entities/transfer/zip-read.ts:247-345` (the strict `Entity` parse; `readEntity` maps `front` to `TransferEntity`: add `property`), `plan.ts:76,193,474` (the entity state and the plan), `commit.ts:110-130` (create), `:155-170` (patch) and `:227-230` (the snapshot recompute for a created or merged entry: **add `property`**), `merge.ts:33,57,132-150` (**the scalar rule with its own diff key `property`** and a `sameProperty` comparison, as `sameBirth`; a missing value on either side never overrides). A brought entry carries the field (the whole mirror file, `export.ts:341-360` `wholeFile`). **A placeholder stub never carries it:** the stub is written from `{ schema, id, type, name }` only (`export.ts:372-376`) and read through `NameFields` (`zip-read.ts:214-221`, a `pick`). **Extend the transfer LEAK TEST** (`entities/transfer/export.test.ts`): a facing such as `123.456` and a period of an entry that became a placeholder appear in **no file** of the zip.
5. **purge and scrub:** the entity purge hard-deletes the row (`entities/purge.ts`), so the column goes with it, and `deleteSnapshots` and `clearChartCache` already drop the derived charts; **nothing to add** but a test that a purged entity's row, its snapshots and the WAL pages hold no facing (the pattern of the existing secure-delete test). The scrub of free text (ET-8 in `OPEN-QUESTIONS.md`) has nothing to scrub in two numbers.
6. **redactor:** **no term is added** (the values are numbers, not names). A test asserts that a facing typed into a note is not treated as a name.
7. **web:** `entities/entity.ts` `EntityDraft` (`:287-293`), `entityDraft` (`:300-310`), `entityBody` (`:318-345`); `entities/EntityForm.svelte` (the `PLACED` map `:82-100`, and a section shown **only while the type is `property`**, beside the place where gender sits, `:263-275`): a number input "Facing in degrees (as measured with a compass)" with no default and no step suggestion, and a period select "Period (optional)" with an empty first option, with the errors of `FACING_INVALID` and `PERIOD_INVALID` shown by their codes.
8. **schema sync and the gate:** `schemas/entity.v1.json` is generated from SPEC Appendix A.10 by `corepack pnpm schemas:sync`; E5b adds one property (8.3); until R-7 is applied **and `schemas:sync` is run**, `corepack pnpm schemas:check` (part of `check`) fails for everyone, and `parity.test.ts` (Zod against Ajv) gets new cases.
9. **egress:** every site of contract 5.5 for the Feng Shui text (bundle, prompt variables, entity-page copy, file export, MCP `get_entity_chart`); `property` itself is **not** added to the bundle's entity block, the MCP entity reads, `search` or any log.
10. **ADR:** one for MM.7: the order (7.1 first, because 7.3 needs the facts), the refusal by an older build of a newer mirror, the 360 refusal, the chart-gate-only rule and every deviation from the contract of section 11.

### 8.3 What `schemas/entity.v1.json` changes (E5b, reasoned from `scripts/extract-schemas.mjs` and then run on a copy)
The script rewrites every `schemas/*.json` from the JSON block under each `### A.<n>` heading of SPEC.md and writes them with `JSON.stringify(JSON.parse(block), null, 2)`. E5b adds one key to the `properties` of A.10, before `"stories"`, and nothing else changes in A.10:
```json
"property": {
  "type": ["object", "null"],
  "properties": {
    "facing_degrees": { "type": "number", "minimum": 0, "exclusiveMaximum": 360 },
    "period": { "type": "integer", "minimum": 1, "maximum": 9 }
  },
  "additionalProperties": false
},
```
**Run on a copy** (the cumulative copy of R-6, R-5a and R-7 in a scratch directory, with the script as the working directory's `scripts/` and a copy of `schemas/`): only `schemas/entity.v1.json` differs and the other 12 files are byte-identical; `--check` fails before the sync and passes after it (the result is in the "Validated on a copy" text of R-7). **The "only on a `property` entity" rule is cross-field** (type against object): the schema keeps it simple and the Zod schema is stricter (a case listed as "Zod stricter" in `parity.test.ts`), instead of an `if`/`then` in the normative schema; the same choice as `client` (present only while `is_client`). `exclusiveMaximum` as a number is draft 2020-12.

## 9. The provider: applicability, switch, payload, egress, build notes
### 9.1 Applicability and the typed states
- `requires: ['birth', 'gender', 'property']` is the documentation (E2 adds `'property'`); the real check is code. **One provider, three blocks:** `kua` (a birth date and a gender), `flying_stars` (a facing; a period from `property.period` or the date in `birth`), `annual` (a typed `target`). **The provider is applicable when at least one of `kua` and `flying_stars` can be computed.** An unavailable block is `{ status: 'unavailable', reason }` inside the payload (as the houses of 12.4 are), with the reason of the code that would have been thrown: `birth_missing`, `gender_missing`, `gender_unsupported`, `birth_time_unknown`, `facing_missing`, `period_missing`, `date_out_of_range`, and for `annual` the existing `target_required`.
- **When neither `kua` nor `flying_stars` can be computed the chart is `not_computable`** with the code of the entity's own missing input: a `property` entity gets `FACING_REQUIRED`, any other type `GENDER_REQUIRED` (or `BIRTH_REQUIRED` when it has a gender and no birth). **This needs the entity type**, which `ProviderInput` and `ChartSubject` do not carry today: both gain `entity_type` (additive; contract correction 5). The alternative, to read "a `property` object is present", gives a property that has nothing typed the wrong fix ("add a gender").
- **`CHART_NEEDS` cannot express this** (`providers/chart.ts:109`: one row of time, gender and place). Proposed: a row `'feng-shui': { time: 'none', gender: false, place: 'none' }` (a new `'none'` for time) **plus** a per-id check `FENG_SHUI_CHECK(input, opts): ChartCheck` that `chartApplicability` calls for this id: it returns ok when one block is computable and otherwise the code above. The three built-in rows and the four MM rows are untouched.
- **Codes.** Existing: `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`, `TARGET_REQUIRED`. **From the contract:** `FACING_REQUIRED` (provider). **New beyond the contract:** `PERIOD_REQUIRED` (the provider: no typed period and no birth; `REASON` row `period_missing`) and, at save, `PROPERTY_NOT_ALLOWED`. **Reuse was considered:** `BIRTH_REQUIRED` for a missing period would say "the entity needs its birth data", which is not the fix ("type a period or the date the property began"); a generic `OPTION_INVALID` for the wrong-type save says nothing about the type. Each new code needs a `ChartErrorCode` row, a `REASON` row, a web reason string in en and zh-CN and a typed-state test (owner question 12).
- A chart that cannot be computed is a typed state, never a guess. An `approximate` time is computed and flagged (`approximate_time`), as in 12.4.

### 9.2 The switch and the settings (contract 5.3; ADR-0119 decisions 1 and 9, ADR-0120 decision 7)
Group `charts.feng_shui` `{ enabled?: boolean | null, year_boundary?: 'lichun' | 'lunar_new_year', target?: string, school?: string }`; unset is **off**. The group is added to the one constant that MM.3a built (`CHART_SETTING_GROUPS`), so `explicitChartKeys`, `mergeCharts`, `chartsView` and the web `ChartsForm.svelte` derive their lists from it; `SWITCH_GROUP` gets the row `'feng-shui': 'feng_shui'`. **Copied from `mm-6-status.md` section 8.2** and applied here: only `school` is checked against the pack at save (`CHART_SCHOOL_UNKNOWN`); **`gender_other_as` is not a key of this group**: it is the shared setting of the ziwei group (`domain/settings.ts:55`) that `chartOptionsFor('bazi')` already reads (`context/chart-options.ts:58`); `chartOptionsFor('feng-shui')` reads it the same way, so the person sets it once and the Kua of a gender `other` follows it (otherwise `GENDER_UNSUPPORTED`, section 9.1). `year_boundary` is a closed enum and `target` a pattern (`YYYY` or `YYYY-MM-DD`, a real date) that the request schema refuses; the person types `target` and **there is no default** (the field is empty until typed; an empty field is `null`, which clears). While the switch is off: no state, no tab, no snapshot read, no bundle text, no variable, no MCP output, no export, no `derived_charts` in the mirror (a stored snapshot is filtered at read, ADR-0119). The prompt prefix is `feng_shui` (underscores are accepted: `template.ts` `SEGMENT`). The options are shown only while the switch is on; the hint is "While it is off, nothing changes".

### 9.3 Payload (keys in this order; the proposal that R-7 words) and the render
`kua`, `flying_stars`, `annual`, `library` (`{ 'lunar-typescript': '1.8.6' }`), `options` (`year_boundary`, `target`, `school`, and the pack choice), `pack` (`{ id@version, hash, school }`) and `labels` (the names by pack key that the payload uses, so a stored payload renders without the pack; a label is a name and never a meaning: ADR-0119 decision 4).
- `kua`: `{ status, year, year_boundary, raw, number, converted, trigram, group, mansions }` with `mansions` the eight `{ id, direction }` in the order N, NE, E, SE, S, SW, W, NW; or `{ status: 'unavailable', reason }`.
- `flying_stars`: `{ status, facing: { degrees, mountain, palace, reading: 'compass' }, sitting: { mountain, palace }, period: { number, source: 'typed' | 'date' }, mountain_plate: { centre, direction }, water_plate: { centre, direction }, palaces }` with `palaces` the nine `{ palace, base, mountain, water }` in the drawing order SE, S, SW, E, centre, W, NE, N, NW.
- `annual` (only when `target` is set): `{ status, target, year, centre_star, palaces (nine { palace, star }), star_5_palace, tai_sui: { branch, mountain, palace }, three_killings: [three { id, branch, mountain, palace }], month? }`, with `month` (`{ index, branch, centre_star, palaces }`) only when the target is a date; or `{ status: 'unavailable', reason: 'target_required' }`.
- **Render:** Markdown with one section for each of `kua`, `flying_stars` and `annual`, ending with the 12.1 footer, `Computed by feng-shui v1. This is a calculation, not an interpretation.` The facing line says **"Facing as measured with a compass; no correction for magnetic declination is applied."**; the target line says **"Years and months turn at 00:00 of the 立春 and 節 dates."**. Prompt variables: `{{feng_shui.kua}}`, `{{feng_shui.flying_stars}}`, `{{feng_shui.annual}}` and `{{feng_shui.footer}}`.
- **Redaction trap (found here, the finding of `mm-6-status.md` 8.5):** the redactor's phone pattern (`redaction/patterns.ts:14`) turns **a row of digits with spaces** (`8 4 6 7 9 2 3 5 1`), **a span such as `157.5-172.5`**, **`1864 2044`** and a date followed by a time (`2024-02-04 16:27`) into `[phone]`, and leaves `| 3 | 7 | 5 |`, a date alone (`2005-06-15`), the `T` form of an instant and `165.0` alone (run here). So **every palace and every number goes in its own table cell**, a span in two cells (`from`, `to`), an instant in the `T` form, and a test renders under `pseudonymize` with `keep_birth_data` and expects **no `[phone]`**.
- **Egress (contract 5.5):** every part is birth data or derived from a typed property and passes `chartsMayLeave` (profile `none`, or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`) at the bundle `charts` section, the prompt variables, the entity-page copy, the file export and MCP `get_entity_chart`. **There is no place gate**: no part reads `birth.location`. The facing alone does not locate a building; `property` is not in the bundle's entity block (8.2). A gate matrix test covers the five sites and every profile; a copy writes an `ExportRecord` with `chart_ref: { kind: 'entity_chart', providers: ['feng-shui'] }` and no `view`. The Feng Shui text must never be added to the ungated `texts(charts, ['lunar','moon'])` list.

### 9.4 Build notes and traps
- **Registration:** `feng-shui` goes in `CHART_PROVIDER_IDS` after the ids that exist when it is built (`hebrew` today; after `human-design` and `vedic` if those are built first), then every list of contract 5.2 and of ADR-0119 and ADR-0120 (core registry, `CHART_NEEDS`, settings, pack parser and `check-other.ts`/`context.ts`, `BUILTIN_PACK_ID`; server `CHART_VARIABLES` and the variable group `feng_shui`, `chartText`, `chart-options.ts`, `chart-packs.ts`, `chart-choices.ts`, the bundle, MCP, mirror; web `FengShuiChart.svelte`, `payload.ts`, `CHART_TAB`, `language.ts`, `fixes.ts`, `EXPORT_KINDS['feng-shui'] = []`, the Charts form row, the Composer variables). The registration guards of MM.0 fail until each is done. Tests that gain a row by design: `snapshot.test.ts`, `packs.test.ts` (pack folders +1), `enabled-charts.test.ts`, `export.test.ts`, `parity.test.ts`.
- **No picture:** a tab of tables (`StackedRows`, `PositionsTable`, `CountsTable`), copy as text, no print view, no luopan picture (not built).
- **The library:** `LIB_VERSIONS` already lists `lunar-typescript`; the year of a UTC+8 clock reading reuses `chinaWall` and `calendar()` (`bazi.ts`) so a date the library cannot read is `DATE_OUT_OF_RANGE`; nothing from `NineStar` is imported (3.13).
- **Docker:** a new built-in pack folder: rebuild the image on OrbStack, boot it read-only, run the chart smokes and a new `docker-feng-shui-smoke.mjs` (FS-2 and the Kua 4 row).
- **Not built:** structure names with good or bad text, a magnetic declination correction, the replacement star, a luopan picture, 歲破 and the other year-star positions.

## 10. The wording (P2)
**What the render shows** (names, ids and numbers; no sentence about a meaning): a heading with the system and the version; **Kua**: "Year read: <year> (立春)", "Kua number: 4" (with "from 5" when converted), the trigram name, the group name, and a table of the eight names in compass order with the direction in its own cell; **Flying stars**: "Facing: 165.0 degrees, mountain Bing (丙), as measured with a compass; no correction for magnetic declination is applied", "Sitting: Ren (壬)", "Period: 9 (typed)" or "Period: 8 (from the date)", then three tables ("Base", "Mountain", "Water") of nine cells each in the drawing order, and the two centres with "forward" or "reverse"; **Annual**: the year, the centre star, a table of nine cells, "Star 5 in the palace: S", the Tai Sui's mountain and palace, the three positions (each a name, a mountain and a palace) and, for a date, the month and its plate; and the footer. Names are shown as names with no added sentence (plan Q23).
**Strings the product refuses to carry, in this version and any later one:** any meaning, effect or advice for a direction, a mansion, a star, a palace, a period, a mountain or a year; any class of the eight mansion names or the nine stars; any score, verdict, "compatible", forecast or remedy; the library's luck fields; "structure" names with good or bad text.
**Strings that need a native reader** (to be added to `docs/WORDING-REVIEW.md` as "MM.7" when built; that file is **not** edited here; the Chinese lint rejects the character U+4F1A in catalog strings, so none is used):
| String (en) | Where | Concern |
|---|---|---|
| "Feng Shui" (tab and settings label); zh 风水 and 風水 | tab, Settings, copy | the system's name as a plain label |
| "Kua number", "Year read", "East group", "West group", "Eight mansions" | render, tab | zh 命卦, 东四命 and 西四命 (in the pack), 八宅; headings are plain words |
| The eight names (Sheng Qi, Tian Yi, Yan Nian, Fu Wei, Huo Hai, Wu Gui, Liu Sha, Jue Ming) | tab | **value-laden names (plan Q23, owner question 5)**: shown as pinyin with the Chinese, no gloss; a native reader decides the zh-CN and zh-TW forms (生气 and 生氣, 祸害 and 禍害, 绝命 and 絕命, 天医 and 天醫) |
| "Facing", "Sitting", "Period", "Base", "Mountain", "Water", "forward", "reverse", "Compass reading" | tab | zh 向, 坐, 运, 地盘 or 基盘, 山, 水 (or 向星), 顺飞 and 逆飞; the native reader chooses the plate names so they do not suggest a reading |
| "Facing as measured with a compass; no correction for magnetic declination is applied" | render | zh |
| "Years and months turn at 00:00 of the 立春 and 節 dates" | render | zh |
| "Tai Sui", "Three Killings", "Jie Sha", "Zai Sha", "Sui Sha", "Star 5 in the palace" (and the name "Five Yellow") | tab | **value-laden names (owner question 6)**; zh 太岁 and 太歲, 三煞, 劫煞, 灾煞 and 災煞, 岁煞 and 歲煞, 五黄 and 五黃 |
| The nine star names ("1 White" to "9 Purple", 一白 to 九紫) | tab | plain names by number and colour |
| School names "Common" and "Kua year from the lunar new year" | Settings | zh |
| The fix texts: "Add a gender: the Kua number needs it"; "Add the facing of the property"; "Type the period or the date the property began"; "Add a time of birth: this date is the day the year changes" | Settings, tab | zh; the last is the 立春 day state |
| The Settings fields "Year read from", "Annual stars for (a year or a date)" and the hint "While it is off, nothing changes" | Charts form | zh; no default is shown in the field |
| The entity form: "Facing in degrees (as measured with a compass)", "Period (optional)" | entity form | zh 朝向 or 坐向, 度, 元运 |

## 11. Contract corrections (proposed text; the contract is an agent-owned file and is not edited here)
`docs/handoffs/mm-contracts.md` section 6.8 and 5.2 to 5.7:
1. **6.8, the period.** Old: "`period` from `property.period` or else from the date in `birth.datetime` (which date counts, completion or move-in, is a school)." New: "`period` from `property.period` or else from the 立春 year of `birth.datetime`, the date the person typed (plan 5.3: `birth.source` names it, completion or move-in); which date counts is the person's choice at entry and **not a school**."
2. **6.8, the replacement star.** Old: "The replacement-star rule is a school (`standard`, `ti-gua`)." New: "The replacement-star rule is **not built**: no table was found in any readable source (`mm-7-status.md` 3.11); the chart is the original chart. A `ti-gua` school needs its own evidence step."
3. **6.8, the time stars.** Old: "Annual and monthly stars and the 太岁 position come straight from `lunar-typescript` (`getYearNineStar`, `getMonthNineStar`, `getYearPositionTaiSui`); the three killings are a small table". New: "The annual star is arithmetic from the 立春 year (`mm-7-status.md` 3.9: equal to `getYearNineStar` for 1000 to 3000), the monthly star a three-row table (equal to `getMonthNineStar` on 4,824 dates), the 太岁 position and the three killings a small table from 欽定協紀辨方書 (the library's trigram table is wrong for 戌 and 亥). `lunar-typescript` supplies the 立春 and 節 instants and the year and month pillars; **`NineStar` and `NineStarUtil` are never imported** (their luck lists are not exposed)."
4. **6.8, the date the annual stars read.** Old: "The year is a date **the person names** (no default)." New: "The year is a `target` the person types (a year or a date), a Settings option `charts.feng_shui.target` with no default; the block is absent until it is typed (owner question 10 of `mm-7-status.md`)."
5. **6.8 and 5.4, applicability.** Old: "One provider, two sections: `kua` (needs gender) and `flying_stars` (needs `property`). An entity with neither is `not_computable`." New: "One provider, three blocks: `kua` (a birth date and a gender), `flying_stars` (a facing; a period typed or from the date in `birth`) and `annual` (a typed target). It is applicable when `kua` or `flying_stars` can be computed; otherwise `not_computable` with `FACING_REQUIRED` for a `property` entity and `GENDER_REQUIRED` or `BIRTH_REQUIRED` for another type. `CHART_NEEDS` gets a time value `'none'` and `chartApplicability` a per-id check for this provider; `ProviderInput` and `ChartSubject` gain `entity_type` and `property`; `gender_other_as` is read from the shared ziwei-group setting, as 八字 does (`chart-options.ts:58`)." Also in 6.8: "`time: 'date'`" becomes "the date of the birth; the time of day only on the 立春 day".
6. **6.8 and 5.7, the codes.** Add `PERIOD_REQUIRED` (provider) and `PROPERTY_NOT_ALLOWED` (save) to the list "`FACING_INVALID` and `PERIOD_INVALID` at save; `FACING_REQUIRED` from the provider".
7. **5.7, the checklist of `property`.** Add to the "touches" list: `context/charts.ts` `ChartSubject` (and every place that builds one: `mirror/import.ts:531`, `charts-timing.ts:48`), the provider's `cacheKey`, the transfer merge rule (`merge.ts`, `plan.ts`, `commit.ts:227-230`), the leak test for a placeholder, the test that the bundle entity block and the MCP entity reads do not carry `property`, and the `parity.test.ts` cases.
8. **6.8, `year_boundary`.** Old: "(立春 or 正月初一, as 紫微 has; the default is whatever the evidence step cites as the common convention)". New: "values `lichun` (the default: five read Kua pages) and `lunar_new_year` (one page); `lichun` reads the instant, and a birth on the 立春 day with no time of day is a typed state `birth_time_unknown`."
`docs/ideas/more-methods.md` plan 6.7 was read for scope and no correction to it is proposed.

## 12. Owner questions (each with a recommended answer)
1. **Fixtures that are checked against CC BY-SA text (section 2.2).** The Wikibooks charts are CC BY-SA 4.0; the project is AGPL-3.0-or-later; CC BY-SA 4.0 to GPLv3 is one-way compatible and AGPLv3 section 13 allows combining with GPLv3 (a licence question for you, not advice). **(a)** fixtures **recomputed by our own arithmetic** and cross-checked once against the charts, with a credit line, nothing copied; **(b)** copy three charts into the tests with the share-alike notice; **(c)** no published cross-check in the repository. **Recommended: (a).**
2. **The Kua formula and the supported years.** F2, `man = to19(11 - Y)`, `woman = to19(Y + 4)`, equal to the common "before and after 2000" statement for 1900 to 2099; F1 and F3 are not schools. **Recommended: F2 only.**
3. **The year boundary.** `year_boundary` takes `lichun` (the exact 立春 instant, the default: five sources) and `lunar_new_year` (one source, a school); a fixed-date rule is not offered; **a birth on the 立春 day with no time is a typed state** (`birth_time_unknown`), never a guess. **Recommended: as drafted.** A third value for the fixed-date practice is possible if you want it.
4. **The rule for a raw 5.** A man 2, a woman 8 (three sources); a woman 2 has one source on a page that disagrees with itself. **Recommended: ship the first only**; the other is one row of data to add if a second source appears.
5. **The names of the eight mansions (plan Q23).** Eight names, four of which the tradition ranks apart from the others by what they mean for a person. **(a)** shown as names only (pinyin and Chinese), in compass order, **no grouping, no gloss, no class**; **(b)** shown by direction only, no names; **(c)** names with the tradition's grouping. **Recommended: (a)**, the contract's default.
6. **Tai Sui, the Three Killings and the Five Yellow.** All are names with a reputation for what they are said to bring. The Tai Sui and the three positions come from a small pack table of 欽定協紀辨方書 (a public-domain Qing text) as **mountains and palaces**, not from the library's trigram (wrong for 戌 and 亥, section 3.10). **(a)** show the three as names with their positions and nothing else (Q23); **(b)** show positions only, without the names, including star 5 as a number in the annual plate; **(c)** do not show them. **Recommended: (a).**
7. **The replacement star (替卦).** No table, verse or threshold was found in any readable source, so a `ti-gua` school **cannot be shipped from this evidence**. **(a)** not built; the chart is the original chart and the render says so; **(b)** a further evidence step on 沈氏玄空學 (an original of 1906 at the latest, public domain; the 2009 edition is not) and 玄空本義 before any build. **Recommended: (a)**, with (b) only if you want the school.
8. **The flight-direction and star-5 rules are FITTED** to 216 published charts of one book and no read text states them. **(a)** ship as the one rule with the source note "fitted"; **(b)** hold the Flying Stars until a text states the rule (`kua` and the annual stars would still ship). **Recommended: (a).** It reproduces every chart, three rival rules fail, and a rule held back would leave the second half of the slice empty on a doubt about wording and not about results.
9. **Periods.** Nine periods of 20 years from the 立春 year 1864, boundaries at the 立春 instant (period 9 is 2024-02-04 16:27 to 2044-02-04 12:44 UTC+8, **not** to 2043); a property on a 立春 day with no time and a turning period is a typed state; **which date counts (completion or move-in) is the person's entry, not a school.** **Recommended: yes.**
10. **STOP (2.3): where the annual date is typed.** The plan did not foresee an interface for it: `?as_of=` defaults to today, which conflicts with "no default". **(a)** a Settings option `charts.feng_shui.target` (a year or a date), empty until typed; the `annual` block is absent until it is; one provider, one snapshot; **(b)** an on-demand panel like Timing (4a): a typed year or date, a Compute button, never stored, bundled, copied or exported, a new route and its own gate matrix; **(c)** the as-of of the page (today). **Recommended: (a)** for the first version (it is the contract's "blocks in the tab" and reuses the Settings machinery); (b) is better for a year that changes often and costs a route.
11. **Annual and monthly stars by arithmetic and a small table, and the nine stars' names.** The library's own nine-star classes carry good-or-bad lists the provider must never expose, so it imports neither class; the annual star is `to19(3 - (Y - 2024))` (equal to the library for 1000 to 3000), the monthly star a three-row table (equal on 4,824 dates). The nine stars are named by number and colour only (一白 to 九紫), not by the 貪狼 series. **Recommended: yes.**
12. **New codes and small interface additions.** `PERIOD_REQUIRED` (provider) and `PROPERTY_NOT_ALLOWED` (save), `entity_type` and `property` on `ProviderInput` and `ChartSubject`, a `'none'` time value and a per-id check in `CHART_NEEDS`. They are additive and listed in section 11; reuse of an existing code would give the wrong fix text. **Recommended: yes.**
13. **The facing and the spans.** The facing is stored and shown **as measured** (a compass reading; no declination model, plan MM-18); 360 is refused (`FACING_INVALID`); a facing on the edge of a mountain belongs to the later one clockwise; the 24 spans come from **one source plus arithmetic** (15 degrees each, 子 centred on 0). **Recommended: yes.** (Idea, not in the draft: show how far the facing is from the edge of its mountain.)
14. **Where `property` may leave.** Only inside the Feng Shui payload, through the chart gate; **not** in the bundle's entity block, MCP entity reads, search or logs; no place gate (no coordinate). **Recommended: yes.**
15. **Supported dates.** 1582-10-15 to 2400-12-31, as Mesoamerican (the Gregorian calendar; the 立春 instants agree with an astronomical computation to within about a minute up to 2100 and three minutes up to 2999). **Recommended: yes.**
16. **A glossary, an (i) button and a Background for this tab; the pack licence.** Names with a meaning belong to a guide pack, which this slice does not draft. **Recommended: none now** (a Background on the arithmetic only may follow if you ask); pack licence `CC0-1.0` (names, numbers and facts of arithmetic), with a credit line for the Wikibooks charts and the sources of 6.
17. **Round R-7 itself** (E2 the `requires` list gains `'property'`, E3 the new SPEC section 12.14, E4 the 12.8 pack-files bullet, **E5a the 5.9 row and E5b Appendix A.10**). The text is drafted on the recommended answers of 1 to 16. **Authorisation sentence:** "Round R-7 of docs/handoffs/mm-spec-proposal.md: E2, E3, E4, E5a, E5b, applied exactly as drafted." The chain is R-6, R-5a, R-7. **Applying E5b needs `corepack pnpm schemas:sync` and a commit of `schemas/entity.v1.json` in the same step**, or `check` goes red for everyone. Do not build before it.

## 13. What was not verified
- **No classical or textbook statement** of the flight-direction rule, the position rule, the star-5 rule, the polarity of each mountain or the degree spans. The Flying Stars rest on one book that I reproduced exactly (216 of 216), not on a second source.
- **The Eight Mansions table** rests on two web pages that agree and on my structural rule (3.4); no classical text (八宅明鏡, 八宅周書) was read; the pairing of the Lo Shu number 3 with 震 has one source.
- **The Kua formula and the 5 rule** rest on popular pages; the year boundary is the common convention of five of six pages.
- **Tai Sui and Three Killings:** from zh.wikisource OCR of 欽定協紀辨方書 (transcription errors are possible: one was found); the 災煞 of 寅午戌 comes from the monthly table; the date of the book (1739) is from a bibliographic record, not a fetched page; no second source gave the Three Killings by year. The authority of 選擇紀要 and 入地眼全書 for the grouping is by age only (the second's author and date are unconfirmed).
- **The third group of the monthly star rule** (first month 2) rests on the library and the pattern; the Qing snippet gives only the first two groups.
- **Accuracy of the 立春 instants** beyond 1582 and outside 1600 to 3000; before 1582 the library counts in the Julian calendar and the comparison was not made. A birth within about a minute of a 立春 instant depends on the source (two paths differ by up to a minute near 2000).
- **The licence statements** of 2.2 are my reading, not a lawyer's; the version of the Wikibooks licence is the site's current one, not read from a page footer.
- **The labelling of the small digits** of the Wikibooks charts as mountain and water stars is by arithmetic (3.7), not by a statement of the source.
- **Not run:** any test of the repository, `corepack pnpm check`, Docker, a browser. Nothing is built. The glossary, the guide and the WORDING-REVIEW entries are not written. `schemas:sync` and `schemas:check` were run only on a copy (the result is in R-7's text).
- **Not read, by the brief:** any commercial astrology SDK or its documentation; `ctext.org` refused automated reads and was not bypassed.

## 14. Licence notes and attribution strings (for `ATTRIBUTION.md` and `docs/ATTRIBUTION-deps.md` when built)
| Source | Licence | Used for |
|---|---|---|
| Wikibooks, "Feng Shui / Flying Star Feng Shui" and its Period 1 to 9 pages | CC BY-SA (the site licence) | numbers checked as text (24 characters and signs, 216 charts, the flight order); **no text, no layout copied**; the fixtures are recomputed (owner question 1) |
| English Wikipedia, "Flying Star Feng Shui", "Bagua", "Lo Shu Square" | CC BY-SA 4.0 | pointers only (the polarity table, the period years, the annual star anchor); nothing copied |
| sunnyportal/xuan-kong-flying-stars | MIT, (c) 2026 | numbers only (the period cycle, the 2026 star, polar fields, sitting angles); its advice text is not used and must not be |
| lunar-typescript 1.8.6 | MIT, (c) 2020 6tail | the 立春 table, the year and month pillars; `NineStar` and `NineStarUtil` are not used |
| astronomy-engine 2.1.19 | MIT | a second path for the 立春 instants (the Sun at 315 degrees) in the evidence step only |
| 欽定協紀辨方書, 選擇紀要, 入地眼全書 (zh.wikisource) | public domain by age (the text pages carry the site's CC BY-SA licence for transcription: not relied on) | the year tables of the Tai Sui and the Three Killings and the grouping of the branches; numbers and names only |
| The popular pages [S1] to [S8] | various, not licensed for reuse | facts only (a formula, the groups, a table of 64 cells); no text copied; **the table was checked by a structural rule** |
**Draft attribution line for the pack's `ATTRIBUTION.md`:** "The Eight Mansions table, the order and polarity of the 24 mountains, the Lo Shu flight order, the 20-year periods and the Tai Sui and Three Killings positions were written from tables on which two or more sources agree (named per table in the pack; the Flying Star charts of the Wikibooks book Feng Shui / Flying Star Feng Shui, CC BY-SA, reproduced by our own arithmetic and not copied; 欽定協紀辨方書 and the Qing texts, public domain). The pack holds names and numbers only; nothing says what any of them means."

## 15. Build (2026-11-26)
Decisions and deviations: `docs/adr/0127-mm7-feng-shui.md`. SPEC 12.14, 12.8, 5.9 and Appendix A.10 (R-7, applied 2026-11-26 with `schemas:sync`, `spec-edit-log.md`) are the text built to. The owner answered all 17 questions as recommended; the annual target is the Settings field `charts.feng_shui.target`.

### What exists
| Area | Where |
|---|---|
| 7.1 the entity field | `property` on an entity of type property: migration 0016, `domain/entity.ts`, the store, mirror, transfer (leak test), the form (commit 3782874) |
| Core | `packages/core/src/providers/{feng-shui.ts, feng-shui-kernel.ts, feng-shui-render.ts, chart-data-feng-shui.ts, feng-shui-test-util.ts}`; registration in `registry.ts`, `chart.ts` (`FENG_SHUI_CHECK`, time `'none'`, `FACING_REQUIRED`, `PERIOD_REQUIRED`), `types.ts` (`entity_type`, `property`, `year_boundary`), `api/views/context.ts`, `packs/*`, `domain/settings.ts` (group `feng_shui`) (commit 191fc3f) |
| Pack | `packages/packs/methods/feng-shui-default/` (mansions, mountains, stars, periods, killings, schools, `ATTRIBUTION.md`); `packages/packs/feng-shui-pack.test.ts` (42 tests); three `source` notes shortened to 600 characters |
| Server | `context/{chart-options,chart-packs,charts}.ts` (`ChartSubject` carries `type` and `property`; `REASON` rows), `packs/chart-choices.ts` (`schools[].conventions.year_boundary`), `mirror/import.ts` and `entities/transfer/commit.ts` (subject), tests `feng-shui-{states,gate,vectors,wiring,switch}.test.ts` (commit 41287ce) |
| Web | `charts/FengShuiChart.svelte` and the chart registrations, `settings/ChartsForm.svelte` (the group before Vedic), the Composer variables, en and zh-CN (zh-TW generated) (commit a5b7327) |
| E2E and Docker | `e2e/tests/mm-feng-shui.spec.ts` (13 tests), `scripts/docker-feng-shui-smoke.mjs`; stale counts in `m61-a11y.spec.ts` (Charts groups 9 to 10, pack list 13 to 14) and `m61-chart-packs.spec.ts` |

### Proof
- Areas: core and packs 4,966 tests; server area 127 files and 2,561 tests; web area 120 of 121 files first, the one guard failure fixed and re-run; `tsc`, Biome, `pnpm guard`, `check-user-scope` green; a 2,412-date parity of the annual and monthly stars with the calendar library; mutation checks (removing the `mirror/import.ts` or `commit.ts` subject fix fails three wiring tests).
- e2e: `mm-feng-shui.spec.ts` 39 of 39 with `--repeat-each=3`; with `m61-a11y` and `m61-chart-packs`, 37 passed and 4 skipped (the existing screenshot walk).
- Docker (OrbStack): `seshatlas:mm7` boots read-only with all capabilities dropped and holds `methods/feng-shui-default` (8 files); `docker-feng-shui-smoke.mjs` OK; the vedic, human-design, hebrew, western-blocks, western-timing, chart-style, guide and mesoamerican smokes pass on the same image.
- Fixtures: the Kua of 1981 and 1973 are published; every other value (plates, annual stars, Tai Sui, Three Killings) is **computed, not a published value**, and each test name says so. The Wikibooks charts are cross-checked, not copied.

### Notes for the owner
- The flight-direction and star-5 rules are fitted to 216 published charts of one book and are labelled "fitted" in the pack. No classical text states them.
- The zh data uses a single `zh` key with Traditional forms for 兌 and 離, so zh-CN shows them in Traditional: for the native reader (`docs/WORDING-REVIEW.md`, "MM.7 Feng Shui").
- The supported dates (1582-10-15 to 2400-12-31) are hardcoded in the web target check (core keeps them private).

### Not run or not done
Firefox, WebKit, a real phone and a screen reader; the whole Chromium suite and `corepack pnpm check` after MM.7 (area runs only); the replacement star, a luopan picture, a glossary, a declination correction (by decision).

