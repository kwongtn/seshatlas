# Attribution: Bazi chart-data pack

Pack `bazi-default`, version 1.0.0, licence `MIT`. Data only: the adapter code is in `@seshatlas/core`. These are calculation tables;
nothing is interpreted by the app.

- `ten-gods.yaml` (`default`), `hidden-stems.yaml`, `nayin.yaml`, `twelve-stages.yaml` are **generated** by `scripts/generate-chart-packs`
  from [lunar-typescript](https://github.com/6tail/lunar-typescript) 1.8.6 (6tail, MIT). Applying them changes nothing; `bazi-data.test.ts`
  checks that.
- `ten-gods.yaml` table `classic` is hand-written: 七杀 is also called 偏官 and 偏印 is also called 枭神 in the 子平 tradition.
- `schools.yaml` is hand-written: presets of options the library exposes (`late_zi_next_day`, the 大运 start `sect`, the 节 boundary).
