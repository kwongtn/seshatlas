# M8.6 background entries, batch 2: the 22 major arcana cards of the tarot glossary

Written 2026-11-10 by an agent (the consolidator of batch 2). Plan: `docs/ideas/m8-beginner-mode.md` sections 5, 5.1, 5.2; rules: `docs/GUIDE-PACKS.md`, ADR-0082, the copy and avoid lists in `docs/handoffs/m83-pilot-status.md`.
`SPEC.md`, `README.md`, `schemas/`, `packages/core`, `apps/*`, `docs/WORDING-REVIEW.md`, `docs/IMPLEMENTATION.md` and the zh-TW conversion table were not touched. `i18n:zh-tw` was not run: **the table needs regenerating** (new Simplified phrases).

## What shipped

`tarot-glossary` 1.1.0 to **1.2.0** (commit `ecb9d5e`): 22 new entries in `background/en.yaml` and `background/zh-CN.yaml` (the 10 group-level entries are unchanged and in their old order; 32 entries per locale now), `guide.yaml` (version, header comment, description in both languages) and `ATTRIBUTION.md` (new rows, the 1.2.0 provenance note, the books not opened).
80 source items per locale, 77 of them with a Waite quotation (public domain), 4 distinct URLs (Wikisource Part 1 and Part 2; English Wikipedia *The Hierophant* and *The Tower*). All 22 entries are `review: draft`, `drafted_by: agent`, date 2026-11-10.

**The target is `{ kind: card, deck: rws-1909, key: major-NN }`, not `{ kind: card, id: tarot:major:NN }`.** SPEC 6.10 defines a card target as `{ kind: card, deck, key }`; the card page (`apps/web/src/routes/cards/[card]/+page.svelte`) asks `Background` for `{ kind: 'card', deck: deckId, key: data.card.key }`; `targetKey` in `packages/core/src/guides/merge.ts` is `card:<deck>/<key>`. The page route takes the canonical key (`/api/cards/tarot:major:00`), but the API answers `card.key = "major-00"` and that is what the target must hold. Checked on a real test server (`GET /api/guides/scopes/tarot?locale=en` and `zh-CN`): 22 card entries, one per key `major-00` to `major-21`, and the card `tarot:major:00` of `rws-1909` resolves to `major-00-the-fool`.

Checks run: `seshatctl pack validate <abs path>` on the scratch copy and again after the copy: valid, 0 errors, 0 warnings. `@seshatlas/packs` vitest 129 passed; `@seshatlas/server` vitest `src/guides src/packs` 65 passed (nothing pins the version or the entry count). `scripts/check-guide-citations.mjs --guide tarot-glossary`: 43 distinct URLs, 42 ok, 1 blocked (the Wayback copy of trionfi.com, HTTP 429, a tranche-1 source, not mine); 190 quotations, 190 found, 0 not found. In addition, by a script of mine, every quotation in `sources[].quote` and every phrase in quotation marks in an English body was matched against Waite's rendered text (the only miss is the title of the existing deck entry "Strength and Justice change places in Waite's deck", cited by name in the Strength entry). The Playwright e2e suite was not run.

## The entries

Ids are the same in both locales.

