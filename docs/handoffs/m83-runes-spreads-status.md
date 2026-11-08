# M8.3 status: the runes glossary and the spreads glossary

Guides: `packages/packs/guides/runes-glossary/` (scope `runes`, commit `aa86cfc`) and `packages/packs/guides/spreads-glossary/` (scope `spreads`, commit `0871b42`). Both 1.0.0, locales `en` and `zh-CN`,
licence CC0-1.0, publisher `builtin`. Pattern and habits: [ADR-0082](../adr/0082-built-in-guides.md) and `docs/handoffs/m83-pilot-status.md`. Written 2026-11-08.
SPEC.md, README.md, `schemas/`, `docs/WORDING-REVIEW.md`, `docs/IMPLEMENTATION.md`, packages/core, apps/server, apps/web and the zh-TW conversion table were not touched.

## What shipped

- **Runes: 13 terms**, 26 items; 49 source entries in `en`, 60 in `zh-CN`; 4 short public-domain quotations of Dickins (1915) per language; 8 (en) and 9 (zh-CN) entries marked `reports_dispute`.
- **Spreads: 10 terms**, 20 items; 38 source entries in `en`, 44 in `zh-CN`; 3 short public-domain quotations of Waite per language; 5 `reports_dispute`.
- Every item is `review: draft` by an agent, has at least one source with `accessed` on every URL, and each guide has an `ATTRIBUTION.md` (sources and licences, sources that could not be opened).
  No `background/` entries (a later tranche), no `zh-TW` file (the app converts).
- **Checks.** `seshatctl pack validate <absolute path>` says valid with no warnings for both. `packages/packs/guides.test.ts`: 25 of 25. `apps/server` `src/packs`: 5 files, 36 tests pass.
  Every quotation was checked by script to occur verbatim (whitespace and curly quotes normalised) in the text that was fetched; term, short and body lengths, the English and Chinese P2 word lists
  (including 会 inside longer words), the Markdown refusals and the parity of term ids were checked by a scratch script before the validator ran. Biome on the one TypeScript file I touched: clean.
- **One edit outside the two folders: `packages/packs/guides.test.ts`.** The gate gave the install-time checks only the built-in decks as context, so a guide with `kind: spread` targets raised
  `GUIDE_TARGET_DORMANT` and failed. `installedDecks()` now loops over `decksDir` and `spreadsDir` (7 lines, same `parsePack` loop). The spreads glossary therefore keeps its nine spread targets
  with the real ranges (`cross-6` is `^0.1.0`, because that pack is at 0.1.0). The I Ching glossary dropped its method target for the same reason and can get it back with `methodsDir` in the same loop.
- **Tests outside my area now fail, as they already do since the Lenormand and playing-card guides landed.** `apps/server/src/guides/guides.test.ts` (4 tests) and `tarot-glossary.test.ts` (1) assume that
  `tarot` is the only built-in guide and that the scope `runes` has no guide (it is used as the "scope without guides" in the merged-view test). With the runes glossary the second assumption is
  false as well; use a scope no guide serves (for example `ziwei`). I did not edit apps/server.

## The final term ids (the web agent places hints from these)

Runes: `runes:rune`, `runes:futhark`, `runes:elder-futhark`, `runes:younger-futhark`, `runes:aett`, `runes:merkstave`, `runes:non-reversible`, `runes:rune-poem`, `runes:rune-name`,
`runes:inscription`, `runes:proto-germanic`, `runes:transliteration`, `runes:blank-rune`.

Spreads: `spreads:spread`, `spreads:position`, `spreads:single-card`, `spreads:three-card`, `spreads:cross`, `spreads:horseshoe`, `spreads:celtic-cross`, `spreads:line`, `spreads:grand-tableau`, `spreads:box`.

Where the app shows these words: `runes:aett` on `chooser.aett` and `facts.col.aett`; `runes:merkstave` on the orientation label of the rune deck (`facts.orientation`); `runes:non-reversible` on
`facts.cap.nonReversible` and `wizard.notReversible`; `runes:transliteration` on the sound column and the chooser placeholder; `runes:blank-rune` on the card named Blank (Wyrd); the spread terms on the spread names
in the library and the wizard (`browse.spread.*`, `wizard.spread`), `spreads:position` on the position list.

