# Chart terms: the ids a chart picture can explain

For the people (and agents) who write guide packs for the chart traditions. The pictures of the Western wheel, the 紫微 chart, the two 八字 pictures, the two Vedic squares (North and South Indian), the Mesoamerican birth picture, the two Feng Shui pictures (the Eight Mansions compass and the Flying Stars plate), the Vedic dasha picture, the Vedic nakshatra picture, the numerology pinnacles picture, the Hebrew year picture, the Vedic Ashtakavarga picture, the Western element and modality counts, the KP sub lord picture, the Feng Shui facing ring and the Mesoamerican cycles picture can explain their symbols with the same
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

4. **A mark with no text of its own falls back to its group term** ([ADR-0085](adr/0085-chart-term-fallback.md), `chartTermFallback` in `terms.ts`): `bazi-stem:甲` is explained by `bazi-concept:天干`, `bazi-branch:*` by
   `bazi-concept:地支`, `bazi-element:*` by `bazi-concept:五行`, `bazi-nayin:*` by `bazi-concept:纳音`, `bazi-stage:*` by `bazi-concept:十二长生`, `bazi-solar-term:*` by `bazi-concept:节气`,
   `ziwei-star:<辅星>` by `ziwei:辅星`, `ziwei-star:<杂曜>` by `ziwei:杂曜`, and `planet:*` by `western-astrology:planet`. A text of the id's own always wins. The **Text** column below says, per id,
   `own` (a built-in guide defines it), `group` (the group term has text) or `none` (that mark draws no (i)); a test in `packages/packs` keeps the column identical to what the built-in guides hold
   (`UPDATE_CHART_TERMS_DOC=1 corepack pnpm --filter @seshatlas/packs exec vitest run chart-terms-coverage.test.ts` rewrites it after a guide changes).

| Scope | Namespaces the guide lists |
| --- | --- |
| `western-astrology` | `planet`, `point`, `asteroid`, `angle`, `sign`, `aspect`, `house-system`, `motion`, `element`, `modality` |
| `ziwei` | `ziwei-palace`, `ziwei-star`, `ziwei-hua` |
| `bazi` | `bazi-pillar`, `bazi-stem`, `bazi-branch`, `bazi-ten-god`, `bazi-element`, `bazi-nayin`, `bazi-stage`, `bazi-concept`, `bazi-solar-term` |
| `mesoamerican` | `meso` |
| `feng-shui` | `fengshui` |
| `vedic` | `vedic` |
| `numerology` | `numerology` |
| `hebrew` | `hebrew` |
| `kp` | `kp` |
| `human-design` | `human-design` |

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
- Vedic squares: the sign numerals in every box, the rashi names, the whole degrees and the boxes themselves, as the Western house numbers have no term. The squares reuse ids that already exist (`planet:*`, `point:north-node` and `point:south-node` for Rahu and Ketu, `angle:ascendant`, `motion:retrograde`), so they add no namespace and no guide; `sign:aries` is not used for a rashi box (its text is about the tropical zodiac).
- 紫微: the 亮度 labels (庙, 旺 ...), the 长生 twelve gods in the corner of a palace, the 博士, 将前 and 岁前 rows, the 大限 age range, a star that a chart-data pack adds beyond the default placement
  (the 中州 stars), and the 流曜 of a period. The payload gives these in the chart language without a language independent key, so a term for them would depend on the language.
- Western: the degree labels, and the Vertex (the picture does not draw it).
- Mesoamerican birth picture: the 20 day signs, the 19 Haab periods, the Lords of the Night by name, the Dreamspell seal and tone names, and the five position words of the cross (Centre, Top, Left, Right, Bottom, or the five traditional names under the school that shows them). Their names come from the calculation, and a literal gloss of a name is contested (P2).
- Feng Shui: the eight mansion names singly (one id, `fengshui:eight-mansions`, serves all eight), the nine star names, the 24 mountains and the nine palace names singly, and the compass letters of the plate's cells (the plate's cell carries `fengshui:palace`).
- Vedic dasha picture: the names of the lords of Vimshottari and Yogini (the nine grahas reuse `planet:*` and `point:*`; a Yogini lord has no id), the dates, the years and the days of the periods, and the words of the system captions. Their names come from the calculation and the pack.
- Vedic nakshatra picture: the 27 nakshatra names, the four pada numbers and the lords of the parts (the nine grahas on the rim reuse `planet:*` and `point:*`; the names come from the calculation and the pack, and a gloss of a name is contested), and the longitudes (no longitude is written in any text).
- Hebrew year picture: the twelve or thirteen month names singly (one id, `hebrew:month`, serves them all), the seven sefirot singly, the 49 days of the count singly (`hebrew:omer`), the 72 names, and the word she-be (the guide defines it for the reader, but no mark of the picture carries it). No festival or holiday is named.
- Numerology pinnacles picture: the ages of the bands, the numbers themselves, and the master numbers singly (one id, `numerology:master-number-set`, serves the list). `bridge`, `karmic-debt` and `karmic-lesson` are not drawn: they read the spelling of a name, which the picture never reads.
- Vedic Ashtakavarga picture: the counts themselves, the sign names and numerals, the pack's table id, and the box of a sign; no id says what a point or a table means, and no total is drawn. The name of a graha's table reuses `planet:*`, the Ascendant's `angle:ascendant`, and the counts carry `vedic:bindu` (a graha's or the Ascendant's table) or `vedic:sarva` (the seven added).
- Western counts picture: the count in a cell, the short sign names, the names of the two axes, and the caption. The sign mark of a cell reuses `sign:*` of the Western wheel; the names of a row and a column are `element:*` and `modality:*`. No id names a total or says what a count means.
- KP sub lord picture: the 249 parts singly (one id, `kp:sub-lord`, serves them all), the 27 nakshatras singly (`kp:star-lord`), the twelve cusps singly (`kp:cusp`), the sign numbers and the names of the lords. `kp:sign-lord` and `kp:sub-sub-lord` are defined by the guide but no mark carries them (they are columns of the table twin). The nine planet marks reuse `planet:*` and `point:*`.
- Feng Shui facing ring: the 24 mountains singly (one id, `fengshui:mountain`, serves them all), the bearing in the centre and the word of the needle. The facing and sitting marks reuse `fengshui:facing` and `fengshui:sitting`, and the four letters inside the ring `fengshui:direction`.
- Mesoamerican cycles picture: the 260 positions singly, the 20 day signs, the 19 Haab periods and the two positions of the Calendar Round singly (the ids of the birth picture, `meso:tzolkin`, `meso:haab`, `meso:calendar-round`, `meso:thirteen-day-group` and `meso:correlation`, serve them all; the names come from the calculation and a gloss of a name is contested). No id is new, and the constants 18980, 52 and 73 are not drawn.
- 八字: the 流年, the age ranges and years of a 大运, and the words that say the chart used 真太阳时 (the picture never prints the shift).

A new id is added in `terms.ts`, here and in the guide, together; the test fails if the list and this file differ.

## Western wheel (`western`)

