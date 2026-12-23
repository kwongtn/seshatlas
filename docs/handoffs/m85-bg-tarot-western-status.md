# M8.5 background entries, tranche 1: tarot and Western astrology

Written 2026-11-08 by an agent. Plan: `docs/ideas/m8-beginner-mode.md` sections 4.3, 5, 5.1, 5.2 and 6. Rules followed: `docs/GUIDE-PACKS.md`, ADR-0082, `docs/handoffs/m83-pilot-status.md` and `m84b-western-status.md` (the copy and avoid lists).
SPEC.md, README.md, `schemas/`, `packages/core`, `apps/*`, `docs/WORDING-REVIEW.md`, `docs/IMPLEMENTATION.md` and the zh-TW conversion table were not touched. Nothing was run for `i18n:zh-tw`: **the table needs regenerating** (new Simplified phrases).

## What shipped

| Guide | Version | Entries | Items (en + zh-CN) | Sources (en / zh-CN) | Certainty | Commit |
|---|---|---:|---:|---|---|---|
| `tarot-glossary` | 1.0.0 to 1.1.0 | 10 | 20 | 57 / 64 source items, 26 distinct URLs, 10 quotations per locale (Waite, public domain) | 7 documented, 3 disputed | `eb29b19` (a wording fix follows in a later commit) |
| `western-astrology-glossary` | 1.0.0 to 1.1.0 | 6 | 12 | 20 / 23 source items, 13 distinct URLs, 1 quotation per locale (Ptolemy, Ashmand's translation, public domain) | 5 documented, 1 disputed | `0a9f8cf` |

Both guides: `background/en.yaml` and `background/zh-CN.yaml` added, `guide.yaml` version bumped to 1.1.0 (`locales` and `targets` unchanged: every tarot entry targets the deck `rws-1909`, already in `targets`; every Western entry targets the method `western-astrology`, already in `targets`), `ATTRIBUTION.md` extended. Every entry has `review: { status: draft, drafted_by: agent, date: "2026-11-08" }`. `seshatctl pack validate` says valid with 0 errors and 0 warnings for both. `packages/packs` tests: 4 files, 129 tests passed.
The repository citation check (`scripts/check-guide-citations.mjs --guide ...`) over the finished guides (terms and entries together): tarot 41 URLs ok, 36 quotations found, 0 broken; Western 91 URLs, 89 ok and 2 redirected (both in terms of the first tranche, not mine), 4 quotations found, 0 broken. I also checked every quotation in my own entries by script against the text I fetched (`scratchpad/tools/checkquotes.mjs`): all found.

**One test fails and I may not edit it.** `apps/server/src/guides/tarot-glossary.test.ts` pins the old state of the tarot glossary: line 24 `ref: 'tarot-glossary@1.0.0'`, line 30 `background: []`, line 31 `entries: 0`, line 32 `draft: 62`, and line 48 (the scope view has `background` equal to `[]`). With 1.1.0 the values are `tarot-glossary@1.1.0`, `background: ['en', 'zh-CN']`, `entries: 10`, `draft: 82`, and a scope view with ten entries for `rws-1909`. The Western glossary has no such test, and every other server guide test passes (63 of 65). The orchestrator (or the UI agent) must update those five expectations.

## The entries

Ids are the same in both locales.

Tarot (target `{ kind: deck, id: rws-1909 }`): `rws-deck`, `tarot-game-origin`, `tarot-suits`, `tarot-major-arcana`, `tarot-court-ranks`, `pictorial-key`, `strength-justice`, `egyptian-origin` (disputed), `sola-busca-link` (disputed), `golden-dawn-correspondences` (disputed).
Western astrology (target `{ kind: method, id: western-astrology }`): `precession-two-zodiacs`, `tropical-sidereal-traditions`, `ayanamsa-lahiri`, `house-system-names`, `swiss-ephemeris`, `babylonian-hellenistic` (disputed).

The plan counted about 7 and 8; the extra tarot entries are the three disputed claims the brief listed after the seven. The Western set is 6, not 8: the precession entry and the two-zodiac entry were kept as two, but "any claim of validity" was **not written** (the brief: the README disclaimer is the place), and no candidate was padded in.
Tranche 1 has no per-card majors and no minor arcana. There is no entry for a spread or position.

## Sources

**Read and used** (full table with licences in each `ATTRIBUTION.md`; fetched with `curl -A "Mozilla/5.0"`, whole text read):

- Primary: A. E. Waite, *The Pictorial Key to the Tarot* (1922 printing, English Wikisource: title page and imprint, Preface, Parts I to III); Ptolemy, *Tetrabiblos*, Ashmand's translation (Internet Archive scan, Book I chapter XIV and Book II chapter XI); the *Report of the Calendar Reform Committee* (Government of India, CSIR, 1955; Internet Archive OCR, read for the committee, the 23°15′ decisions and N. C. Lahiri's role); Astrodienst's Swiss Ephemeris documentation (swisseph.htm 2.10.03) and its information page.
- Scholarly or institutional: MacTutor (University of St Andrews) on Hipparchus; the Internet Encyclopedia of Philosophy on Hellenistic astrology; the V&A catalogue record E.482-1934; John McLeod's Pagat.com.
- Secondary and practitioner sources, attributed in the text as one position: Sherryl E. Smith's Tarot Heritage (seven pages), The World of Playing Cards (five pages), Robert M. Place's blog, Giordano Berti's Sola-Busca site, trionfi.com (a Wayback copy).
- Pointers only (English Wikipedia raw text, reported as "English Wikipedia, citing ..."): Tarot, Rider-Waite Tarot, Cipher Manuscripts, Axial precession, House (astrology), Hellenistic astrology, Zodiac. Chinese Wikipedia (Traditional canonical URLs, simplified view) for Chinese wording only: 韋特塔羅牌, 塔羅牌, 黃金黎明協會, 歲差, 黃道帶, 印度占星術.

