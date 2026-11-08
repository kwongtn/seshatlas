# M8.4b status: the 紫微斗数 glossary (`ziwei-glossary`)

Decision record: [ADR-0082](../adr/0082-built-in-guides.md) (built-in guides), [ADR-0083](../adr/0083-chart-terms.md) (the ids the picture carries). Authors' guide: `docs/GUIDE-PACKS.md`.
Plan: `docs/ideas/m8-beginner-mode.md` (5, 5.1, 5.2, 6). Pilot habits: `docs/handoffs/m83-pilot-status.md`. Built 2026-11-08 by an agent. SPEC.md, README.md, `schemas/`, `docs/WORDING-REVIEW.md`,
`docs/CHART-TERMS.md`, `packages/core`, `apps/server` and `apps/web` were not touched.

## What shipped

- `packages/packs/guides/ziwei-glossary/`: `guide.yaml` (id `ziwei-glossary`, 1.0.0, publisher `builtin`, `CC0-1.0`, scope `ziwei`, locales `en` and `zh-CN`, `targets` the built-in method pack
  `ziwei-default` `^1.0.0`), `terms/en.yaml`, `terms/zh-CN.yaml`, `ATTRIBUTION.md`. Commit `34342cb`.
- **Namespaces: `ziwei`, `ziwei-palace`, `ziwei-star`, `ziwei-hua`.** The three chart namespaces are the ones `docs/CHART-TERMS.md` requires. `namespaces` replaces the default `[<scope>]`, so `ziwei` is listed too: it
  holds the 30 concept words (五行局, 大限, 亮度, 流派 ...) that no picture mark carries but the table headings and the settings use. A later `<Hint term="ziwei:...">` can use them.
- **62 terms** (124 items), all `review: draft` by an agent, 3 to 6 sources each (263 source entries per language). Terms only, no `background/` file.
  14 palace marks and names (`ziwei-palace`), 4 labels (`ziwei-hua`), 14 major stars (`ziwei-star`), 30 concept words (`ziwei`).
- Gate: `packages/packs/guides.test.ts` passes (37 tests for all built-in guides at the time of the run). `seshatctl pack validate /Users/kwongtn/seshatlas/packages/packs/guides/ziwei-glossary` says valid, 0 errors, 0 warnings, exit 0.
- Not run, expected to fail until the orchestrator regenerates the shared table: `corepack pnpm i18n:zh-tw --check` (this guide adds Simplified text).

## How it was built

A one-off generator (scratch, not committed) wrote both YAML files from one data set, so the two languages always carry the same ids, `see` links and sources; the files are hand-maintained from now on (the header says so).
Before the folder was moved into the tree, `seshatctl pack validate` was run on it in a scratch folder; the move and the commit followed in one go. Every quotation was matched by script against the fetched Wikisource text
and is spelled exactly as that transcription spells it. Every lookup table or rule the glossary states (the 主星 gaps, the 天府 mirror, 命主, 身主, 来因宫, the first 大限 age, the 长生 start and direction, the 博士 start, the 岁前 and 将前 starts)
was also checked against 32, 1,200 or 104 charts computed with iztro 2.6.4, the library the app uses.

## The sources

**Read and used** (each term lists the ones it rests on; `ATTRIBUTION.md` has the licences):

- 《紫微斗数全书》 on Chinese Wikisource (whole text and volumes 1 to 3; the transcription is mostly Simplified, with a few Traditional lines and at least one typo, 免 for 兔).
- The iztro documentation site docs.iztro.com: "基础扫盲", "星盘介绍", "宫位知识", "星曜知识", "48神煞", "四化", "运限", "安星诀", "紫微斗数全书" (index), and the developer pages "配置和插件", "运限", "星盘".
- The iztro 2.6.4 source (tag `v2.6.4`): `src/star/location.ts`, `src/astro/astro.ts`, `src/star/decorativeStar.ts`, plus the en-US and zh-CN locale files of the installed package (for the English words the chart shows).
- Chinese Wikipedia "紫微斗数" (revision of 2026-11-05), "太阳时", "干支"; English Wikipedia "Solar time".
- The Taiwan Ministry of Education dictionary (through moedict.tw) and English Wiktionary, for the literal sense of the palace names.
- Seshatlas itself: `packages/packs/methods/ziwei-default` and its attribution, `docs/CHART-DATA-PACKS.md`, `docs/CHART-TERMS.md`, `packages/core/src/providers/ziwei.ts`, the `charts` catalogs.

