# ADR-0047: M6 server charts (entity charts, chart settings, prompt variables, MCP)

Status: accepted, 2026-11-05. Implements SPEC §12.4-12.6, §10.1, §10.3, §10.5, §11.3 and §13 on the server, on top of the core providers of
[ADR-0046](0046-m6-chart-providers.md). API for the web stream: [m6-server-status](../handoffs/m6-server-status.md). Nothing here draws, casts or
interprets (P1, P2): the app writes calculated tables and the fixed footer `Computed by <id> v1. This is a calculation, not an interpretation.`

## Decisions

1. **Entity snapshots.** `ensureEntitySnapshots` (`context/charts.ts`) replaces `ensureSnapshots` for `{type:'entity'}` everywhere (entity page,
   create/patch, recompute, bundle, mirror import). An entity holds `lunar` and `moon` of the birth instant (unchanged, while the time is known)
   followed by `ziwei`, `bazi` and `western-astrology` **read as of today** (noon of the date in the owner's zone), for the providers that can be
   computed. `chart_states` (new in `EntityDetail`, `POST .../charts/recompute`) always has the three providers: `ok` or `not_computable` with the
   core's `ChartError.code` and a lower-case `reason` (`birth_missing`, `birth_time_unknown`, `gender_missing`, `gender_unsupported`,
   `longitude_missing`, `date_out_of_range`). Applicability is asked first (`chartApplicability`), so a missing input never throws and is never
   guessed (ADR-0026: `date_only`/`unknown` births get nothing). `western-astrology` needs the birth time but not a gender. No migration: the
   existing `context_snapshots` table holds them; `SESHATLAS_PROVIDERS` is untouched (`lunar,moon` stays the default; `ziwei`/`bazi` stay refused there).
2. **Stale by cache key, one rule.** A snapshot is kept while `provider_version` and `input_hash` match (as before). Because the as-of date is in the
   key, the three chart snapshots are recomputed once per day when the entity is next read, and whenever the birth, the gender, `late_zi_next_day` or a
   chart setting changes. `lunar`/`moon` do not depend on the day. Consequence: the entity file of the mirror carries today's charts; importing a mirror
   a day later recomputes them (new ids), as the importer already does for any stale snapshot.
3. **Other dates are not stored.** `GET /api/entities/:id/charts?as_of=YYYY-MM-DD` (default today in the owner's zone, range 1900-01-01..2100-12-31,
   anything else is `VALIDATION_FAILED` 422) reads at noon of that date. The answer has an `ETag` computed from the providers' cache keys alone, so
   `If-None-Match` is answered `304` without computing; otherwise a stored snapshot is reused when current, else a bounded in-memory cache (64 charts,
   cleared on entity purge) keyed by `provider|version|input_hash`, else computed. `Cache-Control: private, no-cache`. Payload plus Markdown in
   `zh-CN`, `zh-TW` and `en` for the three chart providers (`SNAPSHOT_LOCALES` is not changed for lunar/moon).
4. **Chart settings.** A `charts` group in the settings document (optional; absent = defaults), `ChartSettingsInput`/`ChartSettings` in core, and
   `GET`/`PATCH /api/settings/charts` (PATCH merges key by key and returns the resolved group; `PUT /api/settings` still replaces everything and
   the mirror's `settings.yaml` carries the group). Keys: ziwei `algorithm`, `fix_leap`, `true_solar_time`, `year_divide`, `horoscope_divide`,
   `age_divide`, `gender_other_as` (also read by 八字), `language` (`auto`, `zh-CN`, `zh-TW`, `en`); western `orbs`. Defaults are ADR-0046's
   (a test pins the orbs to `DEFAULT_ORBS`). `late_zi_next_day` stays the top-level setting and is passed to 八字 and 紫微. `language: auto` gives
   `zh-TW` names for a Traditional interface/bundle language and `zh-CN` otherwise, **not** English: iztro's English names are a free translation
   (ADR-0046); choosing `en` is deliberate. This deviates from "default to the UI language" for English users, on purpose.
5. **Reading context.** A reading gets the `western-astrology` transit snapshot when the operator lists it in `SESHATLAS_PROVIDERS` (no change to the
   parser); it is stored without birth data (`natal: null`), so it is safe in the mirror and the per-reading export. It appears in the "Calendar and
   sky" payload (`GET /api/readings/:id/context`) and, with the `astro` toggle, in the bundle's "Calendar and sky" section (it is the sky, not personal,
   so it stays under every profile). The transit-to-natal table needs the querent's birth: it is computed **at bundle time** from the entity (never stored
   on the reading) and shown with the `charts` toggle only.
6. **Bundle and the `charts` section.** The `charts` section shows the querent's `lunar`/`moon` plus `ziwei`, `bazi` and the western natal chart with
   its transit-to-natal table, read at the reading's own instant. Gate unchanged and now shared: profile `none`, or the owner's `keep_birth_data`
   option (SPEC §10.5); never in `pseudonymize` or `strip` without it.
