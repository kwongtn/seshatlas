# M8.5 status: background entries, tranche 1, spreads and playing cards (`spreads`, `playing-cards`)

Plan: `docs/ideas/m8-beginner-mode.md` (sections 4.3, 5, 5.1, 5.2, 6). Contract: SPEC 6.10 and A.14; authors' guide `docs/GUIDE-PACKS.md`; pattern `docs/adr/0082-built-in-guides.md`. Written 2026-11-08 by an agent.
SPEC.md, README.md, `schemas/`, `packages/core`, `apps/*`, `docs/IMPLEMENTATION.md`, `docs/WORDING-REVIEW.md` and the zh-TW conversion table were not touched, and `corepack pnpm i18n:zh-tw` was not run
(the zh-TW table needs one regeneration after all tranche-1 guides land).

## What shipped

One `background/` folder in each existing guide (never a second guide for a scope), `en` and `zh-CN` only, every entry `review: draft` by an agent, `version` 1.0.0 to 1.1.0, `locales` unchanged, `ATTRIBUTION.md` extended
(a new section with the sources, the ones that could not be opened, and a pointer to this file). All entries target built-in packs that each guide already lists in `targets` (`playing-cards-52`; the spread ids in `spreads-glossary`).

| Guide | Commit | Entries | Sources per locale | Quotations per locale | `reports_dispute` per locale | Certainty |
|---|---|---:|---:|---:|---:|---|
| `spreads-glossary` 1.1.0 | `be957b7` | 7 | 26 | 5 | 3 | documented 2, disputed 1, unknown 4 |
| `playing-cards-glossary` 1.1.0 | `f6181c4` | 9 | 35 | 6 | 14 | documented 8, disputed 1 |

16 entries, 32 items. The brief asked for about 10 (spreads) and about 8 (playing cards): spreads is 7 because the two Grand Tableau entries were dropped (below), playing cards is 9 because Etteilla and the court-card names were each well sourced.
`seshatctl pack validate` (absolute path): valid, 0 errors, 0 warnings, for both. Gates before each commit: `packages/packs` 4 files, 129 tests pass; `apps/server` `src/guides` and `src/packs` 8 files, 65 tests pass (the spreads run had one failure, see "Tests outside my area").
The mechanical citation check (`scripts/check-guide-citations.mjs --guide <id>`, run on the installed guides): spreads 25 distinct URLs, all ok, 16 quotations all found (terms included); playing cards 37 distinct URLs, 36 ok and 1 redirected (the Dictionary.com `-mancy` URL of a
term written earlier, not mine), 12 quotations all found. That checks that a page exists and holds the quotation, not that it supports the sentence.

## Entry ids (same in both locales)

- `spreads` (7): `waite-celtic-method` (spread `celtic-cross-10`, method, documented), `celtic-and-ancient-labels` (`celtic-cross-10`, etymology, **disputed**), `lenormand-line` (`lenormand-line`, method, documented), `single-card-no-origin` (`single-card`),
  `three-card-no-origin` (`three-card`), `horseshoe-no-origin` (`horseshoe-7`), `cross-no-origin` (`cross-6`): kind history, certainty **unknown**.
- `playing-cards` (9, all target deck `playing-cards-52`): `arrival-in-europe`, `suits-by-region`, `joker-from-euchre`, `cartomancy-eighteenth-century` (history); `etteilla-1770` (provenance); `calendar-numerology-claims` (culture);
  `chinese-origin-claims` (history, **disputed**); `court-card-figures` (iconography); `why-jack` (etymology).

## How the sources were used

Method: every page was fetched with `curl -A "Mozilla/5.0"` (Wikisource through `action=raw` for the Chinese texts), read for the passage it supports, and every quotation checked by script against the fetched text (whitespace, punctuation and width ignored).
Quotations are only from public-domain texts (Waite 1910/1922; Chatto 1848; Ouyang Xiu, the *Liao shi* and Zhao Yi in classical Chinese), each with `quote_license: public-domain`; all are at least 40 Latin or 18 Chinese characters. Everything else (IPCS, The World of Playing Cards, Pagat, Universalis,
Greer, the Lenormand and tarot writers) is restated, not quoted. Chinese Wikipedia is a pointer only, and said so. `unknown` entries say plainly that no origin was found and name what was searched.

