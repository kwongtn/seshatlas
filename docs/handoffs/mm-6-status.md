# MM.6 Human Design (`human-design`): evidence status

Written 2026-11-26 by the Sonnet consolidator of the evidence step, from four Haiku collectors' notes (H1 licence and vocabulary, H2 wheel and design moment, H3 centres and channels, H4 derivation rules). This file re-checked what matters against downloaded text (numbers only) and re-ran the arithmetic and the fixtures on our own Swiss backend. **Read first:** `docs/handoffs/mm-contracts.md` (2.2, 2.3, 3, 5.1 to 5.9, 6.5), `docs/handoffs/mm-4a-status.md` and `mm-4b-status.md` (the model), ADR-0119 and ADR-0120 (the pattern of a stored chart behind a switch). Calculation only (P2): nothing here or in the draft pack says what a placement means for a person. Nothing under `packages/`, `apps/`, `schemas/`, `SPEC.md` or `README.md` was touched, and no YAML was added to the repository: the draft pack is inside this file (section 6).

Third-party files that the collectors downloaded (MIT, GPL and AGPL repositories, web pages) are untrusted data. They were read only to check a number (a gate list, a channel pair, a cross key) as text; no code, gate title, channel label or description was copied, and nothing from them was run. The commercial astrology SDK and API products found in search results were not read, opened or cited (plan decision of 2026-11-18, contract 5.6).

Tags: **CONFIRMED (source)** read in the cited text; **COMPUTED (method)** produced by a script here, no published value; **NOT CONFIRMED** a lead only; **SUMMARY ONLY** a fetch tool's summary, not the page text; **OWNER?** a choice that is not clearly the common convention (contract 2.3).
Sources (short ids): **[PYHD]** github.com/ppo/pyhd, MIT. **[ADAM]** github.com/adamblvck/free-human-design, MIT. **[SHARP]** github.com/CReizner/SharpAstrology.HumanDesign, MIT. **[MIC]** github.com/MicFell/human_design_engine, GPL-3.0 (numbers only). **[HDKIT]** github.com/jdempcy/hdkit, MIT (its table is unusable, section 3.7). **[BON]** a public blog table of gates by degree. **[SAT]** a public blog on the wheel. **[JOV]** the introduction on Jovian Archive's own site (SUMMARY ONLY). **[SWEPH]** the Swiss Ephemeris programming documentation (SUMMARY ONLY). **[A1] to [A5]** practitioner articles and search snippets of H4 section 9 (SUMMARY ONLY). Read dates are 2026-11-26.
Scratch scripts (not in the repository): `/private/tmp/claude-501/-Users-kwongtn-seshatlas/e858a69e-a7b4-48d7-9f74-4f72f791e9d8/scratchpad/mm6-run/` holds `fixtures.ts`, `charts4.ts`, `rules.ts`, `c2.ts`, `rulefix.ts`, `arith.py`, `check_tables.py`, `check_cross.py` and `check_yaml.py` (parses the draft YAML of section 6 as written and runs the checks of 6.9 and the fixtures of 7.5 against it). The collectors' notes are in `.../scratchpad/mm6-evidence/` (`H1-licence.md` to `H4-rules.md`).

## 1. Status
| Item | State |
|---|---|
| Evidence step (5.6) | done 2026-11-26 |
| **Licence** (contract 2.3) | **STOP: owner question 1 (section 11).** The draft carries ids and numbers only; nothing named is in it |
| Round R-6 (E3 section 12.12, E4 the 12.8 pack-files bullet; E2 not needed) | **drafted** at the end of `docs/handoffs/mm-spec-proposal.md`, validated on a copy, **not authorised** |
| Build | **built 2026-11-26** after the owner authorised R-6 (section 14) |
| Owner questions | 15, in section 11, each with a recommended answer |
| New error code | none (section 8.1) |
| Existing tests changed | none expected; two existing lists gain a row by design (the provider ids in `snapshot.test.ts`, the pack-folder count 26 to 27) |

## 2. The licence state (contract 2.3, owner question 1)

This section states facts and inferences. **It is not legal advice.** Each fact names the page it was read on (H1 corrected a first attribution between the About page and the terms pages).

### 2.1 What was read (Jovian Archive and the registers, all read 2026-11-26)
- **About page** (jovianarchive.com/About): "Jovian Archive holds the exclusive copyrights and trademarks for the Human Design System" and "(c) 2026, Jovian Archive Media Pte. Ltd. All Rights Reserved." The home page footer and the About page carry: "The Rave BodyGraph(tm) and Rave Mandala(tm) are registered trademarks." That is Jovian's own notice; **no register was checked for those two names**.
- **Terms of service page** (/policies/terms-of-service, updated 2025-09-25): the copyright notice says the company "has the exclusive worldwide rights to the Human Design System, the Global Incarnation Index, the International Human Design School". Permission is granted "solely for your personal or internal use for non-commercial purposes", with no modification and notices kept; "Reproduction is prohibited other than with Jovian's prior written consent." The governing law is Singapore. **Terms and conditions page** (/pages/terms-and-conditions, the same text): the "Software" is the Maia Mechanics Imaging software, Jovian's own chart software; commercial use of "AI Ra" content and building a database from site content need written consent. Neither page says anything about chart calculations, names, numbering or arithmetic (SUMMARY ONLY for that last point).
- **Help article** (help.jovianarchive.com, "What is Jovian Archive"): "Jovian Archive holds the exclusive copyright to the Human Design System, the Global Incarnation Index..."; "Jovian Archive is the exclusive licensor of national organizations throughout the world."
- **USPTO (as read by H1; not re-read here):**

| Mark | Serial / registration | Owner | Disclaimer |
|---|---|---|---|
| JOVIAN ARCHIVE HUMAN DESIGN, **standard characters** (words only, no design) | 97639098 / 7892431, registered 2025-08-12 | Jovian Archive Media Pte. Ltd. (Singapore) | "No claim is made to the exclusive right to use "HUMAN DESIGN" apart from the mark as shown." Classes 009, 041, 042 (downloadable books, classes, software as a service) |
| MYBODYGRAPH HUMAN DESIGN | 97606650 / 7724676 (SUMMARY ONLY: the raw page now answers 403) | Jovian Archive Media Pte. Ltd. | the same wording |
| JOVIAN ARCHIVE (design only, no words) | 88009411 / 5797541 (SUMMARY ONLY) | Jovian Archive Media Ltd. (a separate entity) | none on the page |
| THE HUMAN DESIGN SYSTEM | 97642294; 98217560: **not read** (403); search summaries say one was withdrawn and one refused and abandoned 2024-09-09 | unverified | unknown |

The brief called the first mark a composite mark. **The record H1 read says standard characters**, so it is a word mark that contains the phrase and disclaims it; the two descriptions differ and this file follows the record. No page read says that the bare phrase "Human Design" is a registered trademark; the nearest notices are these disclaimers. Search summaries (unopened) list other parties' marks that contain the phrase.

- **Florence order of 3 June 2020: second-hand and unverified.** Wikipedia (revision of 2026-10-31) says "the Court of Florence issued an order stating that there can be no copyright over the Human Design system", after a suit by an Italian association that held a licence from Jovian; an Osho News article by a practitioner with a declared interest says the same. Neither gives the order's text. The only reference is a first-hearing record number, which suggests an interim or summary stage (H1's inference, not verified). No primary text, no appeal and no other court was found.
- **The statute** (17 U.S.C. 102(b), read through a summary): copyright does not extend to "any idea, procedure, process, system, method of operation, concept, principle, or discovery". It is the general US rule and decides nothing about gate numbers or names. Berne was not checked. Jovian's own terms are governed by Singapore law; the project owner's jurisdiction was not asked.
- **Open-source calculators** (22 repositories scanned): MIT (several), AGPL-3.0, GPL-3.0, PolyForm Noncommercial, one AGPL or commercial dual licence, and many with **no licence file at all**. Many ship the names of gates, channels and centres as data. [PYHD] cites page references of a print book ("The Definitive Book of Human Design") in its docstrings. **No repository cites a checkable neutral source for its tables, and the origin of the tables is not traced.**

### 2.2 What Seshatlas can and cannot rely on
| | Facts | Inferences (mine, not legal advice) |
|---|---|---|
| **Can rely on** | The arithmetic is astronomy: a longitude cut into 64 x 6 x 6 x 6 x 5 cells and a Sun 88 degrees behind (section 4). The numbers 1 to 64 are the numbers of the hexagrams (the King Wen numbering). The statute above excludes systems and methods from copyright. Jovian disclaims "Human Design" apart from the mark as shown in two registrations. We use no Jovian text, picture, software or terms. | A table of numbers (a wheel order, which gate is in which of nine centres, 36 pairs of gates) is the least exposed part: it is a fixed arrangement of facts and of the hexagram numbers. Naming the system on a tab, as a plain description of what is computed, is a use of a name to say what it is. |
| **Cannot rely on** | That the vocabulary is free: no ruling about names was read. That the Florence order exists as reported, is final, or reaches any other country. That an open-source licence carries rights the repository's author may not hold: MIT, GPL and AGPL cover the author's own work, and the tables may derive from a book. That the names are widely published (H3 could not verify it). | Names and descriptions of gates, channels, centres, types and authorities, the "strategy", "signature" and "not-self" lines, keynotes and the incarnation cross names are the part most exposed (expression, and words a rights holder uses as marks). A mark protects the word whatever the copyright says. |
| **Marks and claims never to use** | "Rave BodyGraph", "Rave Mandala", "MYBODYGRAPH", "JOVIAN ARCHIVE", "Maia Mechanics", and "Global Incarnation Index" are Jovian's marks or claimed works. | So: no "Rave" anywhere; no "bodygraph" in a UI string, key or id (the contract's bodygraph picture is not built); no "incarnation" in a key or string (the cross is gates plus an angle, section 4.7); no "Jovian" or "Ra" in product text except a non-affiliation line in `ATTRIBUTION.md`. |

### 2.3 What the contract says, and what the draft does
Contract 6.5 and plan question 9: **ids and numbers first; names of gates, channels, centres, types and authorities only in an optional `names.yaml`, absent from the built-in pack until the owner confirms the licence; no strategy, signature, not-self theme or keynote text, in any slice; a doubt is a stop (2.3).** This step found doubt (2.1: no ruling about names, tables of untraced origin, a rights holder that claims the whole system). So:
- The draft pack (section 6) holds **numbers and neutral ids only**. It has no `names.yaml`, no gate title, no channel label, no description of a centre, no text of any kind from the tradition.
- A render shows ids and numbers (section 9). A `names.yaml` is described in section 6.8 and **not drafted**.
- No glossary, no (i) button and no Background text for this tab in this slice (they need names or meanings): question 14.
- **The ids are part of the question.** An id such as `manifesting-generator` is a name in effect. The draft uses numbered ids; section 2.4 gives them and a review table; question 2 asks.

