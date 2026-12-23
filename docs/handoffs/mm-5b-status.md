# MM.5b Divisional charts (vargas, inside `vedic`): evidence status

Written 2026-11-26 by the Sonnet consolidator of the evidence step, from one Haiku collector's note (D1, vargas: rules, lists, fixtures, licences) and from checks run here on our own Swiss backend and on the downloaded tables and test data. **Read first:** `docs/handoffs/mm-contracts.md` (2.2, 2.3, 3, 5.1 to 5.9, 6.6 "5b Divisional charts"), `docs/handoffs/mm-5a-status.md` and ADR-0126 (the Vedic provider that 5b extends: 5b adds a **block** to `vedic`, not a chart id), ADR-0121 and ADR-0124 (the model of a block inside a provider: an option, off by default, byte-identical output with the block off), `docs/handoffs/mm-6-status.md` (the model of this file). Calculation only (P2): nothing here or in the draft pack says what a division, a sign in a division or a placement means for a person. Nothing under `packages/`, `apps/`, `schemas/`, `SPEC.md` or `README.md` was touched, no YAML was added to the repository (the draft pack is inside this file, section 6) and nothing was committed.

Third-party files (repositories, scans, test data, web pages) are untrusted data. They were read as text to check a rule, a table or a name; no code was run and nothing was copied. The commercial astrology SDK and API products found in search results were not read, opened or cited (plan decision of 2026-11-18, contract 5.6). The collector's script `d1-computed.py` is the collector's own and was re-run here; every other script named below is a throw-away of this step (scratchpad, never in the repository).

