# MM.5d Ashtakavarga and rule-held lines (inside `vedic`): evidence status

Written 2026-11-26 by the Sonnet consolidator of the evidence step, from one Haiku collector's note (A1: the point tables, reductions, pindas, worked examples, the geometry of three named patterns, licences). This file re-ran the collector's table scripts, re-checked what matters in the repositories' text, computed the fixtures on our own Swiss backend, and found one error in the collector's note (section 3.8, section 10). **Read first:** `docs/handoffs/mm-contracts.md` (2.2, 2.3, 3, 5.1 to 5.9, 6.6 "5d"), `docs/handoffs/mm-5a-status.md` and `docs/adr/0126-mm5a-vedic-core.md` (the provider that 5d extends), `docs/adr/0121-mm4b-western-extra-blocks.md` and `docs/adr/0124-mm4b-fixed-stars.md` (the model of blocks inside a provider: options with no default, absent while off, byte-identical output with the blocks off), `docs/handoffs/mm-6-status.md` (the model of this file). Calculation only (P2): nothing here or in the draft pack says what a count, a placement or a sum means for a person. Nothing under `packages/`, `apps/`, `schemas/`, `SPEC.md` or `README.md` was touched, no YAML was added to the repository (the draft pack files are inside this file, section 6) and nothing was committed.

Third-party files that the collectors downloaded (repositories, scans, web pages) are untrusted data. They were read as text (and parsed with `ast.literal_eval`, never imported or run) to check a number, a name or an order; no code or text was copied. The commercial astrology SDK and API products found in search results were not read, opened or cited (plan decision of 2026-11-18, contract 5.6).

Tags: **CONFIRMED (source)** read in the cited text; **COMPUTED (method)** produced by a script here, never a published value; **TEST VECTOR** a value that a repository's test file prints and that comes from a book not read here; **NOT CONFIRMED** a lead only; **OWNER?** a choice that is not clearly the common convention (contract 2.3).
Sources (short ids; read dates 2026-11-26): **[PJ]** PyJHora (AGPL-3.0). **[CH]** vedic-astrology-toolkit (AGPL-3.0-or-later, with a NOTICE that carries attribution terms for reused code; no code is reused). **[DF]** dashaflow (MIT). **[JG]** jyotishganit (MIT). **[BPHS-2]** an English text of Brihat Parashara Hora Shastra, translator not named (Internet Archive item ParasharaHoraSastra; rights unknown). **[BPHS-1]** R. Santhanam, 1984, vol. I (treated as in copyright). **[PVR]** the book by P. V. R. Narasimha Rao whose worked examples [PJ]'s test file transcribes (not read). **[WP]** Wikipedia: there is no English article on Ashtakavarga (four titles gave 404); a pointer only, never counted as a source.
Scratch scripts and collector notes (not in the repository): `/private/tmp/claude-501/-Users-kwongtn-seshatlas/e858a69e-a7b4-48d7-9f74-4f72f791e9d8/scratchpad/mm5d-evidence/A1-ashtakavarga.md` (the collector), `.../scratchpad/a1-work/` (its five scripts, re-run here), `.../scratchpad/mm5d-run/` (this step: `tables.py`, `fx.py`, `rules.py`, `pinda6.py`, `p1.ts`, `p2.ts`, `check_yaml.py`).

## 1. Status
| Item | State |
|---|---|
| Evidence step (5.6) | done 2026-11-26 |
| **Licence** (contract 2.3) | **STOPS: owner question 1** (the 64 lists were read in four repositories and an English text of unknown rights; the stance of 5a question 1 is recommended again) |
| **Wording** (contract 2.3, plan Q21) | **STOPS: owner question 13** (may the tradition's pattern names ever be shown; the default is no) and question 15 (what the block shows for a rule that did not hold) |
| Round R-5d (E3a and E3b section 12.13, E4 the 12.8 pack-files bullet; E2 and E8 not needed) | **drafted** at the end of `docs/handoffs/mm-spec-proposal.md`, validated on a copy, **not authorised**; E3b (the rule that reads a second instant) can be struck alone |
| Build | **built 2026-11-26** after the owner authorised the round (the last section; ADR-0130) |
| Owner questions | 21, in section 11, each with a recommended answer |
| New error code | none (section 8.1); one new payload reason, `not_in_pack`, and one reason that exists in the Western payload and is new to the Vedic one, `ephemeris_not_loaded` |
| Existing tests changed | **one, by design:** `packages/packs/vedic-pack.test.ts` line 69 pins the pack's data list and its folder as "seven data files and nothing else" and gains the two new names (the same kind of change as the pack-folder count; contract 5.9 point 8 reads "no existing expected value changes", so this is part of owner question 17). No other: with both block options off the payload, the Markdown and the cache key do not change (section 8.3, the hash mechanism of ADR-0121); no data file is warned about for being unread (`filesByName` skips names it does not ask for) |
| Departures from contract 6.6 | five, marked in section 10 (four options and two blocks; two new optional pack files outside the pack hash and `schools.yaml` not edited; "point" instead of "bindu"; "counted by signs" in the line; one rule that reads a second instant) |
| What is **not** in 5d.1 | the reductions (trikona, ekadhipatya), the pindas, the prastara (the source-by-sign matrix): evidence only, sections 3.6 and 3.7, owner question 8 |

## 2. Scope: what 5d is and is not (contract 6.6 "5d")
**In 5d** (contract 6.6, in substance): two blocks inside the provider `vedic`, **not a new chart id**: (1) the Ashtakavarga tables of points by sign (one table of twelve counts for each of the seven grahas and one for the Ascendant, and the twelve sums of the seven), as a pack; (2) the placements that the tradition's checks rest on, as "rule held" lines that state geometry only, with pack and source, without the tradition's pattern name (plan Q21). No severity, no remedy, no verdict, no total. Each block has a switch inside the Vedic group, off by default, with the output byte-identical while both are off (the model is MM.4b: `lots`, `patterns`, `fixed_stars`).
**Not in 5d** (later slices or never): the reductions (trikona shodhana, ekadhipatya shodhana), the pindas, the prastara, any strength or score drawn from the counts (the tradition's thresholds on a sign's sum are not stored), the Ashtakavarga of a divisional chart (5b), the square layouts that the counts are often drawn in (5f), the conditions that cancel a placement (section 3.8), dates of entry or exit of a transit, matching (5e), Shadbala and the yoga catalogue (MM.8).

## 3. Evidence

### 3.1 Sources and what each gave
| Id | What was read | Licence (read) |
|---|---|---|
| PJ | `jhora/const.py` (`ashtaka_varga_dict`, the multipliers, the six `p_v_*` toggles), `jhora/horoscope/chart/ashtakavarga.py`, `jhora/horoscope/chart/dosha.py` (the placement functions), `jhora/tests/pvr_tests.py` (`_ashtaka_varga_tests`, lines 531 to 597) | AGPL-3.0 (LICENSE read) |
| CH | `vedic_toolkit/ashtakavarga.py` (`ROWS`), `web/src/engine/matching.ts` (`MANGLIK_HOUSES`, the references), `web/src/engine/saturn.ts`, `web/tests/fixtures/charts.json` | AGPL-3.0-or-later plus NOTICE (attribution, origin, no endorsement) |
| DF | `src/dashaflow/ashtakavarga.py` (`ASHTAKAVARGA_TABLES`), `transit.py` (`_PHASES`) | MIT, Copyright (c) 2026 Adarsh J |
| JG | `jyotishganit/components/ashtakavarga.py` (`BENEFIC_HOUSES`), `tests/test_ashtakavarga.py` | MIT, Copyright (c) 2024 NorthTara Research |
| BPHS-2 | chapters 66 to 72 (about 500 lines of OCR text) by hand: the lists, the reductions, the pindas | unknown; not quoted at length |
| BPHS-1 | one line (Santhanam vol. 1, line 23157): the word for the mark | in copyright as far as known |
Not used: **vedaksha** (Business Source License 1.1: not an open-source licence; its tables were not read). Not opened: commercial calculator and blog pages (a commercial SDK's blog was among the search results and was not opened).

### 3.2 The 64 lists (the point tables)
Format: a target graha and a source (the eight sources are the seven grahas and the Lagna); a list of houses, counted **inclusively** from the sign of the source (house 1 is the source's own sign), each of which gives one point to the sign it falls in. Two families exist in the repositories read:
- **P-family** = [PJ] and [CH] (they hold the same 64 lists plus eight Lagna-target lists; checked here, `tables.py`: identical cell by cell). With its six toggles off [PJ] gives the D-family; the toggles default to on.
- **D-family** = [DF] and [JG] (identical to each other, checked here; no Lagna-target lists).
- **52 of the 56 planet-target lists are equal in all four.** Four lists differ (COMPUTED, `tables.py`):

| List | P-family (draft default `pvr-form`) | D-family (draft variant `libraries-form`) |
|---|---|---|
| Moon from Moon | 1, 3, 6, 7, 9, 10, 11 | 1, 3, 6, 7, 10, 11 |
| Moon from Mars | 2, 3, 5, 6, 10, 11 | 2, 3, 5, 6, 9, 10, 11 |
| Moon from Jupiter | 1, 2, 4, 7, 8, 10, 11 | 1, 4, 7, 8, 10, 11, 12 |
| Venus from Mars | 3, 4, 6, 9, 11, 12 | 3, 5, 6, 9, 11, 12 |

- **Totals.** Each target's lists add to 48 (Sun), 49 (Moon), 39 (Mars), 54 (Mercury), 56 (Jupiter), 52 (Venus), 39 (Saturn) and 49 (Lagna) in the P-family; the D-family has the same totals for the seven (its four lists differ from the P-family's by replacing a house, and the counts stay equal). The seven add to 337. CONFIRMED by arithmetic from four tables; the totals are the numbers the tradition's literature gives for these tables (not read here beyond [BPHS-2]'s counts, 3.3).
- **Where the 64 lists come from.** [PJ] and [CH] name no verse for them; [JG] says "Derived directly from" the BPHS with no verse cited; [DF] names none. The source of the D-family table was not identified.

### 3.3 What the English BPHS text says (CHECKED here by script, `bphs66_dots.py`, hand-transcribed lists)
[BPHS-2] chapter 66 verses 16 to 68 gives, for each target, the houses in which each source is one of two kinds of mark (the "Karan" houses and the "Sthan" houses of verse 69); the table's 1 is the complement of the first list. The collector hand-transcribed those lists from the OCR text; the transcribed count in every house matches the count the text states where one is given. Result of the comparison cell by cell (a cell is one house of one list; 760 of 768 could be compared, the other 8, the fifth house of the Moon's table, have a count and no named list in the text):
- the P-family agrees in **758 of 760** cells; the D-family in **656 of 664** (it has no Lagna rows);
- **in all four split lists the text agrees with the P-family**;
- both families disagree with the text in the same **two cells**: Mars from Venus at house 2 and Mars from Saturn at house 5 (the text gives a point where each table gives none). The text's Mars table then adds to 41 against the tables' 39. The cause is not established (an OCR or translation error is possible; the Sanskrit was not read). The D-family disagrees in **eight** cells in all (the six house-cells of the four split lists and these two).
- Spot check of the Moon's lists at houses 1, 2 and 12 (verses 46 to 48): agrees with the P-family.

