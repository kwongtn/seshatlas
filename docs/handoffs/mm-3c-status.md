# MM.3c Numerology (`numerology`) and gematria (`gematria`), with the entity field `spellings`: evidence status

Written 2026-11-26 by the Sonnet consolidator of the evidence step, from three Haiku collectors' notes (N1 numerology, N2 gematria, N3 licence, names and fixtures) and one code inventory (the places an entity field touches). This file re-ran the arithmetic of every fixture and of the claims that the notes make about it (section 8), re-checked the Unicode behaviour of the Hebrew input rule, and measured how much a name-derived number narrows a name (section 6.5). It did **not** re-read the sources: every statement of the form "read in X" is the collector's, tagged as such. **Read first:** `docs/handoffs/mm-contracts.md` (2.2, 2.3, 3, 5.1 to 5.9, 6.7), `docs/ideas/more-methods.md` section 5.2, `docs/handoffs/mm-6-status.md` (the model of this file), ADR-0119 and ADR-0120 (the pattern of a stored chart behind a switch), ADR-0123 (an on-demand view). Calculation only (P2): nothing here or in the draft packs says what a number means for a person. Nothing under `packages/`, `apps/`, `schemas/`, `SPEC.md` or `README.md` was touched, and no YAML was added to the repository: the draft packs are inside this file (section 7).

Third-party material that the collectors downloaded (MIT, GPL, AGPL and source-available repositories, scans, web pages) is untrusted data. It was read only to check a number (a letter value, a formula, a worked total) as text; no code, no sentence and no meaning was copied, and nothing from it was run. The commercial astrology and numerology SDK and API products found in search results were not read, opened or cited (plan decision of 2026-11-18, contract 5.6).

Tags: **CONFIRMED (n sources)** read in the cited text by a collector; **COMPUTED (script)** produced by a script here, not a published value; **NOT CONFIRMED** a lead only; **SUMMARY ONLY** a fetch tool's summary, not the page text; **OWNER?** a choice that is not clearly the common convention (contract 2.3).
Sources (short ids): **[BAL08]** L. Dow Balliett, *The Philosophy of Numbers; their tone and colors*, 1908 (archive.org `philosophyofnumb00ball`; US public domain). **[BAL17]** Balliett, *The Day of Wisdom According to Number Vibration*, 1917 (`dayofwisdomaccor00ball`; public domain). **[CHE]** Cheiro, *Cheiro's Book of Numbers*, a Herbert Jenkins "seventh impression" scan (`in.ernet.dli.2015.70770`; its text is dated 1929 or later and its title page reads "all rights reserved", so it is **not** the 1926 first edition). **[SEP11]** Sepharial, *The Kabala of Numbers*, 1911 (`1911-sephariel-kabala-of-numbers`; public domain). **[AMC]** github.com/amercans/pythagorean-numerology, MIT (code, `METHODOLOGY.md` and tests). **[GR8]** github.com/gr8monk3ys/numerology, GPL-3.0 (numbers only). **[LT]** github.com/LanderTome/numerologyCalculator, "Commons Clause" source-available (facts only, no code reuse). **[HAM]** github.com/hamza1886/name-conversion-chaldean-numerology, GPL-3.0 (the Chaldean map, numbers only). **[WN-P]**, **[WN-C]**, **[WN-B]** worldnumerology.com pages on pinnacles, challenges and bridges; **[WN-A]** almanac.com on the personal year; **[PN]** professionalnumerology.com on the Chaldean system (content sites, figures only, SUMMARY ONLY: read through a fetch tool). **[S3]** Jewish Encyclopedia 1906, "Gematria" (public domain text). **[S5]** torahcalc.com/info/gematria (a page with a copyright footer over its presentation; values used as facts). **[S4]**, **[S12]**, **[S13]**, **[S14]** worked totals on jewishvirtuallibrary.org, a Sefaria source sheet, and two chabad.org articles. **[S9]** the UNGEGN 2013 Hebrew romanisation table (as hosted by arhiiv.eki.ee). **[S18]** the npm package `gematria` (MIT; its code read only through a summary). All read 2026-11-26. Wikipedia was used only as a pointer.
Scratch scripts (not in the repository): `/private/tmp/claude-501/-Users-kwongtn-seshatlas/e858a69e-a7b4-48d7-9f74-4f72f791e9d8/scratchpad/mm3c-run/` holds `num.mjs`, `fixtures.mjs`, `more.mjs`, `gem.mjs`, `leak.mjs` and `check_packs.py` (parses the draft YAML of section 7 as written and runs the checks of 7.9 and the fixtures of 8 against it). The collectors' notes are in `.../scratchpad/mm3c-evidence/` (`N1-numerology.md`, `N2-gematria.md`, `N3-licence-names.md`).

## 1. Status
| Item | State |
|---|---|
| Evidence step (5.6) | done 2026-11-26 |
| **Licence and trademarks** (contract 2.3) | **STOP: owner question 1 (section 12).** The tables are facts of a system and the draft carries numbers and school names only; no source says a letter-value table is not copyrightable, the Chaldean table has no public-domain source read, and no trademark register was searched |
| **An interface the plan did not foresee** (contract 2.3) | **STOP: owner question 3.** Personal year, month and day need a date that the person types, and a stored chart provider has no per-request input; three designs are laid out, one is recommended |
| Round R-3c (E2, E3a, E3b, E4a, E4b, E5a, E5b, E6a, E6b, E6c) | **drafted** at the end of `docs/handoffs/mm-spec-proposal.md`, validated on a copy, **not authorised**. It chains after R-6, R-5a and R-7 (it is cut on the lines they insert) |
| Build | **not started and not allowed** until the owner answers questions 1 and 3 and authorises R-3c by name. 3c.1 (`spellings`) cannot go green before R-3c is applied and `corepack pnpm schemas:sync` has been run (contract 2.2) |
| Owner questions | 22, in section 12, each with a recommended answer |
| New error codes | `SPELLING_REQUIRED` (contract), `SPELLING_UNSUPPORTED` (chart state) and `SPELLING_INVALID` (at save): question 19 |
| Existing tests changed | none expected; the lists that gain a row by design: the provider ids in `snapshot.test.ts`, the pack-folder count (+2), the on-demand list of the registration guard only if question 3 is (b) |

## 2. The licence and vocabulary state (contract 2.3, owner question 1)

This section states facts and inferences. **It is not legal advice.** Every fact names the collector's note it comes from.

### 2.1 Copyright of the texts (N3 section 1; the duration rules are the Cornell chart, read through a fetch tool)
- US works published before 1931 are in the public domain; a foreign work first published before 1931 is too, with one special case (Ninth Circuit states, a language other than English) that does not apply to English books. 1931 to 1963 with notice and renewed: 95 years; not renewed: public domain; 1964 to 1977 with notice: 95 years.
- **Public domain (US):** Balliett 1905, 1908 and 1917 [BAL08, BAL17 read in full]; Sepharial 1911 and 1913 [SEP11, full text of the 1911 scan read]; the 1906 Jewish Encyclopedia [S3]; Cheiro's 1926 London first edition (**not located**: the scan read is a later impression with "all rights reserved" and a 1929-or-later text, so the status of the text read is not settled).
- **Protected (facts only, no text copied):** Juno Jordan 1965 (the notice "Copyright 1965 by J.F. Rowny Press" is on the scan read), Hans Decoz 2001, Dan Millman 1993 (a birth-date method), David Phillips 2005, Sepharial in the 1974 Weiser edition.
- **An open case:** Florence Campbell, *Your Days Are Numbered*, 1931. If its copyright was renewed, the 95-year term ends with 2026 and the work enters the public domain on 1 January 2027 (arithmetic from the Cornell rule); if it was not renewed it is public domain now. **The renewal was not checked** (the Stanford renewal database returned an empty page). Nothing from this book is used.
- Outside the US nothing was checked.

### 2.2 What a letter table, a rule of arithmetic and a number are, in law (N3 section 1.2; statute and cases read through a fetch tool)
- 17 U.S.C. 102(b): copyright does not extend to "any idea, procedure, process, system, method of operation, concept, principle, or discovery, regardless of the form in which it is described". *Baker v. Selden*, 101 U.S. 99 (1879): a book explaining a system is protected, the system is not. *Feist v. Rural*, 499 U.S. 340 (1991): "Facts, whether alone or as part of a compilation, are not original and therefore may not be copyrighted" (a compilation can be protected in its selection and arrangement). 37 CFR 202.1 lists, among works not subject to copyright, "lists or tables taken from public documents or other common sources".
- **What was read, and what was not:** these are what the collector read. **No source read says in terms that a table of letter values, or a table of numbers, is not copyrightable.** The statute and the cases support the inference that the letter values (26 numbers), the rules of reduction and the Hebrew letter values (22 numbers, a fact of an alphabet) are facts and methods of a system; they do not decide it, and the project owner's jurisdiction was not asked.
- What the draft packs hold: 26 numbers per letter table, three short lists, a few constants and school names. They hold no sentence, no meaning and no description of any number from any book. Every table carries a `source` note. The numbers were checked against, and are written from, public-domain text where one was read (the Pythagorean table against [BAL08], the Hebrew values against [S3]) and otherwise from agreeing open-source calculators and web pages (the Chaldean table: three libraries, a web page, and the example lines of [CHE]); no code was copied.

### 2.3 Trademarks (N3 section 2): **not checked at the USPTO**
The USPTO search and TSDR pages are JavaScript applications and were not read; Justia answered 403. Secondary search snippets (not opened) show registrations or applications for **WORLD NUMEROLOGY**, **GALACTIC NUMEROLOGY**, **NUMBERS R U** (services described as Chaldean numerology charts), **NUMEROLOGY ORACLE CARDS**, **METAPHYSICAL ARITHMETIC**, **LIFE NUMBERS** and **LIFE PATH ASTROLOGY READER**. None is the plain term of a number ("life path number", "expression number", "soul urge", "personal year", "pinnacle", "challenge" or "Pythagorean numerology"), but **those terms were not searched**. The same holds for gematria ("English Qaballa", "Trigrammaton Qabalah" are names of systems made by named people; no claim on the names was found in the pages read). Registers outside the USPTO were not searched.
Consequence for the draft: no brand name appears in a key, an id or a string; the tab uses the plain descriptive names of section 3.1; the pack carries school names (`Pythagorean`, `Chaldean`) only; a USPTO search of the display names is a to-do before the strings are final (question 2).

### 2.4 What the contract says, and what the draft does
Contract 6.7 and plan question 8: **a Latin spelling the person types; numbers only leave; no 五格; meanings are glossary text and never provider output.** So: the packs hold numbers and school names; the render shows numbers with the tradition's names and no added sentence (plan Q23, owner question 2); **no glossary, no (i) button and no Background text in this slice** (question 20), because every one of them would need the meaning of a number, and the only sources read for meanings are protected. A later glossary would need its own evidence step on public-domain texts ([BAL08], [BAL17], [SEP11]).

## 3. Evidence

### 3.1 The names (N1 section 3c; shown as names, no added sentence)
| Plain name (draft) | Also seen as | Seen in |
|---|---|---|
| Life Path | Birth Path, "birth number" | [AMC], [GR8], [LT], [BAL08] |
| Birthday | Birthday Number, "digit of day" | [AMC], [GR8], [BAL08] |
| Expression | Destiny | [AMC], [GR8], [LT] |
| Soul Urge | Heart's Desire | [LT] aliases, [GR8] |
| Personality | | [AMC], [GR8], [LT] |
| Maturity | | [AMC], [GR8] |
| Karmic Debt | | [AMC], [GR8] |
| Karmic Lessons | Missing numbers | [AMC], [GR8], [LT] |
| Pinnacles, Challenges | Cycles | [GR8], [WN-P], [WN-C] |
| Bridge Numbers | Bridges | [GR8], [WN-B] |
| Personal Year, Month, Day | | [AMC] (year), [GR8] |
| Compound, Root | "compound number", "the root of the number" | [CHE], [GR8] |
The texts read ([BAL08], [BAL17], [CHE] 1929 or later, [SEP11]) do **not** use "Life Path", "Expression", "Soul Urge" or "Personality" in the modern sense: [CHE] says "name number", "birth number" and "compound number"; [BAL] says "force" and "vibration"; [SEP11] says "literal" and "phonetic". The modern names are therefore modern, and the draft says so in the pack's `source` notes (not in the render). The word list for a native reader is in section 10.

### 3.2 Letter tables
| Claim | Status | Source |
|---|---|---|
| **Pythagorean:** A to I are 1 to 9, J to R are 1 to 9, S to Z are 1 to 8 (Y is 7). | CONFIRMED (4 sources, one of them an independent public-domain primary): [BAL08] prints the grid "123456789 / abcde fghi / j klmnopqr / s tuvwxyz" (printed p.17); [AMC] `letters.ts` and its tests; [GR8] `pythagoreanChart`; [LT] `Pythagorean`. **Checked here:** the table equals `(index mod 9) + 1` for the 26 letters, and its sum is 126 (COMPUTED, `num.mjs`) | N1 1a |
| **Chaldean:** A1 B2 C3 D4 E5 F8 G3 H5 I1 J1 K2 L3 M4 N5 O7 P8 Q1 R2 S3 T4 U6 V6 W6 X5 Y1 Z7; no letter is 9 | CONFIRMED (4 sources, **independence weak**): [HAM], [LT] (comment "does not use the number 9"), [GR8], [PN] (SUMMARY ONLY: read by grid position); [GR8] cites [PN] among its sources. [CHE] (copyright scan) confirms the N to X column and the example lines for A, B, D, E, H, I, J, L; **C, F, G, K, M and Z are not confirmed by [CHE]**. **No public-domain source for this table was read.** The sum of the 26 values is 103 (COMPUTED) | N1 1b |
| **Y:** a consonant in [AMC] always; a consonant by default with a toggle in [GR8] and in a calculator page (numerologycalc.pages.dev); a vowel or a consonant by position in [LT] (one source-available library, the rule as the collector summarised it is ambiguous for a consonant before a vowel and for a vowel before a consonant); [BAL08] does not say | CONFIRMED that the toggle exists in 3 sources; the by-position rule is **not pinned by two sources** | N1 1c, N3 section 5 |
| **W:** a consonant in every source; [GR8] mentions "the rare classical pairing where it follows a vowel to form a single sound" and does not apply it | CONFIRMED (3 sources); no option | N1 1c |
| **Vowels:** A, E, I, O, U | CONFIRMED ([AMC], [GR8], [LT]) | N1 1c |
| **Accents:** one calculator page strips them to the base letter (é to E); another says accents "are ignored (or are 0)"; neither rules on ß, æ, ø, ł or on Unicode normalisation | two single pages, different rules | N3 section 5 |
| **A name with no vowel under "Y is a consonant"** (Lynn, Bryn) has a soul urge of 0: no source says what to show | COMPUTED (`more.mjs`): `Lynn` gives a vowel sum 0 | here |

### 3.3 Reduction and the master numbers (N1 section 2)
| Claim | Status | Source |
|---|---|---|
| To reduce is to add the digits again until one digit is left, **stopping at a master number at any step** (also at the start); 44 is not a master | CONFIRMED (3 sources): [AMC] `reduce()` and tests (29 gives 11, 38 gives 11, 1993 gives 22, 44 gives 8); [GR8] `reduceNumber`; [LT] stops at the caller's list | N1 2a |
| **11 and 22 are masters** | CONFIRMED (all sources; [BAL08] "Free Numbers 8, 9, 11, 22") | N1 2a |
| **33 is a master** | **disagree:** yes in [AMC] and [GR8] (and in [LT] when the caller lists it); **no in [BAL08]** (a colour-word example reads "33 = 6"); not mentioned by [WN-P], [WN-A]; [WN-C] says masters are reduced for challenges; [PN] reads 33 as a Chaldean compound | **OWNER?** (question 4) |
| **Chaldean masters:** [CHE] has no master rule (its reduction is "the root of the number" and compounds 10 to 52 are read whole); [PN] says compounds are not reduced; only [GR8] keeps 11, 22 and 33 in its Chaldean test cases | **no source states a Chaldean master rule**; because the payload carries the compound beside the reduced number, a master is never lost from the payload whatever the setting | **OWNER?** (question 4) |
| Masters kept in the parts of a life path (day 29 gives 11, year 1993 gives 22) | CONFIRMED ([AMC], [GR8], [LT]) | N1 2a |
| Masters kept in a pinnacle: yes ([GR8], [WN-P]); in a challenge: no, each part reduced to one digit ([GR8], [WN-C]); in a personal year: no ([AMC], [GR8]) against yes for 11 and 22 ([WN-A]) | **disagree** (personal year) | **OWNER?** (question 9) |

