# M6 stream S6: server charts (status and API for W6)

Design and decisions: [ADR-0047](../adr/0047-m6-server-charts.md). Core API it consumes: [m6-core-status](m6-core-status.md). These are calculations
(P1, P2): the app writes tables and the fixed footer `Computed by <id> v1. This is a calculation, not an interpretation.`, nothing else.
Birth data and charts are sensitive. Types are in `@seshatlas/core` (`api/views/context.ts`, `domain/settings.ts`); the routes are in
`api/routes.ts`, so the typed client has them.

## Routes

| Route | Body / query | Response |
|---|---|---|
| `GET /api/entities/:id` | unchanged | `derived_charts` now holds `lunar`, `moon`, then `ziwei`, `bazi`, `western-astrology` (as of **today** in the owner's zone) for the ones that can be computed; **new** `chart_states: ChartState[]` (always 3 entries, in that order) |
| `POST /api/entities/:id/charts/recompute` | none | `{ derived_charts, chart_states }` (everything recomputed, new snapshot ids) |
| `GET /api/entities/:id/charts?as_of=YYYY-MM-DD` | `as_of` optional, 1900-01-01..2100-12-31, a real date, else `422 VALIDATION_FAILED` | `EntityCharts` below. `ETag` + `Cache-Control: private, no-cache`; send `If-None-Match` to get a bodyless `304` |
| `POST /api/entities/:id/charts/copy` | `{ provider_id, language: 'zh-CN'\|'zh-TW'\|'en', as_of? }` | `201 { export_record, content }`. A copy is an export ([ADR-0050](../adr/0050-chart-copy-record.md)): consent + `chartsMayLeave` gate (`409 CONSENT_REQUIRED`, findings `CONSENT_REQUIRED` / `CHARTS_WITHHELD`), writes an ExportRecord (`destination: clipboard`, `chart_ref`) and AuditEvent `entity.chart_copy` in one transaction, never the text; not computable is `422 CHART_NOT_COMPUTABLE`. `GET .../charts` records nothing |
| `GET /api/settings/charts` | | `ChartSettings` (every default applied) |
| `PATCH /api/settings/charts` | `ChartSettingsInput` (only the keys sent change) | `ChartSettings` |
| `PUT /api/settings` | whole document; may carry `charts` (optional) | unchanged; `charts` is returned as stored (absent until the person changes it) |

```ts
interface ChartState {                    // one per provider, on the entity page and in /charts
  provider_id: 'ziwei' | 'bazi' | 'western-astrology';
  status: 'ok' | 'not_computable';
  code: string | null;                    // ChartError.code of the core, e.g. 'GENDER_REQUIRED'
  reason: 'birth_missing' | 'birth_time_unknown' | 'gender_missing' | 'gender_unsupported'
        | 'longitude_missing' | 'date_out_of_range' | 'orb_invalid' | null;
  message: string | null;                 // fixed English sentence, no user text
  approximate_time: boolean;              // time_known 'approximate': show the caveat (the render has it too)
}
interface EntityCharts {
  entity_id: string;
  as_of: string;                          // 'YYYY-MM-DD' used (the query's, else today in tz)
  as_of_at: string;                       // RFC 3339: noon of that date in tz
  tz: string;                             // the owner's zone
  charts: (ChartState & {
    provider_version: string | null; input_hash: string | null;
    payload: object | null;               // the calculation (ADR-0046 payload types), null when not computable
    rendered_text: { 'zh-CN': string; 'zh-TW': string; en: string } | null; // Markdown, each ends with the footer
  })[];                                   // always ziwei, bazi, western-astrology in this order
}
```

`ChartSettings` (and `ChartSettingsInput`, same keys all optional): `{ ziwei: { algorithm: 'default'|'zhongzhou', fix_leap: boolean,
true_solar_time: boolean, year_divide: 'normal'|'exact', horoscope_divide: 'normal'|'exact', age_divide: 'normal'|'birthday',
gender_other_as: 'female'|'male'|null, language: 'auto'|'zh-CN'|'zh-TW'|'en' }, western: { orbs: { conjunction, sextile, square, trine,
opposition: number 0..30 } } }`. Defaults: ADR-0046 (`fix_leap` true, `normal`, none, `auto`; orbs 8/5/7/8/8). `late_zi_next_day` stays a
top-level setting and applies to 八字 and 紫微. `gender_other_as` is read by 八字 and 紫微. `language: 'auto'` = zh-TW names for a
Traditional locale, else zh-CN (iztro's English names are a free translation; offer `en` as a deliberate choice, not the default).

## Behaviour W6 relies on

- A chart that cannot be had is a **state**, never an error: `birth_missing`, `birth_time_unknown` (`date_only` / `unknown`),
  `gender_missing`, `gender_unsupported` (`other` without `gender_other_as`), `longitude_missing` (`true_solar_time` with no birth place
  longitude). Say what to fill in; never offer a guess. `western-astrology` needs the birth time but no gender.
- `rendered_text` has `zh-CN`, `zh-TW` and `en`; the star/palace names inside a ziwei chart follow `payload.options.language`, not the locale.
  Show `payload.options` (the options used), the `approximate_time` caveat, and "houses and lunar nodes: not computed" (the render says it).
- A settings change makes cached charts stale by cache key; nothing to refresh by hand (recompute exists for the button).
- Prompt variables for the export screen: `{{ziwei.natal|decadal|yearly|monthly|daily|footer}}`, `{{bazi.pillars|dayMaster|elements|luck|yearly|footer}}`,
  `{{western.natal|transits|footer}}`, supplied for the **querent entity**, read at the reading's own date, in the bundle language. A variable
  left out is listed in the bundle preview `variables[]` as `{ name, missing: true, reason }`, `reason` = a `ChartReason`,
  `no_querent_entity` (self, anonymous, or the reading has no entity querent) or `redaction_profile` (the profile hides birth data).
  Built-in block `context.ziwei` (title en / zh-CN) references them; templates are the owner's.
- Bundle toggles are unchanged: `astro` shows the reading's `western-astrology` transit snapshot (when `SESHATLAS_PROVIDERS` includes it) and
  `charts` now also shows the querent's ziwei, bazi and western natal (+ transit-to-natal) renders, only with profile `none` or `keep_birth_data`.
- MCP: `get_astro_context` also returns the western sky (no setting needed); `get_entity_chart` takes `as_of` and `periods` and answers
  `UNAVAILABLE` under a profile that hides birth data. The web strings for those two tools (`apps/web/src/lib/i18n/*/mcp.ts`) still say "moon and
  calendar facts": update them.

## Done / deferred

Done: everything in ADR-0047 (entity charts, `chart_states`, as-of route with ETag, chart settings, `{{ziwei|bazi|western.*}}` variables with typed
reasons, `context.ziwei` block, reading `western-astrology` transits, MCP `get_astro_context`/`get_entity_chart`, mirror, purge) with tests in
`apps/server/src/context/charts*.test.ts`, `packages/core/src/providers/chart-variables.test.ts`, `packages/packs/packs.test.ts`.
Deferred: houses and nodes (core), chart payloads over MCP, hourly (流时) as-of from the route (it reads noon), a settings PATCH for anything but
`charts`.
Existing tests changed because the entity now has more snapshots: `entities.test.ts`, `privacy.test.ts` (purge count), `mirror/import.test.ts`,
`mirror/mirror.test.ts`, `mcp/tools.test.ts`.
