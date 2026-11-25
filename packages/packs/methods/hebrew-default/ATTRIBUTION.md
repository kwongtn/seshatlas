# Attribution: Hebrew chart-data pack

Pack `hebrew-default`, version 1.0.0, licence `CC0-1.0`. Data only: the calendar arithmetic (the molad, the four postponements, the
month lengths and the leap rule) is in `@seshatlas/core`. These are names, numbers and conventions; nothing is interpreted by the app.
Facts are taken from the works below and cited in each table's and school's `source` note. **No passage, table or figure of any
source is copied.** The licence column is a plain-language reading of what is known, not legal advice; "terms not checked" means the
work's reuse terms were not found, which is why only facts (names, numbers, letters, dates) are used.

All files are hand-written; none is generated. A test (`packages/packs/hebrew-pack.test.ts`) recomputes the 72 roots from the three verses.

- `months.yaml`: the fourteen month keys with English and Hebrew names, and the order of the months of a common year (12 months, `adar`)
  and of a leap year (13 months, `adar-i` and `adar-ii`). The month lengths are the calendar's rule and stay in code.
- `omer.yaml`: the first day of the count (16 Nisan), the seven sefirot names (English and Hebrew) and the 7 by 7 table of the 49 pairings
  (the inner sefirah *she-be* the outer one). No gloss is stored for any name.
- `angels.yaml`: 72 rows in order, each with its three-letter root, its ending (`יה` or `אל`) and the Latin spelling of Agrippa's table.
  The roots are derived by rule from Exodus 14:19-21. No meaning, virtue, psalm or domain is stored for any name.
- `schools.yaml`: the schools `default` (the day begins at midnight, no angel dating) and `quinaries` (the angel dating is the pack's
  own reading, and says so), each naming the three tables.

## Sources

| Work | Used for | Terms |
|---|---|---|
| Westminster Leningrad Codex, as encoded by the Open Scriptures Hebrew Bible project (https://github.com/openscriptures/morphhb): Exodus 14:19-21 and Leviticus 23:15-16 | the 72 roots (letters only) and the Omer rule | the text is in the public domain; the project's morphology data (CC BY 4.0) is not used |
| Agrippa, Henry Cornelius. *Three Books of Occult Philosophy*, English translation of 1651, Book III chapter 25 | the derivation of the 72 names from the three verses, the endings and the Latin spellings of the table | public domain by date; read in a web transcription that carries a 2000 notice, so only facts (names, order) are used |
| Maimonides. *Mishneh Torah*, Laws of the Sanctification of the Month, chapters 6 to 8 (Hebrew, via Sefaria) | the calendar rule behind the month order and the leap year; chapters read second hand, halakha numbers not checked against a print | public domain (Hebrew text); no English translation used |
| Shulchan Arukh, Orach Chayim 489 | the rabbinic reading of the Omer count, from 16 Nisan; read second hand, it does not name the date itself (Leviticus 23:15-16 does the counting) | public domain (Hebrew text) |
| Hebcal.com, Hebrew date converter and calendar output, read 2026-11-24 | the Hebrew spellings of the month names and sefirot, and a check of the 49 pairings and the fixtures | Creative Commons Attribution 4.0 (site footer, summary read); the Hebcal software (GPL-2.0) is not used, only its output |
| Dershowitz, Nachum and Edward M. Reingold. *Calendrical Calculations* (Cambridge University Press) | the formulas of the calendar, cited | copyrighted book; no code or text copied, only the rule |
| ICU4X `calendrical_calculations` | the epoch of the calendar (1 Tishri AM 1 is a Monday, JDN 347998), cited | Apache-2.0; no code copied |
| Intl (ICU 78.3, Unicode licence) | the test oracle of the calendar arithmetic | nothing shipped |
| Wikipedia and Wikibooks, the articles on the Hebrew calendar, the counting of the Omer and the mathematics of the Jewish calendar | pointers to the works above only | CC BY-SA; **no text copied** |

Not used: any commercial astrology API, SDK or site. Not shipped because no source was confirmed: Reuchlin's list of the Latin spellings
(*De arte cabalistica*, 1517, as tabulated in English Wikipedia, CC BY-SA 4.0), a dating of the 72 names by five-day blocks (Lenain,
*La science cabalistique*, 1823, an illegible scan), a nightfall reading of the day, and a Karaite, Samaritan or Boethusian reading of the
Omer count.

The dating `quinaries` is this pack's reading of Agrippa's phrase that the 72 names are set over the 72 celestial quinaries: the width
of 5 degrees, the start at 0 degrees Aries, the tropical frame and the order of the index are not stated by any source read. It is
off unless the person chooses it, and the app gives no meaning to a name or a date.

The month names, the sefirot names and the 72 names are listed in `docs/WORDING-REVIEW.md` so that a native reader can check the spelling and
say how each should be shown in Chinese; no Chinese name is written in the pack.