### 3.4 The word for the mark (a naming conflict)
Two English translations use the word "bindu" for opposite marks: [BPHS-1] (Santhanam) for the mark the table writes as 1; [BPHS-2] for the mark it writes as 0, and "rekha" (line) for the 1. The repositories' comments call the 1 a "bindu" ([PJ], [DF]) or a "rekha" ([CH], in one docstring). Both translations agree on which mark is which; they disagree on which word names it. **The pack and the render therefore say "point"** for a 1 and need no word for a 0 (a table lists houses that give a point): the question is owner question 4, and the tradition's two words are glossary matter (a glossary is not part of 5d, question 19). The wording of the two translations is not quoted here.

### 3.5 How a table of points is built; the Lagna; what is not shown
- **Rule** (all four repositories; [BPHS-2] chapter 66 by complement). For a target T and a source C in sign `s_C` (0 = Mesha), each listed house `h` gives one point to the sign `(s_C + h - 1) mod 12`. The **count** of T in a sign is the number of points it holds there (0 to 8). The **seven added** in a sign is the sum of the seven counts of the grahas from the Sun to Saturn (the tradition's "Sarva" table). Rahu and Ketu are not sources in any repository read.
- **The Lagna is one of the eight sources of every graha** (the 48, 49, ... totals need it: the Sun's lists add to 42 without it). It is also a target with its own eight-source list (49 points) in [PJ] and [CH] (identical) and in the text. Two different things are called "the Lagna as an eighth": (1) as a source of every graha's table (always in); (2) the Lagna's own table, which is not added to the seven in the common practice (337). [PJ] has an option `ashtakavarga_include_lagna_as_planet`, default False, that adds it (386). No source read states 337 or 386 as a rule: 337 is what every example and fixture read gives (section 7).
- **A consequence for place.** The Lagna sign needs the birth place: the whole Ashtakavarga block is place-derived (section 8.5).
- **Worked by hand** (chart 7 of 7.1, the Sun's table, the sign Mesha, index 0): Sun at Makara (index 9) gives points to the signs `(9 + h - 1) mod 12` for h in 1, 2, 4, 7, 8, 9, 10, 11, i.e. 9, 10, 0, 3, 4, 5, 6, 7 (Mesha at house 4); Moon at Mesha (h in 3, 6, 10, 11) gives 2, 5, 9, 10; Mars at Dhanu (index 8; 1, 2, 4, 7, 8, 9, 10, 11) gives 8, 9, 11, 2, 3, 4, 5, 6; Mercury at Dhanu (3, 5, 6, 9, 10, 11, 12) gives 10, 0, 1, 4, 5, 6, 7 (Mesha at house 5); Jupiter at Tula (5, 6, 9, 11) gives 10, 11, 2, 4; Venus at Kumbha (6, 7, 12) gives 3, 4, 9; Saturn at Mesha (1, 2, 4, 7, 8, 9, 10, 11) gives 0, 1, 3, 6, 7, 8, 9, 10 (Mesha at house 1); the Lagna at Vrischika (index 7; 3, 4, 6, 10, 11, 12) gives 9, 10, 0, 4, 5, 6 (Mesha at house 6). Mesha is hit by the Sun, Mercury, Saturn and the Lagna: **4**, the first number of the book row `4, 2, 3, 4, 6, 5, 5, 3, 2, 6, 6, 2` (COMPUTED by hand, equal to the script).
- **Not shown, by decision** (P2, and the contract's "no total"): the row totals (they are fixed by the table: 48, 49, ...), the grand total (337, fixed), any mark on a sign, any ranking, and any threshold on the seven added. Only the counts and the seven-added column.

### 3.6 Reductions: trikona and ekadhipatya (evidence only; **not built**, owner question 8)
Groups: the trikonas are Mesha-Simha-Dhanu, Vrishabha-Kanya-Makara, Mithuna-Tula-Kumbha, Karka-Vrischika-Meena (all sources agree).
- **Trikona** ([BPHS-2] chapter 67, paraphrased): no reduction is needed when any of the three signs of a group has no point; equal values in all three zero all three; otherwise the smallest is subtracted from each (the wording is ambiguous; this is the common reading). [PJ] and [CH] follow this; **[DF] does not**: with exactly two zeros among the three it zeros the third, which contradicts the text as read. The text supports the P reading.
- **Ekadhipatya** ([BPHS-2] chapter 68) applies to the five pairs of signs of one lord (Mesha and Vrischika, Vrishabha and Tula, Mithuna and Kanya, Dhanu and Meena, Makara and Kumbha); Simha and Karka are exempt (all agree). Skip when a sign of the pair is zero after trikona or both are occupied (all agree); both empty: the larger becomes the smaller, equal become zero (all agree). **Mixed (one occupied, one empty): the sources differ**: an occupied sign at least as large as the empty one zeros the empty one (all agree); when the empty one is larger, [PJ], [DF] and the PVR practice **replace** it by the occupied value, while the English text says, in other words, to deduct the smaller number from the bigger (**subtraction**; [CH] offers both profiles). The text has a closing sentence that reads as "zero the one without a graha" with no comparison, not reconciled with the sentence before it.
- **Occupancy** (which signs count as occupied): [PJ] counts the Lagna sign and the nodes; [DF] and [CH] only the seven grahas (CH adds nodes as an option); [BPHS-2] says "with a Grah" without defining it. COMPUTED here (`chart7.py`, re-run): with chart 7, the printed sodhya pinda is reproduced only when the Lagna sign counts as occupied.

### 3.7 Pindas (evidence only; **not built**, owner question 8)
- Rasi multipliers (the chakra of [BPHS-2] chapter 69): Mesha 7, Vrishabha 10, Mithuna 8, Karka 4, Simha 10, Kanya 6, Tula 7, Vrischika 8, Dhanu 9, Makara 5, Kumbha 11, Meena 12 (sum 97). The prose of the same verse says "6 for Makar and Kanya", which conflicts with the chakra's Makara 5. [DF] and [PJ]'s default use **Kanya 5** (the "alternate"); [PJ]'s PVR option and [CH] use the chakra. Graha multipliers 5, 5, 8, 5, 10, 7, 5 for the Sun to Saturn ([PJ], [CH]; the prose differs on five grahas and is treated as an error).
- **Chart 7 (a TEST VECTOR, [PJ]'s test file, from [PVR]).** The book's rasi pindas 152, 85, 52, 95, 68, 154, 162, graha pindas 81, 55, 43, 33, 56, 54, 63 and sodhya pindas 233, 140, 95, 128, 124, 208, 225 are reproduced **exactly by arithmetic here with the alternate multipliers (Kanya 5) and the Lagna sign counted as occupied** (COMPUTED, re-run of `chart7.py`; 4 of the 16 variants tried match, all with that pair of choices, whatever the trikona rule for two zeros or the mixed-case reading). With the PVR chakra (Kanya 6) or with [DF]'s occupancy the values differ (for example the Sun's 236 or 225). [PJ]'s own test file records other computed values for Jupiter (148 or 149 against the book's 124) and a comment that the book's pindas were not matched: **not reconciled with this arithmetic**.
- **Chart 6 (a TEST VECTOR, printed in [PJ]'s test file but not asserted by it).** The sodhya pindas `179, 223, 197, 152, 154, 163, 117` (rasi `108, 132, 90, 77, 119, 128, 69`, graha `71, 91, 107, 75, 35, 35, 48`) are **not reproduced** by any of the 8 trikona-plus-ekadhipatya variants tried here (`pinda6.py`): the graha pindas match under all of them, the rasi pindas do not. With the **trikona reduction alone** and the PVR chakra the rasi pindas of five of the seven grahas match (108, 132, 77, 119, 128) and Mars and Saturn do not (106 against 90, 74 against 69). COMPUTED, not a published value. Reductions and pindas are therefore not settled by the two examples: another reason for question 8.

### 3.8 The geometry that the sources use for the three named placements (what the sources state; no name is chosen for the output)
The names appear below only because the sources use them (Manglik, Kuja or Mangal dosha; Kala Sarpa; Sade Sati, Ashtama and Ardhashtama Shani). **No name, severity, remedy or verdict is stored or shown by the draft pack** (question 13). A house is counted inclusively by whole signs: `house = (sign of the graha - sign of the reference) mod 12 + 1` ([PJ] `get_relative_house_of_planet`, [CH] `houseFrom`, [DF] `transit.py`).
- **Mars from a reference.** [PJ] `manglik()` (`dosha.py` lines 54 to 80, read): reference `L` (the Lagna) by default, or the Moon (1) or Venus (5), **one at a time**; the base list is `const.dosha_manglik_houses = [4, 7, 8, 12]`; **the function's own defaults add the 2nd house (`include_2nd_house=True`) and not the 1st (`include_lagna_house=False`)**, and every call site read uses the defaults, so **[PJ]'s effective house set is 2, 4, 7, 8, 12** (its docstring cites a teacher who says the 1st is not in the ancient text, and says South India adds the 2nd). **This corrects the collector's note** (A1 section 11 wrote "default houses [4, 7, 8, 12]"; that is the base constant only). [CH] (`matching.ts` line 395): `MANGLIK_HOUSES = [1, 2, 4, 7, 8, 12]`, from **all three** references at once (its comment cites web pages for the variants; not read). So no source read uses 4, 7, 8, 12 as its effective set; three sets are in use: **{4,7,8,12}** (the constant), **{2,4,7,8,12}** ([PJ]'s function default), **{1,2,4,7,8,12}** ([CH]). Both sources also apply **exceptions on by default** ([PJ]: 17 conditions listed in a docstring, `apply_exceptions=True`; [CH]: house-and-sign exceptions and three cancellations). **They are not built here**, and so **no fixture can be checked against either repository's yes-or-no output**: every rule fixture below is hand-worked geometry.
- **All seven in an arc of the nodes.** [PJ] `kala_sarpa()` (`dosha.py` lines 42 to 53, read): true when every graha from the Sun to Saturn lies in the seven signs counted inclusively from Rahu's sign (offsets 0 to 6), **or** every one lies in the seven signs counted from Ketu's sign. Whole signs, not degrees. No other repository read has it ([DF], [JG], [CH] searched). A degree-based form and the classical variants were not read. Single source.
- **Saturn from the natal Moon.** [DF] `transit.py` (`_PHASES = {11, 0, 1}` on `(Saturn sign - Moon sign) mod 12`): houses **12, 1, 2**. [CH] `saturn.ts`: houses 12, 1, 2 plus **8 and 4** (with its comment that North Indian almanacs pair the 8th and the 4th and some lineages call the 4th by another name). [PJ] and [JG]: none. Both count whole signs from the natal Moon's sign. Both also compute **dates of entry and exit and previous and next spans**: not built (a date finder or event list, contract section 8).
- **Where the sources differ:** the Mars house set (three sets above) and the references (one at a time in [PJ], three together in [CH]); Saturn's houses (three in [DF], five in [CH]). The arc is single-source.

### 3.9 The licence state (contract 2.3, owner question 1)
This section states facts and inferences. **It is not legal advice.**
- The numbers of the 64 lists are classical figures. Four repositories hold them under AGPL-3.0 ([PJ]), AGPL-3.0-or-later with a NOTICE ([CH]) and MIT ([DF], [JG]); those licences attach to the code and text of each repository, not to the numbers, and a number taken from them is a fact cited to its source. The project is AGPL-3.0-or-later and the pack is `CC0-1.0` (as `vedic-default`, 5a question 19). [CH]'s NOTICE asks for the attribution "Originally created by Chethan" and the preservation of the NOTICE in any distribution **of its code**; no code is reused, and the attribution is given anyway (section 13).
- BPHS in Sanskrit is ancient. No public-domain English translation of chapters 66 to 72 was found (a web search, not exhaustive). [BPHS-1] is treated as in copyright and [BPHS-2]'s rights are unknown: no sentence of either is copied or quoted (contract 5.6 allows a quotation only from public-domain or SPDX-licensed text); the two places of section 3.6 that follow the text are paraphrases.
- The worked examples (charts 6, 7 and 12) are [PVR]'s, transcribed in [PJ]'s AGPL test file; the book was not read. Their numbers are facts used as test vectors and labelled as such. The three toolkit fixtures are **computed by [CH]'s engine** (Swiss, Moshier mode, Lahiri, mean node), not published values, and carry the AGPL terms and the NOTICE; only their D1 signs and sums are used here and **no birth date, time or place of them is written in this file**.
- Names: the Sanskrit names of the grahas and the signs are words of a classical language (5a section 3.8).
- **Not touched, by the brief:** any commercial astrology SDK or API and its documentation.

## 4. The algorithm (what the blocks compute)
Input: the `vedic` chart as the provider already computes it (sidereal rashi of the Sun to Saturn and of the Ascendant, the nodes, the as-of instant), and the options. Pure core code over the same `EphemerisBackend`; no clock, no random call, no `node:` import. With both options off nothing below runs.
**Block `ashtakavarga`** (option `ashtakavarga`, table by option `ashtakavarga_table`):
1. No place: `{ status: 'unavailable', reason: 'location_required' }`; place withheld by the gate: `reason: 'place_withheld'` (nothing is computed from the place). The pack lacks `ashtakavarga.yaml`: `reason: 'not_in_pack'`.
2. Signs: `s_c` = the rashi of source `c` minus 1 (0 to 11), taken from `grahas[].rashi` for the seven and from `lagna.rashi` for the Lagna. The sign is the whole sign of the chosen ayanamsa; the `node` and `house_system` options do not change it.
3. For each target `t` in (sun, moon, mars, mercury, jupiter, venus, saturn, lagna) and each source `c` of the eight: for each house `h` in `table[t][c]` add 1 to `points[t][(s_c + h - 1) mod 12]`. The table is the resolved table (a `base` plus the rows that replace its rows).
4. `sav[i]` = the sum over the seven grahas (not the Lagna) of `points[t][i]`.
5. Record `table` (the id) and `hash` (the content hash of `ashtakavarga.yaml`). Nothing else is stored: the row totals and the grand total are fixed by the table and are asserted by tests, not carried.
Cost: 64 lists, about 500 additions.
**Block `rule_held`** (option `rule_held`, set by option `rule_set`):
1. The set is a list of rules in the pack's order. The block records `searched` (the ids of the rules the set holds, in that order).
2. A rule of kind `house-from` has a `subject` (a graha), a list of `references` (`lagna`, `moon`, `venus`), a list of `houses` and, optionally, `instant: as-of`. For each reference: a reference that needs the place (`lagna`) with no place is **not searched**, with `location_required` or `place_withheld`; otherwise `house = (sign(subject) - sign(reference)) mod 12 + 1` and the rule **held** for that reference when `house` is in `houses`. The subject is read at birth, or, for `instant: as-of`, at the as-of instant of the chart (`asOfOf(input, opts)`, the instant of `running`): `body(backend, subject, jd(as_of), ayanamsa)` and its sign. If that body cannot be computed the reference is not searched with `ephemeris_not_loaded`. Only the house is computed: no entry date, no exit date, no other span.
3. A rule of kind `all-in-arc` (subjects the seven grahas, `arcs` rahu and ketu, `signs` 7): it held for an arc when every subject's sign is one of the `signs` signs counted inclusively from the sign of that node (offsets 0 to `signs - 1`). The nodes follow the option `node`.
4. `held` lists, in the order of the set and of the references, one entry per rule and reference that held (`{ rule, kind, subject, reference, house }`, `{ rule, kind, arc }` for an arc, and `as_of` for an `as-of` rule); a rule that did not hold has **no entry** and nothing is counted. `not_searched` lists `{ rule, reference, reason }`.
5. Record `set`, `hash` (of `rules.yaml`), `searched`, `held`, `not_searched`.
Cost: at most about 10 sign comparisons and one extra `body()` call (Saturn at the as-of instant).

## 5. Disagreements and choices, each with a recommended default
| # | Item | What differs | Recommended default | Where it goes |
|---|---|---|---|---|
| 1 | The four split lists | P-family against D-family (3.2); the English text agrees with the P-family in all four | `pvr-form` (P) default; `libraries-form` (D) a row chosen by an option | owner question 2 |
| 2 | Two Mars cells | the text gives a point where all four tables give none (3.3) | ship the tables as they are (39); the difference recorded in the `source` note | owner question 3 |
| 3 | The word for the mark | two translations use "bindu" for opposite marks (3.4) | "point"; the render never says "bindu" | owner question 4 |
| 4 | The Lagna | a source of every graha's table; its own table beside the seven; 337 or 386 | in; own row beside; not added; 337 | owner question 5 |
| 5 | No place | the Lagna sign needs the place | the whole block is place-derived | owner question 6 |
| 6 | Row totals, grand total, marks | fixed by the table | not shown | owner question 7 |
| 7 | Trikona, ekadhipatya, pindas, prastara | five unresolved choices and two printed examples that disagree (3.6, 3.7) | not built; later sub-steps only if the owner wants them | owner question 8 |
| 8 | Mars house set | {4,7,8,12} (constant), {2,4,7,8,12} ([PJ] function default), {1,2,4,7,8,12} ([CH]) | `with-2` default, `core` and `wide` sets as rows | owner question 9 |
| 9 | Mars references | one at a time (Lagna by default) in [PJ]; three together in [CH] | the three, a line for each that held | owner question 10 |
| 10 | The node arc | one source ([PJ]), whole signs | ship it, labelled single-source in its `source` note | owner question 11 |
| 11 | Saturn from the Moon | houses 12, 1, 2 ([DF], [CH]); 4 and 8 more in [CH]; reads a second instant | 12, 1, 2 default; the five-house row in the `wide` set; the rule in E3b, strikable alone | owner question 12 |
| 12 | The tradition's names | the sources use them | never shown; no names file in the built-in pack | owner question 13 (**contract 2.3 stop**) |
| 13 | Exceptions and cancellations | on by default in [PJ]; three in [CH] | not built | owner question 14 |
| 14 | A rule that did not hold | absence can read as a verdict | no line; the ids searched are listed; no count | owner question 15 |
| 15 | Byte identity with the blocks off | `schools.yaml` and the seven old files are hashed | two new files outside the hash; no edit of `schools.yaml`; variants are rows chosen by options | owner questions 17 and 18 |

## 6. Draft pack additions to `vedic-default` (NOT written to `packages/`)
Licence `CC0-1.0` as the pack (5a question 19). Parser notes (to extend `packages/core/src/providers/chart-data-vedic.ts`, which today requires seven files by `filesByName(files, FILES, ...)` and hashes `contentHash(docs)` over them, line 657): **the two new files are optional and are not in `FILES` and not in the hash**, so a user pack made before 5d still validates and a built-in chart with the blocks off keeps its `pack.hash` and cache key (section 8.3). Each new file is read and checked when the pack is installed and read by a chart only while its block option is on, with the shared helpers `hostile` (reserved keys, 200,000 values, 60 entries a map), `head`, `contentHash`. The files are listed in `method.yaml`; the pack folder gains nothing else except two paragraphs in `ATTRIBUTION.md` (section 13) and a section in `docs/CHART-DATA-PACKS.md` with `# example-pack:` blocks. The code knows closed sets that a pack cannot extend (12.8): the two rule kinds, the three references, the eight graha ids, `instant: as-of`. A table whose `base` names another table that itself names a base is refused (no chain, so no circle).

### 6.1 `method.yaml` (the only change: two lines in `data:`; `schools.yaml` and the seven old files are not edited)
```yaml
data:
  - ./schools.yaml
  - ./rashi.yaml
  - ./nakshatras.yaml
  - ./dignities.yaml
  - ./dasha.yaml
  - ./year-lengths.yaml
  - ./panchang.yaml
  - ./ashtakavarga.yaml
  - ./rules.yaml
```
The `license.note` gains one sentence: "The Ashtakavarga lists and the rule tables are names, numbers and the houses that a rule asks about; each table cites its sources."

### 6.2 `ashtakavarga.yaml`
```yaml
# ashtakavarga.yaml: for each of eight targets (the seven grahas from the Sun to Saturn, and the Lagna) and each of eight sources (the same eight), the houses counted
# inclusively from the sign of the source (house 1 is the source's own sign) that give one point to the sign they fall in. A table lists 64 rows; a table with a `base`
# lists only the rows that replace its base's. `totals` is the sum of the houses of each target (the loader checks it). Names and numbers only: nothing is said about a count.
# Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-ashtakavarga/v1
default: pvr-form
tables:
  pvr-form:
    name: { en: "Houses that give a point: the form that reproduces three printed examples" }
    source: "PyJHora (AGPL-3.0, const.py, ashtaka_varga_dict) and vedic-astrology-toolkit (AGPL-3.0-or-later, ashtakavarga.py) hold these 64 lists plus eight for the Lagna as target, read 2026-11-26; their counts reproduce the rows and sums that PyJHora's tests print for three examples of a book by P. V. R. Narasimha Rao (the book not read). An English text of Brihat Parashara Hora Shastra, chapter 66 (rights unknown), agrees in 758 of 760 cells, among them the four lists that the other table changes; it differs at Mars from Venus house 2 and Mars from Saturn house 5. Facts only; no sentence copied."
    totals: { sun: 48, moon: 49, mars: 39, mercury: 54, jupiter: 56, venus: 52, saturn: 39, lagna: 49 }
    rows:
      - { target: sun, from: sun, houses: [1, 2, 4, 7, 8, 9, 10, 11] }
      - { target: sun, from: moon, houses: [3, 6, 10, 11] }
      - { target: sun, from: mars, houses: [1, 2, 4, 7, 8, 9, 10, 11] }
      - { target: sun, from: mercury, houses: [3, 5, 6, 9, 10, 11, 12] }
      - { target: sun, from: jupiter, houses: [5, 6, 9, 11] }
      - { target: sun, from: venus, houses: [6, 7, 12] }
      - { target: sun, from: saturn, houses: [1, 2, 4, 7, 8, 9, 10, 11] }
      - { target: sun, from: lagna, houses: [3, 4, 6, 10, 11, 12] }
      - { target: moon, from: sun, houses: [3, 6, 7, 8, 10, 11] }
      - { target: moon, from: moon, houses: [1, 3, 6, 7, 9, 10, 11] }
      - { target: moon, from: mars, houses: [2, 3, 5, 6, 10, 11] }
      - { target: moon, from: mercury, houses: [1, 3, 4, 5, 7, 8, 10, 11] }
      - { target: moon, from: jupiter, houses: [1, 2, 4, 7, 8, 10, 11] }
      - { target: moon, from: venus, houses: [3, 4, 5, 7, 9, 10, 11] }
      - { target: moon, from: saturn, houses: [3, 5, 6, 11] }
      - { target: moon, from: lagna, houses: [3, 6, 10, 11] }
      - { target: mars, from: sun, houses: [3, 5, 6, 10, 11] }
      - { target: mars, from: moon, houses: [3, 6, 11] }
      - { target: mars, from: mars, houses: [1, 2, 4, 7, 8, 10, 11] }
      - { target: mars, from: mercury, houses: [3, 5, 6, 11] }
      - { target: mars, from: jupiter, houses: [6, 10, 11, 12] }
      - { target: mars, from: venus, houses: [6, 8, 11, 12] }
      - { target: mars, from: saturn, houses: [1, 4, 7, 8, 9, 10, 11] }
      - { target: mars, from: lagna, houses: [1, 3, 6, 10, 11] }
      - { target: mercury, from: sun, houses: [5, 6, 9, 11, 12] }
      - { target: mercury, from: moon, houses: [2, 4, 6, 8, 10, 11] }
      - { target: mercury, from: mars, houses: [1, 2, 4, 7, 8, 9, 10, 11] }
      - { target: mercury, from: mercury, houses: [1, 3, 5, 6, 9, 10, 11, 12] }
      - { target: mercury, from: jupiter, houses: [6, 8, 11, 12] }
      - { target: mercury, from: venus, houses: [1, 2, 3, 4, 5, 8, 9, 11] }
      - { target: mercury, from: saturn, houses: [1, 2, 4, 7, 8, 9, 10, 11] }
      - { target: mercury, from: lagna, houses: [1, 2, 4, 6, 8, 10, 11] }
      - { target: jupiter, from: sun, houses: [1, 2, 3, 4, 7, 8, 9, 10, 11] }
      - { target: jupiter, from: moon, houses: [2, 5, 7, 9, 11] }
      - { target: jupiter, from: mars, houses: [1, 2, 4, 7, 8, 10, 11] }
      - { target: jupiter, from: mercury, houses: [1, 2, 4, 5, 6, 9, 10, 11] }
      - { target: jupiter, from: jupiter, houses: [1, 2, 3, 4, 7, 8, 10, 11] }
      - { target: jupiter, from: venus, houses: [2, 5, 6, 9, 10, 11] }
      - { target: jupiter, from: saturn, houses: [3, 5, 6, 12] }
      - { target: jupiter, from: lagna, houses: [1, 2, 4, 5, 6, 7, 9, 10, 11] }
      - { target: venus, from: sun, houses: [8, 11, 12] }
      - { target: venus, from: moon, houses: [1, 2, 3, 4, 5, 8, 9, 11, 12] }
      - { target: venus, from: mars, houses: [3, 4, 6, 9, 11, 12] }
      - { target: venus, from: mercury, houses: [3, 5, 6, 9, 11] }
      - { target: venus, from: jupiter, houses: [5, 8, 9, 10, 11] }
      - { target: venus, from: venus, houses: [1, 2, 3, 4, 5, 8, 9, 10, 11] }
      - { target: venus, from: saturn, houses: [3, 4, 5, 8, 9, 10, 11] }
      - { target: venus, from: lagna, houses: [1, 2, 3, 4, 5, 8, 9, 11] }
      - { target: saturn, from: sun, houses: [1, 2, 4, 7, 8, 10, 11] }
      - { target: saturn, from: moon, houses: [3, 6, 11] }
      - { target: saturn, from: mars, houses: [3, 5, 6, 10, 11, 12] }
      - { target: saturn, from: mercury, houses: [6, 8, 9, 10, 11, 12] }
      - { target: saturn, from: jupiter, houses: [5, 6, 11, 12] }
      - { target: saturn, from: venus, houses: [6, 11, 12] }
      - { target: saturn, from: saturn, houses: [3, 5, 6, 11] }
      - { target: saturn, from: lagna, houses: [1, 3, 4, 6, 10, 11] }
      - { target: lagna, from: sun, houses: [3, 4, 6, 10, 11, 12] }
      - { target: lagna, from: moon, houses: [3, 6, 10, 11, 12] }
      - { target: lagna, from: mars, houses: [1, 3, 6, 10, 11] }
      - { target: lagna, from: mercury, houses: [1, 2, 4, 6, 8, 10, 11] }
      - { target: lagna, from: jupiter, houses: [1, 2, 4, 5, 6, 7, 9, 10, 11] }
      - { target: lagna, from: venus, houses: [1, 2, 3, 4, 5, 8, 9] }
      - { target: lagna, from: saturn, houses: [1, 3, 4, 6, 10, 11] }
      - { target: lagna, from: lagna, houses: [3, 6, 10, 11] }
  libraries-form:
    name: { en: "Houses that give a point: the form of two other open-source libraries" }
    source: "dashaflow (MIT, ashtakavarga.py) and jyotishganit (MIT, ashtakavarga.py) hold the same lists, read 2026-11-26. They equal the base table except in four lists: Moon from Moon, Moon from Mars, Moon from Jupiter and Venus from Mars (six houses in all). The three printed examples of the base table are not reproduced by these lists, and the English text of chapter 66 agrees with the base in these four lists. These libraries have no rows for the Lagna as target: the base table's rows stand. Facts only."
    base: pvr-form
    rows:
      - { target: moon, from: moon, houses: [1, 3, 6, 7, 10, 11] }
      - { target: moon, from: mars, houses: [2, 3, 5, 6, 9, 10, 11] }
      - { target: moon, from: jupiter, houses: [1, 4, 7, 8, 10, 11, 12] }
      - { target: venus, from: mars, houses: [3, 5, 6, 9, 11, 12] }
```

### 6.3 `rules.yaml`
The rules are geometry: a subject, references, a list of houses or an arc, and a short `cite` that the render prints. A rule has **no name of the tradition** in its id, name, cite or source (question 13). Rules of the same kind with different house lists are separate tables so that a set can pick one; a person who wants another list adds it in a pack of their own (packs are pluggable, ADR-0045).
```yaml
# rules.yaml: placements that a rule of the pack asks about, as geometry only. A rule of kind `house-from` counts the house of its `subject` from the sign of each of its
# `references` (inclusively, by whole signs) and holds for a reference when that house is one of its `houses`; `instant: as-of` reads the subject at the as-of instant
# of the chart instead of at birth. A rule of kind `all-in-arc` holds for a node in `arcs` when every graha of `subjects` lies in the `signs` signs counted inclusively from
# the sign of that node. A set lists rules in the order they are searched. Nothing in this file names a tradition's pattern, scores a rule or says what it means.
# Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-rules/v1
default: with-2
tables:
  mars-core:
    name: { en: "Mars in the houses 4, 7, 8 and 12 from a reference" }
    kind: house-from
    subject: mars
    references: [lagna, moon, venus]
    houses: [4, 7, 8, 12]
    cite: "PyJHora, vedic-astrology-toolkit; read 2026-11-26"
    source: "The houses that both PyJHora (AGPL-3.0, its module of chart checks under jhora/horoscope/chart) and vedic-astrology-toolkit (AGPL-3.0-or-later, web/src/engine/matching.ts) include for Mars counted by whole signs from the Ascendant, the Moon or Venus; PyJHora's base constant is exactly this list. Geometry only: the exceptions and cancellations that both programs add are not in this pack."
  mars-with-2:
    name: { en: "Mars in the houses 2, 4, 7, 8 and 12 from a reference" }
    kind: house-from
    subject: mars
    references: [lagna, moon, venus]
    houses: [2, 4, 7, 8, 12]
    cite: "PyJHora, vedic-astrology-toolkit; read 2026-11-26"
    source: "The list that PyJHora's function applies by default (its base constant 4, 7, 8, 12 with the 2nd house added, an option that defaults to on; the 1st is off by default, with a note that a teacher finds it not in the ancient text) and that vedic-astrology-toolkit also contains. PyJHora counts one reference at a time (the Ascendant by default); the toolkit counts the Ascendant, the Moon and Venus together, as here. Read 2026-11-26. Geometry only."
  mars-wide:
    name: { en: "Mars in the houses 1, 2, 4, 7, 8 and 12 from a reference" }
    kind: house-from
    subject: mars
    references: [lagna, moon, venus]
    houses: [1, 2, 4, 7, 8, 12]
    cite: "vedic-astrology-toolkit; read 2026-11-26"
    source: "The list of vedic-astrology-toolkit (AGPL-3.0-or-later, web/src/engine/matching.ts line 395), counted from the Ascendant, the Moon and Venus; its comment cites web pages for the 1st and 2nd houses, which were not read. PyJHora offers the 1st house as an option, off by default. Read 2026-11-26. Geometry only."
  seven-in-arc:
    name: { en: "All seven grahas in the seven signs from a node" }
    kind: all-in-arc
    subjects: [sun, moon, mars, mercury, jupiter, venus, saturn]
    arcs: [rahu, ketu]
    signs: 7
    cite: "PyJHora; read 2026-11-26"
    source: "Every graha from the Sun to Saturn lies in the seven signs counted inclusively from the sign of Rahu, or every one lies in the seven counted from the sign of Ketu: whole signs, not degrees. PyJHora (AGPL-3.0, its module of chart checks under jhora/horoscope/chart) is the only source read; no other repository holds it, and a degree-based form was not read. The nodes follow the chart's node option. Geometry only."
  saturn-moon-3:
    name: { en: "Saturn in the houses 12, 1 and 2 from the Moon's sign" }
    kind: house-from
    subject: saturn
    instant: as-of
    references: [moon]
    houses: [1, 2, 12]
    cite: "dashaflow, vedic-astrology-toolkit; read 2026-11-26"
    source: "Saturn's whole sign counted inclusively from the natal Moon's sign, houses 12, 1 and 2: dashaflow (MIT, transit.py) and vedic-astrology-toolkit (AGPL-3.0-or-later, web/src/engine/saturn.ts) agree. Saturn is read at the as-of instant of the chart, not at birth. Only the house is given: no date of entry or exit and no earlier or later span. Read 2026-11-26. Geometry only."
  saturn-moon-5:
    name: { en: "Saturn in the houses 1, 2, 4, 8 and 12 from the Moon's sign" }
    kind: house-from
    subject: saturn
    instant: as-of
    references: [moon]
    houses: [1, 2, 4, 8, 12]
    cite: "vedic-astrology-toolkit; read 2026-11-26"
    source: "The five houses that vedic-astrology-toolkit (AGPL-3.0-or-later, web/src/engine/saturn.ts) counts from the natal Moon's whole sign: 12, 1, 2 as dashaflow does, and also 4 and 8. Saturn is read at the as-of instant of the chart. Only the house is given: no date of entry or exit and no earlier or later span. Read 2026-11-26. Geometry only."
sets:
  with-2:
    name: { en: "Mars 2, 4, 7, 8, 12; the arc; Saturn 12, 1, 2" }
    source: "The Mars list that PyJHora applies by default, the arc, and the three houses on which dashaflow and the toolkit agree for Saturn."
    rules: [mars-with-2, seven-in-arc, saturn-moon-3]
  core:
    name: { en: "Mars 4, 7, 8, 12; the arc; Saturn 12, 1, 2" }
    source: "The shortest Mars list, the arc, and the three Saturn houses."
    rules: [mars-core, seven-in-arc, saturn-moon-3]
  wide:
    name: { en: "Mars 1, 2, 4, 7, 8, 12; the arc; Saturn 1, 2, 4, 8, 12" }
    source: "The lists of vedic-astrology-toolkit for Mars and for Saturn, and the arc."
    rules: [mars-wide, seven-in-arc, saturn-moon-5]
```
`names.yaml` (the tradition's names for these placements) is **not drafted and not in the built-in pack**; it would be an optional file read only if the owner answers question 13 (b) or (c).
**If the owner strikes E3b** (question 12 (b)): both `saturn-moon-*` tables leave `rules.yaml`, they leave the three sets (which then hold two rules each), the parser drops the field `instant` and the second `body()` call, and the status's sections 4, 7.3 and 8.6 lose their Saturn lines; the SPEC text of E3a and E4 needs no change.

### 6.4 What each table is checked by in a test
| File | Check |
|---|---|
| `method.yaml` | the `data` list names nine files, all present; adapter `vedic`, id `vedic-default`, version still 1.0.0; the pack hash of the built-in pack equals the value of 5d-less builds (a regression value pinned in the build's first commit) |
| `ashtakavarga.yaml` | `default` names a table; the base table has 64 rows, each pair (target, from) once, targets and sources among the eight ids; every list strictly increasing and inside 1 to 12; each target's sum equals `totals` (48, 49, 39, 54, 56, 52, 39 and 49) and the seven add to 337; `libraries-form` resolved has 64 rows and the same totals and differs from `pvr-form` in exactly four lists, Moon from Moon, Moon from Mars, Moon from Jupiter and Venus from Mars, with the values of 3.2; on a fixed grid of 10,000 sign vectors both tables give row sums equal to `totals` and a sum of the twelve sums of 337; the six BAV and SAV vectors of section 7.1 and the probe of 7.2 |
| `rules.yaml` | `default` names a set; every set names existing tables; kinds among `house-from` and `all-in-arc`; references among `lagna`, `moon`, `venus`; subjects and arcs among the nine graha ids (arcs only `rahu` and `ketu`); houses inside 1 to 12, increasing, no repeat; `signs` 7; `instant` only `as-of`; `cite` at most 80 characters; the house arithmetic and the arc of 7.3 |
| hostile input | a reserved key (`__proto__`, `constructor`, `prototype`); an oversized table (200,000 values or 60 entries a map); an id that is not `^[a-z][a-z0-9-]{0,39}$`; a row sum that differs from `totals`; a row repeated or missing; a house of 0 or 13 or listed twice; a `base` that does not exist or names a base itself; a `default` that names a missing table; a set naming a missing rule; a rule of an unknown kind; a reference that is not one of the three; a `source` note over 600 characters |
| P2 | every name, cite and note of both files is scanned with the P2 word lists and the zh lint's list of rejected characters; outside the `source` notes the data holds none of: auspicious, inauspicious, lucky, benefic, malefic, strong, weak, good, bad, harm, danger, evil, severity, remedy, and **none of the tradition's names for these placements** (the strings listed in the test, kept out of this file's draft YAML) |
Not tested because it cannot be: that a wrong but valid list is wrong (a list that is valid and wrong cannot be caught by a parser: that is why 3.2 and 3.3 compared four repositories and the text, and why the totals and the book examples are asserted).

**Checked here, on the YAML exactly as written in this file** (`check_yaml.py`, the `mm-venv` Python): the result is in 7.6.

## 7. Golden fixtures (every vector is a test vector or computed; the label is on each)
Tolerances: counts are integers; the as-of instants are fixed instants named in each case. Every value is **computed, not a published value**, unless the label says **test vector** (printed in a repository's test file, from a book not read). **No published value of an Ashtakavarga chart was found or read.** The place used for the probe is a pair of coordinates (Ayodhya, 26.7922 N, 82.1998 E, UTC+5:30), not a person's place.

### 7.1 Test vectors of the point tables (a `pvr-form` match; the book not read)
Signs are 0-based (0 = Mesha). Each chart gives the signs of the Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn and the Lagna. **TEST VECTOR** from [PJ]'s `_ashtaka_varga_tests` (AGPL-3.0; the values are [PVR]'s) and COMPUTED here with `pvr-form`.
| Chart | Signs (Sun to Saturn, then Lagna) | Printed or computed rows | Result with `pvr-form` | Result with `libraries-form` |
|---|---|---|---|---|
| PVR chart 6 | 2, 11, 2, 2, 4, 0, 4, 5 | the eight rows below (printed) and the seven added `34, 25, 34, 25, 26, 25, 22, 29, 28, 30, 29, 30` | **all eight rows and the seven added equal the printed ones** | the Moon and Venus rows differ; the seven added is `34, 25, 34, 26, 26, 23, 23, 28, 28, 30, 30, 30` |
| PVR chart 7 | 9, 0, 8, 8, 6, 10, 0, 7 | the seven rows (printed) and the seven added `27, 24, 25, 26, 34, 35, 31, 28, 26, 26, 34, 21` | **equal** (the Lagna row, not printed, is `5, 3, 5, 3, 2, 6, 5, 2, 3, 5, 5, 5`, COMPUTED) | the seven added is `28, 24, 25, 26, 35, 36, 31, 27, 25, 26, 34, 20` |
| PVR chart 12 | 8, 9, 7, 8, 7, 1, 11, 5 | the seven added `24, 25, 31, 28, 27, 39, 33, 29, 26, 22, 28, 25` (printed) | **equal** | `24, 25, 31, 29, 27, 38, 34, 29, 25, 22, 27, 26` |
Chart 6 rows (printed, Mesha first): Sun `5,3,5,3,4,4,2,3,5,4,5,5`; Moon `3,2,5,3,6,3,4,5,5,5,3,5`; Mars `4,3,4,3,4,3,2,5,1,3,3,4`; Mercury `7,4,7,4,4,3,4,4,4,3,6,4`; Jupiter `4,3,5,6,3,7,4,3,5,6,5,5`; Venus `8,7,4,3,3,2,4,6,4,4,4,3`; Saturn `3,3,4,3,2,3,2,3,4,5,3,4`; Lagna `5,5,6,3,6,3,1,7,3,4,3,3`.
Chart 7 rows (printed): Sun `4,2,3,4,6,5,5,3,2,6,6,2`; Moon `6,3,5,3,5,5,6,3,3,4,4,2`; Mars `3,2,3,4,2,5,4,3,3,4,3,3`; Mercury `4,6,4,3,4,7,4,5,6,3,5,3`; Jupiter `4,4,3,5,6,5,6,4,6,4,3,6`; Venus `3,5,5,4,6,2,3,6,5,2,7,4`; Saturn `3,2,2,3,5,6,3,4,1,3,6,1`.
**Three vectors of the toolkit** (CH fixtures, AGPL-3.0-or-later with NOTICE; **COMPUTED by [CH]'s engine, not published**; the toolkit's labels "book example" were not checked against a published table). Their D1 signs (Sun to Saturn, then Lagna) and the seven added, both families:
| Vector | Signs | Seven added, `pvr-form` (equals the fixture) | Seven added, `libraries-form` (differs) |
|---|---|---|---|
| a | 10, 9, 6, 10, 3, 11, 11, 4 | `25, 31, 33, 28, 28, 21, 29, 38, 31, 32, 20, 21` | `25, 31, 35, 28, 27, 20, 29, 38, 31, 31, 21, 21` |
| b | 0, 10, 1, 0, 0, 0, 0, 0 | `25, 20, 28, 27, 28, 30, 19, 27, 31, 31, 48, 23` | `25, 19, 28, 27, 27, 31, 18, 27, 31, 32, 48, 24` |
| c | 5, 10, 7, 6, 2, 5, 4, 9 | `33, 24, 33, 30, 26, 23, 27, 29, 30, 24, 28, 30` | `33, 25, 33, 30, 26, 23, 26, 29, 30, 24, 27, 31` |
**Our Swiss backend reproduces the toolkit's D1 signs** (Lahiri, mean node, whole-sign Ascendant; the toolkit's own engine is Moshier): all ten points (eight sources and both nodes) in **3 of 3** vectors (`p2.ts`; no birth datum is written here). Six of six charts therefore give the printed or computed sums under `pvr-form` and a different sum under `libraries-form`.

### 7.2 The probe chart on our backend (COMPUTED, not a published value)
The probe of 5a section 7.4 (1990-01-15 06:30 UT, Lahiri, the place above), **re-run here** (`p1.ts`): Sun Makara, Moon Simha, Mars Vrischika, Mercury Dhanu, Jupiter Mithuna, Venus Makara, Saturn Dhanu, Lagna Mesha (signs 9, 4, 7, 8, 2, 9, 8, 0); Rahu Makara and Ketu Karka under both nodes. `pvr-form`, Mesha first:
| Sign | Sun | Moon | Mars | Mercury | Jupiter | Venus | Saturn | Lagna | Seven added |
|---|---|---|---|---|---|---|---|---|---|
| Mesha | 3 | 6 | 3 | 4 | 6 | 7 | 5 | 4 | 34 |
| Vrishabha | 3 | 3 | 4 | 7 | 5 | 3 | 3 | 4 | 28 |
| Mithuna | 5 | 5 | 6 | 4 | 4 | 2 | 3 | 4 | 29 |
| Karka | 5 | 4 | 1 | 3 | 3 | 4 | 3 | 3 | 23 |
| Simha | 4 | 3 | 3 | 4 | 5 | 6 | 3 | 2 | 28 |
| Kanya | 5 | 5 | 3 | 7 | 7 | 4 | 3 | 6 | 34 |
| Tula | 5 | 5 | 4 | 2 | 4 | 6 | 6 | 5 | 32 |
| Vrischika | 4 | 2 | 4 | 7 | 4 | 4 | 4 | 3 | 29 |
| Dhanu | 3 | 3 | 3 | 4 | 5 | 3 | 1 | 4 | 22 |
| Makara | 4 | 4 | 2 | 5 | 4 | 3 | 4 | 5 | 26 |
| Kumbha | 5 | 4 | 3 | 4 | 6 | 6 | 3 | 4 | 31 |
| Meena | 2 | 5 | 3 | 3 | 3 | 4 | 1 | 5 | 21 |
The column sums are 48, 49, 39, 54, 56, 52, 39 and 49 (the totals) and the last column adds to 337. With `libraries-form` the seven added is `33, 29, 29, 23, 28, 34, 32, 29, 22, 26, 30, 22`: it differs in Mesha, Vrishabha, Kumbha and Meena only (the Moon and Venus rows).

### 7.3 The rule-held lines: hand-worked geometry (COMPUTED, not a published value; `rules.py`)
House of Mars from a reference = `(Mars sign - reference sign) mod 12 + 1` (1 = the reference's own sign). "Held" is tested against each set's houses.
| Chart | Mars sign | House from the Ascendant, the Moon, Venus | Held under `core` (4, 7, 8, 12) | Held under `with-2` | Held under `wide` |
|---|---|---|---|---|---|
| probe | Vrischika | 8, 4, 11 | Ascendant (8), Moon (4) | Ascendant, Moon | Ascendant, Moon |
| PVR chart 6 | Mithuna | 10, 4, 3 | Moon (4) | Moon | Moon |
| PVR chart 7 | Dhanu | 2, 9, 11 | none | **Ascendant (2)** | Ascendant (2) |
| PVR chart 12 | Vrischika | 3, 11, 7 | Venus (7) | Venus | Venus |
The sets differ at chart 7 only: house 2 from the Ascendant. **The Moon-and-Venus references are searched whatever the place**: with no place the rows "the Ascendant" are not searched (`location_required`) and the Moon and Venus entries stand.
**The arc** (the seven grahas in the seven signs from a node, whole signs):
- PVR chart 7 (Rahu in Mesha, Ketu in Tula, the test vector's nodes): all seven lie in Tula, Vrischika, Dhanu, Makara, Kumbha, Meena, Mesha, i.e. the seven signs from **Ketu**: **held, arc of Ketu**; from Rahu: not held. The probe (Rahu Makara, Ketu Karka): neither arc holds (the Moon in Simha is outside the arc of Rahu; Jupiter in Mithuna is outside the arc of Ketu). PVR charts 6 and 12: neither.
- Synthetic, hand-worked (a test vector, no sky): the seven grahas in the signs 0, 1, 2, 3, 4, 5, 6 with Rahu in sign 0 and Ketu in sign 6: the arc of Rahu is the signs 0 to 6, which hold all seven, and the arc of Ketu is the signs 6, 7, 8, 9, 10, 11, 0, which do not hold the signs 1 to 5: **held for the arc of Rahu only**. With Saturn moved to sign 7: **neither**. With the seven in the signs 6, 7, 8, 9, 10, 11, 0 (Rahu 0, Ketu 6): **the arc of Ketu only**. (COMPUTED, `rules.py`.)
**Saturn from the Moon** (the rule reads only the house at an as-of instant; the probe's Moon is in Simha, sign 4; our Swiss backend, Lahiri, `p1.ts`; **computed, not published**):
| As-of instant (UTC) | Saturn's sidereal longitude | Saturn's sign | House from the Moon's sign | Held under `saturn-moon-3` | Held under `saturn-moon-5` |
|---|---|---|---|---|---|
| 2020-01-01T00:00:00Z | 267.2631 | Dhanu | 5 | no | no |
| 2024-06-01T00:00:00Z | 324.5501 | Kumbha | 7 | no | no |
| **2026-11-26T00:00:00Z** | 343.8986 | Meena | **8** | no | **yes (8)** |
| 2029-06-01T00:00:00Z | 23.6862 | Mesha | 9 | no | no |
The arithmetic for every Moon sign: the house is `(Saturn sign - Moon sign) mod 12 + 1`, so with the Moon in Mesha the twelve signs give the houses 1 to 12 in order (a unit test, hand-checkable). The instant is a fixed value named in the test, never "today".

### 7.4 What the provider tests also pin (counts, not fixtures)
Both options off: the payload, the Markdown in three languages and the cache key equal the 5a golden files (the blocks add no key); `pack.hash` equals the 5a value; the stored payload of a chart made before 5d is unchanged. `ashtakavarga` on: the keys of the block in order, the eight rows of twelve counts, `sav` the twelve sums; the same inputs give a byte-identical payload; `cacheKey` changes with `ashtakavarga`, `ashtakavarga_table`, `rule_held`, `rule_set`, the hash of each file, `withhold_place` (only when true), the as-of instant (already in the key) and the node (already). A place-free chart has the Moon and Venus entries of `rule_held` and the arc and Saturn entries, and an unavailable `ashtakavarga` with `location_required`. `withhold_place` gives `place_withheld` for both and removes the Ascendant's entries only.

### 7.5 Cross-checks: which agree and which do not
| Source | What it gives | Our check | Verdict |
|---|---|---|---|
| [PJ] and [CH] tables | the 64 lists plus eight Lagna lists | identical cell by cell (`tables.py`) | **agree** |
| [DF] and [JG] tables | the 56 planet lists | identical to each other; differ from the P-family in four lists | **disagree with the P-family** |
| [BPHS-2] chapter 66 | the lists as a complement | 758 of 760 (P), 656 of 664 (D) | the P-family agrees in the four split lists; two Mars cells differ for all |
| [PJ] tests, charts 6, 7, 12 | printed rows and sums | **all reproduced by `pvr-form`**, none by `libraries-form` | agree (test vectors) |
| [CH] fixtures | three sums | equal under `pvr-form`; our backend gives the same D1 signs | agree (computed by [CH]'s engine) |
| [PJ] and [CH] house sets for Mars | {2,4,7,8,12} and {1,2,4,7,8,12} | read from the code | differ; the collector's "default 4, 7, 8, 12" is the base constant only |
| [PJ] chart 7 pindas | the book's values | reproduced only with Kanya 5 and the Lagna sign occupied | open (3.7) |
| [PJ] chart 6 pindas | printed, not asserted | not reproduced by the eight variants | open (3.7) |

### 7.6 The check run
`check_yaml.py` (the `mm-venv` Python, `python -I`) parses the two files of section 6 as written in this file and the fixtures of section 7, and asserts: the 64 rows, each pair once; totals; the 337; the variant differs in exactly four lists and the same totals; every row of the probe table and the three PVR vectors and the three toolkit sums; every `source` note at most 600 characters and every `cite` at most 80; no tradition's pattern name, no `benefic`, `malefic` or other P2 word outside the `source` notes; no CJK character at all in the file; the sets name existing rules; the houses of every rule increasing and in range; the geometry of 7.3. Result: **993 checks passed, 0 failed** (run 2026-11-26 after the last edit of the two files). Among them: both tables have 64 rows, each pair once, every list increasing and inside 1 to 12, every target's sum equal to `totals` and the seven equal to 337; `pvr-form` equals the lists of [PJ] and [CH] and `libraries-form` the lists of [DF] and [JG] with the base's Lagna rows; the two differ in exactly four lists and six house-cells; on a fixed grid of 10,000 sign vectors both give row sums equal to `totals` and a sum of 337; the seven charts of 7.1 and 7.2 give the sums printed in this file under both tables, and the rows of charts 6 and 7 and the probe equal the rows printed in this file; every `source` note is at most 600 characters (the longest is 593) and every `cite` at most 80; no pattern name and no `bindu` or `rekha` anywhere in the two files (notes included) and no P2 word in the data outside the `source` and `cite` strings; no CJK character in this file; every set names existing rules; the houses of Mars and the arcs of 7.3 and the Saturn houses of 7.3. A wrong but valid table cannot be caught by a parser: that is what the comparison of four repositories and the text (3.2, 3.3) is for.

## 8. Applicability, the switch, payload, egress, the build notes

### 8.1 Applicability and the typed states
- **No change.** `CHART_NEEDS.vedic` is unchanged (`time: 'time'`, no gender, place optional): a person with no birth gets `BIRTH_REQUIRED`, a date-only birth `BIRTH_TIME_UNKNOWN`, an `approximate` time is computed and flagged, and the whole chart is `EPHEMERIS_UNAVAILABLE` on the astronomy-engine fallback (no sidereal zodiac, as in 5a). No gender is read.
- **No new `ChartErrorCode`, `ChartReason` or `REASON` entry.** A block that cannot be shown is `{ status: 'unavailable', reason }` inside the payload, and a block never fails the chart (the lesson of ADR-0121 decision 7, MM.4b correction C1).
- **Block reasons:** `location_required` and `place_withheld` (exist in the Vedic payload), `not_in_pack` (**new**: the active pack of the adapter has no `ashtakavarga.yaml` or no `rules.yaml`), `ephemeris_not_loaded` (exists in the Western payload; new to the Vedic one; the Saturn body at the as-of instant could not be computed). Each needs web text in en and zh-CN and a typed-state test with the exact `status` and `reason`.
- **Options at save:** `ashtakavarga_table` and `rule_set` are ids of the **active pack's** files, checked at save against it with `OPTION_INVALID` and a fixed sentence that echoes nothing (as `dasha_system`, ADR-0126 decision 7); a pack without the file refuses an id.

### 8.2 The switch and the settings (contract 5.3; ADR-0119, ADR-0120, ADR-0121 decision 1)
The Vedic group `charts.vedic` gains four keys: `ashtakavarga` (boolean), `rule_held` (boolean), `ashtakavarga_table` (an id of the pack's `ashtakavarga.yaml`), `rule_set` (an id of its `rules.yaml`). **No key has a default**: absent unless the person sets it, `null` clears it; the two ids are shown only while their switch is on, with a first option "Not set (the pack's default)". They count only while `charts.vedic.enabled` is true: with Vedic off nothing is computed. While a block is off: no key in the payload, no section, no prompt variable (a variable of a block that is off is missing with the reason `block_off`, as ADR-0121 decision 8), no sentence in the render, no `derived_charts` content, no MCP output. `explicitChartKeys`, `mergeCharts`, `chartsView`, the web Charts form (two switches and two selects inside the Vedic row) and the Composer list derive from the one constant of MM.3a. Not built: an operator environment variable.

### 8.3 Payload (proposal that R-5d words) and the hash that keeps the blocks-off output byte-identical
With both options off the payload is the 5a payload byte for byte (no key added). With a block on, its key sits **after `panchang` and before `library`** (`approximate_time` and `labels` keep their places): `ashtakavarga` first, `rule_held` second.
- `ashtakavarga`: `{ status: 'ok', table, hash, contributors: [sun, moon, mars, mercury, jupiter, venus, saturn, lagna], bav: [{ target, points: [12] }] for the seven grahas, lagna: { points: [12] }, sav: [12] }`, or `{ status: 'unavailable', reason }`. `points` and `sav` are counts, Mesha first.
- `rule_held`: `{ status: 'ok', set, hash, searched: [rule ids], held: [{ rule, kind, subject, reference, house } | { rule, kind, arc } ], not_searched: [{ rule, reference, reason }] }`, with `as_of` on a held entry of an `as-of` rule; or `{ status: 'unavailable', reason: 'not_in_pack' }`.
- `options` gains `ashtakavarga`, `ashtakavarga_table`, `rule_held`, `rule_set` **only while set**; `labels` gains the graha, reference and rule names the render needs (a label is a name, never a meaning).
- **The hash trap (found here by reading `chart-data-vedic.ts`).** The loader's `hash` is `contentHash(docs)` over the **seven** files in `FILES`; the loader refuses a pack that lacks any of the seven. If the two new files joined `FILES` or the hash, then **every** Vedic payload (`pack.hash`) and cache key would change even with the blocks off, and every pinned 5a golden value would change: contract 5.9 point 8 and 2.3 ("any existing provider's output") say stop. So the build must do what ADR-0121 decision 3 did for the Western pack: **the pack stays 1.0.0; `pack.hash` stays the hash of the seven files; the two new files are optional, are read only while their option is on, and their own content hash enters the key and the payload (`hash` of the block) only while the option is on; `schools.yaml` is not edited** (a school is a row of `schools.yaml`, which is hashed; so the variants are rows of the new files chosen by `ashtakavarga_table` and `rule_set`, as ADR-0121 did with `lot_set` and `sect_rule`). Owner questions 17 and 18.

### 8.4 The render and the redaction trap
Two Markdown sections after `panchang`: `## Ashtakavarga` and `## Rule held`, each present only while its option is on, in the order of the payload, then the footer exactly `Computed by vedic v1. This is a calculation, not an interpretation.` (the provider version stays 1, as 12.4's block options leave it, because with both options off the 5a render is unchanged and a block is an option and not a new output of the old call: a drafting choice). The sections are prompt variables `{{vedic.ashtakavarga}}` and `{{vedic.rule_held}}`.
**The redaction trap** (5a section 8.4: the redactor's phone pattern turns a run of 8 to 15 digits with up to two separators into `[phone]`): the table of points puts **each number in its own cell** (a run of single digits separated by ` | ` is left alone by the pattern), an instant is written only in its `T` form (`2026-11-26T00:00:00Z`), and no two numbers of a rule-held line are separated by a space alone (a line has the house number, the version `1.0.0` and a date in its note, each set apart by words or punctuation). The sample strings of this section were run through the redactor's `stripPhones` here (`p3.ts`) and none changed, a lone ISO date and the `T` form included. A test renders a chart with both blocks on under `pseudonymize` with `keep_birth_data` and expects no `[phone]`.
Sample (the probe, `pvr-form`; **computed, not a published value**; the Saturn line is the instant of 7.3 under the `wide` set):
```
## Ashtakavarga (pack vedic-default@1.0.0, table pvr-form)
| Sign | Sun | Moon | Mars | Mercury | Jupiter | Venus | Saturn | Lagna | Seven added |
|---|---|---|---|---|---|---|---|---|---|
| Mesha | 3 | 6 | 3 | 4 | 6 | 7 | 5 | 4 | 34 |
| Vrishabha | 3 | 3 | 4 | 7 | 5 | 3 | 3 | 4 | 28 |
(ten more rows)

## Rule held (pack vedic-default@1.0.0, set wide)
Searched: mars-wide, seven-in-arc, saturn-moon-5
- Mars is in house 8 from the Ascendant, counted by signs (pack vedic-default@1.0.0, rule mars-wide, source: vedic-astrology-toolkit; read 2026-11-26)
- Mars is in house 4 from the Moon, counted by signs (pack vedic-default@1.0.0, rule mars-wide, source: vedic-astrology-toolkit; read 2026-11-26)
- Saturn, at 2026-11-26T00:00:00Z, is in house 8 from the Moon, counted by signs (pack vedic-default@1.0.0, rule saturn-moon-5, source: vedic-astrology-toolkit; read 2026-11-26)
```
The words of the section are names and numbers: "points", "Seven added", "searched", "rule held". A rule that did not hold gets no line, and the section carries no count (question 15).

### 8.5 Egress (contract 5.5) and the place gate
- **Both blocks live inside the Vedic payload**, so they add **no egress site** and pass the chart gate with the chart (profile `none`, or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`) at the five sites of 5a section 8.5. They are birth data (signs of the grahas and the as-of sign of Saturn).
- **`ashtakavarga` is place-derived** (the Lagna is a source of every table): it also passes the place gate; without it `{ status: 'unavailable', reason: 'place_withheld' }`, nothing is computed from the place, and no part is replaced by a place-free reading (no seven-source table is offered: it would not be the table).
- **`rule_held` is gated rule by rule and reference by reference**: a reference `lagna` needs the place gate; the references `moon` and `venus`, the arc and the Saturn rule read no place and are searched whatever the gate says (a test per profile). The gate-matrix test of 5a (10 profiles by `sunrise` and `midnight` by the 5 sites) is extended with both blocks on, **including the mutation of reverting the bundle's stored-snapshot filter**, which still covers these keys because `vedic` already joined `PLACE_GATED`.
- The as-of instant of the Saturn rule is the instant of `running` (12.4's transit instant); it enters no new site.

### 8.6 The build notes
- **Registration:** none (no new id); the 5a registration guards stay green. Tests that gain a row by design: none of the enumerating ones (`snapshot.test.ts`, the pack-folder count: the folder count is unchanged, no pack is added); **one pack test changes by design**, `vedic-pack.test.ts` line 69 (the `method.data` list and the folder listing gain `ashtakavarga.yaml` and `rules.yaml`). The pack folder gains two files.
- **Web:** `VedicChart.svelte` gains two sections of tables (the 12-row points table and the list of lines), the Vedic row of the Charts form two switches and two selects, strings in `charts` and settings (en, zh-CN, zh-TW generated). **No picture, no print view, no (i) button, no glossary** (question 19). The table has a header row, a row header (the sign) and a caption; at 390 px it scrolls inside its own region (as the 5a dasha table).
- **Docker:** a built-in asset (two files): rebuild the image on OrbStack, boot it read-only, run the chart smokes and extend `docker-vedic-smoke.mjs` with both blocks on for the probe (the row sums of 7.2 and the three lines of 7.3).
- **e2e:** a new file beside `mm-vedic.spec.ts` (do not rewrite it): switches on, the two sections appear, the table row sums, a place-free person, the tab unchanged with both off.
- **Order of the build (each its own commit series):** 5d.1 the pack loader and `ashtakavarga` (E3a part 1), 5d.2 `rule_held` for `house-from` and `all-in-arc` (E3a part 2), 5d.3 the `as-of` rule (E3b). 5d.4 reductions and 5d.5 pindas only if the owner asks (question 8).
- Cost: 4 to 5 days (contract 4).

## 9. The wording (P2)
**What the render shows** (names and numbers; no sentence about a meaning): a heading with the block's name, the pack and the table or set; the table of points; the list of the rules searched; one plain sentence for each rule that held, ending with the pack, the rule and a short source. **Strings the product refuses to carry, in this version and any later one:** a sentence about what a count, a sum, a table, a placement or an arc means for a person; a row total, a grand total, a mark on a sign, a ranking, a threshold on the seven added; the tradition's name for any of the three placements and their sub-names (section 3.8); the words "dosha", "affliction", "cancelled", "exception", "severity", "remedy" and every word of the P2 lists; a count of rules held; a "not held" line. "Points" is the tradition's table in plain words, never "good" or "strong" marks.
**Strings that need a native reader** (to be added to `docs/WORDING-REVIEW.md` as "MM.5d" when built; that file is not edited here). Candidates are suggestions, not decisions:
| String (en) | Where | Concern |
|---|---|---|
| "Ashtakavarga" (tab heading, Settings switch) | tab, copy | the tradition's name used as a plain label; a transliteration |
| "Points" and "Seven added" | table | plain words for the 1 of a table and for the column of sums; the word "point" avoids the two translations' conflict (3.4); a native reader chooses |
| "Rule held" and "Searched" | tab | the contract's own phrase; "rule" as geometry; the zh must not read as a rule of conduct |
| "Mars is in house 8 from the Ascendant, counted by signs" | line | the same sentence with the other graha names; "counted by signs" explains why the number can differ from the Houses row under equal houses |
| "from the Moon", "from Venus", "from the Ascendant" | line | reuse the Vedic tab's graha and Lagna words (the 5a review) |
| The set names and the rule names | pack data | English ids and names only in the pack; zh shows them in English (as ADR-0121 decision 10) |
| Fix texts: "Add a birth place for the Ascendant row" (`location_required`), "Not shown: the birth place is not part of this export" (`place_withheld`), "This pack has no Ashtakavarga table" (`not_in_pack`), an `ephemeris_not_loaded` sentence for the Saturn line | tab | zh |
| The settings hint "While it is off, nothing changes" | form | reuse the existing string |

## 10. Contract corrections and departures (proposed text; the contract is an agent-owned file and is not edited here)
**Correction to the evidence note** (not to the contract): A1 section 11 gives PyJHora's default Mars houses as [4, 7, 8, 12]. `manglik()` takes `include_2nd_house=True` and `include_lagna_house=False` by default and every call site read uses them: the effective default is **{2, 4, 7, 8, 12}** and [4, 7, 8, 12] is the base constant (3.8). The three sets are owner question 9.
`docs/handoffs/mm-contracts.md` section 6.6, "5d" (old, then new):
- **The 5d paragraph.** Old: "**5d Ashtakavarga and rule-held lines.** Bindu tables as a pack. The placement facts that the tradition's checks rest on are shown as **"rule held" lines that state only geometry**, with pack and source ("Mars is in house 7 from the Ascendant (pack ..., source ...)"), **without the tradition's pattern name** (Q21 default). No severity, no remedy, no verdict, no total." New: "**5d Ashtakavarga and rule-held lines**, two blocks of `vedic`, not a new chart id. Options in the Vedic group, none with a default: `ashtakavarga` and `rule_held` (booleans), `ashtakavarga_table` and `rule_set` (ids of rows of the pack's two new optional files `ashtakavarga.yaml` and `rules.yaml`; the files are not part of the pack hash and `schools.yaml` is not edited, so a chart with both switches off is byte-identical). **Points by sign**, as a pack: the 64 lists of houses that give a point and the twelve counts of each of the seven grahas and of the Ascendant, with the twelve sums of the seven; place-derived (the Ascendant is a source of every table). The reductions, the pindas and the prastara are later sub-steps if the owner asks. **Rule held**: lines that state only geometry, with the pack and a short source ("Mars is in house 7 from the Ascendant, counted by signs (pack ..., rule ..., source ...)"), **without the tradition's pattern name** (plan Q21 default; the owner decides whether a name may ever be shown, 5d question 13). A rule that did not hold gives no line. No severity, no remedy, no verdict, no count and no total."
- **Contract 5.9, point 8** (existing tests unchanged): add "A block option added to an existing provider keeps the pack's hash, the payload, the Markdown and the cache key byte-identical while it is off: a new pack file of the provider's adapter is optional and outside the hash (ADR-0121 decision 3, 5d section 8.3)."
- **Contract 5.1 or 6.6**: add to the Vedic options "the blocks `ashtakavarga` and `rule_held` and their ids" so the next reader finds them.
- **Departures from the contract's wording, each from this evidence:** (a) the options are two switches and two ids (the contract names none); (b) "point" for "bindu"; (c) "counted by signs" added to the line; (d) the as-of rule reads a second instant (the contract names none; the Western transit is the precedent); (e) `schools.yaml` is not edited (the contract says "schools" in general).

## 11. Owner questions (each with a recommended answer; stops first)
1. **LICENCE STOP (contract 2.3): the 64 lists.** The same stance as 5a question 1, asked again because the owner's answer covered 5a's tables. Facts: the lists were read in four repositories (two AGPL, two MIT) that hold two forms of them, and checked against an English BPHS text of unknown rights; the Sanskrit is ancient; no sentence of any edition is copied; the worked examples are a book's (not read) as an AGPL test file prints them, used as test vectors. **(a)** ship the lists as facts with each table's `source` note and no translated sentence; read the Sanskrit chapter 66 in a public-domain edition as a follow-up; **(b)** hold the block until that edition is read; **(c)** hold it. **Recommended: (a).**
2. **The default table and the variant.** `pvr-form` (the form that reproduces three printed examples, and that the English text agrees with in the four split lists) default; `libraries-form` (two MIT libraries) a row of the same file chosen by `ashtakavarga_table`. **(a)** as stated; **(b)** `libraries-form` the default; **(c)** one table only (`pvr-form`). **Recommended: (a).**
3. **The two Mars cells where the English text differs from all four tables** (Mars from Venus house 2, Mars from Saturn house 5; the text implies 41 points for Mars against 39). **(a)** ship the tables as they are, the difference recorded in the `source` note; **(b)** add a third table with the text's two cells. The Sanskrit was not read. **Recommended: (a).**
4. **The word for the mark.** Two translations use "bindu" for opposite marks. **(a)** "point" in the render and the pack, no word for the other mark; **(b)** "bindu" for the 1; **(c)** "bindu" for the 0. **Recommended: (a).**
5. **The Lagna.** In as a source of every table (the totals need it); its own table shown as an eighth column beside the seven and **not added** to the twelve sums (337). **(a)** as stated; **(b)** an option `sav_with_lagna` that adds it (386, [PJ]'s option, default off); **(c)** no Lagna column. **Recommended: (a).**
6. **No place.** The whole `ashtakavarga` block is unavailable without a place (`location_required`), and withheld with `place_withheld`. **(a)** as stated; **(b)** a seven-source table without the Lagna (not the tradition's table: not recommended). **Recommended: (a).**
7. **What the table shows.** **(a)** the twelve counts of each of the seven grahas and of the Lagna, and the twelve sums of the seven, with **no row total, no grand total, no mark on a sign and no threshold**; **(b)** also the row totals. **Recommended: (a).**
8. **Reductions, pindas and the prastara.** Not built: the trikona rule for two zeros ([DF] differs from the text), the mixed case of ekadhipatya (replacement or subtraction), which signs count as occupied, Kanya 5 or 6 and the graha multipliers are unresolved, and the two printed pinda examples disagree with each other (3.7). **(a)** not now; if the owner wants them, sub-steps 5d.4 and 5d.5 with their own questions answered and a round; **(b)** build them now with [PJ]'s reading (trikona by the text, replacement, the Lagna sign occupied, Kanya 5) as the default and the others as rows; **(c)** never. **Recommended: (a).**
9. **The Mars house set.** Three sets are in use (3.8): {4,7,8,12} (PyJHora's base constant), {2,4,7,8,12} (PyJHora's function default), {1,2,4,7,8,12} (the toolkit). No source's effective default is {4,7,8,12}. **(a)** `with-2` default; `core` and `wide` are rows chosen by `rule_set`; **(b)** `core` default; **(c)** `wide` default; **(d)** one set only. **Recommended: (a)** (the intersection of the two sources' effective defaults).
10. **The references for Mars.** PyJHora counts one reference at a time (the Ascendant by default), the toolkit all three. **(a)** the Ascendant, the Moon and Venus together, a line for each that held; **(b)** the Ascendant only. **Recommended: (a).**
11. **The node arc** (single source, whole signs). **(a)** ship it, labelled single-source in its `source` note; **(b)** hold it until a second source or a degree-based reading is read. **Recommended: (a).**
12. **Saturn from the Moon** (the only rule that reads a second instant, the as-of instant of `running`; houses only, no dates). **(a)** ship it, houses 12, 1, 2 by default and 4 and 8 in the `wide` set, as the separate edit E3b so that striking it leaves a consistent SPEC; **(b)** hold it: both `saturn-moon-*` tables, their place in the three sets and the `instant` field of the parser then go too (6.3). **Recommended: (a).**
13. **CONTRACT 2.3 STOP, plan Q21: may the tradition's names for these placements ever be shown?** The sources name them (3.8). **(a)** never in the output; no `names.yaml` in the built-in pack; the pack's notes carry none; **(b)** an optional `names.yaml` read only if a person's own pack has it (as Human Design's), absent from the built-in pack; **(c)** built-in names shown beside the geometry. **Recommended: (a). Default: no.**
14. **Exceptions and cancellations** (PyJHora's list on by default; the toolkit's three cancellations): they exist to cancel a verdict that this block never gives. **(a)** not built, and said so in the status; **(b)** built as further geometry lines (more rounds). **Recommended: (a).** A consequence the owner should know: a source's yes-or-no output for the Mars placement is **not** what a line of this block means.
15. **CONTRACT 2.3 STOP (wording that could read as a verdict, which the plan and contract 6.6 do not settle): a rule that did not hold.** **(a)** no line; the section lists the rule ids it searched and counts nothing; **(b)** also a "not held" line for each (an absence stated as a fact, which reads as a verdict); **(c)** no list of searched rules either. **Recommended: (a).**
16. **The line.** "Mars is in house 7 from the Ascendant, counted by signs (pack ..., rule ..., source ...)": **(a)** as stated ("counted by signs" because the Houses row under `equal` can differ); **(b)** the contract's shorter form. **Recommended: (a).**
17. **The pack version and hash** (the mirror of 4b question 11). **(a)** the pack stays 1.0.0; `pack.hash` stays the hash of the seven files; the two new files are optional, outside it and enter the key only while a block is on; the one existing assertion that lists the pack's files (`vedic-pack.test.ts` line 69) gains the two names, by design; **(b)** bump to 1.1.0 (the recorded `pack` and the key change and the pinned 5a golden values move; a **contract 2.3 stop** and a round of its own). **Recommended: (a).**
18. **Variants as options, not schools.** `schools.yaml` is one of the hashed files; a school is a row of it. **(a)** `ashtakavarga_table` and `rule_set` (ids of rows of the new files, as ADR-0121's `lot_set`); **(b)** true schools (an edit of `schools.yaml`, which is question 17 (b)). **Recommended: (a).**
19. **A glossary, an (i) button and a Background** for the two blocks: they need meanings, which this step does not write. **Recommended: none in this slice** (contract 5.6); the tab shows no (i) without a term behind it.
20. **The option names** `ashtakavarga`, `rule_held`, `ashtakavarga_table`, `rule_set` and the table and set ids are proposals. **Recommended: as drafted.**
21. **Round R-5d itself** (E3a the blocks, the options and the fixtures; E3b the as-of rule, strikable alone; E4 the 12.8 pack bullet; E2 and E8 not needed). The text is drafted on the recommended answers; it anchors on lines of 12.13 and 12.8 that R-5a created (applied). **Authorisation sentence:** "Round R-5d of docs/handoffs/mm-spec-proposal.md: E3a, E3b, E4, applied exactly as drafted." Without the as-of rule: "...: E3a, E4, applied exactly as drafted." Do not build before it.

## 12. What was not verified
- **The Sanskrit text** of BPHS chapters 66 to 72 (in no form): the English OCR was read by hand; the cause of the two Mars cells is not established; no public-domain English translation was located.
- **The book** of P. V. R. Narasimha Rao and B. V. Raman's books: their values are only as [PJ] and [CH] transcribe them. [PJ]'s printed chart 6 pindas were not asserted by [PJ] and are not reproduced here; the chart 7 pindas disagree with [PJ]'s own computed values for Jupiter.
- **The source of the D-family table** (dashaflow, jyotishganit) was not identified.
- **The toolkit's "book example" labels** were not checked against a published table. Its three vectors are computed by its engine.
- **The classical forms of the three placements.** The sources' web citations (several tradition websites cited in [CH]'s comments) were not read; a degree-based arc and other readings were not read; no classical text was read for any of the three rules; the cancellation and exception conditions were listed from [PJ]'s docstring only in part and are not built.
- **The common convention** of the Mars house set, the references and the Saturn houses: no survey and no source states it.
- Not run: any test of the repository, `corepack pnpm check`, Docker, a browser. Nothing is built. The glossary, the guide and the WORDING-REVIEW entries are not written. The Western and Vedic providers were not run beyond the two backend scripts of section 7.
- The licence facts of 3.9 are as the collector and this step read them on 2026-11-26; no register was searched; no lawyer was asked.
- Not read, by the brief: any commercial astrology SDK or its documentation.

## 13. Licence notes and attribution strings (for the pack's `ATTRIBUTION.md` and `docs/ATTRIBUTION-deps.md` when built; not applicable until the owner answers question 1)
| Source | Licence | Used for |
|---|---|---|
| Brihat Parashara Hora Shastra, English (R. Santhanam, 1984; an edition of an unnamed translator) | in copyright / unknown | the counts of chapter 66 read as facts and compared cell by cell; no sentence copied (question 1) |
| PyJHora | AGPL-3.0 | the 64 lists plus eight Lagna lists compared as text; the worked examples as test vectors; the house set and the arc as read; no code or text copied |
| vedic-astrology-toolkit (Chethan) | AGPL-3.0-or-later plus NOTICE | the same lists, the house set with three references, the five Saturn houses, three computed vectors (signs and sums only); no code copied; attribution "Originally created by Chethan" given |
| dashaflow, jyotishganit | MIT | the second form of the four lists; the three Saturn houses; no code copied |
| P. V. R. Narasimha Rao, Vedic Astrology: An Integrated Approach (the book that [PJ]'s test file transcribes) | in copyright | the numbers of three worked examples as test vectors; the book not read |
| Wikipedia | CC BY-SA 4.0 | a pointer only; no text in the pack |
**Draft attribution paragraph for the pack's `ATTRIBUTION.md`:** "The Ashtakavarga lists of this pack (for each of eight targets and each of eight sources, the houses counted from the source's sign that give a point) are facts given in the classical Brihat Parashara Hora Shastra (chapter 66) and found in the open-source calculators PyJHora (AGPL-3.0), vedic-astrology-toolkit (AGPL-3.0-or-later; originally created by Chethan) and, in a second form of four lists, dashaflow and jyotishganit (MIT), which were read as text; no code, comment or sentence of any of them or of any translation is copied. Three printed examples of a book by P. V. R. Narasimha Rao, as a test file of PyJHora transcribes them, are used as test vectors. The rule tables (the houses of Mars and of Saturn counted from a reference, and the arc of the nodes) are geometry that the same calculators apply; the pack holds names and numbers only, and nothing says what a count or a placement means."

## Build (2026-11-26)
Decisions and deviations: `docs/adr/0130-mm5b-5d-vedic-blocks.md`. The two slices were built together because both extend the Vedic provider. SPEC 12.13 and 12.8 (R-5b and R-5d, applied 2026-11-26, `spec-edit-log.md`) are the text built to; the owner answered the questions as recommended.

### What exists
| Area | Where |
|---|---|
| Core | `packages/core/src/providers/{vedic-vargas.ts, vedic-ashtakavarga.ts, vedic-blocks.ts, vedic-blocks-data.ts}`, the wiring in `vedic.ts`, `vedic-render.ts`, `chart-data-vedic.ts`, `types.ts`, `domain/settings.ts` (seven options, no defaults) (commits de0d309 and e57df2f); the byte-identity goldens `fixtures/providers/golden/vedic-blocks-off/` and `vedic-blocks-off.test.ts` |
| Pack | `packages/packs/methods/vedic-default/{vargas,ashtakavarga,rules}.yaml`, the new `method.yaml` data list and `ATTRIBUTION.md`; `vedic-pack.test.ts` (its 'seven data files' pin gains the new files by design); the pack hash stays that of the seven old files |
| Server | `context/chart-packs.ts` (`CHART_VARGA_SET_UNKNOWN`, `CHART_VARGA_RULES_UNKNOWN`; the table and rule-set ids give `OPTION_INVALID`), `packs/chart-choices.ts` (four lists), `context/charts.ts` (per-group block variables with `block_off`), tests `vedic-blocks-{settings,identity,gate,states,vectors}.test.ts` (122) (commit c09e65a) |
| Web | `charts/VedicChart.svelte` (three sections after the panchang: `data-section` `vargas`, `ashtakavarga`, `rule-held`), `payload.ts`, `ChartsForm.svelte` (three switches and four selects), the Composer, en and zh-CN (commit e64ccba) |

### Proof
- With the blocks off the Vedic payload, the three renders and the cache key are byte-identical to before (goldens recorded from the untouched code, before any edit); core and packs 5,698 tests (three rectify timeouts at load 50 pass alone); server area 2,392 tests (four hook timeouts at load 30 pass alone); web area 1,581 of 1,582 (one existing Feng Shui composer 1-second timeout at load 30, a flake); `tsc`, Biome, `pnpm guard`, `check-user-scope` green; the place-gate mutation (`placeOk ||` to `true ||` in `bundle.ts`) makes two gate tests fail.
- The 5d default point table reproduces the three printed PVR charts exactly (BAV and SAV); the totals 48, 49, 39, 54, 56, 52, 39 and 337 hold.

### Not run or not done
Firefox, WebKit, a real phone and a screen reader; the reductions (trikona, ekadhipatya) and the pinda multipliers, D5, D6, D8, D11, any pattern name (by decision); a glossary.

### E2E and Docker (done, second pass)
`e2e/tests/mm-vedic-blocks.spec.ts` (14 tests; with `m61-a11y`, `m61-chart-packs` and `mm-vedic` 98 passed and 8 skipped with `--repeat-each=2`; the skips are the env-gated screenshot walks) and `scripts/docker-vedic-blocks-smoke.mjs` (76 checks: D9 Moon Tula and Ascendant Mithuna, the point totals 48, 49, 39, 54, 56, 52, 39 and 49 for the Ascendant, the seven added summing to 337, the Mars line, and clearing back to byte-identical) on `seshatlas:mm5bd`; the eleven regression smokes (vedic, kp, numerology, feng-shui, human-design, hebrew, western-blocks, western-timing, chart-style, guide, mesoamerican) OK. **A real bug was found by the e2e work and fixed:** `ChartsForm.svelte` read `v0` once, so a block turned on, saved, turned off and saved again in the same form session sent nothing and the server kept computing it; the form now tracks what was saved (`vdVargasSaved`, `vdAvSaved`, `vdRuleHeldSaved`) and a unit test pins the clearing nulls.