**Could not open** (also in each `ATTRIBUTION.md`): the Met essay on tarot (bot checkpoint, 429), the Morgan Library pages (403), trionfi.com directly (read from the Wayback Machine), Brill (Gansten 2023 on Valens and Porphyry houses, 403), Springer (Britton 2010 on the introduction of the zodiac, client challenge), the Encyclopaedia Iranica "Zodiac" (403), the Scribd copy of K. Frank Jensen's article on the early Waite-Smith editions. **Never reached:** Decker, Depaulis and Dummett (1996), Decker and Dummett (2019), Pratesi's articles, Kaplan's *Encyclopedia of Tarot*, Dummett and McLeod (2004), North (1986), Holden (1996), Ptolemy's *Almagest* itself. Every sentence that rests on one of them says "English Wikipedia, citing X" or "reported by Y", and the cite names the work as "not opened".

## Entries dropped, and why

| Candidate | Why it is not there |
|---|---|
| Any claim about validity of astrology or tarot | Brief: the app never makes one; the README disclaimer is the place. |
| Hipparchus's own precession rate | MacTutor gives 46 arcseconds a year in one paragraph and one degree per century (36 arcseconds) in another. Only Ptolemy's 36 arcseconds is used, with the Almagest passage quoted by Wikipedia. |
| Who first described the Porphyry and Campanus house methods, and the first publication of Placidus | Rest on Gansten (2023, blocked) and North (1986, not opened); English Wikipedia's Placidus lines carry a "failed verification" tag. Only the Campanus remark is kept, as "English Wikipedia, citing North". |
| A Chinese Wikipedia sentence that Greek astrology used the sidereal zodiac | It contradicts Ptolemy's definition read in Ashmand (Book I chapter XIV); not used. |
| A Chinese Wikipedia sentence that Etteilla first used "major arcana" and "minor arcana" | The sentence confuses Alliette with Paul Christian and the article warns of poor translation. The V&A catalogue note (1850s occult circles) is used instead. |
| Gringonneur's cards of 1393, the Baldini or Mantegna sets | Waite's own account, which he says was disputed in 1848; outside tranche 1 and needs a modern source. |
| The Visconti-Sforza decks, the Marseille tradition, Pamela Colman Smith's life | Different decks or persons, not a group of the built-in deck; Smith's part is in `rws-deck`. |
| The dates of the name *tarocchi* | Sources disagree; already left out of the pilot's terms. |
| Kidinnu's supposed knowledge of precession, Babylonian precession | The IEP says Schnabel's theory was refuted by Neugebauer; English Wikipedia calls such claims unsupported. A claim of that kind needs a source I could open. |
| Ptolemy's rejection of the twelve "places" | It concerns what the places are for (subject matter), so P2 drops it. |
| Elements, modalities, rulerships, any "nature" of a sign or planet | P2, as in the first tranche. |

## Self-check against the writer tests (plan 5.1)

Legend: **y** passes; **-** does not apply; **b** a claim about the past with its source (test 3). Test 1: true for anyone. 2: no will, should, signals, good, bad, strong or weak. 3: sourced. 4: symbolism only as an attributed report. 5: names glossed, no subject matter. 6: nothing of a planet's nature.

