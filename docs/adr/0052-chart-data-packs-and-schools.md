# ADR-0052: Chart-data packs and schools for 紫微斗数 and 八字

Status: accepted, 2026-11-06. Owner decisions (2026-11-05): "For 辅星, 杂曜 and 亮度 tables, allow yaml-based modifications / replacement too, just like the
rest of the project" and "Implement the famous conventional ones and allow user to choose. Make it open too so users can just swap in something they need".
Builds on ADR-0045 (several method packs per adapter, the person picks), ADR-0046 (chart providers) and ADR-0042 (L3/L4 hostile-input rules). These are
calculations: nothing here draws, casts or interprets (P1, P2). Guide for authors: `docs/CHART-DATA-PACKS.md`. API for the server and web streams:
`docs/handoffs/m61-ziwei-bazi-status.md`.

## Decisions

1. **A chart-data pack is a method pack** with `adapter: ziwei` or `bazi`, `input_kind: chart` (both already allowed by the method schema) and `data:` files.
   Nothing in SPEC changes. Selection, coexistence and recording follow ADR-0045; the snapshot records `id@version` (`opts.chart_pack`) and a 16-hex content
   hash of the data files (`hash`, keys sorted, so formatting and key order do not matter).
2. **Files.** 紫微: `brightness.yaml` (亮度: star -> 12 labels, 子 first, `庙 旺 得 利 平 不 陷` or `~`), `auxiliary-stars.yaml` (辅星) and `minor-stars.yaml`
   (杂曜) as **declarative placement rules**, `transformations.yaml` (四化 by stem) and `schools.yaml`. 八字: `ten-gods.yaml`, `hidden-stems.yaml`, `nayin.yaml`,
   `twelve-stages.yaml`, `schools.yaml`. Files are told apart by name, in any folder. A pack may ship any subset.
   **Deviation:** the brief listed the 四化 tables under both `auxiliary-stars.yaml` and `transformations.yaml`; they are in `transformations.yaml` only.
   **Naming:** the brief says 天空 for a 辅星; the 辅星 is iztro's 地空 (an unrelated 杂曜 is called 天空), so the pack uses 地空. 天马 is in the 辅星 set because
   iztro places it there.
3. **Placement rules** (`{ star, start, step?, direction?, shift?, year_of?, type? }`) express every 辅星 and 杂曜 rule of iztro 2.6.4 (52 stars) with a
   start (a branch, `soul`, `body`, another star, or a table indexed by a source), a step counted off a source (all counted from zero: `lunar_month`,
   `day_count`, `hour`, `year_stem`, `year_branch`, `year_ganzhi`), a direction and a shift. No expression language, no code in a pack. `year_of` exists because iztro
   reads two different years: `year_divide` for the 辅星 and 红鸾/天喜, `horoscope_divide` for the other 杂曜; without it the built-in set would not be the identity
   when the two options differ.
