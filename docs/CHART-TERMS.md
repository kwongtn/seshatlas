# Chart terms: the ids a chart picture can explain

For the people (and agents) who write guide packs for the chart traditions. The pictures of the Western wheel, the 紫微 chart and the two 八字 pictures can explain their symbols with the same
small (i) as the rest of the app, **when Beginner mode is on and a guide defines the term**. This file is the closed list of term ids those pictures carry. The code is
`packages/core/src/chartviz/terms.ts` (`CHART_TERMS`); a test keeps this file and that constant identical. The decision record is [ADR-0083](adr/0083-chart-terms.md); the guide format is
[GUIDE-PACKS.md](GUIDE-PACKS.md) and SPEC section 6.10.

## How a term reaches the person

1. A scene builder puts a `term` on a node of the picture (`planet:mars` on the Mars group). The id depends only on the calculation's language independent keys: never on the interface language,
   the chart language, the birth place or a privacy setting. A mark with no such key (an older stored payload, a name a chart-data pack replaced) has no term.
2. In Beginner mode, a mark that is focused or pinned shows an (i) in the picture's readout, and a button "What do these symbols mean?" under the picture lists the terms **used in this chart**.
   Both only show a term that **resolves**: no guide that defines the id means no (i), no list entry and no dead end.
3. Which guide answers is found by the id's **namespace** (the part before the colon): the scope of an id is the scope of the enabled guide that lists the namespace in its `namespaces`
   (SPEC 6.10). **A guide for a chart scope must therefore list the namespaces below in `guide.yaml`**; the default `namespaces: [<scope>]` covers none of them. The person's chosen guide of the scope
   answers first, then the built-in one, per term id, as for every other term.

| Scope | Namespaces the guide lists |
| --- | --- |
| `western-astrology` | `planet`, `point`, `asteroid`, `angle`, `sign`, `aspect`, `house-system`, `motion` |
| `ziwei` | `ziwei-palace`, `ziwei-star`, `ziwei-hua` |
| `bazi` | `bazi-pillar`, `bazi-stem`, `bazi-branch`, `bazi-ten-god`, `bazi-element`, `bazi-nayin`, `bazi-stage`, `bazi-concept`, `bazi-solar-term` |

Do not list `planet` in a 八字 guide: the 八字 sky ring draws the Sun, the Moon and five planets and uses the same `planet:*` ids, so its (i) is answered by the Western guide. A namespace listed by guides of
two scopes is a validator warning, and a built-in guide must have none.

## What a term may say (P2)

A term id **names** a thing; the guide text **defines the word** and nothing more. Write what the word is, its literal gloss, its place in a structure, how it is counted. Never what a placement means for
a person, never the "nature" of a star or a ten god, never the subject matter of a house or a palace, never good or bad, strong or weak. Test each sentence: would it be equally true for anyone who is charted?
For example `ziwei-palace:夫妻` may give the literal gloss "spouse" and say it is one of the twelve palace roles; it may not say what the palace shows about a marriage. `ziwei-star:紫微` may say it is the star
named 紫微 and one of the fourteen 主星; it may not describe its character. `house-system:placidus` says how the houses are divided, not what a house is about (the house numbers themselves have no term).

