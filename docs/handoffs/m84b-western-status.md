# M8.4b status: the Western astrology glossary (built-in guide `western-astrology-glossary`)

Built 2026-11-08 by an agent. Model: the tarot pilot ([m83-pilot-status.md](m83-pilot-status.md)); decision record [ADR-0082](../adr/0082-built-in-guides.md), the chart hook [ADR-0083](../adr/0083-chart-terms.md) and
[CHART-TERMS.md](../CHART-TERMS.md). SPEC.md, README.md, `schemas/`, `docs/WORDING-REVIEW.md`, `docs/CHART-TERMS.md` and every code path were not touched. Nothing is placed on a screen by this slice (the hints already read the ids).

## What shipped

- `packages/packs/guides/western-astrology-glossary/`: `guide.yaml` (1.0.0, scope `western-astrology`, publisher `builtin`, CC0-1.0, `targets` the method pack `western-astrology` `^1.0.0`), `terms/en.yaml`, `terms/zh-CN.yaml`, `ATTRIBUTION.md`.
  Commits: `feat(packs): built-in guide western-astrology-glossary ...` and `fix(packs): ... keeps only aliases a source read supports` (the second only pruned aliases no source backs; ids unchanged).
- **73 terms** (146 items), all `review: draft` by an agent. **222 source entries in `en`, 272 in `zh-CN`**, 80 distinct URLs; one verbatim quotation (William Lilly 1647, public domain), checked by script against the fetched text.
- Plan size was about 52. The count is higher because three families of the closed chart list are literal structure and cheap to define from one source each: the **12 signs**, the **11 aspects** and the **8 house systems** (31 items). The other 42 are concepts plus the
  Settings > Charts option words. Say so if the owner wants it cut back; the families are the obvious place.
- **Namespaces: nine, not eight.** `guide.yaml` lists the eight of CHART-TERMS (`planet point asteroid angle sign aspect house-system motion`) **and the scope's own `western-astrology`**, because the words of Settings > Charts that no mark carries (zodiac, ayanamsa, orb, ephemeris, transit, ...) need a
  namespace and the default `[<scope>]` is replaced when `namespaces` is given. The alternative was to hang them on `sign:` or `aspect:`, which would be false. 25 ids use it. No other built-in guide lists any of the nine (checked).
