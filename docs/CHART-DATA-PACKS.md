# Chart-data packs for 紫微斗数 and 八字: a guide for pack authors

A chart-data pack is a method pack (`method.yaml`) with `adapter: ziwei` or `adapter: bazi` and `input_kind: chart`. Its `data:` files hold
the tables the chart provider applies, and one `schools.yaml` that names combinations of them. Several packs can be installed next to each
other; Settings > Packs > Method packs lets the person pick the active one, and every chart records which pack (`id@version`, plus a hash of its
files) and which school it was made with. Design and decisions: ADR-0052. These are calculation tables. Nothing in a pack is interpretation.

The built-in packs `ziwei-default` and `bazi-default` (`packages/packs/methods/`) are the common tables written out, so they change nothing.
**Do not edit them.** Copy the folder, give the copy its own `id`, and change the copy.

## How a pack is applied

The provider computes the chart with the library (iztro for 紫微, lunar-typescript for 八字), then applies the active school:

- a table the school names **replaces** the library's table for exactly the entries it lists (brightness rows, 四化 stems, 十神 names, 藏干 branches, …);
- a placement rule for a star **replaces** the library's place for that star only; a rule for a star the chart does not have **adds** it;
- everything the pack does not list keeps the library's result.

A school can also preset conventions (`year_divide`, `late_zi_next_day`, …). Precedence: a value the person set explicitly > the school's value > the
default. A star that depends on another (擎羊 starts from 禄存) follows the other's **new** place if the pack moves it.

## 紫微斗数 files

All 12-entry lists run **子 丑 寅 卯 辰 巳 午 未 申 酉 戌 亥** (the order of the printed tables). Star names are Simplified Chinese as iztro spells them
(地空, not 天空, for the 辅星; the 杂曜 天空 is separate). Each file may hold several tables or sets, keyed by an id of lower-case letters, digits and
hyphens; `name` (text or a table of locale -> text) and `source` (a note: say where the table comes from) are optional but kind.

| File | Top key | Entry |
|---|---|---|
| `brightness.yaml` | `tables` | `stars: { 星名: [12 labels] }`; a label is one of `庙 旺 得 利 平 不 陷`, or `~` for none |
| `auxiliary-stars.yaml` (辅星) and `minor-stars.yaml` (杂曜) | `sets` | `stars: [rule, …]`, see below |
| `transformations.yaml` | `tables` | `stems: { 甲: [禄, 权, 科, 忌 star names], … }`; four different names per stem; a stem you leave out keeps the library's |
| `schools.yaml` | `schools` and `default` | see below |

A **placement rule** is `{ star, start, step?, direction?, shift?, year_of?, type? }`:

- `start`: a branch (`辰`), `soul` (命宫), `body` (身宫), `{ star: 左辅 }` (that star's place), or `{ from: SOURCE, table: [branches] }` (a table with one
  entry per value of the source: 12 for `lunar_month`, `hour`, `year_branch`; 10 for `year_stem`; 60 for `year_ganzhi`; 30 for `day_count`).
- `step`: a source whose value is counted off from `start`, in `direction` (`forward` is 子 → 丑 → 寅 …, the default; `backward` the other way).
- `shift`: a whole number of palaces added at the end (forward is positive).
- Sources, all **counted from zero**: `lunar_month` (正月 = 0, after the 闰月 setting), `day_count` (初一 = 0), `hour` (子 = 0; 晚子时 is 子),
  `year_stem` (甲 = 0), `year_branch` (子 = 0), `year_ganzhi` (甲子 = 0 … 癸亥 = 59). Example: 左辅 is `{ star: 左辅, start: 辰, step: lunar_month }`:
  from 辰, one palace forward per month after the first.
- `year_of`: which year the `year_*` sources read: `year_divide` (the birth year, the default) or `horoscope_divide` (the year the library uses for most 杂曜).
- `type`: for a star the library does not know: `soft tough lucun tianma flower helper adjective`.

A **school** is `{ name, description?, source?, brightness?, auxiliary_stars?, minor_stars?, transformations?, conventions? }`, where the four references name a
table or set of the same pack. `conventions` may hold `algorithm` (`default`/`zhongzhou`), `fix_leap`, `year_divide`, `horoscope_divide`
(`normal` = 正月初一, `exact` = 立春), `age_divide` (`normal`/`birthday`), `late_zi_next_day`, `true_solar_time`.

### Change one star's 亮度 in one palace

Copy the common row of the star and change one entry. 紫微 in 午 is 庙; here it becomes 平 (an example; whether any school says so is for you to check).

```yaml
# example-pack: ziwei / brightness.yaml
tables:
  mine:
    name: { en: "紫微 is 平 in 午" }
    source: "Example only: the common row with the 午 entry changed."
    stars:
      紫微: [平, 庙, 旺, 旺, 得, 旺, 平, 庙, 旺, 旺, 得, 旺]
```

### Change a 四化 stem

```yaml
# example-pack: ziwei / transformations.yaml
tables:
  mine:
    name: { en: "庚: 天同 化科, 太阴 化忌" }
    source: "Example only, to show the format."
    stems:
      庚: [太阳, 武曲, 天同, 太阴]
```

### Change a 辅星 rule

文昌 in the common method starts at 戌 and runs **backward** with the 时辰; here it runs forward.

```yaml
# example-pack: ziwei / auxiliary-stars.yaml
sets:
  mine:
    name: { en: "文昌 runs forward" }
    source: "Example only."
    stars:
      - { star: 文昌, start: 戌, step: hour, direction: forward }
```

### Add a school

```yaml
# example-pack: ziwei / schools.yaml
default: mine
schools:
  mine:
    name: { en: "Common, with my changes" }
    description: { en: "The common method with three of my tables." }
    brightness: mine
    auxiliary_stars: mine
    transformations: mine
    conventions: { year_divide: exact, horoscope_divide: exact }
  plain:
    name: { en: "Common" }
```

`method.yaml` lists the files:

```yaml
# example-pack: ziwei / method.yaml
schema: seshatlas/method/v1
id: my-ziwei
version: 1.0.0
name: { en: "My 紫微 tables" }
license: { spdx: "CC0-1.0" }
adapter: ziwei
input_kind: chart
data:
  - ./schools.yaml
  - ./brightness.yaml
  - ./transformations.yaml
  - ./auxiliary-stars.yaml
```

A school that lists nothing (`plain`) applies nothing: the library's own result.

## 八字 files

| File | Top key | Entry |
|---|---|---|
| `ten-gods.yaml` | `tables` | `names: { 七杀: 偏官, … }`: the library's ten names (and `日主`) → the name shown; a name you leave out stays |
| `hidden-stems.yaml` | `tables` | `branches: { 午: [丁, 己], … }`: one to three different stems, principal first |
| `nayin.yaml` | `tables` | `ganzhi: { 甲子: 海中金, … }` |
| `twelve-stages.yaml` | `tables` | `stems: { 甲: [12 names], … }`: the stage of the branches 子 … 亥 against that 日主 stem |
| `schools.yaml` | `schools`, `default` | the four table references (`ten_gods`, `hidden_stems`, `nayin`, `twelve_stages`) and `conventions` |

`conventions`: `late_zi_next_day`, `yun_method` (`three_days` = 起运 counted to the 时辰, `minute` = to the minute), `jie_boundary` (`exact` = the year and
month change at the 节 moment, `day` = from 0:00 of the 节 day), `true_solar_time`, `show_nayin`, `show_twelve_stages` (list those facts in the chart).

```yaml
# example-pack: bazi / hidden-stems.yaml
tables:
  mine:
    name: { en: "午 hides 丁 only" }
    source: "Example only: the common row of 午 (丁 己) with 己 removed."
    branches:
      午: [丁]
```

```yaml
# example-pack: bazi / schools.yaml
default: mine
schools:
  mine:
    name: { en: "Common with my 午" }
    hidden_stems: mine
    conventions: { late_zi_next_day: true }
```

```yaml
# example-pack: bazi / method.yaml
schema: seshatlas/method/v1
id: my-bazi
version: 1.0.0
name: { en: "My 八字 tables" }
license: { spdx: "CC0-1.0" }
adapter: bazi
input_kind: chart
data:
  - ./schools.yaml
  - ./hidden-stems.yaml
```

## Mesoamerican calendar files

The adapter `mesoamerican` (the Mesoamerican calendars, SPEC section 12.9) has no library behind it. The cycle rules (the Long Count, the 260-day and
365-day counts, the thirteen-day group, the nine lords, the year bearer) are code; every name, constant and convention comes from the pack. So a pack
here is **not partial**: it needs all four files, and a school names every table and row it uses. Names and conventions only; nothing is interpreted.

| File | Top key | Entry |
|---|---|---|
| `day-signs.yaml` | `tables` | `maya:` and `nahuatl:`, each a list of exactly 20 `{ key, name, kiche?, aka?, glyph? }` in cycle order (Imix and Cipactli first). `kiche` is the K'iche' name, shown beside the Maya name only when the person asks; `aka` lists other spellings; `glyph` is a key for a picture |
| `haab-months.yaml` | `tables` | `months:` 19 entries `{ key, name, aka?, days }`: eighteen periods of 20 days, then the 5-day Wayeb |
| `lords.yaml` | `tables` | `lords:` 9 entries `{ key, name }`, the designations G1 to G9 (no name of a lord is stored) |
| `schools.yaml` | `correlations`, `aztec_alignments`, `year_bearers`, `schools`, `default` | the rows below, and the schools that choose one of each |

