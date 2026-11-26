# Attribution: Gematria chart-data pack

Pack `gematria-default`, version 1.0.0, licence `CC0-1.0`. Data only: the sums of a word by its letters, the fold of a final form to its base letter and the Atbash
substitution are in `@seshatlas/core`; the tables are the pack's. These are **the Hebrew letters and the values of five ciphers only**; nothing says what a letter or a
number means, no word with a matching value is listed, and no sentence of any book or web page is stored. The input is Hebrew letters typed directly: no table of Latin
letters to Hebrew is part of the pack (the sources read give Hebrew to Latin only, and that reading is ambiguous in the other direction).

The values of the Hebrew letters are those of the 1906 Jewish Encyclopedia and agree with a page of per-letter values. The packs hold numbers and ids only: no meaning of
any number or letter, and no text of any book, is stored. **Seshatlas is not affiliated with any numerology or gematria service.** The label "gematria" names what is
computed and is used as a plain description.

All files are hand-written; none is generated. The evidence step is `docs/handoffs/mm-3c-status.md` (sections 2, 3.9, 3.10, 7, 8 and 14). A test
(`packages/packs/gematria-pack.test.ts`) checks every table: the 22 letters in the order of the Unicode block with their five final forms, the standard values (1 to 9,
10 to 90, 100 to 400, sum 1,495), the five final values 500 to 900, the ordinal 1 to 22, the small value as the standard value with its zeros removed, the Atbash map (its
own inverse, no fixed point, letter `i` paired with letter `23 - i`) and the school, and fixtures worked from the parsed tables.

- `letters.yaml`: the 22 letters in alphabet order, each with its id, its glyph and, for kaf, mem, nun, pe and tsadi, the final form.
- `ciphers.yaml`: five ciphers. `standard`, `with-finals` (a final form counts 500 to 900), `ordinal` (the place of the letter, 1 to 22; a final form takes the place of its
  base letter, which no source states), `small` (the standard value with its zeros removed, letter by letter) and `atbash` (each letter replaced by its partner, then read
  with the standard cipher; the substituted word is never stored or shown). The cipher that reduces a whole total to one digit, the running total (kidmi) and the square
  (perati) are not part of the pack.
- `schools.yaml`: the school `default`, which lists the five ciphers in order.

## Sources

| Source | Terms | Used for |
|---|---|---|
| Jewish Encyclopedia (1906), "Gematria" | US public domain text (the site footer is the website's own line) | the Hebrew letter values (units, tens and hundreds), the final forms, the minor value; the total of אליעזר (318, Genesis 14:14) used as a published fixture |
| torahcalc.com, `/info/gematria` | a copyright footer over the page's presentation | per-letter values used as facts (the final values, the ordinal, the Atbash pairs); no table text copied |
| Chabad.org articles, a Sefaria source sheet, Jewish Virtual Library | not read for a licence | published totals of words, used only to check the arithmetic once in the evidence step; **captured there, not run in the tests** |
| UNGEGN report on romanization systems (copy on arhiiv.eki.ee) | no licence statement found | read for the evidence step only (Hebrew to Latin rows); **nothing from it is in the pack** |
| Wikipedia, Wiktionary | CC BY-SA 4.0 | pointers only; **no text in the pack** |

**What the sources do and do not settle.** The 22 standard values rest on two sources that agree. The five values 500 to 900 rest on one table (the 1906 text says only
that the final letters count as hundreds, and another page calls those values not widely accepted). The ordinal of a final form, the value of a final form inside a word
and the Atbash of a final form have no source: the pack folds a final form to its base letter, and the test names the rule. The small value in this pack is the per-letter
form (three sources agree); the form that reduces a whole total to one digit gives other numbers and is not shipped. The values of the letters of an alphabet and a
substitution of its letters are facts and a method of a system, which copyright law does not protect, but no source read says so in terms: this is the owner's decision
(owner question 1 of the status file, answer a). This is a plain-language reading, not legal advice.

**Fixtures.** The fixtures of the tests are worked from the parsed tables with the steps written in the test. The total of אליעזר is printed in the 1906 Jewish Encyclopedia
and says so in its test name; every other value is labelled `computed, not a published value`.

Not used: any commercial astrology or numerology API, SDK or site, any text, title or terms of a book of the tradition, any list of words that share a value, the English
and Greek ciphers (modern systems with one lineage, or a share-alike table), and any table of Latin letters to Hebrew.
