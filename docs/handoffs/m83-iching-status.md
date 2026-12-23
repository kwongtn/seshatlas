# M8.3 status: the I Ching glossary

Guide: `packages/packs/guides/iching-glossary/` (id `iching-glossary` 1.0.0, scope `iching`, locales `en` and `zh-CN`, licence CC0-1.0). Commit `61577e7`.
Pattern and habits: [ADR-0082](../adr/0082-built-in-guides.md) and `docs/handoffs/m83-pilot-status.md`. Written 2026-11-08. SPEC.md, README.md, `schemas/`, `docs/WORDING-REVIEW.md`,
`docs/IMPLEMENTATION.md` and the zh-TW conversion table were not touched.

## What shipped

- **27 terms**, 54 items (`terms/en.yaml`, `terms/zh-CN.yaml`), all `review: draft` by an agent, no background entries (a later tranche).
  119 source entries in each language; 62 quotations in each, all short passages of public-domain classical Chinese, each **checked by script** to occur verbatim in the text that was fetched
  (Siku-edition variant characters such as 隂 and 䇿 are kept as the source has them). 17 source entries per language carry `reports_dispute`.
- `ATTRIBUTION.md` with the source table, the sources that could not be opened, and the pointer to this file.
- Checks: `seshatctl pack validate <abs path>` says valid, 0 errors, 0 warnings; `packages/packs/guides.test.ts` 21 of 21; `apps/server` `src/packs` 6 files pass (the server boots with the guide).
  The `zh-CN` P2 lint hit once (钟会 contains 会); the name is now written in Latin letters (see the unsettled list).
- **Deviation from the brief: no `targets`.** The gate installs only the decks as its context, so a `method` or `spread` target raises `GUIDE_TARGET_DORMANT` and the gate fails. `guide.yaml` carries a comment with the two lines to add back.
  To restore them, `installedDecks()` in `packages/packs/guides.test.ts` has to install the method and spread packs too (`methodsDir` and `spreadsDir` beside `decksDir`, same `parsePack` loop). I did not edit the shared test.
  The other guides written in parallel target decks, so only this one noticed.

## The final term ids (the web agent places hints from these)

`iching:i-ching`, `iching:zhouyi`, `iching:hexagram`, `iching:trigram`, `iching:line`, `iching:yang-yin-line`, `iching:line-position`, `iching:nine-six`, `iching:lower-upper-trigram`,
`iching:hexagram-name`, `iching:changing-line`, `iching:primary-hexagram`, `iching:relating-hexagram`, `iching:nuclear-hexagram`, `iching:judgment`, `iching:line-texts`,
`iching:yong-jiu-yong-liu`, `iching:image`, `iching:ten-wings`, `iching:king-wen-sequence`, `iching:cast`, `iching:yarrow-stalk-method`, `iching:three-coin-method`,
`iching:old-yang`, `iching:old-yin`, `iching:young-yang`, `iching:young-yin`.

Where each fits the screens: `hexagram.primary` -> `iching:primary-hexagram`; `hexagram.relating` -> `iching:relating-hexagram`; `hexagram.nuclear` -> `iching:nuclear-hexagram`; `hexagram.lower` and `hexagram.upper`
-> `iching:lower-upper-trigram`; `hexagram.changingLines` -> `iching:changing-line`; `cast.judgment` -> `iching:judgment`; `cast.lineText` -> `iching:line-texts`; `cast.extraLine` -> `iching:yong-jiu-yong-liu`;
`iching.technique.label` -> `iching:cast`, the options `three-coin` and `yarrow` -> `iching:three-coin-method` and `iching:yarrow-stalk-method`; the four `iching.value` options -> `iching:old-yin`,
`iching:young-yang`, `iching:young-yin`, `iching:old-yang`; `iching.lineName` -> `iching:line-position`; `library.hex.caption` -> `iching:king-wen-sequence`; the hexagram name column -> `iching:hexagram-name`.

## The sources

**Read and used** (each term lists the ones it rests on; the table in `ATTRIBUTION.md` has the licences). Chinese first, then English:

- Chinese Wikisource transcriptions of: the *Xici* (繫辭上, 繫辭下) and *Shuogua* (說卦); the *Zhouyi* pages 乾, 泰 and the front page; Kong Yingda on the *Xugua* (周易正義 juan 10);
  Zhu Xi's *Shiyi* and *Zhouyi wu zan* (原本周易本義, last volume); Hu Fangping's 易學啟蒙通釋 juan 2; the *Zhouli* (大卜, 筮人); the *Shiji* (周本紀, 孔子世家, 太史公自序);
  the *Hanshu* Yiwenzhi; Zhao Yi's 陔餘叢考 (以錢代蓍); Jia Gongyan on the *Yili* (the sentence Zhao Yi cites, opened and checked); Huang Zongxi's 易學象數論 (互卦); the *Zuozhuan* (Zhuang 22);
  the *Shuowen* (卦, 爻); the *Huozhulin*; the *Meihua yishu* (起卦).
- James Legge, *The Yî King* (1882): Introduction chapters I to III and the note on hexagram 1 (English Wikisource).
- Tze-Ki Hon, "Chinese Philosophy of Change (Yijing)", Stanford Encyclopedia of Philosophy (2019, rev. 2023). Ulrich Theobald, "Yijing 易經 or Zhouyi 周易", chinaknowledge.de (2010).
- Seshatlas itself: the `iching` method pack, `iching.ts`, `CastPanel.svelte`, `IChingEntry.svelte`, the web catalogs.

