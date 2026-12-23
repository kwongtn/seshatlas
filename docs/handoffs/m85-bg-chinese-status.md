# M8.5 status: background entries, tranche 1, the three Chinese traditions (`iching`, `ziwei`, `bazi`)

Plan: `docs/ideas/m8-beginner-mode.md` (sections 4.3, 5, 5.1, 5.2, 6). Contract: SPEC 6.10 and A.14; authors' guide `docs/GUIDE-PACKS.md`; pattern `docs/adr/0082-built-in-guides.md`. Written 2026-11-08 by an agent.
SPEC.md, README.md, `schemas/`, `packages/core`, `apps/*`, `docs/IMPLEMENTATION.md`, `docs/WORDING-REVIEW.md` and the zh-TW conversion table were not touched, and `corepack pnpm i18n:zh-tw` was not run.
The zh-TW table will need one regeneration after all tranche-1 guides land (the new zh-CN text adds phrases).

## What shipped

One `background/` folder in each existing guide (never a second guide for a scope), `en` and `zh-CN` only, every entry `review: draft` by an agent, `version` 1.0.0 to 1.1.0, `locales` unchanged, `ATTRIBUTION.md` extended
(a new section with the sources, the ones that could not be opened, and a pointer to this file). All entries target the built-in method pack (`{ kind: method, id: iching | ziwei-default | bazi-default }`), which each guide already listed in `targets`.

| Guide | Commit | Entries | Sources per locale | Quotations per locale | `reports_dispute` per locale |
|---|---|---:|---:|---:|---:|
| `iching-glossary` 1.1.0 | `6b4871d`, fixes `494910b`, `4e53531` | 8 | 46 | 30 | 14 |
| `ziwei-glossary` 1.1.0 | `21a3967` | 4 | 17 | 7 | 4 |
| `bazi-glossary` 1.1.0 | `1c014d3` | 5 | 30 | 26 | 9 |

17 entries, 34 items: iching 8 and bazi 5 as planned, ziwei 4 against about 6 in the plan (the 20th-century entry was dropped and the school split is one entry; see below).
`seshatctl pack validate` (absolute path): valid, 0 errors, 0 warnings, for all three. Gates: `packages/packs` 4 files, 129 tests pass; `apps/server` `src/guides` and `src/packs` 8 files, 65 tests pass (run for each guide before its commit).
The mechanical citation check (`scripts/check-guide-citations.mjs --guide <id>`, run after the commits) on the three whole guides: every URL answered (iching 46, ziwei 27, bazi 23 distinct URLs; one redirect in iching, fixed in `494910b`) and every quotation was found
on its page (iching 184, ziwei 110, bazi 92, terms included). That checks that a page exists and holds the quotation, not that it supports the sentence.

## Entry ids (same in both locales)

- `iching`: `layers-and-wings`, `king-wen-sequence`, `mawangdui-manuscript`, `shao-yong-arrangement`, `leibniz-binary`, `legge-translation`, `authorship-of-the-layers`, `yarrow-and-coin-dating`.
- `ziwei`: `texts-as-books`, `schools-the-app-offers`, `chen-tuan-ascription`, `si-hua-origin`.
- `bazi`: `ziping-line-of-texts`, `day-master-convention`, `calendar-and-solar-terms`, `li-xuzhong-xu-ziping`, `ganzhi-for-years-months-days-hours`.

Certainty: documented 8 (`layers-and-wings`, `mawangdui-manuscript`, `leibniz-binary`, `legge-translation`, `texts-as-books`, `ziping-line-of-texts`, `calendar-and-solar-terms`, `ganzhi-for-years-months-days-hours`);
traditional 3 (`king-wen-sequence`, `schools-the-app-offers`, `chen-tuan-ascription`); disputed 5 (`shao-yong-arrangement`, `authorship-of-the-layers`, `yarrow-and-coin-dating`, `day-master-convention`, `li-xuzhong-xu-ziping`); unknown 1 (`si-hua-origin`). Total 17.

## How the sources were used

Method: every page was fetched with `curl -A "Mozilla/5.0"` (Wikisource and Wikipedia also through their API for titles), read in full for the passage it supports, and every quotation checked by script against the fetched text (whitespace ignored; Simplified and Traditional left as the source has them).
Chinese sources first for every entry. Quotations are only from public-domain texts (classical Chinese, Leibniz in French, Legge in English), each with `quote_license: public-domain`; **no quotation is taken from a copyrighted page** (SEP, Theobald, Cambridge abstracts, nopss, HKO and iztro are restated, not quoted).
Quotations are at least 18 Chinese or 40 Latin characters (the citation check advised against very short ones). Chinese Wikipedia is cited only as a pointer and said so in the cite and in the body.

