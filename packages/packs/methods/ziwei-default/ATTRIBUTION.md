# Attribution: Zi Wei Dou Shu chart-data pack

Pack `ziwei-default`, version 1.0.0, licence `MIT`. Data only: the adapter code is in `@seshatlas/core`. These are calculation tables;
nothing is drawn or interpreted by the app.

- `brightness.yaml`, `auxiliary-stars.yaml`, `minor-stars.yaml`, `transformations.yaml` are **generated** by
  `scripts/generate-chart-packs` (`corepack pnpm --filter @seshatlas/scripts generate:chart-packs`) from the results of
  [iztro](https://github.com/SylarLong/iztro) 2.6.4 (SylarLong, MIT; copyright "2023 All Contributors"): its 亮度 lookup, its 辅星 and
  杂曜 location functions, and its 四化 table. Applying them to a chart therefore changes nothing; `ziwei-data.test.ts` checks that on 130 charts.
- `schools.yaml` is hand-written. Its four schools are presets of iztro options (`algorithm`, `yearDivide`/`horoscopeDivide`,
  `dayDivide`); no school data other than iztro's own is included. 三合派 and 飞星派 are not shipped: their difference from the common
  method is in how a chart is read, not in how it is placed, and no table for them was found that could be cited.
- Not verified against a printed edition of 《紫微斗数全书》: the tables are as iztro implements them.
