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

## Checking a pack

`seshatctl pack validate <folder>` (or installing it in Settings) reads the files. It **refuses** a pack with: an unknown key in a rule or convention, a label
outside `庙 旺 得 利 平 不 陷`, a list of the wrong length, a branch, stem or 干支 that does not exist, a `shift` outside −11 to 11, two rules for one star, rules
that start from each other in a circle, a school naming a table the pack lacks, a reserved key (`__proto__`, `constructor`, `prototype`), more than 60
tables or 200 rules, or more than 200,000 values. It only **warns** (`METHOD_DATA_UNKNOWN_STAR`) about a star name the built-in lists do not know; such a star
is added to the chart as you wrote it.

What it cannot check: whether a table is right. The `source` note is for that; say where a table comes from.

## What is not offered

No 中州 地盘/人盘 charts, no 三合派 or 飞星派 tables (they differ from the common method in how a chart is read, not placed, and no table was found that could be
cited), no 大限 direction option (the 阳男阴女 rule is the library's), no 闰月 mode that moves the whole month to the next (the library offers the 15th-day split
and the same-month rule), no 命主/身主 variants.
