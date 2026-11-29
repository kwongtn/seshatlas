# Attribution: Mesoamerican calendars glossary (guide pack `mesoamerican-glossary`)

Built-in guide pack, version 1.0.0, scope `mesoamerican`, namespace `meso`: 19 terms in `en` and `zh-CN` (38 entries), no background entries. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-29 for the Mesoamerican birth-day picture (MM.D slice D-1) and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a day, a sign, a lord, a position, a seal, a tone or a number means
(SPEC 6.10, P2): a term says what a word is, or how a thing is counted or arranged. The 20 day-sign names, the Destiny, Guide, Analog, Antipode and Occult names of the Dreamspell
positions, and the seal-to-day-sign correspondence are left out on purpose; the last rests partly on search snippets in the evidence.

## How the sources are used (read this before signing the guide off)

**The drafter opened only the repository's own files and the two evidence notes of the diagrams build** (`dg-evidence/D1-mesoamerican.md`, `dg-evidence/E-dreamspell.md`, collector notes of 2026-11-29).
It opened no web page and no book. A statement that rests on a web page or a book is therefore cited as "as cited in the pack's source note" or "the collector's reading of ...",
with no `url` and no `accessed` date, and the cite says that the work was not opened by the drafter. These sources are second-hand, and **the Dreamspell sources are secondary**:
no primary text of the Dreamspell count (no 1990 kit, no book by José Argüelles) was found or read, and the sources read disagree on some rules of the four related kins. The Dreamspell
arithmetic (anchor 26 July 1987 = kin 34, every 29 February left out, kin = ((D + 33) mod 260) + 1) is the app's kernel (`packages/core/src/providers/mesoamerican-dreamspell.ts`), which the
collector found on several calculator pages and checked by script. The second pass that GUIDE-PACKS asks for (an independent check that each citation resolves and supports its sentence, with `checked_by`) has
not been made: it must open the works named below.

Seshatlas is **not affiliated with or endorsed by** the Foundation for the Law of Time, by the authors or publishers of the Dreamspell, or by any practitioner of a Mesoamerican calendar.
The 260-day count is still kept today by K'iche' daykeepers in highland Guatemala (the pack's own note); this guide gives no day a meaning and does not present itself as a practice.

## Deviations from the rules of `docs/GUIDE-PACKS.md` (for the owner)

1. **The zh-CN text was not written from Chinese sources.** GUIDE-PACKS asks for a Chinese guide to be written from Chinese sources. No Chinese source on these calendars was consulted. The Chinese was written from the same facts as the English
   and from the app's own Chinese words (`MESOAMERICAN_BIRTH_STRINGS_ZH_CN`, `docs/WORDING-REVIEW.md` MM.3a), and it needs a native reader. It is not a sentence-by-sentence translation.
2. **No `url` is cited** anywhere, for the reason above.
3. **No background entries** (they need a history source the drafter has opened).

## Sources

| Source | What it supports | Licence or status | Opened by the drafter |
|---|---|---|---|
| Seshatlas pack `packages/packs/methods/mesoamerican-default` 1.0.0: `schools.yaml`, `day-signs.yaml`, `haab-months.yaml`, `lords.yaml` (the `source` note of each table and row) and its `ATTRIBUTION.md` | The correlation constants and the dates 13.0.0.0.0 falls on, the Aztec alignments, the year-bearer sets, the nineteen Haab periods, the designations G1 to G9, the three name lists of the day signs; which works the pack's author read | CC0-1.0 (the project's own) | Yes |
| Seshatlas `packages/core/src/providers/mesoamerican-calendar.ts`, `mesoamerican-dreamspell.ts`, `packages/core/src/chartviz/mesoamerican-birth.ts` and `mesoamerican-birth-strings.ts`, `maya-numerals.ts`; `SPEC.md` section 12.9 (with round R-3a4) | The place values and ranges of the Long Count, the cycles of 260 and 365, the thirteen-day group, the lord of the night, the year bearer, the Aztec day, the position `13 * (index - 1) + day`, the Dreamspell formulas, what each mark of the picture shows | Same licence as the project | Yes |
| Evidence note D1 (`dg-evidence/D1-mesoamerican.md`), the collector's readings of English Wikipedia *Calendar round*, *Maya numerals*, *Trecena*, *Lords of the Night* and *Dreamspell* | 18,980 days = 52 Haab years = 73 Tzolk'in cycles; the bar-and-dot rule; the 13-day period; the Dreamspell kit of 1990 | CC BY-SA 4.0 (Wikipedia). Pointers only; nothing copied | The note, yes; the articles, no |
| Evidence note E (`dg-evidence/E-dreamspell.md`): the Foundation for the Law of Time page on the Long Count and Dreamspell, lifemomentcalc.com, calculatorsheaven.com, yokai.jp seal and tone pages, English Wikipedia *Dreamspell* | The anchor and the leap-day rule, the seal and tone lists, the disagreement on the related kins | Secondary sources; copyright of their owners. Facts and numbers only; no meaning text of any site is used | The note, yes; the pages, no |
| Kettunen and Helmke 2020, *Introduction to Maya Hieroglyphs* (17th rev. ed., Wayeb), Tables VIII, X to XIII; Stuart 2004, *PARI Journal* 5(2); Martin and Skidmore 2012, *PARI Journal* 13(2); Kennett et al. 2013, *Scientific Reports* 3:1597; Smithsonian NMAI, *The Maya Calendar System*; Caso, *Estudios de Cultura Nahuatl* (UNAM); Kruell, Noticonquista (UNAM) | As cited in the pack's table notes: day-sign and Haab names, G1 to G9, the year-bearer sets, the correlation constants, the Aztec anchors | Terms not checked; facts only | No: cited through the pack's notes |

## Words for a native reader (to join `docs/WORDING-REVIEW.md`)

zh-CN headwords taken from the picture's own strings: 卓尔金历, 哈布历, 历轮, 长计历, 十三日组, 夜之主, 年载日, 阿兹特克日, 对应常数, and 日 (the fifth Long Count place). Headwords **coined for this guide**
and not settled: 点杠数字 (bar-and-dot numeral), 印记 (seal), 音调 (tone, the word of the picture's string `tone`), and the glossary heading 日（长计历）. Kept in Latin letters because no settled Chinese form was found:
baktun, katun, tun, winal, Imix, K'iche', Dreamspell, kin, and the seal and tone names.

## Open points for the owner

- **The fifth Long Count place** is called k'in in the literature on the Long Count. The picture heads it "day" so that the traditional and the Dreamspell counts never share a word (`mesoamerican-birth-strings.ts`); the guide follows the picture and
  does not use the word. Say if the glossary should name the literature's word.
- **"1990" in the label** is the year the Dreamspell kit appeared (English Wikipedia, via the evidence note); the arithmetic's anchor is 26 July 1987. The label is kept as the owner wrote it.
- **A trademark search** (USPTO TSDR, TMview, WIPO) for the name Dreamspell is not made (owner decision of 2026-11-29: before release).