**Overlap to settle.** `lenormand-glossary` (already committed) has `lenormand:grand-tableau` and `lenormand:box`, and also `house`, `knighting` and `mirroring`. The brief asked me for the Grand Tableau and the box as
spread names, so `spreads:grand-tableau` and `spreads:box` exist, short, about the shape of the layout only, and they point readers to the Lenormand glossary for the terms of reading. I did **not** write knighting,
mirroring or house. If the owner wants one definition per word, drop either `spreads:grand-tableau` and `spreads:box` or the two Lenormand terms; nothing else depends on them (the term ids in each file's `see` stay inside that file).

## The sources

**Read and used** (each term lists the ones it rests on; the table in each `ATTRIBUTION.md` has the licences):

- Bruce Dickins, *Runic and Heroic Poems of the Old Teutonic Peoples* (Cambridge University Press, 1915; public domain), Introduction pp. 1 to 8, the figure of the alphabets, the Norwegian poem and the
  Appendix (archive.org scan; the OCR is rough, only clean sentences are quoted). The best source of the whole job: the original 24 letters, the three sets and the origin of the word *ætt*, early inscriptions,
  the 16-letter alphabet, the three rune poems, the Abecedarium Nordmannicum.
- The Unicode Standard 15.0, section 8.7 "Runic" (pp. 353 to 355): the futhark named from its first six letters, the transliteration, the younger futhark, long-branch and short-twig forms, some 6,000 inscriptions,
  direction of writing. The text extraction lost the glyphs þ, ï and ŋ, so the letters are cited from the pack and English Wikipedia as well.
- Kveldulf Gundarsson, *Teutonic Magic* (Llewellyn, 1990), 2002 electronic edition, pp. 14, 69 to 70, 96 to 97: *aettir* as "eights" or "families", the names of the three aettir, an argument that reversal has no meaning.
- Geir T. Zoëga, *A Concise Dictionary of Old Icelandic* (1910; public domain): *ætt*, *myrkr*, *stafr* (rough OCR; read, not quoted).
- Dictionary.com: *rune, futhark, inscription, Proto-Germanic, tableau, horseshoe*.
- A. E. Waite, *The Pictorial Key to the Tarot*, Parts I to III on English Wikisource (Part III sections 6 to 9 for the Ancient Celtic Method; Parts I and II searched for "Celtic Cross", which does not occur).
- English Wikipedia (Elder Futhark, Runic magic, Rune poem, Marie Anne Lenormand) and German Wikipedia (Große Tafel): pointers only, marked as such in every cite.
- Practitioner and commercial pages, labelled as such in the terms: RunicHub and the Runeworker blog (merkstave, the nine runes), Labyrinthos (six pages, for layout names and shapes), Aeclectic Tarot book reviews,
  Occult Encyclopedia and a tarot reader's blog (origin guesses for the Celtic Cross, reported as guesses), Ladybug Dawn (the Grand Tableau varies).
- Chinese: Chinese Wikipedia (盧恩字母, 原始日耳曼語, 字母转写, 卢恩石刻, 牌陣), 萌娘百科 卢恩文字, the gcores article on runes (read, usage only), and the app's own interface words and pack names.
- Seshatlas itself: the `elder-futhark` deck and its ATTRIBUTION, the ten spread packs, SPEC 6.5 and 7.5, the web catalogs.

**Read, not used for any claim:** the Franks Casket "appendix" page (runic number-magic, not scholarship), the Anglo-Saxon-rune and Younger Futhark Wikipedia wikitext (not needed once Dickins and Unicode were read),
Tav's Tarot's history of the three-card spread (tells a confident history with no sources), the ANF article on Norwegian rune sticks (found by search, not about these terms), Mary K. Greer's pages (no usable passage).

**Could not open** (also in each `ATTRIBUTION.md`): natmus.dk (site closed), the Uppsala runic-research page (404), the Kiel Runenprojekt and snl.no (no answer), Edred Thorsson's *Futhark* and Ralph Blum's
*The Book of Runes* (lending scans refused, 401/403/404 on copies), tarotforum.net and a Tumblr post on merkstave (403), rpg.net's runes page (403), tarotoo.com and Biddy Tarot's horseshoe page (404), iFate (403),
Britannica, Merriam-Webster and Collins directly (not retried; the pilot found them closed), and every printed work English Wikipedia cites (Elliott, Page, Düwel, Looijenga; Kenner and Carroll for the horseshoe).
No ISO standard for runic transliteration was found; the Unicode Standard is the only standard text read. No Chinese book on runes, spreads or Lenormand layouts was found.
Effect: no term gives a date (the earliest inscriptions, the Younger Futhark, the poems, the Celtic Cross all have sources that differ or a single source); the origin of *merkstave* as a word is not given; and
the horseshoe, cross, single-card and three-card terms say "no source found" for their origin.

## Terms I dropped, and why

| Candidate | Why it is not there |
|---|---|
| Political misuse of runes | Background tranche, as the brief says; it is not a word to define. |
| Per-rune terms (the 24 names, what each rune "is") | Background tranche (per-rune entries); and the glosses of the names (Fehu "cattle") would need a source for each and shade into meaning. |
| Freyr's, Hagal's and Tyr's aett as three terms | Their points of reference (a god, a rune) are in `runes:aett`; separate entries would invite the subject matter of each group, which is interpretation. |
| Runecasting, runic divination as a term | I found no source that defines the practice without describing how a person reads; the sources read (Wikipedia pointer, practitioners) mix it with meaning. |
| Bind rune | Gundarsson and a Franks Casket page use it, but I read no clean definition; the app does not show it. |
| Futhorc / Anglo-Saxon runes as their own term | Folded into `runes:futhark` and `runes:rune-poem`; the sources disagree on how many runes were added (Dickins six, perhaps seven; Unicode seven; Wikipedia more), so a term would have to pick one. |
| Wyrd, Odin's rune | The label of the blank rune and Blum's name for it; defining either says what the rune stands for (Blum's own meaning), which is interpretation. |
| Dates: earliest inscriptions, birth of the Younger Futhark, age of each rune poem, first print of the Celtic Cross | The sources read do not agree (Unicode says the first century for the script in its various forms, Dickins the fourth at the latest, Wikipedia the second; Wikipedia, Unicode and Dickins give the Younger Futhark's age as the eighth or the ninth century; Celtic Cross as 1909, 1910 or 1911), or there is one source only. |
| ISO transliteration letters | No ISO standard found; the Unicode text and the pack are what `runes:transliteration` rests on. |
| Knighting, mirroring, house | In `lenormand-glossary` already (see "Overlap to settle"). |
| The I Ching cast spread | `iching:cast` is in the I Ching glossary; the spread `iching-cast` has no layout and no positions to define. |
| Position names (Past, Present, Future, Challenge, Hopes and fears ...) and their meanings | The spread pack author's `label` and `meaning`; never mine (P2). The terms say that the author's text exists and do not repeat it. |
| Significator, querent, clarifier as spread words | In the tarot glossary (and the Lenormand one for the significator). |
| Grid, row, column, extra card, can stack | Plain words, or app words (`help.app.position-stack`); `spreads:position` and `spreads:box` carry the grid keys (r2c3, line-1) and nothing more. |
| A history of the three-card, horseshoe and cross spreads ("18th-century Europe", "Hermetic roots") | Only commercial pages tell it and none gives a source. The terms say that no source was found. |

## Self-check against the writer tests (plan 5.1), term by term

Legend as in the pilot: **y** passes; **-** does not apply; **b** a claim about the past or a tradition, allowed in a term only to name or place the word, with its source (test 3). Test 1: true for anyone
who draws or lays this. 2: no will, should, signals, good, bad, strong or weak about a rune, card or position. 3: sourced. 4: symbolism only as an attributed report. 5: a name is glossed literally; no
traditional subject matter. 6: no "nature" of a star or planet (here: no nature of a rune).

| Term | 1 | 2 | 3 | 4 | 5 | 6 | Sources and notes |
|---|---|---|---|---|---|---|---|
| runes:rune | y | y | y | - | y | - | Dictionary.com; Unicode; Dickins. Etymology is a dictionary fact |
| runes:futhark | y | y | y | - | y | - | Unicode; Dictionary.com; Dickins figure |
| runes:elder-futhark | y | y | b | - | y | - | Dickins quoted; names the three words for it (Elder, old, Older). No date |
| runes:younger-futhark | y | y | b | - | y | - | Dickins; Unicode; Gundarsson. No date |
| runes:aett | y | y | b | - | y | - | Dickins (`reports_dispute`), Gundarsson, Zoëga, Wikipedia. Names the groups by first rune; says nothing of what a group stands for. Gundarsson's page also describes each aett's subject; not used |
| runes:merkstave | y | y | b | - | y | - | RunicHub, Gundarsson, Runeworker, Unicode, Zoëga. Defines the word and the dispute; gives no reading of a reversed rune. The word's derivation is a practitioner site's, flagged as such |
| runes:non-reversible | y | y | y | - | y | - | Pack data plus two practitioner sources that count differently (9 and 15) |
| runes:rune-poem | y | y | y | - | y | - | Dickins; Wikisource; Wikipedia. Says what the poems cover, not what they say about a rune |
| runes:rune-name | y | y | b | - | y | - | Wikipedia pointer (citing Page, 2005) for the reconstruction label; Dickins for the later sources. Lists no gloss of any name |
| runes:inscription | y | y | y | - | y | - | Dictionary.com; Unicode; Dickins |
| runes:proto-germanic | y | y | y | - | y | - | Dictionary.com; Chinese Wikipedia; Dickins |
| runes:transliteration | y | y | y | - | y | - | Unicode; Wikipedia pointer; pack. The ISO question is unanswered (see above) |
| runes:blank-rune | y | y | b | - | y | - | Thin: a Wikipedia pointer (citing Blum, 2000) and the pack's own note. Blum's meaning for it left out |
| spreads:spread | y | y | y | - | y | - | Waite; SPEC 6.5; the pack list |
| spreads:position | y | y | y | - | y | - | Waite; SPEC 6.5; pack. States that the position's meaning is the pack author's and gives none |
| spreads:single-card | y | y | y | - | y | - | Thin: the pack and two commercial or review pages. Says no origin source was found |
| spreads:three-card | y | y | y | - | y | - | Pack; Labyrinthos. Does not list the three label sets |
| spreads:cross | y | y | y | - | y | - | Pack; Waite; Labyrinthos. The comparison with the Celtic Cross is my own reading of the two pack files, stated as such |
| spreads:horseshoe | y | y | y | - | y | - | Thin: the pack, two book reviews, a dictionary. Says no origin source was found |
| spreads:celtic-cross | y | y | b | - | y | - | Waite (quoted twice); Labyrinthos; two weak origin sources reported as guesses (`reports_dispute`), none adopted. The ten position meanings are not given; the order difference between Waite and the pack is a structural fact |
| spreads:line | y | y | y | - | y | - | Pack; SPEC; Labyrinthos; Wikipedia pointer |
| spreads:grand-tableau | y | y | b | - | y | - | Pack; Wikipedia pointers; Labyrinthos; Ladybug Dawn. Houses named, none described. Overlaps `lenormand:grand-tableau` |
| spreads:box | y | y | y | - | y | - | Pack; Labyrinthos; Wikipedia pointer. Overlaps `lenormand:box`. The centre position's pack label is not repeated (it reads as a meaning) |

Things I changed while checking, so that the next drafter sees the failure modes: a first draft of `runes:merkstave` described two sites as if one used the word for orientation only and the other more widely; the
source (RunicHub) says both uses itself, so the entry was rewritten around that one source. A first draft of `spreads:cross` said the order of all six cards matches Waite's; it does not (Waite's diagram has the
significator facing left, so his fifth and sixth cards sit on the opposite sides to the pack's), and only the first four are compared. A quoted Gundarsson sentence in a cite was replaced by a paraphrase, because a
quotation needs a public-domain or SPDX licence. The Chinese word 会 hides in 金色黎明会 and 协会; the first became 黄金黎明协会, as in the tarot glossary (协会 is on the lint's exception list). A Dickins line I meant
to quote has OCR errors (*dtta* for *átta*); it is paraphrased, and the quotations kept are the clean ones.

## Chinese renderings that are NOT settled (for `docs/WORDING-REVIEW.md`; the orchestrator merges them)

Runes (taken from Chinese Wikipedia 盧恩字母 and 萌娘百科 where a rendering exists there):

- **氏族（aett）** as the headword, **组** as an alias. The catalogs use both (`chooser.aett` says 氏族, `facts.col.aett` says 组); WORDING-REVIEW contradiction 1 already asks the owner to pick one. No Chinese source for the term was found; the word stays in Latin letters beside it.
- **符文** (headword) with 卢恩, 卢恩字母, 卢恩文字, 如尼文, 路尼字母 as aliases: Chinese Wikipedia lists 盧恩字母, 路尼字母, 如尼字母 and says 盧恩符文 is the usual name in divination and games. The app uses 卢恩符文 (the scope) and 符文 (the method). Which one the owner prefers is open.
- **弗萨克 / 古弗萨克 / 后弗萨克 / 弗托克**: Chinese Wikipedia writes 弗薩克文, 古弗薩克文, 後弗薩克文, 弗托克文; 萌娘百科 writes 古弗萨克, 后弗萨克. The gcores article uses 早期弗萨克字母 for the Younger Futhark, which is not followed. The alias 老弗萨克 is mine.
- **逆位（Merkstave）** and **无法逆位的符文**: the app's own interface words (`facts.orientation`, `facts.cap.nonReversible`); the aliases 倒位, 不可逆位的符文 and 对称符文 are mine.
- **卢恩诗**: Chinese Wikipedia 盧恩詩; the alias 符文诗 is mine.
- **符文名称** (rune name) and **空白符文** (blank rune): my own renderings; no Chinese source found. The app shows the blank rune only as "Blank (Wyrd)".
- **构拟** (reconstruct): the usual word in Chinese historical linguistics, but Chinese Wikipedia's 原始日耳曼语 article says 重构. Used 构拟 for the noun and 重建 for the verb.
- **铭文** (inscription): Chinese Wikipedia's 卢恩石刻 uses 銘文; no rune-specific source. **转写** from Chinese Wikipedia's 字母转写.
- **Left in Latin letters** because no settled rendering was found in a source: long-branch, short-twig, bind-rune, bracteate, Vadstena, Abecedarium Nordmannicum, Codex Sangallensis, Hickes, Wulfila, Gundarsson,
  Zoëga, Thorsson, Blum, Runeworker, RunicHub, Franks Casket, Golden Horn, Charnay, Kragehul, Gallehus, dark stave (the gloss of *merkstave*), immutable.

Spreads (all headwords are the zh-CN names in the spread packs; no Chinese source for any of them was found):

- **牌阵 / 牌位 / 宫位**: the app's words; 牌阵 is also Chinese Wikipedia's 牌陣. The alias 方法 for 牌阵 follows the tarot glossary.
- **单张, 三张, 十字（6张）, 马蹄形（7张）, 凯尔特十字（10张）, 一列, 大牌阵, 雷诺曼九宫格**: the pack names, used with the card count where the pack writes it. A hint may want the shorter form (十字, 马蹄形, 凯尔特十字); those are listed as aliases. 凯尔特法 (alias) comes from the tarot glossary.
- **大牌阵（9×4）** and **大牌阵（8×4＋4）**: the pack names; the glossary term is 大牌阵 with both as aliases. 九宫格 for the 3x3 box is the pack's.
- **十字 and 杖** for Labyrinthos's *cross* and *staff* in the Celtic Cross entry: my own renderings, each followed by the English word in brackets; no settled rendering.
- **Left in Latin letters**: Golden Dawn is written 黄金黎明协会 as in the tarot glossary; Occult Encyclopedia, Florence Farr, Labyrinthos, Ladybug Dawn, Kenner, Carroll, Waite.

## For the owner: what to look at first

1. **The thinnest-sourced terms.** `spreads:horseshoe`, `spreads:single-card`, `spreads:three-card` and `spreads:cross` rest on the pack plus review or commercial pages, and say honestly that no origin source was found.
   `runes:blank-rune` rests on a Wikipedia pointer and the pack's note. `runes:merkstave` rests on practitioner pages (and Gundarsson for the dispute); the word's derivation is a practitioner site's claim only.
   `runes:non-reversible` rests on the pack and two practitioner counts that differ (9 and 15).
2. **`spreads:celtic-cross`** reports Waite's own account and two weak guesses. If the owner wants no guess at all, delete the Occult Encyclopedia and blog sources and the sentence that names them.
3. **`runes:aett`** carries a three-way dispute (family or eight; Freyr or Freyja; Hagal or Heimdall) from Dickins and Gundarsson; Gundarsson is a practitioner-scholar, and the page numbers are those of the 2002 electronic edition.
4. **The Grand Tableau / box overlap** with the Lenormand glossary (above).

## Open questions for the owner

1. Keep `spreads:grand-tableau` and `spreads:box`, or leave them to the Lenormand glossary?
2. The `aett` word in Chinese: 氏族 or 组 (already in WORDING-REVIEW as contradiction 1)?
3. Is a practitioner site acceptable as the only source for how a word such as *merkstave* is used, when no dictionary or scholar defines it? The entry says so in the text.
4. The independent second pass (plan 5.2 rule 6) has not happened for these two guides either: `checked_by` is empty. Quotations were checked by script; citations for the other sentences were not re-read by a second agent.
5. Are guides with spread `targets` wanted? It needed the one-line change to the gate described above; the I Ching glossary left its method target out for the same reason.
