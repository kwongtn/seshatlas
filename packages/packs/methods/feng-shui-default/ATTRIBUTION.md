# Attribution: Feng Shui chart-data pack

Pack `feng-shui-default`, version 1.0.0, licence `CC0-1.0`. Data only: the arithmetic (the Kua number, the Eight Mansions row of a person, the cutting of a facing into
one of 24 mountains, the base, mountain and water plates of the Flying Stars, the period of a date, the annual and monthly stars, the Tai Sui and the Three Killings of a
year) is in `@seshatlas/core`; the tables are the pack's. These are **names and numbers only**; nothing says what a direction, a mansion, a star, a palace, a period, a
mountain or a year means for a person, no name carries a gloss, and the eight mansion names and the nine stars carry no class and no grouping of any kind.

The Eight Mansions table, the order and polarity of the 24 mountains, the Lo Shu flight order, the 20-year periods and the Tai Sui and Three Killings positions were
written from tables on which two or more sources agree (named per table in the pack; the Flying Star charts of the Wikibooks book Feng Shui / Flying Star Feng Shui, CC
BY-SA, reproduced by our own arithmetic and not copied; 欽定協紀辨方書 and the Qing texts, public domain). The pack holds names and numbers only; nothing says what any of
them means.

**Seshatlas is not affiliated with or endorsed by any school, teacher, publisher or practitioner of Feng Shui.** The label "Feng Shui" names what is computed and is used as
a plain description.

All files are hand-written; none is generated. The evidence step is `docs/handoffs/mm-7-status.md` (sections 3, 6 and 13). A test
(`packages/packs/feng-shui-pack.test.ts`) checks every table: the eight trigrams and their compass points, the line-change rule that every row of the Eight Mansions
table obeys, the 24 spans tiling the circle once, the polarity pattern of the palaces, the nine periods, the Tai Sui and Three Killings tables, and that no name carries a
good or bad label.

- `mansions.yaml`: the eight trigrams with their Lo Shu number and compass point, the eight mansion names (ids in alphabetical order on purpose, not in the tradition's
  order), the east and west groups, the row for a raw Kua of 5 and, for each Kua number, the compass direction of each name.
- `mountains.yaml`: the 24 mountains clockwise from North with their span, palace, position in the palace and polarity.
- `stars.yaml`: the nine Lo Shu palaces, the flight order from the centre, the drawing order of the nine cells, the nine star names (number and colour only), the anchor
  of the annual star and the first-month star by the group of the year's branch.
- `periods.yaml`: nine periods of 20 years counted by the 立春 year from 1864.
- `killings.yaml`: the twelve branches with their mountains, the three names of the Three Killings and the four triads.
- `schools.yaml`: the schools `default` and `lunar-new-year`, each naming one table of each kind and presetting `year_boundary`.

## Sources

| Source | Terms | Used for |
|---|---|---|
| Wikibooks, "Feng Shui / Flying Star Feng Shui" and its Period 1 to 9 pages | CC BY-SA (the site licence) | numbers checked as text: the 24 characters and their signs, the 216 charts, the flight order; **no text and no layout copied**; the test fixtures are recomputed |
| English Wikipedia, "Flying Star Feng Shui", "Bagua", "Lo Shu Square" | CC BY-SA 4.0 | pointers only (the polarity table, the period years, the annual star anchor); nothing copied |
| sunnyportal/xuan-kong-flying-stars | MIT, (c) 2026 | numbers only (the period cycle, the 2026 star, the polar fields, the sitting angles); its advice text is not used and must not be |
| lunar-typescript 1.8.6 | MIT, (c) 2020 6tail | the 立春 table, the year and month pillars, and the trigram order of the Lo Shu numbers; `NineStar` and `NineStarUtil` are not used and no field of theirs is exposed |
| astronomy-engine 2.1.19 | MIT | a second path for the 立春 instants (the Sun at 315 degrees) in the evidence step only |
| 欽定協紀辨方書, 選擇紀要, 入地眼全書 (zh.wikisource) | public domain by age (the transcription pages carry the site's CC BY-SA licence: not relied on) | the year tables of the Tai Sui and the Three Killings and the grouping of the branches; numbers and names only |
| Popular Kua pages (a blog, a news article, a table page) | various, not licensed for reuse | facts only (a formula, the groups, a table of 64 cells); no text copied; the table was checked by a structural rule |

**Fixtures.** The flying-star fixtures of the tests were produced by our own arithmetic and are each equal to the chart published for the same period and facing in the
Wikibooks book Feng Shui / Flying Star Feng Shui (CC BY-SA); recomputed, not copied. The comparison of all 216 charts was run once and recorded in
`docs/handoffs/mm-7-status.md` (3.6 and 7.3), not in CI. The Kua fixtures and every other fixture are computed, not published values, except where the test name says so.

Not used: any commercial astrology API, SDK or site, any text, title, picture or terms of a school or a book of the tradition, the replacement star (no table was found in a
readable source, so it is not built), and the luck fields of any library.

## Full source notes of three tables

The `source` note of a table is read with a cap of 600 characters, so three notes are short in the YAML. The full text, as the evidence step wrote it, is here.

### mansions.yaml, table `default`

Directions: two full tables that agree cell by cell (64 of 64), https://plaza.rakuten.co.jp/mew8mew/backnumber/202606/ and https://www.findyourfate.com/chineseastro/kua.htm,
read 2026-11-26; a partial third (fengshuiweb.co.uk) agrees. Checked here by a structural rule: each name is the same set of changed lines between the Kua trigram and the
trigram in its direction, for all eight rows (docs/handoffs/mm-7-status.md 3.4). Trigram numbers and compass: Lo Shu square and Bagua (Wikipedia, pointer) and a news
article; the number 3 for zhen rests on one source. Row 5: three sources (a man 2, a woman 8). Names are the traditional ones, with no meaning stored.

### mountains.yaml, table `default`

Order, palaces and opposite pairs: the Wikibooks book Feng Shui / Flying Star Feng Shui (index and nine period pages, CC BY-SA, read 2026-11-26) and the MIT repository
sunnyportal/xuan-kong-flying-stars (palace fields, sitting angles 345 and 165). Polarity: the same book (a table of 432 entries with the character and a plus or minus
sign, compared here with 0 differences), the MIT repository and the Wikipedia table (pointer). Spans: the Wikipedia table (pointer, one source) and arithmetic, 360 / 24 =
15 degrees with zi centred on 0; no text read gives degree numbers (docs/handoffs/mm-7-status.md 3.5).

### stars.yaml, table `default`

Palace numbers: lunar-typescript NineStarUtil.POSITION (MIT; the trigram order only) and the Lo Shu square (Wikipedia, pointer), with the MIT repository's palace fields;
flight order NW, W, NE, S, N, SW, E, SE from the centre: the Wikibooks base plates of nine periods (216 charts, 0 differences, docs/handoffs/mm-7-status.md 3.6). Star names
by colour: the Wikibooks book and lunar-typescript NineStarUtil.COLOR. Annual star: Wikipedia (pointer: star 1 in 1999, 2008, 2017), the MIT repository (2026 is 1) and
6,003 checks against lunar-typescript. First-month star: lunar-typescript getMonthNineStar (4,824 checks), the 8 and 5 groups also in the Qing text 選擇紀要 (a snippet); the
third group, 2, rests on the library and the pattern.

(The library's good-or-bad lists for the nine stars are not used for any value of this pack and are never exposed.)

The wording of the Feng Shui tab (headings, row labels, Settings texts) is listed in `docs/WORDING-REVIEW.md`, section "MM.7 Feng Shui", so that a native reader can check
each Chinese word.
