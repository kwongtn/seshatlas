# ADR-0048: M6 web charts (entity charts, chart settings, planet table, composer variables)

Status: accepted, 2026-11-05. Implements SPEC §12.4-12.6, §10.3 and §10.5 in the web app, on top of the server of
[ADR-0047](0047-m6-server-charts.md) and the core providers of [ADR-0046](0046-m6-chart-providers.md). Flows and tests:
[m6-web-status](../handoffs/m6-web-status.md). The UI shows calculations and says so (P1, P2); it writes no interpretation text.

## Decisions

1. **One section, three tabs.** `Birth charts` (`lib/charts/EntityCharts.svelte`) sits below "Derived charts" on the entity page, with the
   ARIA tabs 紫微斗数 / 八字 / Western natal. "Derived charts" (`SkyPanel`) now receives only `lunar` and `moon`; the three chart snapshots
   in `derived_charts` are not dumped there as raw text.
2. **States, not errors.** The gate is `chart_states` from `GET /api/entities/:id`; a chart that is `not_computable` shows its reason in
   plain words (`charts.reason`) with links to the exact field (`/entities/:id/edit#birth`, the edit page, or `/settings#charts`). The data
   comes from `GET /api/entities/:id/charts?as_of=` and is fetched only when at least one chart is `ok` and the entity is not in the trash.
   A tab whose chart is not shown is labelled "(not shown)"; the section opens on the first chart that can be had.
3. **Tables are the source of truth.** The 十二宫 are a table (the default); the 4x4 grid is a second view of the same text, in DOM order
   from the 命宫 with CSS grid placement, one tab stop and arrow keys that follow the geometry (`neighbour()`); the choice is kept in
   `localStorage` (`seshatlas.charts.ziwei.view`, in try/catch). The five periods (大限, 小限, 流年, 流月, 流日) are rows of **one** table with row
   headers, not five tables. Star, palace and stem-branch names are the payload's (`lang` attribute = `payload.options.language`); labels follow
   the interface. Every table lives in `ScrollRegion` (keyboard-reachable only while it overflows).
4. **Footer.** `sky.footer` filled with `provider_id` and `provider_version` from the answer, in the interface language (the server's
   Markdown ends with the English line; the on-screen one is the same sentence translated).
5. **Copy is a gated, unrecorded export.** Rules in `charts/copy.ts`: consent must allow exports (`export_allowed`), and for a person whose
   `redaction_min` is not `none` the owner's setting "Keep full birth dates and times" must be on (SPEC §10.5: birth data only leaves with `none` or
   `keep_birth_data`). Allowed: a confirm dialog says the text holds birth data, leaves through the clipboard, and **is not recorded**. Reason:
   the server has no route that records an entity-chart copy (a bundle export records through `POST /api/readings/:id/exports`; the per-entity zip
   through the audit log). A new route plus an entry in "What left the system" is the clean fix (deferred, flagged). The copied text is the
   server's `rendered_text[lang]`; `auto` follows the interface language, and an explicit select offers zh-CN, zh-TW, en. If the browser refuses
   the clipboard the text is shown in a read-only box.
6. **Settings.** `lib/settings/ChartsSection.svelte` starts from `resolveChartSettings(settings.charts)` (core), marks each default in the
   option label and gives one sentence per option; it saves the whole group with `PATCH /api/settings/charts` and then reloads the settings
   document, because `PUT /api/settings` carries `charts` and a stale copy would undo the change on the next section save. `late_zi_next_day` is not
   duplicated: the section links to Calendar and sky. Orbs are validated 0-30 at the field before anything is sent.
7. **Reading page.** `SkyPanel` shows the western transit table (`PositionsTable`) when the context holds a valid `western-astrology`
   snapshot; an empty one says so in one sentence; an invalid payload falls back to the stored text as before.
8. **Composer.** The variables list (`Composer.svelte`) describes the 15 chart variables (`composer.varDesc.*`), adds "(needs the querent's birth
   data)", and prints `reason` of a missing one in plain words (`composer.varReason`). The pool needed no change: `context.ziwei` is data.
9. **Strings.** New lazy area `charts` (`en`, `zh-CN`; `zh-TW` generated), loaded by the `/entities`, `/settings` and reading routes;
   composer strings are in the eager `llm` area. Wording overrides added for zh-TW: 迴歸 -> 回歸, 過運 -> 行運. `corepack pnpm i18n:zh-tw --check` is
   now a step of `corepack pnpm check` (after Biome, before the typecheck). The MCP strings for `get_astro_context`, `get_entity_chart` and
   the `context_read` / `entities_read_sensitive` permission texts name the new content.

## Update 2026-11-05: phone layout

Found in a real browser at 390 px. Below 40rem the palaces, the periods, the 八字 pillars and the luck cycles are one block per row
(`charts/StackedRows.svelte`, a heading and labelled lines) next to the wide table, and CSS shows one of them (`.calc-wide` / `.calc-stack` in
`styles/base.css`); the grid and its switch are wide-screen only, the blocks are the fallback. The table stays the source of truth on wide screens.
The tab strip wraps instead of scrolling (all tab strips), a typed as-of date is asked for after a 400 ms pause (or on blur or Enter), and
"Options used" names the options as the Charts settings do. Today and the grid switch are 44 px high with a coarse pointer.

## Shortcuts and risks

- The chart request is not cancelled by the browser's cache: the server's ETag makes a repeat cheap, nothing else is cached client-side.
- The `en` rendering of a ziwei chart is the zh-CN payload under English headings (ADR-0046); the tables show the payload's names only.
- The web bundle does not import any chart library; payload types are type-only imports and the shapes are checked at run time.
- Not built: houses and nodes (core), hourly as-of, a record of the chart copy, touch-friendly drag in the grid (there is none).
