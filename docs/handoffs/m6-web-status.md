# M6 stream W6: web charts (status)

Done 2026-11-05. Design and decisions: [ADR-0048](../adr/0048-m6-web-charts.md). Server API it uses: [m6-server-status](m6-server-status.md).

## Flows

- **Entity page, Birth charts** (`apps/web/src/lib/charts/`): tabs 紫微斗数 / 八字 / Western natal; "Read as of" date (1900-2100) and **Today**;
  table or palace-grid view of the 十二宫; periods table; 八字 pillars, day master, element counts, 大运 (current marked) and 流年; western planets,
  aspects, transits and the "houses and lunar nodes are not calculated" note; a footer per block; **Copy as Markdown** (language select, confirm
  dialog, consent gate, manual-copy fallback). A chart that cannot be shown gets its reason and a link to the field.
- **Settings, Charts** (`lib/settings/ChartsSection.svelte`, `#charts`): all ziwei options, chart language, western orbs; PATCH; a link to the
  late-子 switch in Calendar and sky.
- **Reading page**: "Calendar and sky" shows the western transit table.
- **Composer**: chart variables described, "(needs the querent's birth data)", missing ones say why.
- **Strings**: `i18n/{en,zh-CN}/charts.ts` (lazy area `charts`), composer keys in `llm.ts`, MCP texts in `mcp.ts`; zh-TW regenerated for all areas;
  `i18n:zh-tw --check` is in `corepack pnpm check`.

## Tests

`lib/charts/EntityCharts.svelte.test.ts` (real core payloads; ok state, every reason, as-of, table and grid, bazi, western, copy, its gates, the record call and the fail-closed paths,
en / zh-CN / zh-TW, axe), `charts/payload.test.ts`, `lib/settings/ChartsSection.svelte.test.ts` (defaults, round trip, validation, zh-CN),
`lib/context/SkyPanel.western.svelte.test.ts`, a case in `routes/readings/[id]/export/composer.test.ts`, one in `entities/EntityDetail.svelte.test.ts`.
No Playwright spec written (a later agent does).

## For the owner / another stream

- **Copy is recorded** ([ADR-0050](../adr/0050-chart-copy-record.md)). Copy calls `POST /api/entities/:id/charts/copy`, copies the text it returns and the copy appears under "What has left the system"; if the record cannot be written nothing is copied (fail closed, plain message). The confirm dialog says what the record holds (when, which chart, as-of date, language, profile; not the text). Strings: `charts.copy.confirmBody|refused|recordFailed`, `entities.left.chartCopy` (en, zh-CN to review, zh-TW regenerated).
- **Wording to review (zh-CN, then zh-TW):** all of `charts.*`; the school/option sentences in `charts.set.*` (算法流派, 闰月处理, 年龄分界) are
  my plain-language summaries and need a native check; 行运 / 过运 and 回归黄道 in zh-TW; the tab label "(not shown)" / "（暂无）".
- **Footer language:** the on-screen footer is translated (`sky.footer`); the server's Markdown carries the English sentence in every language.
- The five periods are one table with row headers, not five tables. The grid is a second view of the same text, not a second source.
- `gender_unsupported` / `longitude_missing` / `orb_invalid` link to Settings; `date_out_of_range` to the birth field.
- `corepack pnpm i18n:zh-tw` was re-run for every area (other agents' strings included); the generated zh-TW files and
  `packages/core/src/i18n/hant-table.generated.ts` changed accordingly.