7. **Prompt variables (restricted engine, no new syntax).** The engine reads values it is given; the server gives, for the reading's **querent
   entity** (as-of = the reading's instant, language = first locale of the bundle chain):
   `{{ziwei.natal|decadal|yearly|monthly|daily|footer}}` (core `ziweiVariables`), `{{bazi.pillars|dayMaster|elements|luck|yearly|footer}}` (new core
   `baziVariables`), `{{western.natal|transits|footer}}` (new core `westernVariables`; `transits` = the transit positions and the transit-to-natal
   aspects). The `footer` variables are the fixed line, empty when that provider has no data. Headings inside a value become bold text (the block
   renderer escapes `#` at a line start). Refusal is the same as for other entity data: a client without consent refuses the whole bundle first (409
   `CONSENT_REQUIRED`); a profile that hides birth data (`pseudonymize`/`strip` without `keep_birth_data`) supplies nothing, so the engine writes
   `⟨missing: ziwei.natal⟩`; an uncomputable chart is missing too. The preview's `variables[]` gains an optional `reason` for a missing chart
   variable: a `ChartReason`, `no_querent_entity` (self, anonymous, no entity querent, history variant) or `redaction_profile`. The querent is always in
   the ExportRecord's `entity_ids` (as before, toggles aside). New built-in block `context.ziwei` (generator `scripts/generate-packs/prompts.ts`, additive,
   no toggle, no instruction text) lists the five variables and `{{ziwei.footer}}`; the owner writes the templates and the master prompt.
8. **MCP.** `get_astro_context` returns the western sky (planets, signs, degrees, retrograde, aspects; no personal data) next to lunar and moon
   whether or not the operator listed the provider. `get_entity_chart` (scopes `entities:read_sensitive` + `context:read`, unchanged) takes `as_of`
   (date) and `periods` (`decadal`, `yearly`, `monthly`, `daily`), and returns `lunar`/`moon` as before plus a text per chart provider (natal, plus
   the periods asked for: 八字 has 大运/流年, western adds the transits) or its `status`/`reason`. Payloads are not returned for the new charts (large, and
   the text carries the tables). Under a profile that hides birth data the existing `UNAVAILABLE` tool error stays (a stable, typed code that tests
   and clients already use; its sentence contains no data). The call is audited, rate-limited and recorded as an export naming the entity, like every
   content tool.
9. **Mirror.** Entity chart snapshots keep travelling in the entity file's `derived_charts` (kept while current, else recomputed with the settings
   being imported); the chart settings travel in `settings.yaml`. Per-entity export is unchanged (no charts).
10. **Purge.** Purging an entity deletes all its snapshots (now up to five) and clears the in-memory chart cache.

## Privacy matrix (tests: `context/charts-privacy.test.ts`)

| | none | keep_birth_data + pseudonymize | pseudonymize / strip |
|---|---|---|---|
| `{{ziwei.*}}`, `{{bazi.*}}`, `{{western.*}}` in a bundle | filled | filled | `⟨missing⟩`, reason `redaction_profile` |
| bundle `charts` section | shown | shown | absent |
| bundle `astro` (reading's sky) | shown | shown | shown (no personal data) |
| MCP `get_entity_chart` | charts | charts | `UNAVAILABLE` |
| MCP `get_astro_context` | sky | sky | sky |
| client entity without consent | 409 for the whole bundle | 409 | 409 |

## Shortcuts and risks

- `chartsAsOf` serves the three providers sequentially; ziwei is the slow one (a few tens of ms). 100 entities listed: no computation; opening an
  entity after midnight computes three charts once.
- Birth data lives in the in-process chart cache (64 entries) as it does in the database; it is cleared on purge and never logged.
- A Gregorian birth date inside the days dropped in October 1582 makes `POST /api/entities` fail with 500 before any chart is asked (`birth.ts`
  `lunarDateOf`, present before M6). Not changed here.
- `get_entity_chart` and `get_astro_context` have new titles/descriptions (`packages/mcp/src/tools.ts`); the web strings in `i18n/*/mcp.ts` for the
  permission dialog still describe the old content and belong to the web stream.
- The `en` rendering of a ziwei chart is the `zh-CN` payload under English headings (ADR-0046), also in the variables.

## Owner questions (defaults chosen; change in Settings)

1. 紫微 star names: zh-CN (zh-TW for a Traditional interface), English only if you choose `en`. 2. `gender: other`: not computable until you set
`gender_other_as`. 3. 晚子时: the single app setting `late_zi_next_day` (default same day) governs 八字 and 紫微. 4. Charts are read at noon of the
date; a reading's bundle reads them at the reading's exact time.
