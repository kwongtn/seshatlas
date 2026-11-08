# M8.4b status: the 八字 glossary (built-in guide `bazi-glossary`)

Decision record: [ADR-0082](../adr/0082-built-in-guides.md) (built-in guides) and [ADR-0083](../adr/0083-chart-terms.md) (the chart terms this guide answers). Authors' guide: `docs/GUIDE-PACKS.md`.
Closed list of ids: `docs/CHART-TERMS.md`. The pilot and the habits: `docs/handoffs/m83-pilot-status.md`. Built 2026-11-08 by an agent. SPEC.md, README.md, `schemas/`, `docs/WORDING-REVIEW.md`,
`docs/IMPLEMENTATION.md` and the zh-TW conversion table were not touched (the shared table must be regenerated once after all guides land: `corepack pnpm i18n:zh-tw`; `--check` fails until then).

## What shipped

- `packages/packs/guides/bazi-glossary/`: `guide.yaml` (id `bazi-glossary`, 1.0.0, publisher `builtin`, `CC0-1.0`, scope `bazi`, locales `en` and `zh-CN`, the nine `bazi-*` namespaces, `targets` the method pack `bazi-default` `^1.0.0`),
  `terms/en.yaml`, `terms/zh-CN.yaml`, `ATTRIBUTION.md`. Commit `2f84677`.
- **35 terms** (70 items), all `review: draft` by an agent. 3 to 5 sources each: 123 source entries per language, 20 short quotations of classical texts (`quote_license: public-domain`, each checked by script against the
  fetched text), 6 sources flagged `reports_dispute`.