**Read and used** (Chinese Wikisource unless noted): Ban Gu, *Hanshu* juan 21, 30 and 88; Sima Qian, *Shiji* juan 4, 47, 130; Chen Shou, *Sanguozhi* juan 4; Kong Yingda, *Zhouyi zhengyi* juan 10; Gu Yanwu, *Rizhilu* juan 1; *Songshi* juan 427, 435, 457;
*Siku quanshu zongmu tiyao* juan 108 and 109 and the Siku abstracts of the *Li Xuzhong mingshu*, the Ming book on destiny in 12 juan and the *Xingxue dacheng*; Hu Wei, *Yitu mingbian* juan 3 (and 10, read); Ouyang Xiu, *Yi tongzi wen*; *Zhuzi yulei* juan 66;
*Xici shang*; Zhao Yi, *Gaiyu congkao* juan 30; Han Yu's epitaph of Li Xuzhong; Huang Yuji, *Qianqingtang shumu* juan 13; *Xushi bijing* juan 8; *Huainanzi* "Tianwen xun"; *Qingshigao* juan 45; *Chunqiu jing*, Yingong; the Ming book on destiny, juan 1 and 2;
*Yuanhai Ziping* (transcription flagged "source unverified" by Wikisource); *Ziwei doushu quanshu* (full text) and the Xu Daozang *Ziwei doushu* with the *Wanli Xu Daozang* contents; Legge, *The Yî King* (English Wikisource: title pages, Preface, Introduction chapter I);
Leibniz, "Explication de l'arithmétique binaire" (French Wikisource, Gerhardt); Bouvet to Leibniz, 4 November 1701, with notes (Swarthmore College PDF); Cheng Shaoxuan (nopss.gov.cn); Hong Kong Observatory (two pages); iztro docs ("配置和插件", "四化", "星盘介绍" for the school mention);
Hon (SEP) and Theobald (chinaknowledge.de); Cambridge Core abstracts (Shaughnessy 1994, Maitre 2025); Chinese Wikipedia (马王堆汉墓, 紫微斗数, 王亭之, 理雅各, 二进制, 干支) as pointers.

**Read, not used for a claim:** aisixiang.com essays on Leibniz and Bouvet (popular, contradict one another); Chinese Wikipedia 马王堆帛书周易 and 马王堆帛书 (thin); *Yitu mingbian* juan 10 (Zhu Xi on the *Mayi yishuo*); *Siku* abstracts of the *Yuanhai Ziping* (none found);
Wikisource 《滴天髓》 contents; 《十八飞星》 and the other Ziwei titles (no page).