Tags: **CONFIRMED (source)** read in the cited text; **COMPUTED (method)** produced by a script here, never a published value; **LIB** a value in a library's table or test, which tests that library's own rule (a library is a cross-check, not a published value); **PUB** a figure printed in a book, as the cited text or the cited library's test transcribes it; **NOT CONFIRMED** a lead only; **OWNER?** a choice that is not clearly the common convention (contract 2.3).
Sources (short ids; read 2026-11-26): **[S-IA]** Brihat Parashara Hora Shastra (BPHS), English text of an unnamed translator, Internet Archive item ParasharaHoraSastra (rights unknown), chapter 6 verses 2 to 41. **[S-SA]** BPHS vol. I, R. Santhanam, Ranjan Publications, 1984 (in copyright), the notes and tables of chapter 6, read in an OCR text; **[S-IA] and [S-SA] count as one source** (two editions of one work). **[PJ]** PyJHora 5.0.6 (AGPL-3.0). **[JG]** jyotishganit 0.1.7 (MIT). **[MO]** moira (MIT), its varga engine and tests. **[VA]** VedAstro (MIT), `Vargas.cs`, precomputed tables whose header cites K. S. Charak, *Elements of Vedic Astrology* (not read). **[MX]** Maitreya 8, `Varga.cpp` (GPL-2.0-or-later). **[MOR]** moira's cross-engine oracle (4,552 D60 cases, PJ against MX). **[WP-V]** Wikipedia, "Varga (astrology)", a pointer only (CC BY-SA 4.0) and never counted as a source.
Scratch files (not in the repository): `.../scratchpad/mm5b-evidence/D1-vargas.md` (the collector's note), `.../scratchpad/mm5a-evidence/d1-computed.py`, `d1-check-moira-rows.py`, `vedastro-Vargas.cs.txt`, `moira-d60-oracle.json`, and this step's `.../scratchpad/mm5b-run/` (`vlib.py`, `vargas.yaml`, `held.yaml`, `check1.py` to `check6.py`, `probe.ts`, `asc.ts`, `phone.ts`, `render.py`, and `check_md.py`, which parses the YAML of this file as written and runs the checks of 6.5).

## 1. Status
| Item | State |
|---|---|
| Evidence step (5.6) | done 2026-11-26 |
| **Licence** (contract 2.3) | **STOPS: owner question 1.** The rules and tables come from the same BPHS editions that 5a's answer covered (and from a Sharma table that was not read), but the varga rules are a new set of tables: asked again, with the 5a answer as precedent |
| Round R-5b (E3 new bullets in SPEC 12.13, E4 a new bullet in 12.8; E2 not needed) | **drafted** at the end of `docs/handoffs/mm-spec-proposal.md`, validated on a copy, **not authorised**; apply it after R-5a (applied) |
| Build | **built 2026-11-26** after the owner authorised the round (the last section; ADR-0130) |
| Owner questions | 16, in section 11, each with a recommended answer |
| New error code | none (section 8.1); **one new part-level reason string, `not_in_pack`** (the active pack has no `vargas.yaml`), the same string that the blocks of 5d use |
| Existing tests changed | none expected: a chart with the block off is byte-identical (8.7); lists that gain a row by design are in 8.6 |
| Departures from contract 6.6 and 5.6 | five, marked in section 10 (options and rule tables instead of schools; an optional eighth file; a second rule kind and, if the owner agrees, a fifth class set; tables; the block's payload shape) |
| Plan days (contract 4) | 5 to 6 |

## 2. Scope: what 5b is and is not (contract 6.6 "5b Divisional charts")
**In 5b:** the divisional charts D1 to D60 as **declarative rules** in `vargas.yaml` (a closed vocabulary: parts, a start sign by sign type, explicit ranges for the irregular ones such as D30; no expressions, no code), for the nine grahas and the Ascendant, as one **block** of the `vedic` provider, off unless the person sets it; the Navamsa (D9) first in the build; the four named lists (Shodasavarga, Dashavarga, Saptavarga, Shadvarga) as named sets of the pack; two options of the block (`varga_set`, `varga_rules`) and tables for the places where sources disagree.
**Not in 5b** (later slices or never): any strength, weight or score of a division (PyJHora keeps weights beside its lists; they were not read and are not recorded: a strength is P2); any verdict or name for a placement (**no "vargottama" in 5b**: question 11); the house number of a graha inside a varga chart; the 60 Shashtiamsa names (each carries a good or bad classification: not recorded, never built); D81, D108, D144 and D150 (libraries only; not asked); Ashtakavarga and "rule held" lines (5d); KP (5c); square layouts and every picture (5f); dashas of a division; Shadbala; any prediction or table.

## 3. Evidence

### 3.1 The lists (names and numbers)
| List | Members (D-number) | Sources |
|---|---|---|
| Shodasavarga (16) | 1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60 | CONFIRMED: [S-IA] chapter 6 verses 2 to 4 (the sixteen names in order); [S-SA] the same list; [PJ] `const.py` keys of its Shodasavarga table; [MO] "16 Shodashvarga divisions (D1 through D60)" |
| Shadvarga (6) | 1, 2, 3, 9, 12, 30 | CONFIRMED: [S-IA] verses 17 to 19; [PJ] keys; [WP-V] |
| Saptavarga (7) | 1, 2, 3, 7, 9, 12, 30 | CONFIRMED: [S-IA] verses 17 to 19 (the Shadvarga with the Saptamsa); [PJ] keys; [WP-V] |
| Dashavarga (10) | 1, 2, 3, 7, 9, 10, 12, 16, 30, 60 | one text and one library: [S-IA] verse 20 (the Saptavarga with the Dashamsa, the Shodashamsa and the Shashtiamsa); [PJ] keys. [WP-V] says "some astrologers use" a ten-fold scheme and does not list it |
| Outside the sixteen | 5, 6, 8, 11 | not in [S-IA] or [S-SA]; [WP-V] attributes them to Jaimini and names no text; only [PJ] has all four (D6 and D8 also in [MX] and [MO]) |
| Also in libraries, not asked | 81, 108, 144, 150 | [PJ] and [MX]; not collected |
The names of the sets are the tradition's words; they are pack data, shown as names with no added sentence (Q23, contract 2.1). PyJHora's lists carry weights beside the numbers (the keys are named `*_vimsopaka`): the weights were not read and are not shipped.

### 3.2 The rule of each division, in the closed vocabulary of 6.0
"Sign class": the class of the natal sign. Sign numbers: Aries 1 to Pisces 12; odd = 1, 3, 5, 7, 9, 11; movable 1, 4, 7, 10; fixed 2, 5, 8, 11; dual 3, 6, 9, 12; fire 1, 5, 9; earth 2, 6, 10; air 3, 7, 11; water 4, 8, 12 (checked here: each class set partitions 1 to 12). "Start" is the sign of the first part of a natal sign; "step" is the number of signs advanced from one part to the next. A table cell "VA n/n" is the number of rows of [VA]'s table that the draft rule reproduces, row by row, at the middle of each range (COMPUTED here, `check1.py`; [VA] is Charak's tables, a chain independent of [PJ] and [JG], which cite P. V. R. Narasimha Rao's textbook).
| D | Parts | The rule (vocabulary) | Text | Libraries | Cross-check here | Status |
|---|---|---|---|---|---|---|
| D1 | 1 (30 deg) | start from natal 1 (the sign itself) | all | all | none (no table) | agreed |
| D2 | 2 (15 deg) | ranges by parity: odd Leo, Cancer; even Cancer, Leo. **The halves are equal; what differs is the output sign** (the brief's "unequal two-half rule" is a misreading, contract correction C3) | [S-IA] 5, 6; [S-SA] Hora table | [JG], [VA], [MX] (Parasara mode), [MO]; **[PJ] default differs** (a half-sign table, 3.3); [PJ] option 2 is this rule | VA 24/24 | BPHS + 4 libraries; one default differs: table `d2-parivritti` |
| D3 | 3 (10 deg) | step 4, start from natal 1: the sign, the 5th, the 9th (not by parity) | [S-IA] 7, 8; [S-SA] | [JG], [VA], [MX] normal, [PJ] default; **[MO] cyclic** (floor(3L/30) mod 12) differs for 2,240 of 2,520 sampled points | VA 36/36 | BPHS + 4; [MO] differs |
| D4 | 4 (7 deg 30 min) | step 3, start from natal 1: the sign and the 4th, 7th, 10th from it | [S-IA] 9; [S-SA] ("Aries, Cancer, Libra, Capricorn") | [PJ], [JG], [VA], [MX]; **[MO] steps one sign** (its test: Aries 7.5 deg is Taurus) | VA 48/48 | BPHS + 4; [MO] differs |
| D7 | 7 (4 deg 17 min 8.6 s) | start from natal: odd 1, even 7 | [S-IA] 10, 11; [S-SA] ("Taurus: Scorpio ...") | [PJ] (code re-read here: even signs start `sign + 6`), [JG], [MX]; [MO] generic gives the same starts | **VA 49/84: [VA]'s table starts from the sign itself in 11 of 12 signs and from the 7th only in Taurus** (35 rows differ, in Cancer, Virgo, Scorpio, Capricorn and Pisces) | agreed by the text and 3 libraries; [VA]'s table is an outlier (the collector's "VA agrees" held for Taurus only: correction C4) |
| D9 | 9 (3 deg 20 min) | start from natal: movable 1, fixed 9, dual 5 | [S-IA] 12; [S-SA] | [PJ], [JG], [VA], [MX], [MO] | VA 108/108; equals the absolute rule (0 of 2,520 differ) | **all agree** |
| D10 | 10 (3 deg) | start from natal: odd 1, even 9 | [S-IA] 13, 14 | [PJ], [JG], [VA], [MX]; **[MO] generic** (the absolute rule of 3.7: 3 of 12 starts match) | VA 120/120 | BPHS + 3; [MO] differs |
| D12 | 12 (2 deg 30 min) | start from natal 1 | [S-IA] 15; [S-SA] ("Aries ... Pisces in order") | [PJ], [JG], [VA], [MX]; **[MO] generic** (1 of 12 starts match) | VA 144/144 | BPHS + 3; [MO] differs |
| D16 | 16 (1 deg 52 min 30 s) | fixed start: movable 1, fixed 5, dual 9 | [S-IA] 16 | all | VA 192/192; equals the absolute rule | **all agree** |
| D20 | 20 (1 deg 30 min) | fixed start: movable 1, fixed 9, dual 5 | [S-IA] 17 to 21 | all | VA 240/240; equals the absolute rule | **all agree** |
| D24 | 24 (1 deg 15 min) | fixed start: odd 5, even 4 | [S-IA] 22, 23 | [PJ], [JG], [VA], [MX]; **[MO] generic** (0 of 12 starts match) | VA 288/288 | BPHS + 3; [MO] differs |
| D27 | 27 (1 deg 6 min 40 s) | fixed start by element: fire 1, earth 4, air 7, water 10 | [S-SA] note ("from Aries for fiery signs, Cancer for earthy, Libra for airy, Capricorn for watery"); [S-IA] 24 to 26 says "from Mesh and other movable Rasis" | [PJ], [JG], [VA], [MO], [MX] | VA 324/324; equals the absolute rule | agreed (the one named alternative, Saravali's, per the [S-SA] translator, is not read) |
| D30 | 5 unequal ranges | ranges by parity (6.1); odd 5, 5, 8, 7, 5 degrees: Aries, Aquarius, Sagittarius, Gemini, Libra; even 5, 7, 8, 5, 5 degrees: Taurus, Virgo, Pisces, Capricorn, Scorpio | [S-IA] 27, 28; [S-SA] printed table | [PJ] (code re-read here, same cut points), [JG]; **[MX] even signs use the odd cut points**; **[MO] equal 1-degree parts**; [VA] has no D30 | none (no table in [VA]); PyJHora's lists transcribed (0 mismatches on the probe) | BPHS + [PJ] + [JG]; [MX] and [MO] differ |
| D40 | 40 (45 min) | fixed start: odd 1, even 7 | [S-IA] 29, 30 | all | VA 480/480 | **all agree** |
| D45 | 45 (40 min) | fixed start: movable 1, fixed 5, dual 9 | [S-IA] 31, 32; [S-SA] note | [PJ], [JG], [VA], [MX]; **[MO] parity** (odd Aries, even Capricorn; no text cited) | VA 540/540 | BPHS + 4; [MO] differs |
| D60 | 60 (30 min) | start from natal 1 (count B, default) or fixed start 1 (count A) | [S-IA] 33 to 41 (the verse leaves the natal sign out: A); [S-SA] worked note and Sharma's printed table (B) | B: [PJ] default, [JG], [VA], [MX], [MO] `SANTHANAM_SIGN`; A: [MO] default, [PJ] option 2 | VA 720/720 (B); [MOR] 4,552 of 4,552 (B) | two tables (3.4) |

### 3.3 D2, the Hora: what is classical and what PyJHora's default is
The classical Hora is two equal halves of 15 degrees: in an odd sign the first half is Leo and the second Cancer, and in an even sign the reverse ([S-IA] 5 and 6, [S-SA]'s Hora table, [JG], [VA]'s table, [MX]'s Parasara mode and [MO]; [PJ]'s option 2 is the same). **PyJHora's default is a different scheme** (method 1, `PARASARA_UMA_SHAMBU_VARIATION`): its function `parivritti_even_reverse(2)` (`utils.py`, read here as text, AGPL-3.0) lists, for the signs taken two by two, the signs in turn, the second sign of a pair reversed: Aries gives Aries and Taurus; Taurus gives Cancer then Gemini; Gemini gives Leo and Virgo; Cancer gives Scorpio and Libra; and so on, the pattern repeating after six signs. As a table of the sign of the first half and of the second half, Aries to Pisces: (1, 2), (4, 3), (5, 6), (8, 7), (9, 10), (12, 11), then the same six pairs again. The draft rule `d2-parivritti` (6.1) reproduces PyJHora's tuples on all 24 cells (COMPUTED from a transcription of the function; the book PyJHora cites, P. V. R. Narasimha Rao's textbook, and the Jagannatha Hora program were not read). With the classical rule Aries 10 degrees is Leo; with this one it is Aries. PyJHora also offers the Raman table (from a 2005 blog; the book not read), a Kashinatha table that depends on day and night and on the lord of the sign, a bicyclical table and a Somanatha table; none is shipped (question 6).

### 3.4 D60, the Shashtiamsa: two counts of "count the parts"
Each sign is 60 parts of 30 arcminutes. With `d` the degree in the sign and `k = floor(2 d)` (0 to 59):
- **Count B (from the natal sign):** the sign is `(natal sign + k)` modulo 12. The [S-SA] note works Venus at Capricorn 13 deg 25 min: it multiplies by 2, keeps the remainder 2 after twelve and counts three signs from Capricorn (the remainder plus 1), which gives **Pisces**. That is B (X1 of 7.1). The printed table of the Sharma edition (BPHS vol. I, 1999 reprint; the book not read) gives, as [MO]'s test transcribes it, the sign of each of the twelve natal signs at three sample degrees; those rows equal B for all twelve signs at 0.25, 12.75 and 29.75 degrees and A fails at all three (COMPUTED here, `check5.py`; X3 to X5). Gemini 26 deg 31 min 54 s is **Scorpio** in the same table (X2; B gives Scorpio, A gives Virgo). Libraries: [PJ] default (`PARASARA_TRADITIONAL_FROM_SIGN`), [JG], [VA] (720 of 720 rows), [MX] (no mode switch), [MO] `SANTHANAM_SIGN`.
- **Count A (from Aries):** the sign is `k` modulo 12. This is the literal wording of the verse ([S-IA] 33 to 41, which leaves the natal sign out); [MO]'s default (`HARMONIC`) and [PJ]'s option 2 (`PARASARA_CYCLIC_FROM_ARIES`).
- **A cross-engine check, re-run here on the data:** [MOR]'s 4,552 cases (interior, boundary, random and planetary longitudes, absolute longitudes, with PyJHora's method 1 and Maitreya's compiled branch): the draft count B equals PyJHora's sign in 4,552 of 4,552 cases and Maitreya's in 4,552 of 4,552; count A equals PyJHora's in 377 of 4,552 (COMPUTED here; the oracle is moira's agreement check of two engines, not a published value; a check of the oracle's own claim that method 1 is B is the constant name and the 0 mismatches).
- **Recommended:** B is the default (the worked example of the edition read, the printed table, five calculators), A a table (`d60-from-aries`). Both are published in the sense of 6.1's source notes; the two counts differ in 11 of 12 natal signs at every sample.

### 3.5 D30, the Trimshamsa (an irregular division)
The five ranges and their signs are in 3.2 and 6.1. Sources: [S-IA] verses 27 and 28 (sizes and lords), [S-SA]'s printed table (OCR: "First 5 Taurus, Next 7 Virgo, Next 8 Pisces, Next 5 Capricorn, Next 5 Scorpio" and "First 5 Aries, Next 5 Aquarius, Next 8 Sagittarius, Next 7 Gemini, Next 5 Libra"), [PJ] (`trimsamsa_chart`, re-read here: odd `(0,5,Aries) (5,10,Aquarius) (10,18,Sagittarius) (18,25,Gemini) (25,30,Libra)`, even `(0,5,Taurus) (5,12,Virgo) (12,20,Pisces) (20,25,Capricorn) (25,30,Scorpio)`) and [JG]. The pack holds the sign of each range; the lords of the ranges are not stored.
- **[MX]'s even branch** uses the odd cut points (5, 10, 18, 25): Taurus 11 degrees is Virgo by the text and Pisces by [MX]. No source read supports [MX]'s even cut points; it is not shipped and not made a school (question 6).
- **[MO]** divides the sign into thirty equal degrees ("the geometric division is the standard computational alternative"); not shipped (question 6).
- **The exact boundary.** [PJ] tests `from <= degree <= to` and takes the first range that matches, and [JG] is "upper-inclusive": a longitude exactly on a cut point goes to the **earlier** range. [MX] mixes the ends. Every other division of the provider (and the nakshatra and pada of 5a) sends a boundary to the **later** part. The draft rule is "later part, as everywhere in the provider" (question 7); the two conventions differ only for a longitude equal to a cut point (COMPUTED fixture F6: Aries 5.0 is Aquarius by the later-part rule and Aries by [PJ]'s, Taurus 12.0 is Pisces and Virgo).

### 3.6 The four divisions outside the sixteen (held, question 3)
D5 (Panchamsa): [PJ] only; five parts of 6 degrees with the Trimshamsa sign sequences (COMPUTED: PyJHora's lists equal the D30 sign lists). D6 (Shashthamsa): odd signs from Aries, even from Libra, [PJ], [MX] and [MO] agree. D8 (Ashtamsa): movable from Aries, fixed from Sagittarius, dual from Leo, [PJ], [MX] and [MO] agree. D11 (Rudramsa, Ekadashamsa): [PJ] default only; the first part is the mirror of the natal sign (Taurus starts at Pisces). COMPUTED here: the D6, D8 and D11 rules equal the absolute rule `floor(n L / 30)` modulo 12 over 2,520 sampled points each (so a library that multiplies the longitude gives these three). No classical text for any of the four was read; [WP-V] attributes them to Jaimini and names no text. They are drafted as **held rows** (6.2) in the same vocabulary; only D11 needs the fifth class set (`by: sign`, a list of twelve), which question 5 adds in any case.

### 3.7 What was re-checked here (COMPUTED or LIB, never published values)
1. **[VA] tables, 3,348 rows of 14 tables, against the draft rules** (`check1.py`; each [VA] range is tested at its middle, so the 4-decimal rounding of its limits does not matter): 3,313 rows agree; the 35 that differ are the five even signs of D7 other than Taurus (above). LIB; [VA] is a chain independent of [PJ] and [JG], but [VA]'s D7 table disagrees with the text and with [PJ]'s code, so it is not counted as a confirmation for D7.
2. **The absolute rule** `floor(n L / 30)` modulo 12 equals the BPHS rule for D7, D9, D16, D20 and D27 (and the held D6, D8 and D11) at all 2,520 sampled points of each (12 signs by 210 degrees at a step of 1/7; `check7.py`) and **does not** equal it for D3 (2,240 of 2,520 differ), D4 (2,205), D10 (1,890), D12 (2,310), D24 (2,520), D40 (2,100), D45 (2,310) and D60 (2,310): it is a shortcut for some divisions, not a general rule, which is why the vocabulary carries the start rules (`d1-computed.py` re-run; the collector's start-sign counts reproduced).
3. **PyJHora's code, read as text:** D7 (even signs start at the 7th), D30 (the lists and the inclusive ends, above), D2 (3.3), D5's lists, and its D60 constants (method 1 `PARASARA_TRADITIONAL_FROM_SIGN` is B, method 2 `PARASARA_CYCLIC_FROM_ARIES` is A).
4. **[MOR]:** 3.4.
5. **The probe chart** of 5a 7.4 through all sixteen divisions: 7.6, with the distance of every cell to the nearest part boundary (the smallest is 0.0123 degree).
6. The classes of a sign are closed sets in code; the draft's tables obey them (6.5).

### 3.8 The licence state (contract 2.3, owner question 1). This is a statement of facts, not legal advice
- **Texts read.** [S-SA] (1984) is a modern translation, treated as in copyright; the rights of [S-IA] are unknown; the Sharma edition (1999), Charak, P. V. R. Narasimha Rao's textbook, B. V. Raman, Saravali, Jataka Parijata and Prasna Marga were **not read** (they are named by libraries). Every rule and table of 6.1 is a **fact stated in the classical work and found in several calculators**; no sentence of any edition is copied (the draft's `source` notes paraphrase). The Sanskrit original is ancient. Whether a table of numbers read in a translation is free to ship is not settled by anything read; **5a asked the same question for the dignity and dasha tables and the owner answered (a): ship the figures as facts with sources noted** (ADR-0126). Question 1 asks it again because the varga rules and the D30 and D60 tables are new tables.
- **Repositories.** [PJ] is AGPL-3.0 and ships the tables for every division; [JG], [MO] and [VA] are MIT; [MX] is GPL-2.0-or-later (its header, read). The numbers and orders were compared as text; no code, comment or table text was copied. The project is AGPL-3.0-or-later, so even a table taken from [PJ] would carry compatible terms; the pack is `CC0-1.0` (as `vedic-default`), a statement about the facts and not about the libraries' files.
- **Names.** The names of the divisions (Navamsa, Hora, Drekkana and the others) and of the four lists are words of a classical language; no copyright or trademark claim was found in any licence file or README read. The Latin spellings of 6.1 are the common plain letters (the sources spell them differently: Dreshkan, Drekkana, Dasamsa, Dashamsa); they go to a native reader.
- **Not touched, by the brief:** any commercial astrology SDK or API and its documentation; Jagannatha Hora.

## 4. The algorithm (what the block computes)
Input: the chart that 5a already computed (nine unrounded sidereal longitudes and, when the place allows, the sidereal Ascendant), the options, and the pack's `vargas.yaml`. The block makes **no ephemeris call, no kernel call and no clock read**: it is pure arithmetic over numbers the chart holds (`packages/core/src/providers`, no `node:` import).
1. **Guards.** The option `vargas` is on. If the active pack has no `vargas.yaml` (the file is optional) the block is `{ status: 'unavailable', reason: 'not_in_pack' }`, nothing else is computed for it and the rest of the chart is untouched (the shape of 5d's blocks). If the file exists but the set `varga_set` or the table `varga_rules` named by the person is not in it (the defaults are the set and the table marked `default`), the chart is `OPTION_INVALID` (a typed state with a fixed sentence that echoes nothing, as ADR-0119 decision 5; the code that a stale `lot_set` gave in ADR-0121). The file is read only now, so a bad file cannot fail a chart with the block off (the loader still checks it when the pack is installed).
2. **The rules.** The set lists varga numbers in its order. For each number the rule is the chosen table's, or, when the table does not hold that number, the default table's. (A test: the default table holds a rule for every number of every set and every name.)
3. **For each body** in the order Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu: `L` is the sidereal longitude **as the chart holds it, unrounded** (5a shows longitudes to 4 decimals; the block never reads the rounded figure), the natal sign number `s = floor(L / 30) + 1` and the degree in the sign `d = L - 30 (s - 1)`. Rahu and Ketu each go through the rule by their own longitude (Ketu is Rahu plus 180 degrees; a division is not symmetric, so Ketu's sign is not read from Rahu's).
4. **A rule of equal parts.** The class `c` of `s` under the rule's `by`. `start` is `((s - 1) + n - 1) mod 12 + 1` for `start_from_natal` with `n` the value of class `c` (1 is the natal sign itself), or the value of class `c` for `start_sign`. The part `k = floor(d x parts / 30)` (0 to `parts - 1`) and the sign is `((start - 1) + k x step) mod 12 + 1`.
5. **A rule of ranges.** The ranges of class `c` (or, for `by: sign`, of the list entry `s`); the sign of the first range with `from <= d < to`, `from` being the previous `to` (0 for the first).
6. **The Ascendant** (place-derived). Through the same function on the chart's sidereal Ascendant longitude. Without a place the column is absent for the reason `location_required`; with the place withheld by the gate (SPEC 10.5) the reason is `place_withheld` and nothing is computed from the place; no column is replaced by anything else (8.5).
7. **Record.** The `vargas` key (8.3), the resolved options, the recipe in the pack hash and the cache key (8.7), the names in `labels`.
**Boundaries.** A longitude on the boundary of two parts belongs to the later part, as the nakshatra and the pada of 5a do (`floor`, on the unrounded value, no tolerance). The arithmetic is in doubles: `d x parts / 30` is exact for the boundaries that are exactly representable (multiples of 15, 10, 7.5, 3, 2.5, 1.875, 1.5, 1.25, 0.75 and 0.5 degrees: D2, D3, D4, D10, D12, D16, D20, D24, D40, D60), and for the others (the boundaries of D7, D9, D27 and D45 are not) a longitude within a few ulps of a boundary may fall on either side, as 5a says of the 13 degrees 20 minute boundary. COMPUTED here: the double nearest 10/3 (3.3333333333333335) gives part 2 of the Navamsa (Taurus for a movable sign), the double one ulp below (3.333333333333333) gives part 1; tests use exactly representable boundaries and, for the others, a few ulps either side (F1).
**Sensitivity to the birth time (COMPUTED, 7.7).** A division is a finer cut of the same longitude, so the finer divisions change within minutes of time at the Ascendant; the render adds no sentence about this (P2), and the existing 5a line for an `approximate` time stays (question 12).
**Cost.** At most 16 divisions by 10 positions, 160 evaluations of a table lookup and an integer arithmetic, a few microseconds. Payload about 3 KB; render about 1.9 thousand characters, about 480 tokens by the bundle's `chars / 4` estimate (7.7).

## 5. Disagreements and choices, each with a recommended default
| # | Item | What differs | Recommended default | Where it goes |
|---|---|---|---|---|
| 1 | Where the alternatives live | contract 5.6 and the brief say "a school" in `schools.yaml`; a new school changes `schools.yaml` (so `pack.hash` of every 5a payload, with the block off), SPEC 12.13's "Schools" bullet and the 12.8 Vedic bullet (both list exactly four schools), and excludes `yogini` and `sign-wide` | **options and rule tables** (`varga_rules`, the tables of `vargas.yaml`), no new school; the precedent is R-4b's `lot_set` and `star_set` | **departure** (section 10); owner question 2 |
| 2 | D60 | count A (from Aries; the verse's words; [MO] default, [PJ] option 2) against B (from the natal sign; the Santhanam worked note, Sharma's printed rows, five calculators) | **B default**; A the rule table `d60-from-aries` | rule table; question 4 |
| 3 | D2 | the classical Leo and Cancer by parity (BPHS, four libraries) against PyJHora's default half-sign table (one library, a textbook not read), Raman, Kashinatha and others | **Leo and Cancer default**; PyJHora's half-sign table the rule table `d2-parivritti`; the other four not shipped | rule table; question 5; adds the class set `sign` |
| 4 | D3, D4, D10, D12, D24, D45, D30 | one library ([MO]) or one branch ([MX]) differs from the text and the other libraries | **the text's rule only**; each variant is expressible in the vocabulary (with `by: sign` for the cyclic rules) and a person can write it in their own pack | not shipped; question 6 |
| 5 | D30, a longitude exactly on a cut point | later range (every other division of the provider) against earlier ([PJ], [JG], inclusive upper end) | **later part** | no school; question 7 |
| 6 | D27 | element start (the [S-SA] note and five calculators); the variant of Saravali (named by the translator; not read) | element only | question 8 |
| 7 | D7 in [VA] | [VA]'s table starts from the sign itself in five even signs; the text, [PJ]'s code and the other libraries start at the 7th | the text's rule | note only (3.2, C4) |
| 8 | D5, D6, D8, D11 | not in the sixteen; no classical text read; [WP-V] says Jaimini; D5 and D11 one library; D6 and D8 three | **not built**; drafted as held rows (6.2) | question 3 |
| 9 | The sets | the four lists are in [S-IA] (the Dashavarga in one verse and one library); the default set is a pack choice | the four sets as pack data; **`shodasavarga` default** | question 9 |
| 10 | Which bodies | the nine grahas; the Ascendant; the outer planets are not grahas (5a question 17) | nine grahas and the Ascendant | question 10 |
| 11 | A "same sign in D1 and D9" fact; a house number in a varga chart; a part number | none is asked by the contract; each is verdict-adjacent or derived | **none in 5b**; the same-sign fact belongs to 5d's "rule held" lines (Q21's default: geometry only, no name) | question 11 |
| 12 | An approximate birth time | the finer divisions change within minutes (7.7) | compute and flag as 5a does; hide nothing, add nothing | question 12 |
| 13 | The pack file | a new file in `vedic-default` | optional eighth file; version stays 1.0.0; the seven files hash as before | question 13 (one existing test gains a file) |
| 14 | The part number of D60 and the 60 names | each name carries a good or bad classification in the sources | not built, never | section 9 |
| 15 | How the render names a sign | numbers separated by spaces are read as a telephone number by the redactor (7.7) | the Latin sign name in each cell, never a number run | section 8.4 |

## 6. Draft pack additions (NOT written to `packages/`)
Licence `CC0-1.0`, as the rest of `vedic-default` (5a question 19). The file is **new and optional**: the pack stays `vedic-default` 1.0.0, adapter `vedic`, and the seven files of 5a are not edited (so `schools.yaml`, the 12.13 "Schools" text and every 5a pinned value stay as they are).

### 6.0 How the loader reads it (notes for `chart-data-vedic.ts`, written after the build of 5a)
- `FILES` (the seven required files) is unchanged: a user pack with seven files stays valid and `parseVedicData` hashes the same documents as before, so **the pack hash and the cache key of a chart with the block off do not change**. `vargas` is read as an optional eighth file by name (`filesByName(files, ['vargas'], issues)` runs `hostile`: reserved keys and 200,000 values); absent is `data.vargas = null`. `hasVedicData` is unchanged (`vargas` does not tell this adapter's pack from another's).
- Top keys: `schema`; `names` (a list of `{ varga, latin }`, `varga` an integer 1 to 60, `latin` a Latin spelling as `latinOf` reads it, at most 60 entries); `sets` (a list of `{ id, latin, default?, vargas, source? }`, `id` a plain id, at most 60 entries, exactly one `default: true`); `tables` (a map of plain ids to `{ name, default?, source, rules }`, at most 60, exactly one `default: true`). `name` and `source` are read as in `head()` (`source` at most 600 characters, the limit that cut four notes of 5a). A rule row has only the keys of 6.1's header; a row's own `source` is read the same way.
- Class maps are keyed by the class names (`all`, `odd`, `even`, `movable`, `fixed`, `dual`, `fire`, `earth`, `air`, `water`), which are plain ids; the only list is the `by: sign` list of twelve, because a map keyed by the numbers 1 to 12 fails the id pattern (5a met this with the sequences).
- The closed sets that a pack cannot extend (12.8): the five values of `by` (`sign` only if question 5 is yes), the class sets, the two start keys and the `ranges` key.
- A chart reads the file **only while `vargas` is on**; a pack with no file and the option on gives the block `unavailable` with `not_in_pack`. While the option is on the recipe in `pack.hash` covers the eight files.
- ATTRIBUTION: the full provenance of every row goes to the pack's `ATTRIBUTION.md` (section 13); the `source` notes below are the short form and are all at most 600 characters (checked, 6.5).

### 6.1 `vargas.yaml` (the built-in file)
```yaml
# vargas.yaml: the divisional charts (vargas) as data. Each sign of 30 degrees is divided into parts, and each part gives a sign (a NAME of a division and nothing more).
# Closed vocabulary (the code knows these words and no others; a key that is not listed is refused; no rule refers to another rule and none holds an expression):
#   `by`   how a natal sign is classed: `all` (one class, `all`), `parity` (`odd`, `even`; Aries is 1, so odd = 1, 3, 5 ...), `modality` (`movable`, `fixed`, `dual`),
#          `element` (`fire`, `earth`, `air`, `water`) or `sign` (a list of twelve values in the order of the signs, Aries first). A class map holds exactly the classes of its `by`.
#   equal parts: `parts` (1 to 60, the sign is cut into this many equal parts), `step` (1 to 11: signs advanced from one part to the next) and exactly one start:
#          `start_from_natal` (the number of the sign counted from the natal sign, 1 = the natal sign itself, 9 = the ninth from it) or `start_sign` (a fixed sign, 1 = Aries,
#          whatever the natal sign), each chosen by the class of the natal sign. The part k (counted from 0) gives the sign (start + k x step) modulo 12.
#   ranges: for each class a list of `{ to, sign }`, `to` in degrees, strictly increasing, the last 30; a range holds from (the previous `to`, 0 for the first) up to but not including `to`.
# The part of a longitude is floor(degree in the sign x parts / 30) on the unrounded longitude, a boundary belongs to the later part. Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-vargas/v1
names:
  - { varga: 1, latin: Rashi }
  - { varga: 2, latin: Hora }
  - { varga: 3, latin: Drekkana }
  - { varga: 4, latin: Chaturthamsa }
  - { varga: 7, latin: Saptamsa }
  - { varga: 9, latin: Navamsa }
  - { varga: 10, latin: Dashamsa }
  - { varga: 12, latin: Dwadashamsa }
  - { varga: 16, latin: Shodashamsa }
  - { varga: 20, latin: Vimshamsa }
  - { varga: 24, latin: Chaturvimshamsa }
  - { varga: 27, latin: Saptavimshamsa }
  - { varga: 30, latin: Trimshamsa }
  - { varga: 40, latin: Khavedamsa }
  - { varga: 45, latin: Akshavedamsa }
  - { varga: 60, latin: Shashtiamsa }
sets:
  - id: shodasavarga
    latin: Shodasavarga
    default: true
    vargas: [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60]
    source: "The sixteen divisions that Brihat Parashara Hora Shastra chapter 6 names, in two English editions (R. Santhanam, 1984; an English text of an unnamed translator), read 2026-11-26; the same sixteen are the keys of the Shodasavarga table of PyJHora (AGPL-3.0)."
  - id: dashavarga
    latin: Dashavarga
    vargas: [1, 2, 3, 7, 9, 10, 12, 16, 30, 60]
    source: "The ten divisions of the chapter 6 verse on the Dashavarga: the Saptavarga with the Dashamsa, the Shodashamsa and the Shashtiamsa (the English text of an unnamed translator, read 2026-11-26; the same keys in PyJHora, AGPL-3.0)."
  - id: saptavarga
    latin: Saptavarga
    vargas: [1, 2, 3, 7, 9, 12, 30]
    source: "The seven divisions: the Shadvarga with the Saptamsa (chapter 6 verses on the Shadvarga and the Saptavarga, the English text of an unnamed translator, read 2026-11-26; Wikipedia 'Varga (astrology)', a pointer)."
  - id: shadvarga
    latin: Shadvarga
    vargas: [1, 2, 3, 9, 12, 30]
    source: "The six divisions: Rashi, Hora, Drekkana, Navamsa, Dwadashamsa and Trimshamsa (the same verses; the same keys in PyJHora, AGPL-3.0)."
tables:
  bphs:
    name: { en: "Brihat Parashara Hora Shastra, chapter 6" }
    default: true
    source: "Brihat Parashara Hora Shastra chapter 6 (parts, the sign each division starts from, the ranges of the Trimshamsa), in two English editions (R. Santhanam, Ranjan Publications, 1984, vol. I; an English text of an unnamed translator), read 2026-11-26; the Shashtiamsa as the worked note of the Santhanam edition counts it (from the natal sign). The rules agree with PyJHora (AGPL-3.0), jyotishganit (MIT), VedAstro (MIT, tables after K. S. Charak) and Maitreya (GPL-2.0-or-later), read as text. Facts only: no sentence of any edition is copied."
    rules:
      - { varga: 1, parts: 1, step: 1, by: all, start_from_natal: { all: 1 }, source: "The sign itself." }
      - { varga: 2, by: parity, ranges: { odd: [ { to: 15, sign: 5 }, { to: 30, sign: 4 } ], even: [ { to: 15, sign: 4 }, { to: 30, sign: 5 } ] }, source: "Two halves of 15 degrees: Leo then Cancer in an odd sign, Cancer then Leo in an even sign." }
      - { varga: 3, parts: 3, step: 4, by: all, start_from_natal: { all: 1 }, source: "The sign itself, the fifth and the ninth from it." }
      - { varga: 4, parts: 4, step: 3, by: all, start_from_natal: { all: 1 }, source: "The sign itself, the fourth, the seventh and the tenth from it." }
      - { varga: 7, parts: 7, step: 1, by: parity, start_from_natal: { odd: 1, even: 7 }, source: "From the sign itself in an odd sign, from the seventh from it in an even sign." }
      - { varga: 9, parts: 9, step: 1, by: modality, start_from_natal: { movable: 1, fixed: 9, dual: 5 }, source: "From the sign itself in a movable sign, the ninth from it in a fixed sign, the fifth from it in a dual sign." }
      - { varga: 10, parts: 10, step: 1, by: parity, start_from_natal: { odd: 1, even: 9 }, source: "From the sign itself in an odd sign, from the ninth from it in an even sign." }
      - { varga: 12, parts: 12, step: 1, by: all, start_from_natal: { all: 1 }, source: "From the sign itself, the twelve signs in turn." }
      - { varga: 16, parts: 16, step: 1, by: modality, start_sign: { movable: 1, fixed: 5, dual: 9 }, source: "From Aries in a movable sign, from Leo in a fixed sign, from Sagittarius in a dual sign." }
      - { varga: 20, parts: 20, step: 1, by: modality, start_sign: { movable: 1, fixed: 9, dual: 5 }, source: "From Aries in a movable sign, from Sagittarius in a fixed sign, from Leo in a dual sign." }
      - { varga: 24, parts: 24, step: 1, by: parity, start_sign: { odd: 5, even: 4 }, source: "From Leo in an odd sign, from Cancer in an even sign." }
      - { varga: 27, parts: 27, step: 1, by: element, start_sign: { fire: 1, earth: 4, air: 7, water: 10 }, source: "From Aries for a fire sign, Cancer for earth, Libra for air, Capricorn for water (the note of the Santhanam edition)." }
      - { varga: 30, by: parity, ranges: { odd: [ { to: 5, sign: 1 }, { to: 10, sign: 11 }, { to: 18, sign: 9 }, { to: 25, sign: 3 }, { to: 30, sign: 7 } ], even: [ { to: 5, sign: 2 }, { to: 12, sign: 6 }, { to: 20, sign: 12 }, { to: 25, sign: 10 }, { to: 30, sign: 8 } ] }, source: "Five ranges of 5, 5, 8, 7 and 5 degrees in an odd sign (Aries, Aquarius, Sagittarius, Gemini, Libra) and of 5, 7, 8, 5 and 5 degrees in an even sign (Taurus, Virgo, Pisces, Capricorn, Scorpio)." }
      - { varga: 40, parts: 40, step: 1, by: parity, start_sign: { odd: 1, even: 7 }, source: "From Aries in an odd sign, from Libra in an even sign." }
      - { varga: 45, parts: 45, step: 1, by: modality, start_sign: { movable: 1, fixed: 5, dual: 9 }, source: "From Aries in a movable sign, from Leo in a fixed sign, from Sagittarius in a dual sign." }
      - { varga: 60, parts: 60, step: 1, by: all, start_from_natal: { all: 1 }, source: "Sixty parts of 30 arcminutes, counted from the natal sign (the worked note of the Santhanam edition)." }
  d60-from-aries:
    name: { en: "Shashtiamsa counted from Aries" }
    source: "The Shashtiamsa read as the verse words it, which leaves the natal sign out: the sixty parts of a sign are counted from Aries (the English text of an unnamed translator, read 2026-11-26). moira (MIT) takes it as its default and PyJHora (AGPL-3.0) offers it as its method 2. The other count, from the natal sign, is the default of this pack."
    rules:
      - { varga: 60, parts: 60, step: 1, by: all, start_sign: { all: 1 }, source: "Sixty parts of 30 arcminutes, counted from Aries whatever the natal sign." }
  d2-parivritti:
    name: { en: "Hora as PyJHora gives it by default" }
    source: "The Hora as PyJHora's default method cuts it (its function parivritti_even_reverse, AGPL-3.0, utils.py, read as text 2026-11-26): the halves of the signs take the signs in turn, Aries Aries and Taurus, Taurus Cancer and Gemini, Gemini Leo and Virgo, with the even signs reversed. It cites a textbook of P. V. R. Narasimha Rao and the Jagannatha Hora program, neither read. One library only; the Hora of Leo and Cancer is the default of this pack."
    rules:
      - varga: 2
        by: sign
        ranges:
          - [ { to: 15, sign: 1 }, { to: 30, sign: 2 } ]
          - [ { to: 15, sign: 4 }, { to: 30, sign: 3 } ]
          - [ { to: 15, sign: 5 }, { to: 30, sign: 6 } ]
          - [ { to: 15, sign: 8 }, { to: 30, sign: 7 } ]
          - [ { to: 15, sign: 9 }, { to: 30, sign: 10 } ]
          - [ { to: 15, sign: 12 }, { to: 30, sign: 11 } ]
          - [ { to: 15, sign: 1 }, { to: 30, sign: 2 } ]
          - [ { to: 15, sign: 4 }, { to: 30, sign: 3 } ]
          - [ { to: 15, sign: 5 }, { to: 30, sign: 6 } ]
          - [ { to: 15, sign: 8 }, { to: 30, sign: 7 } ]
          - [ { to: 15, sign: 9 }, { to: 30, sign: 10 } ]
          - [ { to: 15, sign: 12 }, { to: 30, sign: 11 } ]
        source: "Twelve rows in the order of the signs, each two halves."
```

### 6.2 Held rows: D5, D6, D8, D11 (NOT in the built-in file; owner question 3)
```yaml
# held.yaml: rows that are NOT in the built-in pack (owner question 3). The four varga below are not among the sixteen of Brihat Parashara Hora Shastra chapter 6; Wikipedia
# (a pointer) attributes them to Jaimini and names no text. They are written in the same vocabulary, so adopting them is a change of data (and, for the Ekadashamsa, of `by: sign`).
# If adopted they join `names` and the `bphs` table's `rules`, and a set of the pack's own naming (the four names of the tradition's lists do not contain them).
names:
  - { varga: 5, latin: Panchamsa }
  - { varga: 6, latin: Shashthamsa }
  - { varga: 8, latin: Ashtamsa }
  - { varga: 11, latin: Ekadashamsa }
rules:
  - { varga: 5, by: parity, ranges: { odd: [ { to: 6, sign: 1 }, { to: 12, sign: 11 }, { to: 18, sign: 9 }, { to: 24, sign: 3 }, { to: 30, sign: 7 } ], even: [ { to: 6, sign: 2 }, { to: 12, sign: 6 }, { to: 18, sign: 12 }, { to: 24, sign: 10 }, { to: 30, sign: 8 } ] }, source: "Five parts of 6 degrees; the signs are those of the Trimshamsa sequence (Aries, Aquarius, Sagittarius, Gemini, Libra in an odd sign; Taurus, Virgo, Pisces, Capricorn, Scorpio in an even sign). PyJHora (AGPL-3.0, const.py, panchamsa_odd_signs and panchamsa_even_signs) only; no other library and no text read." }
  - { varga: 6, parts: 6, step: 1, by: parity, start_sign: { odd: 1, even: 7 }, source: "Six parts of 5 degrees from Aries in an odd sign and from Libra in an even sign. PyJHora (AGPL-3.0), Maitreya (GPL-2.0-or-later) and moira (MIT) agree; no classical text was read." }
  - { varga: 8, parts: 8, step: 1, by: modality, start_sign: { movable: 1, fixed: 9, dual: 5 }, source: "Eight parts of 3 degrees 45 minutes from Aries in a movable sign, Sagittarius in a fixed sign and Leo in a dual sign. PyJHora, Maitreya and moira agree; no classical text was read." }
  - { varga: 11, parts: 11, step: 1, by: sign, start_sign: [ 1, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2 ], source: "Eleven parts, the first at the mirror of the natal sign (Aries Aries, Taurus Pisces, Gemini Aquarius, Cancer Capricorn ...). PyJHora's default method only (equal to its rule that multiplies the longitude by 11); its second method counts the other way. No classical text was read." }
```
D11 is the only row that needs `by: sign` (as `d2-parivritti` does). D5, D6 and D8 need nothing the vocabulary lacks. If the owner says yes to question 3, these rows join `names` and the `bphs` rules, and a set of the pack's own naming holds them (none of the four traditional lists contains them).

### 6.3 `method.yaml`: one line and one phrase
`data:` gains `  - ./vargas.yaml` after `./panchang.yaml`; the description gains the words ", and the divisional charts (vargas) as rules". `version`, `license`, `adapter` and `input_kind` are unchanged. **`packages/packs/vedic-pack.test.ts` lines 69 to 80** ("its seven data files and nothing else": the sorted `data` list and the folder listing) list the files: they gain `vargas` by design. That is an expected-value edit of the kind contract 5.9 point 8 stops on; it is stated here and asked in question 13. `packs.test.ts` (the folder count) does not change: there is no new folder.

### 6.4 What each part is checked by in a test
| Part | Check |
|---|---|
| `names` | every number of every set and of every rule has a name; the names match `latinOf`; no number twice |
| `sets` | exactly one default (`shodasavarga`); the four lists equal 3.1 (16, 10, 7 and 6 numbers; the Shadvarga lies within the Saptavarga, which lies within the Dashavarga, which lies within the Shodasavarga); each number has a rule in the default table |
| `tables` | exactly one default (`bphs`); a table that is not the default holds only numbers the default holds; no number twice in a table; the default holds the sixteen |
| a rule of equal parts | `parts` 1 to 60, `step` 1 to 11, exactly one start key, the class map holds exactly the classes of its `by`, every value 1 to 12; for each of the sixteen the part sweep (every 0.01 degree of all twelve signs) visits parts 0 to `parts - 1` in order, once each |
| a rule of ranges | each class (or each of the twelve entries) has 1 to 60 ranges, `to` strictly increasing, the last 30, every sign 1 to 12; the sweep visits every range in order |
| the vocabulary | no key outside the closed list (a key such as `extends`, `rule`, `use` or `from`, which would make rules refer to each other, is refused as an unknown key); the "rules start from each other in a circle" case of contract 5.6 cannot arise and is tested by that refusal |
| the class sets | odd, even, movable, fixed, dual, fire, earth, air and water partition 1 to 12 as 3.2 lists them |
| the rules against the text | each of the sixteen rules gives the sign that 7.2 and 7.3 list (published and hand-worked, steps in the test); D9 first |
| the rules against a second chain | [VA]'s table rows (the 13 divisions that agree) are regenerated by the rules (LIB); D7 is held to the text, not to [VA] (3.2) |
| D60 | count B gives Pisces for Venus at Capricorn 13 deg 25 min and Scorpio for Gemini 26 deg 31 min 54 s and the three Sharma rows; count A fails all of them; a sample of 60 of the [MOR] cases (every 76th: longitude and PyJHora's sign) agrees with B, and the sign list is written into the test with moira's file named as its source (the file itself is not copied into the repository) |
| D2 | the classical rule gives Leo for Aries 10 deg and Cancer for Taurus 10 deg; `d2-parivritti` gives Aries and Cancer; its 24 cells equal PyJHora's tuples |
| D30 | the two lists of five ranges equal 6.1; Aries 5.0 is Aquarius, Taurus 12.0 is Pisces (the later-part rule), Taurus 11 is Virgo |
| hostile input | a reserved key; an oversized table (200,000 values or 60 entries a map); an id that is not `^[a-z][a-z0-9-]{0,39}$`; two defaults or none; a set naming a number with no rule or no name; a non-default table with a number the default lacks; a missing class; an unknown class; a start outside 1 to 12; `step` 0 or 12; `parts` 0 or 61; ranges not increasing or not ending at 30; both starts or neither; a list of 11 or 13 for `by: sign`; a `source` of 601 characters |
| P2 | every name and note is scanned with the P2 word lists and the zh lint's list of rejected characters; outside `source:` notes the data holds none of: auspicious, lucky, benefic, malefic, strong, weak, good, bad, harm, danger, evil |

### 6.5 Checked here, on the YAML exactly as written in this file
`check_md.py` (the `mm-venv` Python with `-I`, in the scratchpad) extracts the two YAML blocks of 6.1 and 6.2 from this file as written, re-implements the loader's limits from `chart-data.ts` and `chart-data-vedic.ts` (60 entries a map, 600 characters a note, the id pattern, `latinOf`, 200,000 values, reserved keys) and the closed vocabulary of 6.1, and runs **40 checks, all passing**:
- Both blocks parse; the structure, the ids, the defaults (one default set `shodasavarga`, one default table `bphs`), the references of the sets and tables and the names pass; the longest of the 25 `source` notes is 541 characters (the limit is 600; 5a's four overlong notes were cut at build time, this file has none); the four held rows pass.
- **29 hostile or malformed variants are refused:** a reserved key; 61 tables; a bad table id; two default tables; no default set; a set naming a number with no rule; a non-default table with a number the default lacks; a missing class; an unknown class; a start of 13 and of 0; a step of 0 and of 12; parts 0 and 61; both starts; neither start; ranges not increasing; ranges not ending at 30; a key that refers to another rule (`extends` and `from`); a `by: sign` list of 11 and of 13; a note of 601 characters; `parts` beside `ranges`; sign 13 in a range; a name that is not Latin; a number without a name; an unknown top key.
- The 18 rules (the sixteen, `d60-from-aries`, `d2-parivritti`) pass the part sweep at 0.01 degree over the twelve signs (parts 0 to `parts - 1` once each, in order).
- [VA]: 3,313 of 3,348 rows reproduced; the 35 that differ are D7 in five even signs (3.2); the `VA n/n` figures of the table of 3.2 equal the computed ones. [MOR]: count B equals PyJHora's sign and Maitreya's in 4,552 of 4,552 cases; count A equals PyJHora's in 377.
- X1 to X6 and X7 to X14 (7.1, 7.2), F1 (7.3, with the float boundary pair), the sixteen rows of F2 (7.4, each bold sign in this file compared with the evaluator), F3 (7.5), F6 (7.8) and the F4 render block (7.6: the block in this file equals the computed render, 1,924 characters; smallest margin 0.0123 degree, none within 1e-4).
- `d2-parivritti` equals the transcription of PyJHora's tuples on 24 cells; the absolute rule equals the rule for D7, D9, D16, D20 and D27 and differs for D3, D4, D10, D12, D24, D40, D45 and D60 by the counts of 3.7; the held D6, D8 and D11 equal the absolute rule and D5's lists equal D30's.
- No word of the P2 list in the data or in the `source` notes; no rejected Chinese character in this file.
A wrong but valid table cannot be caught by a parser, which is why the rules of 3.2 were compared with a separate chain ([VA]), with the text's own examples (7.2) and with each other.

## 7. Golden fixtures (each value is labelled: published, a library's, hand-worked or computed)
**The collector found no published navamsa (or other division) sign with a sidereal longitude** in any book read: the only longitude-level published pairs are for the Shashtiamsa (X1 to X5). The Navamsa pairs in a library's tests (jyotishganit's `test_d9_boundary_chart_assembly`: natal Aries at 70/3 degrees as a float gives Libra, the next float Scorpio, 10 degrees Cancer, 20 degrees Libra) test that library's own rule, are not independent of it and are **not used as a fixture**. So most fixtures are **library-rule fixtures** (not independent confirmations): hand-worked from the BPHS rules with the steps written out (F1 to F3), checked against a second chain where one exists ([VA]'s tables, the absolute rule, the [MOR] oracle), plus the published Shashtiamsa pairs, the printed Trimshamsa table and the sign-level examples of the Santhanam notes. S-SA chapter 43 (longevity) has a worked case with "Navamsa Lagna is Cancer" and an Ascendant at 0 deg 48 min 34 s of its sign, but the sign of that Ascendant is not in the passage read: **a lead, not a fixture**. Tolerances: a sign is decided exactly (integer arithmetic on the doubles); longitudes of the probe agree between two paths to 1e-5 degree. Every value below is **computed or hand-worked, not a published value**, unless the label says PUB or RULE. The coordinates of the probe are a place chosen as a coordinate pair (Ayodhya, 26.7922 N, 82.1998 E, UTC+5:30), not a person's place.

### 7.1 Published or printed (PUB)
| # | Input | Expected | Label and source |
|---|---|---|---|
| X1 | Venus at Capricorn 13 deg 25 min (L = 283.4167) | D60 **Pisces** (count B; A gives Gemini) | PUB: the worked note of [S-SA] chapter 6 on the Shashtiamsa (OCR; printed page about 84); also in [MO]'s docstring (MIT). Read 2026-11-26 |
| X2 | Gemini 26 deg 31 min 54 s (L = 86.5317) | D60 **Scorpio** (B; A gives Virgo) | PUB: Sharma, BPHS vol. I, 1999 reprint, printed p. 131, **as [MO]'s test transcribes it** (`tests/unit/test_d60_published_evidence.py`, MIT); the book was not read |
| X3 | 0.25 deg in each of the twelve signs | D60 signs 1, 2, 3, ..., 12 (each sign to itself) | PUB: Sharma printed p. 132 as [MO]'s `SHARMA_ROWS` transcribe it; B matches, A fails (COMPUTED here, `check5.py`) |
| X4 | 12.75 deg in each sign | D60 signs 2, 3, ..., 12, 1 | PUB: Sharma printed p. 134, same transcription; B matches, A fails |
| X5 | 29.75 deg in each sign | D60 signs 12, 1, ..., 11 | PUB: Sharma printed p. 136, same transcription; B matches, A fails |
| X6 | The D30 ranges: odd signs (5, 5, 8, 7, 5 degrees) Aries, Aquarius, Sagittarius, Gemini, Libra; even signs (5, 7, 8, 5, 5 degrees) Taurus, Virgo, Pisces, Capricorn, Scorpio | the table of 6.1 | PUB: [S-SA]'s printed table (OCR) and [S-IA] 27 and 28; the same cut points in [PJ] and [JG] (LIB) |

### 7.2 Sign-level examples from the rule text (RULE) and a second chain (LIB)
RULE: the sign-level examples that the [S-SA] notes print; each is regenerated by the draft rules (COMPUTED here, `check8.py`) and, where [VA] holds the table, by [VA]'s rows (LIB).
| # | Example | Result |
|---|---|---|
| X7 | D4 of Aries: the four parts | Aries, Cancer, Libra, Capricorn ([S-SA] note; [VA] `ChaturthamshaTable`) |
| X8 | D12 of Aries: the twelve parts | Aries, Taurus, Gemini, ..., Pisces in order ([S-SA] note 15; [VA]) |
| X9 | D7 of Taurus: the seven parts | Scorpio, Sagittarius, Capricorn, Aquarius, Pisces, Aries, Taurus ([S-SA] note 10 and 11 for the first three; [VA]'s first row for Taurus only; its other even-sign rows disagree, 3.2) |
| X10 | D2: Aries 10 deg and Aries 20 deg; Taurus 10 deg and Taurus 20 deg | Leo, Cancer; Cancer, Leo ([S-SA] Hora table; [VA]) |
| X11 | D3: Aries 5, 15, 25 deg; Taurus 5, 15, 25 deg | Aries, Leo, Sagittarius; Taurus, Virgo, Capricorn ([S-SA] decanate table; [VA]) |
| X12 | D27: Taurus 5 deg (earth, start Cancer, part 5 of 27) | Scorpio ([S-SA] note on the Bhamsha; [VA]) |
| X13 | D30: Aries at 2, 7, 14, 21, 28 deg; Taurus at 2, 8, 15, 22, 28 deg | Aries, Aquarius, Sagittarius, Gemini, Libra; Taurus, Virgo, Pisces, Capricorn, Scorpio (X6) |
| X14 | The first sign of D9 for the twelve natal signs | Aries, Capricorn, Libra, Cancer, repeated three times ([S-IA] 12: movable itself, fixed the 9th, dual the 5th) |

### 7.3 F1: the Navamsa, worked by hand from the BPHS rule, steps written out (the build starts here)
Rule: `parts` 9; class of the natal sign `c` (movable 1, 4, 7, 10; fixed 2, 5, 8, 11; dual 3, 6, 9, 12); start = the natal sign (movable), the 9th from it (fixed), the 5th from it (dual); part number `p = floor(d x 9 / 30) + 1`; sign = start + (p - 1). The sixth row is the Moon of the probe (a computed longitude); each result was also computed by the rule evaluator and, for the first five, by the absolute rule `floor(9 L / 30)` (agree).
| L (deg) | Natal sign, degree | Class and start | p | Sign |
|---|---|---|---|---|
| 0.0 | Aries 0 | movable, Aries | floor(0) + 1 = 1 | **Aries** |
| 15.0 | Aries 15 | movable, Aries | floor(4.5) + 1 = 5 | Aries + 4 = **Leo** |
| 45.0 | Taurus 15 | fixed, the 9th from Taurus = Capricorn | floor(4.5) + 1 = 5 | Capricorn + 4 = **Taurus** |
| 75.0 | Gemini 15 | dual, the 5th from Gemini = Libra | floor(4.5) + 1 = 5 | Libra + 4 = **Aquarius** |
| 359.9999 | Pisces 29.9999 | dual, the 5th from Pisces = Cancer | floor(8.99997) + 1 = 9 | Cancer + 8 = **Pisces** |
| 140.90938042526358 | Leo 20.90938 | fixed, the 9th from Leo = Aries | floor(6.2728) + 1 = 7 | Aries + 6 = **Libra** |
Boundary pair (doubles, COMPUTED): Aries at 3.3333333333333335 (the double nearest 10/3; 3.3333333333333335 x 9 = 30.0 exactly in doubles) is part 2, **Taurus**; Aries at 3.333333333333333 (one ulp below; x 9 = 29.999999999999996) is part 1, **Aries**. Exact boundary on a representable value: Cancer 10 deg (L = 100): 10 x 9 / 30 = 3 exactly, part 4 (the later part), start Cancer, **Libra**.

### 7.4 F2: two longitudes through all sixteen divisions of the default table (steps written out; COMPUTED by the evaluator and re-worked by hand)
Cancer 10 deg (L = 100): an even, movable, water sign. Aquarius 22.5 deg (L = 322.5): an odd, fixed, air sign. "Boundary" means the degree is a part boundary of that division and goes to the later part. Part number `p = floor(d x parts / 30) + 1`; start as 6.1.
| D | Cancer 10 deg | Aquarius 22.5 deg |
|---|---|---|
| D1 | the sign: **Cancer** | the sign: **Aquarius** |
| D2 | even, 0 to 15: **Cancer** | odd, 15 to 30: **Cancer** |
| D3 | start Cancer; p = 2 (boundary); step 4: 4 + 4 = 8 **Scorpio** | start Aquarius; p = 3; 11 + 8 = 19 = 7 **Libra** |
| D4 | start Cancer; p = 2; step 3: 4 + 3 = 7 **Libra** | p = 4 (boundary); 11 + 9 = 20 = 8 **Scorpio** |
| D7 | even: the 7th from Cancer = 10; p = 3; 10 + 2 = 12 **Pisces** | odd: Aquarius 11; p = 6; 11 + 5 = 16 = 4 **Cancer** |
| D9 | movable: Cancer 4; p = 4 (boundary); 4 + 3 = 7 **Libra** | fixed: the 9th from Aquarius = 7; p = 7; 7 + 6 = 13 = 1 **Aries** |
| D10 | even: the 9th from Cancer = 12; p = 4; 12 + 3 = 15 = 3 **Gemini** | odd: Aquarius 11; p = 8; 11 + 7 = 18 = 6 **Virgo** |
| D12 | start Cancer; p = 5 (boundary); 4 + 4 = 8 **Scorpio** | p = 10 (boundary); 11 + 9 = 20 = 8 **Scorpio** |
| D16 | movable, Aries 1; p = 6; 1 + 5 = 6 **Virgo** | fixed, Leo 5; p = 13 (boundary); 5 + 12 = 17 = 5 **Leo** |
| D20 | movable, Aries 1; p = 7; 1 + 6 = 7 **Libra** | fixed, Sagittarius 9; p = 16 (boundary); 9 + 15 = 24 = 12 **Pisces** |
| D24 | even, Cancer 4; p = 9 (boundary); 4 + 8 = 12 **Pisces** | odd, Leo 5; p = 19 (boundary); 5 + 18 = 23 = 11 **Aquarius** |
| D27 | water, Capricorn 10; p = 10 (boundary); 10 + 9 = 19 = 7 **Libra** | air, Libra 7; p = 21; 7 + 20 = 27 = 3 **Gemini** |
| D30 | even, 5 to 12: **Virgo** | odd, 18 to 25: **Gemini** |
| D40 | even, Libra 7; p = 14; 7 + 13 = 20 = 8 **Scorpio** | odd, Aries 1; p = 31 (boundary); 1 + 30 = 31 = 7 **Libra** |
| D45 | movable, Aries 1; p = 16 (boundary); 1 + 15 = 16 = 4 **Cancer** | fixed, Leo 5; p = 34; 5 + 33 = 38 = 2 **Taurus** |
| D60 | start Cancer; p = 21 (boundary); 4 + 20 = 24 = 12 **Pisces** | start Aquarius; p = 46 (boundary); 11 + 45 = 56 = 8 **Scorpio** |
Each cell was re-derived by the second path that exists for it (the absolute rule for D7, D9, D16, D20 and D27; [VA] rows for D2, D3, D4, D10, D12, D24, D40, D45 and D60; the PyJHora lists for D30), no cell disagrees.

### 7.5 F3: the same two longitudes through the other two tables
Table `d60-from-aries`: Cancer 10 deg D60 is part 21 counted from Aries: 1 + 20 = 21 = 9 **Sagittarius**; Aquarius 22.5 deg: part 46 from Aries: 1 + 45 = 46 = 10 **Capricorn**. Table `d2-parivritti`: Cancer 10 deg (sign 4, first half): the table row (8, 7) gives **Scorpio**; Aquarius 22.5 deg (sign 11, second half): row (9, 10) gives **Capricorn** (these four cells: COMPUTED; the D2 table equals PyJHora's tuples on its 24 cells).

### 7.6 F4: the probe chart through the sixteen divisions of the Shodasavarga (COMPUTED, not a published value)
Instant **1990-01-15 06:30 UT**, Lahiri, true node, the place of 5a 7.0 (Ayodhya), the longitudes of 5a 7.4 at full precision (Sun 271.1234556148152, Moon 140.90938042526358, Mars 236.0245029602482, Mercury 257.7921297915834, Jupiter 69.6715383854981, Venus 277.10007169509885, Saturn 263.56602543446917, Rahu 292.85123554897376, Ketu 112.85123554897376, Ascendant 9.023164130582593), default table. This table is the render of the Shodasavarga set as the pack's names show it (the sign names are the pack's Latin names; D1 equals the 5a table):
```text
## Divisional charts

Set Shodasavarga, rules bphs.

| Varga | Division | Lagna | Sun | Moon | Mars | Mercury | Jupiter | Venus | Saturn | Rahu | Ketu |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D1 | Rashi | Mesha | Makara | Simha | Vrischika | Dhanu | Mithuna | Makara | Dhanu | Makara | Karka |
| D2 | Hora | Simha | Karka | Karka | Simha | Karka | Simha | Karka | Karka | Simha | Simha |
| D3 | Drekkana | Mesha | Makara | Mesha | Karka | Mesha | Mithuna | Makara | Simha | Kanya | Meena |
| D4 | Chaturthamsa | Karka | Makara | Kumbha | Simha | Mithuna | Kanya | Makara | Kanya | Tula | Mesha |
| D7 | Saptamsa | Mithuna | Karka | Dhanu | Vrischika | Mesha | Simha | Simha | Vrishabha | Dhanu | Mithuna |
| D9 | Navamsa | Mithuna | Makara | Tula | Kumbha | Kanya | Dhanu | Meena | Vrischika | Karka | Makara |
| D10 | Dashamsa | Karka | Kanya | Kumbha | Meena | Vrishabha | Kanya | Vrischika | Karka | Mesha | Tula |
| D12 | Dwadashamsa | Karka | Makara | Mesha | Kanya | Karka | Kanya | Meena | Kanya | Tula | Mesha |
| D16 | Shodashamsa | Simha | Mesha | Karka | Kanya | Kanya | Vrishabha | Karka | Dhanu | Mesha | Mesha |
| D20 | Vimshamsa | Tula | Mesha | Makara | Vrishabha | Karka | Kumbha | Simha | Vrischika | Karka | Karka |
| D24 | Chaturvimshamsa | Meena | Karka | Dhanu | Meena | Tula | Meena | Dhanu | Kumbha | Makara | Makara |
| D27 | Saptavimshamsa | Dhanu | Simha | Tula | Dhanu | Simha | Mithuna | Makara | Makara | Meena | Kanya |
| D30 | Trimshamsa | Kumbha | Vrishabha | Mithuna | Vrischika | Dhanu | Kumbha | Kanya | Mithuna | Makara | Makara |
| D40 | Khavedamsa | Mesha | Vrischika | Karka | Simha | Meena | Mesha | Karka | Vrischika | Mesha | Mesha |
| D45 | Akshavedamsa | Vrishabha | Vrishabha | Meena | Vrischika | Kumbha | Kumbha | Kumbha | Vrischika | Kumbha | Kumbha |
| D60 | Shashtiamsa | Tula | Meena | Makara | Meena | Vrischika | Makara | Meena | Vrischika | Tula | Mesha |
```
- **Second paths on these 160 cells:** the absolute rule gives the same sign for D7, D9, D16, D20 and D27 in all 10 positions; PyJHora's D30 lists (transcribed, inclusive ends) give the same sign for D30 in all 10; [VA]'s rows give the same sign for the others at these longitudes (the rule equals [VA]'s table at each longitude's midpoint of range; the cells themselves were not looked up in [VA]).
- **Margins (the distance of each cell's longitude to the nearest part boundary of its natal sign):** the smallest is **0.0123 degree** (the Sun in D27), then 0.0144 (Mercury in D27) and 0.0232 (the Ascendant in D10, D20, D40 and D60, which share the 9.0 degree boundary). **No cell is within 1e-4 degree of a boundary**, so the pinned cells do not depend on a double-rounding or on a 1e-5 degree difference between ephemeris paths (the Lahiri model differs from the published value by 1.8e-5 degree, 5a 3.1).

### 7.7 F5: size, redaction and the order of columns
- **Sensitivity to the birth time (COMPUTED, `asc.ts` and `check3.py`; the Ascendant at one-minute steps from 06:30 UT at the probe, where it moves 0.321 degree a minute):** the Ascendant's sign at the probe minute holds for the minutes -27 to +69 in D1, -7 to +3 in D9, 0 to +9 in D10, -12 to +3 in D30 and 0 to +1 in D60. One D60 part is 0.5 degree, which the Ascendant crosses in about 1.6 minutes there; the figures are one place and one instant.
- **The render above is 1,924 characters, about 480 tokens** by the bundle's `chars / 4` estimate (5a's render with the dasha at level 3 is the whole of the 8,000-token default; the block adds about 6 percent to a bundle's `charts` section while it is on).
- **Redactor trap (COMPUTED here, `phone.ts`, the real `stripPhones`):** the render above is unchanged by `stripPhones` (no `[phone]`). A run of sign **numbers** separated by spaces is turned into `[phone]` (`10 5 8 9 3 10 9 10 4 1` and `1 2 3 4 5 6 7 8 9 10 11 12` are); a table row `| 1 | 2 | 3 |` and a division heading `D9 Navamsa` are not. So the render names the sign in each cell and a test renders the probe under `pseudonymize` with `keep_birth_data` and expects no `[phone]` (the 5a lesson).

### 7.8 F6: the D30 boundary and the D60 counts (exactly representable values; COMPUTED)
| Input | Later-part rule (the draft) | Upper-inclusive ([PJ], [JG]; transcription) |
|---|---|---|
| Aries 5.0 (L = 5) | **Aquarius** (the range 5 to 10) | Aries (the range 0 to 5) |
| Taurus 12.0 (L = 42) | **Pisces** (the range 12 to 20) | Virgo (the range 5 to 12) |
| Taurus 17.0 (L = 47) | Pisces | Pisces (inside a range: no difference) |
Count A against B (D60): Aries at any degree: the same sign under both (the natal sign is Aries: A = B); every other natal sign: they differ at every degree (A is 11 of 12 natal signs away from B).

### 7.9 What the provider tests also pin (counts, not fixtures)
Every rule's part sweep (the sixteen of the default table and the two other tables) at 0.01 degree over the twelve signs visits parts 0 to `parts - 1` once each in order (COMPUTED here: 0 failures in 16 rules by 12 signs); the same inputs give a byte-identical payload and Markdown; `cacheKey` changes with `vargas`, `varga_set`, `varga_rules` and the file's hash **only while the block is on**; with the block off every golden file of 5a is byte-identical (8.7); a chart with no place has the same `grahas` cells as the chart with one and a `lagna` column `unavailable` with `location_required`; `withhold_place` gives exactly that with `place_withheld`; two packs of the adapter coexist and the chosen one's `vargas.yaml` wins; a user pack of the seven files with the block on gives `vargas: { status: 'unavailable', reason: 'not_in_pack' }` and an otherwise unchanged chart.

## 8. Applicability, the options, payload, egress, the registration
### 8.1 Applicability and the typed states
- The block rides the chart: `requires: ['birth']`; `CHART_NEEDS.vedic` is unchanged (time needed, no gender, place optional); `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN` (date-only or unknown time), `DATE_OUT_OF_RANGE` (1000 to 3000) and `EPHEMERIS_UNAVAILABLE` (the astronomy-engine fallback: no sidereal zodiac, no nodes) come from the chart and need nothing new; `approximate` is computed and flagged by 5a's existing line.
- **Codes, existing only:** `OPTION_INVALID` (a `varga_set` or `varga_rules` that the person named and the active pack's `vargas.yaml` lacks), `CHART_DATA_INVALID` (a bad file; the pack loader refuses it at install, and a chart reads it only while the block is on). At save, two choice problems named like ADR-0121's `CHART_LOT_SET_UNKNOWN` and `CHART_STAR_SET_UNKNOWN` (`CHART_VARGA_SET_UNKNOWN` at `/vedic/varga_set`, `CHART_VARGA_RULES_UNKNOWN` at `/vedic/varga_rules`): these are not `ChartErrorCode`s, are not in the SPEC and are the ADR's. **No new `ChartErrorCode`, `ChartReason` or `REASON` entry.** **One new part-level reason string, `not_in_pack`**, inside the block (a block whose file the active pack lacks: `{ status: 'unavailable', reason: 'not_in_pack' }`; it is not an error code, so the chart is never refused for it): it needs web text in en and zh-CN, a fix sentence ("The active pack has no divisional-chart table: choose a pack that has one, or switch the block off") and a typed-state test; the blocks of 5d use the same string, so one string serves both. `location_required` and `place_withheld` exist for the Ascendant (their web text exists and gains one sentence for the table's Ascendant column). Each has a typed-state test with the exact `code` and `reason`.
- A chart that cannot be computed is a typed state, never a guess; a block never fails a chart with the option off.

### 8.2 The options and the settings (contract 5.3; ADR-0119 decisions 1 and 9, ADR-0121 decision 1, 8 and 10)
Keys of the group `charts.vedic` (the group exists): `vargas` (boolean, **no default**: absent unless the person sets it; `null` clears), `varga_set` (an id of the active pack's sets; absent means the pack's default set) and `varga_rules` (an id of the active pack's tables; absent means the default table). `explicitChartKeys`, `mergeCharts`, `chartsView` and the web form derive their lists from the one constant of MM.3a, so the three keys join the `vedic` entry of the settings schema (a strict object) and nothing else. `chartOptionsFor('vedic')` spreads every `charts.vedic` key but `enabled` and `school`, so the three keys reach the provider **with no code change there**. The Charts form shows, inside the Vedic group and **only while Vedic is on**: a switch "Divisional charts" and, **only while that is on**, two selects (first option "Not set (the pack's default)", saving `null`; turning the switch off also sends `null` for both), with the hint "While it is off, nothing changes". The Composer lists `{{vedic.vargas}}` only while the option is on. `BLOCK_VARIABLES` in `context/charts.ts` is today a Western constant (`if (group === 'western')`): the build makes it per group, so a Vedic block variable that is off is missing with the reason `block_off`. `skyOptions()` (ADR-0121 decision 9: it drops Western block keys on sky paths so a stale id cannot fail a reading's context) has no Vedic counterpart: no sky path reads `charts.vedic` (to be confirmed by a grep in the build and pinned by a test).

### 8.3 Payload (keys in this order; the text R-5b words)
The payload keeps the 5a keys and their order (`grahas`, `lagna`, `houses`, `dasha`, `panchang`, `library`, `options`, `pack`, `approximate_time`, `labels`). **While the block is on** it gains `vargas` between `panchang` and `library` (before any other block key of the section, so the order of the keys is fixed whichever blocks are on), `options` gains `vargas`, `varga_set` and `varga_rules` as resolved (null for the two ids when the pack has no file), and `labels` gains `vargas` (only when the block is `ok`). **While it is off none of the three is present** (absent, not null; `options` holds not even the resolved defaults).
`vargas` is `{ status: 'unavailable', reason: 'not_in_pack' }` or `{ status: 'ok', set: <id>, rules: <id>, lagna: { status: 'ok' } | { status: 'unavailable', reason: 'location_required' | 'place_withheld' }, rows: [ { varga: <number>, lagna: <rashi key> | null, grahas: { sun, moon, mars, mercury, jupiter, venus, saturn, rahu, ketu } } ] }` with one row for each number of the set in the set's order, each `grahas` value a **rashi key** of the pack (`mesha` to `meena`), the keys of `grahas` in the order shown. `labels.vargas`: the Latin name of each number of the set (`{ "9": "Navamsa", ... }`). No part number, no house number, no flag. About 3 KB. `options.ayanamsa_degrees` is as 5a.

### 8.4 The render (P2)
One section `vargas` between `panchang` and the footer: a heading "Divisional charts" (a string in en and zh-CN), a line "Set <the set's Latin name>, rules <the table's id>" (names from the pack, no sentence), and the table of 7.6 (the first column `D9`, the second the division's name, then the Ascendant and the nine grahas, each cell one sign name and nothing else). A block that is `unavailable` with `not_in_pack` shows the heading and one line with the fix text of 8.1. An unavailable Ascendant column shows one dash in each row and one line below the table with the fix text of 5a ("Add a birth place ..." or "Not shown: the birth place is not part of this export"). The section is the prompt variable `{{vedic.vargas}}`. The footer is the 5a footer, unchanged. The web tab shows the same table (a real `<table>` with row and column headers, a labelled scroll region at 390 px, no picture: the square layouts are slice 5f), in the chart language's names.

### 8.5 Egress (contract 5.5) and the place gate
- **Every cell is birth data** and passes `chartsMayLeave` with the chart at the five sites (bundle section, prompt variables, the entity-page copy, the file export, MCP `get_entity_chart`): profile `none`, or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`. The block adds no site; it must not be added to the bundle's ungated `texts(charts, ['lunar','moon'])` list.
- **The Ascendant column is place-derived and also passes `chartPlaceMayLeave`** (profile `none`, or `keep_locations`): without it each row's `lagna` is `null`, `vargas.lagna` is `{ status: 'unavailable', reason: 'place_withheld' }`, nothing is computed from the place and no column is replaced by a place-free table. The nine grahas' cells read no place and leave with the chart. A division of the Ascendant is a finer table of the Ascendant than its sign (a sixtieth part is 30 arcminutes, about 1.6 minutes of time at the probe), which is why the column is gated in every row and not only in the fine ones.
- The three things that 5a's ADR-0126 decision 4 made part of the build (`vedic` in `PLACE_GATED`, the bundle's stored-snapshot filter, `withhold_place` in the cache key only when `true`) **already hold for `vedic`**, and the block rides them: nothing new is added. The gate-matrix test of 5a (10 profiles by `day_begins` by the five sites) is run again with the block on, and a mutation that dropped the Ascendant column's gate must make it fail; a stored snapshot made with the block on and the place is dropped by the existing filter (a test).
- A copy writes an `ExportRecord` with `chart_ref: { kind: 'entity_chart', providers: ['vedic'] }` and no `view`; if it cannot be written nothing is copied (unchanged).

### 8.6 The registration and the build notes (order inside the slice: the Navamsa first)
1. A pure module (for example `packages/core/src/providers/vedic-vargas.ts`): the class sets, the two rule kinds, the part arithmetic; tests: F1 (D1 and D9 only), then F2 and F3, then the rest.
2. The parser: `vargas` as an optional file of `chart-data-vedic.ts`, with the hostile tests of 6.4, and `vargas.yaml` (6.1) in `packages/packs/methods/vedic-default/` with `ATTRIBUTION.md` extended (section 13), a section for it in `docs/CHART-DATA-PACKS.md` with `# example-pack:` blocks (the loader of `chart-data-docs.test.ts` reads them).
3. The provider: the three options, the payload, `labels`, the render section, the cache key, **and the byte-identity test `vedic-blocks-off.test.ts` with expected files recorded from the unmodified code before any other change** (the model is `western-blocks-off.test.ts`; payloads as `.payload.txt` so Biome leaves them; a sha256 manifest; never re-recorded with `-u`).
4. The variables: `VEDIC_VARIABLE_KEYS` is asserted as exactly `['grahas', 'lagna', 'houses', 'dasha', 'panchang']` by `vedic-render.test.ts:128`, so **the key is not added to that list**: a second constant (`VEDIC_BLOCK_VARIABLES = ['vargas']`) is appended only while the payload holds the block, as the Western block variables are.
5. Server: `chart-packs.ts` (the two choice checks), `chart-choices.ts` (the sets and tables of the active pack, each `{ id, name, source }`, no default flag: `null` means the pack's default), `charts.ts` (`CHART_VARIABLES.vedic`, `BLOCK_VARIABLES` per group, `chartText` appends the section). The bundle, MCP, mirror and transfer derive from the id lists and need no edit.
6. Web: `VedicVargas.svelte` (a table), `charts/payload.ts` guard (the new keys optional), the Charts form and the Composer, en and zh-CN strings, zh-TW generated, `docs/WORDING-REVIEW.md`.
7. e2e (a spec that turns the block on, opens the tab, checks the lagna column fix text and the gate), the Docker image rebuilt and booted read-only (a built-in asset), `docker-vedic-smoke.mjs` extended with the block on (the probe's D9 row: Mithuna, Makara, Tula, Kumbha, Kanya, Dhanu, Meena, Vrischika, Karka, Makara), an ADR (next free number at commit), and a section 14 "Build" added to this file when the slice is built.
Tests that gain a row by design: `vedic-pack.test.ts` (6.3). Tests that must not change: every other 5a test and golden file.

### 8.7 Byte identity with the block off (every condition; a stop if one cannot be promised, contract 2.3)
(a) the payload has no `vargas` key and `options` and `labels` carry nothing of the block; (b) the Markdown is the same in en, zh-CN and zh-TW (no `vargas` section); (c) the cache key is the same: the three options and the hash of `vargas.yaml` enter it only while the block is on; (d) `pack.hash` is the hash of the seven files as before (`vargas` is not in `FILES`); (e) the provider version stays `1`; (f) the variable list of the provider is the 5a list; (g) the pack version stays 1.0.0 (a bump would change the recorded `options.pack` and the key and move 5a's pinned values: a stop under contract 5.9 point 8). With the block on, the hash and the key do change, which is the point of recording them (P3).

## 9. The wording (P2)
**What the render shows** (names and numbers; no sentence about a meaning): a heading "Divisional charts"; one line naming the set (its Latin name) and the rule table (its id); the table of 7.6 (the number of the division, its name, then a sign name for the Ascendant and for each of the nine grahas); for an unavailable Ascendant column a dash in each row and one line with the fix text of 5a; for an `approximate` time the existing line of 5a; and the footer exactly `Computed by vedic v1. This is a calculation, not an interpretation.`
**Strings the product refuses to carry, in this version and any later one:** any sentence about what a division, a sign in a division, a placement, a set or a count means for a person; a weight, strength or score of a division (the weights that PyJHora keeps beside its lists are a strength); "vargottama" or any other name for the fact that a graha is in one sign in two divisions (question 11); the 60 names of the Shashtiamsa parts and their good or bad classes; the words of the P2 lists (auspicious, inauspicious, lucky, unlucky, favourable, fortunate, benefic, malefic, strong, weak and so on); a suggestion of which division to read; a score, a verdict, a remedy, a forecast. A set is a name and a list of numbers; "Shodasavarga" is a name with no gloss (Q23).
**Strings that need a native reader** (to be added to `docs/WORDING-REVIEW.md` as "MM.5b" when built; that file is not edited here). The candidates are suggestions, not decisions:
| String (en) | Where | Concern, and a candidate zh |
|---|---|---|
| "Divisional charts" (switch, section heading) | Charts form, tab, render | 分盘 is the usual word in Chinese texts on Jyotish (to confirm); the Sanskrit "varga" beside it where a reader wants it |
| The division names: Rashi, Hora, Drekkana, Chaturthamsa, Saptamsa, Navamsa, Dashamsa, Dwadashamsa, Shodashamsa, Vimshamsa, Chaturvimshamsa, Saptavimshamsa, Trimshamsa, Khavedamsa, Akshavedamsa, Shashtiamsa | table rows | the sources spell them differently (Dreshkan, Dasamsa, Vimshamsha ...); shown in Latin in every locale, as 5a keeps the Sanskrit terms; a reader decides whether to add a Chinese name (九分盘 for the Navamsa and the like by the number of parts) |
| "Hora" (D2) | table row | **the same Latin word names the panchang's planetary hour in 5a**; the row reads "D2 Hora" and the panchang line "Hora"; a reader decides whether the Chinese words must differ |
| The four set names (Shodasavarga, Dashavarga, Saptavarga, Shadvarga) | the "Set" line, the select | names with no gloss; by the number of divisions a candidate is 十六分盘, 十分盘, 七分盘 and 六分盘 |
| "Division rules" and its options ("Brihat Parashara Hora Shastra, chapter 6", "Shashtiamsa counted from Aries", "Hora as PyJHora gives it by default") | Charts form | plain words; the last two are the pack's own names |
| "Divisions shown" (the set select), "Not set (the pack's default)" | Charts form | reuse the strings of the Western block selects |
| The new sentence for an unavailable Ascendant column | tab | reuse 5a's fix texts ("Add a birth place ..." and "Not shown: the birth place is not part of this export") and add the column's name |

## 10. Contract corrections and departures (proposed text; the contract is an agent-owned file and is not edited here)
**Departures from contract 6.6 and 5.6 (five), each stated so the owner can strike it:**
1. **Options and rule tables, not schools** (5.6 says a difference between sources becomes a school in `schools.yaml`; R-4b, applied, already carries MM.4b's alternatives as rows chosen by an option, `lot_set` and `star_set`). A school would change `schools.yaml` and so the pack hash of every 5a payload, and the "Schools" text of 12.13 and 12.8. Question 2.
2. **An optional eighth file** in `vedic-default` (6.6 5a says "a Vedic pack needs all seven files" in its parser; 5b keeps that and reads `vargas.yaml` only when present). One existing test lists the files (6.3, question 13).
3. **A second rule kind** (`ranges`, for D2 and D30) beside the contract's "parts, start sign by sign type", and, if question 5 is yes, a fifth class set (`sign`, a list of twelve) for PyJHora's Hora and for D11.
4. **A "start from the natal sign" as well as "a fixed start sign"**: the contract's "start sign by sign type" covers D6, D8, D16, D20, D24, D27, D40 and D45 only; D7, D9, D10 and D12 start at a number counted from the natal sign (collector headline 1), and D3 and D4 need a step.
5. **The block's payload shape** (`vargas` after `panchang`; the Ascendant column gated as a column; `labels.vargas`).
**`docs/handoffs/mm-contracts.md`, proposed text (old, then new):**
- **C1, section 6.6, "5b Divisional charts".** Old: "**5b Divisional charts.** D2 to D60 as declarative rules in `vargas.yaml` (a closed vocabulary: parts, start sign by sign type, explicit tables for the irregular ones such as D30 and D60; no expressions, no code). The navamsa (D9) first." New: "**5b Divisional charts** (a block of `vedic`: the boolean option `vargas`, absent unless the person sets it; byte-identical output with it off, as MM.4b). D1 to D60 as declarative rules in an optional eighth file `vargas.yaml` of `vedic-default` (a closed vocabulary: parts and a step; a start that is either a fixed sign or a number counted from the natal sign, chosen by the class of the natal sign (all, parity, modality or element; PyJHora's Hora and D11 also need a list of twelve); explicit ranges for D2 and D30; D60 is an ordinary rule of 60 parts, and its two counts are two rule tables; no expressions, no code, and no rule refers to another). The Navamsa (D9) first in the build. The nine grahas and the Ascendant; the Ascendant column passes the place gate. Alternatives are rule tables chosen by `varga_rules`, not schools."
- **C2, section 5.6, the schools sentence.** Old: "Where two reputable sources disagree, the difference becomes a **school** in `schools.yaml`, never a silent choice (12.8)." New: "Where two reputable sources disagree, the difference becomes a **school** in `schools.yaml`, or, for a block that is an option of an existing provider, a named row or table chosen by an option of that block (MM.4b's `lot_set`, MM.5b's `varga_rules`), never a silent choice (12.8). A new school changes `schools.yaml` and so the recorded pack hash of every payload of the provider."
- **C3, the plan's and the brief's wording of D2.** The Hora has **two equal halves of 15 degrees**; what differs between odd and even signs is the order of the two output signs (Leo and Cancer), not the size of the halves. Plan section 6.5 (`docs/ideas/more-methods.md`) was not read by this step; if it says "unequal", it needs the same correction. No edit proposed.
- **C4, the collector's note D1 (scratchpad, not in the repository).** Its D7 row says [VA] agrees ("Taurus: Scorpio"); [VA]'s table holds that for Taurus only (3.2). No repository text is affected.
- **C5, section 5.9 point 8 ("existing tests unchanged").** `packages/packs/vedic-pack.test.ts` lines 69 to 80 list the pack's files; adding `vargas.yaml` to the built-in pack changes that list by design. The contract's own 5.2 expects such bumps for a new folder (`packs.test.ts`) but names no case of a file added to an existing pack; this is that case (question 13).
`docs/ideas/more-methods.md` plan 6.5 was not read by this step and no correction to it is proposed.

## 11. Owner questions (each with a recommended answer; the licence stop first)
1. **LICENCE STOP (contract 2.3): the varga rules and tables.** Facts: the parts, start signs and steps of the sixteen divisions, the five ranges of the Trimshamsa and the count of the Shashtiamsa were read in two English editions of BPHS chapter 6 (R. Santhanam 1984, treated as in copyright; the other edition's rights unknown) and in five calculators that agree (AGPL, MIT, MIT, MIT, GPL-2.0-or-later); the Shashtiamsa rows printed in the Sharma edition (1999) were read only as moira's test transcribes them; no sentence of any edition is copied; the Sanskrit original is ancient; nothing read says that a fixed table of numbers read in a translation is protectable or that it is not. **5a asked this for the dignity and dasha tables and the owner answered (a)** (ADR-0126). **(a)** ship the rules and tables as facts, each table with its `source` note and the provenance in `ATTRIBUTION.md`, no translated sentence; **(b)** ship the fourteen divisions that two independent chains give (D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D27, D40, D45) and hold D30 and D60 (printed tables read in an OCR text and second hand) until the Sanskrit verses of chapter 6 are read from a public-domain edition; **(c)** hold all of it. **Recommended: (a).**
2. **Where the alternatives live.** **(a)** the options `vargas`, `varga_set` and `varga_rules` and the rule tables of `vargas.yaml`; no new school; **(b)** schools in `schools.yaml` (changes `schools.yaml`, the 12.13 "Schools" text and the 12.8 Vedic bullet, and moves the recorded `pack.hash` and the cache key of every 5a payload: a stop under contract 5.9 point 8 unless the owner accepts the moves). **Recommended: (a)** (the precedent is R-4b).
3. **Which divisions ship.** **(a)** the sixteen of the Shodasavarga; D5, D6, D8 and D11 held (6.2: not in BPHS chapter 6, no text read, Jaimini per Wikipedia, D5 and D11 in one library); **(b)** the sixteen with D6 and D8 (three libraries agree, no text read) in no named list; **(c)** all twenty. **Recommended: (a).**
4. **D60.** **(a)** count B (from the natal sign) default and count A (from Aries, the verse's words) the table `d60-from-aries`; **(b)** A default; **(c)** B only. **Recommended: (a)** (3.4).
5. **D2, and the class set `sign`.** **(a)** the classical Leo and Cancer by parity default, PyJHora's half-sign table as the table `d2-parivritti`; this adds the class `by: sign` (a list of twelve values) to the closed vocabulary, which D11 and the cyclic variants of question 6 would also use; **(b)** the classical Hora only, and no `sign` class (a person then cannot write PyJHora's Hora or D11 in their own pack). **Recommended: (a)** (one table and one class set; PyJHora's default is the one most readers compare with). If (b), strike `d2-parivritti` and the word `sign` from E3 and E4.
6. **Variants carried by one library or one branch.** D3 cyclic ([MO], [PJ] option), D4 one sign a part ([MO]), D10, D12 and D24 from the absolute rule ([MO] generic), D45 by parity ([MO]), D30 in equal degrees ([MO]) and Maitreya's even cut points, and PyJHora's other Hora methods (Raman, Kashinatha, bicyclical, Somanatha). **(a)** not shipped; with `sign` a person can write most of them in their own pack (P4, P9); **(b)** ship named tables for some. **Recommended: (a)** (each differs from the text and from the other libraries, and none has a text read).
7. **D30: a longitude exactly on a cut point.** **(a)** the later range, as everywhere in the provider; **(b)** the earlier, as PyJHora and jyotishganit do. **Recommended: (a).** The two differ only for a longitude equal to a cut point (7.8).
8. **D27.** **(a)** the element rule only; **(b)** also Saravali's variant (named by the Santhanam translator as "a different calculation"; not read) once it is read. **Recommended: (a).**
9. **The named lists and the default set.** **(a)** the four lists as pack data, the default `shodasavarga`; "D9 first" is the order of the build (8.6), not a release: the pack ships all sixteen; **(b)** the default `shadvarga`; **(c)** the default a set of D1 and D9 only. **Recommended: (a)** (a person can add a set of their own in their own pack).
10. **Which bodies.** **(a)** the nine grahas and the Ascendant, each by its own longitude; no outer planets and no Chiron (5a question 17); **(b)** the outer planets as extra columns. **Recommended: (a).**
11. **What the block does not say.** No part number, no house number in a divisional chart, no flag that a graha holds one sign in two divisions, no name of the tradition for that fact, no strength or weight. **(a)** none of them; the "same sign in D1 and D9" line, if the owner wants it, is built with 5d's "rule held" lines as geometry with no name (Q21's default), so this carries the Q21 default to 5d and is not a departure from it; **(b)** a geometric flag on each cell in 5b, no name; **(c)** the flag with the tradition's name as pack data. **Recommended: (a).**
12. **An approximate time.** **(a)** the divisions are computed and the 5a line for an `approximate` time stays; nothing is hidden and nothing is added; **(b)** the divisions finer than a stated size are hidden when the time is `approximate` (a judgement of reliability that the calculator makes nowhere else). **Recommended: (a)** (7.7 gives the sensitivity as a fact).
13. **The pack file.** **(a)** `vargas.yaml` is an optional eighth file of `vedic-default`, the pack stays 1.0.0, the seven files hash as before, and `vedic-pack.test.ts` (lines 69 to 80) gains the file (the evidence step of 5d asks the same of its two files, its question 17: one answer can cover both); a user pack without the file gets the block `unavailable` with the reason `not_in_pack`; **(b)** a bump to 1.1.0 (changes the recorded `options.pack`, the cache key and the pinned 5a values: a stop under 5.9 point 8); **(c)** a separate pack (not possible: one active pack for each adapter). **Recommended: (a).**
14. **Names and spellings.** The Latin names of the sixteen divisions and four sets as in 6.1 (the sources spell them differently; the pack's are the plain letters), shown as names with no gloss; "Hora" names two things (D2 and the panchang hour); the Chinese words of section 9 go to a native reader. **Recommended: yes.**
15. **A glossary, an (i) button and a Background** for the block: they need the meanings of the divisions, which this step does not write. **Recommended: none in this slice** (a tab may ship before its glossary, contract 5.6).
16. **Round R-5b itself** (E3 new bullets in 12.13 after the last bullet of that section, E4 one new bullet in 12.8 after the Vedic one; E2 not needed, no new code). The text is drafted on the recommended answers of 1 to 15 and **must be applied after R-5a** (applied). **Authorisation sentence:** "Round R-5b of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted." Do not build before it.

## 12. What was not verified
- **No book gives a Navamsa (or other division) sign with a sidereal longitude** in the texts read; every fixture of the rules is hand-worked or computed (section 7). The collector's lead in S-SA chapter 43 (an Ascendant "0-48-34" with "Navamsa Lagna is Cancer") has no sign for the Ascendant in the passage read.
- **The BPHS Sanskrit of chapter 6** was not read; the verse numbers are as the OCR of the two editions shows them. **Not read at all** (named by libraries or by Wikipedia): P. V. R. Narasimha Rao's textbook (the source of [PJ] and [JG]), the Sharma edition (1999; the source of X2 to X5, second hand through moira's test), K. S. Charak (the source of [VA]), B. V. Raman, Saravali (3.18), Jataka Parijata (3.43), Prasna Marga (5.27 and 5.28), Sarvartha Chintamani, Mansagari, the Jaimini sutras.
- **Libraries.** [PJ] was re-read here for D2, D5, D7, D30 and the D60 constants (as text, never run); [VA] was parsed as text and compared (3.7); [MOR] was re-checked as data. **[JG], [MX] and [MO] were not re-read** (the clones available hold no working tree; their claims are the collector's, who read `Varga.cpp` lines 84 to 253 and the MO and JG files by `git show`). Maitreya's defaults for D2 and D4 are in a configuration loader that was not read. PyJHora's commits 12d4e78 (the clone) and 48e57d29 (the oracle's pin) were not compared.
- **The YAML of section 6 was parsed by pyyaml and checked by `check_md.py`**, not by the repository's loader (which does not know the file yet): the loader's limits (60 entries a map, 600 characters a note, the id pattern, `latinOf`, 200,000 values) were re-implemented from `chart-data.ts` and `chart-data-vedic.ts` as read on 2026-11-26.
- **PyJHora's D2 table** is derived from a transcription of its function, which was read and not run; the pattern for 12 signs follows the loop (24 cells checked against the transcription, not against PyJHora's output).
- **The size of the render** (about 480 tokens) is the bundle's `chars / 4` heuristic, not a run through the bundle; the sensitivity figures of 7.6 are at one place and one instant, at one-minute steps.
- **Not run:** any test of the repository, `corepack pnpm check`, Docker, a browser. Nothing is built. The glossary and the WORDING-REVIEW entries are not written. Run here: the Swiss backend (one probe chart and an Ascendant scan) and the real redactor function `stripPhones` on sample text, as throw-away scripts in the scratchpad.
- **Accuracy outside 1800 to 2399** (Moshier mode) and at the ends of the span 1000 to 3000 (5a section 12) applies to the longitudes the block reads.
- The licence facts of 3.8 are as read on 2026-11-26; no register was searched; no lawyer was asked.
- Not read, by the brief: any commercial astrology SDK or its documentation; Jagannatha Hora.

## 13. Licence notes and attribution strings (for the pack's `ATTRIBUTION.md` and `docs/ATTRIBUTION-deps.md` when built; not applicable until the owner answers question 1)
| Source | Licence | Used for |
|---|---|---|
| Brihat Parashara Hora Shastra, English (R. Santhanam, 1984; an edition of an unnamed translator) | in copyright / unknown | the parts, start signs, steps and ranges read as facts; the Shashtiamsa worked note; no sentence copied (question 1) |
| Sharma, BPHS vol. I (1999) | in copyright; not read | the printed Shashtiamsa rows, as moira's test transcribes them (second hand) |
| K. S. Charak, Elements of Vedic Astrology | not read | the tables of VedAstro, used as a second chain |
| P. V. R. Narasimha Rao, Vedic Astrology: An Integrated Approach | not read | cited by PyJHora and jyotishganit; PyJHora's Hora table follows it |
| PyJHora (AGPL-3.0) | AGPL-3.0 | tables and constants read as text (D2, D5, D7, D30, D60); no code or comment copied |
| jyotishganit, moira, VedAstro (MIT) | MIT | rules and tables read as text; moira's test rows and oracle data as cross-checks; no table copied |
| Maitreya 8 (GPL-2.0-or-later) | GPL-2.0-or-later | `Varga.cpp` read by the collector as text; the D30 even cut points as a disagreement; no code copied |
| Wikipedia (Varga; Shashtiamsa) | CC BY-SA 4.0 | pointers only; no text in the pack |
**Draft attribution line for the pack's `ATTRIBUTION.md`:** "The divisional-chart rules of `vargas.yaml` (the parts, the start signs and the step of the sixteen divisions of chapter 6 of the Brihat Parashara Hora Shastra, the ranges of the Trimshamsa and the count of the Shashtiamsa) are facts given in that work (in the English editions of R. Santhanam, 1984, and of an unnamed translator, read as text) and found in the open-source calculators PyJHora, jyotishganit, moira, VedAstro and Maitreya, which were read as text and compared; the printed rows of the Shashtiamsa are as moira's tests transcribe them from the edition of Sharma (1999), which was not read; no code, comment or sentence of any of them or of any translation is copied. The file holds names and numbers only: nothing says what a division or a placement means." The provenance of each row (3.2) goes into `ATTRIBUTION.md` in the same words.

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