**Read, not used for any claim:** English Wikipedia "Zi wei dou shu" (statements about origin and about the nature of stars without references that could be checked; it also gives a "life domain" per palace); the Wikisource page of the Wanli-era
續道藏 text called 紫微斗數 (the Chinese Wikipedia article says it is not the text in circulation today); the readings of stars in the iztro pages (P2).

**Could not open or find** (also in `ATTRIBUTION.md`): Baidu Baike (bot-check page), 《十八飞星策天紫微斗数》, 《紫微斗数全集》 and 《紫微斗数捷览》 (no Wikisource page, HTTP 404), any printed edition of the 全书 or 全集 (so the single-character
differences between editions are unchecked), 林以斌's thesis and the books of 王亭之 and 梁若瑜 that the Chinese Wikipedia article cites. The iztro pages "14主星", "37杂曜", "格局" and the reprinted 全书 volumes were not read for this guide
(they hold the star readings P2 excludes). No English scholarly source on 紫微斗数 was found that I could open, so the English side rests on the same Chinese sources, cited as such.

## What the sources disagree on (labelled `reports_dispute: true`, no verdict given)

1. **The 四化 table.** The Wikisource 全书 verse for 壬 reads 梁紫府武 (third place 府); the app's table has 左辅 there. Chinese Wikipedia shows the 全集 and the 全书 differing at 庚 and 壬; the iztro docs say schools differ on a few stems and the table is the southern school's. The 庚 line of the Wikisource text matches the app's table, which differs from what Chinese Wikipedia prints as the 全书 庚 line: the glossary names only the 壬 case, which I read myself.
2. **天魁 and 天钺** in 丙 and 丁 years: the Wikisource 全书 says 猪狗 (亥, 戌), the iztro verse says 亥酉.
3. **The 大限 rule.** iztro's page gives "大限由命宫起，阳男阴女顺行…每十年过一宫限" as a summary of the 全书; the Wikisource 安大限诀 line reads differently (the palace before or after the 命宫). The app follows iztro.
4. **长生 direction.** iztro: 阳男阴女顺行; the 全书 heading: 男命顺数、女命逆数.
5. **身主 of 子 and 午 years.** The old verse says "火玲星"; iztro sets both to 火星.
6. **The number of 杂曜.** iztro's page 37, Chinese Wikipedia 34 names, the app's default 38.
7. **Which day the 晚子时 belongs to,** and the 中州派's origin (reported as "相传", attributed to Chinese Wikipedia).

## Terms I dropped, and why

| Candidate | Why it is not there |
|---|---|
| The 14 辅星 and 38 杂曜 as entries of their own (52 chart ids, see the gaps below) | Not for lack of sources: the 辅星 rules are in the 全书 verses and the pack, and are summarised in `ziwei:辅星`; the 杂曜 rules are pack data. Per-star entries would be one-line rules for 52 stars, and for about half of the 杂曜 only the iztro verses (no classical text I could open) back them. A tranche for the owner to ask for. |
| 格局 (patterns), 明科暗禄 and the like | They are readings of combinations: interpretation. |
| 六吉星, 六煞星, 二助星 | The group names carry 吉 and 煞 (value words) and the groups are defined by those values. The 14 names are listed in `ziwei:辅星` without them. |
| The star cards of iztro's pages (化气, 五行色, 能量色, 职业, 职务, 别号, 斗分 / 南北斗 / 中天) | These are the "nature" of a star (P2 test 6), and the app shows none of them. |
| 四生地, 四旺地, 四墓库, 命迁线, 兄友线 and the other palace lines, 天罗地网, 天门, 地门, 雷门, 天宫, 地宫, 暗合宫 | Each carries a property or a subject matter in the source (iztro adds "increases action" and the like), and none is in the picture or the settings. |
| 空宫, 夹宫, 本宫, 对宫, 三合位, 四正位 as terms of their own | Folded into `ziwei:三方四正` (the geometry) and `ziwei:主星` (空宫). |
| 自化 | Not found in the app's picture or catalogs. |
| 流日, 流时, 流分, 流秒, 虚岁, 纳音, 时辰 as terms of their own | Folded into `ziwei:运限`, `ziwei:大限`, `ziwei:五行局` and `ziwei:晚子时`. 纳音 belongs to the 八字 guide (`bazi-nayin`). |
| 太岁十二神 | Listed by Chinese Wikipedia, not used by the app. |
| 紫微斗数 itself, 陈抟's ascription, the Wanli 续道藏 text, the Qing editions | History: the background tranche. No claim about 陈抟 is made anywhere in the terms. |
| The `ziwei:亮度` grades 庙, 旺, 得, 利, 平, 不, 陷 one by one | They are grade names of a scale; any sentence about one grade says what it implies. The scale is one entry. |