4. **Merge semantics.** The provider computes with iztro (lunar-typescript for 八字), then applies the school:
   - 亮度 and 四化 tables go to iztro as its own per-chart `config.brightness` / `config.mutagens` (so the periods' 四化 follow). A star or stem the table lacks keeps iztro's.
   - A placement rule **replaces** that star's place and only that star's. A star the chart lacks is **added** (unknown names are only warned about). Rules are
     resolved in dependency order across both files, so 擎羊 follows a moved 禄存, and 三台 follows a moved 左辅 if the pack lists both; a star the pack does not list
     stays where iztro put it even if its anchor moved. A moved star takes its 亮度 (the school's row, else iztro's for the new palace) and its 四化 (by the birth year stem)
     from the new place. The rules read the chart in zh-CN and only rename the stars to the payload language (zh-TW and en), so a pack is language-independent.
   - 八字: the 十神 names map the library's names (everywhere: pillars, hidden stems, cycles, 流年); a 藏干 row replaces the library's for that branch and the 十神 and
     五行 counts follow; 纳音 and 十二长生 are listed only with `show_nayin` / `show_twelve_stages`, from the pack's table or else the library's rule.
5. **Schools** (`schools.yaml`: `default` and `schools`) combine a table or set per kind and preset conventions. Precedence: a value in `ProviderOptions` > the school's
   convention > the built-in default. A school id the pack lacks is `ChartError` `SCHOOL_UNKNOWN`; invalid data is `CHART_DATA_INVALID`; a school with no references applies nothing.
6. **Cache key and payload.** Without `chart_data` the key and the payload are byte-identical to M6 (the new bazi options are written only when not default). With a pack
   they carry `{ pack, hash, school }` (key) and `chart_data: { pack, hash, school, <table ids>, changes }` (payload, `changes` = stars placed elsewhere or added, in 地支).
   Provider `version` stays `1`: nothing a no-pack call returns changed.
7. **Loader (L3/L4).** `checkMethod` refuses a `ziwei`/`bazi` pack whose files break the rules (`SCHEMA`): reserved keys, more than 200,000 values, more than 60 tables
   per file or 200 rules per set, ids and names that are not plain short text (no control, bidi or separator characters), labels outside the seven, lists of the wrong
   length, branches/stems/干支 that do not exist, `shift` outside -11..11, duplicate rules for one star, circles of rules, a school naming a table the pack lacks.
   It warns (`METHOD_DATA_UNKNOWN_STAR`) about star names the lists do not know. At most 40 lines of problems per pack.
8. **Built-in packs** `ziwei-default` and `bazi-default` are generated by `scripts/generate-chart-packs` from iztro's and lunar-typescript's own functions and tables, so applying
   them changes nothing (tests: 132 charts, 2,880 charts in a scratch run, edge dates; and each of the 52 rules is moved by one palace to prove it is live).

## Conventions and where they come from

| Convention | Option (default) | Source | Hand-checked example |
|---|---|---|---|
| 紫微 year boundary | `year_divide` / `horoscope_divide`: `normal` (正月初一) \| `exact` (立春) | iztro `yearDivide`, `horoscopeDivide` | 1984-02-03 is 甲子 (正月初一 was 2 Feb) and 癸亥 by 立春 (4 Feb 23:18): 甲 化禄 廉贞, 癸 化禄 破军 |
| 紫微 子时 | `late_zi_next_day` (true): 23:00-23:59 is the next day \| false: the same day (早晚子时) | iztro `dayDivide` | 2000-08-16 23:30: 农历十八 vs 十七; 三台 卯 vs 寅 |
| 紫微 闰月 | `fix_leap` (true): after the 15th counts as the next month \| false: the same month | iztro `fixLeap` | 2023-04-10 (闰二月二十): 左辅 午 vs 巳. "按下月" for the whole month is **not offered** (iztro has only these two) |
| 紫微 algorithm | `algorithm`: `default` \| `zhongzhou` | iztro `algorithm` (some 杂曜, 命主, 十二神 differ) | school `zhongzhou` equals the option; 龙德 appears |
| 紫微 age rule | `age_divide`: `normal` \| `birthday` | iztro `ageDivide` | (ADR-0046) |
| 紫微 true solar time | `true_solar_time` (false), needs longitude | ADR-0046 | unchanged |
| 紫微 四化 / 亮度 | tables in the pack | iztro defaults; others by pack | `docs/CHART-DATA-PACKS.md` examples |
| 八字 子时 | `late_zi_next_day` (false) | lunar-typescript `EightChar` sect 1 (next day) / sect 2 | 1999-12-31 23:30: 丁巳 vs 戊午, hour 壬子 both |
| 八字 节 boundary | `jie_boundary`: `exact` \| `day` | `getYearInGanZhiExact`/`getMonthInGanZhiExact` vs `getYearInGanZhiByLiChun`/`getMonthInGanZhi` | 1984-02-04 10:00 (立春 23:18): 癸亥 乙丑 vs 甲子 丙寅 |
| 八字 起运 | `yun_method`: `three_days` (to the 时辰) \| `minute` | lunar-typescript `Yun` sect 1 / 2 | man 1990-05-05 12:00, 立夏 02:35 next day: 0y 2m 10d vs 0y 2m 12d 22h; woman, back to 清明 09:12: 10y 0m 10d vs 10y 0m 14d 0h (arithmetic in the test) |
| 八字 true solar time | `bazi_true_solar_time` (false; a school's key is `true_solar_time`), needs longitude | ADR-0046 helper | shifts the clock of the 日柱 and 时柱 only; the 节 stay absolute instants |
| 八字 十神 names | `ten-gods.yaml` | library; `classic` table 七杀 = 偏官, 偏印 = 枭神 (子平 tradition) | 偏印 shown as 枭神 |
| 八字 藏干, 纳音, 十二长生 | tables | the library's; the 十二长生 rule is 阳顺阴逆 against the 日主 | 己卯 丙子 戊午 戊午: 城头土 涧下水 天上火 天上火; 沐浴 胎 帝旺 帝旺 |

Schools shipped: ziwei `default`, `zhongzhou`, `lichun-boundary`, `zi-same-day`; bazi `default`, `late-zi-next-day`, `precise-yun`, `day-boundary`, `classic-names`, `with-nayin`.
Schools are presets of the options above plus tables; they are not claims about who teaches what beyond what the table says.

## Shortcuts and what was not done

- **No 三合派 or 飞星派 school.** iztro has no such option and no table was found that could be cited; the difference from the common method is mainly in how a chart is read,
  not in where stars are placed. `source` notes on every shipped table say where it comes from. The pack format lets anyone add one.
- **Other 四化 / 亮度 variants are not shipped.** iztro documents that schools differ in a few stems and rows but does not list them; nothing was invented. The guide's examples are
  labelled as examples.
- No 大限 direction option (iztro's 阳男阴女 rule only), no 命主/身主 variants, no 中州 地盘/人盘, no 闰月 "next month" mode.
- Brightness labels are limited to the seven iztro knows (the label is passed to iztro and translated by it).
- 八字 `jie_boundary: day` changes the year and month pillars and the 流年; the 大运 **direction and start** still come from the library's exact 立春 year (they differ only for a birth on
  the 立春 day itself, before the moment).
- iztro's English star names are a free translation; a pack's star names are zh-CN, and an added star keeps its name in every language.
- Verified independently: the 14 辅星 positions (a textbook oracle written out in `ziwei-data.test.ts`, independent of iztro and of the pack, agrees on 132 charts; this closes the
  ADR-0046 gap for the 辅星), and that every one of the 52 built-in rules is read by the engine (each moved by one palace moves exactly its star). Not verified independently: the 杂曜
  positions, the 亮度 values (iztro's; I compared only the 紫微 row with the printed rule as I remember it, 子平 丑庙 寅旺 卯旺 辰得 巳旺 午庙 未庙 申旺 酉旺 戌得 亥旺, and no printed
  edition was open), and the 纳音 table beyond the three pillars in the table above.

## Consequences

- `ProviderOptions` gains `chart_pack`, `school`, `yun_method`, `jie_boundary`, `show_nayin`, `show_twelve_stages` (`bazi_true_solar_time` is not `true_solar_time` because the server sends that option to every chart as a 紫微 setting; `chart_data` already existed for the western pack and is shared:
  the raw `LoadedMethod.data`). `ChartErrorCode` gains `SCHOOL_UNKNOWN`. `PackIssueCode` gains the warning `METHOD_DATA_UNKNOWN_STAR`.
- The ziwei payload gets one more iztro call when a rule set is active (a zh-CN twin to read star names), and a second when `year_divide` differs from `horoscope_divide`.
- `scripts` gains `generate:chart-packs` and depends on `iztro` and `lunar-typescript` (both already dependencies of core).
