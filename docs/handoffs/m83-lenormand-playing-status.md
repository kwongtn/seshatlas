# M8.3 status: the Lenormand and playing-card glossaries

Decision record: [ADR-0082](../adr/0082-built-in-guides.md). Authors' guide: `docs/GUIDE-PACKS.md`. Model and habits: `docs/handoffs/m83-pilot-status.md`.
Built 2026-11-08. SPEC.md, README.md, `schemas/`, `docs/WORDING-REVIEW.md` and `docs/IMPLEMENTATION.md` were not touched, and `corepack pnpm i18n:zh-tw` was not run, so `i18n:zh-tw --check`
fails until the orchestrator regenerates the shared table (expected). Nothing was placed on a screen. Both guides ship as drafts by an agent; the independent second pass (`checked_by`) has not happened.

## What shipped

| Guide | Scope | Terms (en and zh-CN each) | Files | Commit |
|---|---|---|---|---|
| `lenormand-glossary` 1.0.0 | `lenormand` | 12 | `guide.yaml`, `terms/en.yaml`, `terms/zh-CN.yaml`, `ATTRIBUTION.md` | `e675964` |
| `playing-cards-glossary` 1.0.0 | `playing-cards` | 6 | the same four | `a2bcdd3` |

- 18 terms, 36 items. Each item has `review: { status: draft, drafted_by: agent, date: "2026-11-08" }` and 2 to 6 sources (all `accessed: "2026-11-08"`); no `quote` is used, so there was no quotation to check by script.
  Every phrase that a `cite` puts in quotation marks (for example "reflect 1+5 and 2+4", "a card landing in its own house", "materials on other cartomancy decks") was checked by script against the fetched text.
- `seshatctl pack validate <absolute path>` says valid with 0 errors and 0 warnings for both. `packages/packs/guides.test.ts` passes (the pilot, the other agents' guides and these two); `apps/server/src/packs` passes (5 files, 36 tests).
- **`lenormand-glossary` names only the deck `petit-lenormand-36` in `targets`.** I first also listed the three Lenormand spreads (`grand-tableau-9x4`, `grand-tableau-8x4-4`, `lenormand-box-9`); the gate gave `GUIDE_TARGET_DORMANT` warnings because it passes the installed decks only, so
  I removed them. The terms are about those spreads; when the gate is given the built-in spreads too, the three targets can come back.
- Both folders were built outside the tree and moved in only after `seshatctl pack validate` was clean, per the orchestrator's rule. An earlier half-written copy had been in the tree for a short while; it was moved out at once.

## Term ids (the web agent places hints from these)

`lenormand:petit-lenormand`, `lenormand:game-of-hope`, `lenormand:inset`, `lenormand:grand-tableau`, `lenormand:house`, `lenormand:own-house`, `lenormand:significator`, `lenormand:pair`, `lenormand:adjacent`,
`lenormand:knighting`, `lenormand:mirroring`, `lenormand:box`.

`playing-cards:cartomancy`, `playing-cards:suit`, `playing-cards:rank`, `playing-cards:court-card`, `playing-cards:joker`, `playing-cards:of-a-kind`.

Where the app's words are: `lenormand:house` (facts column "House", "House {house}, {name}"), `lenormand:own-house` (column "In its own house"), `lenormand:significator` (wizard step, facts caption), `lenormand:adjacent` (captions "Adjacent pairs", "Diagonal pairs"),
`lenormand:knighting` ("Knight-move pairs"), `lenormand:mirroring` ("Mirror pairs"), `lenormand:inset` (card chooser placeholder), `lenormand:grand-tableau` and `lenormand:box` (spread names), `playing-cards:court-card` ("Court cards (J, Q, K)"),
`playing-cards:joker` ("Jokers"), `playing-cards:of-a-kind` ("Ranks laid more than once", Pair, Three of a kind), `playing-cards:suit` and `playing-cards:rank` (facts columns, chooser).

## The sources

**Read and used** (each term lists the ones it rests on; `ATTRIBUTION.md` of each guide has the table):

- Helen Riding, "Lenormand dictionary" (blog): "A new identity", "Who's your grandaddy?", "Lenormand suits", "Meet Johann Kaspar Hechtel", "This picture of hope", "Lenormand significators", "Lenormand combinations", "Lenormand spreads". A researcher who names her museum and period sources; she quotes
  Decker, Depaulis and Dummett (1996), which I could not read myself.
- Benebell Wen, "The Lenormand: Nutshell Summary of the Petite Lenormand" (2013); Mary K. Greer, "The Petit Lenormand Tradition", "Lenormand Playing Card Inserts: Possible Sources" and the category page "Lenormand".
- Tina Gong, Labyrinthos: "Lenormand Houses", "More Lenormand Reading Techniques for the Grand Tableau - Knighting", "How to Read the Grand Tableau". Prisma Visions (two guide pages for the Green Glyphs Lenormand). Lenormand.io (one sentence on neighbours). The free opening of one Daily Oracle post.
- German Wikipedia "Lenormandkarten" and English Wikipedia "Marie Anne Lenormand" (pointers only).
- John McLeod, Pagat.com: "Games played with French suited cards" and "Poker Hand Ranking". Dictionary.com (Collins and Random House text): cartomancy, -mancy, court card, face card, joker.
- Chinese Wikipedia (usage only): 占卜方法列表, 扑克牌, 鬼牌. Seshatlas itself: the two deck packs and their ATTRIBUTION, the three Lenormand spreads, `lenormand.ts`, `grid.ts`, `playing-cards.ts`, and the web catalogs.

**Read, not used for any claim:** the 1799 *Humoristische Blätter für Kopf und Herz* and Will and Nopitsch's *Nürnbergisches Gelehrten-Lexicon* (1805), both as OCR text on archive.org (the 1799 OCR is too garbled to quote; Will lists Hechtel's works and not the game); O'Donoghue's 1901 British Museum
catalogue (no entry for the game found in the text); the IPCS introduction; the opening of Greer's "Origins of Divination with Playing Cards"; Wikipedia's Chinese articles' sections on history and symbolism (they contain unfounded claims such as 52 cards for 52 weeks).

