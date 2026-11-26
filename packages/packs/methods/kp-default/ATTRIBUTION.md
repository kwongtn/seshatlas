# Attribution: KP (Krishnamurti Paddhati) chart-data pack

Pack `kp-default`, version 1.0.0, licence `CC0-1.0`. Data only: the arithmetic (the sidereal longitude, the cutting of a longitude into a sign and a nakshatra, the lookup of a
longitude in the 249-part table, the division of a sub part into its nine sub-sub parts, the rounding rule of a boundary) is in `@seshatlas/core`; the tables are the pack's.
These are **names and numbers only**; nothing says what a lord, a cusp, a body or a part of the table means for a person, and no gloss of any name is stored.

The figures of this pack are facts. The order of the nine lords and the years 7, 20, 6, 10, 7, 18, 16, 19 and 17 (120 in all) are given in Brihat Parashara Hora Shastra (chapter 46)
and in the open-source calculators PyJHora, dashaflow, jyotishganit and jyotishyamitra, which were read as text; the same proportions divide a nakshatra into nine sub parts and each of
those into nine sub-sub parts. The 249 rows of `table.yaml` were derived here by arithmetic in whole arcseconds (a nakshatra is 48,000 arcseconds, a Vimshottari year 400, a sign
108,000), cut at the six sign boundaries that fall inside a sub part, and checked against the proportions row by row by a test; the sub-sub boundaries are whole numbers in thirds of an
arcsecond. An open table of the same division (VedicAstro, `KP_SL_Divisions.csv`) was compared by its numbers only and differs at four boundaries, each of which the arithmetic settles
(rows 75 and 76, 171 and 172, 201 and 202, 212 and 213); it is not copied. No book of K. S. Krishnamurti was read and nothing of the KP Reader volumes is copied. The sign lords are the
classical lordships; the nakshatra names are common Latin letters. The pack holds names and numbers only: nothing says what a lord, a cusp or a point means.

All files are hand-written; none is generated. The evidence step is `docs/handoffs/mm-5c-status.md` (sections 3, 6, 7 and 13). A test (`packages/packs/kp-pack.test.ts`) checks every
table: the twelve signs in order and equal to the Vedic pack's, the 27 nakshatras equal to the Vedic pack's, the ring of nine lords equal to the Vimshottari ring and totalling 120,
and the 249 rows **re-derived from the pack's own ring** field for field (243 sub parts and six sign-boundary cuts, contiguous from 0 to 1,296,000 arcseconds), the span law, the totals
of each lord, the sub-sub boundaries, the lookup rule at all 2,194 distinct boundaries, and that no name carries a label of value.

- `signs.yaml`: the twelve sidereal signs in order from 0 degrees (Latin spellings of the Sanskrit names, the same as the Vedic pack) with the classical lord of each.
- `nakshatras.yaml`: the 27 nakshatra names in order, each 13 degrees 20 minutes from 0 degrees (the same list as the Vedic pack).
- `proportions.yaml`: the nine lords in ring order with their years (7, 20, 6, 10, 7, 18, 16, 19, 17; 120 in all) and the first lord of the ring (Ketu for Ashvini).
- `table.yaml`: the 249 parts in arcseconds (`from` inclusive, `to` exclusive, 1,296,000 round the circle), each with its nakshatra number and its sub lord; the six rows that a sign
  boundary cut in two carry `whole`, the stretch of the whole sub part that the sub-sub parts divide. A point exactly on a boundary belongs to the later part. The row number is data
  of the pack and is not shown by the provider.
- `schools.yaml`: the one school `default`, naming the table `default`. No source read gives a second table, so none is invented.

## Sources

| Source | Terms | Used for |
|---|---|---|
| Brihat Parashara Hora Shastra, English editions (R. Santhanam, 1984; an unnamed translator) | in copyright / rights unknown | the order and years of the nine lords, the sign order and names, read as facts through `docs/handoffs/mm-5a-status.md`; no sentence copied |
| Sewell and Dikshit, The Indian Calendar (1896) | public domain by age | the width of a nakshatra |
| Swiss Ephemeris documentation and library (`sweph` 2.10.3-8) | AGPL option (`docs/LICENSING.md`) | the Krishnamurti ayanamsa mode and the computed fixtures of the tests, not the pack |
| VedicAstro (diliprk) | MIT claimed in `setup.py`, no LICENSE file in the tree | its table `KP_SL_Divisions.csv` and two notebooks compared as numbers (four boundaries of the table are wrong by arithmetic); nothing copied, nothing run |
| PyJHora | AGPL-3.0-or-later | the KP settings and the equal-split number read as text; the order and years of the nine lords compared; no code copied |
| dashaflow, jyotishganit, jyotishyamitra | MIT | the order and years of the nine lords compared as text; no KP code in jyotishganit |
| flatlib (the fork VedicAstro installs) | MIT | the mapping of the Swiss ayanamsa modes read as text |
| K. S. Krishnamurti, the KP Reader volumes | copyright (assumed) | not read; nothing used |