Rows in `schools.yaml`, each with a `source` note:

- `correlations`: `jdn`, the Julian day number of 0.0.0.0.0 (a whole number from 300000 to 1000000, every row a different one). The person's `correlation` option is one of these numbers.
- `aztec_alignments`: either `anchor: { jdn, number, sign }` (a day number with its Tzolk'in number 1 to 13 and the key of a Nahuatl sign, so the code needs no Julian-calendar arithmetic), or `follow: tzolkin` (the Maya position). The `aztec_alignment` option is a row id.
- `year_bearers`: `offset` 0, 1 or 2, the Haab position whose Tzolk'in day is the year bearer. This is a convention of the school, not an option.
- `schools`: `day_signs`, `haab_months`, `lords` (table ids) and `correlation`, `aztec_alignment`, `year_bearer` (row ids): all six, none left out.

**The optional `dreamspell.yaml`** (SPEC sections 12.8 and 12.9, round R-3a4; the built-in pack has it, ADR-0133) holds what the Dreamspell count of the birth date needs: a modern count (1990), **not the
traditional one**, computed from the civil date alone (it does not depend on the correlation). Its keys: `seals` and `tones` (`list:` of exactly 20 and 13 `{ key, name }` in the order of their numbers), `guides` (the move of the seal for each of
the 13 tones, `moves: [{ tone, move }]`, and `draft: true` while the table rests on one implementation), `analogs` (`seal_sum`), `antipodes` (`seal_step`), `occults` (`seal_sum`, and `flip_tone` with a `tone_sum` when the tones add up, or
`flip_tone: false` to keep the tone), `position_names` (the five traditional names, `destiny`, `guide`, `analog`, `antipode` and `occult`) and `rows`, each naming one rule of every kind (and optionally a row of position names). Every table and row has a
`source` note; the file stores names and numbers, never a meaning. A school opts in with `dreamspell: <row id>`; one that names none gives the state `not_in_pack` in the payload, and a pack without the file works as before. **The file is part of the pack hash**
(a pack without it hashes as it always did). It is refused when a list has the wrong length, a Guide table lacks one of the 13 tones, a rule is out of range, or a school names a row the file lacks (or a file the pack lacks).

Precedence is the usual one: a value the person set (`correlation`, `aztec_alignment`, `school` in Settings) beats the school's, which beats the pack's default school.
A pack of this adapter is chosen, and its school is picked, in Settings like the others; the chart records the pack (`id@version`), the hash of its files and the school.

```yaml
# example-pack: mesoamerican / schools.yaml
schema: seshatlas/mesoamerican-schools/v1
default: mine
correlations:
  c584283:
    name: "584283"
    jdn: 584283
    source: "Example only: the common constant."
  c584284:
    name: "584284"
    jdn: 584284
    source: "Example only: a constant between the two that are in common use."
aztec_alignments:
  caso:
    name: { en: "1 Coatl is 13 August 1521 (Julian)" }
    anchor: { jdn: 2276828, number: 1, sign: coatl }
    source: "Example only: the common row."
year_bearers:
  ik-set:
    offset: 0
    source: "Example only: the common row."
schools:
  mine:
    name: { en: "My constant" }
    source: "Example only: the common school with the constant 584284."
    day_signs: default
    haab_months: default
    lords: maya
    correlation: c584284
    aztec_alignment: caso
    year_bearer: ik-set
```

```yaml
# example-pack: mesoamerican / method.yaml
schema: seshatlas/method/v1
id: my-mesoamerican
version: 1.0.0
name: { en: "My Mesoamerican constant" }
license: { spdx: "CC0-1.0" }
adapter: mesoamerican
input_kind: chart
data:
  - ./schools.yaml
  - ./day-signs.yaml
  - ./haab-months.yaml
  - ./lords.yaml
```

The three table files of this example are copied unchanged from the built-in folder `packages/packs/methods/mesoamerican-default/`; only `schools.yaml` differs.

## Hebrew date files

The adapter `hebrew` (the Hebrew date, SPEC section 12.10) has no library behind it. The calendar rules (the molad, the four postponements, the six year
lengths, the leap-year rule, the length of every month) are code, checked against the platform's Hebrew calendar on every civil day; every name and
convention comes from the pack. So a pack here is **not partial**: it needs all four files, and a school names the three tables it uses. Names and
conventions only; nothing is interpreted.

| File | Top key | Entry |
|---|---|---|
| `months.yaml` | `tables` | `months:` the fourteen keys `tishri heshvan kislev tevet shevat adar adar-i adar-ii nisan iyar sivan tammuz av elul`, each `{ name }` (a name may hold a space, as in "Adar I"); `order:` the months of a `common` and of a `leap` year, which must be the calendar's own order (the lengths stay in code) |
| `omer.yaml` | `tables` | `first:` `{ month: nisan, day: 16 }` (day 1 of the count is 16 Nisan, the rabbinic reading; the code fixes it), `sefirot:` seven keys each `{ name }`, and `weeks:` seven rows of seven cells `<inner>-she-be-<outer>`: the row is the week (the outer sefirah), the column the day of the week (the inner one) |
| `angels.yaml` | `tables` | `angels:` exactly 72 rows `{ n, root, suffix, agrippa, key? }`, row `n` at position `n`; `root` three Hebrew letters (final letters read as medial), `suffix` Hebrew letters, `agrippa` the Latin spelling, `key` an id (default: the spelling in lower case). The index is the identity: three roots occur twice (1 and 49, 11 and 17, 14 and 55), so no key is made from a Hebrew name |
| `schools.yaml` | `schools`, `default` | each school: `months`, `omer`, `angels` (table ids) and `conventions: { day_begins, angel_dating }` |

Every table and school may carry a `name` and a `source` note; say where a table comes from. The conventions a school presets are `day_begins`
(`midnight`, the default: the Hebrew date of the civil date; or `sunset`: the date advances at sunset at the birth place, which needs the time of birth and
the latitude and longitude, and is not offered at a place and on a day with no sunset) and `angel_dating` (`none`, the default, or `quinaries`: the one
dating the code can compute, one of the 72 names for the Sun's tropical longitude at the instant of birth in 5 degree arcs from 0 degrees Aries, which the
tab labels as the pack's own reading). Precedence is the usual one: a value the person set in Settings beats the school's, which beats the built-in default.
A pack cannot add a dating or a day boundary: that needs code.

```yaml
# example-pack: hebrew / schools.yaml
schema: seshatlas/hebrew-schools/v1
default: evening
schools:
  evening:
    name: { en: "Evening" }
    source: "Example only: the common tables, with the day beginning at sunset."
    months: default
    omer: default
    angels: default
    conventions: { day_begins: sunset, angel_dating: none }
```

```yaml
# example-pack: hebrew / method.yaml
schema: seshatlas/method/v1
id: my-hebrew
version: 1.0.0
name: { en: "My Hebrew date" }
license: { spdx: "CC0-1.0" }
adapter: hebrew
input_kind: chart
data:
  - ./schools.yaml
  - ./months.yaml
  - ./omer.yaml
  - ./angels.yaml
```

The three table files of this example are copied unchanged from the built-in folder `packages/packs/methods/hebrew-default/`; only `schools.yaml` differs.

## Human Design files

The adapter `human-design` (the Human Design calculation, SPEC section 12.12) is a calculation of numbers: the design moment, the cell of each of 13 longitudes, the
defined channels and centres, a type, an authority, a profile and a cross. The arithmetic and the walk through the rules are code; the tables are the pack's. So a pack
here is **not partial**: it needs all six table files, and a school names one table of each kind. **Ids and numbers only.** The built-in pack holds no name and no text of
the tradition (no name of a gate, channel, centre, type, authority, angle or cross), and a render shows the ids as written. A map keyed by the numbers 1 to 64 would not
fit the id pattern, so the wheel, the centres and the channels are lists.

| File | Top key | Entry |
|---|---|---|
| `wheel.yaml` | `tables` | `start:` the tropical longitude in degrees where the first gate begins (302.0; one table, not a school), `divisions:` `{ line: 6, colour: 6, tone: 6, base: 5 }`, `order:` the 64 gate numbers in the direction of increasing longitude, a permutation of 1 to 64 (a fixed table: no source gives a rule that makes it) |
| `centres.yaml` | `tables` | `centres:` nine rows `{ id, gates }`, ids `centre-1` to `centre-9`; every gate from 1 to 64 appears exactly once across the rows. The order of the rows is the order of the payload's `centres` |
| `channels.yaml` | `tables` | `channels:` the 36 channels as `"a-b"` with the smaller gate first; the two gates of a channel are in different centres |
| `rules.yaml` | `tables` | rule tables with a `kind` of `type` or `authority`; `rules:` a list of `{ id, when }` the code walks in order, the first whose conditions all hold giving its `id`; the last rule is `when: {}` (always) |
| `crosses.yaml` | `tables` | `profiles:` the 12 rows `{ id: "1/3", angle: angle-1 }` (the two Sun lines, and the angle id). The cross itself needs no table: it is the angle and the four gate numbers of the chart |
| `schools.yaml` | `schools`, `default` | each school: `wheel`, `centres`, `channels`, `crosses`, `type` and `authority` (table ids; `type` names a type table, `authority` an authority table) |

The conditions of a rule are the closed set the code knows; **a pack cannot add one**: `no_centre_defined: true`; `defined: [centre, ...]` (every one is defined);
`undefined: [centre, ...]` (none is defined); `linked: { from, to: [centre, ...] }` (`from` is defined and shares an area with a defined centre of `to`, an area being
the centres joined by defined channels, through any number of centres); `channel_between: [centre, centre]` (a defined channel joins these two directly); and, in an
authority table only, `type: <id>` (the chart's type, so a type table cannot start from itself). A centre is defined when it ends a defined channel, and a channel is
defined when both of its gates are active in the 26 activations (13 bodies at birth and 13 at the design moment). The result ids are numbers too: the types are
`type-1` to `type-5`, the authorities `authority-1` to `authority-8`, the angles `angle-1` to `angle-3`, and the definition is `definition-<n>` for the number of areas.

Every table and school may carry a `name` and a `source` note; say where a table comes from. The built-in schools are `default` (the wheel from 302 degrees; a link between
`centre-6` and `centre-3` counts for `type-3`; `authority-4` and `authority-5` follow the type), `type-narrow` (the link does not count) and `authority-by-channel`
(`authority-4` and `authority-5` follow the channel that joins `centre-5` to `centre-3` or `centre-4`). Precedence is the usual one: a value the person set in Settings
(`node`: `true` or `mean`, `school`) beats the school's, which beats the built-in default. The chart needs the Swiss ephemeris (the lunar nodes are two of the 13 bodies);
on the fallback it is reported as unavailable, never shown without them.

The built-in pack `human-design-default` (`packages/packs/methods/human-design-default/`) is the common tables written out. **Do not edit it.** Copy the folder, give the
copy its own `id`, and change the copy. The licence of the built-in pack is `CC0-1.0`, and `ATTRIBUTION.md` beside it says that Seshatlas is not affiliated with or
endorsed by Jovian Archive; a pack of your own that holds names or text of the tradition is yours to license.

## Vedic files

The adapter `vedic` (the Vedic or Jyotish chart, SPEC section 12.13) is a calculation of positions and periods: the nine grahas on the sidereal zodiac, the rashi,
nakshatra and pada of each, the houses and the Ascendant (when a birth place is known), a dignity as a name, the Vimshottari or Yogini dasha with its sub-periods, and
the panchang (tithi, yoga, karana, weekday, hora, Rahu Kaal, Gulika, Yamaganda and the choghadiya). The arithmetic is code; the names, the orders and the years are the
pack's. So a pack here is **not partial**: it needs all seven table files, and a school names one table of each kind. **Names and numbers only.** The built-in pack
holds no gloss, no meaning and no good or bad label (the labels that web pages add to the choghadiya names are not stored), and a render shows the names as written.
A sequence is a list (a map keyed by the numbers 1 to 60 would not fit the id pattern).

| File | Top key | Entry |
|---|---|---|
| `rashi.yaml` | `tables` | `rashis:` the twelve signs in order from 0 degrees, each `{ id, latin }` |
| `nakshatras.yaml` | `tables` | `count: 27`, `padas: 4` (the width is 360 / count, a pada 360 / (count x padas)) and `nakshatras:` 27 rows `{ id, latin }` from Ashvini to Revati. No 28th nakshatra |
| `dignities.yaml` | `tables` | `rows:` a list of `{ graha, sign, from, to, name }`: the graha `graha` (`sun` to `saturn`) in rashi number `sign` (1 = Mesha), from `from` (inclusive) to `to` (exclusive) degrees into the sign, has the dignity `name` (`exalted`, `debilitated`, `moolatrikona`, `own`). The dignity is the name of the **first** row of that graha that holds; none holds is no name. Rahu and Ketu have no row |
| `dasha.yaml` | `tables` | a ring of lords: `total_years`, `first_nakshatra_lord` (the position in the ring of the lord of Ashvini) and `lords:` a list of `{ id, years, graha? }` whose years total `total_years`; the lord of nakshatra n is the lord at position `(first_nakshatra_lord + n - 1)` modulo the length of the ring; `sub_start: parent` (a sub-period starts with the parent's own lord; the one value the code knows) |
| `year-lengths.yaml` | `year_lengths` | `{ id, default?, days, names, source }`: `days` is a number from 300 to 400, the length of a year that turns the years of a dasha into days. The person picks one row (`year_length`); the row marked `default: true` is used otherwise. The built-in rows are `sidereal` (365.256364, the default), `julian` (365.25), `tropical` (365.2422) and `savana` (360) |
| `panchang.yaml` | `tables` | the tables `tithi` (14 names and the two last, one for each half), `yoga` (27 names), a karana table for each school (`movable:` 7 names in a ring from the second karana and `fixed:` four rows `{ at, id }`, with `at` from 1 to 60 and not repeated), `vara` (seven rows `{ id, lord, latin }` from Sunday), `hora` (the cycle of seven lords), `day-parts` (`rows:` of `{ id, latin, part }`, `part` a list of seven numbers from 1 to 8, one for each weekday from Sunday) and `choghadiya` (a `day` and a `night` `{ cycle, opener }`, seven names and seven openers from 0 to 6, and `latin`) |
| `schools.yaml` | `schools`, `default` | each school: `dignities`, `karana`, `dasha` (table ids) and `conventions: { dasha_system, day_begins }`, where `dasha_system` is the id of the school's dasha table |

Every table and school may carry a `name` and a `source` note (one line, 600 characters at most); say where a table comes from. The code knows closed sets that a pack
cannot extend: the four dignity names, the one `sub_start` value (`parent`), and the two conventions `dasha_system` and `day_begins` (`sunrise`, the default: the Hindu
weekday and the day parts begin at sunrise at the birth place, which needs a place and is unavailable without one; or `midnight`: the civil weekday, which needs no place).
The sunrise is the sun kernel's (the upper limb, with standard refraction). The panchang is read at the instant of birth, not at sunrise.

The built-in schools are `default` (the Vimshottari dasha; the dignity ranges as the text divides a sign, so the Moon in Taurus is exalted for the first 3 degrees and
moolatrikona for the rest; the fixed karana as in present practice), `yogini` (the Yogini dasha of 36 years), `sign-wide` (the exaltation of the Moon in Taurus and of
Mercury in Virgo holds for the whole sign) and `surya-siddhanta-karana` (Naga 59 and Chatushpada 60). Precedence is the usual one: a value the person set in Settings
(`school`, `ayanamsa`, `node`, `house_system`, `dasha_levels`, `year_length`, `day_begins`) beats the school's, which beats the built-in default. The ayanamsa, the node,
the house system (whole sign or equal), the year length and the sunrise rule are options, not schools. The chart needs the Swiss ephemeris (the sidereal zodiac, the lunar
nodes and the houses); on the fallback it is reported as unavailable, never shown without them.

The built-in pack `vedic-default` (`packages/packs/methods/vedic-default/`) is the common tables written out. **Do not edit it.** Copy the folder, give the copy its own
`id`, and change the copy. The licence of the built-in pack is `CC0-1.0`, and `ATTRIBUTION.md` beside it lists the sources; a pack of your own that holds text of a
translation or of a web page is yours to license.

## Vedic chart: divisional charts, Ashtakavarga and rule held

The Vedic chart (SPEC sections 12.13 and 12.8, milestone MM) has three **blocks**, each a switch in Settings > Charts > Vedic chart that is **off until the person turns it on**:
the divisional charts (`vargas`), the Ashtakavarga points table (`ashtakavarga`) and the placement rules (`rule_held`). Each reads one optional file of the pack, and the choice among
its tables is an option that counts only while the switch is on: `varga_set` and `varga_rules` for `vargas.yaml`, `ashtakavarga_table` for `ashtakavarga.yaml` and `rule_set` for
`rules.yaml`. The files are **optional**: a pack of the seven files above stays valid, and a block whose file the active pack lacks says so in its tab (`not_in_pack`). Like the
Western blocks, a chart with a block off is byte for byte what it was: the pack's version stays 1.0.0, the pack hash stays the hash of the seven files and never includes these three,
and a file's own hash is recorded in its block and enters the cache key only while its block is on. **Names and numbers only**: nothing in a file says what a division, a count or a placement means, and no file names a placement that the
tradition has a name for. Every table has a `source` note (one line, 600 characters at most) that says where it comes from. The loader checks all three files when the pack is
installed; a chart reads one only while its block is on.

| File | Top key | Entry |
|---|---|---|
| `vargas.yaml` | `names` | a list of `{ varga, latin }`: the Latin spelling of the name of each division, by its number (1 to 60), at most 60 entries; every number of a set and of a rule needs one |
| `vargas.yaml` | `sets` | a list of `{ id, latin, default?, vargas, source }`: the numbers of a named list of divisions, in the order they are shown; exactly one has `default: true`. The built-in sets are `shodasavarga` (16, the default), `dashavarga` (10), `saptavarga` (7) and `shadvarga` (6) |
| `vargas.yaml` | `tables` | a map of ids to `{ name, default?, source, rules }`: one rule for each division the table covers; exactly one table has `default: true` and holds a rule for every number of every set. A table that is not the default holds only numbers the default holds, and a number it lacks is taken from the default. The built-in tables are `bphs` (the sixteen, the default), `d60-from-aries` (the sixty parts counted from Aries) and `d2-parivritti` (a half-sign table for the Hora) |
| `ashtakavarga.yaml` | `default`, `tables` | each table `{ name, source, totals, rows }`: 64 rows `{ target, from, houses }`, one for each target (`sun` to `saturn` and `lagna`) and each source (the same eight), `houses` a strictly increasing list of numbers from 1 to 12 counted inclusively from the sign of the source (1 is its own sign); `totals` is the sum of the houses of each target, which the loader checks. A table with a `base` names one other table of the file that has no base and lists only the rows that replace the base's (no `totals`). The built-in tables are `pvr-form` (the default) and `libraries-form` (four lists changed) |
| `rules.yaml` | `default`, `tables`, `sets` | a rule is a table of the file: `{ name, kind, cite, source, ... }`. A `house-from` rule has `subject` (a graha), `references` (`lagna`, `moon`, `venus`), `houses` and, optionally, `instant: as-of`; an `all-in-arc` rule has `subjects`, `arcs` (`rahu`, `ketu`) and `signs: 7`. `cite` (80 characters at most) is the short source that a line of the render prints. A set is `{ name, source, rules }`, the rules in the order they are searched; `default` names the set used when the person chose none |

**The divisional rules** (`vargas.yaml`) are data in a closed vocabulary, and the code only chooses among the rules it has. A natal sign is classed by `by`: `all` (one class), `parity`
(`odd`, `even`; Aries is 1), `modality` (`movable`, `fixed`, `dual`), `element` (`fire`, `earth`, `air`, `water`) or `sign` (a list of twelve values in the order of the signs, Aries first); a
class map holds exactly the classes of its `by`. A rule of **equal parts** has `parts` (1 to 60), `step` (1 to 11) and exactly one start, chosen by the class of the natal sign:
`start_from_natal` (the number of the sign counted from the natal sign, 1 is the natal sign itself) or `start_sign` (a fixed sign, 1 is Aries, whatever the natal sign). The part `k`, counted
from 0, gives the sign `start + k x step` modulo 12. A rule of **ranges** has, for each class (or for each of the twelve signs, with `by: sign`), a list of `{ to, sign }` that follow one another
from 0 to 30 degrees; a range holds its lower end and not its upper end. The part of a longitude is `floor(degree in the sign x parts / 30)` on the unrounded longitude, and a longitude on the
boundary of two parts belongs to the later part. No rule refers to another rule and none holds an expression: a key outside the vocabulary (`extends`, `use` ...) is refused. The signs of a
division are the pack's `rashi` keys; the block lists, for each of the nine grahas and for the Ascendant, the sign of the part that holds its sidereal longitude, and nothing else.

**The Ashtakavarga table** is read as follows: a source in the sign `s` (0 is Mesha) gives one point to the sign `(s + h - 1) mod 12` for each house `h` of its list; the count of a target in a sign
is the number of points it holds there, and the sums of the seven grahas are shown beside them (the Ascendant's own counts are not added). The Ascendant is a source of every table, so the block
needs the birth place. There is no row total, no grand total, no mark on a sign and no threshold. **The placement rules** are geometry: a `house-from` rule counts the house of the graha from the
sign of each reference by whole signs, inclusively, and holds for a reference when that house is one of its `houses`; an `all-in-arc` rule holds for a node when every graha of `subjects` lies in
the `signs` signs counted inclusively from the sign of that node. A rule that held gives one line, with the pack, the rule and its `cite`; a rule that did not hold gives no line and nothing is counted.

```yaml
# example-vargas: vedic / vargas.yaml
# A pack that offers one set of two divisions (the sign itself and the Navamsa) and one table of rules for them.
schema: seshatlas/vedic-vargas/v1
names:
  - { varga: 1, latin: Rashi }
  - { varga: 9, latin: Navamsa }
sets:
  - { id: mine, latin: "My two", default: true, vargas: [1, 9], source: "Example only." }
tables:
  mine:
    name: { en: "My rules" }
    default: true
    source: "Example only: the sign itself, and the Navamsa that starts from the sign (movable), the ninth from it (fixed) or the fifth from it (dual)."
    rules:
      - { varga: 1, parts: 1, step: 1, by: all, start_from_natal: { all: 1 }, source: "The sign itself." }
      - { varga: 9, parts: 9, step: 1, by: modality, start_from_natal: { movable: 1, fixed: 9, dual: 5 }, source: "Example only." }
```

```yaml
# example-rules: vedic / rules.yaml
# A pack that searches one rule: Mars in the 7th house from the Ascendant or the Moon.
schema: seshatlas/vedic-rules/v1
default: mine
tables:
  mars-7:
    name: { en: "Mars in the 7th house from a reference" }
    kind: house-from
    subject: mars
    references: [lagna, moon]
    houses: [7]
    cite: "My own list"
    source: "Example only."
sets:
  mine:
    name: { en: "My set" }
    source: "Example only."
    rules: [mars-7]
```

A table of your own in `ashtakavarga.yaml` is 64 rows, so the guide gives no example of it: copy the built-in file from `packages/packs/methods/vedic-default/` and change the rows you mean to
change (keeping `totals` equal to the new sums), or add a table that names the base in the same file and lists only the rows that differ.

## Feng Shui files

The adapter `feng-shui` (the Feng Shui chart, SPEC section 12.14) is a calculation of directions and numbers: the Kua number of a person with the Eight Mansions
directions, the 24 mountains of a facing with the base, mountain and water plates of the Flying Stars, the period of a date, and, when a year or a date is typed in
Settings, the annual and monthly stars with the Tai Sui and Three Killings positions of the year. The arithmetic (the Kua formula, the cutting of a facing into a
mountain, the flight of a plate, the period of a year) is code; the tables are the pack's. So a pack here is **not partial**: it needs all six table files, and a school
names one table of each kind. **Names and numbers only.** The built-in pack holds no gloss, no meaning, no class and no good or bad label (the eight mansion names carry
no grouping and the nine stars no class, and a render shows them as names). A sequence is a list (a map keyed by the numbers 1 to 9 would not fit the id pattern).

| File | Top key | Entry |
|---|---|---|
| `mansions.yaml` | `tables` | `trigrams:` eight rows `{ id, number, compass, name }` (numbers 1, 2, 3, 4, 6, 7, 8, 9 and each of the eight compass points `N NE E SE S SW W NW` once); `names:` the eight mansion names `{ id, name }` (kept in alphabetical order on purpose: the tradition's order carries a grouping that the pack does not store); `groups:` the east and west groups of Kua numbers `{ id, kuas, name }`; `five: { male, female }` the Kua number a raw 5 becomes; `rows:` eight rows `{ kua, trigram, group, directions }` where `directions` maps each of the eight name ids to one compass point and is a permutation of the eight points |
| `mountains.yaml` | `tables` | `width: 15` and `mountains:` the 24 mountains clockwise from `zi`, each `{ id, name, from, to, palace, position, polarity }`: the span `[from, to)` in degrees (a facing on `from` belongs to this mountain, so an edge goes to the later mountain clockwise; the span of `zi` wraps, 352.5 to 7.5), the `palace` id of `stars.yaml`, the `position` 1 to 3 clockwise in the palace and the `polarity` `yang` (forward) or `yin` (reverse). The 24 spans tile the circle once |
| `stars.yaml` | `tables` | `palaces:` nine rows `{ id, number, compass }` (the Lo Shu square, `c` is the centre 5); `flight:` the nine palace ids in the order a plate is flown from the centre (`c nw w ne s n sw e se`); `grid:` the nine ids in the order a chart is drawn (South at the top: `se s sw e c w ne n nw`); `stars:` nine names by number and colour; `annual: { anchor_year, anchor_star, step }` (the centre star of a year runs by `step` a year from the anchor, wrapping 1 to 9); `months:` `order` (the twelve branches from `yin`), `step` and `groups` (`{ branches, first }`: the star of the first month for the group of the year's branch) |
| `periods.yaml` | `tables` | `first_year: 1864`, `years: 20`, `count: 9` and `rows:` nine blocks `{ number, from, to }`. A period is counted by the year that starts at 立春 and begins at the instant of 立春; the cycle of 180 years repeats before the first year and after the last |
| `killings.yaml` | `tables` | `branches:` the twelve branches `{ id, name, mountain }` (the Tai Sui of a year stands on the mountain of the year's own branch); `killings:` the three names `jie-sha`, `zai-sha`, `sui-sha`; `triads:` four rows `{ branches, jie-sha, zai-sha, sui-sha }` that partition the twelve branches, each position a branch (the three branches opposite the cardinal branch of the triad) |
| `schools.yaml` | `schools`, `default` | each school: `mansions`, `mountains`, `stars`, `periods`, `killings` (table ids) and `conventions: { year_boundary }` |

Every table and school may carry a `name` and a `source` note (one line, 600 characters at most); say where a table comes from. The code knows closed sets that a pack
cannot extend: the rule that decides whether a plate flies forward or in reverse (the polarity of the mountain at the same position in the palace numbered like the star,
and like the period for the star 5), the order of the branches, and the one convention `year_boundary` with the choices `lichun` (the Kua year turns at the instant of
立春, the default) and `lunar_new_year` (it turns at the first day of the first lunar month). A person born on the 立春 day with no time of day gets a typed state for the
Kua number, never a guess. Precedence is the usual one: a value the person set in Settings (`year_boundary`, `school`) beats the school's, which beats the
built-in default. The `target` (a year or a date for the annual and monthly stars) is a Settings field with no default and is not in the pack.

The built-in schools are `default` (the Kua year turns at the instant of 立春) and `lunar-new-year` (it turns at the lunar new year). The replacement star (替卦) is not
offered: no table of it was found in a readable source, so there is no school for it, and the chart is the original chart. The way a date sets a period (completion or
move-in) is the person's entry and not a school. The chart needs no ephemeris and no place.

The built-in pack `feng-shui-default` (`packages/packs/methods/feng-shui-default/`) is the common tables written out. **Do not edit it.** Copy the folder, give the copy
its own `id`, and change the copy. The licence of the built-in pack is `CC0-1.0`, and `ATTRIBUTION.md` beside it lists the sources; a pack of your own that holds text of a
book or of a web page is yours to license.

## Numerology files

The adapter `numerology` (SPEC section 12.15) is a calculation of numbers from a date of birth and from a spelling that the person types on the entry (`spellings.latin`;
the entry's own name is never read): the life path and the birthday from the date, the expression, soul urge and personality from the letters of the spelling, the maturity
number, the karmic debt numbers, the karmic lessons, the pinnacles and challenges and the bridge numbers. The arithmetic (the reduction with its stop at a master number, the
sums, the vowel and consonant split, the two scopes of a debt, the two methods of the life path, the Y rule, the age rule of the pinnacles) is code; the letter values and the
sets of numbers are the pack's. So a pack here is **not partial**: it needs all three files, and a school names one letter table, one set of master numbers and one set of
bridge pairs. **Numbers and ids only.** The built-in pack holds no meaning of any number and no gloss: a render shows the tradition's names as names and the numbers beside
them. A letter table is keyed by the 26 lower-case letters `a` to `z` (a key is an id, and an id cannot be upper case). The personal year, month and day are not in the pack
or in the stored chart: the tab computes them in the browser from the birth month and day and a date the person types there (no default; nothing is stored or sent).

| File | Top key | Entry |
|---|---|---|
| `letters.yaml` | `tables` | one table for each letter set: `range: { min, max }` (the lowest and highest value, whole numbers from 1 to 9), `vowels:` a list of letters from `a` to `z` that are always vowels (not `w`, and not `y`: the option `y_rule` adds it) and `values:` exactly the 26 letters `a` to `z`, each a whole number inside the range |
| `numbers.yaml` | `tables` | four tables with these ids. `master-sets`: `sets:` rows `{ id, numbers, name }`, `numbers` a list (possibly empty) of whole numbers from 10 to 99 that a reduction stops at. `karmic-debt`: `numbers` (whole numbers from 10 to 99), `from` (the payload numbers it is checked on) and `scopes` (a list of the scopes the code knows). `pinnacles`: `first_ends_at`, `span` and `count: 4`. `bridge-sets`: `sets:` rows `{ id, pairs }`, each pair two different payload numbers |
| `schools.yaml` | `schools`, `default` | each school: `letters` (a letter table id), `masters` (a master-set id), `y_rule`, `life_path_method`, `debt_scope`, `cycle_masters` (a master-set id) and `bridges` (a bridge-set id) |

The payload numbers that a `from` list or a bridge pair may name are `life_path`, `birthday`, `expression`, `soul_urge`, `personality` and `maturity`. The code knows closed sets
that a pack cannot extend: `y_rule` (`consonant`, the default, or `vowel`), `life_path_method` (`reduce-parts`, which reduces the day, the month and the year each and adds
them, or `sum-digits`, which adds every digit of the date) and `debt_scope` (`compound`: the number's own total before the last reduction is one of the debt numbers; `any-step`:
a total on the way to the single digit is one of them). A set of master numbers is a row of the pack, so the sets 11, 22 and 33, 11 and 22, and none are data; the two methods
of the life path differ on 14.20 percent of the dates from 1900 to 2099, always where a master number survives on one side, which is why a person can pick them. Precedence is
the usual one: a value the person set in Settings (`school`, `master_numbers`, `y_rule`, `life_path_method`) beats the school's, which beats the built-in default. A school also
fixes the three conventions that are not options (`debt_scope`, `cycle_masters`, `bridges`).

The built-in schools are `pythagorean` (the default: the Pythagorean table, the masters 11, 22 and 33, Y a consonant, the life path from the reduced parts, a debt counted from
the compound, cycles of one digit, the bridges of the life path with the expression and of the soul urge with the personality) and `chaldean` (the Chaldean table, in which no
letter is 9, with no master number kept; the other conventions as Pythagorean). Every `source` note says which table rests on a public-domain source and which does not, and
that the pinnacle, challenge, bridge and personal-cycle formulas come from one lineage with no independent second source. A spelling is read by folding an accented letter to its
base letter and ignoring spaces, hyphens, apostrophes and full stops; any other character (a letter with no base letter, a digit, another script) makes the name parts
unavailable, and a part with no letter is unavailable, never 0. The chart needs no ephemeris and no place. **Not offered:** a meaning of any number, a love-match number, a number
of the day, a name read word by word, a rule for Y by its position, a romanisation of a Chinese name, and the personal cycles in a stored text.

The built-in pack `numerology-default` (`packages/packs/methods/numerology-default/`) is the common tables written out. **Do not edit it.** Copy the folder, give the copy its own
`id`, and change the copy. The licence of the built-in pack is `CC0-1.0`, and `ATTRIBUTION.md` beside it lists the sources and says what they do and do not settle; a pack of your
own that holds text of a book or of a web page is yours to license.

## Gematria files

The adapter `gematria` (SPEC section 12.16) adds up the values of the letters of a Hebrew spelling that the person types on the entry (`spellings.hebrew`: the 22 letters, the
five final forms and single spaces; points, accents and direction marks are removed when the entry is saved). It needs no date of birth. The sums and the substitution are code;
the letters and the values of each cipher are the pack's. A pack here is **not partial**: it needs all three files. **Numbers and ids only.** The output is the total under each
cipher, nothing else: no word with a matching value is listed, no meaning of a letter or a number is stored, and no spelling and no letter-by-letter value is stored in a chart
or sent out of the app. Latin input (a table of Latin letters to Hebrew) is not offered. A letter is keyed by its id (`aleph`, `bet`, ..., `tav`) and the glyphs are values,
because a map keyed by a Hebrew letter would fail the id pattern.

| File | Top key | Entry |
|---|---|---|
| `letters.yaml` | `tables` | one table (the built-in one is `default`): `letters:` exactly 22 rows `{ id, glyph, final? }` in the order of the Unicode block U+05D0 to U+05EA, each with a different id; `final` (the form at the end of a word) is written on kaf, mem, nun, pe and tsadi only |
| `ciphers.yaml` | `tables` | one table for each cipher, with a `kind`. `kind: values`: `values` (a whole number for each of the 22 letter ids) and `finals`, which is `base` (a final form takes the value of its base letter) or a map from a letter id that has a final form to the value of that form. `kind: substitute`: `pairs` (each letter id replaced by one letter id) and `then`, the id of a `values` cipher that reads the replaced letters |
| `schools.yaml` | `schools`, `default` | each school: `letters` (a table id) and `ciphers` (the cipher ids in the order the render shows them) |

The code folds a final form to its base letter before every cipher except one whose `finals` is a map (the cipher counts the form as typed, so a final form inside a word counts as
typed), and it never stores or shows the word that a substitution makes. The built-in school is `default`, with five ciphers: `standard` (1 to 9, 10 to 90 and 100 to 400, adding to
1,495), `with-finals` (a final form counts 500 to 900; one table says so and another page doubts it, which the `source` note states), `ordinal` (the place of the letter, 1 to 22),
`small` (the standard value with its zeros removed, letter by letter) and `atbash` (the alphabet reversed: letter `i` is paired with letter 23 minus `i`, and the replaced word is read
with `standard`). The running total (kidmi), the square (perati), the small value that reduces a whole total to one digit and the English and Greek ciphers are not offered.

The built-in pack `gematria-default` (`packages/packs/methods/gematria-default/`) is the common tables written out. **Do not edit it.** Copy the folder, give the copy its own `id`,
and change the copy. The licence of the built-in pack is `CC0-1.0`, and `ATTRIBUTION.md` beside it lists the sources; a pack of your own that holds text of a book or of a web page
is yours to license.

## KP files

The adapter `kp` (the Krishnamurti Paddhati chart, SPEC section 12.17) is a calculation of lords: for each of the nine bodies and, when a birth place is known, each of the
twelve cusps, the **sign lord**, the **star lord**, the **sub lord** and the **sub-sub lord** of its sidereal longitude. The arithmetic (the sidereal longitude, the cutting
of a longitude into a sign and a nakshatra, the lookup of a longitude in the 249-part table, the division of a sub part into its nine sub-sub parts, the rounding of a
boundary) is code; the signs, the nakshatra names, the ring of nine lords with their years and the 249 rows are the pack's. So a pack here is **not partial**: it needs all
five files, and the one school names the table it uses. **Names and numbers only.** The built-in pack holds no gloss, no meaning and no good or bad label, and no
significance of a lord, a cusp or a part of the table; a render shows the names as written.

| File | Top key | Entry |
|---|---|---|
| `signs.yaml` | `tables` | `signs:` the twelve signs in order from 0 degrees sidereal, each `{ id, latin, lord }`; `lord` is the id of one of the nine lords of `proportions.yaml` (the classical lord of the sign) |
| `nakshatras.yaml` | `tables` | `count: 27` and `nakshatras:` 27 rows `{ id, latin }` from Ashvini to Revati, each 13 degrees 20 minutes wide. Only the names are stored: the lord and the position of a nakshatra follow from the next two files |
| `proportions.yaml` | `tables` | the ring of nine lords: `total_years`, `first_star_lord` (the position in the ring of the lord of Ashvini) and `lords:` a list of `{ id, years }` whose years total `total_years`; the lord of nakshatra n is the lord at position `(first_star_lord + n - 1)` modulo the length of the ring. The same proportions divide a nakshatra into nine sub parts and a sub part into nine sub-sub parts, each starting with the lord of the whole it divides and following the ring |
| `table.yaml` | `tables` | the 249 parts: `unit: arcsecond`, `total: 1296000` and `rows:` a list of `{ row, from, to, nak, sub, whole? }`. A row is a stretch of the sidereal zodiac in **arcseconds** from 0 degrees, `from` (inclusive) to `to` (exclusive); `nak` (1 to 27) is the nakshatra it lies in and `sub` the id of its sub lord. A row that a sign boundary cut has `whole: [from, to]`, the stretch of the whole sub part, which the sub-sub parts divide. A longitude on a boundary belongs to the later row. A row key is `row` and not `n`, so no YAML reader takes it for a boolean |
| `schools.yaml` | `schools`, `default` | each school: `table` (a table id of `table.yaml`) |

The star lord and the sign of a row follow from `nak` and `from`, so they are not stored. The code reads **twelve signs, 27 nakshatras of 13 degrees 20 minutes and a circle of
1,296,000 arcseconds, and no other division**. The code knows closed rules that a pack cannot extend: the division of a sub part
into its nine sub-sub parts by the same proportions, the position of a longitude in thirds of an arcsecond (every sub-sub boundary is a whole number of them, though 1,080 of
the 2,187 are not whole arcseconds), and the rule that a boundary belongs to the later part. The ayanamsa (the Krishnamurti mode of the Swiss ephemeris) and the house system
(Placidus, with the Porphyry cusps the backend gives inside the polar circle, recorded as such) are fixed by the provider and are not in the pack. The node (`true` or `mean`)
and the sub-sub lord (on or off) are options in Settings, not schools. Precedence is the usual one: a value the person set in Settings (`school`, `node`, `sub_sub`) beats the
school's, which beats the built-in default. The chart needs the Swiss ephemeris (the sidereal zodiac, the lunar nodes and the houses); on the fallback it is reported as
unavailable, never shown without them. **Not offered:** ruling planets, significators, any rule for an event, the horary number and a dasha.

The built-in school is `default` (the 249-part table derived from the Vimshottari proportions, with the classical sign lords). The table is **derived, not copied**: it is cut
in whole arcseconds (a nakshatra is 48,000, a Vimshottari year 400, a sign 108,000) from the ring of `proportions.yaml`, at the six sign boundaries that fall inside a sub part
(243 sub parts and six cuts make 249 rows), and a test re-derives every row. A pack of your own that changes a year or a boundary must keep the rows contiguous from 0 to `total`;
the loader refuses it otherwise.

```yaml
# example-pack: kp / schools.yaml
schema: seshatlas/kp-schools/v1
default: mine
schools:
  mine:
    name: { en: "Mine" }
    source: "Example only: the common table, under a name of my own."
    table: default
```

```yaml
# example-pack: kp / method.yaml
schema: seshatlas/method/v1
id: my-kp
version: 1.0.0
name: { en: "My KP table" }
license: { spdx: "CC0-1.0" }
adapter: kp
input_kind: chart
data:
  - ./schools.yaml
  - ./signs.yaml
  - ./nakshatras.yaml
  - ./proportions.yaml
  - ./table.yaml
```

The four table files of this example are copied unchanged from the built-in folder `packages/packs/methods/kp-default/`; only `schools.yaml` differs. A second school is a second
table of `table.yaml` that you write (and check: the 249 rows of the built-in table are re-derived by a test, and a table of your own is not).

The built-in pack `kp-default` (`packages/packs/methods/kp-default/`) is the common tables written out. **Do not edit it.** Copy the folder, give the copy its own `id`, and change
the copy. The licence of the built-in pack is `CC0-1.0`, and `ATTRIBUTION.md` beside it lists the sources and the full derivation; a pack of your own that holds text of a book or of
a web page is yours to license.

## Western chart: lots, aspect patterns and parallels

The built-in pack `western-astrology` (`adapter: western-astrology`, SPEC sections 12.4 and 12.8) already holds three files, `aspects.yaml`, `orbs.yaml` and
`bodies.yaml`, and it gains two for the extra natal blocks. Each block is a switch in Settings > Charts > Western chart that is **off until the person turns it
on**; the pack's version stays 1.0.0, a chart with every block off is byte for byte what it was, and a block's table is read, and enters the cache key, only
while its switch is on. A pack may give either file or both, and whatever it leaves out keeps the built-in table; a section it gives (`lots`, `lot_sets`,
`patterns`, `clusters`) replaces the built-in section whole. Names only: nothing here says what a lot, a pattern or a parallel means, and every table and row
should carry a `source` note (one line, 600 characters at most) that says where it comes from.

| File | Top key | Entry |
|---|---|---|
| `lots.yaml` | `sect` | `{ default, rules }`: the rules for deciding day or night, `sun-house` (the Sun is in houses 7 to 12) and `sun-horizon` (the Sun's longitude minus the Ascendant's, modulo 360, is at least 180); each rule `{ id, names, source }`. The code decides with these two only; a pack names them and labels them as its own |
| `lots.yaml` | `lots` | `{ id, names, plus, add, subtract, reverse_at_night, source }`: `longitude = plus + add - subtract`, arcs in the order of the signs, modulo 360; by night, when `reverse_at_night` is true, `add` and `subtract` swap. An operand is a body or angle id of `bodies.yaml`, or a lot listed **earlier** in the file (so there is no circle); a lot's own id is not a body id |
| `lots.yaml` | `lot_sets` | `{ id, default?, names, lots, source }`: the lots one choice shows, in that order; the person picks one (`lot_set`), else the one marked `default` |
| `patterns.yaml` | `patterns` | `{ id, names, nodes, edges, suppresses?, source }`: 3 to 5 interchangeable member slots; each edge `[slot, slot, aspect id]` names an aspect of `aspects.yaml`, each pair of slots at most once, every slot in an edge; `suppresses` lists smaller patterns (fewer slots) that lie wholly inside a match of this one and are then hidden |
| `patterns.yaml` | `clusters` | `{ id, names, by: sign, min_bodies, source }`: `min_bodies` (2 to 20) or more bodies in one sign (the stellium) |
| `patterns.yaml` | `include_angles` | `true` or `false`: whether the Ascendant, the Midheaven and the Vertex may be members (the built-in pack says `false`: members are bodies) |
| `patterns.yaml` | `parallels` | `{ orb, bodies, out_of_bounds: { boundary: mean-obliquity, exclude }, source }`: the orb in degrees (0 to 30, inclusive, rounded to 0.01 like the aspect orbs), the bodies whose declinations are listed (not angles), and the ids left out of the out-of-bounds test (the Sun) |

A pattern has no orbs of its own: each aspect between two members is one the chart already has, found within the orb of the orb preset in use. A pattern
that needs an aspect which is not in use is listed as **not searched**, not left out silently: the quincunx is a minor aspect, so with minor aspects off the
yod is not searched. Declinations are computed from the body's ecliptic position and the IAU 2006 mean obliquity of date; a body is out of bounds when the
magnitude of its declination exceeds that obliquity.

```yaml
# example-pack: western / lots.yaml
# A pack that offers one lot set (the arcs do not swap by night) and decides day or night by the horizon test.
source: "Example only."
sect:
  default: sun-horizon
  rules:
    - { id: sun-horizon, names: { en: "Sun above the horizon" }, source: "Example only: the Sun's longitude minus the Ascendant's, modulo 360, is at least 180." }
lots:
  - { id: fortune-plain, names: { en: "Lot of Fortune (plain)" }, plus: asc, add: moon, subtract: sun, reverse_at_night: false, source: "Example only." }
lot_sets:
  - { id: plain, default: true, names: { en: "Plain" }, lots: [fortune-plain], source: "Example only." }
```

```yaml
# example-pack: western / patterns.yaml
# A stellium needs four bodies in a sign, and parallels count within half a degree.
source: "Example only."
clusters:
  - { id: stellium, names: { en: "stellium" }, by: sign, min_bodies: 4, source: "Example only: four or more bodies in one sign." }
parallels:
  source: "Example only."
  orb: 0.5
  bodies: [sun, moon, mercury, venus, mars, jupiter, saturn]
  out_of_bounds: { boundary: mean-obliquity, exclude: [sun] }
```

```yaml
# example-pack: western / method.yaml
schema: seshatlas/method/v1
id: my-western
version: 1.0.0
name: { en: "My Western blocks" }
license: { spdx: "CC0-1.0" }
adapter: western-astrology
input_kind: chart
data:
  - ./lots.yaml
  - ./patterns.yaml
```

## Western chart: fixed stars

The same pack gains `fixed-stars.yaml` for the fourth extra natal block (SPEC sections 12.4 and 12.8, milestone MM). The block is a switch in
Settings > Charts > Western chart (`fixed_stars`) that is **off until the person turns it on**; the choice of the star set (`star_set`) counts only while it is on.
Like the other blocks, a chart with the block off is byte for byte what it was, the pack's version stays 1.0.0, and the file is read, and enters the cache key,
only while the switch is on. **Positions and orbs only**: the block lists each body of the chart that is in conjunction with a star of the chosen set, and nothing
in the file says what a star means. The star positions are **not in the pack**: they come at compute time from the Swiss Ephemeris star file `sefstars.txt`
(a separate file, not part of any pack, so the pack stays CC0); without that file the block says so (`needs_data_files`), and it is also unavailable on a backend
with no star function and in a sidereal zodiac. A pack may give any of the three sections and whatever it leaves out keeps the built-in one; a section it gives
replaces the built-in section whole, so a pack that replaces `stars` must also give `star_sets` that name only its own stars.

| File | Top key | Entry |
|---|---|---|
| `fixed-stars.yaml` | `stars` | `{ id, lib, v, class, names }`: at most 64 rows in all. `lib` is the name string handed to the star file, `Name,nomenclature` (`Regulus,alLeo`; the part after the comma is case-sensitive). It reaches a native library, so the loader refuses one that is not a letter, then up to 31 letters, digits or spaces, a comma and 2 to 8 letters or digits. `v` is the V magnitude of the star in `sefstars.txt` (a number from -5 to 25) and `class` is the pack's magnitude class, a whole number from 1 to 9: the built-in rows give V rounded to the nearest class, at least 1 |
| `fixed-stars.yaml` | `star_orbs` | `{ id, default?, names, orbs, source }`: `orbs` maps a magnitude class (1 to 9) to an orb in degrees (0 to 30, inclusive). The row marked `default` (else the first) is the one used, and **every orb row must give an orb for the class of every star**. The built-in row `robson-1923` is Robson (1923): 7.5, 5.5, 3.6667 and 1.5 degrees for the classes 1 to 4, for the conjunction only |
| `fixed-stars.yaml` | `star_sets` | `{ id, default?, names, stars, source }`: the stars one choice looks at, in that order; the person picks one (`star_set`), else the one marked `default`. The built-in sets are `royal` (the default: Aldebaran, Regulus, Antares and Fomalhaut, the four Robson (1923) names as royal stars) and `behenian` (the fifteen stars Agrippa names, *Three Books of Occult Philosophy* II.47; the mapping of his names to stars rests on a secondary source, and the set's `source` note says so) |

A body is in conjunction with a star when the shorter way round between their longitudes (on the 0.01 values the chart shows) is within the orb of the star's
class, inclusive. The bodies are those of the chart's natal list (the planets, the nodes, Lilith, Chiron and the asteroids when shown), not the angles or the house
cusps. A row gives the star's longitude and latitude, its V magnitude, the class, the body and the signed difference (the body's longitude minus the star's,
positive when the body is ahead of the star in the order of the signs); whether the body is applying or separating is not computed. The block needs no birth
place, and with the place withheld it is the same block.

```yaml
# example-fixed-stars: western / fixed-stars.yaml
# A pack that looks at two stars of its own choosing, with one orb for every class.
source: "Example only."
star_orbs:
  - { id: one-orb, default: true, names: { en: "Five degrees" }, orbs: { 1: 5, 2: 5, 3: 5 }, source: "Example only." }
stars:
  - { id: regulus, lib: "Regulus,alLeo", v: 1.4, class: 1, names: { en: "Regulus" } }
  - { id: spica, lib: "Spica,alVir", v: 0.97, class: 1, names: { en: "Spica" } }
star_sets:
  - { id: mine, default: true, names: { en: "My two stars" }, stars: [regulus, spica], source: "Example only." }
```

## Western chart: timing (rulerships and year lengths)

The same built-in pack `western-astrology` gains two more files for the Western timing view (SPEC sections 12.8 and 12.11, MM.4a): `rulerships.yaml` and
`year-lengths.yaml`. The view is computed only when the person asks for it (it is never saved, copied or sent anywhere), and it is **off until the person turns it
on** in Settings > Charts. The pack's version stays 1.0.0. The two tables are read only by that view: they are not part of the hash of the old data and not part
of the Western chart's cache key, so a Western chart is byte for byte what it was. A pack may give either file or both; a file it leaves out keeps the built-in
rows, and a file it gives replaces the built-in rows of that table whole. Names only: nothing here says what a ruler or a year length means, and every row should
carry a `source` note (one line, 600 characters at most) that says where it comes from.

| File | Top key | Entry |
|---|---|---|
| `rulerships.yaml` | `rulerships` | `{ id, default?, names, source, rulers }`: `rulers` maps **each of the twelve sign ids** (`aries`, `taurus`, `gemini`, `cancer`, `leo`, `virgo`, `libra`, `scorpio`, `sagittarius`, `capricorn`, `aquarius`, `pisces`), and no other key, to a planet id of the pack's `bodies.yaml` (`sun` to `pluto`: a pack cannot add a body). The person picks one set for the annual profection (`profection_rulers`); the set marked `default: true` is used otherwise. The built-in sets are `traditional` (the default) and `modern`, which gives Uranus, Neptune and Pluto the signs of Saturn, Jupiter and Mars |
| `year-lengths.yaml` | `year_lengths` | `{ id, default?, names, days, source }`: `days` is a number from 300 to 400, the days of the ephemeris that one year of life stands for in a secondary progression and in the Naibod solar arc. The person picks one row (`progression_year_length`); the row marked `default: true` is used otherwise. The built-in rows are `tropical` (365.2422, the default) and `julian` (365.25) and no others |

An `id` is a plain id (`a` to `z`, digits, `-` and `_`, starting with a letter, at most 32 characters); ids are unique within a table; at most one row of a table is the
default (when none is marked, the first row is used, as for the orb presets); at most 64 rows per table. A name is one plain line (no line break, no control character,
no `|`). Limits: the built-in year length of 365.2422 days equals the constant the progression code uses (a test holds the two equal), and a heliocentric return is not
offered, whatever a pack says.

```yaml
# example-pack: western-timing / rulerships.yaml
# A pack that offers one rulership set, the traditional assignments under its own name; it replaces the two built-in sets.
rulerships:
  - id: my-rulers
    default: true
    names: { en: "My rulers" }
    source: "Example only."
    rulers: { aries: mars, taurus: venus, gemini: mercury, cancer: moon, leo: sun, virgo: mercury, libra: venus, scorpio: mars, sagittarius: jupiter, capricorn: saturn, aquarius: saturn, pisces: jupiter }
```

```yaml
# example-pack: western-timing / year-lengths.yaml
# A pack that gives its own two year lengths; they replace the two built-in rows.
year_lengths:
  - { id: tropical, default: true, days: 365.2422, names: { en: "Tropical year" }, source: "Example only." }
  - { id: calendar, days: 365, names: { en: "Calendar year" }, source: "Example only." }
```

```yaml
# example-pack: western-timing / method.yaml
schema: seshatlas/method/v1
id: my-western-timing
version: 1.0.0
name: { en: "My Western timing tables" }
license: { spdx: "CC0-1.0" }
adapter: western-astrology
input_kind: chart
data:
  - ./rulerships.yaml
  - ./year-lengths.yaml
```

## Checking a pack

`seshatctl pack validate <folder>` (or installing it in Settings) reads the files. It **refuses** a pack with: an unknown key in a rule or convention, a label
outside `庙 旺 得 利 平 不 陷`, a list of the wrong length, a branch, stem or 干支 that does not exist, a `shift` outside −11 to 11, two rules for one star, rules
that start from each other in a circle, a school naming a table the pack lacks, a reserved key (`__proto__`, `constructor`, `prototype`), more than 60
tables or 200 rules, or more than 200,000 values. A Mesoamerican pack is also refused for a missing file, a list that is not 20 signs, 19 periods
(eighteen of 20 days and one of 5) or 9 lords, a repeated key or spelling, a name that is not one plain line of at most 40 characters, a correlation
`jdn` outside 300000 to 1000000, an Aztec anchor on a sign the Nahuatl list lacks, a year-bearer offset outside 0 to 2, and a school that leaves out or
misnames any of its six references. It only **warns** (`METHOD_DATA_UNKNOWN_STAR`) about a star name the built-in lists do not know; such a star
is added to the chart as you wrote it.

A Hebrew pack is refused for a missing file, a month table that lacks one of the fourteen keys or lists the months of a year in another order, an Omer
`first` that is not 16 Nisan, a list of sefirot that is not seven, a table of pairings that is not seven rows of seven or whose cell is not
`<inner>-she-be-<outer>`, an `angels.yaml` that is not 72 rows with row `n` at position `n`, a root that is not three Hebrew letters, a Latin spelling that
is not one plain word, a repeated key, a convention outside its two choices, and a school that names a table the pack lacks.

A Human Design pack is refused for a missing file, a wheel `order` that is not a permutation of 1 to 64 or a `start` outside 0 to 360, centres that do not hold each
gate exactly once, a channel that is not `a-b` with `a < b`, that repeats, or that joins two gates of one centre, a rule table without a `kind` or whose last rule is not
`when: {}`, a rule `id` that is not a plain id, a condition the code does not know, a rule that names a centre the pack lacks, a `type:` test in a type table (or one that
names an id no type table gives), a profile that is not `n/m` with n and m from 1 to 6, a repeated profile, a table of more than 64 rules, a name or note that is not one
plain line, a reserved key, and a school that names a table the pack lacks (or names a table of the wrong kind). The loader checks every table when the pack is installed.

A Vedic pack is refused for a missing file or table, an id that is not a plain id, a
dignity row with an unknown graha or name, a `sign` outside 1 to 12 or a range outside 0 to 30 degrees (`from` below `to`), a dasha ring whose years do not total
`total_years`, a `first_nakshatra_lord` that is not in the ring, a karana table whose fixed `at` is outside 1 to 60 or repeated, a day-part number outside 1 to 8, a
choghadiya opener outside 0 to 6, a weekday list that is not seven long, a `days` outside 300 to 400 or a second default year length, a convention outside its choices, a
name or note that is not one plain line, a reserved key, more than 60 tables or 200,000 values, and a school that names a table the pack lacks. The loader checks every
table when the pack is installed.

A Feng Shui pack is refused for a missing file or table, an id that is not a plain id, a reserved key, more than 60 tables or 200,000 values, a mountain whose palace
the pack lacks, spans that overlap or leave a gap, a mansion row that is not a permutation of the eight compass points, a Kua number twice, a school that names a table the
pack lacks, a `year_boundary` outside its two choices, and a name or note that is not one plain line. The loader checks every table when the pack is installed.

A numerology pack is refused for a missing file or table (`numbers.yaml` has four), an id that is not a plain id (a letter key in upper case is one), a reserved key, more than 60
tables or 200,000 values, a letter table whose `values` are not exactly the 26 letters `a` to `z` with whole numbers inside its `range`, a `range` outside 1 to 9 or with `min` above
`max`, a `vowels` list that is empty, repeats a letter or holds `w`, `y` or a character that is not a letter, a master number or a debt number outside 10 to 99 (or repeated), a
debt `from` that names a number the payload lacks, a scope the code does not know, `pinnacles` whose `count` is not 4, a bridge pair that joins a number to itself or names one the
payload lacks, a school that names a letter table, a set of master numbers or a set of bridge pairs the pack lacks, a `y_rule`, `life_path_method` or `debt_scope` outside its
choices (or a `debt_scope` that the table `karmic-debt` does not list), and a name or note that is not one plain line. A gematria pack is refused for a missing file or table, a letter
table that is not the 22 Hebrew letters in the order of the block with different ids (or that writes a final form on a letter other than kaf, mem, nun, pe and tsadi), a cipher whose
`kind` is not `values` or `substitute`, a values cipher that has a value that is not a whole number from 0 to 99,999, a values cipher that a school lists and that lacks a letter id, holds another key or gives a final
value to a letter that has no final form, a substitution that a school lists and whose `pairs` do not replace each of the 22 letter ids by one of them, a substitution whose `then` is not a `values` cipher of the same file
(so a substitution that leads back to itself, or to another substitution, is refused), a school that names a letter table or a cipher the pack lacks, a reserved key, more than 60
tables or 200,000 values, and a name or note that is not one plain line. The loader checks every table when the pack is installed. A pack here cannot add a rule of arithmetic: the
reduction, the sums, the scopes, the folding of a final form and the substitution are code.

A KP pack is refused for a missing file or table, an id that is not a plain id, a reserved key, more than 60 tables or 200,000 values, a ring of more than 20 lords or whose years do
not total `total_years`, a `first_star_lord` that is not in the ring, a sign `lord` that is not in the ring, a list of signs that is not twelve different ones or a `count` that is not
27 with 27 different nakshatras, a table whose `unit` is not `arcsecond` or whose `total` is not 1296000, a `row` that is not its place in the list (from 1), a `row` list that is not
contiguous from 0 to `total`, a `nak` outside 1 to 27, a `nak` that is not the nakshatra of the row's `from` (or a row that runs into the next one), a `sub` that is not in the ring, a
row that crosses a sign, a `whole` that does not hold its row, a school that names a table the pack lacks, and a name or note that is not one plain line. The loader checks every
table when the pack is installed. A pack here cannot add a rule of arithmetic: the division into sub-sub parts, the position in thirds of an arcsecond and the ownership of a
boundary are code.

A Western pack's block files are refused for a lot operand that is not a body of the pack or a lot listed earlier, a lot given the id of a body, a lot set that
names a lot the pack lacks (or two defaults), a sect rule the code cannot decide, a pattern edge that names an aspect the pack lacks or joins a slot it does not
have, a pattern that hides one that is not smaller (so no two patterns hide each other in a circle), more than 5 slots, a cluster that is not `by: sign`, a
`parallels` orb outside 0 to 30 degrees or a body it lacks, a table of more than 64 rows, a name or note that is not one plain line, a reserved key and an id that is
not a plain id. The loader checks every table when the pack is installed; a chart reads a block's table only while its switch is on.

A Western pack's `fixed-stars.yaml` is refused for a `lib` that does not fit the pattern above, a V magnitude outside -5 to 25 or a class that is not a whole number
from 1 to 9, a repeated id or library name, more than 64 star rows in all, an orb outside 0 to 30 degrees or a class key that is not 1 to 9, an orb row that gives no
orb for the class of a star, a star set that names a star the pack lacks (or an empty set, or a star twice), a second default row or set, a table of more than 64 rows, a name
or note that is not one plain line, a reserved key and an id that is not a plain id. An `OPTION_INVALID` (not a pack error) follows a `star_set` the pack does not hold.

The same Western pack is also refused, for the timing files, for a rulership set that lacks one of the twelve signs or has a thirteenth key, a ruler that is not
a planet (`sun` to `pluto`) of the pack's own bodies, a `days` that is not a finite number from 300 to 400, a second default, a repeated id, a table of more than 64
rows, an id that is not a plain id, a name or note that is not one plain line, and a reserved key. The loader checks both tables when the pack is installed; the
timing view reads them only when it is asked for.

A Vedic pack's block files are refused for a divisional rule whose parts are outside 1 to 60, whose step is outside 1 to 11 or whose sign is outside 1 to 12; a class map that lacks a class of its
`by` or holds another; ranges that do not run in increasing order from 0 to 30; both starts or neither; a key outside the vocabulary (a key that refers to another rule is one); a `by: sign` list that is not
twelve long; a set that names a division without a name or a rule in the default table; a table that is not the default and covers a division the default lacks; a file with no default set or table, or two of
either; an Ashtakavarga row sum that differs from `totals`, a house outside 1 to 12 or listed twice, a row repeated or missing, a `base` that does not exist or itself names a base, and a `default` that names a table
the file lacks; a placement rule of a kind the code does not know, a reference or graha it does not know, an `arcs` entry other than the nodes, a set that names a rule the pack lacks; a table of more than 60
entries, a name or note that is not one plain line (a `source` of more than 600 characters or a `cite` of more than 80), a reserved key and an id that is not a plain id. The loader checks all three files when
the pack is installed. An `OPTION_INVALID` (not a pack error) follows a `varga_set`, `varga_rules`, `ashtakavarga_table` or `rule_set` that the active pack does not hold.

What it cannot check: whether a table is right. The `source` note is for that; say where a table comes from.

## What is not offered

No 中州 地盘/人盘 charts, no 三合派 or 飞星派 tables (they differ from the common method in how a chart is read, not placed, and no table was found that could be
cited), no 大限 direction option (the 阳男阴女 rule is the library's), no 闰月 mode that moves the whole month to the next (the library offers the 15th-day split
and the same-month rule), no 命主/身主 variants.