**Could not open:** the British Museum entry for the Game of Hope and the Tarot History forum thread (HTTP 403); the r/Lenormand wiki page on mirroring (HTTP 403, then a bot check); the paid parts of The Daily Oracle's posts on houses, knighting, mirroring and the Game of Hope; English Wikipedia's article title "Game of Hope" (404); the printed works
(Hoffmann and Kroppenstedt 1972, Decker, Depaulis and Dummett 1996, Dummett). **No Chinese source on the Petit Lenormand exists in what I could reach** (Chinese Wikipedia has no article, and the searches I ran found nothing relevant), so the Chinese Lenormand text rests on the same
facts as the English and on the app's own interface words. That is weaker than "written from Chinese usage", and the owner should know it.

Effect: `lenormand:mirroring` says openly that the sources give no single rule for a grid; no term gives a "first used" date; the origin of the name *Lenormand* is stated only as far as the sources agree.

## Terms I dropped, and why

| Candidate | Why it is not there |
|---|---|
| Jumper, "card that jumped out" | No source read defines it (same as the tarot pilot). |
| Line of cards (3, 5, 7 or 9) | Sources I read give the line of three and five (Riding, Wen) and not seven or nine; the app's `lenormand-line` is a general spread that the spreads guide covers. |
| Grand Jeu (54 cards) as a term | The app does not show it. It is named inside `lenormand:petit-lenormand`. |
| Person cards and object cards (Personenkarten, Sachkarten; German Wikipedia) | A sorting of the cards by what each one shows is the traditional subject matter of a card. |
| What each house is for; Treppner's timing and location by house; "near and far"; "cards eat, diminish, cut or cancel"; "emphasis in its own house" | All interpretation. The house term reports that authors give each house a subject and does not list one. The sentence of Riding about the own house is left out in the same way. |
| Facing (the direction a figure looks) | The one source read (Riding) says she does not use it; none defines it mechanically. |
| Distance from the significator (Chebyshev, Manhattan) | These are the app's two metrics, not a word of the tradition; the sources tie nearness to the strength of an influence, which is meaning. If it needs a hint it belongs in `help.app.*`. |
| Lenormand's life, the Hechtel biography, the 1846 deck, the Biribissi boards | Background tranche; sources for them are in `ATTRIBUTION.md` and the notes above. |
| Pip card, piquet pack of 32 cards, Etteilla's method | Not shown by the app; history for the background tranche. |
| Red and black as a term | Folded into `playing-cards:suit` (the facts table has "Red and black" as a caption only). |
| Meanings of the suits, 52 cards as 52 weeks | Meaning and unfounded numerology (Chinese Wikipedia); the English names of the suits and their derivation (quoted by Riding from 1816 and 1848 books) are history for the background tranche. |
| A date for the joker | One source (Pagat) only; two must agree. |

## Self-check against the writer tests (plan 5.1), term by term