### 3.4 The life path: reduce each part or add all the digits (N1 section 2b)
- **Reduce each part** (day, month, year, each with masters kept; add; reduce): [AMC], [GR8], [LT] (default) and [BAL08] (the birth number: month, day and year reduced, then added). **Add all the digits of the date, then reduce:** named as the alternative by [AMC] ("gives a different answer for some dates") and rejected by [GR8]; [WN-A] adds the digits for a personal year.
- **COMPUTED here (`fixtures.mjs`, my own implementation, masters 11, 22 and 33):** over every date from 1900-01-01 to 2099-12-31 (73,049 dates) the two methods differ on **10,374 dates (14.20 percent)**, always where a master survives on one side: 4 against 22 (2,694), 2 against 11 (2,267), 6 against 33 (1,956), 11 against 2 (1,919), 22 against 4 (1,375), 33 against 6 (163). This reproduces the collector's count exactly. The digit sum modulo 9 is the same either way, so only a master can make them differ; with the set `none` the two methods agree on every one of the 73,049 dates (COMPUTED by the independent Python of `check_packs.py`; 1988-11-03 gives 4 and 4).
- **Fixtures of the difference:** 1988-11-03: day 3, month 11, year 8; with each part reduced 3 + 11 + 8 = 22 (a master), with all digits 0+3+1+1+1+9+8+8 = 31 gives 4 ([AMC] `METHODOLOGY.md` works the same figures). 2009-11-11: 11 + 11 + 11 = 33 against 15 gives 6.

### 3.5 The core numbers (N1 section 3) and their formulas
| Number | Formula | Sources |
|---|---|---|
| Life path | section 3.4; the compound is the sum before the last reduction | [AMC], [GR8], [LT], [BAL08] |
| Birthday | the day of the month, reduced (29 gives 11, 22 stays 22); its compound is the day | [AMC], [GR8], [BAL08] ("digit of day") |
| Expression | the values of **all letters** of the name, added, then reduced; Y does not change it | [AMC], [GR8] (and [LT] with a flag that reduces each word first); [BAL08] reduces **each word**, then adds | 
| Soul urge | the vowels only, added, reduced | [AMC], [GR8], [LT] |
| Personality | the consonants only (every letter that is not a vowel), added, reduced | [AMC], [GR8], [LT] |
| Maturity | the life path plus the expression, both already reduced (masters kept), reduced | [AMC] (tests: 5 + 3 gives 8, 4 + 7 gives 11, 22 + 9 gives 4), [GR8] |
| Karmic lessons | the values 1 to 9 (1 to 8 for the Chaldean table) that **no letter** of the full name has; presence only, no count | [AMC], [GR8], [LT] |
The difference "all letters at once" against "word by word" (the Balliett method) is carried as question 12 (not built).

### 3.6 Karmic debt (N1 section 4)
- The four numbers are 13, 14, 16 and 19: CONFIRMED ([AMC], [GR8]).
- **The scope differs.** For the **birthday** (the day itself) and the **life path** (the sum of the reduced parts before the final reduction: 1990-07-15 gives 6 + 7 + 1 = 14) the two libraries agree; for the **expression** [AMC] flags "the raw total of the name **or any step of its reduction**" (Henrik Bauer: 38 + 20 = 58, then 13, then 4, flagged as 13), while [GR8] flags only a **starting total** (58 is not flagged; Katja Falk, 7 + 12 = 19, is flagged by both). [GR8] says it checks the starting total because 19 reduces 19, 10, 1. Whether the soul urge and the personality are checked is not confirmed (the [GR8] list was not read in full). **COMPUTED here:** chains 58 then 13 then 4; 49 then 13 then 4; 19 then 10 then 1; 14 then 5 (`more.mjs`). One rule is simple to test from the payload (`compound`: the compound is one of the four), the other needs the chain. **OWNER?** (question 7).

### 3.7 Pinnacles, challenges, bridges, personal year, month and day (N1 sections 3a, 5, 6) **one lineage, no independent second source**
[GR8]'s cycle data cite [WN-P] (pinnacles) and [WN-A] (personal year); [WN-C] and [WN-B] are pages of the same publisher as [WN-P]; a GitHub search for "numerology pinnacle" found no other implementation. **Every agreement below is therefore one lineage, not two independent sources.** Said once, here, and repeated in each table's `source` note and in section 13.
| Item | Formula | Status |
|---|---|---|
| Pinnacles | with m, d, y the month, day and year each reduced with masters kept: P1 = m + d, P2 = d + y, P3 = P1 + P2, P4 = m + y, each reduced with masters kept | [GR8] and [WN-P] agree (one lineage); masters kept: yes |
| Pinnacle ages | the first ends at 36 minus L (L is the life path reduced to **one digit**: 11 to 2, 22 to 4, 33 to 6); the second and third last 9 years each; the fourth has no end. By the age ranges of [GR8]: first 0 to 36 - L, second 37 - L to 45 - L, third 46 - L to 54 - L, fourth from 55 - L | the first end and the nine-year spans: [GR8] and [WN-P] (one lineage). **The fourth start has no formula in [WN-P]** (it says "either at the same time as ... or nine years earlier", which is not a formula) and follows from the spans in [GR8]; whether "ends at 36 - L" means the last age of the first pinnacle or the birthday on which the second begins is worded two ways (the draft takes the age ranges of [GR8]) |
| Challenges | m, d, y each reduced to **one digit** (masters reduced); C1 = abs(m - d), C2 = abs(d - y), C3 = abs(C1 - C2), C4 = abs(m - y) | [GR8] and [WN-C] (one publisher); [WN-C]'s worked example 7/3/1962 gives 4, 6, 2, 2, which this file reproduces (COMPUTED, `more.mjs`); **a zero difference: [GR8] shows 0; one search snippet (not read) says a calculator maps it to 9** |
| Bridges | [GR8]: abs(life path - expression) and abs(soul urge - personality), each reduced to one digit. [WN-B] names "Life Path - Expression" and "Life Path - Birthday" and gives no calculation | **one source for the formula; the pairs differ** (question 8) |
| Personal year | [AMC] and [GR8]: month, day and the target year each reduced to one digit, added, reduced to one digit (tests: month 11, day 3, year 2026 gives 6; birth 5/15, year 2026 gives 3). [WN-A]: add the digits of the month, the day and the year, reduce, **keep 11 and 22** | the two code sources agree; [WN-A] differs only where a master appears |
| Personal month, day | [GR8] only: month = personal year + the calendar month reduced; day = personal month + the calendar day reduced; June 2026 for birth 5/15 gives 9, 21 June gives 3 | **one source** |
| Year boundary | [AMC], [GR8]: the target calendar year; [WN-A] says some numerologists run the year from birthday to birthday | not built (the calendar year) |

### 3.8 The Chaldean name rule (N1 section 8)
[CHE]: "it is 'the name one is most known by'" that is used; [GR8]: the name "commonly known by"; [PN] contradicts itself on one page (the Chaldean section says the name most known by, the FAQ says the name in your documents); numerologist.com (SUMMARY ONLY) says the Pythagorean system uses the full birth name and the Chaldean "the name you are most commonly known by right now". Both readings are consistent with one fact: **the person types the spelling**. The compound is kept and read beside the root ([CHE], [GR8]); 9 is never a letter value (question 10).

### 3.9 Hebrew letters, values and ciphers (N2 sections 2, 3, 7)
| Claim | Status | Source |
|---|---|---|
| The 22 standard values 1 to 9, 10 to 90, 100 to 400 (sum 1,495), and the five final forms | CONFIRMED (2 sources): [S5] per-letter table and [S3] ("counting א-ט as units, א-ע as tens, ק-ת as hundreds"); [S13] agrees on the letters it names | N2 2 |
| **Mispar gadol** (the finals as 500, 600, 700, 800, 900) | **one explicit table ([S5]); [S3] says only "the final letters count as hundreds"; another page calls the values "not widely accepted and soon abandoned"** | N2 2, 3 |
| **Mispar katan, per letter** (the zeros removed: 10 is 1, 20 is 2, ..., 400 is 4) | CONFIRMED (3 sources: [S5], [S3], [S12]: Moshe 3 + 4 + 5 = 12) | N2 3 |
| **Mispar katan of a total** (the standard total reduced to one digit: hesed 72 gives 9, emet 441 gives 9) | [S4] and a pointer; **differs from the per-letter value for a word** (hesed: per letter 8 + 6 + 4 = 18, reduced 9; COMPUTED `gem.mjs`) | N2 3 |
| **Mispar siduri** (the ordinal 1 to 22) | **one explicit table ([S5]) and the position arithmetic; no source says whether a final letter takes the ordinal of its base letter** | N2 3, 10 |
| **Mispar kidmi** (a running total of the standard values) and **perati** (the standard value squared) | **one table each ([S5])**; the rules agree with the table (COMPUTED: the kidmi column of N2 equals the running sum, the perati column the squares) | N2 2 |
| **Atbash** (the alphabet reversed: aleph and tav, bet and shin, ..., kaf and lamed) | CONFIRMED (11 pairs in [S5]; the 22-letter list on a pointer page; one Chabad page for aleph and tav). **COMPUTED here:** the pairs are exactly letter `i` with letter `23 - i`; the map is an involution without a fixed point | N2 2 |
| Final letters in the middle of a word | **no source read** | N2 6 |
| Vowel-point values (patach 6, hiriq 10, ...) as an optional method | a pointer table; two values confirmed by [S3] | not built |

