# Attribution: Vedic (Jyotish) chart-data pack

Pack `vedic-default`, version 1.0.0, licence `CC0-1.0`. Data only: the arithmetic (sidereal longitudes, the cutting of a longitude into rashi, nakshatra and pada,
the Vimshottari and Yogini periods and their sub-periods, tithi, yoga and karana from two longitudes, the sunrise-to-sunrise day, the hora and the eight parts of
the day) is in `@seshatlas/core`; the tables are the pack's. These are **names and numbers only**; nothing says what a placement, a dignity, a period or a panchang
element means for a person, and no good or bad label of any web page is stored.

The figures of this pack (the signs and nakshatras and their order, the degrees of dignity of the seven grahas, the Vimshottari and Yogini years and order, the 27
yoga names, the karana orders, the order of the planetary hours, the eight parts of the day and the choghadiya cycles) are facts given in the classical works named
in each table's `source` note (Brihat Parashara Hora Shastra, the Surya-Siddhanta in Burgess's 1860 translation, Sewell and Dikshit's The Indian Calendar of 1896)
and found in the open-source calculators PyJHora, dashaflow, jyotishganit, jyotishyamitra and panchangJS, which were read as text; **no code, comment or sentence of
any of them or of any translation is copied.** The pack holds names and numbers only.

The owner decided on 2026-11-26 (questions 1 and 2 of `docs/handoffs/mm-5a-status.md`, answer a) to ship the dignity, Vimshottari and Yogini tables, and the day-part
and choghadiya tables, as facts with their sources noted. Whether a table of numbers read in a copyrighted translation, or a table with no primary text, is free to
ship is not settled by anything read; this file states what was read and what was not, and is a plain-language reading, not legal advice. The Sanskrit verses of
chapters 3 and 46 of the Brihat Parashara Hora Shastra were not read from a public-domain edition (a follow-up).

All files are hand-written; none is generated. A test (`packages/packs/vedic-pack.test.ts`) checks every table: 12 rashi in order, 27 nakshatras, Vimshottari
7, 20, 6, 10, 7, 18, 16, 19, 17 years totalling 120 and Yogini 1 to 8 totalling 36, the lord of each of the 27 nakshatras, the dignity rows (one exaltation sign per
graha, the fall the seventh sign from it, one classical lord per sign, no overlap), the tithi, yoga and karana anchors, the hora cycle, the three day-part rows and the
14 choghadiya rows.

- `rashi.yaml`: the twelve sidereal signs in order from 0 degrees (Latin spellings of the Sanskrit names).
- `nakshatras.yaml`: the 27 nakshatras of 13 degrees 20 minutes, four padas each. No 28th (Abhijit) nakshatra.
- `dignities.yaml`: the dignity of a graha as a name (`exalted`, `debilitated`, `moolatrikona`, `own`) by degrees of a sign (`bphs-degrees`) or by the whole sign
  (`sign-wide`). No row for Rahu or Ketu.
- `dasha.yaml`: the Vimshottari (120 years) and Yogini (36 years) rings. No Ashtottari.
- `year-lengths.yaml`: four lengths of a year in days (`sidereal` the default, `julian`, `tropical`, `savana`).
- `panchang.yaml`: the tithi, yoga, two karana tables (present practice and the Surya-Siddhanta order), the vara, the hora cycle, the three day parts and the choghadiya.
- `schools.yaml`: the schools `default`, `yogini`, `sign-wide` and `surya-siddhanta-karana`, each naming one table of each kind.

## Sources

| Source | Terms | Used for |
|---|---|---|
| Brihat Parashara Hora Shastra, English (R. Santhanam, Ranjan Publications, 1984, vol. I; an English text of an unnamed translator) | in copyright / rights unknown | the figures (dignity degrees, dasha years and order) read as facts; no sentence copied |
| Burgess, Translation of the Surya-Siddhanta (1860; Calcutta University reprint, 1935) | public domain by age | the yoga names, the karana order of chapter II verse 67, the hora order |
| Sewell and Dikshit, The Indian Calendar (1896) | public domain by age | the tithi, the width of a nakshatra, the vara, the karana text and its footnote, the Hindu day beginning at sunrise |
| Swiss Ephemeris documentation and library (`sweph` 2.10.3-8) | AGPL option (`docs/LICENSING.md`) | the ayanamsa values and the computed fixtures of the tests, not the pack |
| PyJHora | AGPL-3.0 | tables and orders compared as text (dignity ranges, dasha, Yogini, hora, day parts, choghadiya); regression values of its test file as cross-checks; no code or text copied |
| dashaflow, jyotishganit, jyotishyamitra | MIT | tables compared as text |
| panchangJS | MPL-2.0 | names and a README sample as a cross-check; no code copied |
| saravali.github.io | CC BY-SA 4.0 | the Yogini table, facts only; no text copied |
| hindutone, tempora, satyori, dekhopanchang and VedicFeed web pages | terms not read; VedicFeed and satyori all rights reserved | numbers compared as text through a summarising tool; none stored as text; VedicFeed a cross-check only |
| English Wikipedia (Dasha, Nakshatra, Year) | CC BY-SA 4.0 | pointers only; no text in the pack |