| Entry | 1 | 2 | 3 | 4 | 5 | 6 | Certainty | Sources and notes |
|---|---|---|---|---|---|---|---|---|
| rws-deck | y | y | b | - | y | - | documented | Waite (3 places), WOPC, Tarot Heritage, V&A, the pack. The date is given as three sources give it (Dec 1909, 1909, 1910). |
| tarot-game-origin | y | y | b | - | - | - | documented | Pagat, Tarot Heritage, WOPC, trionfi.com, English Wikipedia. The first written mention is given as 1442 (Ferrara) and 1440 (Florence), sources disagreeing. |
| tarot-suits | y | y | b | - | y | - | documented | Pagat, WOPC (two pages), Tarot Heritage, Waite. The step from polo sticks to batons is said to rest on likeness, no document. |
| tarot-major-arcana | y | y | b | y | - | - | documented | Pagat, Tarot Heritage (two), WOPC, V&A, Waite. Names no trump. |
| tarot-court-ranks | y | y | b | - | y | - | documented | WOPC (two), Tarot Heritage (four pages), Waite. No subject matter of any rank; the Golden Dawn's "most powerful court card" line was again left out. |
| pictorial-key | y | y | b | - | - | - | documented | Waite (four places), WOPC, V&A. Reports what Waite says his book is for; no divinatory meaning quoted. The 1911 date of some sources is not used (no source opened). |
| strength-justice | y | y | b | y | y | - | documented | Waite's sentence, WOPC, V&A, Tarot Heritage, English Wikipedia (Jensen not opened). The reason is given as unknown from Waite and as one author's account. |
| egyptian-origin | y | y | b | y | - | - | disputed | Waite, Tarot Heritage, WOPC, English Wikipedia (Decker, Depaulis, Dummett not opened). Positions with holders, no verdict. |
| sola-busca-link | y | y | b | y | - | - | disputed | Tarot Heritage, Place, Berti, WOPC, V&A. The sources differ on how and when; none cites a document. |
| golden-dawn-correspondences | y | y | b | - | - | - | disputed | Tarot Heritage (three pages), English Wikipedia (Decker and Dummett 2019 not opened), Waite. Names Westcott and Sprengel only as the positions of others. |
| precession-two-zodiacs | y | y | b | - | - | - | documented | MacTutor, English Wikipedia, Swiss docs, Chinese Wikipedia. |
| tropical-sidereal-traditions | y | y | b | - | - | - | documented | Ashmand's Tetrabiblos (quoted), Swiss docs (two sections). The Fagan/Bradley account rests on the Swiss docs alone. |
| ayanamsa-lahiri | y | y | b | - | - | - | documented | The 1955 report (primary, OCR), Swiss docs. Strongest of the Western entries. |
| house-system-names | y | y | b | - | y | - | documented | Swiss docs, English Wikipedia (North 1986 not opened). **Thinnest:** one real source; the Koch and Campanus attributions are marked as differing. |
| swiss-ephemeris | y | y | b | - | - | - | documented | Swiss docs, Astrodienst's information page, ADR-0051 and ADR-0057. The DE431 and DE441 statements come from two Astrodienst pages that differ by date; both are reported as such. |
| babylonian-hellenistic | y | y | b | - | - | - | disputed | IEP, English Wikipedia (Hellenistic astrology, Zodiac; Britton and Holden not opened), Swiss docs. Positions with holders, no verdict. |

Things I changed while checking: a first draft of `rws-deck` said the deck was "long called Rider-Waite *because* the publisher's name went on it" (causal; now two separate facts); `tarot-suits` first said the English names were "Waite's own choice among several" (no source; removed); `pictorial-key` first described the Preface as aimed at "claims about the source of the cards" (Waite says the history of the cards, written by one school); `tarot-game-origin` credited the 1637 rules to Pagat (Pagat only lists the game; trionfi.com and English Wikipedia say it); the Western ICRC cite first claimed every number was read twice (one was read once, now stated); the P2 lint caught 会 in 多明我会, 委员会 and 理事会 (the Chinese now writes Dominican, Calendar Reform Committee and Council of Scientific and Industrial Research in Latin letters); the first Chinese draft of the tarot entries also used 王牌 for trumps and invented a Chinese rendering of Filippo Maria Visconti, both corrected.

## zh-CN renderings that are NOT settled (for `docs/WORDING-REVIEW.md`, merged by the orchestrator)