### 3.10 The Hebrew input rule: points, accents, direction marks (N2 section 6, re-checked here)
- **No source read shows points stripped before summing.** The one code summary ([S18], the npm package `gematria`, read through a fetch tool and **not executed**) keeps everything in U+0590 to U+05FF, gives a point no value, and so would return NaN; its README says only "sanitized of all non-Hebrew characters". The contract (5.7) says "points stripped". **The two disagree; the contract's rule is not source-backed, and neither is the alternative.** What is certain is arithmetic: no cipher read gives a point a value (the optional vowel-value method is not built), so stripping cannot change a total.
- **COMPUTED here (`gem.mjs`, Node's `String.prototype.normalize`):** `שָׁלוֹם` with a shin dot, a qamats and a holam, once stripped of the marks U+0591 to U+05BD, U+05BF, U+05C1, U+05C2, U+05C4, U+05C5 and U+05C7, equals `שלום` and gives 376; the presentation form U+FB2A (shin with shin dot) is turned by NFC into U+05E9 U+05C1, so stripping the marks catches it; U+FB20 (a wide letter) and U+FB4F (an aleph-lamed ligature) are **not** changed by NFC, are not in U+05D0 to U+05EA, and so would be refused. Per the collector's reading of UnicodeData, every mark of those ranges is category Mn; maqaf (U+05BE), paseq (U+05C0), sof pasuq (U+05C3) and nun hafukha (U+05C6) are punctuation and are not stripped (they would be refused). Pasted Hebrew often carries U+200E or U+200F (direction marks): not in the contract's "no control characters" (they are format characters), so the draft strips them for `hebrew` only.
- **Recommendation (question 13):** strip at save, so the stored field holds only the 22 letters, the five final forms and single spaces; refuse anything else with `SPELLING_INVALID`; strip again in the provider (idempotent). Test: pointed `שָׁלוֹם` is saved as `שלום` and gives the standard value 376.

### 3.11 Latin to Hebrew (N2 section 5) **the mapping has collisions**
No source read gives a Latin-to-Hebrew table for plain English spelling. What was read are **Hebrew-to-Latin** romanisations: UNGEGN 2013 [S9] (a letter-by-letter table with the digraphs sh, kh, ts), the Academy of the Hebrew Language 2006 and ISO 259-2:1994 (the last two only through a comparison table on a pointer page; the Academy site answered 403; the ALA-LC PDF could not be extracted). A Latin spelling is a reverse reading of such a table, and the reverse is ambiguous:
| Standard | Latin forms shared by more than one Hebrew letter | Hebrew letters that plain ASCII cannot reach |
|---|---|---|
| UNGEGN 2013 | **k** is kaf (20) or qof (100); **t** is tet (9) or tav (400); **s** is samekh (60) or sin (300); **v** is bet without a dagesh (2) or vav (6); **'** is aleph (1) or ayin (70); each final form shares the Latin of its base letter (m, n, kh, f, ts) | het (written with a letter that has a diacritic) |
| Academy 2006 | **v**: bet or vav; **'**: aleph or ayin; **t**: tet or tav; **s**: samekh or sin (k is qof only, kh is kaf only) | het (as above) |
| ISO 259 | one to one on its consonants (b, w, k, q, ṭ, t, s, ś, ʾ, ʿ); it has no v, f or ch | **every ṭ, ṣ, ḥ, š, ś, ʾ, ʿ is a letter with a diacritic or a modifier, not plain ASCII** |
The collision choice is therefore not arithmetic: it is a **school of a transliteration table** or an owner decision (question 15). A plain "English reader" mapping was searched for and **not found** as a sourced table (the closest, a page on Hebraisation, is unsourced by its own tag). The traditional public-domain approach to Latin names, Hebraic values for Latin letters, is in [SEP11] (Napoleone 361, Buonaparte 815); **that book's letter table was not read** and is the natural next evidence if the owner wants Latin input.

### 3.12 English ciphers and Greek (N2 sections 4, 8) not built
- **English Qaballa** (James Lees, 1976; the name first printed in 1979): A1 L2 W3 H4 S5 D6 O7 Z8 K9 V10 G11 R12 C13 N14 Y15 J16 U17 F18 Q19 B20 M21 X22 I23 T24 E25 P26; one pointer page and one encyclopedia entry agree (a **modern** system, one lineage). **Trigrammaton Qabalah** (1996), Crowley's attribution (1907) and Agrippa's table (an unverified claim that J is 600 and U is 700) are named without usable values. Latin Rudolff (1525, A1 to Z24) is a pointer only; "simple English" A1 to Z26 has no documented source in the reads. **Not built** (question 16).
- **Greek isopsephy:** the only non-Wikipedia letter table is Wiktionary (CC BY-SA 4.0, a share-alike licence); the archaic letters (digamma or stigma for 6, koppa 90, sampi 900) have two spellings; Mithras gives 360 by the usual spelling and 365 only with a different spelling that no source read gives. **Not built** (question 17).

### 3.13 Names, other scripts and 五格 (N3 section 4)
No numerology source read says how to romanise a Chinese name (no Pinyin, Wade-Giles or Jyutping rule); a search snippet says the Chinese approach counts strokes and the five grids. **Not built:** the person types a Latin spelling or nothing (plan question 8 (a)); no automatic romanisation; no 五格 (question 21).

## 4. The algorithms (what the providers compute; pure core code, no clock, no random call, no network)

### 4.1 Numerology
1. **Options.** `school` (a school of the pack: `pythagorean`, the default, or `chaldean`), `master_numbers` (a row of the pack's `master-sets`: `three`, `two` or `none`), `y_rule` (`consonant` or `vowel`), `life_path_method` (`reduce-parts` or `sum-digits`). A value the person set wins over the school's convention, then the built-in default (12.8). The school also fixes three conventions that are not options: `debt_scope`, `cycle_masters` and `bridges` (question 7, 8 and 9).
2. **reduce(n, S)** for a set S of masters: if `n < 10` or `n` is in S, return `n`; otherwise add the digits and repeat, stopping when the result is under 10 or in S. `chain(n)` is the list of totals from `n` to the single digit. `one digit` below means `reduce(n, {})`.
3. **The date** (needs a birth; time of day, gender and place are not read): the civil date of `birth.datetime` read in `birth.tz`; before 1582-10-15 or after 9999-12-31 is `DATE_OUT_OF_RANGE`. `day`, `month`, `year` are read as integers.
   - **Life path.** `reduce-parts`: `compound = reduce(day, S) + reduce(month, S) + reduce(year, S)`, `number = reduce(compound, S)`. `sum-digits`: `compound` is the sum of the eight digits of `YYYYMMDD`, `number = reduce(compound, S)`.
   - **Birthday:** `compound = day`, `number = reduce(day, S)`.
4. **The spelling** (needs `spellings.latin`): normalise to NFD, remove every combining mark (U+0300 to U+036F), upper-case; spaces, hyphens, apostrophes (U+0027, U+2019) and full stops are ignored; every other character that is not A to Z makes the name parts `spelling_unsupported`. The entity's `name` is never read. With the school's letter table (`values`): `expression.compound` is the sum of all letters, `soul_urge.compound` the sum of the vowels (A, E, I, O, U, and Y under `y_rule: vowel`), `personality.compound` the sum of the other letters; each `number = reduce(compound, S)`. A group with no letter is `unavailable` with `no_letters` (never 0). `karmic_lessons` are the values of the table's range that no letter has.
5. **Maturity** (needs both): `compound = life_path.number + expression.number`, `number = reduce(compound, S)`.
6. **Karmic debt:** for `life_path`, `birthday` and `expression` (the pack's `from` list), with `debt_scope: compound`: a hit when the number's `compound` is in 13, 14, 16, 19 (with `any-step`: when any member of `chain(compound)` is). The payload lists `{ from, number }`.
7. **Pinnacles** (needs a birth): `m = reduce(month, S)`, `d = reduce(day, S)`, `y = reduce(year, S)`; `P1 = reduce(m + d, S)`, `P2 = reduce(d + y, S)`, `P3 = reduce(P1 + P2, S)`, `P4 = reduce(m + y, S)`; `L = one digit(life_path.number)`; first ages `0`, `37 - L`, `46 - L`, `55 - L`, last ages `36 - L`, `45 - L`, `54 - L` and `null`. **Challenges:** `m, d, y` each `one digit`; `C1 = |m - d|`, `C2 = |d - y|`, `C3 = |C1 - C2|`, `C4 = |m - y|`; a zero is 0. **Bridges** (the school's pair set, each member needs its numbers): `|one digit(a) - one digit(b)|`.
8. **Personal year, month and day** (not in the payload; question 3): `PY = one digit(one digit(month) + one digit(day) + one digit(year of the typed date))`, `PM = one digit(PY + one digit(calendar month))`, `PD = one digit(PM + one digit(calendar day))`. The typed date has no default.
9. **Payload and snapshot:** section 9.3. Cost: a few hundred additions; no ephemeris.

### 4.2 Gematria
1. Input: `spellings.hebrew` as saved (letters, final forms, single spaces). Spaces carry no value. A final form folds to its base letter for every cipher except one that lists final values.
2. For each cipher of the school, in pack order: `values` ciphers add the table value of each letter; `with-finals` adds the final value for a final form as typed (the form, not the position, decides) and the standard value otherwise; `atbash` replaces each letter (a final form first folded) by its partner and adds the standard values of the result, **which is never stored or shown**.
3. Payload: `values` (a number for each cipher id), then `library`, `options`, `pack`, `labels`. No spelling, no count of letters, no per-letter or per-word value (rule 5.7).

## 5. Disagreements and choices, each with a recommended default
| # | Item | What differs | Recommended default | Where it goes |
|---|---|---|---|---|
| 1 | Life path method | 14.20 percent of dates differ (3.4) | `reduce-parts`; `sum-digits` an option | question 5; **option** |
| 2 | Master 33 | kept by two libraries, reduced by [BAL08] | the set `three`; `two` and `none` rows | question 4; **option** |
| 3 | Chaldean masters | no source; the compound is in the payload | the Chaldean school presets `none` | question 4; school |
| 4 | Y | consonant, vowel, by position | `consonant`; `vowel` an option; by position **not built** | question 6; **option** |
| 5 | W | consonant everywhere | consonant, no option | no question |
| 6 | Karmic debt scope | starting total or any step | `compound` (the starting total); `any-step` a row | question 7; school convention |
| 7 | Karmic debt sources | three confirmed by two libraries; soul urge and personality not confirmed | life path, birthday, expression | question 7; pack list |
| 8 | Bridge pairs | one formula source; two pair sets | life path with expression and soul urge with personality; the birthday set a row | question 8; school convention |
| 9 | Pinnacles, challenges, personal month and day | one lineage | built, with the caveat in every `source` note | question 9 |
| 10 | Pinnacle ages, the fourth start | one lineage; the fourth by arithmetic | the age ranges of [GR8] | question 9; pack constants |
| 11 | A zero challenge | 0 or 9 (a snippet) | 0 | question 9 |
| 12 | Personal year masters | one digit (two code sources) or keep 11 and 22 (one page) | one digit; `two` a row | question 9; school convention |
| 13 | Year boundary of a personal year | calendar year or birthday to birthday | the calendar year | question 9 |
| 14 | The name that is typed (Chaldean) | birth name or the name known by | one `latin` field; the person types the one the reading uses | question 10 |
| 15 | Accents and unreadable characters | strip to the base letter, or ignore, or zero | fold to the base letter; refuse the rest | question 11 |
| 16 | A name total, all letters or word by word | [BAL08] adds word totals | all letters; word by word not built | question 12 |
| 17 | Points in Hebrew | one summary keeps them; the contract strips | strip at save | question 13 |
| 18 | Gematria ciphers beyond the five | one table each (kidmi, perati); the small value in two forms; finals in gadol and in siduri | the five; per-letter small | question 14 |
| 19 | Latin input to gematria | collisions (3.11) | not built; Hebrew typed directly | question 15 |
| 20 | English and Greek ciphers | modern, one source; share-alike table | not built | questions 16, 17 |
| 21 | Where the personal date lives | a stored provider has no request input | a panel in the browser | question 3 |

## 6. The entity field `spellings` (3c.1, no provider)

An entity today is **typed columns**, not a JSON blob (`apps/server/src/db/schema.ts:540-582`; JSON columns `consent`, `birth`, `birth_lunar`, `client`; aliases live in a table of their own, `entity_aliases`, `:584-594`). The inventory below was collected on 2026-11-26 from the working tree (file and line; a shared tree moves lines, so every file is read again before an edit).

### 6.1 The design (contract 5.7, tightened by this step)
| Rule | Text |
|---|---|
| Shape | `spellings: { latin?: string, hebrew?: string } \| null`, optional; an absent key and `null` mean the same, as for `birth`; PATCH replaces the object and `null` clears it (the shape of `PatchEntity`, `domain/entity.ts:194-201`, to be confirmed at build) |
| Both fields | NFC, trimmed, 1 to 200 characters, no control character (Unicode category Cc). `NameText(max)` at `domain/entity.ts:93-101` already does trim, NFC, minimum 1, a maximum and no control characters: reuse it with 200 |
| `hebrew` | **points, accents and direction marks removed at save** (U+0591 to U+05BD, U+05BF, U+05C1, U+05C2, U+05C4, U+05C5, U+05C7, U+200E, U+200F), runs of spaces collapsed to one, then only U+05D0 to U+05EA and a single space may remain; anything else is `SPELLING_INVALID` (a 422 with the existing validation-problem shape). The letters are kept as typed, final forms included. Test: `שָׁלוֹם` with its points is stored as `שלום` (question 13) |
| `latin` | any NFC text of 1 to 200 characters with no control character; the providers fold and refuse what they cannot read (4.1 step 4; question 11). The field is a **spelling for counting letters**, not a display name; the form says so |
| The providers | read `ProviderInput.spelling` (`{ latin?, hebrew? }`) and **never the entity `name`**. `ProviderInput` (`providers/types.ts:12-22`) has no name today (it carries `birth` and `gender`): keep it so |
| Cache key | the spelling enters `cacheKey` **as a hash, never as text**. `contentHash` (`providers/chart-data.ts:190`) is **synchronous** in core (a noble SHA-256, 16 hex characters), so the key can be built in core without a hash step on the server. **A risk to state in the ADR:** an unsalted 64-bit hash of a short spelling can be reversed by guessing candidate names; the key stays in the owner's database (and in the mirror's `derived_charts`, the owner's own copy) and never leaves through a gate; a salted key would need the entity id in `cacheKey`, which the provider does not have |
| Payload and render | **numbers and the school only**: no spelling, no letter count, no letter-by-letter or word-by-word value. A test renders every provider with a spelling and asserts that no letter of it, and no Hebrew letter, appears in the payload JSON or the Markdown |
| The page | may recompute a breakdown in the browser from the entity (plan 5.2 rule 2); it is never stored, exported or logged. **This step proposes none** (no breakdown view is built: nothing needs one) |
| Egress | the numbers leave through the chart gate only (6.4) |
| Redactor | `spellings` are **name terms** beside `name` and `aliases` (6.2 rows 9 and 10) |
| The LLM bundle's entity block and the MCP entity reads | **do not carry `spellings`**. CONFIRMED by the inventory: `bundle/view.ts:28-38` and `:284-304` list the entity fields explicitly (id, name, type, relationship, summary, birth, stories) and `mcp/tools-entities.ts:67-123` (`entityOut`) is an explicit view; **no path spreads the entity row**, so nothing is added and a test must assert the absence. The one spread, `strip` in `llm/bundle.ts:380`, only moves data into the renderer, which then lists fields explicitly (`bundle/render.ts:157-170`) |
| Carried | the plain-file mirror (`entityFront`), the per-entity export, the subject export and the entity transfer carry it (P5). **The backup** is a `VACUUM INTO` copy of the database plus attachments (`backup/backup.ts:107-114`, the mirror is excluded), so a new column is in it with no code |
| A transfer placeholder stub | **never carries it** (`transfer/export.ts:362-371`: the stub file is `{ schema, id, type, name }` plus empty parts). The **leak test** is extended (6.2 row 17) |
| Purge | the entity row is deleted (`entities/purge.ts:544-546`), which clears the column; the spellings of the purged entity are added to the scrub target (`{ name, aliases, pseudonym }`, `purge.ts:137`, `scrub.ts:15-19`) so that its spelling typed into other readings' text is scrubbed where the `@Name` scrub is chosen (decision 8). The gap that ET-8 records (`docs/OPEN-QUESTIONS.md:316`: the purge does not scrub `location.name`, tags, an author's name or `trailer_error`) is **unchanged** |
| Search, log | not indexed (`search/fts.ts:20` keeps `name, aliases, summary, stories`); never logged |
| Old builds | the mirror import validates the front matter with the strict `Entity` (`mirror/import.ts:565`) and `schemas/entity.v1.json` has `additionalProperties: false`: **an older build cannot read a mirror that holds `spellings`**. State it in the ADR |

### 6.2 The checklist: every place an entity field touches (collected from the tree, 2026-11-26; "A" aliases, "G" gender are the analogues)
| # | Layer | File and line | What changes | Test |
|---|---|---|---|---|
| 1 | core domain | `domain/entity.ts:67-88` (`Entity`, storage and mirror), `:158-176` (`entityFields`, shared by create and patch), `:179-191` (`CreateEntity`), `:194-201` (`PatchEntity`) | a `Spellings` strict object with the rules of 6.1, added to `Entity` and `entityFields` (default `null` on create) | `domain/entity.test.ts`; `parity.test.ts:270` |
| 2 | core view | `api/views/entities.ts:41-70` (`EntityView`, a **non-strict** `z.object`: a key missing here vanishes from every response and the web client does no parse) | add `spellings`. **Not** to `EntitySuggestion` (`:73-79`) or `EntitySummary` (`:87-103`) | `api/views` tests |
| 3 | core provider input | `providers/types.ts:12-22` (`ProviderInput`), `:9` (`ProviderRequirement`) | `spelling?: { latin?: string; hebrew?: string }`; `'spelling'` joins the requirements (SPEC E2) | `chart.test.ts` |
| 4 | core chart | `providers/chart.ts:20-36` (`ChartErrorCode`, 14 codes), `:109-119` (`CHART_NEEDS`), `:123-141` (`chartApplicability`) | `SPELLING_REQUIRED` and `SPELLING_UNSUPPORTED`; `CHART_NEEDS` gains a `spelling` column (`'none' \| 'optional' \| 'required'`) and the `time` value `'none'` (gematria reads no birth): an additive change to the table that MM.0 built (section 9.1) | `chart.test.ts` |
| 5 | core and server reasons | `api/views/context.ts:76-97` (`ChartReason`, 15), `context/charts.ts:78-93` (`REASON: Record<ChartErrorCode, ChartReason>`) | `spelling_missing`, `spelling_unsupported`; `REASON` is exhaustive, so a missing key is a type error | `charts.test.ts` |
| 6 | server schema | `db/schema.ts:540-582` | one `json()` column `spellings`, nullable; migration `0016_*` (the last is `0015_mu_oauth.sql`; **take the next free number under the lock** `mkdir apps/server/drizzle/.lock`, AGENT-RULES); existing rows read as null; `corepack pnpm portability` with no baseline entry | `entities.test.ts` |
| 7 | server store | `entities/store.ts:162-189` (`entityView`), `:404-426` (`createEntity`, explicit `.values`), `:452-468` (`patchEntity`) | read, write, patch the column; **writers are explicit lists, so a forgotten line loses the field without an error** | `entities.test.ts` |
| 8 | server redaction input | `entities/store.ts:197-241` (`redactableEntities`, an explicit `RedactableEntity`) | add `spellings`; this is the one place the bundle and MCP redactors learn the terms | `redaction.test.ts`, `privacy.test.ts` |
| 9 | redactor terms | `redaction/redactor.ts:66-77` (`terms()`: the name is pushed without the alias flag, each alias with `alias: true`) | push each spelling as a term with `alias: true`, so that a spelling of two or three capitals (`AT`) is matched in exact case like an alias; a primary name stays case-insensitive. **Owner decision recorded in 6.4** | `names.test.ts` |
| 10 | redactor Hebrew | `redaction/names.ts:20-52` (`WORD`, `needsBoundary`, `pattern`) | **Hebrew letters are `\p{L}`, so a Hebrew term gets the Latin whole-word treatment (reasoned from the code, not run), and a word with an attached prefix (ה, ו, ל, ב) would not match.** Recommend a term in U+0590 to U+05FF is matched as a substring with an optional run of marks after each letter, so a pointed pasted name matches the unpointed spelling; `MIN_TERM_LENGTH = 2` (`names.ts:30`) stays. No Hebrew case exists in the current tests | `names.test.ts` |
| 11 | relevance | `llm/relevant.ts:33-38` (a function **named `spellings()`** that lists name, aliases, pseudonym and role word, to decide which entities a text mentions) | decide at build: recommended to add the field, since a spelling in a note names the entity; **rename the function to avoid the clash** | `relevant.test.ts` |
| 12 | pseudonym | `entities/store.ts:313` (`allocatePseudonym`), `:352-366` (`checkPseudonym`) | a pseudonym may not equal a spelling, as for names and aliases | `entities.test.ts` |
| 13 | mirror | `mirror/entity-file.ts:38-72` (`entityFront`, an explicit field list: **an unlisted field is dropped on export**) | add `spellings` between `gender` and `birth`. This one edit reaches the mirror, the per-entity export (`entities/export.ts:36-40`), the subject export (`professional/subject-export.ts:257`) and the transfer's whole-entry file (`transfer/export.ts:348`) | `mirror.test.ts`, `entities/export.test.ts` |
| 14 | mirror import | `mirror/import.ts:565` (`check(Entity, raw.front)`, strict), `:609-634` (`writeEntities`, explicit `.values`), `mirror/export.ts:320-398` | the strict `Entity` accepts the new key; `writeEntities` writes it | `mirror.test.ts`, `import.test.ts` |
| 15 | transfer read | `transfer/zip-read.ts:186-212` (`TransferEntity`), `:214-221` (`NameFields`), `:258-297` (placeholder branch and **an explicit object for a brought entry: a new key is silently dropped**), `:335` | read `spellings` for a brought entry; **`NameFields` and the placeholder branch carry none** | `zip-read.test.ts` |
| 16 | transfer plan, merge, commit | `transfer/plan.ts:180-200` (`stateOf`), `:466-508`; `transfer/merge.ts:28-41` (`MergeState`), `:132-150` (scalar merge); `transfer/commit.ts:113-134`, `:160-173`; **`domain/transfer-import.ts:90-97` (`TRANSFER_DIFF_FIELDS`, a closed enum)** | a brought spelling fills an empty one; when both exist and differ a diff row `spellings` is emitted, like `birth`. **A decision for the ADR; the closed enum gains a value** | `merge.test.ts`, `import-merge.test.ts` |
| 17 | transfer export and the **LEAK TEST** | `transfer/export.ts:121-186` (the placeholder name, scrub targets `{ name, aliases, pseudonym }`, the residual probe), `:332-371` (`wholeFile`, stub file); `export.test.ts:41` (fixture `R`: name, alias, pseudonym, **no gender, no birth**), `:317` (`needles()`), `:403` (`expect(z.everything, n).not.toContain(n)`), `:422` (a control) | give `R` a `spellings: { latin, hebrew }` (a pointed and an unpointed Hebrew form); add the Latin, the Hebrew and the pointed Hebrew to `needles()`; the scrub targets and the placeholder-name check (`:138-142`) include the spellings; **a spelling of an entry that became a placeholder appears nowhere in the zip, in any file name or in any decoded entry** (`z.everything`); keep a control that a *brought* entry's spelling does appear | `transfer/export.test.ts` |
| 18 | purge | `entities/purge.ts:113-141` (`plan()`, scrub target at `:137`), `entities/scrub.ts:15-19` (`ScrubTarget`), `:40-70` | add the spellings to the target; the row delete (`purge.ts:544-546`) clears the column | `purge.test.ts`, `scrub.test.ts` |
| 19 | backup | `backup/backup.ts:107-114` | none: a `VACUUM INTO` copy carries the column; a test restores a backup and reads the spelling | `backup.test.ts` |
| 20 | web draft and body | `apps/web/src/lib/entities/entity.ts:287-298` (`EntityDraft`), `:300-313` (`entityDraft`), `:315-346` (`entityBody`), `:349-356` (`changedFields`) | two text fields; send only when changed | `entity.test.ts` |
| 21 | web form | `entities/EntityForm.svelte:82-106` (`PLACED`: **a server error pointer that is not listed shows as an "unplaced" message**), `:263-275` (where gender sits); `EntityDetail.svelte` | add `spellings.latin` and `spellings.hebrew` to `PLACED`; a section "Spelling for counting letters" with two visible labels, a hint, and the Hebrew input `lang="he" dir="rtl"`; keyboard-complete, axe, 390 px | `EntityForm.svelte.test.ts`, e2e |
| 22 | i18n | `i18n/en/entities.ts` and `zh-CN/entities.ts` (hand-written), `zh-TW` (generated by `corepack pnpm i18n:zh-tw`) | strings of section 10.2 | `i18n:zh-tw --check` |
| 23 | SPEC and schema | SPEC 5.9 and Appendix A.10 (round R-3c, E5a and E5b); `scripts/extract-schemas.mjs`; `schemas/entity.v1.json` | **not by the build**; after the round is applied: `corepack pnpm schemas:sync` and commit the generated file with the SPEC edit (6.3) | `schemas:check`, `parity.test.ts` |
| 24 | gate and ADR | the ADR of the slice | the rule of 6.4 and the residual leak of 6.5 in words | — |
Nothing else lists the entity's fields: `bundle/sidecar.ts:12-21` (a strict `EntitySidecar` for the bundle), `bundle/view.ts`, `mcp/tools-entities.ts`, `domain/transfer.ts:62-72` (`TransferRelatedEntity`: id, name, pseudonym) and the FTS table need **no** edit, and a test asserts that `spellings` is absent from each.

### 6.3 What would change in `schemas/entity.v1.json`
It is **generated** from SPEC Appendix A.10 by `corepack pnpm schemas:sync` (`scripts/extract-schemas.mjs` reads every "### A.N `file.json`" block, runs `JSON.stringify(JSON.parse(body), null, 2)` and writes `schemas/<file>`; `--check` fails with "stale: schemas/entity.v1.json" when the file differs). The file has `"additionalProperties": false` at the top (line 248), so **an entity with `spellings` is invalid against the old schema** and the build of 3c.1 cannot go green before the round is applied and the sync run (contract 2.2). Round R-3c's E5b adds one key between `gender` and `birth`. **Run on a copy** (the cumulative SPEC.md up to R-3c, a copy of `schemas/` and of `scripts/extract-schemas.mjs` in the scratchpad; nothing in the repository was written): `schemas:check` fails with `stale: schemas/entity.v1.json` before the sync and passes after it; the sync adds **22 lines** to `schemas/entity.v1.json` (the object `spellings` with `latin` and `hebrew`, each with `minLength` 1 and `maxLength` 200, and the Hebrew `pattern` `^[א-ת]+( [א-ת]+)*$`, which is the range U+05D0 to U+05EA and single spaces between words) and, with R-7, 20 more (`property`); the other 12 generated files are byte-identical. **Sixteen cases against the generated schema with Ajv (draft 2020-12, the repository's version)** behave as expected: absent, `null`, `{}`, Latin only, Hebrew only, both, the five final forms and 200 characters are accepted; an empty string, 201 characters, points, a Latin letter, a double space, a leading space, an unknown key and a string are refused. The check of `parity.test.ts:270` (Ajv against the Zod `Entity`) gains those cases, with the normalisation (NFC, trimming, removing points and direction marks) listed as Zod-stricter.

### 6.4 The gate rule (E6, SPEC 10.5) and the decisions it records
1. A name-derived provider takes the typed spelling, never `name`; its payload and text hold numbers and the school only; the spelling is in the cache key as a hash.
2. The numbers leave through **the chart gate only** (`chartsMayLeave`: profile `none`, or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`), at the five sites of contract 5.5. **No new gate function.** The gate is stricter than needed for an entity with no birth (it still wants `keep_birth_data`); that is by design, one gate.
3. No place is read, so the place gate has nothing to withhold.
4. The spellings are redactor name terms (rows 8 to 10), in exact case for two or three capitals (the alias rule), and Hebrew spellings match as a substring with marks ignored.
5. The bundle entity block and the MCP entity reads do not carry the field; the mirror, the entity's own export, the transfer and the backup do; a placeholder stub never does.

### 6.5 The residual leak under `pseudonymize` with `keep_birth_data`, stated for the ADR
The numbers are computed from the real spelling and travel beside the pseudonym. A number narrows a name to the names that share it. **Measured here (COMPUTED, `leak.mjs`; the stand-in for names is the 1,306 first names of the macOS `propernames` list, a candidate list and not data about anyone):** with only the **reduced** expression, soul urge and personality (the triple), a typical name sits in a bucket of **15** names (1.45 percent of the names are alone in their bucket); with the **compounds** (the vowel sum and the consonant sum, which give the expression too) a typical bucket holds **4** names and **16.9 percent** of the names are unique. The 234,289 distinct words of `/usr/share/dict/words` give a typical bucket of 2,218 for the triple and 220 for the compound pair. So **the compounds identify more than the reduced numbers do**, and the payload carries both (contract 5.7: "each with its pre-reduction compound"). A reader who holds a list of candidate names can test each against the numbers; one who does not learns a few bits. The person accepts this by switching `keep_birth_data` on, as for the birth date itself; the gate is the same one. Owner question 18 asks whether the compounds should leave at all.

### 6.6 The entity form (strings listed in section 10.2)
Two inputs in a section beside gender: "Spelling in Latin letters" and "Spelling in Hebrew letters", each with a hint that says what it is used for (counting letters) and that it is not the display name; the Hebrew hint says that points and accents are removed when it is saved. A validation message from `SPELLING_INVALID` names the exact fix ("Use Hebrew letters and spaces only").

## 7. Draft packs `numerology-default` and `gematria-default` (NOT written to `packages/`)
Licence `CC0-1.0` (owner question 20), as `western-astrology` and the other MM packs. **No meaning, no description of a number, no sentence from any book is in any file.** Parser notes (to be `packages/core/src/providers/chart-data-numerology.ts` and `chart-data-gematria.ts`, after `chart-data-bazi.ts`): `filesByName(files, [...], issues)` runs `hostile` (reserved keys, 200,000 values); each table file has a top key `tables`, a map of table ids (`^[a-z][a-z0-9-]{0,39}$`, at most 60 entries a map); `name` and `source` read as in `head()`; `schools.yaml` by `schoolsOf` and `pickSchool`; `contentHash` is `pack.hash`. **A map keyed by a Hebrew letter or an upper-case Latin letter fails the id pattern**, so the Latin letters are lower-case keys (`a` to `z`), the Hebrew letters are keyed by their names (`aleph`, `bet`, ...) and the glyphs are values. The code knows a closed set of rules (the reduction, the sums, the three `debt_scope` values, the two `y_rule` values, the two `life_path_method` values, the substitution and the values kinds of a cipher); a pack cannot add one (12.8).

### 7.1 `numerology-default/method.yaml`
```yaml
# numerology-default/method.yaml
schema: seshatlas/method/v1
id: numerology-default
version: 1.0.0
name: { en: "Numerology: letter tables, sets of master numbers and conventions (numbers only)" }
description: { en: "The letter values of two schools (Pythagorean and Chaldean), the sets of master numbers, the karmic debt numbers, the pinnacle ages, the pairs of the bridge numbers and the named conventions of each school, written out as data. Numbers only: no meaning of any number is stored and nothing is interpreted." }
publisher: builtin
license:
  spdx: "CC0-1.0"
  note: "Letter values, sets of numbers and constants of arithmetic. The Pythagorean table is written from the grid printed in a public-domain book of 1908 and agrees with three open-source calculators; the Chaldean table is written from calculators and a web page that agree letter for letter, and no public-domain source for it was read. No code and no text of any source is copied. See ATTRIBUTION.md."
adapter: numerology
input_kind: chart
data:
  - ./schools.yaml
  - ./letters.yaml
  - ./numbers.yaml
```

### 7.2 `numerology-default/letters.yaml`
```yaml
# numerology-default/letters.yaml
# The value of each letter A to Z in two schools. Keys are lower-case letters (the id pattern). Y is not in `vowels`: the option `y_rule` adds it. W is never a vowel.
schema: seshatlas/numerology-letters/v1
tables:
  pythagorean:
    name: { en: "Pythagorean: A to I, J to R, S to Z" }
    source: "L. Dow Balliett, The Philosophy of Numbers; their tone and colors (1908, public domain), the grid printed on p.17 (123456789 over abcdefghi, jklmnopqr, stuvwxyz); the same 26 values in amercans/pythagorean-numerology (MIT), gr8monk3ys/numerology (GPL-3.0, numbers only) and LanderTome/numerologyCalculator (source-available, numbers only), read 2026-11-26. Y is 7. A test checks the table against the grid: the value of the letter at index i, counted from 0, is (i mod 9) + 1."
    range: { min: 1, max: 9 }
    vowels: [a, e, i, o, u]
    values: { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8, i: 9, j: 1, k: 2, l: 3, m: 4, n: 5, o: 6, p: 7, q: 8, r: 9, s: 1, t: 2, u: 3, v: 4, w: 5, x: 6, y: 7, z: 8 }
  chaldean:
    name: { en: "Chaldean: no letter is 9" }
    source: "Three open-source calculators agree letter for letter (hamza1886/name-conversion-chaldean-numerology GPL-3.0, gr8monk3ys/numerology GPL-3.0, LanderTome/numerologyCalculator source-available; numbers only) and one web page read through a fetch tool; the first of them is not independent of the web page. Cheiro's book (a later impression, rights reserved; facts only) confirms the letters N to X and the example lines for A, B, D, E, H, I, J and L; C, F, G, K, M and Z are not confirmed by it. No public-domain source for this table was read (owner question 1). No letter is 9 in any of them."
    range: { min: 1, max: 8 }
    vowels: [a, e, i, o, u]
    values: { a: 1, b: 2, c: 3, d: 4, e: 5, f: 8, g: 3, h: 5, i: 1, j: 1, k: 2, l: 3, m: 4, n: 5, o: 7, p: 8, q: 1, r: 2, s: 3, t: 4, u: 6, v: 6, w: 6, x: 5, y: 1, z: 7 }
```

### 7.3 `numerology-default/numbers.yaml`
```yaml
# numerology-default/numbers.yaml
# Sets and constants. Numbers and ids only. The rules that use them (the reduction, the sums, the scopes) are in code.
schema: seshatlas/numerology-numbers/v1
tables:
  master-sets:
    name: { en: "Sets of master numbers" }
    source: "Which numbers a reduction stops at. 11 and 22: all sources, and Balliett 1908 (Free Numbers 11, 22). 33: kept by amercans/pythagorean-numerology (MIT) and gr8monk3ys/numerology (GPL-3.0, numbers only); reduced to 6 in Balliett 1908 (a colour-word example, 33 = 6). No source read states a master rule for the Chaldean school (owner question 4)."
    sets:
      - { id: three, numbers: [11, 22, 33], name: { en: "11, 22 and 33" } }
      - { id: two, numbers: [11, 22], name: { en: "11 and 22" } }
      - { id: none, numbers: [], name: { en: "None" } }
  karmic-debt:
    name: { en: "Karmic debt numbers" }
    source: "13, 14, 16 and 19 in amercans/pythagorean-numerology (MIT) and gr8monk3ys/numerology (GPL-3.0, numbers only). `from` lists the numbers whose compound is checked: the birthday and the life path (the two libraries agree) and the expression (they agree on a starting total and differ on an intermediate step). Whether the soul urge and the personality are checked is not confirmed. `scopes` names the two rules the code has: `compound` (the compound itself is one of the numbers) and `any-step` (a total on the way to the single digit is one of them)."
    numbers: [13, 14, 16, 19]
    from: [life_path, birthday, expression]
    scopes: [compound, any-step]
  pinnacles:
    name: { en: "Pinnacle ages" }
    source: "gr8monk3ys/numerology (GPL-3.0, numbers only) and worldnumerology.com (read through a fetch tool): the first pinnacle ends at 36 minus the life path reduced to one digit and the next two last nine years each; the two sources are one lineage, and no independent second source was found. The fourth has no end and begins after the third (a consequence of the spans; the page gives no formula for it)."
    first_ends_at: 36
    span: 9
    count: 4
  bridge-sets:
    name: { en: "Pairs of the bridge numbers" }
    source: "lp-ex-su-pe: gr8monk3ys/numerology (GPL-3.0, numbers only), the one source that gives a formula (the difference of the one-digit numbers). lp-ex-lp-birthday: the pairs that a worldnumerology.com page names without a calculation (read through a fetch tool); the difference is applied to them here by analogy. One lineage at best; owner question 8."
    sets:
      - { id: lp-ex-su-pe, pairs: [[life_path, expression], [soul_urge, personality]] }
      - { id: lp-ex-lp-birthday, pairs: [[life_path, expression], [life_path, birthday]] }
```

### 7.4 `numerology-default/schools.yaml`
```yaml
# numerology-default/schools.yaml
# Each school names one letter table, one set of master numbers and the conventions that are not options. A value the person set in Settings wins over the school (12.8).
schema: seshatlas/numerology-schools/v1
default: pythagorean
schools:
  pythagorean:
    name: { en: "Pythagorean" }
    description: { en: "The Pythagorean letter table; master numbers 11, 22 and 33 kept; Y a consonant; the life path from the reduced day, month and year; a debt number counted from the compound; the personal cycles reduced to one digit; bridge numbers for the life path with the expression and the soul urge with the personality." }
    source: "The conventions that two open-source calculators share (amercans/pythagorean-numerology, MIT; gr8monk3ys/numerology, GPL-3.0, numbers only) and the table of Balliett 1908. The choices of 33, of the life path method and of the debt scope are owner questions 4, 5 and 7."
    letters: pythagorean
    masters: three
    y_rule: consonant
    life_path_method: reduce-parts
    debt_scope: compound
    cycle_masters: none
    bridges: lp-ex-su-pe
  chaldean:
    name: { en: "Chaldean" }
    description: { en: "The Chaldean letter table; no master number is reduced to a single digit differently from any other number, since the compound is shown beside the root; the other conventions as Pythagorean." }
    source: "The Chaldean table of three calculators and one web page; the compound and the root of Cheiro's book (a later impression, facts only). No source read states a master rule or a date rule for this school; the other conventions are copied from the Pythagorean school and are the pack's, not the tradition's (owner questions 4 and 10)."
    letters: chaldean
    masters: none
    y_rule: consonant
    life_path_method: reduce-parts
    debt_scope: compound
    cycle_masters: none
    bridges: lp-ex-su-pe
```

### 7.5 `gematria-default/method.yaml`
```yaml
# gematria-default/method.yaml
schema: seshatlas/method/v1
id: gematria-default
version: 1.0.0
name: { en: "Gematria: the Hebrew letters and five ciphers (numbers only)" }
description: { en: "The 22 Hebrew letters with their five final forms and the values of five ciphers (standard, with final letters, ordinal, small and Atbash), written out as data. Numbers only: no word with a matching value is listed, no meaning of a letter or a number is stored, and nothing is interpreted." }
publisher: builtin
license:
  spdx: "CC0-1.0"
  note: "The values of the letters of an alphabet and a substitution of its letters: facts and a method of a system. Written from the 1906 Jewish Encyclopedia and a page of per-letter values, which agree; no code and no text of any source is copied. See ATTRIBUTION.md."
adapter: gematria
input_kind: chart
data:
  - ./schools.yaml
  - ./letters.yaml
  - ./ciphers.yaml
```

### 7.6 `gematria-default/letters.yaml`
```yaml
# gematria-default/letters.yaml
# The 22 letters in alphabet order, each with its glyph and, for five of them, the final form (sofit). Keys of every other table are these ids.
schema: seshatlas/gematria-letters/v1
tables:
  default:
    name: { en: "Hebrew alphabet: 22 letters and 5 final forms" }
    source: "The 22 letters in order and the five final forms (kaf, mem, nun, pe, tsadi): the 1906 Jewish Encyclopedia article Gematria (public domain text) and torahcalc.com/info/gematria (a per-letter table; values used as facts); Unicode block Hebrew, U+05D0 to U+05EA, final forms U+05DA, U+05DD, U+05DF, U+05E3 and U+05E5."
    letters:
      - { id: aleph, glyph: "א" }
      - { id: bet, glyph: "ב" }
      - { id: gimel, glyph: "ג" }
      - { id: dalet, glyph: "ד" }
      - { id: he, glyph: "ה" }
      - { id: vav, glyph: "ו" }
      - { id: zayin, glyph: "ז" }
      - { id: het, glyph: "ח" }
      - { id: tet, glyph: "ט" }
      - { id: yod, glyph: "י" }
      - { id: kaf, glyph: "כ", final: "ך" }
      - { id: lamed, glyph: "ל" }
      - { id: mem, glyph: "מ", final: "ם" }
      - { id: nun, glyph: "נ", final: "ן" }
      - { id: samekh, glyph: "ס" }
      - { id: ayin, glyph: "ע" }
      - { id: pe, glyph: "פ", final: "ף" }
      - { id: tsadi, glyph: "צ", final: "ץ" }
      - { id: qof, glyph: "ק" }
      - { id: resh, glyph: "ר" }
      - { id: shin, glyph: "ש" }
      - { id: tav, glyph: "ת" }
```

### 7.7 `gematria-default/ciphers.yaml`
```yaml
# gematria-default/ciphers.yaml
# Five ciphers. `kind: values` gives a number to each letter; `finals: base` means a final form takes the value of its base letter, a map gives the value of each final form.
# `kind: substitute` replaces each letter by its partner and then reads the result with the cipher named in `then`; the substituted word is never stored or shown.
schema: seshatlas/gematria-ciphers/v1
tables:
  standard:
    kind: values
    name: { en: "Standard" }
    source: "The values 1 to 9, 10 to 90 and 100 to 400, in the 1906 Jewish Encyclopedia (units, tens and hundreds) and torahcalc.com/info/gematria (a per-letter table), which agree; a final form takes the value of its base letter (the 1906 text: the final letters have the same values as their initial forms). The 22 values add to 1,495."
    finals: base
    values: { aleph: 1, bet: 2, gimel: 3, dalet: 4, he: 5, vav: 6, zayin: 7, het: 8, tet: 9, yod: 10, kaf: 20, lamed: 30, mem: 40, nun: 50, samekh: 60, ayin: 70, pe: 80, tsadi: 90, qof: 100, resh: 200, shin: 300, tav: 400 }
  with-finals:
    kind: values
    name: { en: "With final letters" }
    source: "The same 22 values; a final form counts 500, 600, 700, 800 and 900 (kaf, mem, nun, pe, tsadi). One explicit table (torahcalc.com/info/gematria); the 1906 Jewish Encyclopedia says only that the final letters count as hundreds; another page calls the values not widely accepted. One source for the five numbers (owner question 14)."
    finals: { kaf: 500, mem: 600, nun: 700, pe: 800, tsadi: 900 }
    values: { aleph: 1, bet: 2, gimel: 3, dalet: 4, he: 5, vav: 6, zayin: 7, het: 8, tet: 9, yod: 10, kaf: 20, lamed: 30, mem: 40, nun: 50, samekh: 60, ayin: 70, pe: 80, tsadi: 90, qof: 100, resh: 200, shin: 300, tav: 400 }
  ordinal:
    kind: values
    name: { en: "Ordinal" }
    source: "The place of the letter, 1 to 22 (torahcalc.com/info/gematria; the range is the position arithmetic). No source read says whether a final form takes the place of its base letter; this table says it does (owner question 14)."
    finals: base
    values: { aleph: 1, bet: 2, gimel: 3, dalet: 4, he: 5, vav: 6, zayin: 7, het: 8, tet: 9, yod: 10, kaf: 11, lamed: 12, mem: 13, nun: 14, samekh: 15, ayin: 16, pe: 17, tsadi: 18, qof: 19, resh: 20, shin: 21, tav: 22 }
  small:
    kind: values
    name: { en: "Small" }
    source: "The standard value with its zeros removed, letter by letter (10 is 1, 20 is 2, 100 is 1); the 1906 Jewish Encyclopedia (minor value), torahcalc.com/info/gematria and a Sefaria source sheet (Moshe: 3 + 4 + 5 = 12). This is the per-letter form; the form that reduces a whole total to one digit gives other numbers (hesed: 18 here, 9 reduced) and is not in this pack (owner question 14)."
    finals: base
    values: { aleph: 1, bet: 2, gimel: 3, dalet: 4, he: 5, vav: 6, zayin: 7, het: 8, tet: 9, yod: 1, kaf: 2, lamed: 3, mem: 4, nun: 5, samekh: 6, ayin: 7, pe: 8, tsadi: 9, qof: 1, resh: 2, shin: 3, tav: 4 }
  atbash:
    kind: substitute
    name: { en: "Atbash" }
    source: "The alphabet reversed: aleph and tav, bet and shin, gimel and resh, dalet and qof, he and tsadi, vav and pe, zayin and ayin, het and samekh, tet and nun, yod and mem, kaf and lamed (11 pairs in torahcalc.com/info/gematria; the 22-letter list on a pointer page; one Chabad page for aleph and tav). A test checks that letter i is paired with letter 23 minus i."
    then: standard
    pairs: { aleph: tav, bet: shin, gimel: resh, dalet: qof, he: tsadi, vav: pe, zayin: ayin, het: samekh, tet: nun, yod: mem, kaf: lamed, lamed: kaf, mem: yod, nun: tet, samekh: het, ayin: zayin, pe: vav, tsadi: he, qof: dalet, resh: gimel, shin: bet, tav: aleph }
```

### 7.8 `gematria-default/schools.yaml`
```yaml
# gematria-default/schools.yaml
schema: seshatlas/gematria-schools/v1
default: default
schools:
  default:
    name: { en: "Common" }
    description: { en: "Five ciphers: standard, with final letters, ordinal, small and Atbash. A final form counts as its base letter in every cipher except the one with final letters." }
    source: "The five ciphers of contract 6.7 and plan 6.3c, each with its own source note in ciphers.yaml. Hebrew letters typed directly; no transliteration table is part of the built-in pack (owner question 15)."
    letters: default
    ciphers: [standard, with-finals, ordinal, small, atbash]
```

### 7.9 `gematria-default/transliteration.yaml` (a DRAFT FORMAT, **not in the built-in pack** unless the owner answers (b) or (c) of question 15)
```yaml
# gematria-default/transliteration.yaml   (draft; shows the source's direction, Hebrew to Latin, and why the reverse is ambiguous)
schema: seshatlas/gematria-transliteration/v1
tables:
  ungegn-2013:
    kind: romanisation
    name: { en: "UNGEGN 2013 romanisation, Hebrew to Latin" }
    source: "The UNGEGN Report on the Current Status of United Nations Romanization Systems, version 4.0, 2013, Hebrew consonant table (a copy hosted by the Estonian archive), read 2026-11-26 through a fetch tool; digraphs sh, kh, ts. Where a letter has two forms the first is the form without a dagesh (bet v, kaf kh, pe f) and the second the form with one; shin has sh and the letter sin has s. The reverse reading (Latin to Hebrew) is ambiguous for five Latin forms (computed by the check): ', k, s, t and v."
    rows:
      - { id: aleph, latin: ["'"] }
      - { id: bet, latin: [v, b] }
      - { id: gimel, latin: [g] }
      - { id: dalet, latin: [d] }
      - { id: he, latin: [h] }
      - { id: vav, latin: [v] }
      - { id: zayin, latin: [z] }
      - { id: het, latin: ["ẖ"] }
      - { id: tet, latin: [t] }
      - { id: yod, latin: [y] }
      - { id: kaf, latin: [kh, k] }
      - { id: lamed, latin: [l] }
      - { id: mem, latin: [m] }
      - { id: nun, latin: [n] }
      - { id: samekh, latin: [s] }
      - { id: ayin, latin: ["'"] }
      - { id: pe, latin: [f, p] }
      - { id: tsadi, latin: [ts] }
      - { id: qof, latin: [k] }
      - { id: resh, latin: [r] }
      - { id: shin, latin: [sh, s] }
      - { id: tav, latin: [t] }
```
The five collisions and the one letter plain ASCII cannot reach (het, written with a letter that has a diacritic) are the facts of section 3.11. If the owner wants Latin input, each collision is resolved by a **school of the table** (a `picks` map from a Latin form to one letter id, written by the owner or taken from a source that still has to be read, for example the letter table of Sepharial 1911), never by the code.

### 7.10 What each table is checked by in a test
| File | Check |
|---|---|
| `letters.yaml` (numerology) | each table has exactly the 26 keys `a` to `z`; the Pythagorean value of the letter at index `i` is `(i mod 9) + 1` and the 26 values add to 126; the Chaldean values are 1 to 8 only (no 9), add to 103 and equal the list of 3.2; `vowels` are `a e i o u`; `range` matches the values |
| `numbers.yaml` | three master sets with the ids `three`, `two`, `none` and the numbers 11, 22, 33 / 11, 22 / none; every master is above 9; `karmic-debt.numbers` is 13, 14, 16, 19 and `from` names only numbers the payload has; `scopes` is `compound` and `any-step`; `pinnacles` is 36, 9 and 4; every pair of a bridge set names two payload numbers |
| `schools.yaml` (numerology) | `default` exists; each `letters` and `masters` names a table row that exists; `y_rule`, `life_path_method`, `debt_scope`, `cycle_masters` and `bridges` are values the code knows or rows the pack has |
| `letters.yaml` (gematria) | 22 rows with unique ids and glyphs, every glyph in U+05D0 to U+05EA in the order of the Unicode block less the five final forms; five `final` glyphs, those of U+05DA, U+05DD, U+05DF, U+05E3 and U+05E5, each on the letter that precedes it in the block |
| `ciphers.yaml` | `standard`: 22 values 1 to 9, 10 to 90, 100 to 400, sum 1,495; `with-finals`: the same 22 values and the five finals 500 to 900; `ordinal`: 1 to 22; `small`: equal to `standard` with its trailing zeros removed, for every letter; `atbash`: a map of 22 letters that is its own inverse, has no fixed point and pairs letter `i` with letter `23 - i`, and whose `then` names a cipher that exists and is not `atbash` |
| `schools.yaml` (gematria) | `default` exists; each cipher it lists exists |
| `transliteration.yaml` (draft) | every id exists in `letters.yaml`; the Latin forms that two letters share are exactly `'`, `k`, `s`, `t` and `v` (the check prints them); a table with a collision and no `picks` is refused for Latin input |
| hostile input | a reserved key; an oversized table (200,000 values or 60 entries a map); an id that is not `^[a-z][a-z0-9-]{0,39}$`; a table that does not exist; a cipher whose `then` leads back to itself (the circle); a school naming a missing table; a letter table that is not a permutation; a values map that lacks a letter |

**Checked here, on the YAML exactly as written in this file** (`check_packs.py`, section 8.9): all nine blocks parse; every check of the table above passes; and the fixtures of section 8 are reproduced from the parsed tables by an independent Python implementation.

Per-file `source` notes are in the YAML above; a wrong but valid table cannot be caught by a parser, which is why the Pythagorean table is checked against the printed grid's construction, the Hebrew values against the sum of the alphabet and a published total, and the Atbash pairs against the rule `i` and `23 - i`.

## 8. Golden fixtures (every vector is a test vector or computed, never a published value of a tradition)
**Labels.** **PD** = a worked example printed in a public-domain book (published). **MIT** = a value in the test file or the documentation of `amercans/pythagorean-numerology` (MIT): a test vector, not a published value, and usable in the repository's tests with its attribution. **GPL** = a value in the test data of `gr8monk3ys/numerology` (GPL-3.0): numbers only, **captured here and not run in CI** (contract 5.9; the licence is the reason). **PAGE** = a figure on a web page read through a fetch tool (SUMMARY ONLY): captured, not run. **COMPUTED** = produced by `num.mjs`, `gem.mjs` or the Python of `check_packs.py` from the draft YAML: not a published value. Every value below was reproduced by my own implementation (JavaScript) and again by an independent Python implementation that reads the draft YAML of section 7 (section 8.9), so a typo in either is caught by the other. Tolerances: none (integers).
Contract 6.7 asks for a master number inside a sum and the sum-all-digits difference: rows 8.2 a and d, 8.3 b and 8.5 a and b.

### 8.1 Reduction (pure arithmetic; the steps are the test's comment)
| n | Set | Steps | Result | Label |
|---|---|---|---|---|
| 29 | three | 2 + 9 = 11, a master: stop | 11 | MIT test |
| 38 | three | 3 + 8 = 11: stop | 11 | MIT test; PD (Balliett: Patterson 38 = 11) |
| 1993 | three | 1 + 9 + 9 + 3 = 22: stop | 22 | MIT test |
| 44 | three | 4 + 4 = 8 (44 is not a master) | 8 | MIT test |
| 33 | three, two, none | three: 33 is a master at the start, stop; two and none: 3 + 3 = 6 | 33, 6, 6 | COMPUTED; PD (Balliett: 33 = 6) |
| 66 | three | 6 + 6 = 12, 1 + 2 = 3 | 3 | COMPUTED |
| 58 | three | 5 + 8 = 13, 1 + 3 = 4 (the chain is 58, 13, 4) | 4 | COMPUTED |
| 19 | three | 1 + 9 = 10, 1 + 0 = 1 (the chain is 19, 10, 1) | 1 | COMPUTED |

### 8.2 Life path and birthday (the civil date; the part names are day, month, year)
| # | Date | Masters, method | Steps | Compound, number | Label |
|---|---|---|---|---|---|
| a | 1993-01-29 | three, `reduce-parts` | day 29: 2 + 9 = 11 (a master); month 1; year 1993: 1 + 9 + 9 + 3 = 22 (a master); the sum **11 + 1 + 22 = 34** (masters inside the sum); 3 + 4 = 7 | 34, 7 | MIT test (life path 7) |
| b | 1993-01-29 | three, `sum-digits` | 1 + 9 + 9 + 3 + 0 + 1 + 2 + 9 = 34; 3 + 4 = 7 | 34, 7 | COMPUTED (the two methods agree here) |
| c | 1988-11-03 | three, `reduce-parts` | day 3; month 11 (a master); year 1988: 1 + 9 + 8 + 8 = 26, 2 + 6 = 8; 3 + 11 + 8 = 22, a master | 22, 22 | MIT test |
| d | 1988-11-03 | three, `sum-digits` | 0 + 3 + 1 + 1 + 1 + 9 + 8 + 8 = 31; 3 + 1 = 4 | **31, 4** (**the difference case**: 22 against 4) | MIT documentation (`METHODOLOGY.md` works the same figures) |
| e | 1988-11-03 | none, `reduce-parts` | day 3; month 1 + 1 = 2; year 8; 3 + 2 + 8 = 13; 1 + 3 = 4 | 13, 4 (the compound is a debt number) | COMPUTED |
| f | 2009-11-11 | three, `reduce-parts` | day 11; month 11; year 2 + 0 + 0 + 9 = 11; 11 + 11 + 11 = 33, a master | 33, 33 | MIT test |
| g | 2009-11-11 | two, `reduce-parts`; and three, `sum-digits` | two: 33 is not a master, 3 + 3 = 6; sum-digits: 2 + 0 + 0 + 9 + 1 + 1 + 1 + 1 = 15, 1 + 5 = 6 | 33, 6 and 15, 6 | COMPUTED |
| h | 1990-07-15 | three, `reduce-parts` | day 1 + 5 = 6; month 7; year 1 + 9 + 9 + 0 = 19, 1 + 9 = 10, 1 + 0 = 1; 6 + 7 + 1 = 14; 1 + 4 = 5. Birthday: compound 15, number 6 | 14, 5; birthday 15, 6 | MIT documentation and test |
| i | 1872-01-17 | two, `reduce-parts` | day 1 + 7 = 8; month 1; year 1 + 8 + 7 + 2 = 18, 1 + 8 = 9; 8 + 1 + 9 = 18, 1 + 8 = 9; birthday 17, 8 | 18, 9; birthday 17, 8 | **PD** (Balliett, *Philosophy of Numbers*: "Henry Elder", born 17 January 1872: month 1, day 8, year 9, birth number 18, 9) |
Over **every date from 1900-01-01 to 2099-12-31** the two methods differ on 10,374 of 73,049 dates, 14.20 percent (COMPUTED; the count of 3.4); the test asserts that every difference is a master on one side and that with the set `none` there is no difference.

### 8.3 Name numbers (Pythagorean table unless said; the steps add the letter values)
| # | Spelling | Setting | Steps and result | Label |
|---|---|---|---|---|
| a | Tobias Lindqvist | three, Y a consonant | T2 O6 B2 I9 A1 S1, L3 I9 N5 D4 Q8 V4 I9 S1 T2 (15 letters): all letters 66, 6 + 6 = 12, 1 + 2 = 3. Vowels O6 I9 A1 I9 I9 = 34, 3 + 4 = 7. The rest 32, 3 + 2 = 5. Lessons: the value 7 is missing | expression 66, 3; soul urge 34, 7; personality 32, 5; lessons [7]. MIT test |
| b | Tobias Hale | three | all letters 38, 3 + 8 = 11 (a master); vowels O6 I9 A1 A1 E5 = 22 (a master); the rest T2 B2 S1 H8 L3 = 16, 1 + 6 = 7. Lessons 4 and 7 | expression 38, 11; soul urge 22, 22; personality 16, 7; lessons [4, 7]. **A master inside each of two sums.** MIT test |
| c | Mary Jane | three, Y a consonant, then Y a vowel | all letters 33, a master; vowels A1 A1 E5 = 7; the rest 26, 8. With Y a vowel: vowels 7 + 7 = 14, 1 + 4 = 5; the rest 26 - 7 = 19, 1 + 9 = 10, 1 | expression 33, 33; soul urge 7 then 14, 5; personality 26, 8 then 19, 1. Lessons [2, 3, 6, 8]. GPL (captured) |
| d | John Paul Smith | three | J1 O6 H8 N5, P7 A1 U3 L3, S1 M4 I9 T2 H8: all letters 58, 5 + 8 = 13, 1 + 3 = 4; vowels O6 A1 U3 I9 = 19, 1 + 9 = 10, 1; the rest 39, 3 + 9 = 12, 3. No lesson | expression 58, 4; soul urge 19, 1; personality 39, 3; lessons []. GPL (captured) |
| e | Henry; Elder; Mary; Patterson; CANARY; CREAM; WHITE; RED | three | the letter sums 34, 26, 21, 38, 26, 22, 29 and 18; reduced: 7, 8, 3, 11, 8, 22, 11, 9 | **PD** (Balliett 1908: Henry 34 = 7, Elder 26 = 8, Mary 21 = 3, Patterson 38 = 11, colour words CANARY 26 = 8, CREAM 22, WHITE 29 = 11, RED 18 = 9) |
| f | Lynn; Bryan | Y a consonant, then a vowel | Lynn: no vowel, so the vowel sum is 0 and the part is **`unavailable` with `no_letters`**, not 0; with Y a vowel: 7. Bryan: A1 = 1, then Y7 A1 = 8 | COMPUTED |
| g | José Müller; Zoë Niño; Łukasz | three | NFD and the removal of the marks give JOSE MULLER: J1 O6 S1 E5 M4 U3 L3 L3 E5 R9 = 40, 4; ZOE NINO: Z8 O6 E5 N5 I9 N5 O6 = 44, 8; Ł has no base letter, so the name parts of Łukasz are `unavailable` with `spelling_unsupported` | COMPUTED |
| h | ABEL; HANNAH; LEO JOHN; MARY GRACE; JOHN; DAVID; MARY; OPRAH WINFREY; ALBERT EINSTEIN | Chaldean, masters `none` (and `three` in brackets) | letter sums 11 (2, [11]), 22 (4, [22]), 33 (6, [33]), 22 (4, [22]), 18 (9), 16 (7), 8, 51 (6), 46 (1): OPRAH 23 + 28, ALBERT EINSTEIN 17 + 29 | GPL (captured). **The bracketed master rows hold only under the master-keeping convention of that library**; no source read states a Chaldean master rule (owner question 4) |
Lessons for the Chaldean table use the range 1 to 8: ABEL (1, 2, 5 and 3) leaves 4, 6, 7 and 8 (COMPUTED).

### 8.4 Karmic debt (the scope and its two rules)
| # | Case | `compound` | `any-step` | Label |
|---|---|---|---|---|
| a | Life path of 1990-07-15: compound 14 | hit 14 | hit 14 | MIT documentation (both libraries agree) |
| b | Katja Falk: K2 A1 T2 J1 A1 = 7; F6 A1 L3 K2 = 12; compound 19 | hit 19 | hit 19 (the chain 19, 10, 1 holds 19) | MIT documentation (both libraries flag it) |
| c | Henrik Bauer: H8 E5 N5 R9 I9 K2 = 38; B2 A1 U3 E5 R9 = 20; compound 58, chain 58, 13, 4 | **no hit** | **hit 13** | MIT documentation (one library flags 13, the other does not): the scope question |
| d | Life path of 1988-11-03 with the set `none`: compound 13 | hit 13 | hit 13 | COMPUTED |
| e | John Paul Smith: soul urge compound 19 | not checked (`from` lists three numbers) | not checked | COMPUTED: shows the scope of `from` (question 7) |

### 8.5 Pinnacles, challenges and bridges (one lineage; see 3.7)
| # | Input | Steps | Result | Label |
|---|---|---|---|---|
| a | 1993-01-29, three | m = 1; d = 29 gives 11; y = 1993 gives 22. P1 = 1 + 11 = 12, 1 + 2 = 3; P2 = 11 + 22 = 33, a master; P3 = 3 + 33 = 36, 3 + 6 = 9; P4 = 1 + 22 = 23, 2 + 3 = 5. The life path is 7, L = 7: ages 0 to 29, 30 to 38, 39 to 47, 48 and on | pinnacles 3, **33**, 9, 5 (compounds 12, 33, 36, 23) | COMPUTED |
| b | the same date, two | P2 = 33 is not a master, 3 + 3 = 6; P3 = 3 + 6 = 9 | 3, 6, 9, 5 | COMPUTED |
| c | 1990-07-15, three | m = 7; d = 15 gives 6; y = 1990 gives 1. P1 = 13, 4; P2 = 6 + 1 = 7; P3 = 4 + 7 = 11, a master; P4 = 7 + 1 = 8. L = 5: ages 0 to 31, 32 to 40, 41 to 49, 50 and on | 4, 7, **11**, 8 (compounds 13, 7, 11, 8) | COMPUTED |
| d | challenges, 3 July 1962 (written 7/3/1962 on the page, month first) | m = 7; d = 3; y = 1962 gives 18 gives 9. C1 = abs(7 - 3) = 4; C2 = abs(3 - 9) = 6; C3 = abs(4 - 6) = 2; C4 = abs(7 - 9) = 2 | 4, 6, 2, 2 | PAGE (the worked example of worldnumerology.com, SUMMARY ONLY) and COMPUTED, equal |
| e | challenges, 1993-01-29 | m = 1; d = 29 gives 11 gives 2 (a master reduced); y = 22 gives 4. C1 = 1; C2 = 2; C3 = 1; C4 = 3 | 1, 2, 1, 3 | COMPUTED |
| f | challenges, 2000-01-01 | m = 1; d = 1; y = 2. C1 = 0; C2 = 1; C3 = 1; C4 = 1 | 0, 1, 1, 1 (a zero challenge stays 0) | COMPUTED |
| g | bridges, 1990-07-15 with Tobias Lindqvist | the life path 5, the expression 3, the soul urge 7, the personality 5 | abs(5 - 3) = 2 and abs(7 - 5) = 2 | MIT combined fixture for the four numbers; the bridges are COMPUTED (one source for the formula) |

### 8.6 Personal year, month and day (computed in the browser; question 3)
| # | Birth month and day, typed date | Steps | Result | Label |
|---|---|---|---|---|
| a | 5/15, 2026-06-21 | month 5; day 1 + 5 = 6; year 2 + 0 + 2 + 6 = 10, 1; PY = 5 + 6 + 1 = 12, 1 + 2 = 3; PM = 3 + 6 = 9; day 21: 2 + 1 = 3; PD = 9 + 3 = 12, 3 | 3, 9, 3 | GPL (captured) and COMPUTED, equal |
| b | 11/3, 2026 | month 1 + 1 = 2; day 3; year 1; 2 + 3 + 1 | 6 | MIT test |
| c | 9/1, 2026 | month 9; day 1; year 1; 9 + 1 + 1 = 11; reduced to one digit 1 + 1 | **2**; the reading that keeps 11 and 22 would give 11 (the convention row `two`, owner question 9) | COMPUTED |

### 8.7 Gematria (Hebrew typed directly; standard, with final letters, ordinal, small, Atbash)
Published totals are in the last column; every other number is COMPUTED by the five ciphers of 7.7 and is not a published value. **The published totals are standard values.**
| Spelling | Standard | With finals | Ordinal | Small | Atbash (the substituted word is never shown) | Published total |
|---|---|---|---|---|---|---|
| שלום | 376 | 936 (ם is 600) | 52 | 16 | 112 | none read (376 follows from the table) |
| תורה | 611 | 611 | 53 | 17 | 174 | 611 (a Sefaria sheet quoting the Talmud; the page of the quotation is unresolved) |
| חי | 18 | 18 | 18 | 9 | 100 | 18 (a Chabad article) |
| יהוה | 26 | 26 | 26 | 17 | 300 | 26 (a Sefaria sheet) |
| אדם | 45 | 605 | 18 | 9 | 510 | 45 (a Sefaria sheet quoting Pardes Rimmonim) |
| אמן | 91 | 741 | 28 | 10 | 419 | 91 (the same sheet) |
| משה | 345 | 345 | 39 | **12** | 102 | the small value 12 (3 + 4 + 5, the same sheet) |
| חסד | 72 | 72 | 27 | **18** | 168 | 72 (JVL and the sheet); the form that reduces the total gives 9 |
| גבורה | 216 | 216 | 36 | 18 | 673 | 216 (the sheet) |
| דוד | 14 | 14 | 14 | 14 | 280 | 14 (the sheet) |
| אליעזר | 318 | 318 | 66 | 21 | 540 | 318 (the 1906 Jewish Encyclopedia, Genesis 14:14) |
| אב, עמלק, ספק, יהיה | 3, 240, 240, 30 | the same | 3, 60, 51, 30 | 3, 15, 15, 12 | 700, 41, 18, 260 | 3, 240, 240, 30 (Chabad articles) |
| בהמה, אלה | 52, 36 | the same | 25, 18 | 16, 9 | 490, 510 | 52, 36 (JVL) |
| בבל | 34 | 34 | 16 | 7 | 620 (the word that results is ששכ) | none: a substitution example |
- **Points.** `שָׁלוֹם` with its points (shin dot, qamats, holam) is saved as `שלום` and gives 376; the same text with the points left in would carry marks that have no value. The presentation form U+FB2A followed by `לום` is turned into letters and a mark by NFC and then into `שלום`; U+FB20 and U+FB4F are refused (3.10).
- **A final form typed in the middle of a word** counts as typed: `ם` anywhere is 40 in the standard cipher and 600 in the one with final letters; no source read says otherwise (question 14).
- **The two small values:** חסד gives 18 by the cipher `small` and 9 by the form that reduces the total (72, 7 + 2); the pack ships the first.
- **Kidmi and perati** (one table each): the running totals of the standard values (1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 75, 105, 145, 195, 255, 325, 405, 495, 595, 795, 1095, 1495) and the squares (1, 4, 9, ..., 400, 900, ..., 160000) are reproduced (COMPUTED) and **not shipped**.

### 8.8 Which fixtures run in the repository's tests
| Class | Rows | Where |
|---|---|---|
| Published, public domain (PD) | 8.2 i; 8.3 e; the 1906 total of אליעזר | the tests, with the citation |
| MIT test vectors | 8.1 first four rows; 8.2 a, c, d, f, h; 8.3 a, b; 8.4 a, b, c; 8.6 b | the tests, with the attribution line of section 14 |
| Hand-worked and computed (steps written in the test) | everything labelled COMPUTED | the tests |
| GPL, PAGE and the Chabad, Sefaria and JVL totals | 8.3 c, d, h; 8.5 d; 8.6 a; the published totals of 8.7 | **this file only** (contract 5.9: an independent cross-check is captured once, not run in CI) |

### 8.9 What the checks of this file ran
`check_packs.py` (Python 3 with `pyyaml`, `-I`): parsed the nine YAML blocks of section 7 as written; ran every check of 7.10; and recomputed, from the parsed tables only, the rows of 8.1 to 8.7 that do not need the Hebrew-dictionary or date-range loops. **Result (2026-11-26): 105 checks passed, none failed**, including the 73,049-date loop (10,374 differences between the two life path methods, every one with a master on one side, none with the set `none`). The run is repeated whenever this file changes. The leak measurement is `leak.mjs`; the JavaScript side of the fixtures is `fixtures.mjs`, `more.mjs` and `gem.mjs`.

## 9. Applicability, the switch, the registration, the build notes

### 9.1 Applicability and the typed states (contract 5.4)
- **numerology:** `requires: ['birth', 'spelling']` documents the inputs (no runtime reader); `CHART_NEEDS['numerology'] = { time: 'date', gender: false, place: 'none', spelling: 'optional' }`. The date parts use `requireBirthDate` (a birth with any `time_known`; the civil date of `birth.datetime` in `birth.tz`; **the trap of contract 5.4 is tested for one zone east and one west of UTC**). A part whose input is missing is `{ status: 'unavailable', reason }` inside an ok chart, with the reasons `birth_required`, `spelling_required`, `spelling_unsupported` (the spelling holds a character with no value) and `no_letters` (a group with no letter). **The chart is a typed state only when no part can be computed:** `BIRTH_REQUIRED` (no birth and no spelling; the fix text names both) or `SPELLING_UNSUPPORTED` (no birth and a spelling that cannot be read).
- **gematria:** `requires: ['spelling']`; `CHART_NEEDS['gematria'] = { time: 'none', gender: false, place: 'none', spelling: 'required' }`. The entity needs no birth. Without `spellings.hebrew` the chart is `SPELLING_REQUIRED`.
- **`CHART_NEEDS` is extended** (additive; the five rows MM.0 built are unchanged): the `time` column gains `'none'` and a `spelling` column is added (`'none'` for every existing row). `ProviderRequirement` (`providers/types.ts:9`) gains `'spelling'` (SPEC E2). If the owner wants no change to that table, the alternative is a second check inside each provider, which the contract's design forbids; flagged in section 11.
- **Codes.** Existing: `BIRTH_REQUIRED`, `DATE_OUT_OF_RANGE` (a date before 1582-10-15 or after 9999-12-31), `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`. **New** (question 19): `SPELLING_REQUIRED` and `SPELLING_UNSUPPORTED` in `ChartErrorCode` (`chart.ts:20-36`), their reasons in `ChartReason` (`context.ts:76-97`: `spelling_missing`, `spelling_unsupported`), in `REASON` (exhaustive: a missing key is a type error), the web strings (`charts.reason.*`) and one typed-state test each with the exact `code` and `reason`; and `SPELLING_INVALID` at save. Every other state of the section is a part-level reason string, not a code.

### 9.2 The switch and the settings (contract 5.3; ADR-0119 decisions 1 and 9)
Groups `charts.numerology { enabled?: boolean | null, school?: string, master_numbers?: string, y_rule?: 'consonant' | 'vowel', life_path_method?: 'reduce-parts' | 'sum-digits' }` and `charts.gematria { enabled?: boolean | null, school?: string }`; unset is **off**. `CHART_SETTING_GROUPS` (`domain/settings.ts:156`, the one constant that `explicitChartKeys`, `mergeCharts`, `chartsView` and the web `ChartsForm.svelte` derive their lists from) gains the two groups. `school` is checked against the pack at save (`CHART_SCHOOL_UNKNOWN`); `y_rule` and `life_path_method` are closed enums the request schema refuses; `master_numbers` is a plain id (`^[a-z][a-z0-9-]{0,39}$`) that the provider checks against the pack's sets (`OPTION_INVALID`). While off: no state, no tab, no snapshot read, no bundle text, no variable, no MCP output, no export, no `derived_charts` in the mirror (a stored snapshot is filtered at read, ADR-0119). Prompt prefixes `numerology` and `gematria` (no underscore, so no template question). Settings shows each option only while its system is on, with the hint "While it is off, nothing changes".

### 9.3 Payload (keys in this order; the proposal that R-3c words)
**numerology:** `life_path`, `birthday`, `expression`, `soul_urge`, `personality`, `maturity` (each `{ number, compound }` or `{ status: 'unavailable', reason }`), `karmic_debt` (a list of `{ from, number }`, possibly empty, or unavailable without a birth and a spelling as the numbers need), `karmic_lessons` (a list of numbers, or unavailable), `pinnacles` (four rows `{ number, compound, first_age, last_age }`, the last `last_age` null), `challenges` (four numbers), `bridges` (rows `{ between: [a, b], number }`), then `library` (an empty object: no library), `options` (the resolved `school`, `master_numbers`, `y_rule`, `life_path_method` and the school's three conventions), `pack` (`{ id@version, hash, school }`) and last `labels` (the school's name by locale, from the pack, so that a stored payload renders in every locale without the pack). **gematria:** `values` (a number for each cipher id of the school, in pack order), `library` (empty), `options` (`school`), `pack`, `labels` (the school and cipher names by locale).
Departures from the contract's wording (6.7), listed in section 11: the personal cycles are not in the payload (question 3); gematria has one section.

### 9.4 Egress (contract 5.5)
No part depends on the birth place, so **every part is birth data or derived from a name the person typed and passes `chartsMayLeave`** (profile `none`; or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`) at the bundle `charts` section, the prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`; there is **no place gate**. The entity's `name` is never an input, so the gate of 5.5 cannot be bypassed by a name. A copy writes an `ExportRecord` with `chart_ref: { kind: 'entity_chart', providers: ['numerology'] }` (or `gematria`) and no `view`. **Gate matrix test:** five sites by each profile, as ADR-0120 does, plus: with a spelling set, no letter of it and no Hebrew letter occurs in the payload JSON, the Markdown or an `ExportRecord`; the bundle's `texts(charts, ['lunar','moon'])` list is **not** extended; `strip` and `pseudonymize` without `keep_birth_data` carry nothing; and the entity block of a bundle and the MCP entity reads hold no `spellings` under any profile and any scope.

### 9.5 Build notes and traps
- **Redaction trap** (the Long Count and Human Design lesson): the redactor's phone pattern (`redaction/patterns.ts:14`, 8 to 15 digits with up to two separators) turns a row of numbers separated by spaces or hyphens into `[phone]`. Each number goes in its own table cell and a list is joined by commas followed by a space; the ages `0 29 30 38 39 47` are never one run. A test renders every payload under `pseudonymize` with `keep_birth_data` and expects no `[phone]`. The gematria values are three to six digits and sit in separate cells.
- **`ProviderInput.spelling`** is filled by the server where `ProviderInput` is built from the entity (find the builder in `context/charts.ts`; the entity row's `spellings` is read there and nowhere else); a change of a spelling changes the cache key, so the stored snapshot recomputes on the next read (P3).
- **The date trap:** `requireBirthDate` and the civil date; tests for one zone east and one west of UTC.
- **Registration:** `numerology` and `gematria` go in `CHART_PROVIDER_IDS` after the last MM id present when they are built, then every list of contract 5.2 and of ADR-0119 and ADR-0120 (core registry, `CHART_NEEDS`, settings, pack parsers and `check-other.ts` and `context.ts`, `BUILTIN_PACK_ID`; server `CHART_VARIABLES` and `VARIABLE_GROUP` (groups `numerology` and `gematria`), `chartText`, `chart-options.ts`, `chart-packs.ts`, `chart-choices.ts`, the bundle, MCP, mirror; web `NumerologyChart.svelte` and `GematriaChart.svelte` (tables: `StackedRows`, `CountsTable`), `payload.ts`, `CHART_TAB`, `language.ts`, `fixes.ts`, `EXPORT_KINDS[...] = []`, the Charts form rows, the Composer variables). The registration guards of MM.0 fail until each is done. Tests that gain a row by design: `snapshot.test.ts` (provider ids), `packs.test.ts` (pack folders, plus two), `enabled-charts.test.ts`, `export.test.ts`; none changes an expected value.
- **No picture:** a tab of tables, copy as text, no print view.
- **The personal cycle panel** (question 3 (c)): a pure function in core (`numerologyCycles(month, day, date)`), a small component on the tab with a date input that has no default, no `localStorage`, no route, no snapshot, no `ExportRecord` (nothing leaves); a unit test of the function with the rows of 8.6 and a component test that the field starts empty.
- **Docker:** two new built-in pack folders: rebuild the image on OrbStack, boot it read-only, run the chart smokes and two new smokes (`docker-numerology-smoke.mjs`: 1993-01-29 and Tobias Lindqvist; `docker-gematria-smoke.mjs`: שלום gives 376 and 936).
- **Order of work:** 3c.1 first (it needs R-3c applied and `schemas:sync`), then 3c.2 and 3c.3, which share nothing but the field; each is its own commit series, with disjoint paths for parallel writers: (a) core providers, pack parsers and tests, (b) pack YAML, (c) server wiring and the entity field, (d) web and i18n.

## 10. The wording (P2)

### 10.1 What the renders show
**numerology:** a heading with the system and the school; one section for each payload key from `life_path` to `bridges`; each number in its own cell with its compound in the next cell (the compound is a number beside a number, never a sentence); a list as comma-separated numbers; an unavailable part as its name and the plain reason ("Add a date of birth", "Type a spelling on the entry"); the options as a line ("Master numbers 11, 22 and 33; Y a consonant; life path from the reduced parts"); and the footer, exactly `Computed by numerology v1. This is a calculation, not an interpretation.` **gematria:** a heading, one table of cipher names and numbers, and `Computed by gematria v1. This is a calculation, not an interpretation.`
**Strings the product refuses to carry, in this version and any later one:** the meaning or description of any number, letter, pinnacle, challenge, debt or lesson; "matching words", "words with the same value"; "compatibility", "love match", "number of the day"; any score, verdict, advice or forecast; any brand name of a numerology service; the spelling itself and any letter-by-letter breakdown in a stored or sent text.

### 10.2 Strings that need a native reader (to be added to `docs/WORDING-REVIEW.md` as "MM.3c" when built; that file is not edited here; the Chinese lint rejects the character U+4F1A (the simplified form of 'will' and 'meeting') in catalog strings, so no candidate below contains it)
| String (en) | Where | Candidate zh-CN (a draft for a native reader; zh-TW is generated) | Concern |
|---|---|---|---|
| Numerology; Gematria (tab and Settings) | tab, Settings, copy | 数字命理; 希伯来字母数值 | the system names used as plain labels; "Gematria" has several Chinese renderings |
| Life Path, Birthday, Expression, Soul Urge, Personality, Maturity | render headings, tab | 生命路径数, 生日数, 表达数, 灵魂渴望数, 人格数, 成熟数 | the tradition's names, shown as names with no added sentence (plan Q23); "Expression" and "Destiny", "Soul Urge" and "Heart's Desire" are two names each in English |
| Karmic Debt, Karmic Lessons | headings | 业力债数, 业力课题 | a name that sounds like a verdict (plan Q23 (a): shown as a name; (b) hidden behind an opt-in) |
| Pinnacles, Challenges, Bridge Numbers | headings | 巅峰数, 挑战数, 桥梁数 | "pinnacle" and "challenge" carry a value in Chinese; the owner draws the line system by system |
| Compound; master number | table headers, hints | 复合数; 大师数 | plain arithmetic words |
| Pythagorean; Chaldean | school names | 毕达哥拉斯; 迦勒底 | proper names; no claim about origin is made |
| Standard, With final letters, Ordinal, Small, Atbash | cipher names | 标准值, 含末尾字母, 序数值, 小数值, 阿特巴什 | the Hebrew terms (mispar hechrechi, mispar gadol, siduri, katan) are not shown |
| Personal year, month, day | the panel | 个人年, 个人月, 个人日 | the panel only; a date input with a visible label and no default |
| Master numbers (11, 22 and 33 / 11 and 22 / None); Y a consonant / a vowel; Life path from the reduced parts / from all the digits | Settings | 大师数: 11, 22 和 33 / 11 和 22 / 无; Y 为辅音 / 元音; 生命路径: 各部分先化简 / 全部数字相加 | option labels and hints |
| Spelling in Latin letters; Spelling in Hebrew letters; "Points and accents are removed when you save"; the hint that the field is used to count letters and is not the display name | the entity form | 拉丁字母拼写; 希伯来字母拼写 | the hint is about the field, never about a person |
| The fix texts: "Type a spelling on the entry", "Add a date of birth or type a spelling", "The spelling holds a letter that has no value in the table", "A name with no vowel has no soul urge under this setting" | tab, Settings | zh of each | one plain sentence each; no sentence says what a number means |
| The settings hint "While it is off, nothing changes" | Charts form | reuse the strings that exist | equal wording |

## 11. Contract corrections (proposed text; the contract is an agent-owned file and is not edited here)
`docs/handoffs/mm-contracts.md`:
- **6.7, the options of 3c.2.** Old: "Options: `master_numbers` (11, 22, 33; or 11, 22; or none), `y_rule` (consonant, vowel, by context), `life_path_method` (reduce each part, or sum all digits)." New: "Options: `master_numbers` (the ids `three`, `two` and `none` of the pack's sets), `y_rule` (`consonant`, the default, or `vowel`; a rule by position is not built: one source-available library, ambiguous in two cases) and `life_path_method` (`reduce-parts` or `sum-digits`). The school also fixes three conventions that are not options: the scope of a debt number (`compound` or `any-step`), whether the personal cycles keep 11 and 22 and the pairs of the bridge numbers."
- **6.7, the payload of 3c.2.** Old: "...pinnacles and challenges, bridge numbers; personal year, month and day for a date **the person names** (never "today": no default; same rule as 4a)." New: "...pinnacles and challenges, bridge numbers. **The personal year, month and day are not in the payload**: a stored provider has no per-request input, and a date kept in Settings would be saved, which the precedent of 12.11 (a typed target is never saved) does not do. They are computed on the tab, in the browser, from the birth month and day and a date typed there (no default, nothing stored, sent or exported); owner question 3 offers an on-demand view like 12.11 instead."
- **6.7, applicability.** Add: "Numerology computes the date parts from a birth (`time: 'date'`) and the name parts from `spellings.latin`; a part without its input is `unavailable` with the reason, and the chart is a typed state only when no part can be computed (`BIRTH_REQUIRED`, or `SPELLING_UNSUPPORTED`). Gematria reads `spellings.hebrew` only and needs no birth: `CHART_NEEDS` gains the `time` value `'none'` and a `spelling` column."
- **6.7, 3c.3 gematria.** Old: "Latin-to-Hebrew transliteration tables as packs, several, the person chooses, or Hebrew typed directly; output is the values only, no "matching words". `SPELLING_REQUIRED` applies to Latin input." New: "Hebrew typed directly; output is the values only, no "matching words". `SPELLING_REQUIRED` applies when `spellings.hebrew` is missing. **Latin input is not built in this version** (question 15): no source read gives a Latin-to-Hebrew table, the standard romanisations are ambiguous in that direction for five Latin forms and cannot reach a letter with plain ASCII, and the choice among them is the owner's. The pack's `transliteration.yaml` format is drafted (section 7.9)."
- **6.7, new codes.** Old: "Errors: `SPELLING_REQUIRED` (new) for a provider that needs a spelling and finds none." New: "Errors: `SPELLING_REQUIRED` (a provider that needs a spelling and finds none), `SPELLING_UNSUPPORTED` (a spelling that holds a character with no value in the table, when no part can be computed) and, at save, `SPELLING_INVALID` (a field that breaks the rules of 5.7)."
- **5.7, the Hebrew rule.** Old: "Hebrew letters only in `hebrew` (points stripped)." New: "`hebrew` keeps the 22 letters, the five final forms and single spaces only: points, accents (U+0591 to U+05BD, U+05BF, U+05C1, U+05C2, U+05C4, U+05C5, U+05C7) and direction marks (U+200E, U+200F) are removed when it is saved and anything else is `SPELLING_INVALID`; no source read shows points stripped before summing, and none gives a point a value."
- **5.7, redactor.** Add: "A spelling is a term with the alias flag, so a spelling of two or three capitals is matched in exact case; a Hebrew term is matched as a substring with an optional run of marks after each letter, since the whole-word rule of `redaction/names.ts` would not match a Hebrew word with an attached prefix."
- **5.7, the leak test.** Add: "the fixture of the leak test gets a spelling in both scripts (a pointed and an unpointed Hebrew form) and the needles include both; the stub file carries none."
- **5.7, the backup.** Old: "Mirror, backup, the entity's own export and the transfer carry it (P5)." New: "...the mirror, the entity's own export and the transfer carry it through `entityFront`; the backup is a copy of the database and carries the column without code."
- **5.2.** Add to the core list: "`providers/chart.ts` `CHART_NEEDS`: a `spelling` column and the `time` value `'none'`".
Plan `docs/ideas/more-methods.md` 6.3c: the same two changes (the personal cycles and Latin input); no other correction is proposed.

## 12. Owner questions (each with a recommended answer)
1. **LICENCE AND TRADEMARK STOP (contract 2.3).** Facts (section 2): the letter tables, the rules of reduction and the Hebrew values are facts and methods of a system; **no source read says a letter-value table is not copyrightable** (the statute and two cases support the inference, and nothing decides it); Balliett 1905 to 1917, Sepharial 1911 and 1913 and the 1906 Jewish Encyclopedia are public domain in the US, Cheiro's 1926 first edition probably is (the scan read is a later impression, rights reserved), Juno Jordan 1965, Decoz and Millman are protected, and Florence Campbell 1931 is open (renewal not checked); the Chaldean table has **no public-domain source read**; **no trademark register was searched**. Choices: **(a)** ship both letter tables and the Hebrew values as facts, with numbers and school names only and no sentence from any book, at your risk, and have the display names searched at the USPTO before the strings are final; **(b)** ship the Pythagorean table and the Hebrew values now (each has a public-domain source read) and hold the Chaldean table until a public-domain source is read; **(c)** ship neither until a lawyer has read section 2. **Recommended: (a).** It is what the contract assumes and what R-3c words; **(b)** removes only the `chaldean` rows from E3a and E4a. Not legal advice.
2. **The names shown for the numbers (plan Q23).** **(a)** the plain names of 3.1 as headings, with no added sentence (Life Path, Birthday, Expression, Soul Urge, Personality, Maturity, Karmic Debt, Karmic Lessons, Pinnacles, Challenges, Bridge Numbers); **(b)** the same with the second name beside it (Destiny, Heart's Desire); **(c)** numbers only, no tradition's name. **Recommended: (a).** The karmic names read like a verdict, as plan Q23 says; this is the line the owner draws, and a USPTO search of these names is still to do (question 1).
3. **STOP (an interface the plan did not foresee, contract 2.3): where the date of the personal year, month and day lives.** A stored chart provider has no per-request input, and a date kept in Settings would be saved, which the precedent of 12.11 (a typed target is never saved) does not do. **This is the same question as owner question 10 of `mm-7-status.md`, where R-7 recommends a Settings field (`charts.feng_shui.target`, its drafting choice 10): the owner should decide once for both slices.** **(a)** not built; **(b)** an on-demand view like 12.11 (a second registered id, a route, a cross-user recipe, a change to the registration guard's on-demand list); **(c)** a panel on the tab that computes in the browser from the birth month and day and a date typed there: no route, no storage, nothing leaves, no cycles in the payload or any bundle. **Recommended: (c).** The least new surface; the contract's payload line changes (section 11). R-3c is drafted on (c); (a) removes one bullet of E3a and (b) rewrites it.
4. **Master numbers.** **(a)** the set `three` (11, 22, 33) for the Pythagorean school, `none` for the Chaldean school; `two` and `none` are options; **(b)** `two` as the default (Balliett, the one primary source, reduces 33 to 6); **(c)** another default for Chaldean. **Recommended: (a).** Two libraries keep 33; no source states a Chaldean master rule and the compound is in the payload either way, so no master is lost.
5. **The life path method.** `reduce-parts` against `sum-digits` differ on 14.20 percent of dates, always where a master survives. **(a)** `reduce-parts` the default, `sum-digits` an option; **(b)** the reverse; **(c)** one method only. **Recommended: (a)** (four sources).
6. **Y and W.** **(a)** `y_rule` `consonant` (the default) or `vowel`; W always a consonant; a rule by position not built; **(b)** build the by-position rule too (it needs a second evidence read of the one source-available library, whose rule is ambiguous for a consonant before a vowel and a vowel before a consonant); **(c)** no option. **Recommended: (a).**
7. **The scope of a karmic debt.** **(a)** `compound`: a debt when the number's compound is 13, 14, 16 or 19, for the life path, the birthday and the expression (the numbers both libraries check); `any-step` is a row of the pack, not built into a school; **(b)** `any-step` the default (a name total of 58 then 13 then 4 gives a debt of 13); **(c)** the soul urge and the personality too. **Recommended: (a)**, because the rule can be checked from the payload alone; the two libraries disagree on the expression (section 3.6).
8. **Bridge numbers.** One source gives the formula; two pair sets exist. **(a)** build life path with expression and soul urge with personality, the difference of the one-digit numbers, with the caveat in the `source` note; **(b)** the pair set with the birthday as a second school; **(c)** not built. **Recommended: (a).**
9. **Pinnacles, challenges, personal month and day (one lineage; no independent second source).** Includes the age rule (first ending at 36 minus the one-digit life path, nine-year spans), a zero challenge (shown as 0), the personal year reduced to one digit (the one page that keeps 11 and 22 is the row `two`) and the calendar year as the year of a personal year. **(a)** built as drafted, each `source` note saying "one lineage"; **(b)** not built until a second source is read; **(c)** only the formulas that two sources state. **Recommended: (a).**
10. **The Chaldean name rule.** The tradition uses the name a person is known by; the Pythagorean one uses the birth name. **(a)** one `latin` spelling; the person types the one the reading uses, and the field's hint says so; **(b)** two spellings (birth name, known-by name) and a rule that the school picks one. **Recommended: (a);** (b) is a later SPEC change to A.10.
11. **What a Latin spelling may hold.** **(a)** fold accents to the base letter (é to E), ignore spaces, hyphens, apostrophes and full stops, and refuse every other character (ß, æ, ø, ł, digits, another script) as `spelling_unsupported` for the name parts; **(b)** ignore unknown characters (a number from fewer letters: a guess); **(c)** a fold table for ß, æ and the like (no source read). **Recommended: (a).** Two calculator pages disagree on accents; neither rules on the rest.
12. **A name total: all letters at once, or word by word (Balliett).** **(a)** all letters; word by word not built; **(b)** word by word as a school `balliett`. **Recommended: (a).**
13. **The Hebrew input rule.** **(a)** points, accents and direction marks stripped at save, the stored field only letters and single spaces, anything else `SPELLING_INVALID`, the provider strips again; **(b)** keep what was typed and strip when computing. **Recommended: (a).** The contract says stripped; no source read agrees or differs; one library summary (not run) keeps points and would return NaN; stripping cannot change a total.
14. **The gematria ciphers.** **(a)** the five (standard, with final letters, ordinal, small per letter, Atbash); a final form counts as its base letter except in the cipher with final letters, which counts the form as typed; the ordinal of a final form is its base letter's; kidmi and perati (one table each) and the small value that reduces a total are not shipped; **(b)** add kidmi and perati; **(c)** add the reduced small value. **Recommended: (a).** The five numbers 500 to 900 rest on one table and one page calls them not widely accepted; the ordinal of a final form has no source.
15. **Latin input to gematria and the transliteration tables.** **(a)** not built; Hebrew typed directly; the pack format is drafted (7.9); a follow-up evidence read of Sepharial's 1911 letter table (public domain) could give a source-backed table; **(b)** one table `ungegn-2013` with a mechanical collision rule (the Hebrew letter that comes first in the alphabet), labelled as this project's convention, not a source's; **(c)** several tables with the owner's picks for the five collisions (3.11). **Recommended: (a).**
16. **English-letter ciphers** (English Qaballa and its kin): modern (1976), one lineage, no usable second source. **Recommended: not built.**
17. **Greek isopsephy:** not in the contract; the only non-Wikipedia table is share-alike licensed; two spellings of three letters. **Recommended: not built.**
18. **The egress rule and the residual leak (SPEC 10.5, E6).** The numbers leave through the chart gate only; under `pseudonymize` with `keep_birth_data` they are computed from the real spelling and travel beside the pseudonym (6.5: a typical first name sits among 4 others by its compounds, 16.9 percent are unique, 15 others by the reduced numbers). **(a)** as the contract: numbers with their compounds, the chart gate, the spellings as redactor name terms (alias flag, Hebrew as a substring with marks ignored); **(b)** the same, with only the reduced numbers outside the app; **(c)** name-derived numbers get a switch of their own in the redaction options. **Recommended: (a)**; the evidence step found that the compounds identify more than the contract assumed, so (b) is the stricter alternative and costs one more field in the render. **Note on E6a:** the rule that a Hebrew term is matched as a substring (marks ignored) also changes the matching of an existing Hebrew `name` (today whole-word only, so a word with an attached prefix is missed); it over-redacts, which section 10.5 calls the safe failure, and it is not a change to any provider's output.
19. **New codes.** `SPELLING_REQUIRED`, `SPELLING_UNSUPPORTED` (chart states) and `SPELLING_INVALID` (at save). **Recommended: yes.**
20. **Glossary, (i) button, Background; the pack licence.** No meaning is shipped, so none in this slice (a later glossary needs an evidence step on public-domain texts); both packs `CC0-1.0`. **Recommended: yes.**
21. **Not built (reconfirm).** A love-match number, a number of the day, 五格 and any romanisation of a Chinese name, a meaning of any number, a breakdown of a name by letter, a date finder. **Recommended: yes.**
22. **Round R-3c itself** (E2, E3a, E3b, E4a, E4b, E5a, E5b, E6a, E6b, E6c). It is drafted on the recommended answers and chains after R-6, R-5a and R-7. **E5b edits Appendix A.10: `corepack pnpm schemas:sync` and a commit of `schemas/entity.v1.json` in the same step, or `schemas:check` is red.** **Authorisation sentence:** "Round R-3c of docs/handoffs/mm-spec-proposal.md: E2, E3a, E3b, E4a, E4b, E5a, E5b, E6a, E6b, E6c, applied exactly as drafted." Do not build before it.

## 13. What was not verified
- **The sources themselves.** Every "read in" is a collector's. The scans, repositories and pages are untrusted data and were not re-read here; this file re-ran the arithmetic of every fixture (all 17 fixtures of N1 and the totals of N2 reproduced) and re-checked the Unicode behaviour of the Hebrew rule in Node.
- **Licence and trademarks:** no register searched; the 1926 first edition of Cheiro not located; the Chaldean table has no public-domain source read; the Florence Campbell renewal not checked; outside the US nothing; no lawyer asked.
- **One lineage** for every pinnacle, challenge, bridge and personal month and day formula; the [GR8] list of the numbers it checks for a debt was not read in full; the by-position Y rule of [LT] is ambiguous in the collector's summary; [WN-P], [WN-C], [WN-B], [WN-A] and [PN] were read through a fetch tool (SUMMARY ONLY); the "Mathematical procedures" page that one of them links was not located; a Cheiro "destiny" date rule in the Chaldean school was not read.
- **Gematria:** no source states the ordinal of a final form, the value of a final form in the middle of a word or the handling of digits; the Torah total of 611 cites two tractate pages (23b is better supported; unresolved); a Sefaria sheet has an arithmetic error elsewhere (not used); Mithras gives 360 or 365; Atbash of a final form is an inference; the Academy 2006 and ISO 259-2 tables were read only through a comparison on a pointer page, the Academy site answered 403, the ALA-LC PDF and the ICU Hebrew-Latin data could not be read; Sepharial's letter table, Agrippa's table and Rudolff's were not read; Greek values rest on Wiktionary and a pointer page.
- **The Hebrew points rule:** the npm package was read through a summary and not executed; the Unicode categories are the collector's reading of UnicodeData.
- **The redactor's Hebrew behaviour** is reasoned from `names.ts` and was not run (the inventory states it); no Hebrew case exists in the current redaction tests.
- **The leak measurement** uses the first names of a macOS word list and the English dictionary as stand-ins for names: it measures how much a number narrows a list of candidates, not any real person.
- **The hash in the cache key** (the reversibility of an unsalted 64-bit hash) is reasoned, not tested.
- **The inventory of 6.2** was collected by a read-only agent from the working tree and not run; a shared tree moves lines.
- **Chinese candidates** of 10.2 are drafts for a native reader; none was reviewed.
- **Not run:** any test of the repository, `corepack pnpm check`, Docker, a browser. Nothing is built. No glossary, guide or WORDING-REVIEW entry is written.
- **Not read, by the brief:** any commercial astrology or numerology SDK or its documentation.

## 14. Licence notes and attribution strings (for `ATTRIBUTION.md` and `docs/ATTRIBUTION-deps.md` when built; not applicable until the owner answers question 1)
| Source | Licence or status | Used for |
|---|---|---|
| Balliett, *The Philosophy of Numbers* (1908), *The Day of Wisdom* (1917) | US public domain (published before 1931) | the Pythagorean grid; the published examples of 8.2 i and 8.3 e |
| Sepharial, *The Kabala of Numbers* (1911) | US public domain | pointer only (its Latin letter table is the next evidence for question 15) |
| Jewish Encyclopedia (1906), "Gematria" | US public domain text (the site footer is the website's line) | the Hebrew values; the total of אליעזר |
| `amercans/pythagorean-numerology` | MIT, (c) 2026 Ahmet Mercan | the test vectors of 8.1, 8.2, 8.3 a and b, 8.4, 8.6 b (values; no code copied) |
| `gr8monk3ys/numerology` | GPL-3.0 | numbers only (the Chaldean values, the pinnacle and challenge formulas, three name vectors); captured here, not run in the tests; **if the owner prefers, drop it from the evidence** |
| `hamza1886/name-conversion-chaldean-numerology` | GPL-3.0 | numbers only (the Chaldean map) |
| `LanderTome/numerologyCalculator` | "Commons Clause" source-available, not an open-source licence | facts only (the tables, the Y rule as summarised); no code |
| torahcalc.com, `/info/gematria` | a copyright footer over the page's presentation | per-letter values used as facts; no table text copied |
| Cheiro, *Cheiro's Book of Numbers* (a later impression) | rights reserved | facts only (the N to X column and example lines of the Chaldean table; compound and root) |
| worldnumerology.com, almanac.com, professionalnumerology.com | content sites | figures only, read through a fetch tool |
| Chabad.org, Sefaria source sheet, Jewish Virtual Library | not read for a licence | published totals of 8.7 as facts; captured only |
| UNGEGN report (copy on arhiiv.eki.ee) | no licence statement found | the Hebrew-to-Latin rows of 7.9 (a draft, not in the built-in pack) |
| Wikipedia and Wiktionary | CC BY-SA 4.0 | pointers only; **no text in any pack** (Wiktionary's Greek table is not used) |
**Draft attribution line for the packs' `ATTRIBUTION.md`:** "The letter values of the Pythagorean table are those printed in L. Dow Balliett, The Philosophy of Numbers (1908, public domain) and agree with three open-source calculators; the Chaldean table is written from calculators that agree letter for letter; the values of the Hebrew letters are those of the 1906 Jewish Encyclopedia and agree with a page of per-letter values. The packs hold numbers and ids only: no meaning of any number or letter, and no text of any book, is stored. Seshatlas is not affiliated with any numerology or gematria service."

## 15. Build (2026-11-26)
Decisions and deviations: `docs/adr/0128-mm3c-numerology-and-gematria.md`. SPEC 12.15, 12.16, 10.5 and Appendix A.10 (R-3c, applied 2026-11-26 with `schemas:sync`, `spec-edit-log.md`) are the text built to. The owner answered all 22 questions as recommended; the personal year, month and day are a browser panel.

### What exists
| Area | Where |
|---|---|
| 3c.1 the entity field | `spellings` on an entity: migration 0017, `domain/entity.ts`, the store, mirror, transfer (leak test), redactor name terms (a Hebrew term matches as a substring with points ignored), the form (commit ebe7e1d) |
| Core | `packages/core/src/providers/{numerology*.ts, gematria*.ts, chart-data-numerology.ts, chart-data-gematria.ts}`; registration in `registry.ts`, `chart.ts` (`SPELLING_REQUIRED`, `SPELLING_UNSUPPORTED`, `NUMEROLOGY_CHECK`, `GEMATRIA_CHECK`), `types.ts`, `api/views/context.ts`, `packs/*`, `domain/settings.ts` (groups `numerology` and `gematria`) (commits 0f1104c and d8e55d2) |
| Packs | `packages/packs/methods/numerology-default/` and `gematria-default/` (CC0-1.0), their pack tests |
| Server | `context/{chart-options,chart-packs,charts}.ts` (the spelling comes from the entity's `spellings` and nowhere else), `packs/chart-choices.ts`, `mirror/import.ts` and `entities/transfer/commit.ts` (a changed spelling refreshes the charts), tests `numerology-*` and `gematria-*` (switch, states, gate, vectors, wiring, leak) (commit 5f5bfee) |
| Web | `charts/{NumerologyChart,GematriaChart,NumerologyCyclesPanel}.svelte` and the chart registrations, the two Settings groups, the Composer variables, en and zh-CN (commit 1af99d0) |
| E2E and Docker | `e2e/tests/mm-numerology.spec.ts` (14 tests), `scripts/docker-numerology-smoke.mjs`; stale counts in `m61-a11y.spec.ts` (Charts groups 10 to 12, pack list 14 to 16) and `m61-chart-packs.spec.ts` |

### Proof
- Areas: core and packs 5,215 tests; server area 151 files and 2,941 tests; web area 127 files and 1,469 tests; `tsc`, Biome, `pnpm guard`, `check-user-scope` green; mutations caught by the tests: an injected spelling leak, dropping `spellings` at mirror import, dropping the transfer merge refresh, dropping the PATCH refresh.
- e2e: `mm-numerology.spec.ts` 28 of 28 with `--repeat-each=2`; with `m61-a11y` and `m61-chart-packs`, 38 passed and 4 skipped (the existing screenshot walk).
- Docker (OrbStack): `seshatlas:mm3c` boots read-only and holds both new pack folders; `docker-numerology-smoke.mjs` OK; the feng-shui, vedic, human-design, hebrew, western-blocks, western-timing, chart-style, guide and mesoamerican smokes OK on the same image.
- Fixtures: hand-worked or computed, **not published values**, and each test name says so; the GPL-licensed fixtures of the status (8.3 c, d, h, 8.5 d, 8.6 a) were not used (contract 5.9). The Chaldean values are hand-worked only.

### Not run or not done
Firefox, WebKit, a real phone and a screen reader; the whole Chromium suite and `corepack pnpm check` after MM.3c (area runs); Latin gematria input, English ciphers, Greek, a glossary, meanings (by decision). The zh strings are on the wording review (`docs/WORDING-REVIEW.md`, "MM.3c").