**Read, not used for any claim:** English Wikipedia "I Ching", "I Ching divination", "Ten Wings" (pointers to scholarship); Chinese Wikisource 序卦, 雜卦, 周易/彖, 大象, 小象, 文言 pages, 說文 卷9, 火珠林 beyond the one sentence, 增刪卜易.
(The 增刪卜易 page has a "how to cast" section below its licence template that looks like an editor's addition, so it was not used.)

**Could not open, or not opened** (also in `ATTRIBUTION.md`): ctext.org (it forbids scraping and returns a checkpoint: not used); chinaknowledge.de over https (only plain http answers, so Theobald is cited in the `cite` text without a link,
because a plain http `url` makes the validator warn); the translations of Wilhelm/Baynes and other modern translators; the scholarship that Wikipedia names (Shaughnessy, Rutt, Smith, Raphals, Redmond and Hon);
Chen Jiru's *Qunsui lu* and the Yuan, Song and Han works Zhao Yi cites (reached only through his note and cited as his report); the Mawangdui manuscript (Theobald is the source); a Chinese monograph on the terms (none found).
Effect: the dating of the layers rests on Hon (2023), Theobald (2010) and Legge (1882), whose views are reported with their names; no date is stated that two of them do not give or that is not attributed to one.

## Terms I dropped, and why

| Candidate | Why it is not there |
|---|---|
| Trigram attributes (健, 順, 動 ...), family roles (父, 母, 長男 ...), compass points, the Fu Xi and King Wen arrangements of the eight | The traditional subject matter of a trigram (rule 5), or background. `trigrams.yaml` holds attributes and families but the interface shows neither. Only the natural thing each trigram is named for is kept, as the *Shuogua*'s first item and the pack's own English names. |
| Meanings or "images" of any of the 64 hexagrams; the verdict words (吉, 凶, 悔, 吝, 无咎) and 元亨利貞 | They cannot be defined without saying what a hexagram or text says. The two quotations that contain 吉 stay in `sources[].quote`. |
| Rules for which text to consult by the number of changing lines (Zhu Xi's 考變占) | A way of interpreting a cast, not a word. Only the definition of 本卦, 之卦 and 變卦 was taken from that passage. |
| Line relations (correlates 應, centre lines 中, correct places 當位), and Hu Fangping's gloss of 貞 and 悔 | Rules of interpretation of lines by place (plan 5.1 rule 5); Hu Fangping glosses 貞/悔 as "the start" and "the end" of an event, which is meaning. |
| 太極, 兩儀, 四象, 河圖, 洛書 | Legge and Hu Fangping identify the 四象 differently (as old and young lines, as the four counts); the diagrams are legend. Candidates for the backgrounds tranche, with both views. |
| Fu Xi order, Shao Yong, Leibniz and binary, Mawangdui | Background (history), not glossary. The Mawangdui order and a sequence ascribed to Fu Xi are named once in `iching:king-wen-sequence`, as Theobald reports. |
| 連山, 歸藏 | Lost; nothing to define beyond the *Zhouli*'s names, which are in `iching:zhouyi`. |
| Each Wing as a term of its own (彖, 繫辭, 文言, 說卦, 序卦, 雜卦) | They are listed in `iching:ten-wings`; defining each one would describe its content. 彖 is covered by `iching:judgment` and 象 by `iching:image`. |
| The marbles and dice techniques the entry form offers | No source read describes them as I Ching techniques. |
| Unequal chances of the yarrow and coin methods; the modified coin methods | Only English Wikipedia states them, as a pointer; no source opened. |
| That the Zuozhuan's 之 may be a genitive, not a verb ("X changing to Y") | Reported only by Wikipedia, citing scholarship not opened. The terms say 之卦 is another name, and do not gloss 之. |
| Hexagram sequence "pairs" as pairs of meaning (Xugua's reasons) | Meaning. Only the structural rule (turned over, or all lines changed) is kept, from Kong Yingda and checked on the pack data. |
| A separate "moving line" and "changing line" | One term, with the other name as an alias; 动爻 and 變爻 both occur in the sources read. |

## Self-check against the writer tests (plan 5.1), term by term

Legend as in the pilot: **y** passes; **-** does not apply; **b** a claim about the past or a tradition, allowed to name or place a word and sourced (test 3). Test 1: true for anyone who casts or counts this. 2: no will,
should, signals, good, bad, strong or weak. 3: sourced. 4: symbolism only as an attributed report. 5: a name is glossed literally; no traditional subject matter. 6: stars and planets (none here).

| Term | 1 | 2 | 3 | 4 | 5 | 6 | Sources and notes |
|---|---|---|---|---|---|---|---|
| i-ching | y | y | b | - | y | - | Hon; Theobald; Hanshu catalogue. Layers named, dated only as Hon dates them |
| zhouyi | y | y | b | - | y | - | Theobald; Zhouli; Legge. 周 as "circle" is `reports_dispute` |
| hexagram | y | y | y | - | y | - | Shuogua; Zhouli; Theobald; Shuowen. No hexagram's meaning |
| trigram | y | y | y | y | y | - | Shuogua (first natural thing of each); Zhouli; Legge. No attribute, family or direction |
| line | y | y | y | - | y | - | Shuowen; Xici (what lines are, in its words) |
| yang-yin-line | y | y | y | - | y | - | Hon; Theobald; Legge on 剛/柔 against 陰/陽 |
| line-position | y | y | y | - | y | - | Legge; Theobald; Shuogua; pack data checked by script. No line's role by place |
| nine-six | y | y | b | - | y | - | Theobald; Legge's two explanations (`reports_dispute`); Hu Fangping quoting 歐陽子 |
| lower-upper-trigram | y | y | y | - | y | - | Hon; Wikisource 乾下坤上; Legge. The 泰 commentary is cited only for the words 內 and 外 |
| hexagram-name | y | y | y | - | y | - | Theobald; Legge (Sze, Hosts); pack ATTRIBUTION on its own English labels |
| changing-line | y | y | y | - | y | - | Hu Fangping; Zhu Xi's verse (paraphrased, quoted in `sources`); Huozhulin for 动爻 |
| primary-hexagram | y | y | y | - | y | - | Hu Fangping for 本卦/之卦; the code for the value mapping. "Primary" is the app's word, and says so |
| relating-hexagram | y | y | y | - | y | - | Hu Fangping; the code. 之 is not glossed (a disputed point, dropped) |
| nuclear-hexagram | y | y | b | - | y | - | Huang Zongxi; the Zuozhuan passage he cites; positions named, no verdict (`reports_dispute`) |
| judgment | y | y | b | - | y | - | Shiji; Hanshu; Theobald; Hon; Legge. Authorship disputed and stated as such. What the text says is not given |
| line-texts | y | y | b | - | y | - | As above; the 384 count from the Wikisource front page and arithmetic |
| yong-jiu-yong-liu | y | y | y | - | y | - | The text of 乾 (quote holds 吉, in `sources`); Legge; Hu Fangping. No content of the text |
| image | y | y | y | - | y | - | Theobald; Legge; the layout of 乾 on Wikisource. No passage content |
| ten-wings | y | y | b | - | y | - | Theobald; Hon; Shiji; Hanshu; Zhu Xi; Legge. Confucius attribution: positions and names, no verdict |
| king-wen-sequence | y | y | b | - | y | - | Theobald; Legge; Kong Yingda (pairs); pack data checked by script (28 turned over, 4 changed) |
| cast | y | y | y | - | y | - | Zhouli 筮人; Shuowen; Meihua yishu for 起卦; pack and catalog for what the app records |
| yarrow-stalk-method | y | y | y | - | y | - | Xici (outline); Zhu Xi's Shiyi (steps and the 36/32/28/24); Legge. Zhu Xi's version, said to be his |
| three-coin-method | y | y | b | - | y | - | Zhao Yi's note and the Jia Gongyan sentence; the face convention and the origin both `reports_dispute`. Thinnest term: see questions |
| old-yang | y | y | y | - | y | - | Zhu Xi (Shiyi, verse); Hu Fangping; Huozhulin (太陽 as another name) |
| old-yin | y | y | y | - | y | - | as old-yang |
| young-yang | y | y | y | - | y | - | as old-yang; says the line does not change (Hu Fangping) |
| young-yin | y | y | y | - | y | - | as young-yang |

Things I changed while checking, so that the next drafter sees the failure modes: Hu Fangping's gloss of 貞 and 悔 was dropped (a gloss of meaning); "Jia Gongyan shows coin tossing" was first written as fact, but his sentence
is about coins standing for the four line types in a recording step, and it is Zhao Yi who reads it as evidence of coin casting, so the entry says "Zhao Yi cites ... in which coins stand for ..."; the dynasty labels for Zhao Yi, Huang Zongxi,
Chen Jiru, Chu Yong and Tao Zongyi were removed because no page I opened gives them; "之卦 (the hexagram it goes to)" was removed because it takes a side in a dispute; Legge's opinions of the book ("absurd", "arbitrary") are not repeated.

## Every zh-CN rendering that is NOT settled (for `docs/WORDING-REVIEW.md`)

| Term id | zh-CN used | Concern or question | Alternatives seen |
|---|---|---|---|
| i-ching and zhouyi | 易经 and 周易 | The app uses both: `cast.title` says 易经起卦, the method's name is 周易. Two entries keep them apart (the whole book against the core text). | one entry 易经 with 周易 as alias |
| hexagram | 卦（六十四卦） | The app says only 卦 (第{n}卦, 六十四卦) and 卦象 for the figure. 卦 alone also names a trigram. | 六十四卦; 卦象 |
| trigram | 八卦 | The interface has no word for a trigram by itself (only 下卦, 上卦). | 经卦 (Zhouli); 三爻卦 |
| lower-upper-trigram | 下卦与上卦 | App words are 下卦 and 上卦; 内卦 and 外卦 are listed as aliases from Legge and the 泰 commentary. | 内卦、外卦 as headword |
| line-position | 爻位 | Not in the app, which says 第{n}爻（最下）. | 爻的位置 |
| nine-six | 九与六 | Not an app word. | 爻题 (not found in a source read) |
| hexagram-name | 卦名 | Not an app word; taken from Theobald's 卦名. | 卦的名称 |
| image | 象传 | Not an app word. 象传 chosen for the Wing; 象 is both the Wing and the ordinary word. English headword "Image" is the glossary's own and Legge says Symbolism, Theobald appearance. | 象; 大象、小象 |
| ten-wings | 十翼 | Not an app word. | 易传 |
| king-wen-sequence | 文王序 | The app writes 文王序 in the library caption. | 通行本卦序 |
| yarrow-stalk-method | 蓍草法 | The app's technique label is 蓍草; 法 added. | 蓍草; 筮法 |
| three-coin-method | 三枚铜钱 | The app's label is 三枚铜钱; sources say 以钱代蓍 and 钱卜. | 铜钱法 (not found in a source read) |
| changing-line | 变爻 | App word; 动爻 listed from the Huozhulin. | 动爻 |
| primary-hexagram, relating-hexagram, nuclear-hexagram | 本卦, 变卦, 互卦 | App words. English "primary / relating / nuclear" are the app's and are not attested in a source read. | 之卦 (alias of 变卦); 互体 |
| old-yin, old-yang, young-yin, young-yang | 老阴, 老阳, 少阴, 少阳 | App words; 太阳 and 太阴 listed from the Huozhulin. | 太阳、太阴 |
| judgment | 卦辞 | App word. "Judgment" is the app's English word; no translator's English book was opened. | 彖辞 |
| yong-jiu-yong-liu | 用九、用六 | App wording. | |
| nuclear-hexagram (body) | Zhong Hui in Latin letters | The Chinese name contains 会, which the P2 lint flags in a body. The name is in `sources[].quote`. Rephrasing keeps it from being silenced. | 钟会 |
| every body | Tze-Ki Hon, Ulrich Theobald, James Legge in Latin letters | No transliteration policy yet (the pilot's question 3). | 韩子奇 and others, none found in a source |
| three-coin-method | "两背一面为拆 ... 三枚皆面为交" | The terms 背 (back) and 面 (face) of a coin follow Zhao Yi; which side is which differs between writers, and the entry says so. | |
| changing-line | "老的到了极处就变，少的守着常态" | My paraphrase of Zhu Xi's 老极而变，少守其常; the line itself is in `sources`. | 老极而变，少守其常 |

## Found while checking (not mine to fix)

- `packages/packs/methods/iching/hexagrams.yaml`, hexagram 12 (否): the six `lines_zh` titles use a comma after the title (初六，拔茅茹以其彙，貞吉。亨。) where the other 63 use a colon (初九：潛龍勿用。).
  I found it by script while checking the line titles; it may show in the cast panel. The Wikisource page of 否 is the place to compare.
- Five server tests assume the tarot glossary is the only built-in guide and now fail because four guides exist: `apps/server/src/guides/guides.test.ts` (4 tests) and `tarot-glossary.test.ts` (1 test: `list.scopes` equals `['tarot']`, a scope with no guide, the mirror file list).
  This is not specific to the I Ching guide. `src/packs` and `builtin-guides.test.ts` pass.
- `corepack pnpm i18n:zh-tw` was not run, as instructed: the new zh-CN text adds phrases, so `i18n:zh-tw --check` fails until the orchestrator regenerates the table once after all guides land.
- Not done: the independent second pass (`checked_by` is empty on every item), a browser look at the 27 terms, the Docker smoke test, and the owner's sign-off.

## Open questions for the owner

1. **Is the thinnest term acceptable?** `iching:three-coin-method` rests on one Qing scholar's note that reports earlier authors; Chen Jiru, Chu Yong, Tao Zongyi and Zhu Xi's *Yulei* were not opened. It names the disagreements honestly, but the numbers (faces to 6, 7, 8, 9) rest on the Jia Gongyan sentence plus Zhao Yi's quotation of Chen Jiru. Keep, or drop until a better source is found?
2. **Look first at:** `iching:three-coin-method`, `iching:nuclear-hexagram` (one author, Huang Zongxi), `iching:ten-wings` and `iching:judgment` (the authorship entries rest on Legge 1882, Theobald 2010 and Hon 2023; later scholarship was not opened), and `iching:image` (structure only).
3. **Targets.** Do you want the gate extended to install methods and spreads (two lines in `guides.test.ts`) so the `targets` can be restored? The comment in `guide.yaml` has the lines.
4. **The English words** *Judgment*, *Image*, *Relating hexagram* and *Primary hexagram* are the app's or the glossary's own; no translator's English edition (Wilhelm/Baynes and others, in copyright) was opened. Should an agent with access to one check that the headwords match what people see in their books?
5. **Chinese names in Latin letters** (Hon, Theobald, Legge, and Zhong Hui because of the lint): is that acceptable, or should a transliteration policy come first (pilot question 3)?
6. **Dated scholarship.** Legge (1882) is quoted for views the later literature may have moved on from (the Wings between 450 and 350 BCE, the Text as King Wen's and the Duke of Zhou's). The entries name him as the holder of each view; is that enough, or should they be left to Hon and Theobald alone?