**Read and used.** A. E. Waite, *The Pictorial Key to the Tarot*, Parts I to III (English Wikisource; Part III in full: the Ancient Celtic Method, the 42-card and 35-card methods; Parts I and II searched for Celtic, horseshoe, single and three cards);
International Playing-Card Society (IPCS) FAQ "Playing-card History" pages 1 to 12, the pages "Joker", "Who are the people shown on cards?", "Why is the jack called a jack?", "Why does the ace outrank the king?" (read, not used) and "Connecting a deck of cards with the Bible";
The World of Playing Cards (the early-history timeline and the joker page; the suits page, its introduction only); John McLeod, Pagat.com ("French suited cards", "Euchre"); Thierry Depaulis, "Cartomancie" and "Etteilla", and René Alleau, "Cartes à jouer" (Encyclopaedia Universalis, free openings);
Mary K. Greer, "Origins of Cartomancy (Playing Card Divination)" (whole) and "The Petit Lenormand Tradition"; W. A. Chatto, *Facts and Speculations* (1848, Project Gutenberg, chapters I and V); Ouyang Xiu, *Guitian lu* juan 2; *Liao shi* juan 7; Zhao Yi, *Gaiyu congkao* juan 33; *Chayu kehua* juan 18 (read, not used);
Helen Riding's "Lenormand spreads" (whole; her Hechtel and "Who's your grandaddy?" pages were searched for layouts only); Benebell Wen's Petite Lenormand summary; German Wikipedia "Lenormandkarten" and "Große Tafel" (wikitext); Occult Encyclopedia, The Keystone and Amber on the Celtic Cross; Aeclectic Tarot's two book reviews; Mystic Ryst;
Chinese Wikipedia "葉子戲" and "扑克牌" (wikitext); the Es-Tragon translation of the Game of Hope leaflet (opened, introduction only, not used: the Lenormand guide holds it); a hobbyist paper on the introduction of cards to Europe (jducoeur.org).