54 term ids.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `planet:sun` | own | the planet or luminary sun | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:moon` | own | the planet or luminary moon | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:mercury` | group: `western-astrology:planet` | the planet or luminary mercury | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:venus` | group: `western-astrology:planet` | the planet or luminary venus | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:mars` | group: `western-astrology:planet` | the planet or luminary mars | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:jupiter` | group: `western-astrology:planet` | the planet or luminary jupiter | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:saturn` | group: `western-astrology:planet` | the planet or luminary saturn | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:uranus` | group: `western-astrology:planet` | the planet or luminary uranus | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:neptune` | group: `western-astrology:planet` | the planet or luminary neptune | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `planet:pluto` | own | the planet or luminary pluto | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `point:north-node` | own | the calculated point north-node | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `point:south-node` | own | the calculated point south-node | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `point:lilith` | own | the calculated point lilith | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `asteroid:chiron` | own | the minor body chiron | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `asteroid:ceres` | own | the minor body ceres | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `asteroid:pallas` | own | the minor body pallas | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `asteroid:juno` | own | the minor body juno | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `asteroid:vesta` | own | the minor body vesta | `western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups) |
| `angle:ascendant` | own | the chart angle ascendant | `western.angle.<id>` (spoke), and for ascendant and midheaven also `western.body.<id>`, `western.grid.body.<id>` |
| `angle:midheaven` | own | the chart angle midheaven | `western.angle.<id>` (spoke), and for ascendant and midheaven also `western.body.<id>`, `western.grid.body.<id>` |
| `angle:descendant` | own | the chart angle descendant | `western.angle.<id>` (spoke), and for ascendant and midheaven also `western.body.<id>`, `western.grid.body.<id>` |
| `angle:imum-coeli` | own | the chart angle imum-coeli | `western.angle.<id>` (spoke), and for ascendant and midheaven also `western.body.<id>`, `western.grid.body.<id>` |
| `sign:aries` | own | the zodiac sign aries | `western.sign.<id>` (group) |
| `sign:taurus` | own | the zodiac sign taurus | `western.sign.<id>` (group) |
| `sign:gemini` | own | the zodiac sign gemini | `western.sign.<id>` (group) |
| `sign:cancer` | own | the zodiac sign cancer | `western.sign.<id>` (group) |
| `sign:leo` | own | the zodiac sign leo | `western.sign.<id>` (group) |
| `sign:virgo` | own | the zodiac sign virgo | `western.sign.<id>` (group) |
| `sign:libra` | own | the zodiac sign libra | `western.sign.<id>` (group) |
| `sign:scorpio` | own | the zodiac sign scorpio | `western.sign.<id>` (group) |
| `sign:sagittarius` | own | the zodiac sign sagittarius | `western.sign.<id>` (group) |
| `sign:capricorn` | own | the zodiac sign capricorn | `western.sign.<id>` (group) |
| `sign:aquarius` | own | the zodiac sign aquarius | `western.sign.<id>` (group) |
| `sign:pisces` | own | the zodiac sign pisces | `western.sign.<id>` (group) |
| `aspect:conjunction` | own | the aspect conjunction | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:semi-sextile` | own | the aspect semi-sextile | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:semi-square` | own | the aspect semi-square | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:sextile` | own | the aspect sextile | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:quintile` | own | the aspect quintile | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:square` | own | the aspect square | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:trine` | own | the aspect trine | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:sesquiquadrate` | own | the aspect sesquiquadrate | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:biquintile` | own | the aspect biquintile | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:quincunx` | own | the aspect quincunx | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `aspect:opposition` | own | the aspect opposition | `western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups) |
| `house-system:placidus` | own | the house system placidus that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:koch` | own | the house system koch that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:whole-sign` | own | the house system whole-sign that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:equal` | own | the house system equal that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:porphyry` | own | the house system porphyry that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:regiomontanus` | own | the house system regiomontanus that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:campanus` | own | the house system campanus that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `house-system:topocentric` | own | the house system topocentric that divided the chart (only when houses are drawn) | `western.house.<n>` (the house groups) |
| `motion:retrograde` | own | the apparent motion retrograde | `western.body.<id>.retro` and `western.transit.body.<id>.retro` (the mark) |

## 紫微 chart (`ziwei`)

84 term ids.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `ziwei-palace:命宫` | own | the palace role 命宫 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:兄弟` | own | the palace role 兄弟 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:夫妻` | own | the palace role 夫妻 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:子女` | own | the palace role 子女 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:财帛` | own | the palace role 财帛 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:疾厄` | own | the palace role 疾厄 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:迁移` | own | the palace role 迁移 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:仆役` | own | the palace role 仆役 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:官禄` | own | the palace role 官禄 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:田宅` | own | the palace role 田宅 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:福德` | own | the palace role 福德 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:父母` | own | the palace role 父母 (the role the palace has in the period shown) | `ziwei.palace.<branch>` (the palace group) |
| `ziwei-palace:身宫` | own | the palace mark 身宫 | `ziwei.palace.<branch>.mark.soul` (命宫, with the role above), `.mark.body` (身宫), `.mark.original` (来因宫) |
| `ziwei-palace:来因宫` | own | the palace mark 来因宫 | `ziwei.palace.<branch>.mark.soul` (命宫, with the role above), `.mark.body` (身宫), `.mark.original` (来因宫) |
| `ziwei-star:紫微` | own | the star named 紫微 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天机` | own | the star named 天机 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:太阳` | own | the star named 太阳 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:武曲` | own | the star named 武曲 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天同` | own | the star named 天同 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:廉贞` | own | the star named 廉贞 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天府` | own | the star named 天府 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:太阴` | own | the star named 太阴 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:贪狼` | own | the star named 贪狼 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:巨门` | own | the star named 巨门 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天相` | own | the star named 天相 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天梁` | own | the star named 天梁 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:七杀` | own | the star named 七杀 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:破军` | own | the star named 破军 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:左辅` | group: `ziwei:辅星` | the star named 左辅 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:右弼` | group: `ziwei:辅星` | the star named 右弼 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:文昌` | group: `ziwei:辅星` | the star named 文昌 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:文曲` | group: `ziwei:辅星` | the star named 文曲 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天魁` | group: `ziwei:辅星` | the star named 天魁 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天钺` | group: `ziwei:辅星` | the star named 天钺 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:禄存` | group: `ziwei:辅星` | the star named 禄存 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天马` | group: `ziwei:辅星` | the star named 天马 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:地空` | group: `ziwei:辅星` | the star named 地空 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:地劫` | group: `ziwei:辅星` | the star named 地劫 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:火星` | group: `ziwei:辅星` | the star named 火星 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:铃星` | group: `ziwei:辅星` | the star named 铃星 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:擎羊` | group: `ziwei:辅星` | the star named 擎羊 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:陀罗` | group: `ziwei:辅星` | the star named 陀罗 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:红鸾` | group: `ziwei:杂曜` | the star named 红鸾 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天喜` | group: `ziwei:杂曜` | the star named 天喜 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天姚` | group: `ziwei:杂曜` | the star named 天姚 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:咸池` | group: `ziwei:杂曜` | the star named 咸池 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:解神` | group: `ziwei:杂曜` | the star named 解神 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:三台` | group: `ziwei:杂曜` | the star named 三台 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:八座` | group: `ziwei:杂曜` | the star named 八座 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:恩光` | group: `ziwei:杂曜` | the star named 恩光 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天贵` | group: `ziwei:杂曜` | the star named 天贵 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:龙池` | group: `ziwei:杂曜` | the star named 龙池 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:凤阁` | group: `ziwei:杂曜` | the star named 凤阁 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天才` | group: `ziwei:杂曜` | the star named 天才 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天寿` | group: `ziwei:杂曜` | the star named 天寿 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:台辅` | group: `ziwei:杂曜` | the star named 台辅 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:封诰` | group: `ziwei:杂曜` | the star named 封诰 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天巫` | group: `ziwei:杂曜` | the star named 天巫 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:华盖` | group: `ziwei:杂曜` | the star named 华盖 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天官` | group: `ziwei:杂曜` | the star named 天官 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天福` | group: `ziwei:杂曜` | the star named 天福 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天厨` | group: `ziwei:杂曜` | the star named 天厨 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天月` | group: `ziwei:杂曜` | the star named 天月 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天德` | group: `ziwei:杂曜` | the star named 天德 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:月德` | group: `ziwei:杂曜` | the star named 月德 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天空` | group: `ziwei:杂曜` | the star named 天空 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:旬空` | group: `ziwei:杂曜` | the star named 旬空 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:截路` | group: `ziwei:杂曜` | the star named 截路 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:空亡` | group: `ziwei:杂曜` | the star named 空亡 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:孤辰` | group: `ziwei:杂曜` | the star named 孤辰 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:寡宿` | group: `ziwei:杂曜` | the star named 寡宿 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:蜚廉` | group: `ziwei:杂曜` | the star named 蜚廉 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:破碎` | group: `ziwei:杂曜` | the star named 破碎 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天刑` | group: `ziwei:杂曜` | the star named 天刑 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:阴煞` | group: `ziwei:杂曜` | the star named 阴煞 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天哭` | group: `ziwei:杂曜` | the star named 天哭 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天虚` | group: `ziwei:杂曜` | the star named 天虚 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天使` | group: `ziwei:杂曜` | the star named 天使 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:天伤` | group: `ziwei:杂曜` | the star named 天伤 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-star:年解` | group: `ziwei:杂曜` | the star named 年解 (as a name: 主星, 辅星 or 杂曜) | `ziwei.star.<name>` (the star group) |
| `ziwei-hua:化禄` | own | the 四化 transformation 化禄 | `ziwei.mutagen.<lu|quan|ke|ji>` (the mark on a star) and `ziwei.flying.<lu|quan|ke|ji>` (a 飞化 line) |
| `ziwei-hua:化权` | own | the 四化 transformation 化权 | `ziwei.mutagen.<lu|quan|ke|ji>` (the mark on a star) and `ziwei.flying.<lu|quan|ke|ji>` (a 飞化 line) |
| `ziwei-hua:化科` | own | the 四化 transformation 化科 | `ziwei.mutagen.<lu|quan|ke|ji>` (the mark on a star) and `ziwei.flying.<lu|quan|ke|ji>` (a 飞化 line) |
| `ziwei-hua:化忌` | own | the 四化 transformation 化忌 | `ziwei.mutagen.<lu|quan|ke|ji>` (the mark on a star) and `ziwei.flying.<lu|quan|ke|ji>` (a 飞化 line) |

## 八字 pillars (`bazi-pillars`)

92 term ids.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `bazi-pillar:year` | own | the year pillar | `bazi.pillar.<year|month|day|hour>` (the pillar column) |
| `bazi-pillar:month` | own | the month pillar | `bazi.pillar.<year|month|day|hour>` (the pillar column) |
| `bazi-pillar:day` | own | the day pillar | `bazi.pillar.<year|month|day|hour>` (the pillar column) |
| `bazi-pillar:hour` | own | the hour pillar | `bazi.pillar.<year|month|day|hour>` (the pillar column) |
| `bazi-stem:甲` | group: `bazi-concept:天干` | the heavenly stem 甲 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:乙` | group: `bazi-concept:天干` | the heavenly stem 乙 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:丙` | group: `bazi-concept:天干` | the heavenly stem 丙 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:丁` | group: `bazi-concept:天干` | the heavenly stem 丁 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:戊` | group: `bazi-concept:天干` | the heavenly stem 戊 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:己` | group: `bazi-concept:天干` | the heavenly stem 己 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:庚` | group: `bazi-concept:天干` | the heavenly stem 庚 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:辛` | group: `bazi-concept:天干` | the heavenly stem 辛 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:壬` | group: `bazi-concept:天干` | the heavenly stem 壬 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-stem:癸` | group: `bazi-concept:天干` | the heavenly stem 癸 | `bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干) |
| `bazi-branch:子` | group: `bazi-concept:地支` | the earthly branch 子 | `bazi.pillar.<p>.branch` |
| `bazi-branch:丑` | group: `bazi-concept:地支` | the earthly branch 丑 | `bazi.pillar.<p>.branch` |
| `bazi-branch:寅` | group: `bazi-concept:地支` | the earthly branch 寅 | `bazi.pillar.<p>.branch` |
| `bazi-branch:卯` | group: `bazi-concept:地支` | the earthly branch 卯 | `bazi.pillar.<p>.branch` |
| `bazi-branch:辰` | group: `bazi-concept:地支` | the earthly branch 辰 | `bazi.pillar.<p>.branch` |
| `bazi-branch:巳` | group: `bazi-concept:地支` | the earthly branch 巳 | `bazi.pillar.<p>.branch` |
| `bazi-branch:午` | group: `bazi-concept:地支` | the earthly branch 午 | `bazi.pillar.<p>.branch` |
| `bazi-branch:未` | group: `bazi-concept:地支` | the earthly branch 未 | `bazi.pillar.<p>.branch` |
| `bazi-branch:申` | group: `bazi-concept:地支` | the earthly branch 申 | `bazi.pillar.<p>.branch` |
| `bazi-branch:酉` | group: `bazi-concept:地支` | the earthly branch 酉 | `bazi.pillar.<p>.branch` |
| `bazi-branch:戌` | group: `bazi-concept:地支` | the earthly branch 戌 | `bazi.pillar.<p>.branch` |
| `bazi-branch:亥` | group: `bazi-concept:地支` | the earthly branch 亥 | `bazi.pillar.<p>.branch` |
| `bazi-ten-god:比肩` | own | the ten-god row entry 比肩 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:劫财` | own | the ten-god row entry 劫财 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:食神` | own | the ten-god row entry 食神 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:伤官` | own | the ten-god row entry 伤官 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:偏财` | own | the ten-god row entry 偏财 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:正财` | own | the ten-god row entry 正财 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:七杀` | own | the ten-god row entry 七杀 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:正官` | own | the ten-god row entry 正官 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:偏印` | own | the ten-god row entry 偏印 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:正印` | own | the ten-god row entry 正印 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-ten-god:日主` | own | the ten-god row entry 日主 (日主 is the day stem itself) | `bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运) |
| `bazi-element:木` | group: `bazi-concept:五行` | the element 木 | `bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars) |
| `bazi-element:火` | group: `bazi-concept:五行` | the element 火 | `bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars) |
| `bazi-element:土` | group: `bazi-concept:五行` | the element 土 | `bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars) |
| `bazi-element:金` | group: `bazi-concept:五行` | the element 金 | `bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars) |
| `bazi-element:水` | group: `bazi-concept:五行` | the element 水 | `bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars) |
| `bazi-nayin:海中金` | group: `bazi-concept:纳音` | the 纳音 name 海中金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:炉中火` | group: `bazi-concept:纳音` | the 纳音 name 炉中火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:大林木` | group: `bazi-concept:纳音` | the 纳音 name 大林木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:路旁土` | group: `bazi-concept:纳音` | the 纳音 name 路旁土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:剑锋金` | group: `bazi-concept:纳音` | the 纳音 name 剑锋金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:山头火` | group: `bazi-concept:纳音` | the 纳音 name 山头火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:涧下水` | group: `bazi-concept:纳音` | the 纳音 name 涧下水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:城头土` | group: `bazi-concept:纳音` | the 纳音 name 城头土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:白蜡金` | group: `bazi-concept:纳音` | the 纳音 name 白蜡金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:杨柳木` | group: `bazi-concept:纳音` | the 纳音 name 杨柳木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:泉中水` | group: `bazi-concept:纳音` | the 纳音 name 泉中水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:屋上土` | group: `bazi-concept:纳音` | the 纳音 name 屋上土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:霹雳火` | group: `bazi-concept:纳音` | the 纳音 name 霹雳火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:松柏木` | group: `bazi-concept:纳音` | the 纳音 name 松柏木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:长流水` | group: `bazi-concept:纳音` | the 纳音 name 长流水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:沙中金` | group: `bazi-concept:纳音` | the 纳音 name 沙中金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:山下火` | group: `bazi-concept:纳音` | the 纳音 name 山下火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:平地木` | group: `bazi-concept:纳音` | the 纳音 name 平地木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:壁上土` | group: `bazi-concept:纳音` | the 纳音 name 壁上土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:金箔金` | group: `bazi-concept:纳音` | the 纳音 name 金箔金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:覆灯火` | group: `bazi-concept:纳音` | the 纳音 name 覆灯火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:天河水` | group: `bazi-concept:纳音` | the 纳音 name 天河水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:大驿土` | group: `bazi-concept:纳音` | the 纳音 name 大驿土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:钗钏金` | group: `bazi-concept:纳音` | the 纳音 name 钗钏金 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:桑柘木` | group: `bazi-concept:纳音` | the 纳音 name 桑柘木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:大溪水` | group: `bazi-concept:纳音` | the 纳音 name 大溪水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:沙中土` | group: `bazi-concept:纳音` | the 纳音 name 沙中土 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:天上火` | group: `bazi-concept:纳音` | the 纳音 name 天上火 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:石榴木` | group: `bazi-concept:纳音` | the 纳音 name 石榴木 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-nayin:大海水` | group: `bazi-concept:纳音` | the 纳音 name 大海水 | `bazi.pillar.<p>.nayin` (only when the chart shows 纳音) |
| `bazi-stage:长生` | group: `bazi-concept:十二长生` | the 十二长生 stage 长生 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:沐浴` | group: `bazi-concept:十二长生` | the 十二长生 stage 沐浴 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:冠带` | group: `bazi-concept:十二长生` | the 十二长生 stage 冠带 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:临官` | group: `bazi-concept:十二长生` | the 十二长生 stage 临官 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:帝旺` | group: `bazi-concept:十二长生` | the 十二长生 stage 帝旺 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:衰` | group: `bazi-concept:十二长生` | the 十二长生 stage 衰 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:病` | group: `bazi-concept:十二长生` | the 十二长生 stage 病 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:死` | group: `bazi-concept:十二长生` | the 十二长生 stage 死 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:墓` | group: `bazi-concept:十二长生` | the 十二长生 stage 墓 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:绝` | group: `bazi-concept:十二长生` | the 十二长生 stage 绝 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:胎` | group: `bazi-concept:十二长生` | the 十二长生 stage 胎 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-stage:养` | group: `bazi-concept:十二长生` | the 十二长生 stage 养 | `bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages) |
| `bazi-concept:十神` | own | the word 十神 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:天干` | own | the word 天干 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:地支` | own | the word 地支 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:藏干` | own | the word 藏干 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:纳音` | own | the word 纳音 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:十二长生` | own | the word 十二长生 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:大运` | own | the word 大运 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |
| `bazi-concept:五行` | own | the word 五行 of a row head or a caption | `bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行) |

## 八字 sky ring (`bazi-sky`)

43 term ids.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `bazi-branch:子` | group: `bazi-concept:地支` | the month branch 子 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:丑` | group: `bazi-concept:地支` | the month branch 丑 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:寅` | group: `bazi-concept:地支` | the month branch 寅 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:卯` | group: `bazi-concept:地支` | the month branch 卯 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:辰` | group: `bazi-concept:地支` | the month branch 辰 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:巳` | group: `bazi-concept:地支` | the month branch 巳 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:午` | group: `bazi-concept:地支` | the month branch 午 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:未` | group: `bazi-concept:地支` | the month branch 未 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:申` | group: `bazi-concept:地支` | the month branch 申 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:酉` | group: `bazi-concept:地支` | the month branch 酉 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:戌` | group: `bazi-concept:地支` | the month branch 戌 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-branch:亥` | group: `bazi-concept:地支` | the month branch 亥 | `bazi.sky.branch.<branch>` (the sector group) |
| `bazi-solar-term:立春` | own | the solar term 立春 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:雨水` | group: `bazi-concept:节气` | the solar term 雨水 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:惊蛰` | group: `bazi-concept:节气` | the solar term 惊蛰 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:春分` | group: `bazi-concept:节气` | the solar term 春分 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:清明` | group: `bazi-concept:节气` | the solar term 清明 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:谷雨` | group: `bazi-concept:节气` | the solar term 谷雨 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:立夏` | group: `bazi-concept:节气` | the solar term 立夏 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:小满` | group: `bazi-concept:节气` | the solar term 小满 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:芒种` | group: `bazi-concept:节气` | the solar term 芒种 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:夏至` | group: `bazi-concept:节气` | the solar term 夏至 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:小暑` | group: `bazi-concept:节气` | the solar term 小暑 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:大暑` | group: `bazi-concept:节气` | the solar term 大暑 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:立秋` | group: `bazi-concept:节气` | the solar term 立秋 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:处暑` | group: `bazi-concept:节气` | the solar term 处暑 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:白露` | group: `bazi-concept:节气` | the solar term 白露 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:秋分` | group: `bazi-concept:节气` | the solar term 秋分 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:寒露` | group: `bazi-concept:节气` | the solar term 寒露 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:霜降` | group: `bazi-concept:节气` | the solar term 霜降 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:立冬` | group: `bazi-concept:节气` | the solar term 立冬 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:小雪` | group: `bazi-concept:节气` | the solar term 小雪 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:大雪` | group: `bazi-concept:节气` | the solar term 大雪 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:冬至` | group: `bazi-concept:节气` | the solar term 冬至 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:小寒` | group: `bazi-concept:节气` | the solar term 小寒 | `bazi.sky.term.<name>` (the 节气 group) |
| `bazi-solar-term:大寒` | group: `bazi-concept:节气` | the solar term 大寒 | `bazi.sky.term.<name>` (the 节气 group) |
| `planet:sun` | own | the planet or luminary sun (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:moon` | own | the planet or luminary moon (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:mercury` | group: `western-astrology:planet` | the planet or luminary mercury (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:venus` | group: `western-astrology:planet` | the planet or luminary venus (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:mars` | group: `western-astrology:planet` | the planet or luminary mars (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:jupiter` | group: `western-astrology:planet` | the planet or luminary jupiter (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |
| `planet:saturn` | group: `western-astrology:planet` | the planet or luminary saturn (the same id as in the Western chart) | `bazi.sky.body.<id>` (the body group) |

## Vedic North Indian square (`vedic-north`)

11 term ids. The same ids as the Western wheel, on the grahas and two marks of the picture; the sign numerals, the boxes, the rashi names and the degrees carry none.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `planet:sun` | own | the planet or luminary sun (the same id as in the Western chart) | `vedic.north.body.<id>` (the graha group) |
| `planet:moon` | own | the planet or luminary moon (the same id as in the Western chart) | `vedic.north.body.<id>` (the graha group) |
| `planet:mercury` | group: `western-astrology:planet` | the planet or luminary mercury (the same id as in the Western chart) | `vedic.north.body.<id>` (the graha group) |
| `planet:venus` | group: `western-astrology:planet` | the planet or luminary venus (the same id as in the Western chart) | `vedic.north.body.<id>` (the graha group) |
| `planet:mars` | group: `western-astrology:planet` | the planet or luminary mars (the same id as in the Western chart) | `vedic.north.body.<id>` (the graha group) |
| `planet:jupiter` | group: `western-astrology:planet` | the planet or luminary jupiter (the same id as in the Western chart) | `vedic.north.body.<id>` (the graha group) |
| `planet:saturn` | group: `western-astrology:planet` | the planet or luminary saturn (the same id as in the Western chart) | `vedic.north.body.<id>` (the graha group) |
| `point:north-node` | own | the calculated point north-node (Rahu is the north node, Ketu the south node) | `vedic.north.body.rahu` and `vedic.north.body.ketu` (the graha groups) |
| `point:south-node` | own | the calculated point south-node (Rahu is the north node, Ketu the south node) | `vedic.north.body.rahu` and `vedic.north.body.ketu` (the graha groups) |
| `angle:ascendant` | own | the chart angle ascendant | `vedic.north.mark.asc` (the Ascendant mark, drawn from the density labelled up) |
| `motion:retrograde` | own | the apparent motion retrograde | `vedic.north.mark.retro.<id>` (the mark) |

## Vedic South Indian square (`vedic-south`)

11 term ids. The same ids as the Western wheel, on the grahas and two marks of the picture; the sign numerals, the boxes, the rashi names and the degrees carry none.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `planet:sun` | own | the planet or luminary sun (the same id as in the Western chart) | `vedic.south.body.<id>` (the graha group) |
| `planet:moon` | own | the planet or luminary moon (the same id as in the Western chart) | `vedic.south.body.<id>` (the graha group) |
| `planet:mercury` | group: `western-astrology:planet` | the planet or luminary mercury (the same id as in the Western chart) | `vedic.south.body.<id>` (the graha group) |
| `planet:venus` | group: `western-astrology:planet` | the planet or luminary venus (the same id as in the Western chart) | `vedic.south.body.<id>` (the graha group) |
| `planet:mars` | group: `western-astrology:planet` | the planet or luminary mars (the same id as in the Western chart) | `vedic.south.body.<id>` (the graha group) |
| `planet:jupiter` | group: `western-astrology:planet` | the planet or luminary jupiter (the same id as in the Western chart) | `vedic.south.body.<id>` (the graha group) |
| `planet:saturn` | group: `western-astrology:planet` | the planet or luminary saturn (the same id as in the Western chart) | `vedic.south.body.<id>` (the graha group) |
| `point:north-node` | own | the calculated point north-node (Rahu is the north node, Ketu the south node) | `vedic.south.body.rahu` and `vedic.south.body.ketu` (the graha groups) |
| `point:south-node` | own | the calculated point south-node (Rahu is the north node, Ketu the south node) | `vedic.south.body.rahu` and `vedic.south.body.ketu` (the graha groups) |
| `angle:ascendant` | own | the chart angle ascendant | `vedic.south.mark.asc` (the Ascendant mark, drawn from the density labelled up) |
| `motion:retrograde` | own | the apparent motion retrograde | `vedic.south.mark.retro.<id>` (the mark) |

## Mesoamerican birth picture (`mesoamerican-birth`)

19 term ids. The ids of the one picture with two panels, the traditional birth-day page and the Dreamspell panel (namespace `meso`, served by the `mesoamerican-glossary` guide). The 20 day signs, the 19 Haab periods and the 20 Dreamspell seal and 13 tone names carry no id of their own: they are names the calculation supplies, and a literal gloss of a name is contested (P2). The five position words of the cross are drawn text, not terms.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `meso:tzolkin` | own | the Tzolk'in day: its number and sign, and the position in the 260-day count | `meso.a.tzolkin` (the cartouche group) |
| `meso:haab` | own | the Haab day: the day and the month | `meso.a.haab` (the cell group) |
| `meso:calendar-round` | own | the Calendar Round: the Tzolk'in day and the Haab day together | `meso.a.round` (the cell group) |
| `meso:long-count` | own | the Long Count, the linear count of days (the caption of its five columns) | `meso.a.lc.caption` |
| `meso:baktun` | own | the baktun column of the Long Count | `meso.a.lc.baktun` (the column group) |
| `meso:katun` | own | the katun column of the Long Count | `meso.a.lc.katun` (the column group) |
| `meso:tun` | own | the tun column of the Long Count | `meso.a.lc.tun` (the column group) |
| `meso:winal` | own | the winal column of the Long Count | `meso.a.lc.winal` (the column group) |
| `meso:long-count-day` | own | the day column of the Long Count, the last of the five | `meso.a.lc.day` (the column group) |
| `meso:thirteen-day-group` | own | the thirteen-day group the day stands in (one of 20) and its day 1 to 13 | `meso.a.group` (the strip group) |
| `meso:lord-of-night` | own | the Lord of the Night, G1 to G9 (a ring of nine) | `meso.a.lord` (the ring group) |
| `meso:year-bearer` | own | the year bearer, a day of the Tzolk'in | `meso.a.bearer` (the cell group) |
| `meso:aztec-day` | own | the Aztec day: its number and Nahuatl sign, and its group of 20 | `meso.a.aztec` (the cell group) |
| `meso:correlation` | own | the correlation constant of the Long Count (drawn from the density full) | `meso.a.correlation` (the cell group) |
| `meso:bar-dot-numeral` | own | a number drawn as bars and dots (a dot is 1, a bar is 5, a shell is 0) | `meso.a.<cell>.numeral` and `meso.a.lc.<column>.numeral` (the numeral groups) |
| `meso:dreamspell` | own | the Dreamspell count (modern, 1990), not the traditional count: the label of the second panel | `meso.b.label.0` (the first line of the label) and `meso.b.state` (the typed state) |
| `meso:kin` | own | a kin of the Dreamspell count (1 to 260): one cell of the cross | `meso.b.<centre|top|left|right|bottom>` (the cell group) |
| `meso:seal` | own | the seal of a Dreamspell kin (one of 20), by its name | `meso.b.<position>.seal` (the name group) |
| `meso:tone` | own | the tone of a Dreamspell kin (1 to 13), drawn as bars and dots | `meso.b.<position>.tone` (the numeral group) |

## Feng Shui Eight Mansions compass (`fengshui-mansions`)

5 term ids. The ids of the compass (namespace `fengshui`, served by the `feng-shui-glossary` guide). The eight mansion names share one id, `fengshui:eight-mansions`, so the guide text is the same structural sentence for all eight and glosses none of them.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `fengshui:kua` | own | the Kua number (with the year read) | `fengshui.mansions.centre.kua` (the centre group) |
| `fengshui:trigram` | own | the trigram of the Kua number | `fengshui.mansions.centre.trigram` (the centre group) |
| `fengshui:group` | own | the group the Kua number belongs to | `fengshui.mansions.centre.group` (the centre group) |
| `fengshui:eight-mansions` | own | the mansion named in a sector (the group term of all eight names) | `fengshui.mansions.sector.<N|NE|E|SE|S|SW|W|NW>` (the sector group) |
| `fengshui:direction` | own | a compass direction on the rim | `fengshui.mansions.rim.<N|NE|E|SE|S|SW|W|NW>` (the letter group) |

## Feng Shui Flying Stars plate (`fengshui-plate`)

13 term ids. The ids of the plate (namespace `fengshui`, the same guide). The last five belong to the annual and monthly plates. There is no id for a single star, a single mountain or a single palace name: the marks carry the group words `base-plate`, `mountain-plate`, `water-plate`, `palace`, `facing` and `sitting`.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `fengshui:base-plate` | own | the base star of a palace (the number in the middle of a cell) | `fengshui.plate.cell.<palace>.base` (the number) |
| `fengshui:mountain-plate` | own | the mountain star of a palace (the number at the upper left of a cell) | `fengshui.plate.cell.<palace>.mountain` (the number) |
| `fengshui:water-plate` | own | the water star of a palace (the number at the upper right of a cell) | `fengshui.plate.cell.<palace>.water` (the number) |
| `fengshui:palace` | own | one of the nine palaces of the plate (a cell) | `fengshui.plate.cell.<palace>` (the cell group) |
| `fengshui:period` | own | the period of the plate | `fengshui.plate.period` (the note group) |
| `fengshui:facing` | own | the facing of the property: the mountain and the palace it faces | `fengshui.plate.mark.facing` (the mark group) |
| `fengshui:sitting` | own | the sitting of the property: the mountain and the palace it sits at | `fengshui.plate.mark.sitting` (the mark group) |
| `fengshui:flight` | own | the direction of flight of the mountain plate and the water plate | `fengshui.plate.flight` (the note group) |
| `fengshui:annual-star` | own | the star of a palace in the annual plate | `fengshui.plate.cell.<palace>.star` (the number, annual plate) |
| `fengshui:star-5` | own | the palace that holds star 5 in the annual plate | `fengshui.plate.mark.star5` (the mark group) |
| `fengshui:tai-sui` | own | the palace of Tai Sui in the annual plate | `fengshui.plate.mark.taisui` (the mark group) |
| `fengshui:three-killings` | own | a palace of the Three Killings in the annual plate | `fengshui.plate.mark.killing.<id>` (the mark group) |
| `fengshui:monthly-plate` | own | the star of a palace in the monthly plate | `fengshui.plate.cell.<palace>.star` (the number, monthly plate) |

## Vedic dasha periods (`vedic-dasha`)

13 term ids. The four words of the picture (namespace `vedic`, served by the `vedic-glossary` guide) and the lords: the nine grahas as the lord of a period carry the ids of the squares (`planet:*`, `point:*`, answered by the Western guide); a Yogini lord has no id. The dates, the years, the days and the names of the lords carry none.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `vedic:dasha` | own | the dasha system drawn: the name of the system, and the bar of its periods | `vedic.dasha.caption` (the caption) |
| `vedic:period-level` | own | a level of the dasha periods (the main period, then the sub-periods), one row of bars | `vedic.dasha.level.<n>` (the level caption) |
| `vedic:balance` | own | the balance of the first period at birth: the part of it that was left | `vedic.dasha.balance` (the mark group) |
| `vedic:running-chain` | own | the periods that run at the as-of date, one for each level (the running list and the marker) | `vedic.dasha.running.title`, `vedic.dasha.running.chain.<n>` and `vedic.dasha.running.asof` (the groups) |
| `planet:sun` | own | the planet or luminary sun as the lord of a period (the same id as in the Western chart) | `vedic.dasha.period.<path>` (the period group, a lord that is one of the nine grahas) |
| `planet:moon` | own | the planet or luminary moon as the lord of a period (the same id as in the Western chart) | `vedic.dasha.period.<path>` (the period group, a lord that is one of the nine grahas) |
| `planet:mercury` | group: `western-astrology:planet` | the planet or luminary mercury as the lord of a period (the same id as in the Western chart) | `vedic.dasha.period.<path>` (the period group, a lord that is one of the nine grahas) |
| `planet:venus` | group: `western-astrology:planet` | the planet or luminary venus as the lord of a period (the same id as in the Western chart) | `vedic.dasha.period.<path>` (the period group, a lord that is one of the nine grahas) |
| `planet:mars` | group: `western-astrology:planet` | the planet or luminary mars as the lord of a period (the same id as in the Western chart) | `vedic.dasha.period.<path>` (the period group, a lord that is one of the nine grahas) |
| `planet:jupiter` | group: `western-astrology:planet` | the planet or luminary jupiter as the lord of a period (the same id as in the Western chart) | `vedic.dasha.period.<path>` (the period group, a lord that is one of the nine grahas) |
| `planet:saturn` | group: `western-astrology:planet` | the planet or luminary saturn as the lord of a period (the same id as in the Western chart) | `vedic.dasha.period.<path>` (the period group, a lord that is one of the nine grahas) |
| `point:north-node` | own | the calculated point north-node as the lord of a period (Rahu is the north node, Ketu the south node) | `vedic.dasha.period.<path>` (the period group, a lord that is Rahu or Ketu) |
| `point:south-node` | own | the calculated point south-node as the lord of a period (Rahu is the north node, Ketu the south node) | `vedic.dasha.period.<path>` (the period group, a lord that is Rahu or Ketu) |

## Numerology pinnacles (`numerology-pinnacles`)

5 term ids. The ids of the picture (namespace `numerology`, served by the `numerology-glossary` guide). The numbers and the ages carry none, and no id names a single number: a master number is drawn like any other number.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `numerology:life-path` | own | the life path number and the compound it was reduced from | `numerology.life-path` (the cell group) |
| `numerology:pinnacle` | own | a pinnacle: one of the four bands of ages, its number and its compound | `numerology.pinnacle.<1..4>` (the band group) |
| `numerology:challenge` | own | a challenge number (the four are drawn without ages) | `numerology.challenge.<1..4>` (the cell group) |
| `numerology:compound-number` | own | the compound number a number was reduced from | `numerology.life-path.compound` and `numerology.pinnacle.<1..4>.compound` (the number groups) |
| `numerology:master-number-set` | own | the master numbers the reduction stops at (the school's list, drawn from the density full) | `numerology.note.masters` (the note group) |

## Vedic nakshatra ring (`vedic-nakshatra`)

11 term ids. The two words of the picture (namespace `vedic`, served by the `vedic-glossary` guide, which also serves the dasha picture) and the nine grahas on the rim, which carry the ids of the squares (`planet:*`, `point:*`, answered by the Western guide). The 27 nakshatra names, the pada numbers and the lords carry no id of their own.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `vedic:nakshatra` | own | a nakshatra, one of the 27 parts of the ring (a part and the word in the middle) | `vedic.nakshatra.part.<n>` (the part group) and `vedic.nakshatra.caption` (the word in the middle) |
| `vedic:pada` | own | a pada, one of the four quarters of a nakshatra (the ticks of a part, and the number beside a graha at the density full) | `vedic.nakshatra.pada.<n>` (the tick group) and `vedic.nakshatra.body.<id>.pada` (the number) |
| `planet:sun` | own | the planet or luminary sun on the rim (the same id as in the Western chart) | `vedic.nakshatra.body.<id>` (the graha group) |
| `planet:moon` | own | the planet or luminary moon on the rim (the same id as in the Western chart) | `vedic.nakshatra.body.<id>` (the graha group) |
| `planet:mercury` | group: `western-astrology:planet` | the planet or luminary mercury on the rim (the same id as in the Western chart) | `vedic.nakshatra.body.<id>` (the graha group) |
| `planet:venus` | group: `western-astrology:planet` | the planet or luminary venus on the rim (the same id as in the Western chart) | `vedic.nakshatra.body.<id>` (the graha group) |
| `planet:mars` | group: `western-astrology:planet` | the planet or luminary mars on the rim (the same id as in the Western chart) | `vedic.nakshatra.body.<id>` (the graha group) |
| `planet:jupiter` | group: `western-astrology:planet` | the planet or luminary jupiter on the rim (the same id as in the Western chart) | `vedic.nakshatra.body.<id>` (the graha group) |
| `planet:saturn` | group: `western-astrology:planet` | the planet or luminary saturn on the rim (the same id as in the Western chart) | `vedic.nakshatra.body.<id>` (the graha group) |
| `point:north-node` | own | the calculated point north-node on the rim (Rahu is the north node, Ketu the south node) | `vedic.nakshatra.body.rahu` and `vedic.nakshatra.body.ketu` (the graha groups) |
| `point:south-node` | own | the calculated point south-node on the rim (Rahu is the north node, Ketu the south node) | `vedic.nakshatra.body.rahu` and `vedic.nakshatra.body.ketu` (the graha groups) |

## Hebrew year and Omer count (`hebrew-year`)

4 term ids. The ids of the picture (namespace `hebrew`, served by the `hebrew-glossary` guide). No id names a single month, sefirah or day of the count: the month cells share `hebrew:month`, the cells of the count `hebrew:omer`, and the names of the rows and columns and the pairing `hebrew:sefirah-pairing`. The guide also defines `she-be`, which no mark carries.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `hebrew:month` | own | a month of the year, one segment of the ring | `hebrew.month.<n>` (the month cell group) |
| `hebrew:leap-year` | own | the word of the centre that says the year is a leap year or a common one | `hebrew.centre.leap` (the group) |
| `hebrew:omer` | own | a day of the Omer count, one cell of the grid of 49 | `hebrew.omer.<n>` (the cell group) |
| `hebrew:sefirah-pairing` | own | the pairing of a day of the count: the names of the rows and columns of the grid, and the pairing written under it | `hebrew.omer.week.<w>` and `hebrew.omer.day.<d>` (the name groups) and `hebrew.omer.pairing` (the pairing group) |

## Vedic Ashtakavarga points (`vedic-ashtakavarga`)

10 term ids. Two words of the picture (namespace `vedic`, served by the `vedic-glossary` guide, which also serves the dasha and the nakshatra pictures) and the ids of the squares: the name of a graha's table in the middle (`planet:*`) and the Ascendant (`angle:ascendant`, on the name of its table and on the mark of its box). A sign, a count and a pack table id carry no id; no id says what a point means.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `vedic:bindu` | own | a point (bindu): the number in a box of one graha's table or of the Ascendant's table | `vedic.ashtakavarga.box.<sign>.points` (the count) |
| `vedic:sarva` | own | the seven added (sarvashtakavarga): the number in a box of that table, and the name of the table in the middle | `vedic.ashtakavarga.box.<sign>.points` (the count) and `vedic.ashtakavarga.caption.sav` (the name) |
| `planet:sun` | own | the planet or luminary sun as the name of the graha's table in the middle (the same id as in the Western chart) | `vedic.ashtakavarga.caption.<id>` (the name of the table) |
| `planet:moon` | own | the planet or luminary moon as the name of the graha's table in the middle (the same id as in the Western chart) | `vedic.ashtakavarga.caption.<id>` (the name of the table) |
| `planet:mercury` | group: `western-astrology:planet` | the planet or luminary mercury as the name of the graha's table in the middle (the same id as in the Western chart) | `vedic.ashtakavarga.caption.<id>` (the name of the table) |
| `planet:venus` | group: `western-astrology:planet` | the planet or luminary venus as the name of the graha's table in the middle (the same id as in the Western chart) | `vedic.ashtakavarga.caption.<id>` (the name of the table) |
| `planet:mars` | group: `western-astrology:planet` | the planet or luminary mars as the name of the graha's table in the middle (the same id as in the Western chart) | `vedic.ashtakavarga.caption.<id>` (the name of the table) |
| `planet:jupiter` | group: `western-astrology:planet` | the planet or luminary jupiter as the name of the graha's table in the middle (the same id as in the Western chart) | `vedic.ashtakavarga.caption.<id>` (the name of the table) |
| `planet:saturn` | group: `western-astrology:planet` | the planet or luminary saturn as the name of the graha's table in the middle (the same id as in the Western chart) | `vedic.ashtakavarga.caption.<id>` (the name of the table) |
| `angle:ascendant` | own | the chart angle ascendant, as the name of the Ascendant table in the middle and as the mark on the box of the Ascendant | `vedic.ashtakavarga.caption.lagna` (the name) and `vedic.ashtakavarga.mark.asc` (the Ascendant mark, from the density labelled) |

## Western element and modality counts (`western-counts`)

19 term ids. The names of the four rows and the three columns of the grid (namespaces `element` and `modality`, served by the `western-astrology-glossary` guide, whose `namespaces` list both) and the sign mark of each cell (the Western wheel's `sign:*`). No id names a count, a total or what a cell means.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `element:fire` | own | the element fire: the name of one row of the grid | `western.counts.row.<id>` (the row name) |
| `element:earth` | own | the element earth: the name of one row of the grid | `western.counts.row.<id>` (the row name) |
| `element:air` | own | the element air: the name of one row of the grid | `western.counts.row.<id>` (the row name) |
| `element:water` | own | the element water: the name of one row of the grid | `western.counts.row.<id>` (the row name) |
| `modality:cardinal` | own | the modality cardinal: the name of one column of the grid | `western.counts.column.<id>` (the column name) |
| `modality:fixed` | own | the modality fixed: the name of one column of the grid | `western.counts.column.<id>` (the column name) |
| `modality:mutable` | own | the modality mutable: the name of one column of the grid | `western.counts.column.<id>` (the column name) |
| `sign:aries` | own | the zodiac sign aries: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:taurus` | own | the zodiac sign taurus: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:gemini` | own | the zodiac sign gemini: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:cancer` | own | the zodiac sign cancer: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:leo` | own | the zodiac sign leo: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:virgo` | own | the zodiac sign virgo: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:libra` | own | the zodiac sign libra: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:scorpio` | own | the zodiac sign scorpio: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:sagittarius` | own | the zodiac sign sagittarius: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:capricorn` | own | the zodiac sign capricorn: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:aquarius` | own | the zodiac sign aquarius: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |
| `sign:pisces` | own | the zodiac sign pisces: the one sign of a cell (the same id as in the Western chart) | `western.counts.cell.<element>.<modality>.sign` (the sign mark) |

## KP sub lords (`kp-sublords`)

12 term ids. Three words of the picture (namespace `kp`, served by the `kp-glossary` guide) and the planet marks, which carry the ids of the squares (`planet:*`, `point:*`, answered by the Western guide). The 249 parts, the 27 nakshatras and the twelve cusps share one id each; the names of the lords and the sign numbers carry none.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `kp:sub-lord` | own | a part of the zodiac bar: one of the 249 divisions, each told by its sub lord | `kp.sublords.part.<n>` (the part group) |
| `kp:star-lord` | own | a nakshatra of the lower bar, told by its star lord | `kp.sublords.nak.<row>.<n>` (the nakshatra group) |
| `kp:cusp` | own | a cusp: the mark of a house cusp under a row (only with the birth place) | `kp.sublords.cusp.<n>` (the cusp group, layer houses) |
| `planet:sun` | own | the planet or luminary sun (the same id as in the Western chart) | `kp.sublords.body.<id>` (the planet group) |
| `planet:moon` | own | the planet or luminary moon (the same id as in the Western chart) | `kp.sublords.body.<id>` (the planet group) |
| `planet:mercury` | group: `western-astrology:planet` | the planet or luminary mercury (the same id as in the Western chart) | `kp.sublords.body.<id>` (the planet group) |
| `planet:venus` | group: `western-astrology:planet` | the planet or luminary venus (the same id as in the Western chart) | `kp.sublords.body.<id>` (the planet group) |
| `planet:mars` | group: `western-astrology:planet` | the planet or luminary mars (the same id as in the Western chart) | `kp.sublords.body.<id>` (the planet group) |
| `planet:jupiter` | group: `western-astrology:planet` | the planet or luminary jupiter (the same id as in the Western chart) | `kp.sublords.body.<id>` (the planet group) |
| `planet:saturn` | group: `western-astrology:planet` | the planet or luminary saturn (the same id as in the Western chart) | `kp.sublords.body.<id>` (the planet group) |
| `point:north-node` | own | the calculated point north-node (Rahu is the north node, Ketu the south node) | `kp.sublords.body.rahu` and `kp.sublords.body.ketu` (the planet groups) |
| `point:south-node` | own | the calculated point south-node (Rahu is the north node, Ketu the south node) | `kp.sublords.body.rahu` and `kp.sublords.body.ketu` (the planet groups) |

## Feng Shui facing, the 24 mountains (`fengshui-facing`)

4 term ids, namespace `fengshui` (served by the `feng-shui-glossary` guide). `mountain` is the one id the 24 spans share (a mark per mountain would need 24 guide entries that gloss a name); `facing`, `sitting` and `direction` are the plate's and the compass's own ids. No id names a single mountain, a bearing or an element.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `fengshui:mountain` | own | one of the 24 mountains: a span of 15 degrees of the ring (the group term of all 24 names) | `fengshui.facing.mountain.<n>` (the span group) |
| `fengshui:facing` | own | the facing of the property: the mountain its bearing falls in, with the needle | `fengshui.facing.mark.facing` (the mark group) |
| `fengshui:sitting` | own | the sitting of the property: the mountain opposite the facing one | `fengshui.facing.mark.sitting` (the mark group) |
| `fengshui:direction` | own | a compass direction: one of the four letters inside the ring | `fengshui.facing.rim.<N|E|S|W>` (the letter group) |

## Mesoamerican cycles (`mesoamerican-cycles`)

5 term ids, all of them already the Mesoamerican birth picture's (namespace `meso`, served by the `mesoamerican-glossary` guide): the picture adds no id and no guide text. The 260 positions, the 20 day signs, the 19 periods and the two entries of the Calendar Round share them.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `meso:tzolkin` | own | the Tzolk'in: a position of the table of 260, and the caption of the table and the Tzolk'in entry of the Calendar Round | `meso.cycles.tzolkin.<position>` (the cell group), `meso.cycles.caption.a` and `meso.cycles.round.tzolkin` (the entry) |
| `meso:haab` | own | the Haab: a period of the ring of 19, and the caption of the ring and the Haab entry of the Calendar Round | `meso.cycles.haab.<period>` (the period group), `meso.cycles.caption.b` and `meso.cycles.round.haab` (the entry) |
| `meso:calendar-round` | own | the Calendar Round: the two rings, the Haab outside and the Tzolk'in inside, with the date's two positions (the caption) | `meso.cycles.caption.c` (the caption) |
| `meso:thirteen-day-group` | own | the thirteen-day group of the date: the dashed outline in the table and the word of its legend | `meso.cycles.legend.group` (the legend group) |
| `meso:correlation` | own | the correlation constant the dates are counted with (drawn from the density full) | `meso.cycles.correlation` (the summary group) |

## Human Design centres and channels (`human-design-centres`)

4 term ids, all structure words (namespace `human-design`, to be served by the `human-design-glossary` guide, scope `human-design`). No id names a centre, a channel or a gate, and none says what any of them means (ADR-0125, mm-6 refused list). `defined` is told by a second ring inside a centre and a solid line for a channel, never by colour, tone, weight or fill.

| Term id | Text | What it names | Scene node |
| --- | --- | --- | --- |
| `human-design:centre` | none | a centre: one of the nine circles on the ring, a group of gates | `hd.centre.<n>` (the centre group) |
| `human-design:channel` | none | a channel: a line joining two centres, written as the two gate numbers at its ends | `hd.channel.<a-b>` (the channel group) |
| `human-design:gate` | none | a gate: a numbered place on the wheel, the number written at one end of a channel | `hd.channel.<a-b>.gate.<g>` (the number) |
| `human-design:defined` | none | defined: listed in the chart's own list of defined centres or channels, told by the second ring of a centre and the solid line of a channel | `hd.centre.<n>.ring` (the second ring), `hd.channel.<a-b>.line` (a solid line) and `hd.legend.ring`, `hd.legend.solid` (the key) |