## Self-check against the writer tests (plan 5.1), term by term

Legend as in the pilot: **y** passes; **-** does not apply; **b** a claim about the past or a tradition, allowed to name or place the word and sourced (test 3). Test 1: true for anyone charted. 2: no will, should, signals, good, bad, strong or weak about a star, palace or placement. 3: sourced.
4: symbolism only as an attributed report. 5: a name is glossed literally, no subject matter. 6: category, placing and calculation only, no "nature".

| Term | 1 | 2 | 3 | 4 | 5 | 6 | Sources and notes |
|---|---|---|---|---|---|---|---|
| 命宫 | y | y | y | - | y | - | 全书 安身命例 (quote), iztro, dictionary. The "not what the palace is about" sentence is a boundary note |
| 身宫 | y | y | y | - | y | - | 全书, iztro; the "six palaces" list is iztro's, my sample only showed three of them |
| 来因宫 | y | y | b | - | y | - | iztro docs and code only; thinnest classical backing (none) |
| 兄弟, 夫妻, 子女, 财帛, 疾厄, 迁移, 仆役, 官禄, 田宅, 福德, 父母 (11) | y | y | y | - | y | - | 全书 name list (quote), dictionary or Wiktionary for the characters, Chinese Wikipedia for alias names. Literal glosses only; the English charts' word ("spouse", "friends" ...) is reported as the library's free translation. 福德's gloss ("fortune and merit", "福利") is the dictionary's wording of the name |
| 化禄, 化权, 化科, 化忌 (4) | y | y | y | - | y | - | iztro 四化 page, 全书 verse, pack. Name, order and attachment only; the four give no gloss of their characters on purpose |
| 十二宫 | y | y | y | - | y | - | iztro diagram, 全书 list, Chinese Wikipedia |
| 宫干 | y | y | y | - | y | - | 全书 起五行寅例 (quote), iztro verse and code |
| 三方四正 | y | y | b | - | y | - | iztro geometry; the 全书 uses the word but defines nothing (said in the text) |
| 主星 | y | y | y | - | y | y | 全书 rhyme (quote), iztro, Chinese Wikipedia, local check. No nature |
| 辅星 | y | y | y | - | y | y | 全书 verses, iztro, pack; the 14 names; no 吉/煞 group names; the 丙丁 disagreement named |
| 杂曜 | y | y | y | - | y | y | pack, iztro, Chinese Wikipedia; the count disagreement named |
| 五行局 | y | y | y | - | y | - | 全书 (quote of the 火局 example and the class tables), iztro |
| 命主, 身主 | y | y | y | - | y | y | 全书 verses (quote), iztro, code; the 子午 ambiguity named |
| 亮度 | y | y | y | - | y | y | iztro, pack, 全书 (which only uses the words); no grade is described, "brightest" and "dimmest" are the order of the scale |
| 四化 | y | y | y | - | y | y | iztro, 全书 (quote), Chinese Wikipedia, pack; the table difference named |
| 飞化 | y | y | b | - | y | - | iztro mechanics; the Chinese Wikipedia report that the system is absent from old books and that 梁若瑜's school represents it is attributed |
| 运限, 大限, 小限, 流年, 流月, 流曜 (6) | y | y | y | - | y | - | iztro docs and code, 全书 (大限, 小限, 斗君 quotes); the 大限 disagreement named. The iztro sentences about what a period "brings" were not used |
| 神煞 and its four groups (5) | y | y | y | - | y | - | iztro docs and code, 全书 (博士 quote), Chinese Wikipedia list; 将前 and 岁前 placing rest on iztro alone, said in the text. Names only, no description of any name |
| 真太阳时 | y | y | y | - | y | - | English Wikipedia and Chinese Wikipedia (definition, equation of time), `ziwei.ts` (what the app computes) |
| 干支, 阴阳男女 | y | y | y | - | y | - | Chinese Wikipedia, iztro, 全书 (quote); the app's female or male only rule |
| 流派, 中州派 | y | y | b | - | y | - | pack, iztro, Chinese Wikipedia (attributed "相传" report). No ranking, no comparison of schools |
| 闰月, 晚子时 | y | y | y | - | y | - | dictionary, iztro, Chinese Wikipedia, app settings text |
| 紫微, 天府 | y | y | y | - | y | y | iztro code and verses, 全书 rhyme; one worked example from the iztro source |
| The other 12 主星 | y | y | y | - | y | y | one pattern: category, chain, gap from the lead star, an example; checked in 32 charts |

