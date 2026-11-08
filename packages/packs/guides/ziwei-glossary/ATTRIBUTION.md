# Attribution: 紫微斗数 glossary (guide pack `ziwei-glossary`)

Built-in guide pack, version 1.1.0, scope `ziwei`: 62 terms in `en` and `zh-CN`, plus background entries (see the last section). Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-08 from the sources below, and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a star, palace, brightness grade,
transformation or period means (SPEC 6.10, P2): a term says what a word is, or how it is placed or counted.
The term ids use the three namespaces the chart picture's marks carry (`ziwei-palace`, `ziwei-star`, `ziwei-hua`, see `docs/CHART-TERMS.md`)
and `ziwei` for the concept words of the table and the settings (五行局, 大限, 亮度, 流派 ...).

## How the sources are used

Every claim in a term rests on a source that the drafter opened and read on 2026-11-08; the sources of each term are listed on the term
(`sources`, with `accessed`). Nothing is copied: definitions and facts are restated in new words. The only quotations are short lines of the
Qing-dynasty text 《紫微斗数全书》, which is in the public domain; they sit in `sources[].quote` with `quote_license: public-domain`, are spelled
exactly as the Wikisource transcription spells them (mostly Simplified characters), and were checked by script to occur in the fetched text. A line
that carries a value word is quoted only where the term is about the verse's placing rule, never in a body. The Chinese text was written from the
Chinese sources and the app's own interface words (the chart catalogs), not translated from the English.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| 《紫微斗数全书》, [Chinese Wikisource transcription](https://zh.wikisource.org/wiki/%E7%B4%AB%E5%BE%AE%E6%96%97%E6%95%B8%E5%85%A8%E6%9B%B8) (whole text and volumes 1 to 3) | The order and spelling of the twelve palace names; how the 命宫 and 身宫 are counted; the 起五行寅例 and the 五行局 examples; the placing verses of the 主星 (安南北斗诸星诀), 辅星, 命主, 身主, 博士 group, 大限, 小限 and 斗君; the 四化 verse | Public domain (Qing work; Wikisource states so). The transcription layer is CC BY-SA; no text of it is reproduced beyond the short quotations. | 2026-11-08 |
| iztro documentation, [docs.iztro.com](https://docs.iztro.com/) ("基础扫盲", "星盘介绍", "宫位知识", "星曜知识", "48神煞", "四化", "运限", "安星诀", and the developer pages "配置和插件", "运限", "星盘") | The terms of the chart (本宫, 对宫, 三方四正, 空宫, 流曜 ...), the layout of a palace cell, the 来因宫 rule, the 命主 and 身主 notes, the sequences of the 神煞, the options of the app's library (year divide, age divide, late 子 hour, algorithm) | © iztro.com, "original articles, credit the source when reposting". Facts only, restated in new words; the pages' readings of stars and palaces are **not** used. The site's author wrote the library the app uses, and says his reading of 紫微斗数 differs from some traditional ones. | 2026-11-08 |
| iztro 2.6.4 source ([SylarLong/iztro](https://github.com/SylarLong/iztro/tree/v2.6.4), `src/star/location.ts`, `src/astro/astro.ts`, `src/star/decorativeStar.ts`) | The placement code and the verse comments for the stars; the 来因宫 test; the 命主 and 身主 lookup; the direction rule of the 神煞 groups | MIT. Read, not copied; the app uses the library at this version. | 2026-11-08 |
| Chinese Wikipedia, [紫微斗数](https://zh.wikipedia.org/w/index.php?title=%E7%B4%AB%E5%BE%AE%E6%96%97%E6%95%B0&oldid=95419063) (revision of 2026-11-05) | The lists of names (主星, 辅星, 杂曜, 神煞), the alternative palace names, the four modern systems, the comparison of the 四化 verse in two books, the 晚子时 discussion, the Zhongzhou school's report of origin | CC BY-SA 4.0. A pointer for names and for what the article reports; the article itself carries maintenance banners and few references, so no fact rests on it alone except as an attributed report. | 2026-11-08 |
| Chinese Wikipedia, [太阳时](https://zh.wikipedia.org/wiki/%E5%A4%AA%E9%99%BD%E6%99%82) and [干支](https://zh.wikipedia.org/wiki/%E5%B9%B2%E6%94%AF); English Wikipedia, [Solar time](https://en.wikipedia.org/wiki/Solar_time) | Apparent (true) solar time and the equation of time; the sixty stem-branch pairs | CC BY-SA 4.0. Facts restated. | 2026-11-08 |
| 教育部《重编国语辞典修订本》, read through [moedict.tw](https://www.moedict.tw/) | The literal sense of the palace names and of 来因, 闰月 | © Ministry of Education, Taiwan (CC BY-ND 3.0 TW). Definitions restated in new words, none copied. | 2026-11-08 |
| English [Wiktionary](https://en.wiktionary.org/) entries 財帛, 官祿, 福德, 僕役, 奴僕, 遷移, 子女, 夫妻, 妻妾 | English glosses of the palace names | CC BY-SA 4.0. Glosses restated. | 2026-11-08 |
| Seshatlas itself: `packages/packs/methods/ziwei-default` (and its ATTRIBUTION), `docs/CHART-DATA-PACKS.md`, `docs/CHART-TERMS.md`, `packages/core/src/providers/ziwei.ts`, the chart catalogs of the web app | What the app places, which tables exist, the school names, the settings and their wording | Same licence as the project. | 2026-11-08 |
| One-off local checks (not committed): 32, 104 and 1,200 sample charts computed with iztro 2.6.4 | That the gaps of the 主星 chains, the 命主 and 身主 tables, the 来因宫 rule, the first-decade age and the starts and directions of the 神煞 groups hold in the app's library | The drafter's own test runs on 2026-11-08; the scripts were not kept. | 2026-11-08 |

## Sources that could not be opened or were not used

These were tried and are **not** used for any claim.

- Baidu Baike (baike.baidu.com): the request answers with a small bot-check page, not the article.
- 《十八飞星策天紫微斗数》, 《紫微斗数全集》 and 《紫微斗数捷览》: Chinese Wikisource has no page for them (HTTP 404). The text there called 紫微斗數 is the Wanli-era 續道藏 text; the Chinese Wikipedia article says its contents are not the 紫微斗数 in circulation today, and it was not used.
- ctext.org and other editions of the 全书 (the printed 全书 and 全集 editions): not checked; the Wikisource transcription may differ from a printed edition in single characters (for example it reads 免 in a line where 兔 is expected).
- The 林以斌 master's thesis (Fu Jen Catholic University, 2007) and the books of 王亭之 and 梁若瑜 that the Chinese Wikipedia article cites: printed or paywalled, not available to the drafter.
- English Wikipedia, "Zi wei dou shu": read, and **not used**. It makes many statements about origin and about the nature of stars, and gives a "life domain" for each palace, with references that could not be checked against the Chinese sources.
- docs.iztro.com pages "14主星" (`learn/major-star`), the second half of "14辅星", "37杂曜" and "格局", and the three volumes it reprints: not read for this guide; they hold the readings of stars that P2 excludes.

## Terms left out

See `docs/handoffs/m84b-ziwei-status.md`, "Terms I dropped and why".

## Background entries (M8.5, tranche 1: method level), added in version 1.1.0

Four entries in `background/en.yaml` and `background/zh-CN.yaml`, all targeting the built-in method pack `ziwei-default`: the books that carry Zi Wei Dou Shu, the school presets of the method pack and the Zhongzhou school,
the ascription to Chen Tuan, and where the four transformations come from. Every entry is a draft (`review.status: draft`, `drafted_by: agent`). They say where a thing comes from and who said so; none says what a star, palace or transformation
means (P2). Every sentence rests on a text that the drafter fetched and read on 2026-11-08, Chinese sources first; the Chinese entries were written from the Chinese texts, not translated from the English. Quotations are short passages of
public-domain texts (the *Ziwei doushu quanshu*, the Xu Daozang *Ziwei doushu*, the *Songshi*) kept in `sources[].quote` and checked by script to occur in the fetched text (whitespace ignored). Where the sources disagree or say nothing, the entry says so
(`traditional` for a told origin, `unknown` for the four transformations) and gives no verdict.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| 《紫微斗數全書》 and 《紫微斗數》 (Wanli *Xu Daozang*), Chinese Wikisource (full text of the first; page of the second; table of contents of 《萬曆續道藏》) | The three volumes of the *Quanshu* and the Luo preface; the verse of the four transformations with the example; the Xu Daozang text as a different book and its opening list of steps | The *Quanshu* is a Qing work and the Xu Daozang text a Ming work, both public domain. The Wikisource transcription layer is CC BY-SA 4.0; only short quotations are reproduced. | 2026-11-08 |
| 《宋史》 juan 457, "Yinyi zhuan shang", Chinese Wikisource | Chen Tuan's biography: courtesy name, title, love of the Changes, writings | Public domain (Yuan work). Transcription layer CC BY-SA 4.0. | 2026-11-08 |
| Chinese Wikipedia, 紫微斗数 and 王亭之 (pointers, not independent sources; the first carries "needs sources" banners) | The printed titles; the year 1581 for the *Jielan*; the *Xu Daozang* text differs; the four systems of the late 20th century; the Zhongzhou school "said to originate in Luoyang"; Wang Tingzhi's studies under Liu Huicang; Chen Tuan's dates | CC BY-SA 4.0. Facts restated and attributed in the text. | 2026-11-08 |
| iztro documentation, [docs.iztro.com](https://docs.iztro.com/) ("配置和插件", "四化") | Many schools with small differences in the four transformations and brightness; the `algorithm` option (default, zhongzhou); the library follows the *Quanshu* | © iztro.com. Facts restated; nothing quoted. | 2026-11-08 |
| Seshatlas itself: `packages/packs/methods/ziwei-default/schools.yaml` | What the four school presets are and what the Zhongzhou preset covers | Same licence as the project. | 2026-11-08 |

## Sources for the background entries that could not be opened, or were not used

- 《紫微斗數捷覽》 and 《紫微斗數全集》 (no Wikisource page) and any printed edition: not opened. The year 1581 and the other dates of the editions are Chinese Wikipedia's.
- 林以斌's thesis (Fu Jen Catholic University, 2007), 林庚凡's book and the books of 王亭之 and 梁若瑜: not available. The facts about the Zhongzhou school and Wang Tingzhi rest on Chinese Wikipedia alone, and are called "said".
- The development of Zi Wei Dou Shu in Taiwan and Hong Kong in the 20th century: **no entry**, because the only material found was Chinese Wikipedia, blog posts and bibliography lists that could not be checked (see the status file).
- English Wikipedia "Ziwei doushu": not used. Baidu Baike, bilibili posts and commercial charting sites turned up by search: not used.

## Entries left out

See `docs/handoffs/m85-bg-chinese-status.md`.