| id | kind | certainty | Content |
|---|---|---|---|
| `major-00-the-fool` | history | documented | Waite's name for the card, the number 21 in Part I and the printed 0 in Part II, Court de Gébelin at the head, Etteilla and Papus at the end, "an unnumbered card", the old and the 1909 picture |
| `major-01-the-magician` | iconography | documented | Waite's names; his picture (wand, sign above the head, serpent girdle, table, roses and lilies) |
| `major-02-the-high-priestess` | history | **disputed** | Pope Joan and "Female Pontiff"; Court de Gébelin (horns of Isis) against Waite (popular superstition, Diana, horns in every cultus); his picture |
| `major-03-the-empress` | iconography | documented | Full face and profile; his picture (twelve stars, Venus, corn, water, sceptre) |
| `major-04-the-emperor` | iconography | documented | Insignia of orders; Baldini card 9; Paris cards; Court de Gébelin's triple cross and Waite's reply; his picture (rams' heads, Crux ansata, cubic stone) |
| `major-05-the-hierophant` | history | documented | Waite's names (High Priest, Spiritual Father, Pope, Abbot); his view of the primitive form; Baldini card 10; Paris cards; English Wikipedia citing Decker, Depaulis and Dummett for the name Hierophant; his picture |
| `major-06-the-lovers` | history | documented | "The Lovers or Marriage"; the eighteenth-century card of married life; Simulacrum fidei; what his card replaces; his picture |
| `major-07-the-chariot` | history | documented | Sphinxes "invented to support a particular historical hypothesis"; white horses; lion and leopard; Waite's choice of Lévi's two sphinxes |
| `major-08-strength` | history | documented | Fortitude and Strength; the interchange with Justice (Waite's own words, no reason); lion closed or opened; his picture |
| `major-09-the-hermit` | history | documented | Capuchin and Sage; Lévi's Prudence; Court de Gébelin's explanation which Waite rejects; his lamp and star |
| `major-10-wheel-of-fortune` | iconography | documented | The eighteenth-century wheel; the "hypothetical reconstruction"; Waite's use of Lévi's; Taro and Rota on the wheel |
| `major-11-justice` | history | documented | Astræa; XI against "usually numbered eight"; Baldini card 37; the figure between pillars |
| `major-12-the-hanged-man` | iconography | documented | The old picture and the eighteenth-century fortune-tellers' youth; his Tau cross, fylfot cross, nimbus, living tree |
| `major-13-death` | iconography | documented | The usual presentation (field of life, crowned head, skeleton); his horseman in place of the reaping skeleton |
| `major-14-temperance` | iconography | documented | The pouring figure; Papus's version; the name; Baldini card 34; his angel |
| `major-15-the-devil` | iconography | documented | The eighteenth-century card; the change "since 1856"; Papus's version; his design |
| `major-16-the-tower` | history | documented | Waite's titles (Castle of Plutus, God's House, Tower of Babel, Maison Dieu); Paris cards; English Wikipedia citing Butler for early decks without the card |
| `major-17-the-star` | iconography | documented | Dog-Star, Sirius, Star of the Magi, Star of Hope; Court de Gébelin and Waite on Sirius; his picture |
| `major-18-the-moon` | iconography | documented | Waning and waxing moon in older cards; the tears of Isis and the "Hebrew Jods"; his picture (sixteen and sixteen rays) |
| `major-19-the-sun` | iconography | documented | The older rays and the walled garden; Lévi's child on a white horse; Waite's choice |
| `major-20-judgement` | history | documented | The deck says Judgement, Waite prints "The Last Judgment"; Etteilla and Papus; the Bolognese Tarot with 20 and 21 transposed; his picture (more than three restored) |
| `major-21-the-world` | history | documented | Waite's list numbers it 22 and gives 21 to the Fool; Part II prints XXI; "unchanged" design; his garland and woman |

The numbering inconsistency is reported exactly as it stands, in the Fool and the World entries: Part I enters the Fool as 21 and the World as 22; Part II prints the Fool as 0 and the World as XXI, and says the Zero "appears after No. 20" and that he took care to number the World 21. Strength and Justice: Waite's words only ("for reasons which satisfy myself", "no cause for explanation"); the words "older order" are not used.
Not stated anywhere: "La Maison Dieu", "Hotel-Dieu", "The Angel", "Judgment" as the printed title (Waite prints "The Last Judgment"), sunflowers, yodh rays, "15 rays", harpy feet, ram horns on the Devil, a crown on the Tower.

## Cards dropped

None. Every card has Waite's own printed name or title and a description of the picture (Part I for the old card, Part II for his own pack) that is more than a name and a number; the Tower has no picture text in Part II, so its entry is names, the Paris list and one attributed pointer.

## Self-check against the writer tests (plan 5.1)

Legend: **y** passes; **b** a claim about the past with its source (test 3); **a** symbolism only as an attributed report (test 4); **-** does not apply. Test 1: true for anyone. 2: no will, should, signals, good, bad, strong, weak (the lint also passes, 0 warnings, and the zh-CN text was read for 会 and 应 across word boundaries). 5: names glossed, no subject matter. Second person: none in either language.

| Entry | 1 | 2 | 3 | 4 | Certainty | Sources and notes |
|---|---|---|---|---|---|---|
| major-00 | y | y | b | a | documented | Waite, 5 quotations (Part I list, Hebrew letters, Part II end of section 1, section 3, Fool). The Gringonneur/Paris sentence is omitted here for length. |
| major-01 | y | y | b | a | documented | Waite, 3 quotations. Only the drawn objects are reported; his sentences that go on to explain them are not. |
| major-02 | y | y | b | a | disputed | Waite, 4 quotations, 2 with `reports_dispute`; both positions have a holder and no verdict. Both holders are writers of the 1780s and 1910, not modern scholarship. |
| major-03 | y | y | b | a | documented | Waite, 3 quotations. The "carries no inner meaning" remark is left out. |
| major-04 | y | y | b | a | documented | Waite, 4 quotations; the Baldini date is given as "supposed to be about 1470", Waite's own hedge. |
| major-05 | y | y | b | a | documented | Waite, 3 quotations; English Wikipedia (Decker, Depaulis, Dummett not opened), attributed in the text and in the source. |
| major-06 | y | y | b | a | documented | Waite, 4 quotations. The Adam and Eve comparison is Waite's, reported as his. |
| major-07 | y | y | b | a | documented | Waite, 3 quotations. "The lesser stands for the greater" (a reading) left out. |
| major-08 | y | y | b | a | documented | Waite, 4 quotations; points to the existing deck entry for the other accounts of the switch. |
| major-09 | y | y | b | a | documented | Waite, 3 quotations. The lantern as "Light of Occult Science" (a reading) left out. |
| major-10 | y | y | b | a | documented | Waite, 4 quotations. |
| major-11 | y | y | b | a | documented | Waite, 4 quotations. Thin on the picture: Waite describes none beyond the pillars. |
| major-12 | y | y | b | a | documented | Waite, 3 quotations. The "prudence" and "sacrifice" remarks (readings) left out. |
| major-13 | y | y | b | a | documented | Waite, 3 quotations. |
| major-14 | y | y | b | a | documented | Waite, 3 quotations. Waite's remark that the picture has no special connexion with Temperance is reported as his view of the name. |
| major-15 | y | y | b | a | documented | Waite, 3 quotations. Lévi's date is Waite's "1856" only (Wikipedia's 1855 is not used). |
| major-16 | y | y | b | - | documented | Waite, 3 quotations; English Wikipedia (Butler not opened). |
| major-17 | y | y | b | a | documented | Waite, 4 quotations, 1 with `reports_dispute` (Court de Gébelin's point 7, answered by Waite in the text). |
| major-18 | y | y | b | a | documented | Waite, 4 quotations, 1 with `reports_dispute`. |
| major-19 | y | y | b | a | documented | Waite, 3 quotations. |
| major-20 | y | y | b | a | documented | Waite, 3 quotations; the pack's `deck.yaml` for the name Judgement. |
| major-21 | y | y | b | a | documented | Waite, 4 quotations. |

## zh-CN renderings that are NOT settled (for `docs/WORDING-REVIEW.md`, merged by the orchestrator)

Card names are the deck pack's own (`decks/rws-1909/deck.yaml`). Names of people, decks and books are in Latin letters (Waite, Court de Gébelin, Etteilla, Lévi, Papus, Gringonneur, Baldini, Mantegna, Leland, Nimrod, Isis, Diana, Typhon, Hermanubis, Astræa, Plutus, Osiris, Horned Goat of Mendes, Crown of the Magi, Star of the Magi). Renderings I chose and could not check against a source:

- 教皇琼 (Pope Joan, title of the High Priestess entry; 女教皇 is also used for the card in some decks).
- 嘉布遣修士 (the Capuchin, chosen without 会 to pass the lint).
- 斯芬克斯 (sphinx), 丘比特 (Cupid), 亚当和夏娃, 以西结 (Ezekiel), 巴别塔, 启示录, 鹰身女妖 (harpy), 博洛尼亚 (Bologna).
- 金星 and 水星 for "the symbol of Venus" and "the sign of Mercury" (glyph or goddess is not clear in Waite).
- 带环十字 (Crux ansata), 日轮十字 (solar cross), 宗主教区的十字 (the cross of the patriarchal see), 卍字形 (fylfot), 凯旋战车 (currus triumphalis), 信标灯 (beacon), 生命符号 (the symbol of life), 生命之水 (Water of Life), 神秘的玫瑰 (Mystic Rose), 生命树 and 知识善恶树, 审慎 (Prudence), 希望之星 (the Star of Hope), "慈悲的一侧" (the side of mercy), 大阿卡纳 for "Trumps Major" with the English given once.
- Kept in Latin letters because I found no settled Chinese: septenary, Tora, Shin, Jod, Simulacrum fidei, Hierophant.

## Entries to look at first (the thinnest)

1. `major-03-the-empress` (639 characters): names and a picture, nothing else; the only history in Waite is the full-face remark.
2. `major-01-the-magician` (750): names and a picture.
3. `major-16-the-tower` (934): titles only (Waite gives no picture text), plus one Wikipedia pointer.
4. `major-09-the-hermit` (918) and `major-11-justice` (1165): the old picture is not described by Waite; the entries are names, two older accounts and a short note on his card.
5. `major-02-the-high-priestess`: the `disputed` label rests on one disagreement between two writers, one of them Waite himself.
6. The "seventeen cards at Paris, ascribed to Gringonneur, disputed by 1848" sentence appears in 16 entries and the Baldini sentence in 7 (Waite's own list is the only older-deck evidence for these cards); if the owner reads it as padding, it can be cut from every entry at once.

## Collector facts I rejected, and why

- **Every Wikipedia-only claim**, as the brief said: the earliest Fool as a beggar, Sola Busca zero and Belgian XXII, "Joker", Le Mat and Il Matto, the Magician's Bonifacio Bembo, Artixano, Il Bagatto, "Magus of Power", La Papesse with the tiara, Sister Manfreda, the Marseille Hierophant, "The Twins", Lust, Art, Rebirth, "The Card with No Name", Ganymede, Iris, Michael, La Foudre and La Fouldre, the Tarot of Paris and Minchiate towers, the Smith/Marseille Tower claim, the six-pointed star and the Magi under the Star, the sunflowers, the "15 rays" and yodh shapes, the flag of St George, the ouroboros, Christ or Hermes at the centre of the World, the Aeon, all the table names (Folly, Crocodile, Isis-Urania, Typhon, Great Force and the rest), and all gallery captions. Where a Wikipedia sentence cites a work, only two are reported (the Hierophant's name, the Tower's absence from early painted decks), with the work named, its page, and "not opened".
- **Wikipedia claims that contradict Waite's text**: the Devil's harpy feet and ram horns, the Tower's crown, the Moon's rays, the Sun's sunflowers, the Judgement flag; and the High Priestess statement that Waite linked the card to Astarte (citing "Waite 1926", with no entry in the article's list of works; Waite's 1910 text gives popular superstition and Diana).
- **Wikipedia on Strength and Justice** (Golden Dawn astrology, the Cipher Manuscripts, Sola Busca's Nero at VIII, "originally Fortitude"): already in the deck entry `strength-justice`; the card entries give Waite's words only.
- **Waite sentences that go on to a meaning** (tests 2 and 4): the Magician's, Empress's, Emperor's and Hierophant's explanatory tails; the Chariot's "the lesser stands for the greater"; the Hermit's lantern as the Light of Occult Science and Prudence as a card of the virtues; the Hanged Man's "prudence" and "sacrifice"; the Devil's "symbol of merely animal impudicity" and "Baphomet" remarks; the Tower's "card of confusion"; Temperance's "meaning behind meaning"; the Lovers' Truth, Honour and Love; the Last Judgment as "resurrection in the natural body"; the Fool's "subsidiary name was at one time the alchemist" (a name given inside a list of conventional explanations).
- **Baldini analogies** ("Predisposition has also connected the Beggar and Fool, Venus and the Star, Mars and the Chariot, Saturn and the Hermit, ... Jupiter ... with the World"): Waite's own word is "predisposition" and it is a likeness of subjects, not a documented descent; left out of all six cards.
- **Wording the collectors must not repeat**: "La Maison Dieu", "Hotel-Dieu", "The Angel"; "Judgement" as Waite's spelling.

## Collector errors and findings outside my files

- Collector file `tarot-major-00.md`, F6: "Part II section 2 introduction" is wrong; the sentence about the zero card and the number twenty-one is at the end of Part II section 1 ("The Tarot and Secret Tradition"). I cite it so. Also, the Tower's "Maison Dieu" is in section 1.
- **Existing entries `rws-deck` and `pictorial-key` (tranche 1, not changed by me)** cite "Part II, section 3" for two passages that stand at the end of Part II section 1: "they are the first in modern but not in all times to be accompanied by pictures" and "have been drawn and coloured by Miss Pamela Colman Smith". The quotations are found on the cited page (the check passes); only the section number in the `cite` text is off. The orchestrator may want to correct the cite in both locales.
- The server test `apps/server/src/guides/tarot-glossary.test.ts` no longer pins counts (it uses `expect.any`), so nothing failed.

## Open questions

1. Is `disputed` right for the High Priestess, or should the entry be `documented` with the two statements reported as statements?
2. Should the Paris-cards and Baldini sentences stay on every card or move to one group entry?
3. The Fool entry omits the Paris sentence; add it for consistency if the sentence stays elsewhere.
4. `docs/WORDING-REVIEW.md` needs the list above, and `corepack pnpm i18n:zh-tw` needs a run.
