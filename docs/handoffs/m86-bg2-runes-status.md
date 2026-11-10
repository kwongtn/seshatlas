# M8.6 batch 2, runes: one history-and-sources entry per Elder Futhark rune (runes-glossary 1.2.0)

Drafted by an AI assistant (Sonnet-class consolidator) on 2026-11-10 from the collectors' evidence (`evidence2/rune-<name>.md`) and the cached
pages. Everything is `review: { status: draft, drafted_by: agent }`; nothing is signed off. Scope of the change: `packages/packs/guides/runes-glossary`
only (`guide.yaml` 1.1.0 to 1.2.0, `background/en.yaml`, `background/zh-CN.yaml`, `ATTRIBUTION.md`); the seven tranche-1 entries and the 13 terms are untouched.

## Entries written (24, same ids in en and zh-CN)

`rune-<name>`, target `{ kind: card, deck: elder-futhark, key: <name> }`, kind `etymology` for all 24.

- **Target form.** It is **not** `{ kind: card, id: rune:elder:<name> }`. SPEC 6.10 and `Background.svelte` use `{ kind: card, deck, key }`, keyed `card:<deck>/<key>`; the deck id is `elder-futhark` and the key is the deck key (`fehu`), not the canonical key. Checked: `mergeGuides` over the shipped files gives 24 card entries `card:elder-futhark/fehu` to `card:elder-futhark/othala` in both `en` and `zh-CN`.
- **documented (21):** fehu, uruz, thurisaz, ansuz, raidho, kenaz, gebo, wunjo, hagalaz, nauthiz, isa, jera, eihwaz, sowilo, tiwaz, berkano, ehwaz, mannaz, laguz, dagaz, othala.
- **disputed (2):** `rune-algiz` (the "elk" gloss of English Wikipedia's table and of Grimm, Grein and Rieger's emendations against Dickins's "some rush, species unknown"; sources with `reports_dispute: true`: Dickins, English Wikipedia); `rune-ingwaz` (English Wikipedia: unattested in the earliest inscriptions; Westergaard (1981) postulates two occurrences, Odenstedt (1990) rejects them; source with `reports_dispute: true`: English Wikipedia).
- **unknown (1):** `rune-perthro` (the name has no settled gloss: Dickins says no stress can be laid on any suggested meaning; the table's meaning cell reads "unknown").

Why these labels. SPEC 6.10: `documented` = sources show it. What the entries claim is what the sources print: the poem names and translations (Dickins), the Unicode names, and the table's reconstructed
names and glosses *as English Wikipedia's*; each reconstruction is worded as a reconstruction, so the claim "the table gives \*fehu, an unattested form" is shown by the source. I did not use `traditional` ("told, not shown"),
because nothing here rests on an unsourced telling. Where two sources part, or a named scholar's position is set against another's, the label is `disputed`; where the name has no known gloss, `unknown`.

## Runes dropped

None. Every rune's evidence holds, beyond the bare name, at least one of: a printed poem name with its translation, a source's gloss of the name, a statement of attestation or its absence. `isa`, `dagaz`, `othala`, `gebo` and `ehwaz` are the shortest (below).

## Self-check (writer tests of docs/ideas/m8-beginner-mode.md 5.1, applied to every sentence)

Tests: (1) equally true for anyone who draws or charts this; (2) no "will", "should", "signals", "good", "bad", "strong", "weak" about a rune; (3) a claim about the past, a tradition or a source, with the source named;
(4) no symbolism in the app's voice; (5) names: only the literal gloss of a name, never the subject matter or use of a rune. No sentence gives a reading, a use in divination, merkstave, advice, prediction or the second person. The validator's P2 lint is clean in both locales, and I read every zh-CN sentence for 应当, 会, 将会, 吉, 凶 across word boundaries (the only hits are 对应, which holds none of them).

| entry | passes 5.1 | certainty | sources (D = Dickins, WE = English Wikipedia Elder Futhark, WP = English Wikipedia Rune poem, U = UnicodeData.txt, DECK = deck.yaml) | body chars |
|---|---|---|---|---|
| `rune-fehu` ᚠ | yes | documented | 4 (D, WE, WP, U) | en 1181 / zh 541 |
| `rune-uruz` ᚢ | yes | documented | 4 (D, WE, WP, U) | en 1241 / zh 535 |
| `rune-thurisaz` ᚦ | yes | documented | 4 (D, WE, WP, U) | en 1429 / zh 668 |
| `rune-ansuz` ᚨ | yes | documented | 4 (D, WE, WP, U) | en 964 / zh 429 |
| `rune-raidho` ᚱ | yes | documented | 4 (D, WE, WP, U) | en 1046 / zh 501 |
| `rune-kenaz` ᚲ | yes | documented | 5 (D, WE, WP, U, DECK) | en 964 / zh 423 |
| `rune-gebo` ᚷ | yes | documented | 4 (D, WE, WP, U) | en 714 / zh 327 |
| `rune-wunjo` ᚹ | yes | documented | 4 (D, WE, WP, U) | en 953 / zh 420 |
| `rune-hagalaz` ᚺ | yes | documented | 4 (D, WE, WP, U) | en 759 / zh 358 |
| `rune-nauthiz` ᚾ | yes | documented | 5 (D, WE, WP, U, DECK) | en 898 / zh 457 |
| `rune-isa` ᛁ | yes | documented | 4 (D, WE, WP, U) | en 693 / zh 320 |
| `rune-jera` ᛃ | yes | documented | 4 (D, WE, WP, U) | en 1154 / zh 547 |
| `rune-eihwaz` ᛇ | yes | documented | 4 (D, WE, U, DECK) | en 1229 / zh 548 |
| `rune-perthro` ᛈ | yes | unknown | 3 (D, WE, U) | en 1381 / zh 551 |
| `rune-algiz` ᛉ | yes | disputed | 4 (D, WE, WP, U) | en 1496 / zh 639 |
| `rune-sowilo` ᛊ | yes | documented | 4 (D, WE, WP, U) | en 754 / zh 368 |
| `rune-tiwaz` ᛏ | yes | documented | 4 (D, WE, WP, U) | en 939 / zh 419 |
| `rune-berkano` ᛒ | yes | documented | 5 (D, WE, WP, U, DECK) | en 1026 / zh 516 |
| `rune-ehwaz` ᛖ | yes | documented | 3 (D, WE, U) | en 950 / zh 426 |
| `rune-mannaz` ᛗ | yes | documented | 4 (D, WE, WP, U) | en 902 / zh 418 |
| `rune-laguz` ᛚ | yes | documented | 4 (D, WE, WP, U) | en 970 / zh 473 |
| `rune-ingwaz` ᛜ | yes | disputed | 3 (D, WE, U) | en 1281 / zh 588 |
| `rune-dagaz` ᛞ | yes | documented | 3 (D, WE, U) | en 785 / zh 371 |
| `rune-othala` ᛟ | yes | documented | 3 (D, WE, U) | en 826 / zh 402 |

Each entry has one quotation from Dickins (`public-domain`) and one Unicode name (`Unicode-3.0`, see the open questions); the English Wikipedia sources are pointers with no quote and name the work they cite (Barnes 2012, p. 22; R. I. Page 2005; Solheim and others 2025; Looijenga 1997; Westergaard 1981 and Odenstedt 1990), or say "the sentence cites no source" where there is none.
Every quotation was checked against the OCR text that was read (exact match, 24 of 24 for Dickins, 24 of 24 for Unicode), none contains an OCR error, and the citation script confirmed them (below).

## Checks run

- `seshatctl pack validate <abs path>`: valid, 0 errors, 0 warnings, on the scratchpad copy and on the in-tree folder (copied in one rename step per file after validation).
- `corepack pnpm --filter @seshatlas/packs exec vitest run --testTimeout=20000`: 4 files, 129 tests, pass (this includes `guides.test.ts`, which validates against the installed decks, so every card key resolves).
- `corepack pnpm --filter @seshatlas/server exec vitest run src/guides src/packs --testTimeout=20000`: 8 files, 65 tests, pass. No server or e2e test that pins this guide's version or counts was found by grep (the e2e suite was not run).
- `node scripts/check-guide-citations.mjs --guide runes-glossary`: 28 distinct URLs, 0 broken (1 blocked and 1 redirected, both tranche-1 pages: Dictionary.com futhark, the Proto-Germanic page); 118 quotations, 118 found, 0 not found. The 24 Unicode quotes and 24 Dickins quotes are among them.
- Not run, by instruction: `corepack pnpm i18n:zh-tw` (the zh-TW conversion table must be regenerated by the orchestrator; the new Simplified text has characters the table may not yet hold).

## Open question that needs a code change (not mine to edit): the card page asks the wrong scope for runes

`apps/web/src/routes/cards/[card]/+page.svelte` line 71 sets `scope = data.card.canonical.split(':')[0]`. For the runes that is `rune` (canonical `rune:elder:fehu`), but the guide's scope is `runes` (`deck.system`), so
`Background` on **`/cards/<rune>` will ask `GET /api/guides/scopes/rune` and show none of these 24 entries**. The same holds for the playing-card deck (canonical prefix `playing`, scope `playing-cards`); tarot and Lenormand work because the prefix equals the scope.
The entries do appear where the scope is `deck.system`: `CurrentCard.svelte` (a reading's current card, line 96). Suggested fix (apps/web, for the orchestrator): derive `scope` from the deck (`data.deck.system`) instead of the canonical prefix, and leave `DECK_TERMS[scope]` keyed as it is. I did not touch `apps/*`.

## Thinnest entries to look at first

1. **All 24 reconstructed names rest on one uncited table cell.** The Proto-Germanic name column of English Wikipedia's rune table has no reference of its own; only the meaning column cites Barnes (2012, p. 22) and the paragraph above the table cites R. I. Page (2005). Neither book was opened. The entries say "English Wikipedia's rune table gives", never that scholars agree.
2. `rune-isa`, `rune-dagaz`, `rune-othala`, `rune-gebo`, `rune-ehwaz`: a name, a Dickins translation label, a table gloss and the Unicode name; little else exists in the evidence. Dickins has no note on the Old English Is stanza.
3. `rune-perthro`: three sources, and the point of the entry is what is not known; it leans on one Dickins note and an uncited English Wikipedia sentence (ï, p and ŋ unattested in the earliest inscriptions).
4. `rune-algiz` and `rune-ingwaz`: both `disputed`; the algiz positions are read from Dickins's note on emendations by Grimm, Grein and Rieger (their own works were not opened) and from a table gloss that English Wikipedia itself marks as resting on an unknown original name.
5. `rune-laguz`: the Unicode name begins LAUKAZ, the table says laguz, and no source read says how they relate; the entry reports exactly that.
6. `rune-kenaz`, `rune-nauthiz`, `rune-berkano`, `rune-eihwaz`: the deck's key differs from the table's reconstructed name (kauną, naudiz, berkanan, ī(h)waz); each says so and cites `deck.yaml`.

## Collector facts rejected, and why

- **General context, repeated in every file** (the 29 stanzas; the Old English poem preserves all 24 names; the asterisk sentence as a `quote`; the "first phoneme of the first six names" sentence; the Kylver row for the 22 runes where it says nothing about the rune; the Vadstena and Mariedamm bracteate row; "the Icelandic and Norwegian poems list 16 Younger Futhark runes", kept only for gebo and wunjo, where it shows the absence; the 9th-century "earliest catalog of Norse rune names" sentence): left to the tranche-1 entries or dropped. Kept as rune-specific: the Hole runestone (fehu, uruz, thurisaz), the Kylver note that fehu and wunjo are only partly inscribed, the Π-shape of ehwaz.
- **Wikipedia markup as quote** (all `{{IPA|...}}`, `[[...|*fehu]]`, `{{Unknown}}` cells): never a `quote`; paraphrased and attributed.
- **The Vimose comb reading harja** (ansuz, raidho): the page does not tie the letters to the runes (my inference would be needed), and it is the same general statement for four runes (h, a, r, j). The Øvre Stabu spearhead and Caistor astragalus: same reason.
- **Bø Church inscription decodings** (uruz, thurisaz, raidho, kenaz, nauthiz): the page's own decoding of a 12th-century puzzle, not one of the three poems; also kenning-like content.
- **Stanza first words of Dickins's Norwegian and Icelandic translations** ("Dross", "Giant", "Estuary", "Riding", "Ulcer", "Hail", "Constraint", "Ice", "Plenty", "Sun", "Water"): stanza translation, not a name gloss; where a gloss was needed the table of the Icelandic poem or Dickins's notes were used instead.
- **Latin equivalents printed after the Icelandic stanzas** (aurum, umbre, Saturnus, grando, opera, glacies, annus, rota, ...): Dickins calls them "more or less accurate equivalents in Latin of the letter names"; omitted as noise and OCR-damaged.
- **Dickins's OCR-damaged readings** (Ax, S61, Sigel as "f&gel", Nau£, Chaow, Tin, "Ma5r", "Tftr", "jdr", "RaeiS", "E]?el" and the like): never in body text or quotes; the correct forms come from the clean notes, from English Wikipedia's Icelandic table, or are omitted. The Abecedarium forms for nauthiz (Naut), kenaz (Chaon) and tiwaz (Tiu) are omitted because the scan damages them.
- **Gothic and Salzburg forms that Dickins prints with his own query or in damaged OCR** (kenaz chozma?, nauthiz noicz ?; and haal, gaar, redd, uraz for hagalaz, jera, raidho, uruz): omitted; the other Salzburg and Gothic forms are given as Dickins prints them.
- **"bad precepitation"** (uruz) and **"good year"** (jera), glosses of English Wikipedia's tables: the first paraphrased as "a kind of precipitation" (its spelling is also faulty), the second left out of the list ("year" and "harvest, among others"), because "bad" and "good" are value words in the app's voice even inside a gloss.
- **The footnote on algiz** (Elliott 1980 "protection, defence"; 1996 "sedge"): "protection, defence" reads like the modern divinatory sense, and the footnote itself says none of these meanings is found elsewhere in the runology.
- **Hickes's variant forms for wen, hægl, nyd, eoh, Ing**: says nothing about the name; vague.
- **Dickins's remarks on use**: Sigrdrifumal on Nauðr and the carving of runes, Tyr's one hand, Loki and Bjarkan, the Exeter Book riddle for Sigel, the Nerthus and Freyr passages for Ing, W. Grimm's/Leo's Slavic and other comparisons for Peorð beyond the chess one, "stunginn Iss": stanza content or myth, not the name.
- **The sound-change footnote on algiz** (/z/ to /r₂/), the three- or four-stroke forms of sowilo, "the ng-sound does not occur word-initially": forms and phonology beyond the name; omitted for length.
- **The glyph key `laukaz` in the Elder Futhark wikitext**: kept out; the Unicode name carries the same fact.

## zh-CN renderings that are not settled (for docs/WORDING-REVIEW.md; I did not edit that file)

Rune names, the reconstructed forms and every Old English, Old Norse, Gothic and Latin form stay in Latin letters with the glyph (no source gives a Chinese name). Unsettled:

- 哥特语表 (the Gothic list of the Salzburg Codex); *Salzburg Codex*, *Abecedarium Nordmannicum*, *Bituale of Durham*, *Ingaevones*, *Ingwine*, *AM 687 d 4°* left in Latin letters.
- 词符 (grammalogue, a sign written for a whole word); 始祖名 (eponym); 速记符号 (shorthand sign); 肯特方言 (Kentish); 《贝奥武甫》 (Beowulf); 塔西佗 (as tranche 1).
- Chinese glosses added in brackets after single-word English glosses, chosen by me: 牲畜, 财富, 原牛, 巨人, 怪物, 神, 骑行、旅程, 疖 (boil), 溃疡 (ulcer), 礼物, 慷慨, 喜悦, 极乐 (bliss), 冰雹, 需要, 苦难, 烦难 (trouble), 冰, 年, 收成, 夏, 紫杉 (yew), 麋鹿, 麋鹿莎草, 灯芯草, 太阳, 桦树, 杨树, 马, 男人, 人, 水, 液体, 日、白天, 继承物, 家业, 田产, 大洋, 海, 荆棘, 火炬, 棋子, 卒子. Multi-word glosses ("livestock, loose wealth, gold", "need, distress, constraint", "giant, troll, demon") are left in English.
- "Hole 符文石", "Kylver 石碑" (as tranche 1), "Salzburg Codex 里的 fech" (the Latin-letter name in a Chinese sentence); "原始日耳曼语", "构拟", "转写", "音值" follow tranche 1 and the terms file.

## Other things to know

- **Unicode quote licence.** `UnicodeData.txt` quotes carry `quote_license: Unicode-3.0` (the Unicode License v3 that covers the UCD files). A person should confirm; the quotation is one character name.
- **Template URL.** The Proto-Germanic name column sits in `Template:Elder_Futhark`, transcluded by the Elder Futhark article; the entries cite the article URL (which the citation script reaches) and the ATTRIBUTION row names the template.
- **`kenaz`** is not a name any source read gives; the table's reconstructed name is ?\*kauną, Unicode says KAUNA, Dickins Cen and Kaun. The entry says so rather than inventing a bridge.
- **Date.** Entry `review.date` and every `accessed` are 2026-11-10; the tranche-1 files keep 2026-11-08.
- **Obsolete scratch.** The generator and data are in the session scratchpad (`bg2-gen/`), not in the repository.