- Checks run: `packages/packs/guides.test.ts` 33 tests passed (zero errors, zero warnings, parity, review, sources, ATTRIBUTION for every built-in guide); `seshatctl pack validate /abs/path`: "valid", 0 errors, 0 warnings; `apps/server` `src/guides` and `src/packs`: 8 files, 65 tests passed.
  Not run: the whole `corepack pnpm check` (other agents' guides are landing), Biome (md and yaml are excluded on purpose). **`corepack pnpm i18n:zh-tw --check` will fail until the orchestrator regenerates the table**, as briefed: this guide adds Simplified phrases.

## The sources

**Read and used** (the table in `ATTRIBUTION.md` has the licences and what each supports):

- **Astrodienst, Swiss Ephemeris documentation** (swisseph.htm and swephprg.htm, version 2.10.03): the app's own calculation source. The house systems (6.2), polar-circle fallback (15), sidereal zodiac and the six ayanamsas (2.8), nodes and Lilith (2.2), Chiron (2.3), apparent positions (3).
  Read in full where used; no quotation (AGPL text), facts restated.
- **Dictionary.com** (Collins and Random House text): about 55 entries, for the astrological senses (aspects with the orb allowed, ascendant, midheaven, descendant, cusp, house, orb, transit, planet) and the English names and order of the signs.
- **William Lilly, *Christian Astrology* (1647)**, OCR of the Internet Archive scan: pp. 107 and 110 for the half-orb rule (`moiety`).
- **NASA Science** (Pluto, Planets and Dwarf Planets, Ceres) and the **NASA/JPL Small-Body Database API** (Chiron, Ceres, Pallas, Juno, Vesta): orbit classes and periods.
- **Wiktionary** (four minor-aspect words) and **English Wikipedia** (*Astrological aspect*, *Lunar node*) as pointers only.
- **Chinese Wikipedia** (about 16 articles, see ATTRIBUTION): the Chinese wording, alternative names, and the Chinese description of houses, angles, aspects, orbs. Their passages about what aspects, houses and signs mean (and the editorial remarks on astrology in two of them) were not used.
- **Seshatlas itself**: `methods/western-astrology` (aspects.yaml, orbs.yaml, bodies.yaml), `providers/western.ts`, `ephemeris/swiss.ts`, ADR-0051, the en and zh-CN catalogs `charts.ts` and `reading.ts` (headwords).

**Could not open** (listed in `ATTRIBUTION.md` too): skyscript.co.uk (403; the pack's traditional preset cites it), astro.com AstroWiki (bot-check page), the IAU's own text of the 2006 planet definition (404), the USNO pages (500 and 503), NASA's ecliptic page (404), Sky & Telescope (403), English Wikipedia's *Imum coeli* (timeout).
**Never found or read:** Ptolemy, Kepler, the first publications of Placidus, Koch, Polich and Page, and any Chinese book or standard on astrology terms. Effect: no term gives a date for the first use or invention of anything; "named after" is reported where the Swiss docs say it, and the Swiss docs' remark about who devised the Koch system is left out (one source).
Two source slips found while checking: Wiktionary's *biquintile* gives "(72 degrees)" for two fifths of a circle (it is 144), so that entry is not cited; and English Wikipedia says the Ptolemaic aspects were defined by Ptolemy "in the 1st Century AD" (he is a 2nd-century author), so no date of that kind is in the guide.

## Terms I dropped, and why

| Candidate | Why it is not there |
|---|---|
| Ids with no text: `planet:mercury venus mars jupiter saturn uranus neptune` | Only astronomical facts could be defined (a planet's place in the solar system), nothing a newcomer needs from an (i); everything else about them is nature, rulership or meaning (P2). Easy to add from the NASA pages if the owner wants an (i) on every planet. |
| Element (fire, earth, air, water), modality (cardinal, fixed, mutable), triplicity | Dictionary.com states them as classification ("the cardinal fire sign"), but in the same sentence as the ruling planet, and they invite a reading of the sign's "nature". Left for the owner to decide (question 4). |
| Rulership, exaltation, detriment, dignities, "malefic and benefic", hard and soft aspects | Strength, nature and influence of a body or aspect: P2, owner default. |
| The Sun's dates in each sign ("between about March 21 and April 19") | Varies by year and invites sun-sign reading; not needed to define a sign. |
| What each house, planet, sign or aspect governs; angular, succedent and cadent houses | Subject matter (P2). |
| Vertex, Antivertex, East Point, Equatorial Ascendant | The Vertex is in the app's angle table but not in the closed chart list. The Swiss docs define it, but no Chinese source was found. |
| Lots (Part of Fortune), fixed stars, midpoints, aspect patterns (T-square, grand trine, stellium, yod), synastry, progressions, returns, applying and separating aspects | Not in Settings > Charts or the chart tables; the patterns are interpretive. |
| Mean node, true node, mean Lilith, true Lilith, minor aspect, orb preset (Modern, Traditional, Tight) as separate terms | Folded into `point:north-node`, `point:lilith`, `western-astrology:aspect` and `western-astrology:orb`. |
| Declination, ecliptic latitude, speed, stationary, obliquity, nutation, Julian day, sidereal time, UT and TT | Not shown to a newcomer in the chart; technical. |
| The other forty ayanamshas, the Lahiri variants (ICRC, IAE 1985) | Not offered by the app. The Lahiri entry says the docs list variants and the app uses the library's standard one. |
| Babylonian, Hellenistic or Indian origins of the zodiacs and houses, who introduced what and when | Needs two sources that agree; only one was read (background tranche). |
| The full Chinese name 国际天文学联合会 (IAU) and 委员会 (committee) | Not dropped as concepts, but written as "IAU" and "ICRC": the P2 lint matches 会 inside them (the lint has no exception for these words). |

## Self-check against the writer tests (plan 5.1), term by term

Legend as in the pilot: **y** passes; **-** does not apply; **b** a claim about the past or a tradition, allowed in a term only to place a word, with its source (test 3).
Test 1: true for anyone charted. 2: no will, should, signals, good, bad, strong or weak. 3: sourced. 4: symbolism only as an attributed report (no term uses any). 5: a name is glossed literally; no traditional subject matter. 6: a body is given by category and calculation, never its nature.
The last column names the source families and, where the support is thin, says so.

| Term | 1 | 2 | 3 | 4 | 5 | 6 | Sources and notes |
|---|---|---|---|---|---|---|---|
| western-astrology:natal-chart | y | y | y | - | - | - | Dictionary.com, app, zh.wikipedia |
| western-astrology:ecliptic | y | y | y | - | - | - | Dictionary.com, zh.wikipedia |
| western-astrology:ecliptic-longitude | y | y | y | - | - | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| western-astrology:equinox | y | y | y | - | - | - | Dictionary.com, Swiss Ephemeris docs, zh.wikipedia |
| western-astrology:precession | y | y | b | - | - | - | Dictionary.com, Swiss Ephemeris docs, zh.wikipedia |
| western-astrology:zodiac | y | y | b | - | - | - | Dictionary.com, app, zh.wikipedia |
| western-astrology:sign | y | y | b | - | - | - | Dictionary.com, Swiss Ephemeris docs, zh.wikipedia |
| western-astrology:tropical | y | y | b | - | - | - | Swiss Ephemeris docs, app, zh.wikipedia |
| western-astrology:sidereal | y | y | b | - | - | - | Swiss Ephemeris docs, app, zh.wikipedia |
| western-astrology:ayanamsa | y | y | y | - | - | - | Swiss Ephemeris docs, app, zh.wikipedia |
| western-astrology:ayanamsa-lahiri | y | y | b | - | - | - | Swiss Ephemeris docs, app — One source (Swiss docs); the doc lists several Lahiri variants. |
| western-astrology:ayanamsa-fagan-bradley | y | y | b | - | - | - | Swiss Ephemeris docs, app — One source (Swiss docs). No dates of first use given. |
| western-astrology:ayanamsa-raman | y | y | b | - | - | - | Swiss Ephemeris docs, app — One source (Swiss docs). Reports two derivations and chooses neither (`reports_dispute`). |
| western-astrology:ayanamsa-krishnamurti | y | y | b | - | - | - | Swiss Ephemeris docs, app — — — One source (Swiss docs). |
| western-astrology:ayanamsa-j2000 | y | y | y | - | - | - | Swiss Ephemeris docs, app — — — One source (Swiss docs). |
| western-astrology:ayanamsa-true-citra | y | y | y | - | - | - | Swiss Ephemeris docs, app — — — One source (Swiss docs). |
| western-astrology:house | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| western-astrology:cusp | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app — Collins; the Chinese headword 宫头 is the app's word and no Chinese source read uses it. |
| western-astrology:house-system | y | y | y | - | - | - | Swiss Ephemeris docs, app, zh.wikipedia |
| western-astrology:orb | y | y | y | - | - | - | Dictionary.com, app, pack, zh.wikipedia |
| western-astrology:moiety | y | y | b | - | - | - | Dictionary.com, Lilly 1647, pack — Lilly 1647 (OCR of the scan; one verbatim quote) and Collins 'a half'; no Chinese source read. |
| western-astrology:transit | y | y | y | - | - | - | Dictionary.com, Swiss Ephemeris docs, app — Collins and Swiss docs; no Chinese source read, 过运 is the app's word. |
| western-astrology:ephemeris | y | y | y | - | - | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| western-astrology:planet | y | y | y | - | - | y | Dictionary.com, NASA, pack, zh.wikipedia |
| western-astrology:aspect | y | y | b | - | - | - | Dictionary.com, en.wikipedia, pack, zh.wikipedia |
| planet:sun | y | y | y | - | - | y | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| planet:moon | y | y | y | - | - | y | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| planet:pluto | y | y | b | - | - | y | NASA, pack, zh.wikipedia |
| point:north-node | y | y | y | - | - | y | Dictionary.com, Swiss Ephemeris docs, app, en.wikipedia, zh.wikipedia — Dictionary node entry, Wikipedia pointer and zh.wikipedia for 'north = ascending'; the Swiss docs do not say it. |
| point:south-node | y | y | y | - | - | y | Dictionary.com, app, pack, zh.wikipedia |
| point:lilith | y | y | b | - | - | y | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia — Swiss docs carry the whole term (`reports_dispute`: apogee or empty focus). |
| asteroid:chiron | y | y | y | - | y | y | Dictionary.com, JPL, Swiss Ephemeris docs, app, zh.wikipedia |
| asteroid:ceres | y | y | y | - | y | y | Dictionary.com, JPL, NASA, app — NASA, JPL and Dictionary.com. |
| asteroid:pallas | y | y | y | - | y | y | Dictionary.com, JPL, app — — — JPL and Dictionary.com only. |
| asteroid:juno | y | y | y | - | y | y | Dictionary.com, JPL, app — — — JPL and Dictionary.com only. |
| asteroid:vesta | y | y | y | - | y | y | Dictionary.com, JPL, app — — — JPL and Dictionary.com only. |
| angle:ascendant | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| angle:descendant | y | y | y | - | y | - | Dictionary.com, pack, zh.wikipedia |
| angle:midheaven | y | y | y | - | y | - | Dictionary.com, zh.wikipedia — Collins and Random House; the Chinese name question is in the wording list. |
| angle:imum-coeli | y | y | y | - | y | - | pack, zh.wikipedia — zh.wikipedia and the pack only; no English dictionary entry was found. |
| motion:retrograde | y | y | y | - | - | - | Dictionary.com, app, zh.wikipedia |
| motion:direct | y | y | y | - | - | - | app, zh.wikipedia |
| sign:aries | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:taurus | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:gemini | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:cancer | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:leo | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:virgo | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:libra | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:scorpio | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:sagittarius | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:capricorn | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:aquarius | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| sign:pisces | y | y | y | - | y | - | Dictionary.com, Swiss Ephemeris docs, app, zh.wikipedia |
| aspect:conjunction | y | y | y | - | y | - | Dictionary.com, pack, zh.wikipedia |
| aspect:semi-sextile | y | y | y | - | y | - | Wiktionary, en.wikipedia, pack, zh.wikipedia — Wiktionary and a Wikipedia pointer; no Chinese source for the angle beyond the zh.wikipedia table. |
| aspect:semi-square | y | y | y | - | y | - | Wiktionary, en.wikipedia, pack, zh.wikipedia — — Wiktionary and a Wikipedia pointer. |
| aspect:sextile | y | y | y | - | y | - | Dictionary.com, pack, zh.wikipedia |
| aspect:quintile | y | y | y | - | y | - | Dictionary.com, pack, zh.wikipedia |
| aspect:square | y | y | y | - | y | - | Dictionary.com, en.wikipedia, pack, zh.wikipedia |
| aspect:trine | y | y | y | - | y | - | Dictionary.com, pack, zh.wikipedia |
| aspect:sesquiquadrate | y | y | y | - | y | - | Wiktionary, en.wikipedia, pack, zh.wikipedia — — Wiktionary and a Wikipedia pointer. |
| aspect:biquintile | y | y | y | - | y | - | Dictionary.com, en.wikipedia, pack, zh.wikipedia — Thinnest: no dictionary entry for biquintile itself (Dictionary.com is cited for the quintile it doubles); Wikipedia table (2/5, 144) and zh.wikipedia table agree with the pack. Wiktionary's own entry says 72 in brackets, so it is not cited. |
| aspect:quincunx | y | y | y | - | y | - | Dictionary.com, Wiktionary, pack, zh.wikipedia — Collins (150) and Wiktionary; the app's Chinese name 十二分之五相 is a literal fraction, not found in a source. |
| aspect:opposition | y | y | y | - | y | - | Dictionary.com, pack, zh.wikipedia |
| house-system:placidus | y | y | b | - | y | - | Swiss Ephemeris docs, app, zh.wikipedia |
| house-system:koch | y | y | b | - | y | - | Swiss Ephemeris docs, app, zh.wikipedia — Swiss docs. Who devised it is left out (the doc credits two other people; one source). |
| house-system:whole-sign | y | y | b | - | y | - | Swiss Ephemeris docs, app, zh.wikipedia |
| house-system:equal | y | y | y | - | y | - | Swiss Ephemeris docs, app, zh.wikipedia |
| house-system:porphyry | y | y | y | - | y | - | Swiss Ephemeris docs, app — Swiss docs and the app's hint; the origin of the name is not stated (no source). |
| house-system:regiomontanus | y | y | b | - | y | - | Swiss Ephemeris docs, app, zh.wikipedia |
| house-system:campanus | y | y | b | - | y | - | Swiss Ephemeris docs, app — — Swiss docs and the app's hint. |
| house-system:topocentric | y | y | b | - | y | - | Swiss Ephemeris docs, app — — Swiss docs and the app's hint. |

Things I changed while checking, so the next drafter sees the failure modes: the P2 lint caught **会 inside neutral Chinese words** (委员会, 联合会, 交会, and 不会 or 会 in a dozen sentences) and "should" in "where the starting point should lie"; a first draft of `ayanamsa-raman` said the source was unclear when the Swiss docs say the source of a *different* derivation is unclear;
the Koch entry first repeated the docs' remark on who devised it (one source: removed); `orb` first said Collins gives 8 degrees for three aspects but the entries cited only one; "the wobble of Earth's axis" became "a slow change in where Earth's axis points" (the sources say precession, not wobble);
and about two dozen aliases that no source supported (Nadir for the IC, Sol, Luna, 牡羊座, 山羊座, ...) were removed in the second commit.

## zh-CN renderings that are NOT settled (for `docs/WORDING-REVIEW.md`, merged by the orchestrator)

Headword = the app's own interface word; the other forms are aliases.

1. **黄道 / 黄道带 (zodiac).** The app writes 黄道 for the Zodiac setting (and 回归黄道, 恒星黄道); astronomy and Chinese Wikipedia use 黄道带 for the zodiac and 黄道 for the ecliptic. The glossary uses 黄道 for `ecliptic`, 黄道带 for `zodiac`, and says so in the entry.
2. **岁差值（ayanamsa）.** The app's word; Chinese Wikipedia transliterates 阿亚纳姆萨; 岁差 alone already means precession. The ayanamsa entry carries a note on all three.
3. **天顶 / 中天 / 上中天 (Midheaven).** The app and one Chinese Wikipedia article say 天顶 (or 上中天); another says 中天 (Medium Coeli); astronomy's 天顶 is the zenith. The headword is the app's 天顶 with a note. 天底 for the IC is shared by both sources.
4. **宫头 (cusp).** The app's word; no Chinese source read uses it (the sources say 宫位 and 宫位系统).
5. **过运 / 行运 (transit).** 过运 is the app's word; no Chinese source on it was read. 行运 is listed as an alias on common usage only.
6. **半容许度 and 利利 (moiety, Lilly).** The app writes 利利半容许度. No Chinese source on moieties was read; the Chinese text restates Lilly's own words and the pack.
7. **十二分之五相 (quincunx).** The app's literal fraction; Chinese Wikipedia has 梅花相位 and 补十二分相. **双五分相 (biquintile)** is the app's, Chinese Wikipedia says 倍五分相. **补八分相, 半六分相, 半四分相, 五分相** agree with it.
8. **House system names.** The app's 普拉西德制, 科赫制, 整宫制, 等宫制, 波菲利制, 雷格蒙塔努斯制, 坎帕努斯制, 站心制 against Chinese Wikipedia's 普拉西德宫位制, 科赫宫位制, 整宫制, 均分制, 阿卡比特司宫位制, 芮吉欧蒙塔那司宫位制. The app's 雷格蒙塔努斯 is not what the Chinese article prints. 波菲利, 坎帕努斯 and 站心 (alias 波利奇-佩奇) were not found in any Chinese source read.
9. **Lunar nodes.** The app's 北交点 and 南交点; Chinese Wikipedia says 升交点 and 降交点. Both are aliases.
10. **The ayanamsa names in Chinese**: 拉希里, 法根-布拉德利, 拉曼, 克里希那穆提 are the app's transliterations; no Chinese source for any of the six was read, and 角宿一 for Spica is from general usage (the Swiss docs say Spica/Citra).
11. **Sign names.** The headwords are the app's 白羊座 ... 双鱼座 (`sky.sign.*`). Chinese Wikipedia's 宫 forms are aliases, with 室女宫 and 人马宫 as it prints them (the app says 处女 and 射手).
12. **The IAU and the committee** are written in Latin letters (IAU, ICRC, "Indian Calendar Reform Committee") because the P2 lint flags 会 inside 联合会 and 委员会. A person who reads the Chinese may prefer the full Chinese names; this needs a lint exception in `packages/core/src/guides/p2-words.ts` (not touched here).
13. **Names of people and places** (Walter Koch, Cyril Fagan, Donald Bradley, B. V. Raman, K. S. Krishnamurti, N. C. Lahiri, Placidus de Titis, Johannes Müller, Giovanni di Campani, William Lilly) stay in Latin letters, as in the pilot.
14. **黑月莉莉丝 / 暗月 / 莉莉丝.** The app's long form against Chinese Wikipedia's 暗月 and 莉莉丝; all three are used.

## The final term ids (73)

western-astrology:natal-chart, western-astrology:ecliptic, western-astrology:ecliptic-longitude, western-astrology:equinox, western-astrology:precession, western-astrology:zodiac, western-astrology:sign, western-astrology:tropical, western-astrology:sidereal, western-astrology:ayanamsa, western-astrology:ayanamsa-lahiri, western-astrology:ayanamsa-fagan-bradley, western-astrology:ayanamsa-raman, western-astrology:ayanamsa-krishnamurti, western-astrology:ayanamsa-j2000, western-astrology:ayanamsa-true-citra, western-astrology:house, western-astrology:cusp, western-astrology:house-system, western-astrology:orb, western-astrology:moiety, western-astrology:transit, western-astrology:ephemeris, western-astrology:planet, western-astrology:aspect, planet:sun, planet:moon, planet:pluto, point:north-node, point:south-node, point:lilith, asteroid:chiron, asteroid:ceres, asteroid:pallas, asteroid:juno, asteroid:vesta, angle:ascendant, angle:descendant, angle:midheaven, angle:imum-coeli, motion:retrograde, motion:direct, sign:aries, sign:taurus, sign:gemini, sign:cancer, sign:leo, sign:virgo, sign:libra, sign:scorpio, sign:sagittarius, sign:capricorn, sign:aquarius, sign:pisces, aspect:conjunction, aspect:semi-sextile, aspect:semi-square, aspect:sextile, aspect:quintile, aspect:square, aspect:trine, aspect:sesquiquadrate, aspect:biquintile, aspect:quincunx, aspect:opposition, house-system:placidus, house-system:koch, house-system:whole-sign, house-system:equal, house-system:porphyry, house-system:regiomontanus, house-system:campanus, house-system:topocentric

In the closed chart list (CHART-TERMS.md, 54 ids) **47 have text**. **No text for 7: `planet:mercury`, `planet:venus`, `planet:mars`, `planet:jupiter`, `planet:saturn`, `planet:uranus`, `planet:neptune`.** (The 八字 sky ring uses the same `planet:*` ids, so its Mercury to Saturn marks draw no (i) either, while its Sun and Moon do.)
26 ids are not in the closed list: 25 under `western-astrology:` (natal-chart, ecliptic, ecliptic-longitude, equinox, precession, zodiac, sign, tropical, sidereal, ayanamsa and its six, house, cusp, house-system, orb, moiety, transit, ephemeris, planet, aspect) and `motion:direct`. They never draw an (i) from a mark; they show in the Glossary page and
in any `<Hint term="...">` a later step places in Settings > Charts. `docs/CHART-TERMS.md` is untouched, so its test still holds.

## What other areas must know

- The server now boots with a guide in scope `western-astrology`; the Glossary page and the chart legend ("What do these symbols mean?") will list these terms with Beginner mode on. Nothing else changes.
- The bazi sky ring answers `planet:sun` and `planet:moon` from this guide (they have text), as CHART-TERMS describes.
- Text that states app behaviour (defaults, offered options, the polar fallback, the optional data file, what stays out of aspects) was checked against `western.ts`, the pack and the catalogs on 2026-11-08. If those change, the entries `ayanamsa-lahiri` (default), `house-system:placidus` (default), `orb`, `moiety`, `aspect`,
  the asteroid entries (`seas_18.se1`) and `motion:retrograde` (the mark Rx and 逆) need the same edit.
- Bump `version` in `guide.yaml` when wording must not silently change what a person has already seen (ADR-0082).

## Open questions for the owner

1. **Is 73 acceptable against a plan of 52?** The 31 literal items (signs, aspects, house systems) are the cut candidates. Sources are thinnest on the minor aspects (Wiktionary and Wikipedia pointers), the six ayanamsas (the Swiss docs alone), `angle:imum-coeli` and `point:north-node`.
2. **Planets Mercury to Neptune have no text.** Add a one-line astronomical entry for each, or leave them without an (i)?
3. **Element and modality of the signs** (cardinal, fixed, mutable; fire, earth, air, water) as a pure classification entry, or keep them out for good?
4. **The ninth namespace `western-astrology`.** Fine, or should the general words move?
5. **The Chinese full names that the lint refuses** (联合会, 委员会): add an exception for them in the lint, or keep the Latin letters?
6. **The independent second pass** (plan 5.2 rule 6) has not happened; `checked_by` is empty on every item. I checked every quotation and the key numbers (angles, dates of values, orbit periods, section citations) against the fetched text by script, which is not the same.
7. **Who signs off the Chinese?** No Chinese book on astrology terms was found; the Chinese rests on Chinese Wikipedia, the app's own words and the facts of the English sources.
