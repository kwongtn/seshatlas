# Attribution: Numerology chart-data pack

Pack `numerology-default`, version 1.0.0, licence `CC0-1.0`. Data only: the arithmetic (the reduction of a number with its stop at a master number, the date parts, the sums
of a name by its letters, the vowel and consonant split, the karmic debt rule, the pinnacles, the challenges and the bridge numbers, the personal year, month and day on
the tab) is in `@seshatlas/core`; the tables are the pack's. These are **letter values, sets of numbers and constants only**; nothing says what a number means for a
person, no name carries a gloss, and no sentence of any book or web page is stored.

The letter values of the Pythagorean table are those printed in L. Dow Balliett, The Philosophy of Numbers (1908, public domain) and agree with three open-source
calculators; the Chaldean table is written from calculators that agree letter for letter; the values of the Hebrew letters (in the gematria pack) are those of the 1906
Jewish Encyclopedia and agree with a page of per-letter values. The packs hold numbers and ids only: no meaning of any number or letter, and no text of any book, is
stored. **Seshatlas is not affiliated with any numerology or gematria service.** The plain names of the numbers (Life Path, Birthday, Expression, Soul Urge, Personality,
Maturity, Karmic Debt, Karmic Lessons, Pinnacles, Challenges, Bridge Numbers) are descriptive labels of what is computed; the older books read do not use these names (they
say "name number", "birth number" and "compound number"), so the names are modern and the pack says so.

All files are hand-written; none is generated. The evidence step is `docs/handoffs/mm-3c-status.md` (sections 2, 3, 7, 8 and 14). A test
(`packages/packs/numerology-pack.test.ts`) checks every table: the 26 letters of each table in order, the Pythagorean value of the letter at index `i` as `(i mod 9) + 1`
and its sum of 126, the Chaldean values 1 to 8 with no 9 and their sum of 103, the three sets of master numbers, the karmic debt numbers, the pinnacle constants, the
bridge pairs, the schools, and fixtures worked from the parsed tables, and that no name carries a label of value.

- `letters.yaml`: the value of each letter A to Z in two tables (`pythagorean`, `chaldean`), the vowels `a e i o u` and the range of each table. Y is not a vowel in the
  table: the option `y_rule` adds it. W is never a vowel.
- `numbers.yaml`: the sets of master numbers (`three`, `two`, `none`), the karmic debt numbers 13, 14, 16 and 19 with the numbers they are checked on and the two scopes
  the code knows (`compound`, `any-step`), the pinnacle constants (the first ends at 36 minus the life path, nine-year spans, four pinnacles) and the two sets of bridge
  pairs.
- `schools.yaml`: the schools `pythagorean` (the default) and `chaldean`, each naming one letter table, one set of master numbers and the conventions that are not options
  (the debt scope, the masters of the personal cycles, the bridge pairs). A value the person set in Settings wins over the school.

## Sources

| Source | Terms | Used for |
|---|---|---|
| L. Dow Balliett, The Philosophy of Numbers; their tone and colors (1908) and The Day of Wisdom According to Number Vibration (1917) | US public domain (published before 1931) | the Pythagorean grid on p.17; the published examples used as fixtures (a birth number, the sums of four names and four colour words) |
| Sepharial, The Kabala of Numbers (1911) | US public domain | pointer only |
| amercans/pythagorean-numerology | MIT, (c) 2026 Ahmet Mercan | test vectors (values only, no code copied): the reductions of 29, 38, 1993 and 44, the life path of four dates, two name totals, three debt cases, one personal year |
| gr8monk3ys/numerology | GPL-3.0 | numbers only (the Chaldean values, the pinnacle and challenge formulas, three name vectors), read as text; **captured in the evidence step, not run in the tests**, and no code or text copied |
| hamza1886/name-conversion-chaldean-numerology | GPL-3.0 | numbers only (the Chaldean map) |
| LanderTome/numerologyCalculator | "Commons Clause", source-available, not an open-source licence | facts only (the tables, the Y rule as summarised); no code |
| Cheiro, Cheiro's Book of Numbers (a later impression, not the 1926 first edition) | rights reserved | facts only (the N to X column and example lines of the Chaldean table; the compound and the root); no text copied |
| worldnumerology.com, almanac.com, professionalnumerology.com | content sites, read through a fetch tool | figures only (the pinnacle ages and the challenge, bridge and personal year formulas) |

**What the sources do and do not settle.** The Pythagorean table has a public-domain primary source (the printed grid) and three agreeing calculators. The Chaldean table
has **no public-domain source read**: three calculators and a web page agree letter for letter and they are not wholly independent (one cites another), and Cheiro's
book confirms only part of it. No source states whether the numbers 11, 22 and 33 are kept in the Chaldean school; the school presets `none` and the payload carries the
compound beside the reduced number. The pinnacle, challenge, bridge number and personal month and day formulas come from one lineage (one library and the pages of one
publisher) with no independent second source, and every `source` note says so. Copyright law protects a book that explains a system, not the system, and facts are not
protected: no source read says in terms that a table of letter values is not protected, so this is the owner's decision (owner question 1 of the status file, answer a:
ship both tables as facts with their sources noted). This is a plain-language reading, not legal advice.

**Fixtures.** The fixtures of the tests are worked by hand with the steps written in the test. A value printed in a public-domain book (Balliett's birth number and his
name and colour totals) says so in the test name; a test vector of the MIT repository says so; every other value is labelled `computed, not a published value`.

## Full description of the Pythagorean school

The `description` of a school is read with a cap of 200 characters, so the Pythagorean one is short in `schools.yaml`. The full text, as the evidence step wrote it: the
Pythagorean letter table; master numbers 11, 22 and 33 kept; Y a consonant; the life path from the reduced day, month and year; a debt number counted from the compound;
the personal cycles reduced to one digit; bridge numbers for the life path with the expression and the soul urge with the personality.

Not used: any commercial astrology or numerology API, SDK or site, any text, title, picture or terms of a school or a book of the tradition, any brand name of a numerology
service, the glossary text of any number (no glossary, button or background text is part of this pack), and the personal cycles in any stored text.