- `seshatctl pack validate` (absolute path): valid, 0 errors, 0 warnings. `packages/packs/guides.test.ts`: 29 tests pass (it also covers the other agents' folders as they stood).
- Nothing was placed on a screen. The ids that are not in the closed list of `CHART-TERMS.md` (`bazi-concept:四柱`, `干支`, `阴阳`, `起运`, `流年`, `节`, `节气`, `时辰`, `真太阳时`, `晚子时`, `流派`) are reachable from the Glossary
  page and from `see` links, and are ready for `<Hint term="...">` placements in the table and the settings (M8.3 proper). They sit in `bazi-concept` because the brief fixed the namespaces; no `bazi` namespace was added.

## Method

Chinese sources first, as the brief says. The text of each was fetched with `curl -A "Mozilla/5.0"` as raw wikitext or HTML and searched in full; every quotation was verified by script (whitespace ignored). The rule that defines the ten gods
was checked by script against the library's own table for all 100 stem pairs: no mismatch. The ten-god names were also checked against the opening table of the 渊海子平 for both 甲 and 乙. The 12 stage 长生 branches, the 30 nayin
names and the hidden-stem sets were read from the app's pack and compared with the texts by script or by eye. Lint false hits found and rephrased (never silenced): `会` inside the title *三命通会* and in 会注明, 才会, 不会 (11 hits); the zh bodies
now say "明代一部命理书" for that book (the title stays in the `sources`, which are not linted).

## The sources

**Read and used** (each term lists its own; the table in `ATTRIBUTION.md` has the licences):

- 《钦定协纪辨方书》 (钦定四库全书 text) vol. 1, on Chinese Wikisource: Cai Yong's 干 and 支, the element groupings, the generating and overcoming orders, the 长生 of the elements and the 阳顺阴逆 saying, 纳音, the month-stem and hour-stem verses.
- 《三命通会》 vols. 1 and 2 (Ming): generating and overcoming, 纳音, stems' yin and yang, the twelve stages, the hidden stems with days (a different table), the 大运 rule with 折除 (3 days = 1 year) and direction, 节 and 中, the 年为本 and 日为主 passage.
- 《渊海子平》: the ten-god table from 甲 and 乙, the '论日为主' grouping, the hidden-stem verse.
- 《大统历志》 vol. 6: the day cycle from 子正初刻 to 夜子初四刻.
- Hong Kong Observatory: 二十四节气 and 天干和地支 (simplified view): the 24 terms with longitudes, the sixty-pair table, the double-hour table, the month-stem and hour-stem tables.
- lunar-typescript 1.8.6 (the installed source) and astronomy-engine 2.1.19 (the installed type documentation); the app's own pack, provider, and catalogs.
- Chinese Wikipedia 子 (地支), 干支, 均時差, 八字命学: **pointers only** (see "thinnest-sourced").

**Read, not used for any claim:** 《滴天髓》 (table of contents only); 《三命通会》 vols. 3 to 9 and the rest of the 渊海子平 (searched for the late 子 hour and the 立春 year boundary); Chinese Wikipedia 八字.

**Could not open, or no usable result:** the books cited by Chinese Wikipedia (张培瑜 et al. 2008, 林啓元 1992, 黄四明 2019) and GB/T 33661-2017; 6tail.cn (host did not resolve); ctext.org (only the front page answered); two HKO pages (double
hours, equation of time: 404); 《天经或问》 vol. 3 and 《乐律表微》 vol. 3 (the passages Chinese Wikipedia cites for the day change; no matching text). Effect: no classical text in my hands states the 立春 year boundary or defines
流年 as a term, so those rest on the library, the app and a Wikipedia pointer; no date or "first used" claim is made anywhere.

## Terms I dropped, and why

| Candidate | Why it is not there |
|---|---|
| 空亡 | The app does not compute or draw it (no hit in the providers or the pictures). A term for a thing the app never shows has no place to appear. |
| 刑冲合害 (relations) | The pictures draw no relations. Not in the closed list either. |
| 用神, 喜神, 忌神, 格局, 身强 and 身弱 | Interpretation concepts; the app does not interpret. Also on the brief's out-list. |
| 神煞 (stars and sha) | Not drawn; and every one carries a value (吉 or 凶) in its sources. |
| 人元司令, 月令, 提纲 | Not drawn. 人元 is an alias of 藏干. |
| 虚岁 (nominal age) | The chart prints it; no Chinese reference defining it was read. It is used inside 大运 and 流年 without its own entry. |
| The meaning of any ten god, stage, stem, branch, element, nayin | Interpretation (c). The nayin names are defined by the table and their last character only; the images in the names (海中金 and the rest) are left out because the only readings of them are symbolism in the sources, which the rules allow only as history. |
| The literal glosses of the twelve stage names (沐浴 "bathing", 死 "death", 墓 "tomb" ...) | They read as statements about a person in an English popover. The names are listed, in order, with no gloss. |
| The 24 solar terms each as an entry | Only 立春 has one (the one the brief names, and the year boundary). The other 23 are listed with their longitudes in `bazi-concept:节气`. Candidates for a later round. |
| 李虚中 and 徐子平 | Attributions of the method. The brief puts them in the background tranche. |
| 早子时 as a term of its own | Defined inside `bazi-concept:晚子时` (alias and body). |

## Self-check against the writer tests (plan 5.1), term by term

Legend as in the pilot: **y** passes; **-** does not apply; **b** a claim about the past or a tradition, allowed only to name or place the word, with a source (test 3). Test 1: true for anyone charted. 2: no will, should, signals, good, bad,
strong or weak about a placement. 3: sourced. 4: symbolism only as an attributed report. 5: a name is glossed literally; no subject matter. 6: no "nature" of a star.

| Term | 1 | 2 | 3 | 4 | 5 | 6 | Sources and notes |
|---|---|---|---|---|---|---|---|
| 四柱 | y | y | y | - | y | - | HKO; Wikipedia pointer for the other names |
| 干支 | y | y | y | - | y | - | HKO table; 协纪辨方书 (Cai Yong's gloss, as a report). "Only half of the 120 combinations occur" is checked by script from the order |
| 天干 | y | y | y | - | y | - | 协纪辨方书; 三命通会; library. Element and polarity as a table of membership only |
| 地支 | y | y | y | - | y | - | Library table; the seasonal grouping of the 协纪辨方书 reported beside it (`reports_dispute`) |
| 阴阳 | y | y | y | - | y | - | 三命通会; 协纪辨方书; provider. Polarity is a place in the order, never a nature |
| 五行 | y | y | y | - | y | - | 协纪辨方书 (both cycles, three orders of the five), 三命通会. No "generating is good" |
| 十神 | y | y | y | - | y | - | 渊海子平; library table (100 pairs). Names the classes, never what a class means |
| 藏干 | y | y | b | - | y | - | 渊海子平 verse (same sets), 三命通会 (a different table, `reports_dispute`), library, pack |
| 纳音 | y | y | y | - | y | - | 协纪辨方书; 三命通会; pack. No image or character of any name |
| 十二长生 | y | y | b | - | y | - | 协纪辨方书 (the earth placement and the 阳顺阴逆 saying reported, `reports_dispute`); 三命通会; pack. No gloss of the names |
| 大运 | y | y | y | - | y | - | 三命通会 rule; library; payload |
| 起运 | y | y | y | - | y | - | 三命通会 (3 days = 1 year); library (1 day = 4 months, a double hour = 10 days, or to the minute) |
| 流年 | y | y | y | - | y | - | Library and app only; no classical definition read (see questions) |
| 节 | y | y | y | - | y | - | HKO; 三命通会 (节 and 中 of each month); library; Wikipedia pointer |
| 节气 | y | y | y | - | y | - | HKO (longitudes); 三命通会 |
| 立春 | y | y | y | - | y | - | HKO; library; Wikipedia pointer for the lunar new year contrast |
| 时辰 | y | y | y | - | y | - | HKO double-hour table |
| 真太阳时 | y | y | y | - | y | - | astronomy-engine documentation; Wikipedia pointer for apparent and mean time; provider |
| 晚子时 | y | y | b | - | y | - | Wikipedia pointer for the two practices (`reports_dispute`); 大统历志; library. Names both, ranks neither |
| 流派 | y | y | y | - | y | - | The pack's `schools.yaml`; the settings. States they are presets, not historical schools |
| 年柱, 月柱, 日柱, 时柱 | y | y | y | - | y | - | HKO tables; 协纪辨方书 verses; library. 日柱 says only that its stem is the 日主 |
| 比肩 ... 正印 (10) | y | y | y | - | y | - | Each: the relation rule, the example for 甲 and 乙, the alternative names (偏官, 枭神, 倒食, 印绶, 败财) with the 渊海子平 table as the source; the English gloss is the app's own |
| 日主 | y | y | b | - | y | - | 三命通会 (reading from the year against from the day, `reports_dispute`); 渊海子平; Wikipedia pointer for 日元 and 命主 |

Things I changed while checking, so that the next drafter sees the failure modes: the first draft of the 地支 entry gave only the app's grouping, and the 协纪辨方书 gives a seasonal one (寅卯辰 木 ...), so both are now stated; a draft of
the 十二长生 entry said the yang-forward rule was "one saying among others", which the text does not say (it says there is also such a saying), so it was reworded; a sentence that the stems are "coloured by element" was removed
because I had not checked it; "the Ming Datong calendar" was removed because no page I read says Ming; 起运 first said "the classical rule", which no source calls it, and now says what the app's settings call it; a sentence on the clock
and the zone meridian in 真太阳时 had no source and was replaced by the app's own setting text; the 协纪辨方书's 洪范家 "寄旺" was rephrased to "寄" to avoid a strength word.

## Renderings and wordings that are NOT settled (for `docs/WORDING-REVIEW.md`; the orchestrator merges them)

1. **English `term` convention.** The brief asks for pinyin plus gloss with the Chinese in `aliases`. I wrote `Sizhu (Four Pillars)`, `Zhengguan (Direct Officer)`, `Nayin (sound element)`, with the Chinese and the tone-marked pinyin in `aliases`.
   The app's own English chart words are mixed (`四柱 · the four pillars` in rows, `Nayin`, `Luck Cycles (大运)`, `Seven Killings`). The owner should confirm the convention before the other chart guides copy it.
2. **Ten-god English glosses** (Friend, Rob Wealth, Eating God, Hurting Officer, Indirect Wealth, Direct Wealth, Seven Killings, Direct Officer, Indirect Resource, Direct Resource) are the app's own (`bazi-render.ts`), not a standard; other English books use
   other names (Companion, Output, Power, Resource ...). Not verified in any book.
3. **偏印 / 枭神 / 倒食, 七杀 / 偏官, 正印 / 印绶, 劫财 / 败财**: the entries use the app's default names and list the others as aliases, with the 渊海子平 table as the source for the older ones. Whether 偏印 or 枭神 should be the headword is the owner's call.
4. **"明代一部命理书" in the zh bodies** stands for the 《三命通会》, only because the P2 lint's `会` rule hits the title (a false hit that cannot be silenced). The title is in the `sources`. A person may prefer another way, such as a footnote style.
5. **Tone-marked pinyin** is mine (for example `shíchen` for 时辰, `shí'èr chángshēng`). Not checked against a dictionary I opened.
6. **日元** (alias of 日主) and **命主**: from the Chinese Wikipedia article 八字命学, which cites a 2019 book I could not open.
7. **十二宫 and 寄生十二宫** as aliases of 十二长生: the 三命通会 calls the twelve names "五行寄生十二宫"; the word "十二宫" alone is also used for the 紫微 palaces, so the alias may confuse. Candidate to drop.
8. **"传统" for the second ten-god table** is the app's `classic` table, shown as "Classical ten god names" in the English settings; the 渊海子平 is the source of the older names, not of the label.
9. **流派** for "school": the app's own Chinese word for a school preset. The built-in presets are not historical schools, and the entry says so; the owner may want a different Chinese word.
10. **晚子时 / 子初换日 / 子正换日 / 夜子时 / 早子时** are the names the sources use (Chinese Wikipedia; 大统历志 for 夜子); which of 晚子时 and 夜子时 the app's catalogs prefer is mixed (`晚子时` in the settings).

## Thinnest-sourced terms (look at these first)

- **流年**: the app and the library only; no classical text defining the term was read.
- **立春** and **节** (the year and month boundary): the library, HKO's list of terms, the 三命通会's 节 and 中 labels, and a Chinese Wikipedia pointer whose cited book I could not open. No classical sentence "the year changes at 立春" was found.
- **晚子时**: Chinese Wikipedia (a pointer) for the two practices, one passage of the 大统历志 for the astronomers' day, the library for what the app does. No astrological text stating the two practices was read.
- **真太阳时**: a documentation line of astronomy-engine, a Wikipedia pointer and the app's own setting text. No Chinese reference page on 真太阳时 was opened.
- **日主**: the "年 against 日" passage of the 三命通会 and the 子平 passage of the 渊海子平 are two different texts; the entry reports both and gives no verdict.
- **藏干**: the 渊海子平 verse and the library agree; the 三命通会 table differs (the entry says so). Which stems a branch hides is a table with several versions.
- **阴阳 of the branches**: from the 协纪辨方书 '六辰' line (its text has the variant 己 for 巳 in that line, so it is not quoted).

## Term ids (final enough to place hints on; wording may still change, bump `version` after)

`bazi-concept:` 四柱, 干支, 天干, 地支, 阴阳, 五行, 十神, 藏干, 纳音, 十二长生, 大运, 起运, 流年, 节, 节气, 时辰, 真太阳时, 晚子时, 流派 (19).
`bazi-pillar:` year, month, day, hour (4).
`bazi-ten-god:` 比肩, 劫财, 食神, 伤官, 偏财, 正财, 七杀, 正官, 偏印, 正印, 日主 (11).
`bazi-solar-term:` 立春 (1).

## CHART-TERMS ids that have NO text (the gaps)

The pillars picture has 92 ids and the sky ring 43 (`docs/CHART-TERMS.md`). Covered: all 4 `bazi-pillar`, all 11 `bazi-ten-god` (the ten and 日主), all 8 `bazi-concept` of the closed list, and `bazi-solar-term:立春`. **Not covered (they draw no (i)):**

- `bazi-stem:` 甲 乙 丙 丁 戊 己 庚 辛 壬 癸 (10): defined in the table inside `bazi-concept:天干`.
- `bazi-branch:` 子 丑 寅 卯 辰 巳 午 未 申 酉 戌 亥 (12, on both pictures): in `bazi-concept:地支`.
- `bazi-element:` 木 火 土 金 水 (5): in `bazi-concept:五行`.
- `bazi-nayin:` the 30 names (30): the table is in `bazi-concept:纳音`; the names are not defined one by one on purpose.
- `bazi-stage:` the 12 stage names (12): listed in `bazi-concept:十二长生`; no glosses on purpose.
- `bazi-solar-term:` the other 23 terms (23): listed with their longitudes in `bazi-concept:节气`.
- `planet:*` on the sky ring (7): answered by the Western guide, as ADR-0083 says.

That is 92 of the 116 distinct `bazi-*` ids in the two lists (the 12 branch ids are on both pictures); 24 have text. The 7 `planet:` ids on the ring are the Western guide's. The stems, branches and elements are the most visible marks of the picture (every cell
has a stem, a branch and an element chip), so **a beginner who focuses a 甲 or a 子 gets no (i)**. Two ways to close this without writing 27 templated entries: (a) a fallback in `chartTerms` that maps `bazi-stem:*`, `bazi-branch:*` and
`bazi-element:*` to the concept term of the same family (`bazi-concept:天干`, `地支`, `五行`), or (b) write the 27 short entries from the same tables (each is one line of classification). I did not touch `packages/core` or `apps/web`.

## Open questions for the owner

1. **The 27 stem, branch and element ids**: fallback to the concept entry (code change, no new text) or short entries of their own? See the gaps.
2. **Is "pinyin (gloss)" the right English headword?** See wording item 1. It affects every later chart guide.
3. **The Chinese Wikipedia pointers** carry the 立春 contrast, the two day-change practices, the apparent-solar-time definition and the 日元 alias. Each cites a book or a standard I could not open. Keep them as pointers, or hold the entries until a Chinese reference is found?
4. **流年** has no classical definition read. Keep it as an app-only term, or drop it?
5. **The independent second pass** (plan 5.2 rule 6) has not happened. `checked_by` is empty on every item. I checked each quotation and each table by script, which is not the same.