Names of 紫微 and 八字 terms are written in Simplified Chinese (the calculation's own key); the app converts a Simplified guide text for a Traditional reader. Put the English, pinyin and Traditional spellings in `aliases`.

## Not covered, on purpose

- What a house, palace, star, ten god or aspect **means**: interpretation, not a term (P2).
- House numbers (`western.house.<n>` names only the system, see `house-system`).
- 紫微: the 亮度 labels (庙, 旺 ...), the 长生 twelve gods in the corner of a palace, the 博士, 将前 and 岁前 rows, the 大限 age range, a star that a chart-data pack adds beyond the default placement
  (the 中州 stars), and the 流曜 of a period. The payload gives these in the chart language without a language independent key, so a term for them would depend on the language.
- Western: the degree labels, and the Vertex (the picture does not draw it).
- 八字: the 流年, the age ranges and years of a 大运, and the words that say the chart used 真太阳时 (the picture never prints the shift).

A new id is added in `terms.ts`, here and in the guide, together; the test fails if the list and this file differ.

## Western wheel (`western`)

54 term ids.

| Term id | What it names | Scene node |
| --- | --- | --- |
| `planet:sun` | the planet or luminary sun | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:moon` | the planet or luminary moon | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:mercury` | the planet or luminary mercury | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:venus` | the planet or luminary venus | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:mars` | the planet or luminary mars | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:jupiter` | the planet or luminary jupiter | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:saturn` | the planet or luminary saturn | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:uranus` | the planet or luminary uranus | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:neptune` | the planet or luminary neptune | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:pluto` | the planet or luminary pluto | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `point:north-node` | the calculated point north-node | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `point:south-node` | the calculated point south-node | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `point:lilith` | the calculated point lilith | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `asteroid:chiron` | the minor body chiron | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `asteroid:ceres` | the minor body ceres | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `asteroid:pallas` | the minor body pallas | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `asteroid:juno` | the minor body juno | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `asteroid:vesta` | the minor body vesta | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `angle:ascendant` | the chart angle ascendant | `western.angle.<id>` (spoke), and for ascendant and midheaven also `western.body.<id>`, `western.grid.body.<id>` |
| `angle:midheaven` | the chart angle midheaven | `western.angle.<id>` (spoke), and for ascendant and midheaven also `western.body.<id>`, `western.grid.body.<id>` |
| `angle:descendant` | the chart angle descendant | `western.angle.<id>` (spoke), and for ascendant and midheaven also `western.body.<id>`, `western.grid.body.<id>` |
| `angle:imum-coeli` | the chart angle imum-coeli | `western.angle.<id>` (spoke), and for ascendant and midheaven also `western.body.<id>`, `western.grid.body.<id>` |
| `sign:aries` | the zodiac sign aries | `western.sign.<id>` (group) |
| `sign:taurus` | the zodiac sign taurus | `western.sign.<id>` (group) |
| `sign:gemini` | the zodiac sign gemini | `western.sign.<id>` (group) |
| `sign:cancer` | the zodiac sign cancer | `western.sign.<id>` (group) |
| `sign:leo` | the zodiac sign leo | `western.sign.<id>` (group) |
| `sign:virgo` | the zodiac sign virgo | `western.sign.<id>` (group) |
| `sign:libra` | the zodiac sign libra | `western.sign.<id>` (group) |
| `sign:scorpio` | the zodiac sign scorpio | `western.sign.<id>` (group) |
| `sign:sagittarius` | the zodiac sign sagittarius | `western.sign.<id>` (group) |
| `sign:capricorn` | the zodiac sign capricorn | `western.sign.<id>` (group) |
| `sign:aquarius` | the zodiac sign aquarius | `western.sign.<id>` (group) |
| `sign:pisces` | the zodiac sign pisces | `western.sign.<id>` (group) |
| `aspect:conjunction` | the aspect conjunction | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:semi-sextile` | the aspect semi-sextile | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:semi-square` | the aspect semi-square | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:sextile` | the aspect sextile | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:quintile` | the aspect quintile | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:square` | the aspect square | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:trine` | the aspect trine | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:sesquiquadrate` | the aspect sesquiquadrate | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:biquintile` | the aspect biquintile | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:quincunx` | the aspect quincunx | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:opposition` | the aspect opposition | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `house-system:placidus` | the house system placidus that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:koch` | the house system koch that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:whole-sign` | the house system whole-sign that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:equal` | the house system equal that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:porphyry` | the house system porphyry that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:regiomontanus` | the house system regiomontanus that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:campanus` | the house system campanus that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:topocentric` | the house system topocentric that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `motion:retrograde` | the apparent motion retrograde | `western.body.<id>.retro` and `western.transit.body.<id>.retro` (the mark) |

## 紫微 chart (`ziwei`)

84 term ids.

| Term id | What it names | Scene node |
| --- | --- | --- |
| `ziwei-palace:命宫` | the palace role 命宫 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:兄弟` | the palace role 兄弟 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:夫妻` | the palace role 夫妻 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:子女` | the palace role 子女 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:财帛` | the palace role 财帛 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:疾厄` | the palace role 疾厄 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:迁移` | the palace role 迁移 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:仆役` | the palace role 仆役 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:官禄` | the palace role 官禄 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:田宅` | the palace role 田宅 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:福德` | the palace role 福德 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:父母` | the palace role 父母 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:身宫` | the palace mark 身宫 | `ziwei.palace.<branch>.mark.soul` (命宫, with the role above), `.mark.body` (身宫), `.mark.original` (来因宫) |
| `ziwei-palace:来因宫` | the palace mark 来因宫 | `ziwei.palace.<branch>.mark.soul` (命宫, with the role above), `.mark.body` (身宫), `.mark.original` (来因宫) |
| `ziwei-star:紫微` | the star named 紫微 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天机` | the star named 天机 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:太阳` | the star named 太阳 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:武曲` | the star named 武曲 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天同` | the star named 天同 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:廉贞` | the star named 廉贞 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天府` | the star named 天府 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:太阴` | the star named 太阴 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:贪狼` | the star named 贪狼 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:巨门` | the star named 巨门 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天相` | the star named 天相 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天梁` | the star named 天梁 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:七杀` | the star named 七杀 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:破军` | the star named 破军 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:左辅` | the star named 左辅 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:右弼` | the star named 右弼 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:文昌` | the star named 文昌 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:文曲` | the star named 文曲 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天魁` | the star named 天魁 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天钺` | the star named 天钺 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:禄存` | the star named 禄存 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天马` | the star named 天马 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:地空` | the star named 地空 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:地劫` | the star named 地劫 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:火星` | the star named 火星 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:铃星` | the star named 铃星 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:擎羊` | the star named 擎羊 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:陀罗` | the star named 陀罗 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:红鸾` | the star named 红鸾 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天喜` | the star named 天喜 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天姚` | the star named 天姚 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:咸池` | the star named 咸池 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:解神` | the star named 解神 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:三台` | the star named 三台 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:八座` | the star named 八座 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:恩光` | the star named 恩光 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天贵` | the star named 天贵 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:龙池` | the star named 龙池 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:凤阁` | the star named 凤阁 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天才` | the star named 天才 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天寿` | the star named 天寿 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:台辅` | the star named 台辅 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:封诰` | the star named 封诰 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天巫` | the star named 天巫 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:华盖` | the star named 华盖 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天官` | the star named 天官 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天福` | the star named 天福 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天厨` | the star named 天厨 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天月` | the star named 天月 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天德` | the star named 天德 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:月德` | the star named 月德 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天空` | the star named 天空 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:旬空` | the star named 旬空 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:截路` | the star named 截路 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:空亡` | the star named 空亡 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:孤辰` | the star named 孤辰 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:寡宿` | the star named 寡宿 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:蜚廉` | the star named 蜚廉 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:破碎` | the star named 破碎 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天刑` | the star named 天刑 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:阴煞` | the star named 阴煞 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天哭` | the star named 天哭 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天虚` | the star named 天虚 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天使` | the star named 天使 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天伤` | the star named 天伤 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:年解` | the star named 年解 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-hua:化禄` | the 四化 transformation 化禄 | `ziwei.mutagen.<lu|quan|ke|ji>` (the mark on a star) and `ziwei.flying.<lu|quan|ke|ji>` (a 飞化 line) |
| `ziwei-hua:化权` | the 四化 transformation 化权 | `ziwei.mutagen.<lu|quan|ke|ji>` (the mark on a star) and `ziwei.flying.<lu|quan|ke|ji>` (a 飞化 line) |
| `ziwei-hua:化科` | the 四化 transformation 化科 | `ziwei.mutagen.<lu|quan|ke|ji>` (the mark on a star) and `ziwei.flying.<lu|quan|ke|ji>` (a 飞化 line) |
| `ziwei-hua:化忌` | the 四化 transformation 化忌 | `ziwei.mutagen.<lu|quan|ke|ji>` (the mark on a star) and `ziwei.flying.<lu|quan|ke|ji>` (a 飞化 line) |

## 八字 pillars (`bazi-pillars`)

92 term ids.

| Term id | What it names | Scene node |
| --- | --- | --- |
| `bazi-pillar:year` | the year pillar | `bazi.pillar.<year|month|day|hour>` (the pillar column) |
| `bazi-pillar:month` | the month pillar | `bazi.pillar.<year|month|day|hour>` (the pillar column) |
| `bazi-pillar:day` | the day pillar | `bazi.pillar.<year|month|day|hour>` (the pillar column) |
| `bazi-pillar:hour` | the hour pillar | `bazi.pillar.<year|month|day|hour>` (the pillar column) |
| `bazi-stem:甲` | the heavenly stem 甲 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:乙` | the heavenly stem 乙 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:丙` | the heavenly stem 丙 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:丁` | the heavenly stem 丁 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:戊` | the heavenly stem 戊 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:己` | the heavenly stem 己 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:庚` | the heavenly stem 庚 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:辛` | the heavenly stem 辛 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:壬` | the heavenly stem 壬 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:癸` | the heavenly stem 癸 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-branch:子` | the earthly branch 子 | `bazi.pillar.<p>.branch` |
| `bazi-branch:丑` | the earthly branch 丑 | `bazi.pillar.<p>.branch` |
| `bazi-branch:寅` | the earthly branch 寅 | `bazi.pillar.<p>.branch` |
| `bazi-branch:卯` | the earthly branch 卯 | `bazi.pillar.<p>.branch` |
| `bazi-branch:辰` | the earthly branch 辰 | `bazi.pillar.<p>.branch` |
| `bazi-branch:巳` | the earthly branch 巳 | `bazi.pillar.<p>.branch` |
| `bazi-branch:午` | the earthly branch 午 | `bazi.pillar.<p>.branch` |
| `bazi-branch:未` | the earthly branch 未 | `bazi.pillar.<p>.branch` |
| `bazi-branch:申` | the earthly branch 申 | `bazi.pillar.<p>.branch` |
| `bazi-branch:酉` | the earthly branch 酉 | `bazi.pillar.<p>.branch` |
| `bazi-branch:戌` | the earthly branch 戌 | `bazi.pillar.<p>.branch` |
| `bazi-branch:亥` | the earthly branch 亥 | `bazi.pillar.<p>.branch` |
| `bazi-ten-god:比肩` | the ten-god row entry 比肩 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:劫财` | the ten-god row entry 劫财 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:食神` | the ten-god row entry 食神 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:伤官` | the ten-god row entry 伤官 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:偏财` | the ten-god row entry 偏财 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:正财` | the ten-god row entry 正财 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:七杀` | the ten-god row entry 七杀 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:正官` | the ten-god row entry 正官 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:偏印` | the ten-god row entry 偏印 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:正印` | the ten-god row entry 正印 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:日主` | the ten-god row entry 日主 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-element:木` | the element 木 | `bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars) |
| `bazi-element:火` | the element 火 | `bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars) |
| `bazi-element:土` | the element 土 | `bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars) |
| `bazi-element:金` | the element 金 | `bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars) |
| `bazi-element:水` | the element 水 | `bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars) |
| `bazi-nayin:海中金` | the 纳音 name 海中金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:炉中火` | the 纳音 name 炉中火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:大林木` | the 纳音 name 大林木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:路旁土` | the 纳音 name 路旁土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:剑锋金` | the 纳音 name 剑锋金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:山头火` | the 纳音 name 山头火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:涧下水` | the 纳音 name 涧下水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:城头土` | the 纳音 name 城头土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:白蜡金` | the 纳音 name 白蜡金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:杨柳木` | the 纳音 name 杨柳木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:泉中水` | the 纳音 name 泉中水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:屋上土` | the 纳音 name 屋上土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:霹雳火` | the 纳音 name 霹雳火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:松柏木` | the 纳音 name 松柏木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:长流水` | the 纳音 name 长流水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:沙中金` | the 纳音 name 沙中金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:山下火` | the 纳音 name 山下火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:平地木` | the 纳音 name 平地木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:壁上土` | the 纳音 name 壁上土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:金箔金` | the 纳音 name 金箔金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:覆灯火` | the 纳音 name 覆灯火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:天河水` | the 纳音 name 天河水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:大驿土` | the 纳音 name 大驿土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:钗钏金` | the 纳音 name 钗钏金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:桑柘木` | the 纳音 name 桑柘木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:大溪水` | the 纳音 name 大溪水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:沙中土` | the 纳音 name 沙中土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:天上火` | the 纳音 name 天上火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:石榴木` | the 纳音 name 石榴木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:大海水` | the 纳音 name 大海水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-stage:长生` | the 十二长生 stage 长生 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:沐浴` | the 十二长生 stage 沐浴 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:冠带` | the 十二长生 stage 冠带 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:临官` | the 十二长生 stage 临官 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:帝旺` | the 十二长生 stage 帝旺 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:衰` | the 十二长生 stage 衰 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:病` | the 十二长生 stage 病 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:死` | the 十二长生 stage 死 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:墓` | the 十二长生 stage 墓 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:绝` | the 十二长生 stage 绝 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:胎` | the 十二长生 stage 胎 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:养` | the 十二长生 stage 养 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-concept:十神` | the word 十神 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:天干` | the word 天干 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:地支` | the word 地支 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:藏干` | the word 藏干 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:纳音` | the word 纳音 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:十二长生` | the word 十二长生 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:大运` | the word 大运 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:五行` | the word 五行 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |

## 八字 sky ring (`bazi-sky`)

43 term ids.

| Term id | What it names | Scene node |
| --- | --- | --- |
| `bazi-branch:子` | the month branch 子 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:丑` | the month branch 丑 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:寅` | the month branch 寅 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:卯` | the month branch 卯 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:辰` | the month branch 辰 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:巳` | the month branch 巳 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:午` | the month branch 午 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:未` | the month branch 未 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:申` | the month branch 申 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:酉` | the month branch 酉 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:戌` | the month branch 戌 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:亥` | the month branch 亥 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-solar-term:立春` | the solar term 立春 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:雨水` | the solar term 雨水 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:惊蛰` | the solar term 惊蛰 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:春分` | the solar term 春分 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:清明` | the solar term 清明 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:谷雨` | the solar term 谷雨 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:立夏` | the solar term 立夏 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:小满` | the solar term 小满 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:芒种` | the solar term 芒种 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:夏至` | the solar term 夏至 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:小暑` | the solar term 小暑 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:大暑` | the solar term 大暑 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:立秋` | the solar term 立秋 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:处暑` | the solar term 处暑 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:白露` | the solar term 白露 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:秋分` | the solar term 秋分 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:寒露` | the solar term 寒露 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:霜降` | the solar term 霜降 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:立冬` | the solar term 立冬 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:小雪` | the solar term 小雪 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:大雪` | the solar term 大雪 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:冬至` | the solar term 冬至 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:小寒` | the solar term 小寒 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:大寒` | the solar term 大寒 | `bazi.sky.term.<name>` (the 节气 group) |
| `planet:sun` | the planet or luminary sun (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:moon` | the planet or luminary moon (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:mercury` | the planet or luminary mercury (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:venus` | the planet or luminary venus (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:mars` | the planet or luminary mars (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:jupiter` | the planet or luminary jupiter (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:saturn` | the planet or luminary saturn (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
