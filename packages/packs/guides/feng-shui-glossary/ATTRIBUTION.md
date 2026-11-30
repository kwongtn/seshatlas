# Attribution: Feng Shui glossary (guide pack `feng-shui-glossary`)

Built-in guide pack, version 1.1.0, scope `feng-shui`, namespace `fengshui`: 19 terms in `en` and `zh-CN` (38 entries), no background entries. Pack licence: `CC0-1.0`. Version 1.1.0 (MM.D wave 3, slice F-3, the ring of the 24 mountains) adds `fengshui:mountain` and rewrites `fengshui:direction` so that it is true of the four letters of the ring as well as of the eight points of the compass and the plate.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-29 for the Eight Mansions compass and the Flying Stars plate (MM.D slices F-1 and F-2), and on 2026-11-30 (1.1.0) for the ring of the 24 mountains (slice F-3), and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a direction, a mansion, a trigram, a star, a palace, a mountain, a period or a year means
(SPEC 6.10, P2): a term says what a word is, or how a thing is counted or arranged.

**No mansion, killing or star name is glossed or translated** (the refused words of `apps/web/src/lib/charts/feng-shui-words.test.ts` apply to this guide in both languages). `fengshui:eight-mansions` is the **group term**
for all eight mansion names (`docs/adr/0085-chart-term-fallback.md`, as `bazi-concept:天干` serves the stems): it lists the eight names in the alphabetical order of the pack's ids, on purpose, and says that they have no class,
rank or grouping. The group entry (`fengshui:group`) is about Kua numbers only. There is **no entry for a single mansion, a single star name (1 White to 9 Purple) or a single mountain name**: the marks of the plate carry the plate
or position terms (`base-plate`, `mountain-plate`, `water-plate`, `annual-star`, `facing`, `sitting`), so a plate-star name needs no fallback of its own. Since 1.1.0 the 24 mountains are explained as a group by `fengshui:mountain` (a name and a span, in the pack's order, with no gloss of any name), which the span of the ring of the facing picture carries; `facing` and `sitting` point to it.

## How the sources are used (read this before signing the guide off)

**The drafter opened only the repository's own files and the evidence notes of the diagrams build** (`dg-evidence/B-fengshui.md`, `D2-fengshui-formats.md`, collector notes of 2026-11-29). It opened no web page and no book.
A statement that rests on a web page or a book is cited as "as cited in the pack's source note" or "the collector's reading of ...", with no `url` and no `accessed` date, and the cite says that the work was not opened by the drafter.
These sources are second-hand. The second pass that GUIDE-PACKS asks for (an independent check that each citation resolves and supports its sentence, with `checked_by`) has not been made.
The arithmetic stated in the entries (the Kua number, the cutting of a facing into one of 24 mountains, the flight of a plate, the period, the annual and monthly stars, the Tai Sui and the Three Killings) was read
from `feng-shui-kernel.ts` and the pack tables; the flight direction of a plate is a rule **fitted to 216 published charts and not quoted from a text**, and the entry says so.

Seshatlas is **not affiliated with or endorsed by** any school, teacher, publisher or practitioner of Feng Shui. The label "Feng Shui" names what is computed.

## Deviations from the rules of `docs/GUIDE-PACKS.md` (for the owner)

1. **The zh-CN text was not written from Chinese sources.** GUIDE-PACKS asks for a Chinese guide to be written from Chinese sources. No Chinese source on Feng Shui was consulted. The Chinese was written from the same facts as the English
   and from the app's own Chinese words (`FENG_SHUI_STRINGS_ZH_CN` and the `charts.fs.*` strings, `docs/WORDING-REVIEW.md` MM.7), and it needs a native reader. It is not a sentence-by-sentence translation.
2. **No `url` is cited** anywhere, for the reason above.
3. **No background entries** (they need a history source the drafter has opened).

## Sources

| Source | What it supports | Licence or status | Opened by the drafter |
|---|---|---|---|
| Seshatlas pack `packages/packs/methods/feng-shui-default` 1.0.0: `mansions.yaml`, `mountains.yaml`, `stars.yaml`, `periods.yaml`, `killings.yaml`, `schools.yaml` (the `source` note of each table) and its `ATTRIBUTION.md` | The eight trigrams with their Lo Shu numbers and compass points, the eight mansion names and the 64 direction cells, the two groups, the 24 mountains with spans, the nine palaces and the flight order, the nine periods, the annual and monthly anchors, the twelve branches, the three killing names and the four triads | CC0-1.0 (the project's own) | Yes |
| Seshatlas `packages/core/src/providers/feng-shui-kernel.ts`; `packages/core/src/chartviz/feng-shui-geometry.ts`, `feng-shui-mansions.ts`, `feng-shui-plate.ts`, `feng-shui-facing.ts`, `feng-shui-strings.ts`; `SPEC.md` section 12.14 | The Kua formula and the raw-5 rule, the mountain of a facing, the sitting mountain, the flight, the period, the annual star, the monthly plate, the Tai Sui and the Three Killings; what each mark of the pictures carries; the orientation | Same licence as the project | Yes |
| Evidence note D2 (`dg-evidence/D2-fengshui-formats.md`): the collector's readings of English Wikipedia *Luoshu Square*, *Bagua* and *Flying Star Feng Shui*, a Japanese blog table and an English table page of the Eight Mansions | The Lo Shu placement 1 N, 2 SW, 3 E, 4 SE, 5 centre, 6 NW, 7 W, 8 NE, 9 S with South at the top; the Later Heaven placement of the trigrams; the 24 mountains of 15 degrees; the agreement of two full tables with the pack on 64 of 64 cells; the three numbers of a Flying Star palace | CC BY-SA 4.0 (Wikipedia); the blog and table pages are not licensed for reuse, and nothing is copied | The note, yes; the pages, no |
| Evidence note B (`dg-evidence/B-fengshui.md`): what the tab holds, the pack's names-and-numbers-only rule, the refused-word lists | The P2 limits followed here | Same licence as the project | The note, yes |
| 欽定協紀辨方書 (Qing; public domain by age), 選擇紀要, 入地眼全書; the Wikibooks book *Feng Shui / Flying Star Feng Shui*; the MIT repository sunnyportal/xuan-kong-flying-stars; lunar-typescript 1.8.6 (MIT) | As cited in the pack's table notes: the Tai Sui and Three Killings tables and triads, the flight order and mountains, the annual and monthly stars, the periods | Per the pack's `ATTRIBUTION.md`; facts and numbers only | No: cited through the pack's notes |

## Words for a native reader (to join `docs/WORDING-REVIEW.md`, section MM.7 Feng Shui)

zh-CN headwords taken from the app's strings: 命卦, 卦, 组 (here 东四命与西四命), 八宅, 方位, 基盘, 山盘, 水盘, 宫, 运, 向, 坐, 太岁, 五黄 (the picture's `star5`), 流年, 流月, 顺飞, 逆飞. Headwords **coined for this guide** and not settled:
流年星 (annual star), 流月盘 (monthly plate), 三煞 (Three Killings), 飞行方向 (flight), 东四命与西四命 as one heading. The eight mansion names (伏位, 祸害, 绝命, 六煞, 生气, 天医, 五鬼, 延年) and 劫煞, 灾煞, 岁煞
appear only as names, with no gloss, exactly as the pack carries them; the owner's questions 3 and 7 of the MM.7 section (value-laden names) apply to them unchanged.

Wave 3 (1.1.0): 山（二十四山） is the heading of `fengshui:mountain` (the picture's own words are 山 and 二十四山, `feng-shui-facing-strings.ts`; the parenthesis is coined to tell the span from 山盘); the `direction` entry now says in one short sentence that the ring of the facing picture writes only the four letters N, E, S and W and that a point holds three mountains. No mountain name is glossed, listed with a meaning or translated.