**Read, not used for a claim:** the IPCS page on the ace above the king (a hedged guess, "my guess would be", no document); *Chayu kehua* (a Qing note that repeats Zhao Yi's reading); the Daily Oracle's free openings (used only to be reported as unproved, then dropped with the Grand Tableau entries);
the Wellcome Collection PDF (b28777323, a 401-page scan found by search; fetched, not read); Chinese Wikipedia's history section of 扑克牌, which says the pack descends from a simplified French tarot (contradicts every other source read).

**Could not open or find:** Labyrinthos pages on three-, five-, seven- and nine-card Lenormand spreads and on the Celtic Cross (HTTP 403 when tried for this tranche; cited by the earlier terms from their first read); Tarotoo's horseshoe page (404); a Squarespace article on Waite's "original" Celtic Cross (404);
the rest of the Universalis articles (paywall); the 《歐陽文忠公文集》 Sibu congkan copy of the *Guitian lu* (empty page; the Siku copy was used); Wang Shihan's *Tanshulu* (only quoted on Chinese Wikipedia); any scholarly work on the Celtic Cross, the Golden Dawn and Waite (Decker and Dummett, Kaplan, Place, Farley: not available);
the printed works of Dummett, Parlett and Depaulis; ctext.org (not used by rule). **No Chinese book or article on the Western spreads, the suits, the joker or cartomancy was found**; the Chinese entries on those topics rest on the same sources as the English ones. Only `chinese-origin-claims` rests on Chinese texts.

## Entries dropped, and why

| Candidate | Why it is not there |
|---|---|
| Spreads: the Grand Tableau in 9x4 and in 8x4 + 4 (two entries, written and committed in my draft, removed before the commit) | The Lenormand guide (`f408e03`) holds two better entries on the same spreads, `grand-tableau-leaflet` and `grand-tableau-9x4-origin`, built on the Game of Hope leaflet (British Museum, Es-Tragon translation). Mine rested on a Substack's free opening and practitioners and would have repeated or contradicted theirs. The lines (`lenormand-line`) stay, since no other guide covers them. |
| Spreads: the Lenormand 3x3 box | Only practitioner descriptions (Riding's "Square of Nine", Labyrinthos); no documented history to report. The glossary term `spreads:box` has the shape. |
| Spreads: the I Ching cast (`iching-cast`) | It has no layout and no positions; the history of the three-coin and yarrow methods is in `iching-glossary` (`yarrow-and-coin-dating`). |
| Spreads: Waite's 42-card and 35-card methods | Not built-in spreads. They are mentioned in `waite-celtic-method` and described nowhere. |
| Cards: the Florence decree and its date | The sources give 23 March 1375 (Alleau), 23 May 1376 (The World of Playing Cards) and 23 March 1376 old style, i.e. 1377 (the hobbyist paper). The entry says they differ and gives none. |
| Cards: the Chronicle of Viterbo (1379), the Gringonneur payment, Marco Polo, the Gypsies | One source each, or sources that call the claim discredited; no document read. |
| Cards: why the ace outranks the king | One IPCS page, and its author calls the dating a guess. |
| Cards: a meaning for any suit, the "suicide king", symbolism of the figures | Meaning or not sourced; the court-card entry reports only that the IPCS says the carried objects mark rank. |

## Self-check against the writer tests (plan 5.1), entry by entry

Legend as in the earlier status files: **y** passes; **-** does not apply; **b** a claim about the past or a tradition, with its source (test 3). Test 1: true for anyone who lays or draws this. 2: no will, should, signals, good, bad, strong or weak about a card or position. 3: sourced. 4: symbolism only as an attributed report. 5: a name is glossed literally; no subject matter of a position. 6: no "nature" of a star.

| Entry | 1 | 2 | 3 | 4 | 5 | 6 | Certainty | Sources and notes |
|---|---|---|---|---|---|---|---|---|
| spreads / waite-celtic-method | y | y | b | - | y | - | documented | Waite Part III (3 quotations). Describes the order and shape; the ten spoken phrases and descriptions are named and not repeated. "Earliest printed description that the sources read show" is a limited claim |
| spreads / celtic-and-ancient-labels | y | y | b | - | y | - | disputed | Waite; Occult Encyclopedia (unsigned wiki), a Substack, a tarot blog: all weak, all `reports_dispute`. No verdict. "None names a document older than Waite" is true of what was read |
| spreads / lenormand-line | y | y | y | - | y | - | documented | Riding, German Wikipedia (pointer), Wen. Present practice only; says no origin was found. **Thin** |
| spreads / single-card-no-origin | y | y | y | - | y | - | unknown | Waite (absence), Depaulis (Etteilla's own claim, free opening only), German Wikipedia. States the search |
| spreads / three-card-no-origin | y | y | b | - | y | - | unknown | Waite (absence), Greer quoting Melton 1620 (a tale; reported as a tale), German Wikipedia, Mystic Ryst (commercial, no source). **Thin** |
| spreads / horseshoe-no-origin | y | y | y | - | y | - | unknown | Waite (absence), two Aeclectic reviews (books not read), Mystic Ryst. **Thinnest**: nothing older than the reviews |
| spreads / cross-no-origin | y | y | y | - | y | - | unknown | Waite (quotation), Amber, German Wikipedia. The comparison with Waite's first six cards is stated as a possible link that no source makes |
| cards / arrival-in-europe | y | y | b | - | y | - | documented | WOPC (secondary, collectors' site), IPCS, Depaulis, Alleau. The IPCS "about 1350" is reported against the 1370s; the Mamluk route is called a reconstruction |
| cards / suits-by-region | y | y | b | - | y | - | documented | IPCS pages 2, 3, 4, 6; Pagat. Dates as the sources give them (IPCS c. 1470, Pagat late fifteenth century) |
| cards / joker-from-euchre | y | y | b | - | y | - | documented | Pagat (2 pages), IPCS (2), WOPC. Sources disagree on the decade (1850s, 1860s) and on the name's origin; each is attributed. No suit or meaning of the joker |
| cards / cartomancy-eighteenth-century | y | y | b | - | y | - | documented | Depaulis (free opening), Greer. They differ on how far back to count; both positions named |
| cards / etteilla-1770 | y | y | b | - | y | - | documented | Depaulis (2 pages), Greer, IPCS. Etteilla's own dates (1757, about 1750) are given as his claims. **Greer's primary texts not read** |
| cards / calendar-numerology-claims | y | y | b | - | y | - | documented | Chatto (2 quotations), IPCS (spot count 232), WOPC, Chinese Wikipedia (pointer). "Numerology laid on a pack that already existed" is the drafter's framing from the dates; the sources do not use the word |
| cards / chinese-origin-claims | y | y | b | - | y | - | disputed | IPCS, WOPC (quoting Carter 1931), Chatto, Ouyang Xiu, *Liao shi*, Zhao Yi, a hobbyist paper. The English sources say New Year's Eve; the *Liao shi* text read says the first month: both are reported. No verdict |
| cards / court-card-figures | y | y | b | y | y | - | documented | IPCS (2 pages). The guesses about legendary sources are the IPCS's "possible"; the objects carried are reported as marking rank, an attributed report |
| cards / why-jack | y | y | y | - | y | - | documented | One source (IPCS), which cites Cotton, Martin and Dickens. **Single source** |

Things I changed while checking, so the next drafter sees the failure modes: a first draft of `cartomancy-eighteenth-century` said the first use of playing cards for fortune-telling was parlour games; Depaulis says the games "seem to prepare the ground", so it was reworded.
"A London maker" became "a British maker" (the source says British). "Spearheads" and the French suit names are the IPCS's own words, not the Chinese Wikipedia's. A quotation of Dickens in `why-jack` had a typo in the IPCS page, so it became a paraphrase. A first draft of `lenormand-line` and of the Grand Tableau entries said German Wikipedia
lists the three-card spread *first*; it lists a day, week or month card first. "No seven-card method" in Waite was wrong: his 42-card method lays lines of seven, so the horseshoe entry says only that there is no horseshoe. The Chinese 会 hid in 多明我会 (rephrased 多明我派) and in 聚会, 学会 (rephrased, though the lint let them pass).
The URL of the *Guitian lu* page carried the wrong character at first (錄 for 録, the title the Wikisource API returns); the URLs were regenerated by script.

## Chinese renderings that are NOT settled (for `docs/WORDING-REVIEW.md`; the orchestrator merges them)

Spreads:
- **古老的凯尔特占法** for Waite's *An Ancient Celtic Method of Divination*: my rendering, marked as such in the text. The glossary and the pack use 凯尔特十字. **代表牌** for *Significator* follows the tarot glossary.
- **塔罗读牌人** (a tarot reader, for Amber's blog) and **牌戏史学者** (a historian of playing cards, for Depaulis): my wording. **黄金黎明协会** follows the tarot glossary.
- Left in Latin letters: Waite, Etteilla, Florence Farr, Occult Encyclopedia, Cameron M. Bailey, Amber, Helen Riding, Benebell Wen, Mary K. Greer, Corrine Kenner, Wilma Carroll, Llewellyn, Berkley, Mystic Ryst, Tarotoo, Aeclectic Tarot, John Melton and *Astrologaster*, Thierry Depaulis.

Playing cards:
- **马穆鲁克** (Mamluk), **多明我派** (Dominican; avoids the lint word 会), **加泰罗尼亚语**, **巴塞尔**, **佛罗伦萨**, **皮埃蒙特**, **伊斯坦布尔**, **纽卡斯尔**, **达勒姆**, **布鲁塞尔**, **阿姆斯特丹**: usual Chinese forms, none from a source read.
- **Suit names of the early packs:** 钱币、杯、剑、马球棍 (Mamluk and Latin) and 权杖、短棒、棍棒 (sceptre, baton, cudgel) are my renderings of the IPCS words; the tarot glossary uses 星币, 圣杯, 宝剑 for the tarot suits, so the two guides now use different words for coins, cups and swords. Decide one family.
- **栎果、绿叶、红心、铃铛** (German suits) come from Chinese Wikipedia via the earlier term; the IPCS says *hawk bells* and the text writes 铃铛. **矛头、心、三叶草、方块** are my rendering of the IPCS's *spearheads, hearts, trefoils, squares*.
- **鲁昂图样** (the Rouen pattern) is Chinese Wikipedia's 魯昂圖樣; **巴黎图样** is mine. **国际扑克牌协会** is the form in a Chinese Wikipedia reference. **鬼牌** is the app's word; **百搭牌** (wild card) follows the earlier term.
- **点子牌** for *Teen-tsze-pae* (dotted cards), **钱牌** (money cards, the title of a Chinese Wikipedia category) and **骨牌** (dominoes): the first is mine. Chatto's *Ching-tsze-tung* and *Seun-ho* are left in his spelling because the Chinese title and reign name were not checked (they may be the 《正字通》 and 宣和 of 1119 to 1125; not claimed).
- **特许** (a royal *privilège*), **版画商** (print seller), **职业看牌人**, **小册子** (chapbook), **抽签书** (a lot-book), **神谕书**, **命运书**: my renderings. **墩** (a trick) is the usual card-game word.
- **最大的王牌** (the highest trump) for the best bower; *Best Bower*, *Imperial Bower*, *Euchre*, *bower*, *poker*, *rummy* are left in Latin letters. **J** is written as a letter for the jack, as in the earlier terms.
- Left in Latin letters: Thierry Depaulis, René Alleau, Mary K. Greer, John McLeod, Pagat, The World of Playing Cards, Michael Dummett, Thomas F. Carter, Casanova, Etteilla and Jean-Baptiste Alliette, Court de Gébelin, Chatto, Petrarch, Boccaccio, Chaucer, Topkapi, all the names on the court cards (Charles, David, Caesar, Alexander, Judith, Pallas, Rachel, Argine, La Hire, Ogier, Hector, Judah Maccabee, Charlemagne, Ragnel, Aulus Hirtius, Argeia), *naibi*, *naipes*, *naibbe*, *naip*, *na'ib*, *ganjifa*, *Perpetual Almanack*.

## Tests outside my area

The first spreads run showed one failing server test, `apps/server/src/guides/guides.test.ts` "entries come from the first guide that has the target": the Lenormand tranche (`f408e03`) had added background to the built-in `lenormand-glossary`, which that test said had none.
It was not caused by this work; it was fixed by another agent's commit `b6c1d4d` before my second run, which was green (8 files, 65 tests). No test of `apps/*` pins the version or the entry count of `spreads-glossary` or `playing-cards-glossary`, as far as the runs showed.

## For the owner: what to look at first

1. **`spreads` / `celtic-and-ancient-labels`**: all three later sources are weak (an unsigned wiki, a newsletter, a tarot blog), and no scholarly work on Waite and the Golden Dawn could be read. Keep as a plain "not settled" entry, or wait for Decker and Dummett?
2. **`cards` / `chinese-origin-claims`**: the only entry that reads Chinese texts, and the only one with a discrepancy between sources (New Year's Eve against the first month). The reading of Ouyang Xiu as describing a dice game is mine from the text, and Zhao Yi is named as the opposite view; a person who reads classical Chinese should check both.
3. **`cards` / `calendar-numerology-claims`**: the label "a story, not a source" is the drafter's framing from dates and the IPCS's arithmetic; no source says "unfounded". It may be too strong for the title.
4. **`spreads` / `three-card-no-origin`** and **`horseshoe-no-origin`**: thin by design. The three-card entry reports a 1620 tale through Greer without reading Melton; drop that paragraph if a tale is not wanted as evidence.
5. **`cards` / `why-jack`** (single source) and **`etteilla-1770`** (Greer's items are reported, not checked).
6. The same unsettled-wording question as before: the two guides now use different Chinese words for the Latin suits (above).

## Open questions for the owner

1. Is a collectors' site (The World of Playing Cards) acceptable as the survey for `arrival-in-europe`, beside the IPCS and two Universalis openings? The scholarly books were not available.
2. Should the Grand Tableau also have a `spreads-glossary` entry, or is the Lenormand guide's pair enough (the active spreads guide answers first, so a person who chooses another spreads guide sees nothing on the Grand Tableau)?
3. The independent second pass (plan 5.2 rule 6) has not happened: `checked_by` is empty on every item. Quotations were checked by script, and the URLs by `scripts/check-guide-citations.mjs`; no second agent re-read the sentences against the pages.