Legend: **y** passes; **-** does not apply; **b** a claim about the past or a tradition, allowed in a term only to name or place the word, with its source (test 3). Test 1: true for anyone who draws or lays this. 2: no will, should, signals, good, bad, strong or weak about a card or placement.
3: sourced. 4: symbolism only as an attributed report. 5: a name is glossed literally; no traditional subject matter. 6: no "nature" of a star or planet.

| Term | 1 | 2 | 3 | 4 | 5 | 6 | Sources and notes |
|---|---|---|---|---|---|---|---|
| lenormand:petit-lenormand | y | y | b | - | y | - | Wen, Riding (3), German Wikipedia, deck pack. The name's origin is stated as far as Wen and Riding agree; no date |
| lenormand:game-of-hope | y | y | b | - | y | - | Riding, German Wikipedia, Daily Oracle (free opening). **Authors differ on maker and date**; named, no verdict |
| lenormand:inset | y | y | y | - | y | - | German Wikipedia, Riding, Greer (2), Pagat. A deck whose queens differ is reported as such |
| lenormand:grand-tableau | y | y | y | - | y | - | Wen (three layouts), both Wikipedias, Riding, the app's spreads |
| lenormand:house | y | y | y | - | y | - | Labyrinthos (2), Prisma Visions, the app. Says that authors give each house a subject and lists none |
| lenormand:own-house | y | y | y | - | y | - | One phrase of Riding, the app. **Thin**: the definition follows from the house rule |
| lenormand:significator | y | y | b | - | y | - | Riding, Wen, Prisma Visions. Leaves out which of the Man and Woman cards goes with whom: Wen and the Labyrinthos Grand Tableau article give opposite assignments |
| lenormand:pair | y | y | y | - | y | - | Greer, Riding, Labyrinthos. Leaves out Wen's and Riding's grammar of nouns, verbs and adjectives |
| lenormand:adjacent | y | y | y | - | y | - | Lenormand.io (one sentence), Riding, Labyrinthos, Wen, Prisma Visions, the app's `grid.ts`. **Thin** |
| lenormand:knighting | y | y | y | - | y | - | Labyrinthos, Prisma Visions, Wen. The three authors agree on the move and differ on the start. What the technique "reveals" is left out of all three |
| lenormand:mirroring | y | y | y | - | y | - | Riding, Wen, the app. **Thinnest**: no source gives the grid rule; the term says so |
| lenormand:box | y | y | y | - | y | - | English Wikipedia (pointer), Riding, Prisma Visions, Labyrinthos, the app. Authors differ on whether the centre is named beforehand |
| playing-cards:cartomancy | y | y | b | - | y | - | Collins via Dictionary.com, Greer. Greer is cited only for the wider use of the word |
| playing-cards:suit | y | y | b | - | y | - | Pagat, Greer, zh.wikipedia for names. The late fifteenth-century date rests on Pagat alone and is attributed to it |
| playing-cards:rank | y | y | y | - | y | - | Pagat, the app |
| playing-cards:court-card | y | y | y | - | y | - | Collins, Dictionary.com, Pagat. No court-rank subject matter |
| playing-cards:joker | y | y | b | - | y | - | Pagat, Dictionary.com. Pagat's mid-nineteenth-century date is **not** used |
| playing-cards:of-a-kind | y | y | y | - | y | - | Pagat (poker). Defines the count, not a hand |

Things I changed while checking, so the next drafter sees the failure modes: "the app lets **you** enter a card" (English lint, "you"); a Chinese sentence with 这**会**给解读增添什么 and one with 牌上**会**印 (the lint flags 会 anywhere in a word that is not on its exception list; both rephrased); the three Lenormand spreads in `targets` (gate warning, see above);
"Petit means small" was not stated because no source I read says it (German Wikipedia puts "small" in quotation marks for the 36-card deck); an alias "扑克牌嵌图" had no source and was not kept; the phrase "the 'Spiel der Hoffnung' cards" in a cite had a typo in the source (Hoffnüng) and was reworded so that no quotation is wrong.

## Chinese renderings that are NOT settled (for `docs/WORDING-REVIEW.md`; I did not edit that file)

Lenormand:

1. **雷诺曼** as the headword for the deck is the app's word ("雷诺曼（36张）"). 勒诺曼, 雷诺曼卡 and 雷诺曼牌 are common elsewhere; none was in a source I could read. **Marie Anne Lenormand** and every author named in the text (Riding, Wen, Greer, Labyrinthos, Prisma Visions, McLeod, Decker, Depaulis, Dummett, Hechtel, Bieling, Steinbach) stay in Latin letters.
2. **希望之戏** for *Das Spiel der Hoffnung / Game of Hope* is my rendering; no Chinese source was found. Alternatives: 希望游戏, 希望之局.
3. **扑克牌对应** for *inset* is the app's phrase; the tradition's word is not settled in Chinese. The card chooser says 扑克牌对应; the deck description says 其扑克牌对应.
4. **大牌阵** for *Grand Tableau* is the app's spread name. No Chinese source seen.
5. **宫位** / **第 n 宫** for *house* is the app's word. It is also the word for the houses of Western astrology and the palaces of 紫微斗数; the three guides will use it for three different things. Decide whether the Lenormand houses need a different word (for example 牌位 or 屋).
6. **在自己的宫位** is the app's column name.
7. **代表牌** for *significator / signifier* is the app's word and matches the tarot glossary. Riding's other names (charged card, key card, focus card, theme card, topic card, person card) are left in English. "Charging" is explained, not translated.
8. **牌对**, **相邻牌对**, **对角牌对**, **马步（骑士步）**, **镜像** are the app's captions. "走 L 形" for the shape of the knight's move is my wording. 马步 in Chinese chess is the horse's move; the app's own pairing 马步（骑士步）was kept.
9. **雷诺曼九宫格** for the 3x3 box is the app's spread name; 九宫格 is also used for other nine-cell grids. The centre position's name is left as **Focus** (the spread has no Chinese label for it).
10. **Card names in the text** (骑士, 三叶草, 船, 十字架, 男人, 女人) are the deck pack's; ADR-0038 says only 骑士, 三叶草 and 船 were approved by the owner by name.
11. The **names of the two Wikipedias and the "small" and "large" deck** (“小”/“大”牌组) are my rendering of German Wikipedia's „kleine" and „große".

Playing cards:

12. **纸牌占卜** for *cartomancy* is taken from Chinese Wikipedia's list of divination methods and from the deck pack's description. 扑克牌占卜 and 牌卡占卜 are also seen; no source read settles the choice.
13. **花色**, **点数**, **人头牌** are the app's words. The aliases **红桃**, **草花**, **小丑牌**, **百搭牌** are from Chinese Wikipedia (which gives 红心 as the main name and 红桃 as another). The German suit names **栎果, 绿叶, 红心, 铃铛** are Chinese Wikipedia's traditional forms converted to Simplified by me.
14. **K, Q, J** are written as letters because no source read settles 国王 / 王后 (皇后) / 侍从 (杰克) for the playing-card ranks.
15. **鬼牌** (deck card names "鬼牌（红）" and "鬼牌（黑）") against **大小王** (the facts-table row). Chinese Wikipedia says 大王 is the coloured joker and 小王 the single-colour one; the app's jokers are red and black, and the match is not stated anywhere. One word, or both, for the whole app?
16. **法国牌** for *French cards* is Chinese Wikipedia's literal gloss of *jeu de cartes français*.
17. **一对、三张同点、四张同点** as one headword is a list of the app's three words; **超过四张** is the app's “More than four”.

## Notes for the orchestrator

- **Possible overlap with the spreads guide** (scope `spreads`, written in parallel): `lenormand:grand-tableau` and `lenormand:box` define spread names that a spreads guide may also define. They are in different namespaces and scopes, so both can exist; keep one hint per place.
- **The same words exist in two guides:** `lenormand:pair` is a different thing from `playing-cards:of-a-kind` (the pair of poker); the Lenormand term says so. `lenormand:significator` is separate from `tarot:significator`.
- **`i18n:zh-tw` has not been run** for these two guides; both add new Simplified phrases.
- The merge chain uses one built-in guide per scope: `lenormand` and `playing-cards` each have one now. Backgrounds go into these folders as `background/<locale>.yaml`.

## Open questions for the owner

1. **Look first at** `lenormand:mirroring`, `lenormand:adjacent`, `lenormand:own-house` and `lenormand:game-of-hope` (thinnest or most disputed), then `playing-cards:cartomancy` (its Chinese wording rests on one Wikipedia list).
2. **The Lenormand authors are practitioners and a hobbyist researcher, not scholars.** The terms are worded as "X writes that" for that reason. The scholarly works (Hoffmann and Kroppenstedt 1972; Decker, Depaulis and Dummett 1996) were not available. Is that acceptable for a glossary, or should the structural terms wait for those?
3. **Chinese for the Lenormand terms has no Chinese source behind it.** Keep it as the app's interface words, or drop the Chinese file until a Chinese source is found?
4. **The word 宫位** (point 5 above) is shared by three traditions. One word, or a different one for the Lenormand houses?
5. **Spread targets.** Should the gate be given the built-in spreads and methods, so that a guide can list the spreads it is about?