Not used: any commercial astrology API, SDK or site (RoxyAPI and similar), Jagannatha Hora, and any text of a translation. The Sanskrit names of the rashi, nakshatras,
grahas, tithis, yogas, karanas and day parts are words of a classical language; no claim on any of them was found. The names of the dignities and of the seven choghadiya
slots carry value in the tradition's own sense: they are shown as names with no added sentence, and no gloss is stored.

## Full source notes of four tables

The `source` note of a table is read with a cap of 600 characters, so four notes are short in the YAML. The full text, as the evidence step wrote it, is here.

### dignities.yaml, table `bphs-degrees`

Brihat Parashara Hora Shastra chapter 3, verses 49 to 54, in two English editions (R. Santhanam, Ranjan Publications, 1984, vol. I; and an English text of an unnamed translator), read 2026-11-26: the signs of exaltation (Aries, Taurus, Capricorn, Virgo, Cancer, Pisces, Libra for the Sun to Saturn), 'the same degrees apply to deep fall' (so the fall is the seventh sign from the exaltation), and for each graha the share of a sign that is moolatrikona and the share that is own: Sun Leo the first 20 degrees; Moon Taurus the rest after the first 3 degrees of exaltation; Mars Aries the first 12; Mercury Virgo the first 15 degrees exaltation zone, the next 5 moolatrikona, the last 10 own; Jupiter Sagittarius the first third; Venus Libra the first half; Saturn Aquarius as the Sun in Leo (the first 20). The own signs that the verses of those editions do not name (the Moon's Cancer, Venus's Taurus, Jupiter's Pisces) are the classical lordships that PyJHora (AGPL-3.0, const.py, read 2026-11-26) and dashaflow (MIT) give and the editions do not state as verses; the second own signs of Mars, Mercury and Saturn follow from statements in the editions about the sons of those grahas. The seven ranges equal those of PyJHora. dashaflow (MIT) gives other ranges for Moon, Mars, Mercury, Jupiter and Venus and its own comments contradict its code; it is not used (mm-5a-status.md 3.2). Facts only: no sentence of any edition is copied.

### dasha.yaml, table `vimshottari`

The order of the lords from Ketu (Ashvini = Ketu, then Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury) and the years 7, 20, 6, 10, 7, 18, 16, 19, 17 (120 in all): Brihat Parashara Hora Shastra chapter 46 verses 12 to 15 (the English text of an unnamed translator, Internet Archive item ParasharaHoraSastra, and the Sanskrit lines of the same verses on a web page, read 2026-11-26), and the tables of PyJHora (AGPL-3.0), jyotishganit (MIT), dashaflow (MIT) and jyotishyamitra (MIT), which agree on every value (read 2026-11-26). The balance and the sub-period rules: the same verses (46.16) and the same four libraries; no disagreement on the rule, only on the length of a year (year-lengths.yaml).

### panchang.yaml, table `day-parts`

The time from sunrise to sunset is divided into eight equal parts, numbered from 1; the part of each of the three, by weekday (Sunday first). Rahu Kaal 8, 2, 7, 5, 6, 4, 3: PyJHora (AGPL-3.0, drik.py trikalam offsets) and hindutone.com (a web table, summary only). Gulika 7, 6, 5, 4, 3, 2, 1: PyJHora, hindutone.com and tempora.ltd (summary only). Yamaganda 5, 4, 3, 2, 1, 7, 6: PyJHora and hindutone.com; tempora.ltd gives 4, 5, 3, 1, 2, 7, 6 for Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, which differs on four weekdays and is not shipped (mm-5a-status.md 3.6). No primary text of these three tables was found. Yamaganda and Gulika equal the part of Jupiter and of Saturn when the eight parts are given to the lords in the order of the weekdays starting from the day's own lord (a check of the code, not a source).

### panchang.yaml, table `choghadiya`

The day (sunrise to sunset) and the night (sunset to the next sunrise) are each divided into eight equal slots; slot i (0 to 7) of a weekday is the name at position (opener + i) modulo 7 of the cycle. Day cycle Udveg, Chal, Labh, Amrit, Kaal, Shubh, Rog with the openers Sunday Udveg, Monday Amrit, Tuesday Rog, Wednesday Labh, Thursday Shubh, Friday Chal, Saturday Kaal; night cycle Shubh, Amrit, Chal, Rog, Kaal, Labh, Udveg with the openers Sunday Shubh, Monday Chal, Tuesday Kaal, Wednesday Udveg, Thursday Amrit, Friday Rog, Saturday Labh. PyJHora (AGPL-3.0, const.py) gives all 14 rows of eight and hindutone.com (summary only) agrees on every opener; a search summary of another site (not fetched) disagreed on two night rows (not confirmed). No primary text was found. Names only: the labels that web pages add to these names are not stored.

The wording of the Vedic tab (headings, row labels, Settings texts) is listed in `docs/WORDING-REVIEW.md`, section "MM.5a Vedic", so that a native reader can check
each Chinese word.