**Could not open or find:** Shaughnessy's paper itself, Liu Dajun's "Bo Yi chutan", the Mawangdui images and transcription; Chinese Wikipedia 数字卦 (error); Tam Shek-wing's own site (tamshekwing.com, kankanwoo.com, 404); a Wikisource page of the *Jielan* or the *Quanji*; the printed
*Yuanhai Ziping* and any Chinese catalogue abstract of it; the Han records of year naming (the *Hou Hanshu* treatise), the oracle-bone publications; Leibniz's article in Gallica (read in Gerhardt's text on Wikisource); a Chinese version of Bouvet's letter; ctext.org (not used by rule);
philarchive (HTTP 403 for Strickland's Leibniz paper); the Met, Britannica and Baidu Baike (not tried again). The 20th-century Taiwan and Hong Kong development was searched for and not found in any source that could be cited (see below).

## Entries dropped, and why

| Candidate | Why it is not there |
|---|---|
| ziwei: development in Taiwan and Hong Kong in the 20th century | The brief said "only if sourced". The only material found was Chinese Wikipedia (the four systems, Wang Tingzhi studied under Liu Huicang, an unverified biography) and blog or forum posts and a bibliography blog with unchecked years. What Chinese Wikipedia says is used inside `schools-the-app-offers`, as "said", and nothing more. A candidate for when a printed history or a library catalogue is available. |
| ziwei: the school split beyond 中州派 | Folded into `schools-the-app-offers`: only 中州派 is a school in the pack, the other presets are single conventions. |
| iching: separate entry for the Zhouli's three Changes (连山, 归藏) | The glossary term `iching:zhouyi` has them; no new source for a background entry. |
| iching: numerical hexagrams, the Fuyang and Shanghai Museum manuscripts | Only Wikipedia pages (one gave an error) and a search summary; no source opened. The Shanghai Museum text is named nowhere. |
| iching: who first drew the Hetu and Luoshu | Legend; not asked for. |
| bazi: the later line of texts (《滴天髓》, 《子平真诠》, 《穷通宝鉴》) | Only the table of contents of the first was read; no source for the others. `ziping-line-of-texts` stops at the Ming. |
| bazi: the history of 立春 as the year boundary | No classical sentence found (as in the M8.4b status); only the app's preset is described, under `calendar-and-solar-terms`. |
| bazi: the history of the 早/晚子时 practice | Wikipedia pointer only (as in M8.4b); the term `bazi-concept:晚子时` has it. |
| bazi: the 子平 method's "rules" (how 用神 etc. arose) | Interpretation; not a history. |

## Self-check against the writer tests (plan 5.1), entry by entry

Legend as in the earlier status files: **y** passes; **-** does not apply; **b** a claim about the past or a tradition, with a source (test 3). 1: true for anyone who casts or charts this. 2: no will, should, signals, good, bad, strong or weak about a card, star or placement.
3: sourced. 4: symbolism only as an attributed report. 5: a name glossed literally, no subject matter. 6: stars and planets by category and calculation only.

| Entry | 1 | 2 | 3 | 4 | 5 | 6 | Certainty | Sources (per locale) and notes |
|---|---|---|---|---|---|---|---|---|
| iching `layers-and-wings` | y | y | b | - | y | - | documented | Hanshu (2), Sanguozhi, Rizhilu (all quoted), SEP, Legge. Dates of the layers left to `authorship-of-the-layers` |
| iching `king-wen-sequence` | y | y | b | - | y | - | traditional | Hanshu, Shiji, Rizhilu, Kong Yingda, Theobald. Says plainly that no text read states the order King Wen set |
| iching `mawangdui-manuscript` | y | y | b | - | y | - | documented | Shaughnessy (abstract and note 11), Cheng Shaoxuan, Theobald, Chinese Wikipedia (pointer). Thin on the manuscript itself: no transcription read |
| iching `shao-yong-arrangement` | y | y | b | y | y | - | disputed | Songshi (2), Siku zongmu, Hu Wei, Bouvet-letter editors' note. Hu Wei's "adept's formula" reported, not endorsed |
| iching `leibniz-binary` | y | y | b | y | y | - | documented | Leibniz (2 quotations), Bouvet's letter, Maitre (abstract). Leibniz's binary reading of the lines is his, said so |
| iching `legge-translation` | y | y | y | - | y | - | documented | Legge Preface (2), title pages, Chinese Wikipedia (pointer) |
| iching `authorship-of-the-layers` | y | y | b | - | y | - | disputed | Hanshu, Shiji (2), Ouyang Xiu, Zhu Xi (Yulei), Theobald, Hon, Legge (2). Positions named with holders; no verdict |
| iching `yarrow-and-coin-dating` | y | y | b | - | y | - | disputed | Xici, Yulei (2), Zhao Yi (2), Hon. No Han text read; says so |
| ziwei `texts-as-books` | y | y | b | - | y | y | documented | Quanshu contents and text, Xu Daozang text and contents, Chinese Wikipedia (pointer). Describes the sections by title only |
| ziwei `schools-the-app-offers` | y | y | b | - | y | y | traditional | schools.yaml, Chinese Wikipedia (2 pages, pointers), iztro. No ranking or comparison of schools; the origin is "said" |
| ziwei `chen-tuan-ascription` | y | y | b | - | y | - | traditional | Quanshu preface (quoted), Songshi (2), Chinese Wikipedia (pointer). No verdict |
| ziwei `si-hua-origin` | y | y | b | - | y | y | unknown | Quanshu verse, Chinese Wikipedia, iztro, Xu Daozang list. Names the four transformations and quotes the verse; says what each star becomes only as the verse's table, no nature |
| bazi `ziping-line-of-texts` | y | y | b | - | y | - | documented | Siku zongmu (3 abstracts), Qianqingtang shumu, Yuanhai Ziping (flagged unverified) |
| bazi `day-master-convention` | y | y | b | - | y | - | disputed | Yuanhai Ziping, the Ming book (2), Han Yu, Siku zongmu, Siku abstract of the Li Xuzhong mingshu |
| bazi `calendar-and-solar-terms` | y | y | b | - | y | - | documented | HKO, Huainanzi, Hanshu, Qingshigao (2), schools.yaml |
| bazi `li-xuzhong-xu-ziping` | y | y | b | - | y | - | disputed | Han Yu, Siku abstract (2), Siku zongmu, Xushi bijing, Yuanhai Ziping, Qianqingtang shumu |
| bazi `ganzhi-for-years-months-days-hours` | y | y | b | - | y | - | documented | HKO, Chunqiu, Huainanzi, the Ming book, Chinese Wikipedia (pointer for the oracle bone and for year naming) |

Things changed while checking, so that the next drafter sees the failure modes: two quotations had a variant character the Wikisource text spells differently (`説` for `說`, `禪师` mixed Traditional and Simplified in one line) and the script caught both; the Xici quotation had a full stop where the text has a comma;
an unsourced attribution of the *Chuogeng lu* to its Yuan author and Chinese transliterations of Regis, Clarendon Press and Sacred Books of the East were removed (nothing read gives them; they stay in Latin letters); 耶稣会士 and 学会 contain the P2 lint character 会 (the first was rephrased,
the second is in the lint's own exception list); "排断语" briefly stood in for the tenth step of the Xu Daozang list to avoid 吉凶 and was replaced by naming only the first nine steps; the English bodies were first over the 2,000-character limit in five places and were shortened.
The by-eye pass on the Chinese found no 应当, 应该, 将会, 吉, 凶, 好运 or 你 in any body; 会 occurs only in 学会 (ziwei, `schools-the-app-offers`).

## Every zh-CN rendering and wording NOT settled (for `docs/WORDING-REVIEW.md`; the orchestrator merges them)

| Where | zh-CN used | Concern | Alternatives |
|---|---|---|---|
| iching `shao-yong-arrangement` | 先天卦序 | The English headword "Earlier Heaven order" is mine; the sources say 先天图 or 先天卦序, Bouvet's editors say "Preceding Heaven". | 先天图, 伏羲六十四卦次序 |
| iching `king-wen-sequence` | 文王序 | The app's caption word; the sources do not use it. Entry title: "文王序：通行卦序与它的名称". | 通行本卦序 |
| iching `leibniz-binary` | 《二进制算术阐释》 | My short rendering of "Explication de l'arithmétique binaire"; Chinese Wikipedia has a longer one ("论只使用符号0和1的二进制算术，兼论其用途及它赋予伏羲所使用的古老图形的意义"). | the long form |
| iching, several | Western names and titles in Latin letters: Hon, Theobald, Shaughnessy, Maitre, Legge (the Chinese name 理雅各 is from Chinese Wikipedia), Regis, McClatchie, Zottoli, Mohl, F. Max Müller, Clarendon Press, Sacred Books of the East | No transliteration policy yet (the pilot's question 3). Left in Latin letters where no source read gives a Chinese form. | 雷孝思, 东方圣书, 克拉伦登出版社 (not found in a source read) |
| iching `leibniz-binary` | 白晋, 莱布尼茨 | Chinese forms read in Chinese Wikipedia (二进制, 戈特弗里德·莱布尼茨). | |
| iching `leibniz-binary`, `shao-yong-arrangement` | "Swarthmore 学院莱布尼茨—白晋通信项目" | My rendering of the project's English name. | |
| iching `mawangdui-manuscript` | 《二三子问》《易之义》《要》, 刘大钧《帛易初谈》 | The first three are the names in the Chinese abstract of Shaughnessy's paper (《二三子問》《易之義》《要》); the fourth is read from the note's pinyin and Chinese title 帛易初談. | |
| iching `authorship-of-the-layers` | 易博士 (in `layers-and-wings`: 淳于俊) | Office name as in the *Sanguozhi*. | |
| iching, English | Chong Fang (种放), Chao Shuozhi (晁说之), Hanshang yijie (汉上易解), Zhu Zhen, Wang Shi (王湜), Huang Zongyan, Zhu Yizun, Hempen-Robe Daoist (麻衣道者), Xu Yansheng (徐彥升 in the Siku, 徐彦昇 in the *Xushi bijing*), Zuixingzi (醉醒子) | Pinyin without tone marks by me; two written forms of Xu Yansheng's name exist and the entries keep the one in each source. | |
| ziwei `schools-the-app-offers` | 流派预设 | The app's catalog word is 流派; "预设" for preset is mine. | 流派选项 |
| ziwei, English | Sanhe, Flying Stars, Self-transformation (三合, 飞星, 自化) | My renderings of Chinese Wikipedia's four systems. | |
| ziwei `texts-as-books` (English) | "the order of work" for 论次序; "write the transformations (化曜)"; "write the 喜忌 (xi ji)" | Mine; 化曜 and 喜忌 are the text's own words, left in Chinese where a gloss would take a side. | |
| bazi, zh bodies | 明代一部命理书 | Stands for the 《三命通会》 only because the P2 lint hits 会 in the title (as in the M8.4b status, item 4). The Siku abstract names the author as Wan Minying (万民英). | |
| bazi, English | "five-phases class" for 五行类; "fixed terms" for 定气; "Yixing the Chan master" | Mine. | |
| bazi `day-master-convention` | 日主 for the day master; 年柱, 月柱 as in the app | App words. | |
| all three | Section names of books ("论日为主" and the like) | Given in Chinese in the zh cites and in pinyin in the English cites. | |

## Found while checking (not mine to fix)

- `packages/packs/guides/iching-glossary/ATTRIBUTION.md` (first section) still says the guide "has no `targets` entry for them yet, because the repository gate installs only decks"; `guide.yaml` has had its targets again since `d44815b`. I left that sentence.
- Chinese Wikipedia's canonical page titles are **Simplified** (the API returned 马王堆汉墓, 二进制, 紫微斗数, 理雅各, 王亭之, 干支; the Traditional titles redirect). The citation-check handoff advised the Traditional form; the URLs in these entries use the title the API returns, so no redirect is flagged.
- The Wikisource page of the *Yuanhai Ziping* carries a banner that its source is unverified and its author field (杨淙, Ming) is Wikisource's. The entries that use it say so. No Siku abstract of the book was found among the pages read.
- The Wikipedia article 紫微斗数 has a "needs sources" banner; the revision read on 2026-11-08 differs from the revision (`oldid=95419063`) that the M8.4b guide cites (it now lists the four systems, the 1581 *Jielan* and the 1607 *Xu Daozang* text). Anything cited from it is cited as a report.
- A server test that counts the built-in guides' background entries would now see 17 more items (none found failing).

## Entries the owner should look at first

1. **`ziwei` `schools-the-app-offers`** and **`chen-tuan-ascription`**: both rest on Chinese Wikipedia for the history (the Zhongzhou school's origin, Wang Tingzhi, the 1581 *Jielan*, the date question of the Luo preface). The preface itself and the *Songshi* are read. The thinnest-sourced entries.
2. **`bazi` `day-master-convention`** and **`li-xuzhong-xu-ziping`**: they set three accounts side by side that disagree (a Wikisource transcription flagged unverified, a Ming book, the Qing editors). Read the quotations in `sources` against the bodies.
3. **`iching` `mawangdui-manuscript`**: abstract-only for the manuscript; the order from Theobald; the burial date from a Fudan scholar's article and two Wikipedia pointers.
4. **`iching` `yarrow-and-coin-dating`**: no Han text was read; Zhu Xi's words are pupils' records inside a Qing note. The entry says so and gives no verdict.
5. **`bazi` `ganzhi-for-years-months-days-hours`**: the year-naming sentence and the oracle-bone sentence are Chinese Wikipedia's.
6. **`iching` `shao-yong-arrangement`**: the densest entry (Song, Qing and modern English commentary); the facts are in the quotations, the wording of the disagreement is mine.

## Open questions for the owner

1. **Method level only.** Every entry targets the method pack. The plan puts the I Ching spread (`iching-cast`) in this tranche as well; no source was found for a spread-level entry, so there is none. Is that right?
2. **Western names in Latin letters** (Legge, Regis, Shaughnessy, Maitre, Hon, Theobald): acceptable, or a transliteration policy first?
3. **A Wikisource transcription flagged "unverified"** (the *Yuanhai Ziping*) as the only text for the 日主 passage: keep it with that label, or hold the two bazi entries until a printed edition is checked?
4. **The 20th-century Ziwei history** is left out for lack of a citable source. Should a later round look for a library catalogue or a published history?
5. **The independent second pass** (plan 5.2 rule 6) has not happened; `checked_by` is empty. The mechanical citation check was run and is clean.
