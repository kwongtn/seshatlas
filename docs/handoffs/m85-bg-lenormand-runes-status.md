# M8.5 background entries, tranche 1: Lenormand and runes

Written 2026-11-08 by an agent. Plan: `docs/ideas/m8-beginner-mode.md` sections 4.3, 5, 5.1, 5.2 and 6. Rules followed: `docs/GUIDE-PACKS.md`, ADR-0082, `docs/handoffs/m83-pilot-status.md`, `m83-lenormand-playing-status.md`, `m83-runes-spreads-status.md` (copy and avoid lists) and the habits of `m85-bg-tarot-western-status.md`.
SPEC.md, README.md, `schemas/`, `packages/core`, `apps/*`, `docs/WORDING-REVIEW.md`, `docs/IMPLEMENTATION.md` and the zh-TW conversion table were not touched. `corepack pnpm i18n:zh-tw` was not run: **the table needs regenerating** (new Simplified phrases).

## What shipped

| Guide | Version | Entries | Items (en + zh-CN) | Source items (en / zh-CN) | Distinct URLs | Quotations per locale | Certainty | Commit |
|---|---|---:|---:|---|---:|---:|---|---|
| `lenormand-glossary` | 1.0.0 to 1.1.0 | 6 | 12 | 40 / 40 | 19 | 3 (O'Donoghue 1901, public domain) | 4 documented, 1 disputed, 1 unknown | `f408e03` |
| `runes-glossary` | 1.0.0 to 1.1.0 | 7 | 14 | 32 / 34 | 16 (en), 17 (zh-CN) | 7 (Dickins 5, Tacitus in English 1 and in Latin 1; public domain) | 5 documented, 2 disputed | `2c06009` |

Both guides: `background/en.yaml` and `background/zh-CN.yaml` added (no zh-TW), `guide.yaml` version bumped to 1.1.0 (description and licence note updated; `locales` unchanged; `targets` unchanged because every deck, spread and term the entries name was already there or is a `term` target), `ATTRIBUTION.md` extended. Every entry has `review: { status: draft, drafted_by: agent, date: "2026-11-08" }`.
`seshatctl pack validate <absolute path>`: valid, 0 errors, 0 warnings, for both. `packages/packs` gate: 4 files, 129 tests passed. Server `src/guides src/packs`: 64 of 65 pass; **one test fails because of my Lenormand entries and I may not edit it** (below).
The repository citation check (`scripts/check-guide-citations.mjs --guide ...`, over terms and entries): Lenormand 29 URLs, 27 ok, 2 redirected (both in terms of the first tranche), 0 broken, 6 of 6 quotations found; runes 27 URLs, 23 ok, 3 redirected (two were mine and I changed them to the final URL), 1 blocked (a term's 萌娘百科 page), 0 broken, 22 of 22 quotations found. I also checked every quotation of my own by script against the text I fetched (`scratchpad/tools/lr-check.mjs`), the field limits, the disputed rule and a word scan for the English and Chinese P2 lists (including 会, 吉, 凶, 应该, 应当, 你 and 您 anywhere in a Chinese string): all clean.

**The failing server test.** `apps/server/src/guides/guides.test.ts` line 420 (`the scope-merged view > entries come from the first guide that has the target`) pins the Lenormand scope view to `name-origin` and `tableau-term` of a custom guide. The built-in `lenormand-glossary` now answers for targets the custom guide does not cover, so the view also holds `['grand-tableau-leaflet', 'lenormand-glossary']` and `['grand-tableau-9x4-origin', 'lenormand-glossary']` (the two spread-targeted entries). The expectation must gain those two rows (or the fixture must choose targets that the built-in entries do not cover). No other server test is affected by the runes guide.

## The entries

Ids are the same in both locales.

Lenormand (target `{ kind: deck, id: petit-lenormand-36 }` unless stated): `game-of-hope`, `playing-card-insets`, `name-lenormand` (disputed), `fixed-order`, `grand-tableau-leaflet` (target spread `grand-tableau-8x4-4`), `grand-tableau-9x4-origin` (target spread `grand-tableau-9x4`, certainty `unknown`).
The plan said about six and named five subjects; the Grand Tableau became two entries because the sources document the five-row layout (in the Game of Hope leaflet) and say nothing of the 9 by 4 layout.

Runes (target `{ kind: deck, id: elder-futhark }` unless stated): `elder-futhark`, `three-aett` (target term `runes:aett`, disputed), `elder-and-younger-futhark`, `rune-poems` (target term `runes:rune-poem`), `rune-divination-then` (disputed), `modern-rune-divination`, `runes-in-political-symbols` (the one sensitive line, ready for the owner to strike: delete that entry from both files and the two source rows in `ATTRIBUTION.md`).
The two `term` targets are my choice: the aett and the rune poems are groups and a text type, not a deck. If the Background UI shows only deck, card, spread and method entries on their pages, change both targets to the deck (one line each, both locales).

## Sources

**Read and used** (fetched with `curl -A "Mozilla/5.0"` and read; the full table with licences is in each `ATTRIBUTION.md`):

- *Lenormand.* F. M. O'Donoghue, *Catalogue of the Collection of Playing Cards Bequeathed to the British Museum by ... Lady Charlotte Schreiber* (1901; Internet Archive text), nos. 60 and 192 to 196. The English translation of the Game of Hope leaflet by Steph Myriel Es-Tragon for Tarot Professionals (2012; a PDF, read through macOS PDFKit; copyrighted, paraphrased only): the best source of the whole Lenormand job, because it is the nearest thing to the primary text. Helen Riding's blog (*Who's your grandaddy?*, *Meet Johann Kaspar Hechtel*, *Lenormand: A new identity*, *This picture of hope*, *Lenormand spreads*, *Lady Charlotte's gift*), Benebell Wen (2013), Mary K. Greer (two posts), John McLeod's Pagat.com (French and German suited cards), the OCR of *Humoristische Blätter für Kopf und Herz* (Bieling, 1799) on the Internet Archive, German Wikipedia (*Lenormandkarten*, *Große Tafel*, as pointers), English Wikipedia (*Marie Anne Lenormand*, *Johann Kaspar Hechtel*, as pointers), and the free openings of two Daily Oracle posts.
- *Runes.* Bruce Dickins, *Runic and Heroic Poems of the Old Teutonic Peoples* (1915; Internet Archive text; public domain): Introduction pp. 1 to 8 and the Appendix, the best source of the runes job. The Unicode Standard 15.0 section 8.7. Tacitus, *Germany* chapter 10, in the Oxford translation revised (Project Gutenberg #7524), and the Latin text on Latin Wikisource. Zoëga's Old Icelandic dictionary (rough OCR). Ralph Blum's own account in the Internet Archive scan *The New Book of Runes* (acknowledgements and chapters 1 and 2; copyrighted, paraphrased). The Gale text "Runes" on Encyclopedia.com. The Runeworker blog. The ADL Hate Symbols Database ("SS Bolts"). The Swedish National Heritage Board's page "Runstenar". English Wikipedia (*Elder Futhark*, *Runes*, *Runic magic*, *Rune poem*, *SS runes*, *Armanen runes*) as pointers, each sentence reported as "English Wikipedia, citing X". Chinese Wikipedia (*盧恩字母*, *塔西佗*, *日耳曼尼亚志*) for Chinese wording and one Chinese statement about the SS.

**Read, not used for any claim:** Lenormand.io's page on the Game of Hope (it says each card carries a verse, which the 1901 catalogue does not; not used), the Tarosophy Lenormand lesson 3 (a course text: "originally the cards never had meanings"; a sales claim, not used), the Wikimedia Commons file page of a British Museum Lenormand card, German Wikipedia's *Große Tafel* beyond the layout variants, the Armanen runes article beyond the date of List's book.

**Could not open:**
- *Lenormand:* the British Museum page for the Game of Hope (403), the Tarot History forum thread (bot check), the Morgan Library record (bot check), the University of Michigan page images of the catalogue (403; the Internet Archive text of the same book was read instead), a Cards and Crystals page (404), the Google Books API (daily quota). Weigel's *Neues Bücher-Lexicon* (1848), Will and Nopitsch (1805) and Meusel (1805) were not opened: the 1846 listing is cited as Riding quotes it. Hoffmann and Kroppenstedt (1972) and Decker, Depaulis and Dummett (1996) were not available. **No Chinese source exists for any Lenormand entry** (Chinese Wikipedia has no article); the Chinese keeps to what the English sources support and takes its words from the existing terms and the deck pack.
- *Runes:* two articles in the *Rheinisches Museum* on the *notae* of Tacitus (the server did not answer in two minutes), Britannica (403), the Holocaust Encyclopedia (504), the Danish and Swedish museum pages on the Vimose comb and the Kylver stone (closed or not found), other ADL pages (404). The works that English Wikipedia cites and I did not open: Symons (2020), J. B. Rives on the *Germania*, R. I. Page (2005), Ilkjær (1996), Looijenga (2004), Foote and Wilson (1970), Yenne (2010). Thorsson's *Futhark* (1984), Howard's *The Magic of Runes* (1980) and the other early rune-divination books were not available. Gundarsson's *Teutonic Magic*, read by the glossary drafter, was not available to me, so `three-aett` does not repeat his positions.

## Entries dropped, and why

| Candidate | Why it is not there |
|---|---|
| Lenormand: Marie Anne Lenormand's life as an entry of its own | Rests on English Wikipedia (a pointer) and the 1814 to 1833 titles it lists; the question the deck needs (whose name, and why) is in `name-lenormand`. |
| Lenormand: the 54-card Grand Jeu | One sentence in German Wikipedia only (the link to Etteilla), which `name-lenormand` reports as a position. |
| Lenormand: the Biribissi boards, Bilder-Lotto and the Game of the Goose as sources of the pictures | One blogger's observation (about two thirds of the images on Biribissi boards); no scholarly source opened. |
| Lenormand: the 1850 and 1854 decks, the Kohlmann and Mertz reproductions | From Riding's timeline alone; useful only as the two dates in `name-lenormand`. |
| Lenormand: the divination meaning of the Anchor in the c. 1850 pamphlet | A meaning (P2). |
| Lenormand: Kipper cards as a later form of the Grand Tableau | A blog claim ("traced to piquet") with no source. |
| Lenormand: Steinbach and traditional "schools", Treppner's timing | Ways of reading, not history of the deck; the significator term already says it. |
| Runes: the 24 runes one by one | The second tranche, after the owner has reviewed this one. |
| Runes: Odin's self-sacrifice and the myth of the origin of runes | A myth: it needs a primary translation (Hávamál) and a "traditional" label; Chinese Wikipedia tells it without a source. Candidate for the second tranche. |
| Runes: the Armanen runes of List as an entry | Only reached through the SS entry's source; I kept the political line to the ADL and the SS and dropped List and the 1902 vision to keep it short. |
| Runes: the date of the rune poems | The sources disagree: Dickins reads the Old English manuscript as 11th century at the earliest and the poem as older; English Wikipedia (citing Dobbie) says compiled in the 7th century. Only manuscripts and printings are given. |
| Runes: the origin of the word *merkstave* and Thorsson's nine runes | No dictionary or scholar found (the glossary says so). |
| Runes: runic magic in the Edda (*Sigrdrífumál* and *Hávamál*) | A different topic from divination; only Dickins's sentence on magic is used. |
| Runes: Bureus's *Adulruna*, Marby, Kummer, Spiesberger | Reached only through English Wikipedia's *Runic magic*; they concern magic, not divination. |
| Runes: a date for "modern rune divination" before the 1980s | The two sources I could open (English Wikipedia, the Gale text) and Blum's own account give the 1980s only; List's work of 1902 to 1908 is magic and is not claimed as divination. |

## Self-check against the writer tests (plan 5.1)

Legend: **y** passes; **-** does not apply; **b** a claim about the past with its source (test 3). Test 1: true for anyone who draws or lays this. 2: no will, should, signals, good, bad, strong or weak about a card, house or rune. 3: sourced. 4: symbolism only as an attributed report. 5: names glossed, no subject matter. 6: nothing of a "nature" of a rune or star.

| Entry | 1 | 2 | 3 | 4 | 5 | 6 | Certainty | Sources and notes |
|---|---|---|---|---|---|---|---|---|
| game-of-hope | y | y | b | - | - | - | documented | O'Donoghue (quoted), the Tarot Professionals translation, Riding (3 pages), the 1799 OCR, German Wikipedia, Daily Oracle, English Wikipedia (Hechtel). The date is given as the sources give it (1799, c. 1800). The leaflet's "favourable and unfavourable" cards were left out. |
| playing-card-insets | y | y | b | y | y | - | documented | O'Donoghue (quoted), the translation, Pagat (2 pages), German Wikipedia, Riding, Greer. Riding's remark that insets "help explain the cartomantic associations" is an attributed report and names no association. |
| name-lenormand | y | y | b | - | - | - | disputed | Riding (2), Wen, Daily Oracle, German Wikipedia, English Wikipedia, Greer. Positions with holders, no verdict. The word "marketing" is Wen's, in quotation marks. |
| fixed-order | y | y | b | - | - | - | documented | O'Donoghue (quoted), the translation, Riding, German Wikipedia, English Wikipedia, the pack note. The catalogue's remark that another 19th-century pack numbered differently is the point of the entry. |
| grand-tableau-leaflet | y | y | b | - | - | - | documented | The translation (one source for the layout itself), Riding, Daily Oracle (free opening), German Wikipedia. **The leaflet names a card to start from (29 for a woman, 28 for a man)**: reported as a procedure of the leaflet, with no meaning; the owner may prefer it out. |
| grand-tableau-9x4-origin | y | y | b | - | - | - | unknown | Riding, Wen, German Wikipedia, the translation. A negative claim about the sources read ("none says"), not about history. |
| elder-futhark | y | y | b | - | - | - | documented | Dickins (quoted), Unicode, English Wikipedia, the Swedish heritage board. Dates as each source gives them (3rd or 4th century; 1st; c. 160; c. 400; 400 to 700). The origin of the script is reported as debated. |
| three-aett | y | y | b | y | y | - | disputed | Dickins (quoted), English Wikipedia, Zoëga (OCR), Blum (paraphrased). Positions: family or eight; named from first letters or for gods. No subject matter of any group. |
| elder-and-younger-futhark | y | y | b | - | - | - | documented | Dickins (quoted), Unicode, English Wikipedia, the heritage board. Eighth or ninth century as each source gives it. |
| rune-poems | y | y | b | - | y | - | documented | Dickins (quoted), English Wikipedia (2 pages). Labels the Elder Futhark names as reconstructions. Quotes no stanza and no rune name's gloss. |
| rune-divination-then | y | y | b | y | - | - | disputed | Tacitus (quoted in English and Latin), English Wikipedia (2 pages, citing Symons and Rives), Runeworker, Blum, Dickins (quoted). Positions with holders, no verdict. **Thinnest in the sense that the scholarly commentary is reached only through English Wikipedia.** |
| modern-rune-divination | y | y | b | - | - | - | documented | English Wikipedia (2 pages), the Gale text, Blum's own account, Runeworker. The two dated sources disagree on the year (1982, 1984) and agree on the decade. Gives no reading of any rune. |
| runes-in-political-symbols | y | y | b | - | - | - | documented | ADL, English Wikipedia, Chinese Wikipedia. Three sentences, no adjectives of judgement; the ADL's own warning about context is included. |

Things I changed while checking, so that the next drafter sees the failure modes: a first draft said the Game of Hope's translators "note that the leaflet gives no meaning for any single card" (it is Riding who says so; the translators only call the paragraph a simple story-telling means of fortune-telling); the quotation of the British Museum catalogue's address line ("Nürnberg, zu finden bei G. P. J. Bieling") did not match the OCR text ("Niirnberg"), so a clean phrase of the same sentence is quoted instead; Pagat's "standard pack" for Durak was first applied to Switzerland too (Pagat only says that a pack of the same composition is used for Jass), and Pagat's remark on the German deuce was first written as "ranks as the ace" (Pagat says it is thought of as an ace); the Chinese first put quotation marks around a paraphrase of Wen's "marketing" (only the English keeps her three words); the Tacitus quotation starts after the footnote marker "[68]" that the Gutenberg text puts inside the sentence; the ADL says runes are "pre-Roman", which the Unicode Standard and Dickins contradict, so that sentence is not repeated; the two URLs that the citation check showed as redirected (the heritage board, Chinese Wikipedia's *日耳曼尼亚志*) were changed to their final form.

## zh-CN renderings that are NOT settled (for `docs/WORDING-REVIEW.md`, merged by the orchestrator)

Lenormand (no Chinese source behind any of it):

1. **希望之戏** for *Das Spiel der Hoffnung* is carried from the first-tranche term (my rendering; alternatives 希望游戏, 希望之局). **纽伦堡** for Nuremberg and **大英博物馆** for the British Museum are the usual Chinese names (the first is already in the term); **拿破仑** for Napoleon is the usual name and is in no source I read.
2. **雷云** for the leaflet's *Thundercloud* (card 6); the deck pack's Chinese name for card 6 is 云.
3. **彩池**, **筹码**, **棋子** for the pot, the stakes (*marks*) and the marker of the leaflet's race game; **竞走游戏** for race game; **占卜游戏** for the leaflet's *game of oracles*. All mine.
4. **processional cross** is left in English with my gloss 行进队列中举的十字架 (the catalogue's words; no settled Chinese).
5. **Left in Latin letters** because no settled rendering is in a source: Marie Anne Lenormand (as in the terms), Johann Kaspar Hechtel, Bieling, Reiff, Coblenz, Reutlingen, Lady Charlotte Schreiber, O'Donoghue, Riding, Wen, Greer, McLeod, Etteilla, the German pack words *Daus*, *Skat*, *Zigeuner* and *Kipper*, and the German phrase *entspricht im Skatblatt*.
6. **扑克牌对应** (inset), **大牌阵** (Grand Tableau), **宫位** (house) are the app's words, as in the terms (the open question about 宫位 is already in the first-tranche notes).

Runes:

7. **古弗萨克 / 后弗萨克 / 氏族（aett）** are the glossary's words; **氏族 or 组** is still the owner's open choice (WORDING-REVIEW contradiction 1). **构拟** for *reconstruction* and **卢恩诗** follow the glossary.
8. **塔西佗** and **《日耳曼尼亚志》** (Chinese Wikipedia; the article's canonical title is the simplified 日耳曼尼亚志); **notae** is left in Latin.
9. **原始北欧语** for *urnordisk* / Proto-Norse (the Swedish heritage board's word; my rendering), **瑞典国家文物局** for the Riksantikvarieämbetet (my rendering), **色雷斯** for Thracian (not in any source), **古意大利字母** for Old Italic (Chinese Wikipedia's infobox), **伪符文** for *pseudo-runes* (my rendering), **符文石** / **符文片** for rune stones / ceramic counters, **神谕** for *oracle*, **掷符文** for rune casting, **正位 / 逆位** as the app's words.
10. **党卫队**, **新纳粹**, **白人至上主义** are the usual Chinese terms (the first two are in Chinese Wikipedia's 盧恩字母 lead); **Anti-Defamation League** and **Schutzstaffel** stay in Latin letters beside 党卫队.
11. **Left in Latin letters:** Sophus Bugge, Ole Worm, Hickes, Taylor, Wimmer, von Friesen, Ilkjær, Looijenga, Symons, J. B. Rives, R. I. Page, Foote and Wilson, Ralph Blum, Murray Hope, Allan W. Anderson, Stephen Flowers, Stephan Grundy, Nigel Pennick, Zoëga, Vimose, Kylver, Gotland, Funen, Schleswig, Friesland, Vadstena, Mariedamm, bracteate, Rök, Cotton Otho B x, Codex Sangallensis 878, Abecedarium Nordmannicum, long-branch, short-twig, Hermeticism, *Ynglinga saga*, Rimbert's *Life of Ansgar*, Common Germanic, Runeworker. **迪金斯** for Dickins is the glossary's rendering.

## Entries the owner should look at first

1. **`runes-in-political-symbols`**: the one sensitive entry, three sentences. Strike it if the wording is not right; nothing else depends on it.
2. **`name-lenormand`** (disputed) and **`rune-divination-then`** (disputed): check that the positions are put fairly and that "no verdict" holds. In the first, the 1846 and 1854 advertisements are reported through Riding only.
3. **`game-of-hope`** and **`grand-tableau-leaflet`**: both rest on the Tarot Professionals translation of the leaflet (a commercial publisher's 2012 PDF, copyrighted, paraphrased). It is the only source for the five-row layout; the Daily Oracle's free opening points the same way but its text is paywalled.
4. **`modern-rune-divination`**: the dated sources disagree on the year (1982, 1984); Blum's own account is read in a scan whose text does not print the author's name (the content and the Gale text identify it).
5. **`grand-tableau-9x4-origin`**: an honest "unknown" that says only what the sources read do not say.

## Open questions

1. Keep the political entry, or strike it? (Owner decision already given: include neutrally, the owner may strike.)
2. Do `term` targets (`runes:aett`, `runes:rune-poem`) show on the deck page, or should those two entries target the deck?
3. The server test at line 420 of `apps/server/src/guides/guides.test.ts` needs two more expected rows (above).
4. Is the leaflet's instruction on where to start (card 29 for a woman, 28 for a man) acceptable as history in `grand-tableau-leaflet`, or does it read as a significator rule?
5. The independent second pass (plan 5.2 rule 6) has not happened for these entries: `checked_by` is empty. The mechanical check (URLs and quotations) is not the same.