By-eye pass on the Chinese: no 吉, 凶, 宜 or 应 in any body; 化忌 appears as a name only; 旺 and 利 appear only as grade names, inside 帝旺 and in the dictionary gloss 福利; 将 only inside 将前, 将星, 将军; 会 does not occur (three false hits of the lint
were rephrased: 会从, 会写出, 会影响). The English lint caught "you" twice ("the palace you reach") and it was rephrased.

## For the orchestrator: wording not settled (merge into `docs/WORDING-REVIEW.md`)

Chinese (zh-CN):

- All Chinese is Simplified and uses the key words the chart's own payload and the app's catalogs use. Variant spellings are listed as aliases only: 命宮, 來因宮, 閏月, 晚子時 ... (the app converts for zh-TW).
- 夫妻 and 仆役 are the app's names; the 全书 text writes 妻妾 and 奴仆, Chinese Wikipedia also lists 交友, 事业, 福寿, 相貌 as other names. They are aliases, not headwords.
- **紫微系 / 天府系**: the iztro docs say 紫微队 and 天府队 (a team); Chinese Wikipedia says 紫微系 and 天府系. I used 系 ("chain" in English).
- **岁**: the glossary says 虚岁 once (大限) and "岁" elsewhere in the age sense; the app's catalog says 虚岁.
- **福德**'s literal gloss quotes the dictionary ("福禄功德", "福利"); the owner may prefer a gloss without 福.
- Quotation script: the Wikisource transcription of the 全书 is mostly Simplified, so the quotations are Simplified (spelled as the transcription has them), not Traditional as the brief expected. No zh-TW file was written.

English:

- **Term format** `汉字 (Pinyin, gloss)` for the palace and star entries, `汉字 (Pinyin, gloss)` or `汉字 (gloss)` for the others: the app's catalog writes `汉字 · gloss` (`命主 · soul star`) and `Hua Lu`; I put pinyin without tone marks in the headword so a reader of English charts who sees only Chinese characters can find it. Pinyin without ü: **Zinv** (子女), **Ji'e** (疾厄).
- Glosses of the palace names are the dictionary's literal senses; the library's English charts say something else for several (疾厄 "health", 迁移 "surface", 仆役 "friends", 福德 "spirit", 官禄 "career"). The entries report both and say the library's word is a free translation.
- **命宫**: three English words are in use: "Life" (the picture), "soul" (the library), "life palace" (the headword). 命主 is "soul star" in the app's catalog while 命宫 is "soul" in the library.
- 财帛 "wealth and cloth", 田宅 "fields and dwellings", 疾厄 "illness and hardship" are my renderings of the dictionary's senses.
- "chain" for 紫微系 and 天府系; "twelve-god groups" for the 神煞 groups; "moving stars" for 流曜 (the library says period stars or horoscope stars); "surrounding palaces" in the 三方四正 headword; "flying transformations" for 飞化; "decadal period" for 大限 (the app's word); "nominal age" for 虚岁 (the app's word).
- 四化 is "four transformations" (the app's catalog) although the library's identifiers say "mutagen".
- 斗君 and 五虎遁 are left in Chinese.

## The term ids

`ziwei-palace`: 命宫, 身宫, 来因宫, 兄弟, 夫妻, 子女, 财帛, 疾厄, 迁移, 仆役, 官禄, 田宅, 福德, 父母.
`ziwei-hua`: 化禄, 化权, 化科, 化忌.
`ziwei-star`: 紫微, 天府, 天机, 太阳, 武曲, 天同, 廉贞, 太阴, 贪狼, 巨门, 天相, 天梁, 七杀, 破军.
`ziwei`: 十二宫, 宫干, 三方四正, 主星, 辅星, 杂曜, 五行局, 命主, 身主, 亮度, 四化, 飞化, 运限, 大限, 小限, 流年, 流月, 流曜, 神煞, 长生十二神, 博士十二神, 将前十二神, 岁前十二神, 真太阳时, 干支, 阴阳男女, 流派, 中州派, 闰月, 晚子时.

## CHART-TERMS ids with no text (the gaps): 52 of 84

The (i) will not appear on these marks until a term is written. Covered: all 14 `ziwei-palace`, all 4 `ziwei-hua`, the 14 主星 (32 of 84).

- `ziwei-star`, 辅星 (14): 左辅, 右弼, 文昌, 文曲, 天魁, 天钺, 禄存, 天马, 地空, 地劫, 火星, 铃星, 擎羊, 陀罗. Their rules are in the body of `ziwei:辅星`, not on the mark.
- `ziwei-star`, 杂曜 (38): 红鸾, 天喜, 天姚, 咸池, 解神, 三台, 八座, 恩光, 天贵, 龙池, 凤阁, 天才, 天寿, 台辅, 封诰, 天巫, 华盖, 天官, 天福, 天厨, 天月, 天德, 月德, 天空, 旬空, 截路, 空亡, 孤辰, 寡宿, 蜚廉, 破碎, 天刑, 阴煞, 天哭, 天虚, 天使, 天伤, 年解.

Concept ids the picture does not carry but the table uses have text without a mark: all 30 `ziwei:` ids. A legend entry ("What do these symbols mean?") lists only ids the picture carries.

## What other areas must know

- **`corepack pnpm i18n:zh-tw`** has to be run once all guides have landed (the shared table is built from the Simplified text of every shipped pack). `--check` fails until then.
- A server or e2e test that counts the built-in guides, or the terms of scope `ziwei`, will see a new guide. Its scope view now answers `ziwei-palace:*`, `ziwei-star:紫微` ..., and `ziwei:*`.
- Nothing in the web places a `<Hint term="ziwei:...">` yet.
- The independent second pass (plan 5.2 rule 6) has **not** happened; `checked_by` is empty on every item.

## Open questions for the owner

1. **Look first at** `ziwei:来因宫` (iztro only), `ziwei:将前十二神` and `ziwei:岁前十二神` (placing from iztro alone), `ziwei:飞化` (iztro plus one Chinese Wikipedia report), `ziwei:大限` (a rule the two texts word differently), and `ziwei:四化` (a table that differs between sources).
2. **Is a gloss of 福德 with "福" acceptable**, or should the entry give only the characters?
3. **52 star marks have no text.** Add per-star entries for the 14 辅星 (rules are all sourced) now, and the 38 杂曜 later with weaker classical backing?
4. **Quote script.** The Wikisource 全书 is mostly Simplified. Keep the quotations as transcribed, or fetch a Traditional edition?
5. The English term format (pinyin in the headword) against the catalog's `汉字 · gloss`.
