# Attribution: Mesoamerican chart-data pack

Pack `mesoamerican-default`, version 1.0.0, licence `CC0-1.0`. Data only: the calendar arithmetic is in `@seshatlas/core`.
These are names, numbers and conventions of the calendars; nothing is interpreted by the app.
Facts are taken from the works below and cited in each table's and row's `source` note. **No passage, table or figure of any
source is copied.** The licence column is a plain-language reading of what is known, not legal advice; "terms not checked"
means the work's reuse terms were not found, which is why only facts (names, numbers, day counts) are used.

All files are hand-written; none is generated.

- `day-signs.yaml`: the twenty day signs in Maya names (new orthography, 16th-century Yukatek spellings as lookups), Nahuatl names
  and order, and K'iche' (Q'ij) names. Glyph keys are the pack's own labels, not images.
- `haab-months.yaml`: the eighteen periods of 20 days and the 5-day Wayeb.
- `lords.yaml`: the designations G1 to G9 only. The Maya names of G1 to G8 are unknown to the sources read; no name is stored for any lord.
- `schools.yaml`: the correlation constants 584283, 584285 and 584286, the Aztec alignments `caso`, `caso-1519` and `follows-tzolkin`
  (each anchor is a day number, so no Julian-calendar code is needed), the year-bearer sets `ik-set`, `akbal-set` and `kan-set`, and the
  named schools that choose one of each.

## Sources

| Work | Used for | Terms |
|---|---|---|
| Kettunen, Harri and Christophe Helmke. 2020. *Introduction to Maya Hieroglyphs*. 17th rev. ed. Wayeb. | Maya day-sign and Haab names, G1 to G9 designations, the Ik' set and the 584285 constant | terms not checked; names and numbers only |
| Stuart, David. 2004. New Year Records in Classic Maya Inscriptions. *The PARI Journal* 5(2):1-6. | the year-bearer sets | terms not checked; facts only |
| Martin, Simon and Joel Skidmore. 2012. Exploring the 584286 Correlation between the Maya and European Calendars. *The PARI Journal* 13(2):3-16. | the three correlation constants and the one-day shift of the bearer sets | terms not checked; numbers only |
| Kennett, Douglas J. et al. 2013. Correlating the Ancient Maya and Modern European Calendars with High-Precision AMS 14C Dating. *Scientific Reports* 3:1597. | the use of 584283 (a number) | CC BY-NC-ND 3.0; numbers only, no text or figure copied |
| Smithsonian National Museum of the American Indian. *The Maya Calendar System* (Living Maya Time). | K'iche' day names, the Haab structure, 13.0.0.0.0 on 21 December 2012 | terms not checked; names and numbers only |
| Caso, Alfonso. *Nuevos datos para la correlacion de los anos aztecas y cristiano*. *Estudios de Cultura Nahuatl* (UNAM). | the Nahuatl day names and order; the Aztec anchor 1 Coatl on 13 August 1521 (Julian) | terms not checked; the anchor is a fact |
| Kruell, Gabriel K. Un encuentro de calendarios. Noticonquista, UNAM. | the day name of 8 November 1519 | terms not checked; a date and a name |
| Bolles, David. FAMSI report 96072, section 3. | the colonial year-bearer set | terms not checked; a list of four names |
| Thomas, Cyrus. 1897. Day Symbols of the Maya Year. In *Sixteenth Annual Report of the Bureau of American Ethnology*, pp. 199-266. | older Nahuatl spellings kept as lookups | public domain (Project Gutenberg eBook #18973); read second hand |
| Wikipedia contributors, the articles *Mesoamerican Long Count calendar*, *Haab'*, *Lords of the Night* and *Trecena*. | pointers to the works above only | CC BY-SA 4.0; **no text copied** |

Not used: any commercial astrology API, SDK or site; the GPL `maya-dates` library (GPL-3.0-only, so not a source for a permissive pack).

The 260-day count is still kept today by K'iche' daykeepers in highland Guatemala. The K'iche' names are listed so that the living
names stand beside the Yukatek ones; the app gives no meaning to any day and does not present itself as a practice. A K'iche' reader
is asked to check the spelling (`docs/WORDING-REVIEW.md`).