1. **Names of people left in Latin letters:** Antoine Court de Gébelin (Chinese Wikipedia prints 安托万·考特), Etteilla (Chinese Wikipedia: 让-巴蒂斯特·阿利埃特, which is the name Alliette), Éliphas Lévi, William Wynn Westcott, Kenneth Mackenzie, Anna Sprengel, Israel Regardie, Franco Pratesi, Robert M. Place, Giordano Berti, Sherryl E. Smith, John McLeod, Cyril Fagan, Donald Bradley, N. C. Lahiri, M. N. Saha, S. B. Dixit, Dieter Koch, Alois Treindl, Steve Moshier, Placidus de Titis, Johannes Müller (Regiomontanus), Giovanni di Campani, Walter Koch, Friedrich Zanzinger, Heinz Specht, Wendel Polich, A. P. Nelson Page, John P. Britton, Holden, J. D. North, Filippo Maria Visconti.
2. **Names used in Chinese because a source prints them:** 喜帕恰斯 (Hipparchus), 托勒密 (Ptolemy), 《天文学大成》 (the Almagest), 帕梅拉·科尔曼·史密斯 appears only as 史密斯 plus Latin letters, 威廉·莱德父子公司 (Chinese Wikipedia; the first-tranche term says 莱德), 索拉·布斯卡 (Chinese Wikipedia), 维斯孔蒂 (Chinese Wikipedia prints both 维斯孔蒂 and 维斯康蒂) and 斯福扎 (Chinese Wikipedia prints 斯福扎; I first wrote 斯福尔扎).
3. **Standard Chinese names not found in any source read:** 马穆鲁克, 佛罗伦萨, 贝加莫, 巴塞尔, 孟菲斯, 迦勒底人, 赫尔墨斯, 旬星 (decan), 角宿一 (Spica), 马球杖 (polo sticks), 塞琉古, 柯尼斯堡, 措利孔 (Zollikon).
4. **Terms of art:** 主牌 (not 王牌) for trumps, to match the headword `tarot:trump`; 吃墩游戏 (trick-taking game); 入宫图 for ingress charts (my rendering; no source read); 角秒 for arcseconds; 二十七宿 for the nakshatras (the report's Sanskrit term is in Latin letters in the English text); 释述本 for the Greek paraphrase of Proclus.
5. **Institutions in Latin letters because the lint refuses 会:** Calendar Reform Committee, Council of Scientific and Industrial Research (the same decision as the Western pilot's IAU and ICRC; a lint exception for 委员会, 理事会 and 联合会 would let the full names stand). 多明我会 is written Dominican for the same reason.
6. **Titles of works in Latin letters:** *Le Monde primitif*, *Tetrabiblos*, *Suryasiddhanta*, *Indian Astronomical Ephemeris*, *Occult Review*. 《塔罗图解关键》 is offered as the usual rendering of *The Pictorial Key to the Tarot* in `pictorial-key` (no source read prints it).
7. **岁差值 / 阿亚纳姆萨:** the entries use the app's 岁差值 and the first tranche's 拉希里岁差值; Chinese Wikipedia's 阿亚纳姆萨 is cited for the usage only.

## Entries the owner should look at first

1. **`sola-busca-link`** and **`golden-dawn-correspondences`**: the two disputed entries that rest on secondary and practitioner writers (Place, Berti, Tarot Heritage) and on English Wikipedia's account of books I could not open. Check that the positions are put fairly and that "no verdict" holds. The Golden Dawn entry names Westcott and Sprengel, with an invention claim attributed to Decker and Dummett as reported by English Wikipedia: strike it if that is too strong for a built-in guide.
2. **`egyptian-origin`**: Waite's refutation is quoted in `sources[].quote` ("pillars of sand"). The entry reports it as Waite's position, next to the playing-card historians' view; judge whether that reads as a verdict.
3. **`rws-deck`** and **`pictorial-key`**: the dates (Dec 1909, 1909 and 1910) are given as the sources give them. A person with Kaplan's book or Jensen's article could settle the first issue and the first edition of the Pictorial Key.
4. **`house-system-names`** and **`tropical-sidereal-traditions`**: the thinnest-sourced of the Western set (the Swiss docs carry nearly all of it).
5. **`swiss-ephemeris`**: states that the library moved to DE441 in May 2026 on Astrodienst's information page while the 2.10.03 manual still says DE431; check the wording against the version you ship.

## Open questions

1. **Is "disputed" right for `sola-busca-link`?** All sources agree on the likeness of some cards; they differ on route, date and directness, and none cites a document. If the owner prefers, it could be `unknown` ("no source known that shows she saw the deck").
2. **Lint exception for 会 in institution names** (委员会, 理事会, 联合会, 多明我会): add them to `except` in `packages/core/src/guides/p2-words.ts`, or keep Latin letters?
3. **A claim of validity** is deliberately absent from both guides. If the owner wants one neutral sentence at method level (plan section 6, "sensitive items"), it needs a source the drafter can open and the owner's wording.
4. **The independent second pass** (plan 5.2 rule 6) has not happened; `checked_by` is empty. The mechanical check above (URLs and quotations) is not the same.
5. **The failing pinned test** in `apps/server/src/guides/tarot-glossary.test.ts` (above).