**What the sources do and do not settle.** The order and the years of the nine lords have a primary text (Brihat Parashara Hora Shastra chapter 46) and four agreeing calculators. The
division of a nakshatra into nine sub parts that start from the nakshatra's own lord is the same in every source read that shows a sub lord, and the rule that a point on a boundary
belongs to the later part is the same in all of them. **No KP primary text was read** (the books are treated as copyrighted and were not accessible): the choice of the Krishnamurti
ayanamsa, the Placidus houses and the node rests on code, notebooks and search snippets, and is the owner's decision (`docs/handoffs/mm-5c-status.md`, owner questions 2 to 4). The
pack carries none of those choices: they are options and fixed settings of the provider. This is a plain-language reading, not legal advice.

**The names.** "KP", "Krishnamurti Paddhati", "sub lord" and "star lord" are classical or descriptive names, used as the names of a calculation and not as a claim to the system. One search for a
trademark on "Krishnamurti Paddhati" found only marks of Jiddu Krishnamurti's own works and an unrelated Indian book-class application; the Indian register was not searched.

## The derivation in full

The `source` note of a table is read with a cap of 600 characters. Every note of this pack fits, and none was shortened; the longer text of the two tables that depend on a derivation is here.

### table.yaml, table `default`

Nakshatra n (0 to 26) is 48,000 arcseconds long, from n times 48,000 (1,296,000 / 27). A Vimshottari year is 400 arcseconds (48,000 / 120). The lord of nakshatra n is the lord at position n
modulo 9 of the ring (Ketu, Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury). The nine sub parts of nakshatra n start from that lord and follow the ring, the sub part of a lord of
`y` years being `400 x y` arcseconds long: 27 x 9 = 243 sub parts, each nakshatra's nine summing to 48,000 and the whole to 1,296,000. A sign boundary (a multiple of 108,000) that falls
strictly inside a sub part cuts it in two. Exactly six do: 30 degrees (Krittika, Rahu, 2,800 arcseconds into the part), 90 degrees (Punarvasu, Moon, 2,000), 150 degrees (Uttara
Phalguni, Rahu, 2,800), 210 degrees (Vishakha, Moon, 2,000), 270 degrees (Uttara Ashadha, Rahu, 2,800) and 330 degrees (Purva Bhadrapada, Moon, 2,000), so the table has 243 + 6 = 249 rows.
The boundaries at 60, 180 and 300 degrees coincide with the end of a Saturn sub part and cut nothing; 0, 120 and 240 are nakshatra starts. In thirds of an arcsecond a sub-sub part of
lord years `y'` inside a sub part of lord years `y` is `10 x y x y'` long, a whole number: all 2,187 sub-sub boundaries are whole in thirds, and 1,080 of them are not whole arcseconds, which
is why the provider works in thirds. The open table compared (VedicAstro) agrees with this one in 241 of 249 rows; the other eight are four boundaries, each seen from both sides, wrong by
this arithmetic (1, 1,200, 1,200 and 20 arcseconds off: its rows 171 and 172 give Mars ten years' length and Rahu fifteen against seven and eighteen).

### proportions.yaml, table `default`

The order Ketu, Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury and the years 7, 20, 6, 10, 7, 18, 16, 19, 17 (120 in all) are given by Brihat Parashara Hora Shastra chapter 46
verses 12 to 15 in the English text of an unnamed translator and in the edition of R. Santhanam, and by the tables of PyJHora (AGPL-3.0), jyotishganit (MIT), dashaflow (MIT) and
jyotishyamitra (MIT), which agree on every value (read 2026-11-26, `docs/handoffs/mm-5a-status.md` 3.3). Ashvini belongs to the first lord. The same proportions divide a nakshatra into its
sub parts and a sub part into its sub-sub parts: derived and checked here, with no KP text read.

Not used: any commercial astrology API, SDK or site, any text of a KP book, any list of lords of a moment, and any table copied from a program; no glossary, button or background text is part
of this pack. The wording of the KP tab is listed in `docs/WORDING-REVIEW.md`, section "MM.5c KP", so that a native reader can check each Chinese word.