### 2.4 Neutral ids (proposal) and a review table
Gates are numbers 1 to 64. A channel is `a-b`, the two gate numbers with the smaller first (`20-34`). A profile is `n/m` (the two Sun lines). A cross is an angle id plus four gate numbers. **The nine centres are `centre-1` to `centre-9`, in the order of `centres.yaml` (top to bottom of the tradition's figure): contract 6.5 lists centres among the names, so the draft follows the contract and stores no centre word.** The classifications are numbered in the order of the rule list, and an id carries no meaning. The two tables below are a **review aid only** (they say what the code sources call each id, so that the owner and a native reader can check the rules); they are not pack content, and the owner can delete the last column.

| Id | What the sources call it | Gates (3.5) |
|---|---|---|
| `centre-1` | Head | 61, 63, 64 |
| `centre-2` | Ajna | 4, 11, 17, 24, 43, 47 |
| `centre-3` | Throat | 8, 12, 16, 20, 23, 31, 33, 35, 45, 56, 62 |
| `centre-4` | G | 1, 2, 7, 10, 13, 15, 25, 46 |
| `centre-5` | Heart | 21, 26, 40, 51 |
| `centre-6` | Sacral | 3, 5, 9, 14, 27, 29, 34, 42, 59 |
| `centre-7` | Solar Plexus | 6, 22, 30, 36, 37, 49, 55 |
| `centre-8` | Spleen | 18, 28, 32, 44, 48, 50, 57 |
| `centre-9` | Root | 19, 38, 39, 41, 52, 53, 54, 58, 60 |

| Id | What the rule list says, in ids | What the two code sources call it (**review aid only**) |
|---|---|---|
| `type-1` | no centre is defined | Reflector |
| `type-2` | `centre-6` is defined and is not linked to `centre-3` (by the rule of the school) | Generator ([PYHD] "Pure Generator") |
| `type-3` | `centre-6` is defined and is linked to `centre-3` (by the rule of the school) | Manifesting Generator |
| `type-4` | `centre-6` is not defined and one of `centre-9`, `centre-7`, `centre-5` (the other motors) is linked to `centre-3` | Manifestor |
| `type-5` | anything else | Projector |
| `authority-1` | `centre-7` is defined | Emotional |
| `authority-2` | `centre-6` is defined (and not `centre-7`) | Sacral |
| `authority-3` | `centre-8` is defined (and neither of those) | Splenic |
| `authority-4`, `authority-5` | `centre-5` is defined (and none of those); 4 and 5 are told apart by the school's rule | Ego, manifested and projected |
| `authority-6` | `centre-4` is linked to `centre-3` | Self-projected |
| `authority-7` | none of the above | [PYHD] "Outer", [SHARP] "Mental" |
| `authority-8` | no centre is defined | Lunar |
| `angle-1`, `angle-2`, `angle-3` | the profile's angle: profiles 1/3 to 4/6, 4/1, and 5/1 to 6/3 | Right angle, Juxtaposition, Left angle |
| `definition-0` to `definition-4` | the number of separate areas of defined centres | none (no area, single, split, triple split, quadruple split) |

Question 2 offers plain words for the centres (`head`, `ajna`, `throat`, `g`, `heart`, `sacral`, `solar-plexus`, `spleen`, `root`) as the option: a mechanical rename of the draft.

## 3. Evidence
### 3.1 The wheel order and the cells
| Claim | Status | Source |
|---|---|---|
| The 64 gates stand in this order, counted in the direction of increasing longitude, from the first gate: 41, 19, 13, 49, 30, 55, 37, 63, 22, 36, 25, 17, 21, 51, 42, 3, 27, 24, 2, 23, 8, 20, 16, 35, 45, 12, 15, 52, 39, 53, 62, 56, 31, 33, 7, 4, 29, 59, 40, 64, 47, 6, 46, 18, 48, 57, 32, 50, 28, 44, 1, 43, 14, 34, 9, 5, 26, 11, 10, 58, 38, 54, 61, 60 | CONFIRMED (two MIT repositories agree exactly; a blog table agrees for 21 gates). **Re-checked here:** all 64 rows of [PYHD] (gate, centre, wheel index) equal my typed tables, 0 mismatches (`check_tables.py`). The origin of the arrangement is **not traced** ([PYHD] cites a print book; [SAT] says "no one has published a rule that generates it"), so it is a table, not a computation | H2 section 1; check here |
| The numbers are the hexagram numbers of the King Wen sequence; the wheel order is **not** the King Wen order | CONFIRMED for gates 2 to 36 by eye in H2; the rest not checked one by one | H2 |
| Cell sizes: gate 360/64 = 5.625 degrees; line = gate/6 = 0.9375; colour = line/6 = 0.15625; tone = colour/6 = 0.0260417; **base = tone/5 = 0.00520833 degree = 1/192 degree = 18.75 arcseconds**; 6 x 6 x 6 x 5 = 1080 cells a gate and 69,120 on the wheel | CONFIRMED ([PYHD] constants; [ADAM] mandala.js; the 69,120 total in [PYHD]'s comments; [JOV] says 1080 points a gate, SUMMARY ONLY). Two of the sources' words disagree with the arithmetic: [JOV] attaches 56 min 15 s to a "Gate" (that is the line); [SHARP] gives the base as 15.625 arcseconds (tone/6, which is not five to a tone). The arithmetic decides; both are noted, not followed | H2 section 3 |
| A longitude exactly on a boundary belongs to the **later** cell (start-inclusive) at every level | CONFIRMED ([PYHD] `divmod`, [ADAM] `Math.floor`). Float note, computed here: the gate, line and colour widths (5.625, 0.9375, 0.15625) are exact in binary floating point; the tone and base widths are not. So an exact-boundary fixture is exact only down to the colour; the tone and base boundaries are tested on integers (section 7.1) | H2 section 4; check here |
| A Moon base cell is about **34 seconds** of time (0.0052083 degree at 13.176 degrees a day), so the payload fixes the birth instant to about half a minute | COMPUTED (arithmetic: 0.0052083 / 13.176 x 86,400 s = 34.2 s) | here |

### 3.2 Where the wheel starts: 302.0 or 302.0417 (a 2.3 item, owner question 4)
- **[PYHD]** `GATE_WHEEL_START_DEGREES = 302.0` ("02 degrees 00 min Aquarius"); **[BON]** gives 2 degrees 00 min for gate 41 and agrees for 21 starts; **[SAT]** "just past 2 degrees of Aquarius".
- **[ADAM]** computes 302.0417 (2 degrees 02 min 30 s; five gate widths plus an offset in `mandala.js`, whose comment mentions "radiance"); no published source gives it, and [ADAM]'s own test records a one-line divergence for its Brussels Mercury cell that this shift explains (H2 section 2).
- **COMPUTED here, on our Swiss backend (swisseph 2.10.03, bundled data files):** I computed the five test vectors of [ADAM]'s test file (expected gate.line for 13 bodies at birth and 13 at the design moment, 26 cells a chart, 130 cells; section 7.4). With the start **302.0 all 130 cells agree**; with **302.0417, 127 of 130** (Brussels Mercury at birth 14.2 for 14.3; Boise design Moon 6.6 for 46.1; Boise Venus at birth 39.6 for 53.1). Every start from 301.99995 to 302.00914 (sampled every 0.00001 degree) agrees with all 130 cells; 302.0417 is outside that range. **Binding cells:** the lower end is set by a Sun cell of the Los Angeles chart that lies about 0.0001 degree from a boundary, which a birth time rounded to the minute (0.0007 degree of Sun motion) cannot resolve; the upper end by the Boise design Moon, 0.0091 degree above the 302.0 boundary, which is more than three times the 0.0026 degree that the reference's own design-Sun arc of 88.00019 degrees can move a Moon cell. **So the five vectors are consistent with 302.0 and exclude 302.0417; they do not fix the start to better than about 0.001 degree.** The vectors are one calculator's output of unknown provenance.
- **Effect size, COMPUTED** (11,875 births at a fixed stride of 2.3377 days from 1930-01-01 to 2005-12-31 on our backend; a grid, not a random draw; not published values): the choice changes at least one gate or line among the 26 cells in 7,504 charts (63.2 percent), at least one gate in 1,739 (14.6), the set of defined channels in 673 (5.7), the type in 151 (1.3), the authority in 132 (1.1), the profile in 1,071 (9.0) and the cross in 253 (2.1). It is a material choice with evidence on one side. Recommended: **302.0**, one table, and 302.0417 is not shipped as a school (a pack author can add a `wheel.yaml` row for it).

### 3.3 The sky frame and the 13 bodies
| Claim | Status | Source |
|---|---|---|
| Tropical zodiac, apparent geocentric longitude of date; true lunar node; Earth = Sun + 180 degrees; South Node = North Node + 180 degrees; 13 bodies at each moment: Sun, Earth, Moon, North Node, South Node, Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, Pluto | CONFIRMED ([PYHD], [ADAM]; [SWEPH] defaults and "the geocentric position for the Earth is returned as zero", SUMMARY ONLY). **Computed here:** our `EphemerisBackend.body('sun')` at the Brussels birth gives 257.151206, the reference's Sun to six decimals; our true node 261.499786 against the reference's 261.499662 (0.45 arcsecond) | H2 section 5 |
| The astronomy-engine fallback has no lunar node (`unsupported` for `true_node` and `mean_node`) | CONFIRMED (code, `ephemeris-astronomy.ts:19-31,50`; run here: "true_node unsupported") | here |
| The Swiss backend answers all 13 bodies at the ends of the Western span (years 1000 and 2999, Moshier mode outside the bundled 1800 to 2399 files) | COMPUTED | here |
| The node default is the **true** node in both code sources ([PYHD] "Do NOT use Mean Node", [ADAM] "matching mainstream bodygraph calculators"); a mean node is the contract's option | CONFIRMED (two code sources) | H2 |

### 3.4 The design moment
- The moment `t` before birth at which the apparent geocentric tropical Sun longitude equals the birth Sun longitude minus 88 degrees (**88 degrees of solar longitude, not 88 days**): CONFIRMED ([PYHD] and [ADAM] code; [JOV] SUMMARY ONLY "exactly 88 degrees of the Sun's movement before birth"). The reference's design Sun is 88.00019 degrees behind its birth Sun, 17 seconds of solar motion, so its design moment is about 17 seconds earlier than the exact one.
- **How long before birth, COMPUTED** (daily births through 1990 on our backend): 86.6 days (births about 15 February) to 92.0 days (about 19 August). This corrects H2's arithmetic estimate of 86.3 to 92.3 days and the "about 88 to 91 days" of the collector brief (a figure that is in neither the contract nor the plan). A search window of 80 to 100 days before birth always holds exactly one crossing.
- Two methods agree to the millisecond (section 7.3).

### 3.5 Structure: nine centres, 64 gates, 36 channels
CONFIRMED by three sources that agree row by row ([PYHD] MIT, [ADAM] MIT, [MIC] GPL-3.0 for the channel pairs and a derived gate map), **but none cites a checkable neutral source and their common origin is unknown** (H3 section 7: the main gap). **Re-checked here:** my tables equal all 64 rows of [PYHD] (centre and wheel index) and its 36 channel declarations (`check_tables.py`: 64 of 64, 36 of 36).
- Gates per centre: head 3 (61, 63, 64); ajna 6; throat 11; g 8; heart 4; sacral 9; solar-plexus 7; spleen 7; root 9: 64 in all, each gate in exactly one centre.
- 36 channels, each a pair of gates in two different centres; 17 distinct centre pairs; gates 10, 20, 34 and 57 are in three channels each and the other 60 gates in one; there is no channel between the Root and the Throat; the Root's channels all end at the Solar Plexus, the Sacral or the Spleen; the Head's only neighbour is the Ajna.
- Not usable: [HDKIT]'s `centersByChannel` (67 entries, 0 of 31 present standard channels agree; its header says it is a conversion with errors). Not used: [SHARP]'s enum files (not read by H3; H4 read them for rules only).
- Differences of **labels** only (not shipped): "Spleen" or "Splenic"; 4 of 36 channel labels differ between two repositories.

### 3.6 The derivation rules (H4, re-checked by brute force)
Both code sources ([PYHD], [SHARP]) agree on: a gate is active if any of the 13 bodies of either moment is in it; a channel is defined when both its gates are active, from either side; a centre is defined when it ends a defined channel (an active gate alone defines nothing); the defined centres form **areas** (connected through defined channels); "a motor linked to the Throat" is a **path test** through any number of defined centres. A search-snippet article ([A4]) says direct only; both code sources reject that. The 12 profiles are the pairs of Sun lines (personality line / design line), and each profile has one of three angles; both sources have the same table.

| # | Rule | [PYHD] | [SHARP] | Computed here | Handling |
|---|---|---|---|---|---|
| D-T1 | **A link from the Sacral to the Throat makes type-3** (with no motor reaching the Throat) | No: type-3 only for a non-Sacral motor | **Yes** (its line 392) | A chart with only channel 20-34: type-3 by [SHARP], type-2 by [PYHD]. Over the 11,875-chart grid the two rules give a different type in **1,329 charts (11.2 percent)** | **School** (`default` counts the link; `type-narrow` does not). Owner question 5: the main 2.3 stop. One code source and a search snippet ([A4], SUMMARY ONLY: "the 34/20 channel is the classic link") against one code source whose docstring states the narrower rule; no published text was read |
| D-A1 | **The Heart's authority, 4 or 5** | by channel: 21-45 gives 4, 25-51 gives 5 | by type: the Heart defined, 4 if the type is type-4, 5 if type-5 | Reachable divergence only when 25-51 and a G-Throat channel are defined and 21-45 is not (the Heart reaches the Throat through G). 960 of the 4,096 channel subsets that can exist with the Solar Plexus, Sacral and Spleen undefined differ; in **22 of 11,875 charts (0.19 percent)** | **School** (`default` by type, `authority-by-channel`). Owner question 6 |
| D-A2 | G-Throat authority by direct channel or by path | direct (four channels) | path | **0 differences** over the 4,096 subsets (`c2.ts`) | one rule (path); no school |
| D-A3 | Fallback label | "Outer", and its docstring lists Ajna tests it never runs | "Mental" | At the fallback only the Throat, Ajna and Head can be defined, so the untested tests always hold | one id (`authority-7`); no school |
| D-A4 | Order Spleen before Heart | yes | yes | An article ([A2], SUMMARY ONLY, internally inconsistent by its summary) puts the Heart first; the code sources agree with each other | Spleen first; no school; part of owner question 6 |
| D-P | Motor-to-Throat by path or direct only | path | path | | path of any length; no school; owner question 7 |
| D-S | Simple or wide split | splits two areas by a direct undefined channel test; its docstring wording differs from the code | no such label | | **not built**; `definition` is the number of areas; owner question 8 |
| D-B | Projector sub-labels | three, but the code never returns two of them (a method used without a call, a generator that is always true) | one label | | not built (one defective source) |
| D-X | Cross key | four gates and the angle | the personality Sun gate and the angle | **Resolved by arithmetic, section 3.7** | four gates plus the angle, no table |

### 3.7 The cross, the profile and the angle: pure arithmetic (COMPUTED, and one collector error corrected)
- The design Sun is the personality Sun minus exactly 88 degrees, that is **16,896 bases** (15 gates and 696 bases). So the design Sun's gate, line, colour, tone and base follow from the personality Sun's cell alone. I enumerated all 69,120 cells of the personality Sun (`rules.ts` part D): the profile pairs that occur are **exactly the 12** of both sources (1/3, 1/4, 2/4, 2/5, 3/5, 3/6, 4/1, 4/6, 5/1, 5/2, 6/2, 6/3); the design Sun gate is **16 wheel steps before** the personality Sun gate for the profiles 1/3 to 4/6 (the first angle) and **15 steps before** for 4/1 and for 5/1 to 6/3; the Earth gate is 32 steps from the Sun gate.
- So for each (personality Sun gate, angle) the four gates are fixed: 64 x 3 = **192 pairs**, but the angles 2 and 3 share the same four gates, so there are **128 distinct quadruples**. **Check against [PYHD]'s cross keys (numbers only, `check_cross.py`): 192 keys, 64 for each geometry letter, 128 distinct quadruples, and all 192 equal my arithmetic.** H4 said "192 distinct 4-gate tuples": that is a collector error, corrected here.
- Consequence: **a cross needs no table.** It is the angle id plus the four gate numbers of the chart's own activations (personality Sun, personality Earth, design Sun, design Earth). H4's open question (6.5) is closed: the design gate does depend on where the Sun stands in its gate, and the profile (hence the angle) carries exactly that. The one small table is profile to angle (12 rows), and a test checks it against the arithmetic above, independent of both repositories.
- **Definition:** each area holds at least two centres (a channel has two ends) and there are nine, so at most **four** areas (as [SHARP] enforces).

## 4. The algorithm (what the provider computes)
Input: `birth.datetime` as an instant (`exact` or `approximate` time, computed and flagged as Western does); the place is not read. All steps are pure core code over `EphemerisBackend.body` (no clock, no random call).
1. **Birth Sun and target.** `L0 = body('sun', jd(birth)).lon`; `T = norm360(L0 - 88)`.
2. **The design moment.** The instant in `[birth - 100 d, birth - 80 d]` at which the Sun's longitude equals `T`, by root finding over `EphemerisBackend.body`, to the whole millisecond. **Same approach and helper style as `crossings` in `packages/core/src/providers/western-timing.ts`** (exported; a scan with a step of 12 hours, a sign test on `wrap180(lon - T)` kept under 90 degrees at both ends, bisection to 1 ms; the Sun never turns, so exactly one crossing is found; none is `EPHEMERIS_UNAVAILABLE`). Whether the build imports it or lifts it with `SkyAt` into a small shared module is the ADR's call; it must not change `western-timing`'s tests. No interface change.
3. **Thirteen longitudes at each instant** (birth and design), tropical, `ayanamsa: null`: `sun`; `earth` = sun + 180; `moon`; `north_node` = `true_node` (default) or `mean_node` (option `node`); `south_node` = north + 180; `mercury`, `venus`, `mars`, `jupiter`, `saturn`, `uranus`, `neptune`, `pluto`. A body the backend cannot answer is `EPHEMERIS_UNAVAILABLE` for the whole chart (never a chart without the nodes).
4. **The cell of a longitude.** `a = norm360(lon - start)`; `u = floor(a * 192)` (the index of a base of 1/192 degree, 0 to 69119; `192 = 69120/360`; if rounding gives 69120, use 0); `gate_index = u div 1080`, `gate = order[gate_index]`; `r = u mod 1080`; `line = r div 180 + 1`; `r = r mod 180`; `colour = r div 30 + 1`; `r = r mod 30`; `tone = r div 5 + 1`; `base = r mod 5 + 1`. Start-inclusive: `floor`. The Earth's cell is the Sun's cell plus 34,560 bases (gate index + 32, same line, colour, tone, base).
5. **Defined channels and centres, areas.** Active gates = the union of the 26 gates. A channel of `channels.yaml` is defined if both its gates are active. A centre is defined if it ends a defined channel. Areas = connected components of defined centres over defined channels (0 to 4).
6. **Type and authority:** the school's two rule tables, walked in order (first match; section 6.5). **Profile** = personality Sun line / design Sun line. **Definition** = `definition-<areas>`. **Cross** = the angle of the profile (`crosses.yaml`) and the gates `[personality Sun, personality Earth, design Sun, design Earth]`.
7. **Payload** (keys in this order; section 8.3). **Record** the backend and its version in `library`, the resolved options, and `pack: { id@version, hash, school }`.

Cost: about 100 `body()` calls for the design moment and 26 for the cells (about 1 ms on Swiss).

## 5. Disagreements and choices, each with a recommended default
| # | Item | What differs | Recommended default | Where it goes |
|---|---|---|---|---|
| 1 | The wheel start | 302.0 against 302.0417 (3.2) | 302.0, one table | owner question 4; not a school |
| 2 | The type edge (D-T1) | counts the Sacral-to-Throat link or not (11.2 percent of charts) | counts it | **school**; owner question 5 (the main 2.3 stop) |
| 3 | The Heart's authority (D-A1) | by channel or by type (0.19 percent) | by type | **school**; owner question 6 |
| 4 | Motor-to-Throat path (D-P) | any length or direct only | any length | no school; owner question 7 |
| 5 | Simple or wide split, Projector sub-labels | one source only | not built | owner question 8 |
| 6 | The cross | a table of 192 or four gates plus the angle | four gates plus the angle (3.7) | owner question 9 |
| 7 | The node | true or mean (89.2 percent of charts change at least one gate or line between them; 17.7 percent change the channels, the type or the authority) | `true`; `mean` an option | owner question 10 |
| 8 | The backend | the fallback has no node | refuse the chart | owner question 11 |
| 9 | Dates | the Western span | 1000 to 3000, for the birth and the design moment | owner question 12 |
| 10 | The base width | 18.75 or 15.625 arcseconds | 18.75 (five bases a tone) | settled by arithmetic |
| 11 | Spleen before Heart | one article differs | Spleen first | owner question 6 |

## 6. Draft pack `human-design-default` (NOT written to `packages/`)
Licence `CC0-1.0` (owner question 13). **No name, description or text of the tradition is in any file.** Parser notes (to be `packages/core/src/providers/chart-data-human-design.ts`, after `chart-data-bazi.ts`): `filesByName(files, ['schools','wheel','centres','channels','rules','crosses'], issues)` runs `hostile` (reserved keys, 200,000 values); each table file has a top key `tables`, a map of table ids (`^[a-z][a-z0-9-]{0,39}$`, at most 60); `name` and `source` read as in `head()`; `schools.yaml` by `schoolsOf` and `pickSchool`; `contentHash` is `pack.hash`. A map keyed by the numbers 1 to 64 fails the id pattern, so the wheel, the centres and the channels are lists. Profile ids contain `/`, which `plain()` allows (no space, no `| \` < >`). The code knows a closed set of conditions (6.5); a pack cannot add one (12.8).

### 6.1 `method.yaml`
```yaml
schema: seshatlas/method/v1
id: human-design-default
version: 1.0.0
name: { en: "Human Design: wheel, centres, channels and ordered rules (ids and numbers)" }
description: { en: "The order of the 64 gates on the zodiac wheel, the nine centres with their gates, the 36 channels, and the ordered rules that give a type, an authority and an angle, written out as data with named conventions. Ids and numbers only: no name and no text of the tradition, nothing is interpreted." }
publisher: builtin
license: # owner question 13
  spdx: "CC0-1.0"
  note: "Numbers and structure only. The wheel order, the centre of each gate and the 36 channels are written from tables that three open-source calculators agree on; no code or text of any of them is copied. See ATTRIBUTION.md."
adapter: human-design
input_kind: chart
data:
  - ./schools.yaml
  - ./wheel.yaml
  - ./centres.yaml
  - ./channels.yaml
  - ./rules.yaml
  - ./crosses.yaml
```

### 6.2 `wheel.yaml`
```yaml
# wheel.yaml: where the 64 gates stand on the ecliptic and how a longitude is cut up. Numbers only.
# `start` is the tropical longitude (degrees) where the first gate of `order` begins; `order` lists the gate numbers in the direction
# of increasing longitude (a fixed table: no source gives a rule that generates it). A gate is 360/64 = 5.625 degrees; `divisions` cut a gate
# into 6 lines, a line into 6 colours, a colour into 6 tones and a tone into 5 bases (1080 cells; a base is 1/192 degree).
schema: seshatlas/human-design-wheel/v1
tables:
  default:
    name: { en: "From 302 degrees" }
    source: "Order: the same 64 numbers in ppo/pyhd (MIT) and adamblvck/free-human-design (MIT) and, for 21 gates, in a public blog table (read 2026-11-26); pyhd cites a print book, so the origin of the arrangement is not traced. The numbers are the King Wen hexagram numbers. Start 302.0 degrees (2 degrees of Aquarius): pyhd and the blog table; free-human-design's code gives 302.0417, which differs from 3 of 130 cells of five test vectors where 302.0 differs from none (docs/handoffs/mm-6-status.md 3.2). The cutting is arithmetic."
    start: 302.0
    divisions: { line: 6, colour: 6, tone: 6, base: 5 }
    order: [41, 19, 13, 49, 30, 55, 37, 63, 22, 36, 25, 17, 21, 51, 42, 3, 27, 24, 2, 23, 8, 20, 16, 35, 45, 12, 15, 52, 39, 53, 62, 56, 31, 33, 7, 4, 29, 59, 40, 64, 47, 6, 46, 18, 48, 57, 32, 50, 28, 44, 1, 43, 14, 34, 9, 5, 26, 11, 10, 58, 38, 54, 61, 60]
```

### 6.3 `centres.yaml`
```yaml
# centres.yaml: the nine centres and the gates of each, in a fixed order (top to bottom of the tradition's figure). Ids are neutral numbers:
# no name and no description of a centre is stored (contract 6.5, owner question 2). The order here is the order of the payload's `centres`. Numbers only.
schema: seshatlas/human-design-centres/v1
tables:
  default:
    name: { en: "Nine centres" }
    source: "The centre of each gate: the same 64 rows in ppo/pyhd (MIT) and adamblvck/free-human-design (MIT), and a gate map derived from the channel table of MicFell/human_design_engine (GPL-3.0; numbers only, nothing copied); the three agree on all 64 gates (read 2026-11-26). Their common origin is not traced. A source that disagrees (jdempcy/hdkit) says it holds conversion errors and is not used."
    centres:
      - { id: centre-1, gates: [61, 63, 64] }
      - { id: centre-2, gates: [4, 11, 17, 24, 43, 47] }
      - { id: centre-3, gates: [8, 12, 16, 20, 23, 31, 33, 35, 45, 56, 62] }
      - { id: centre-4, gates: [1, 2, 7, 10, 13, 15, 25, 46] }
      - { id: centre-5, gates: [21, 26, 40, 51] }
      - { id: centre-6, gates: [3, 5, 9, 14, 27, 29, 34, 42, 59] }
      - { id: centre-7, gates: [6, 22, 30, 36, 37, 49, 55] }
      - { id: centre-8, gates: [18, 28, 32, 44, 48, 50, 57] }
      - { id: centre-9, gates: [19, 38, 39, 41, 52, 53, 54, 58, 60] }
```

### 6.4 `channels.yaml`
```yaml
# channels.yaml: the 36 channels, each the two gate numbers it joins (the smaller first). A channel is defined when both its gates are active.
# The centres of a channel are those of its gates in centres.yaml. Numbers only.
schema: seshatlas/human-design-channels/v1
tables:
  default:
    name: { en: "36 channels" }
    source: "The same 36 pairs in ppo/pyhd (MIT, 36 channel declarations), adamblvck/free-human-design (MIT) and MicFell/human_design_engine (GPL-3.0; numbers only); checked here as text against pyhd (read 2026-11-26). Origin not traced."
    channels: ["1-8", "2-14", "3-60", "4-63", "5-15", "6-59", "7-31", "9-52", "10-20", "10-34", "10-57", "11-56", "12-22", "13-33", "16-48", "17-62", "18-58", "19-49", "20-34", "20-57", "21-45", "23-43", "24-61", "25-51", "26-44", "27-50", "28-38", "29-46", "30-41", "32-54", "34-57", "35-36", "37-40", "39-55", "42-53", "47-64"]
```

### 6.5 `rules.yaml`
```yaml
# rules.yaml: ordered rules that the code walks. The first rule whose conditions all hold gives the result id; the last rule of a
# table is `when: {}` (always). A pack cannot add a condition (12.8): the code knows only these, and every centre named must be in centres.yaml.
#   no_centre_defined: true                        no centre is defined
#   defined: [centre, ...]                         every listed centre is defined
#   undefined: [centre, ...]                       none of the listed centres is defined
#   linked: { from: centre, to: [centre, ...] }    `from` is defined and shares an area with a defined centre of `to`
#                                                  (an area: centres joined by defined channels, through any number of centres)
#   channel_between: [centre, centre]              a defined channel joins these two centres directly
#   type: <result id of a type table>              the chart's type; authority tables only (a type table may not use it, so no rule
#                                                  starts from another in a circle)
# Result ids and centre ids are neutral numbers. The tradition's words, if the owner ever confirms them, live in names.yaml and never here.
schema: seshatlas/human-design-rules/v1
tables:
  type-default:
    kind: type
    name: { en: "Type: the wider link rule" }
    source: "The order of tests of CReizner/SharpAstrology.HumanDesign (MIT, HumanDesignChart.cs lines 343-395) restated in the draft's own conditions: type-3 also holds when centre-6 is linked to centre-3. ppo/pyhd (MIT, chart.py lines 427-485) has the same tests without that link (table type-narrow). Neither rule was found in a published text (owner question 5)."
    rules:
      - { id: type-1, when: { no_centre_defined: true } }
      - { id: type-3, when: { defined: [centre-6], linked: { from: centre-3, to: [centre-9, centre-7, centre-5, centre-6] } } }
      - { id: type-2, when: { defined: [centre-6] } }
      - { id: type-4, when: { undefined: [centre-6], linked: { from: centre-3, to: [centre-9, centre-7, centre-5] } } }
      - { id: type-5, when: {} }
  type-narrow:
    kind: type
    name: { en: "Type: the narrower link rule" }
    source: "ppo/pyhd (MIT, chart.py lines 427-485): type-3 holds only when centre-3 is linked to centre-9, centre-7 or centre-5; a link to centre-6 does not count. Its docstring states the rule in those terms."
    rules:
      - { id: type-1, when: { no_centre_defined: true } }
      - { id: type-3, when: { defined: [centre-6], linked: { from: centre-3, to: [centre-9, centre-7, centre-5] } } }
      - { id: type-2, when: { defined: [centre-6] } }
      - { id: type-4, when: { undefined: [centre-6], linked: { from: centre-3, to: [centre-9, centre-7, centre-5] } } }
      - { id: type-5, when: {} }
  authority-by-type:
    kind: authority
    name: { en: "Authority: by the type" }
    source: "CReizner/SharpAstrology.HumanDesign (MIT, HumanDesignChart.cs lines 398-422): authority-4 holds when centre-5 is defined and the type is type-4, authority-5 when it is type-5. The order authority-1, authority-2, authority-3, then 4 and 5, then 6 is that of both code sources; a practitioner article (summary only) puts centre-5 above centre-8 (owner question 6). The authority-6 test by path equals the direct test on all 4,096 reachable cases (computed here)."
    rules:
      - { id: authority-8, when: { no_centre_defined: true } }
      - { id: authority-1, when: { defined: [centre-7] } }
      - { id: authority-2, when: { defined: [centre-6] } }
      - { id: authority-3, when: { defined: [centre-8] } }
      - { id: authority-4, when: { defined: [centre-5], type: type-4 } }
      - { id: authority-5, when: { defined: [centre-5], type: type-5 } }
      - { id: authority-6, when: { linked: { from: centre-4, to: [centre-3] } } }
      - { id: authority-7, when: {} }
  authority-by-channel:
    kind: authority
    name: { en: "Authority: by channel" }
    source: "ppo/pyhd (MIT, chart.py lines 94-138): authority-4 holds when a defined channel joins centre-5 to centre-3 (the channel 21-45), authority-5 when one joins centre-5 to centre-4 (25-51); the rest as authority-by-type."
    rules:
      - { id: authority-8, when: { no_centre_defined: true } }
      - { id: authority-1, when: { defined: [centre-7] } }
      - { id: authority-2, when: { defined: [centre-6] } }
      - { id: authority-3, when: { defined: [centre-8] } }
      - { id: authority-4, when: { channel_between: [centre-5, centre-3] } }
      - { id: authority-5, when: { channel_between: [centre-5, centre-4] } }
      - { id: authority-6, when: { linked: { from: centre-4, to: [centre-3] } } }
      - { id: authority-7, when: {} }
```
**Checks the parser must make:** every table has a `kind` of `type` or `authority`; every rule has an `id` matching `^[a-z][a-z0-9-]{0,39}$` and a `when` map of known conditions only; every centre named exists; a `type:` condition appears only in an authority table and names an id that the type tables of the school can give; the last rule of each table is `when: {}`; at most 64 rules a table.

### 6.6 `crosses.yaml`
```yaml
# crosses.yaml: the angle of each profile. A profile is "line of the personality Sun / line of the design Sun". The cross itself needs no table
# (it is the angle and the four gate numbers of the chart). A test checks these 12 rows against the arithmetic of the wheel (docs/handoffs/mm-6-status.md 3.7).
schema: seshatlas/human-design-crosses/v1
tables:
  default:
    name: { en: "Angle of each profile" }
    source: "The same 12 profiles and the same three groups in ppo/pyhd (MIT, class Profiles) and CReizner/SharpAstrology.HumanDesign (MIT, Profiles.cs ToAngle). The 12 are exactly the pairs of Sun lines that the wheel arithmetic can produce (computed over all 69,120 cells); angle-1 is the group whose design Sun gate stands 16 gates before the personality Sun gate, angle-2 and angle-3 the groups 15 gates before."
    profiles:
      - { id: "1/3", angle: angle-1 }
      - { id: "1/4", angle: angle-1 }
      - { id: "2/4", angle: angle-1 }
      - { id: "2/5", angle: angle-1 }
      - { id: "3/5", angle: angle-1 }
      - { id: "3/6", angle: angle-1 }
      - { id: "4/6", angle: angle-1 }
      - { id: "4/1", angle: angle-2 }
      - { id: "5/1", angle: angle-3 }
      - { id: "5/2", angle: angle-3 }
      - { id: "6/2", angle: angle-3 }
      - { id: "6/3", angle: angle-3 }
```

### 6.7 `schools.yaml`
```yaml
# schools.yaml: the named schools. Each names one table of each kind and fixes nothing else; a value the person set in Settings wins.
# The wheel start is not a school (one table). Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/human-design-schools/v1
default: default
schools:
  default:
    name: { en: "Common" }
    description: { en: "The wheel from 302 degrees; type-3 also holds when centre-6 is linked to centre-3; authority-4 and authority-5 follow the type." }
    source: "The rules of CReizner/SharpAstrology.HumanDesign (MIT) for the type and for authority-4 and authority-5; the tables of the wheel, centres and channels on which three calculators agree. No published text of the rules was read; the choice is recorded as owner questions 5 and 6."
    wheel: default
    centres: default
    channels: default
    type: type-default
    authority: authority-by-type
    crosses: default
  type-narrow:
    name: { en: "Type: the narrower link rule" }
    description: { en: "As Common, but type-3 does not hold through a link between centre-6 and centre-3." }
    source: "ppo/pyhd (MIT), chart.py."
    wheel: default
    centres: default
    channels: default
    type: type-narrow
    authority: authority-by-type
    crosses: default
  authority-by-channel:
    name: { en: "Authority: by channel" }
    description: { en: "As Common, but authority-4 and authority-5 follow the channel that joins centre-5 to centre-3 or to centre-4." }
    source: "ppo/pyhd (MIT), chart.py."
    wheel: default
    centres: default
    channels: default
    type: type-default
    authority: authority-by-channel
    crosses: default
```
A school that names a table or row the pack lacks is `CHART_DATA_INVALID`. The two non-default schools may be struck by the owner (questions 5 and 6) without touching the rest.

### 6.8 `names.yaml` (optional; NOT drafted, NOT in the built-in pack)
If the owner confirms question 1, a separate optional file maps ids to display names: `tables.default.gates` (a list of `{ id: <number>, name }`), `channels`, `centres`, `types`, `authorities`, `angles` (and, if wanted, crosses by angle and gate). The built-in pack holds none; a render without it shows ids and numbers; a missing id in a names table shows the id. It has no strategy, signature, not-self or keynote text, in any version. The 192 crosses cannot be a map (60 entries a map): a list.

### 6.9 What each table is checked by in a test
| File | Check |
|---|---|
| `wheel.yaml` | `order` has 64 numbers and is a permutation of 1 to 64; `start` is a finite number in [0, 360); `divisions` are 6, 6, 6, 5 (so 1080 cells a gate); the 69,120 base cells are all reached once |
| `centres.yaml` | 9 rows with unique ids; every gate 1 to 64 appears **exactly once** across the rows (64 in all); the counts are 3, 6, 11, 8, 4, 9, 7, 7, 9 |
| `channels.yaml` | **36** entries `a-b` with `a < b`, unique, both gates in 1 to 64; the two gates of a channel are in different centres; 17 distinct centre pairs; every gate is in at least one channel; gates 10, 20, 34 and 57 in exactly three and the other 60 in exactly one; no pair of `centre-9` and `centre-3` |
| `rules.yaml` | the parser checks of 6.5; every school's type table gives exactly the ids `type-1` to `type-5` and its authority table exactly `authority-1` to `authority-8`; a **dry run over the 4,096 reachable subsets and the rule fixtures of 7.5** gives the hand-worked answers |
| `crosses.yaml` | exactly the 12 profiles; three angle ids; the set equals the set of Sun-line pairs the wheel produces over all 69,120 cells; for each profile the design Sun gate is 16 (angle-1) or 15 (angle-2, angle-3) wheel steps before the personality Sun gate; a pair that the table lacks gives `angle_id: null`, never an error (the design Sun is found to 1e-8 degree, so a pair outside the 12 needs a longitude within that distance of a line boundary: about 1 chart in 100 million) |
| `schools.yaml` | `default` exists; each named table exists; every `type` and `authority` table named has the right `kind` |
| hostile input | a reserved key; an oversized table (200,000 values or 60 entries a map); an id that is not `^[a-z][a-z0-9-]{0,39}$`; a missing table; a school naming a missing table; an authority rule naming a missing type id; a type table using `type:` (the circle); a table with no final `when: {}`; a centre that does not exist |

**Checked here, on the YAML exactly as written in this file** (`check_yaml.py`): all seven blocks parse; the wheel is a permutation of 1 to 64; the nine centres hold each gate exactly once (3, 6, 11, 8, 4, 9, 7, 7, 9); the 36 channels are distinct pairs of gates of different centres with 17 distinct centre pairs and the multiplicity of 10, 20, 34 and 57; the four rule tables parse with only known conditions, end with `when: {}` and give exactly `type-1` to `type-5` and `authority-1` to `authority-8`; the 14 rule fixtures of 7.5 give the hand-worked answers when the YAML rules are walked (14 of 14); the 12 profiles equal the pairs that the 69,120 cells produce, with 16 gate steps for `angle-1` and 15 for the others; the schools name existing tables of the right kind; and no word of the tradition for a centre, a type or an authority, and none of the marks of 2.2, occurs in any of the seven blocks.

Per-file `source` notes are in the YAML above; a wrong but valid table cannot be caught by a parser, which is why section 3.5 and `check_tables.py` compare the three tables with a separate text of a repository, and why `crosses.yaml` is checked against arithmetic.

## 7. Golden fixtures (every vector is a test vector or computed, never a published value)
Every fixture below is labelled **computed, not a published value**, except the five vectors of 7.4, which are labelled **a test vector from an MIT test file, not a published value** (provenance unknown). Tolerances: longitudes 1e-5 degree; the design instant to the millisecond between two methods on one backend; a Swiss against an astronomy-engine design instant is not a fixture (they differ by about 18 seconds).

### 7.1 Pure arithmetic: a longitude to a cell, steps written out
Wheel `default` (start 302.0, order of 6.2). Steps use `a = norm360(lon - 302)`, `u = floor(a * 192)`, then divisions by 1080, 180, 30 and 5 (section 4, step 4). Computed with exact fractions (`arith.py`); each is **computed, not a published value**.
| Longitude | a | u | Steps | Result (gate.line.colour.tone.base) |
|---|---|---|---|---|
| 302.0 | 0 | 0 | gate index 0 = gate 41; every remainder 0 | **41.1.1.1.1** (a gate boundary: the gate that starts here) |
| 301.999999 | 359.999999 | 69119 | 69119 = 63 x 1080 + 1079: gate index 63 = gate 60; 1079 = 5 x 180 + 179: line 6; 179 = 5 x 30 + 29: colour 6; 29 = 5 x 5 + 4: tone 6, base 5 | **60.6.6.6.5** (one cell below the start) |
| 307.625 | 5.625 | 1080 | 1080 = 1 x 1080 + 0: gate index 1 = gate 19 | **19.1.1.1.1** (a gate boundary belongs to the later gate) |
| 307.624999 | 5.624999 | 1079 | 1079 = 0 x 1080 + 1079: gate 41; line 6, colour 6, tone 6, base 5 | **41.6.6.6.5** |
| 302.9375 | 0.9375 | 180 | gate 41; 180 = 1 x 180 + 0: line 2 | **41.2.1.1.1** (a line boundary, exact in binary) |
| 302.9374 | 0.9374 | 179 | gate 41; line 1; 179 = 5 x 30 + 29: colour 6, tone 6, base 5 | **41.1.6.6.5** |
| 0.0 (0 degrees Aries) | 58 | 11136 | 11136 = 10 x 1080 + 336: gate index 10 = gate 25; 336 = 1 x 180 + 156: line 2; 156 = 5 x 30 + 6: colour 6; 6 = 1 x 5 + 1: tone 2, base 2 | **25.2.6.2.2** (a base boundary: tested on the integer 11136, not on a decimal) |
| 359.999999 | 57.999999 | 11135 | the same gate; 335 = 1 x 180 + 155: line 2; 155 = 5 x 30 + 5: colour 6; tone 2, base 1 | **25.2.6.2.1** |
| 180.0 (the opposite of 0.0) | 238 | 45696 | 45696 = 42 x 1080 + 336: gate index 42 = gate 46 (index 10 + 32); the remainder is the same | **46.2.6.2.2** (Earth: gate index + 32, same line, colour, tone, base) |
| 257.151206 (the Brussels Sun) | 315.151206 | 60509 | 60509 = 56 x 1080 + 29: gate index 56 = gate 26; 29 = 0 x 180 + 29: line 1; 29 = 0 x 30 + 29: colour 1; 29 = 5 x 5 + 4: tone 6, base 5 | **26.1.1.6.5** |
Exact-boundary cases are tested at gate, line and colour level on decimals that are exact in binary (302.0, 307.625, 302.9375, 302.15625), and at tone and base level on the integer `u` only.

### 7.2 Pure arithmetic: the design Sun, the profile and the cross from the personality Sun's cell
The design Sun is the personality Sun minus 88 degrees = **16,896 bases**; the Earth is plus 34,560. Brussels Sun (u = 60509): design `60509 - 16896 = 43613 = 40 x 1080 + 413`, gate index 40 = gate 47, `413 = 2 x 180 + 53`: line 3 -> **47.3** (colour 2, tone 5, base 4); personality Earth `60509 + 34560 - 69120 = 25949 = 24 x 1080 + 29` -> gate 45, line 1 -> **45.1**; design Earth `43613 + 34560 - 69120 = 9053 = 8 x 1080 + 413` -> gate 22, line 3 -> **22.3**. Profile **1/3**, angle `angle-1`, cross gates **[26, 45, 47, 22]**: 16 steps between gate index 56 and 40 (angle-1). These equal the reference's expected cells (section 7.4). Plus the whole-wheel facts of 3.7: all 69,120 cells give exactly the 12 profiles; 192 (gate, angle) pairs and 128 quadruples; [PYHD]'s 192 cross keys equal the derivation (computed, not a published value).

### 7.3 The design moment (two methods, one identity)
The check is `|Sun(design) - (Sun(birth) - 88)| < 1e-6 degree` with the design instant found by two methods on the same backend: (1) the scan and bisection of `crossings`; (2) a Newton iteration on the Sun's speed from 89.3 days before birth, 12 steps. COMPUTED on the Swiss backend (the bundled data files cover 1800 to 2399; the rows of the years 1000 and 2999 are in Moshier mode):
| Birth (UTC) | Sun at birth | Target | Design instant (UTC) | Days before birth | Error (degrees) |
|---|---|---|---|---|---|
| 1992-12-08T23:35:00Z | 257.151206 | 169.151206 | 1992-09-11T15:51:17.044Z (both methods, same millisecond) | 88.322 | 4.4e-9 |
| 1990-01-03T12:00:00Z | 282.853073 | 194.853073 | 1989-10-08T03:53:01.601Z | 87.338 | 3.9e-9 |
| 1990-07-04T12:00:00Z | 102.259339 | 14.259339 | 1990-04-04T07:09:56.802Z | 91.201 | 4.1e-9 |
| 1990-04-20T12:00:00Z (the target wraps through 0) | 30.144755 | 302.144755 | 1990-01-22T10:36:05.594Z | 88.058 | 3.4e-9 |
| 2000-01-01T12:00:00Z | 280.368919 | 192.368919 | 1999-10-06T01:48:52.492Z | 87.424 | 4.5e-9 |
| 1000-04-30T12:00:00Z (near the lower end of the span) | 39.420825 | 311.420825 | 1000-01-31T06:16:16.971Z | 89.239 | 1.3e-9 |
| 2999-12-31T12:00:00Z (the upper end) | 279.700406 | 191.700406 | 2999-10-04T08:43:30.974Z | 88.136 | 1.3e-9 |
The astronomy-engine backend gives 1992-09-11T15:51:35.367Z for the first row (18 seconds later; error 7e-10 degree); the fallback cannot make a chart anyway (no node), so it is not a fixture. Days before birth over all births of 1990: 86.6 to 92.0.

### 7.4 Five test vectors from an MIT test file (`adamblvck/free-human-design`, `test/fixtures` and `test/reference-charts.test.js`), **not published values**
The file says the charts were "captured from a production bodygraph calculator (Swiss Ephemeris based)"; the calculator and the people are not named. Birth data are given as a zone and a local time; no coordinates are needed (our provider reads none). The expected cells are gate.line, in the order sun, earth, moon, north node, south node, mercury, venus, mars, jupiter, saturn, uranus, neptune, pluto (13 at birth: P; 13 at the design moment: D). The offset is the IANA offset of the zone on that date (Node `Intl`).
| # | Zone and local time | UTC instant | Expected P | Expected D | Start 302.0 | Start 302.0417 |
|---|---|---|---|---|---|---|
| 1 | Europe/Brussels 1992-12-09 00:35 | 1992-12-08T23:35Z | 26.1 45.1 20.5 26.5 45.5 14.3 60.5 56.1 48.2 13.1 54.2 54.3 43.6 | 47.3 22.3 63.4 11.5 12.5 64.5 48.5 15.2 6.2 19.6 38.5 54.2 43.2 | 26 of 26 | 25 of 26 (P mercury 14.2) |
| 2 | America/Chicago 1969-03-11 03:00 | 1969-03-11T09:00Z | 22.4 47.4 26.5 25.3 46.3 30.4 42.6 9.1 46.5 42.4 46.5 14.5 6.2 | 26.6 45.6 48.2 17.3 18.3 11.5 41.4 32.1 18.1 51.4 46.6 14.3 6.3 | 26 of 26 | 26 of 26 |
| 3 | America/Los_Angeles 1960-09-12 07:35 | 1960-09-12T14:35Z | 47.3 22.3 35.6 64.5 63.5 46.3 48.3 12.3 11.3 38.3 4.5 28.6 40.1 | 45.6 26.6 19.1 47.3 22.3 53.1 45.3 42.4 10.2 54.2 7.6 28.5 59.4 | 26 of 26 | 26 of 26 |
| 4 | America/Boise 1974-08-02 12:00 | 1974-08-02T18:00Z | 33.3 19.3 41.4 26.2 45.2 62.5 53.1 59.4 63.6 39.4 32.4 9.2 18.1 | 24.5 44.5 46.1 26.4 45.4 24.3 36.6 52.4 63.1 15.4 32.5 9.4 18.1 | 26 of 26 | 24 of 26 (D moon 6.6, P venus 39.6) |
| 5 | Europe/Warsaw 1970-06-04 04:00 | 1970-06-04T03:00Z | 35.2 5.2 35.3 37.1 40.1 23.1 39.6 15.4 50.1 2.4 18.1 14.5 6.3 | 63.4 64.4 49.4 63.1 64.1 55.1 36.3 3.4 28.4 27.4 18.5 34.1 6.4 | 26 of 26 | 26 of 26 |
Total **130 of 130** with start 302.0 and **127 of 130** with 302.0417, on our backend, the true node. Corrections to H2: (a) H2 says the reference used UTC-7 for Boise 1974; **the expected values match the IANA offset UTC-6** (26 of 26), and at UTC-7 they match 24 of 26; the one-line divergences that [ADAM]'s test file records for Boise are [ADAM]'s own engine, not a time zone; (b) H2's "38 of 38" counted Brussels with Chiron and further points in [ADAM]'s own raw longitudes, not the 26 cells of our own computation counted here. Provenance label for the tests: "a test vector from an MIT test file, not a published value". Contract 5.9 asks that an independent cross-check be captured once in the status file and not run in CI; the Brussels vector (row 1) is the one golden fixture proposed for the tests, and rows 2 to 5 are captured here (the build may add them, since our backend reproduces them). A test uses the UTC instants of the table, never a zone and a local time, so no engine's time-zone database is read (P3). The expected cells are the oracle for the activations only; for Brussels the reference's design instant is about 17 seconds earlier than ours (its Sun arc is 88.00019 degrees); the other four charts give no raw longitudes to compare. No cell of the 130 differs for this reason at the chosen start.

### 7.5 Rules on a set of gates (hand-worked; the computed result is equal)
Each row gives the active gates, the defined channels, the centres, the number of areas and the answers. Worked by hand from the tables of section 6 and **computed equal** (`rulefix.ts`). Each is **computed, not a published value**.
| # | Active gates | Channels defined | Centres defined | Areas | `type-default` / `type-narrow` | `authority-by-type` / `authority-by-channel` |
|---|---|---|---|---|---|---|
| R1 | 20, 34 | 20-34 | centre-3, centre-6 | 1 | **type-3 / type-2** (the school edge) | authority-2 / authority-2 |
| R2 | 1, 8, 25, 51 | 1-8, 25-51 | centre-4, centre-3, centre-5 | 1 | type-4 / type-4 | **authority-4 / authority-5** (the edge: `centre-5` reaches `centre-3` through `centre-4`, so type-4; the channel 21-45 is not defined) |
| R3 | none | none | none | **0** | type-1 / type-1 | authority-8 / authority-8 |
| R4 | 4, 63, 27, 50 | 4-63, 27-50 | centre-2, centre-1, centre-6, centre-8 | **2** | type-2 / type-2 | authority-2 / authority-2 |
| R5 | 10, 20, 34, 57 | 10-20, 10-34, 10-57, 20-34, 20-57, 34-57 | centre-4, centre-3, centre-6, centre-8 | 1 | type-3 / type-2 | authority-2 / authority-2 |
| R6 | all 64 | all 36 | `centre-1` to `centre-9` | 1 | type-3 / type-3 | authority-1 / authority-1 |
| R7 | 6, 11, 12, 13, 14, 15, 19, 20, 22, 26, 38, 43, 45, 47, 48, 54, 56, 60, 63, 64 (the Brussels union, 7.6) | 11-56, 12-22, 47-64 | centre-2, centre-3, centre-7, centre-1 | 1 | type-4 / type-4 | authority-1 / authority-1 |
| R8 | 21, 45 | 21-45 | centre-5, centre-3 | 1 | type-4 / type-4 | authority-4 / authority-4 |
| R9 | 25, 51 | 25-51 | centre-4, centre-5 | 1 | type-5 / type-5 | authority-5 / authority-5 |
| R10 | 1, 8 | 1-8 | centre-4, centre-3 | 1 | type-5 / type-5 | authority-6 / authority-6 |
| R11 | 47, 64 | 47-64 | centre-2, centre-1 | 1 | type-5 / type-5 | authority-7 / authority-7 |
| R12 | 4, 63, 27, 50, 21, 45 | 4-63, 21-45, 27-50 | centre-2, centre-1, centre-5, centre-3, centre-6, centre-8 | **3** | type-3 / type-3 | authority-2 / authority-2 |
| R13 | 4, 63, 27, 50, 21, 45, 19, 49 | 4-63, 19-49, 21-45, 27-50 | 8 centres (all but `centre-4`) | **4** | type-3 / type-3 | authority-1 / authority-1 |
| R14 | 26, 44 | 26-44 | centre-5, centre-8 | 1 | type-5 / type-5 | authority-3 / authority-3 |
Steps for R1: both gates are active; gate 20 is in `centre-3` and gate 34 in `centre-6`, so the channel 20-34 is defined, and so are those two centres, in one area. `centre-6` is defined and `centre-3` is linked to `centre-6`, which `type-default` lists in `to`, so rule 2 holds: type-3. `type-narrow` does not list `centre-6` in `to`, no other centre is defined, rule 2 fails, `centre-6` is defined, rule 3 gives type-2. For R2: 25-51 joins `centre-4` and `centre-5`, 1-8 joins `centre-4` and `centre-3`: one area; `centre-6` is undefined and `centre-5` (a motor) is linked to `centre-3` through `centre-4`, so type-4; `centre-7`, `centre-6` and `centre-8` are undefined, `centre-5` is defined and the type is type-4, so by type: authority-4; by channel, 21-45 is not defined and 25-51 is, so authority-5.

### 7.6 The Brussels chart, every derived item (computed from the 26 cells above; the cells equal the reference's)
Personality gates (13): 26, 45, 20, 26, 45, 14, 60, 56, 48, 13, 54, 54, 43. Design gates: 47, 22, 63, 11, 12, 64, 48, 15, 6, 19, 38, 54, 43. Union: 6, 11, 12, 13, 14, 15, 19, 20, 22, 26, 38, 43, 45, 47, 48, 54, 56, 60, 63, 64. Channels with both gates in the union: **11-56, 12-22, 47-64** (no other pair of the 36 has both ends in it). Centres: `centre-2` and `centre-3` (11-56); `centre-3` and `centre-7` (12-22); `centre-2` and `centre-1` (47-64): **`centre-1`, `centre-2`, `centre-3`, `centre-7`**; the three channels share `centre-2` and `centre-3`, so **one area** (`definition-1`). `centre-6` is undefined; `centre-3` is joined directly to `centre-7`, a motor: **type-4**. `centre-7` is defined: **authority-1**. Profile **1/3**, **angle-1**, cross gates **[26, 45, 47, 22]**. Design instant 1992-09-11T15:51:17.044Z. Both schools of 7.5 agree on this chart. Computed, not a published value.

### 7.7 What the provider tests also pin (counts, not fixtures)
The 64 gates once each across the centres; 36 channels; the wheel is a permutation; all 26 cells of a chart have gate in 1 to 64, line, colour and tone in 1 to 6, base in 1 to 5; Earth = Sun + 180 and South = North + 180 in the payload; the same inputs give a byte-identical payload and Markdown; `cacheKey` changes with `node`, `school`, `enabled`, the pack hash and the backend.

## 8. Applicability, the switch, the registration, the build notes
### 8.1 Applicability and the typed states
- `requires: ['birth']`; `CHART_NEEDS['human-design'] = { time: 'time', gender: false, place: 'none' }` (`providers/chart.ts:109`). The time is needed: the design moment and the Moon depend on it. `requireBirth` gives `BIRTH_REQUIRED` for no birth and **`BIRTH_TIME_UNKNOWN` for a date-only or unknown time**; `approximate` is computed and flagged (`approximate_time`), as Western does. No gender (`GENDER_*` never). No place (`LONGITUDE_REQUIRED` never; the place is not read, so there is no place gate).
- **Codes, existing only** (checked in `ChartErrorCode`, `chart.ts:20-34`): `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `DATE_OUT_OF_RANGE` (the birth or the design moment outside the years 1000 to 3000: a birth before about 30 March 1000 gives a design moment before 1000), `OPTION_INVALID` (`node`), `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID` (a bad pack), `EPHEMERIS_UNAVAILABLE` (the backend has no lunar node, which is the astronomy-engine fallback; or a body failed). No new code and no new `ChartReason`. Each has a typed-state test with the exact `code` and `reason`.
- A chart that cannot be computed is a typed state, never a guess.

### 8.2 The switch and the settings (contract 5.3; ADR-0119 decision 1 and 9, ADR-0120 decision 7)
Group `charts.human_design` `{ enabled?: boolean | null, node?: 'true' | 'mean', school?: string }`; unset is **off**; `explicitChartKeys`, `mergeCharts`, `chartsView` and the web `ChartsForm.svelte` derive their lists from the one constant that MM.3a built (`CHART_SETTING_GROUPS`). Only `school` is checked against the pack at save (`CHART_SCHOOL_UNKNOWN`); `node` is a closed enum the request schema refuses. While off: no state, no tab, no snapshot read, no bundle text, no variable, no MCP output, no export, no `derived_charts` in the mirror (a stored snapshot is filtered at read, ADR-0119). The prompt prefix is `human_design` (underscores are accepted: `template.ts` `SEGMENT`).

### 8.3 Payload (keys in this order; the proposal that R-6 words)
`design_instant` (the design moment, UTC, to the millisecond), `birth` (13 rows `{ body, gate, line, colour, tone, base }` in the order sun, earth, moon, north_node, south_node, mercury, venus, mars, jupiter, saturn, uranus, neptune, pluto), `design` (the same 13), `centres` (the ids of the defined centres, `centre-1` to `centre-9`, in pack order), `channels` (the defined channels as `a-b`, in pack order), `type_id`, `authority_id`, `profile`, `definition_id`, `cross` (`{ angle_id, gates: [four numbers] }`), `library` (`{ name, version }` of the backend, as Western records it), `options` (`node`, `school`, and the pack choice), `pack` (`{ id@version, hash, school }`). A seventh key `labels` after `pack` is expected again for names a render needs (ADR-0119 decision 4); with no `names.yaml` it holds nothing, so R-6 does not name it.
**Departures from the contract's wording (6.5), listed in section 10:** `cross_id` becomes `cross`, because a cross needs no id table; `definition_id` is `definition-<areas>`; the first set of cells is `birth`, not the tradition's word for it (the render already says "At birth").

### 8.4 Egress (contract 5.5)
No part depends on the birth place, so **every part is birth data and passes `chartsMayLeave`** (profile `none`; or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`) at the bundle `charts` section, the prompt variables, the copy on the entity page, the file export and MCP `get_entity_chart`; there is **no place gate**. The payload gives back more than a date: the Moon's base cell is about 34 seconds, so it fixes the birth instant to about half a minute (3.1); Western's positions already do the same to about a minute, so this is no new class of leak, but the render should not be added to any ungated list (the bundle's `texts(charts, ['lunar','moon'])` list stays as it is). Gate matrix test: five sites by each profile (as ADR-0120 does). A copy writes an `ExportRecord` with `chart_ref: { kind: 'entity_chart', providers: ['human-design'] }` and no `view`.

### 8.5 Build notes and traps found
- **Redaction trap (found here, the Long Count lesson of ADR-0119):** the redactor's phone pattern (`redaction/patterns.ts:14`, 8 to 15 digits with up to two separators) turns `26.1.1.6.5 45.1.1.6.5` and `11-56 12-22 47-64` (a space between) into `[phone]`; it leaves `| 26.1.1.6.5 | 45.1.1.6.5 |`, `11-56, 12-22, 47-64` and `26 / 45 / 47 / 22` alone (run here). So the render puts each activation in its own table cell or line and separates lists by commas, and a test renders under `pseudonymize` with `keep_birth_data` and expects no `[phone]`.
- **The astronomy-engine fallback** cannot make this chart; the tab says so with the existing `ephemeris_unavailable` reason and a Human Design sentence (as Hebrew has its own).
- **Registration:** `human-design` goes in `CHART_PROVIDER_IDS` after `hebrew`; then every list of contract 5.2 and of ADR-0119/0120 (core registry, `CHART_NEEDS`, settings, pack parser and `check-other.ts`/`context.ts`, `BUILTIN_PACK_ID`; server `CHART_VARIABLES` and `VARIABLE_GROUP` with the group `human_design`, `chartText`, `chart-options.ts`, `chart-packs.ts`, `chart-choices.ts`, the bundle, MCP, mirror; web `HumanDesignChart.svelte`, `payload.ts`, `CHART_TAB`, `language.ts`, `fixes.ts`, `EXPORT_KINDS['human-design'] = []`, the Charts form row, the Composer variables). The registration guards of MM.0 fail until each is done. Tests that gain a row by design: `snapshot.test.ts` (provider ids), `packs.test.ts` (pack folders 26 to 27), `enabled-charts.test.ts`, `export.test.ts`; none changes an expected value.
- **The design-moment finder:** reuse `crossings` (or lift it); the Sun never turns, so one crossing; `body()` returns `speed` in degrees a day on both backends.
- **No picture:** a tab of tables (`StackedRows`, `PositionsTable`, `CountsTable`), copy as text, no print view, no bodygraph picture (not built; and the word is a Jovian mark).
- **Docker:** a new built-in pack folder: rebuild the image on OrbStack, boot it read-only, run the chart smokes and a new `docker-human-design-smoke.mjs` (Brussels: design instant, 26 cells, type-4, authority-1).

## 9. The wording (P2)
**What the render shows** (ids and numbers; no name, no sentence about a meaning): a heading with the system and the version; one line "Design moment: <UTC instant> (the Sun 88 degrees behind its birth longitude)"; two tables, "At birth" and "At the design moment", each with a row per body (`Sun`, `Earth`, `Moon`, `North Node`, `South Node`, `Mercury` to `Pluto`) and a cell `gate.line.colour.tone.base` (for example `26.1.1.6.5`); "Defined centres: centre-1, centre-2, centre-3, centre-7"; "Defined channels: 11-56, 12-22, 47-64"; "Type: type-4"; "Authority: authority-1"; "Profile: 1/3"; "Areas: 1" (the definition); "Angle and gates: angle-1, 26 / 45 | 47 / 22"; for an `approximate` time the existing line that says the hour-dependent parts may be wrong; and the footer, exactly `Computed by human-design v1. This is a calculation, not an interpretation.` The ids are shown as written until names are confirmed (question 1).
**Strings the product refuses to carry, in this version and any later one:** strategy, signature, not-self theme, keynotes, any description or meaning of a gate, line, channel, centre, type, authority, profile, angle or cross, "Rave", "bodygraph" (a Jovian mark), "incarnation" (a claimed work), and any score, verdict or advice.
**Strings that need a native reader** (to be added to `docs/WORDING-REVIEW.md` as "MM.6" when built; that file is not edited here):
| String (en) | Where | Concern |
|---|---|---|
| "Human Design" (tab and settings label); candidate zh 人类图 (the title of the zh Wikipedia article, read by H3) | tab, Settings, copy | the system's name used as a plain label (question 3); a native reader decides the zh term |
| "Design moment", "At birth", "At the design moment" | render headings, tab | plain words; zh headings for the two moments |
| "Defined centres", "Defined channels", "Type", "Authority", "Profile", "Areas", "Angle and gates" | render headings, tab | zh words for centre, channel, type, authority and profile that do not import the tradition's vocabulary before question 1 is settled; the ids themselves stay untranslated |
| Body names Sun to Pluto, North Node, South Node | tables | reuse the Western catalog's zh names (check they exist for the nodes) |
| School names "Common", "Type: the narrower link rule", "Authority: by channel" | Settings | zh renderings; no centre word is in a school name |
| The fix texts: "Add a time of birth: the design moment needs it" (`birth_time_unknown`); an `ephemeris_unavailable` sentence for this tab (the Swiss ephemeris is needed for the lunar nodes); "No place is read" is not shown | Settings, tab | zh |
| The settings hint "While it is off, nothing changes" and the node option labels "True node" and "Mean node" | Charts form | reuse the Western strings where equal |

## 10. Contract corrections (proposed text; the contract is an agent-owned file and is not edited here)
`docs/handoffs/mm-contracts.md` section 6.5:
- **Pack line.** Old: "`centres.yaml`, `channels.yaml` (36), `rules.yaml` (an **ordered list the code walks** for type, authority, profile and definition, so a school can reorder or replace it; the code only chooses between rules it has, 12.8), `crosses.yaml`, `schools.yaml`." New: "`centres.yaml`, `channels.yaml` (36), `rules.yaml` (**ordered rule tables the code walks** for type and authority, each a list of rules over a closed set of conditions, so a school can reorder or replace it; the code only chooses between rules it has, 12.8; the profile is the pair of Sun lines and the definition is the number of areas, 0 to 4, neither needs a rule table), `crosses.yaml` (the 12 profiles and their angle; the cross itself is the angle and four gate numbers and needs no table), `schools.yaml`."
- **Output line.** Old: "`type_id`, `authority_id`, `profile`, `definition_id`, `cross_id`, the design instant." New: "`type_id`, `authority_id`, `profile`, `definition_id` (`definition-<areas>`), `cross` (`{ angle_id, gates }`: four gate numbers, no id table), the design instant."
- **Applicability line.** Old: "`requires: ['birth']`, time `'time'` (`BIRTH_TIME_UNKNOWN` for a date-only birth: the design moment needs the time; an `approximate` time is computed and flagged as the other charts do), gender no, place none." New: "The same, ending: gender no, place none. It needs the Swiss backend (the lunar nodes are two of the 13 bodies): on the astronomy-engine fallback the chart is `EPHEMERIS_UNAVAILABLE`, never a chart without the nodes."
- **Design moment.** Old: "Find it by bisection over `EphemerisBackend.body` (plan 6.6 probed that two methods agree; **its correctness against published charts is not verified**: it is a fixture of the evidence step)." New: "Find it by root finding over `EphemerisBackend.body`, the same helper as `crossings` in `western-timing.ts`; two methods agree to the millisecond (`mm-6-status.md` 7.3); against five test vectors of unknown provenance the whole chain matches 130 of 130 cells (7.4); no published value was found."
`docs/ideas/more-methods.md` plan 6.6 was not read by this step and no correction to it is proposed. (The "88 to 91 days" that H2 quotes is in the collector brief, not in the contract or the plan; the computed range is 86.6 to 92.0, section 3.4.)

## 11. Owner questions (each with a recommended answer)
1. **LICENCE STOP (contract 2.3): what the built-in pack and the UI may carry.** Facts: Jovian claims the exclusive copyright and trademarks of the whole system; two registrations of a word mark disclaim "Human Design" apart from the mark; its own marks "Rave BodyGraph" and "Rave Mandala" are claimed registered by its notice (not checked); the Florence order is second-hand; no ruling about names; the open-source tables have untraced origins. Choices: **(a)** ids and numbers only; names in an optional `names.yaml` that stays out of the built-in pack and out of the repository until you confirm in writing; no strategy, signature, not-self or keynote text, ever; **(b)** ship the names of gates, channels, centres, types and authorities in the built-in pack as facts, at your risk; **(c)** names only in a pack that the person installs. **Recommended: (a).** It is the contract's default and what R-6 words. A "yes" to (b) or (c) needs its own evidence step (a neutral published source for the names) and a round.
2. **Which ids.** **(a)** neutral numbered ids for everything: types (`type-1` to `type-5`), authorities (`authority-1` to `authority-8`), angles (`angle-1` to `angle-3`), definitions (`definition-0` to `definition-4`) and **the nine centres (`centre-1` to `centre-9`)**, numbers for gates, `a-b` for channels (contract 6.5 lists centres among the names); **(b)** as (a) but plain anatomical or chakra words for the centres (`head`, `ajna`, `throat`, `g`, `heart`, `sacral`, `solar-plexus`, `spleen`, `root`): easier to read, a mechanical rename of the draft, and the words are in general use outside the tradition; **(c)** the plain words for everything (`manifesting-generator`: a name in effect). **Recommended: (a)**, the contract's default while the licence stop is open. The review tables of 2.4 give the mapping from id to word for the owner and for a native reader.
3. **The label "Human Design"** for the tab, the id `human-design` and the Settings row (the SPEC row of milestone MM already says "Human Design facts"). **(a)** keep it as a plain description of what is computed, with a non-affiliation line in `ATTRIBUTION.md` ("not affiliated with or endorsed by Jovian Archive"), no logo, and never the marks listed in 2.2; **(b)** a neutral label such as "Wheel of 64 gates". **Recommended: (a).**
4. **The wheel start.** **(a)** 302.0 only, the evidence of 3.2; **(b)** also ship 302.0417 as a school. **Recommended: (a).** 130 of 130 cells against 127 of 130; it changes the type in 1.3 percent of charts and a gate in 14.6; a pack author can add a row.
5. **The type edge: does a link from the Sacral to the Throat make `type-3`?** **THE MAIN 2.3 STOP.** One code source and a search snippet say yes; one code source says no; no published text was read; it changes the type of 11.2 percent of charts. **(a)** `default` counts it, `type-narrow` is a school; **(b)** the reverse default; **(c)** ship one rule only. **Recommended: (a)**, with the reason that [PYHD]'s rule is stated narrowly in its docstring and has two other defects in the same function (section 3.6), not that a published convention was found.
6. **The Heart's authority (`authority-4` or `authority-5`) and the order Spleen before Heart.** Two rules, 0.19 percent of charts differ; one article puts the Heart above the Spleen (summary only). **(a)** `default` by type, `authority-by-channel` a school; **(b)** the reverse default; **(c)** one rule only. **Recommended: (a)**, Spleen first.
7. **Motor linked to the Throat: any number of centres in between, or direct only.** Both code sources use any number; one search snippet says direct only. **Recommended: any number; no school.**
8. **Simple or wide split, and the Projector sub-labels:** built or not. **Recommended: not built.** One source only, with defects; `definition` is the number of areas, 0 to 4.
9. **The cross:** four gate numbers plus an angle id, computed by arithmetic, no table, no name (192 pairs = 64 x 3; 128 distinct quadruples; the one source's 192 keys equal the arithmetic). `crosses.yaml` becomes the 12-row profile table, and the contract's `cross_id` becomes `cross` (section 10). **Recommended: yes.**
10. **The node.** `true` default (both code sources and their documentation), `mean` an option as the contract says. **Recommended: yes.**
11. **The backend.** The chart needs the Swiss backend (the astronomy-engine fallback has no lunar node); on the fallback it is `EPHEMERIS_UNAVAILABLE`, no partial chart, no new code. **Recommended: yes.**
12. **Supported dates.** The years 1000 to 3000, as Western, for the birth and the design moment (so a birth in the first quarter of 1000 is `DATE_OUT_OF_RANGE`). **Recommended: yes.**
13. **The pack licence.** `CC0-1.0`, as `western-astrology` (numbers, structure, no text, no name). **Recommended: yes**, with the non-affiliation line (question 3). Whether a fixed arrangement of facts and hexagram numbers is protectable is not settled by anything read (2.2).
14. **A glossary, an (i) button and a Background for this tab.** They need names or meanings, which question 1 withholds. **Recommended: none in this slice**; a Background on the arithmetic only (the wheel, the 88 degrees) may follow if you ask.
15. **Round R-6 itself** (E3 the new SPEC section 12.12, E4 the 12.8 pack-files bullet). The text is drafted on the recommended answers of 1 to 14. **Authorisation sentence:** "Round R-6 of docs/handoffs/mm-spec-proposal.md: E3, E4, applied exactly as drafted." Do not build before it.

## 12. What was not verified
- **No neutral published source** for the wheel order, the centre of each gate, the 36 channels, the profile table or the type and authority rules: only three open-source repositories that agree and a few articles (some summary only). [PYHD]'s docstrings cite page numbers of a print book that was not read. The author's own text (Ra Uru Hu's books) was not read, and the Jovian introduction only through a fetch tool for its first 100,000 characters.
- The licence facts of 2.1 are as H1 read them on 2026-11-26; the TSDR pages for three marks now answer 403 and were not re-read; the registers outside the USPTO (EUIPO, WIPO, UK, Australia, Singapore) were not searched; the Florence order has no primary text; the Berne text and Singapore law were not checked; no lawyer was asked.
- The "common convention" of the type edge and the Heart's authority: no read source states it (section 3.6).
- The Boise cell timing: the reference's time-zone handling is inferred from which offset matches (7.4).
- Accuracy outside 1800 to 2399 (Moshier mode: planets to about 1 arcsecond, a base is 18.75 arcseconds, so a base cell near a boundary may differ between ephemerides) and at the ends of the span; the true node of the Swiss backend against the reference's differs by 0.45 arcsecond at one instant.
- Whether the five vectors' calculator uses 302.0 exactly: they allow any start in about 301.9999 to 302.0091 (3.2).
- The sample statistics (3.2, 3.6, section 5) are over one grid of 11,875 births from 1930 to 2005 on one backend.
- Not run: any test of the repository, `corepack pnpm check`, Docker, a browser. Nothing is built. The glossary, the guide and WORDING-REVIEW entries are not written.
- Not read, by the brief: any commercial astrology SDK or its documentation.

## 13. Licence notes and attribution strings (for `ATTRIBUTION.md` and `docs/ATTRIBUTION-deps.md` when built; not applicable until the owner answers question 1)
| Source | Licence | Used for |
|---|---|---|
| ppo/pyhd (MIT, (c) 2025-present Pascal Polleunus) | MIT | numbers checked as text (wheel index, centre of each gate, 36 channel pairs, the 192 cross keys' gate numbers); the order of tests of the type and authority; nothing copied |
| adamblvck/free-human-design (MIT, (c) 2026 Adam Blvck / Blvck Studios) | MIT | the wheel array, the 64 gate-to-centre rows, the five test vectors' expected cells (numbers) |
| CReizner/SharpAstrology.HumanDesign (MIT, (c) 2023 Christian Reizner) | MIT | the order of tests of the type and authority; the profile-to-angle table; nothing copied |
| MicFell/human_design_engine (GPL-3.0) | GPL-3.0 | numbers only (the 36 channel pairs, a derived gate map); no code, no text; **if the owner prefers, drop it from the evidence** |
| jdempcy/hdkit (MIT) | MIT | not used (its table has conversion errors) |
| Swiss Ephemeris (`sweph` 2.10.3-8) and the bundled data files | AGPL option (`docs/LICENSING.md`) | the computed fixtures |
| English Wikipedia (Human Design; King Wen sequence) | CC BY-SA 4.0 | pointers only; no text in the pack |
**Draft attribution line for the pack's `ATTRIBUTION.md`:** "The order of the 64 gates on the zodiac wheel, the centre of each gate, the 36 channels and the order of the rules were written from tables on which three open-source calculators agree (ppo/pyhd and adamblvck/free-human-design, MIT; CReizner/SharpAstrology.HumanDesign, MIT; numbers only, no code or text copied). The numbers 1 to 64 are the numbers of the hexagrams of the King Wen sequence. The pack holds numbers and neutral ids only. Seshatlas is not affiliated with or endorsed by Jovian Archive or any other party that claims rights in the Human Design System."

## 14. Build (2026-11-26)
Decisions and deviations: `docs/adr/0125-mm6-human-design.md`. SPEC 12.12 and 12.8 (R-6, applied 2026-11-26, logged in `spec-edit-log.md`) are the text built to. The owner answered the licence stop as ids and numbers only, and the rest as recommended.

### What exists
| Area | Where |
|---|---|
| Core | `packages/core/src/providers/{human-design.ts, human-design-render.ts, chart-data-human-design.ts, human-design-test-util.ts}`; registration in `registry.ts`, `chart.ts` (`CHART_NEEDS`), `api/views/context.ts` (`CHART_PROVIDER_IDS`, `SWITCH_GROUP`), `packs/check-other.ts`, `packs/context.ts`, `methods/pack-choice.ts`; settings group `human_design` in `domain/settings.ts` |
| Pack | `packages/packs/methods/human-design-default/` (method, wheel, centres, channels, rules, crosses, schools, `ATTRIBUTION.md`; no `names.yaml`); `packages/packs/human-design-pack.test.ts` (46 tests) |
| Server | `context/{chart-options,chart-packs,charts}.ts`, `packs/chart-choices.ts`; tests `human-design-{vectors,switch,states,gate}.test.ts`, `registration.test.ts`, the cross-user recipe |
| Web | `charts/HumanDesignChart.svelte`, `payload.ts`, `fixes.ts`, `language.ts`, `copy.ts`, `export.ts`, `print.ts`, `ChartCard.svelte`, `ChartView.svelte`, `settings/ChartsForm.svelte`, the Composer variable, en and zh-CN strings (zh-TW generated) |
| E2E and Docker | `e2e/tests/mm-human-design.spec.ts` (9 tests), `scripts/docker-human-design-smoke.mjs`; stale counts in `m61-a11y.spec.ts` (Charts groups 7 to 8, packs 11 to 12) and `m61-chart-packs.spec.ts` |

### Proof
- The five test vectors of 7.4 (130 cells) and the seven design instants of 7.3 match on the Swiss backend (core writer's scratchpad run, then pinned in `human-design-vectors.test.ts`); the Brussels items match 7.6.
- Areas: packages (core, packs) 1,602 tests; server area 2,237; web area 1,009; all with `tsc`, Biome, `pnpm guard`, `check-user-scope` and `schemas:check` green.
- e2e: `mm-human-design.spec.ts` 18 of 18 (`--repeat-each=2`); with `m61-a11y` and `m61-chart-packs`, 33 passed and 4 skipped (the skips are existing).
- Docker (OrbStack): image `seshatlas:mm6` holds the pack folder and boots read-only; `docker-human-design-smoke.mjs` OK (design instant, 26 cells, `type-4`, `authority-1`, `1/3`, `definition-1`, angle-1 with the four gates, `BIRTH_TIME_UNKNOWN`, `node` and `school`, an unknown school refused 422 `CHART_SCHOOL_UNKNOWN`, the first payload back byte for byte after clearing); the western-blocks, western-timing, hebrew, chart-style, guide and mesoamerican smokes pass on the same image.
- `corepack pnpm check` ran once on the final tree while e2e and the Docker build loaded the machine: it took 78 minutes and ended with 42 failures in 8 files (auth, people, oauth, rectify, `errors.test.ts` and the Human Design Composer test), with vitest workers failing to start. **The same 8 files, run again alone, pass (250 tests).** A clean run on a quiet machine is still the owner's step before a merge.

### Not run or not done
Firefox, WebKit, a real phone and a screen reader; the whole Chromium suite after MM.6 (only the neighbour specs); the `NO_SWISS` (`EPHEMERIS_UNAVAILABLE`) path in e2e (unit and server tests cover it); a glossary, names and a picture (by decision). The zh strings and the candidate label 人类图 are for a native reader (`docs/WORDING-REVIEW.md`, "MM.6 Human Design").

### Found, left alone
Under `pseudonymize` with `keep_birth_data` the redactor already turns other providers' instants into `[phone]` (for example `Born: [phone]:35 (+01:00)`). Not caused by MM.6; recorded in ADR-0125 for the owner.

