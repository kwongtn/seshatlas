# M6.1 stream S7: server integration of the new chart options (status and API for the web stream)

Status: built 2026-11-06 (server + core views). Design: [ADR-0054](../adr/0054-server-chart-choices-and-packs.md). Calculations only: nothing draws or
interprets (P1, P2). Types are in `@seshatlas/core` (`api/views/{context,packs,about,ephemeris}.ts`, `domain/settings.ts`); read them, this page says what they mean.

## 1. Chart settings: `GET` / `PATCH /api/settings/charts`

Request body of PATCH (`ChartSettingsInput`, strict, every key optional). **`null` clears a key** (it is then "not set": a school's convention may decide it).
Only keys that are set are sent to the providers; an explicit value beats the school's convention (ADR-0052).

```jsonc
{
  "ziwei":   { "algorithm": "default|zhongzhou", "fix_leap": true, "true_solar_time": false, "year_divide": "normal|exact", "horoscope_divide": "normal|exact",
               "age_divide": "normal|birthday", "gender_other_as": "female|male|null", "language": "auto|zh-CN|zh-TW|en", "school": "<school id>|null" },
  "bazi":    { "school": "<school id>|null", "bazi_true_solar_time": false, "jie_boundary": "exact|day", "yun_method": "three_days|minute",
               "late_zi_next_day": true, "show_nayin": false, "show_twelve_stages": false },
  "western": { "house_system": "placidus|koch|whole-sign|equal|porphyry|regiomontanus|campanus|topocentric", "zodiac": "tropical|sidereal",
               "ayanamsa": "lahiri|fagan-bradley|raman|krishnamurti|j2000|true-citra", "node": "true|mean", "lilith": "none|mean|true",
               "extra_bodies": ["chiron","ceres","pallas","juno","vesta"], "orb_preset": "<preset id>|null", "minor_aspects": false,
               "orbs": { "<aspect id>": 0.0 /* 0..30, or null to remove the override */ } }
}
```

Response of GET and PATCH (`ChartSettingsView`): the same three groups **with every default applied** (`school: null`, `orb_preset: null`, `extra_bodies: []`, `orbs: {}`,
`bazi.late_zi_next_day: null`), plus

- `explicit: string[]`: the keys the person set, as `group.key` (`"ziwei.year_divide"`, `"western.house_system"`, `"western.orbs"`). Show "from the school" for a
  school-influenced key that is not listed; a listed one is the person's own and wins.
- `packs: ChartPackStatus[]` (always three, `adapter` = `ziwei` | `bazi` | `western-astrology`): `{ adapter, wanted, in_use, fallback, choice }`.
  `wanted` = `method_packs.active[adapter]` (or null); `in_use` = `id@version` really used (null = no pack installed, the built-in data in the code is used);
  `fallback` = null or `{ reason: 'not_installed' | 'disabled', wanted }` (the chosen pack is gone: say so calmly, charts were made with `in_use`);
  `choice` = `{ kind: 'school' | 'preset', wanted, in_use, status: 'ok' | 'unknown' }` (`unknown`: the pack in use lacks the id that is set; charts then show
  `reason: 'school_unknown'` / `option_invalid`; offer to clear it). `choice` is the school for ziwei/bazi and the orb preset for western.

Changed against M6: `western.orbs` is now the person's **overrides only** (empty by default) and is laid over the orb preset; it is no longer the five resolved orbs. The
effective orbs of a preset come from `GET /api/methods/:ref/data` (below). A school or preset also changes defaults the settings show as plain defaults (that is what `explicit` is for).

Errors: `422 VALIDATION_FAILED`, `errors[]` of `{ code, detail, pointer }` with a fixed English `detail` (nothing the client sent is echoed):
`CHART_SCHOOL_UNKNOWN` (`/body/ziwei/school`, `/body/bazi/school`), `CHART_PRESET_UNKNOWN` (`/body/western/orb_preset`), `CHART_BODY_UNKNOWN` (`/body/western/extra_bodies`),
`CHART_ASPECT_UNKNOWN` (`/body/western/orbs`), `EPHEMERIS_UNAVAILABLE` (`/body/western/zodiac`: sidereal needs Swiss, which is not loaded). Zod errors for bad enums are the usual 422.
The same checks run in `PUT /api/settings` (pointer `/body/charts/...`) for what that save changes (a stale value the person did not touch never blocks a save).
Any change makes stored charts stale (recomputed on next read; nothing is deleted).

## 2. Method packs for the chart adapters

`ziwei`, `bazi`, `western-astrology` packs are ordinary method packs; several coexist. Built-ins: `ziwei-default`, `bazi-default`, `western-astrology`. Choosing one is the existing
`PUT /api/settings` keeps every top-level group the body OMITS (`charts`, `method_packs`, and the defaulted `redaction_options`, `backup_*`, `late_zi_next_day`, `default_entity_redaction`, `card_language`, `locale_chain`; N12), a group that is sent, even `{}`, replaces it as before (`charts: {}` = all defaults). The web already sends the whole document (`settings.toInput`); the mirror import restores the stored document whole.
`PUT /api/settings` `method_packs.active[adapter] = <pack id>` (422 `METHOD_PACK_UNKNOWN` for an id that is not installed and enabled for that adapter). Only the person sets it.
The default of `ziwei`/`bazi` is the built-in (an imported pack with an earlier id never becomes the default).

- `GET /api/methods` items (`MethodSummary`) gained, for these adapters only: `schools: MethodChoice[]` + `default_school` (ziwei, bazi) or `presets: MethodChoice[]` + `default_preset` (western);
  `MethodChoice = { id, name, description|null, source|null }` (name/description resolved in the person's language chain). `active` / `default` flags work as for the I Ching.
- `GET /api/methods/:ref/data` for these adapters returns `data` (not the tables, not file paths):
  - ziwei, bazi: `{ schools: [{ id, name, description, source, conventions }], default_school, hash }` (`conventions` = the options the school presets, e.g. `{ year_divide: 'exact' }`).
  - western-astrology: `{ presets: [{ id, name, description, source, by: 'aspect'|'body', default, orbs? | aspects?, body_orbs? }], default_preset, aspects: [{ id, name, angle, kind: 'major'|'minor' }], bodies: [{ id, name, group, default, aspects }] }`.
    Offer `extra_bodies` from `bodies` with `group !== 'angle'` and `default === false`; orb overrides per `aspects[].id`.
- Replacing or updating a chart-data pack makes charts made with it stale (the cache key carries the pack and a content hash) and changes nothing else. A hostile pack is refused at install (`PACK_INVALID`).

## 3. `GET /api/ephemeris` (session required)

```jsonc
{ "backend": "swiss" | "astronomy-engine", "swiss_version": "2.10.03" | null, "mode": "moshier" | "files" | null,
  "houses_available": true, "asteroids_available": false,           // Chiron, Ceres, Pallas, Juno, Vesta need seas_18.se1
  "reason": "swisseph_load_failed" | "ephemeris_files_rejected",     // only when something is wrong
  "data_files": [{ "name": "sepl_18.se1", "size_bytes": 484337, "status": "used" | "rejected" | "ignored",
                   "reason": null | "not_a_regular_file" | "too_large" | "empty" | "swiss_not_loaded" }] }
```
Read at boot (add files, restart). No paths. Optional data folder: `<data dir>/ephemeris/` (Docker: `/data/ephemeris`), read-only use by the Swiss library, never executed.
`astronomy-engine` + `reason: swisseph_load_failed`: houses, nodes, Lilith, asteroids and the sidereal zodiac are unavailable (typed in the charts), planets are as before.
The shape did not change for the Charts page's four states (2026-11-06); the client reads them from the existing fields: (a) `backend: swiss`, `mode: files`; (b) `swiss`, `mode: moshier`, no `reason`; (c) `swiss`, `mode: moshier`, `reason: ephemeris_files_rejected`
(houses ARE available; the rejected count is the `data_files` with `status: rejected`, each with its plain `reason`, names only, and every other file is `ignored` because a rejected file makes the whole folder unused); (d) `backend: astronomy-engine` (houses unavailable).

## 4. Chart states and payloads

- `ChartState` (`EntityDetail.chart_states`, each item of `GET /api/entities/:id/charts`) gained, for a **computed** chart: `houses` (western only): `{ status: 'ok', system, used, fallback: 'polar_latitude' | null }`
  or `{ status: 'unavailable', reason: 'latitude_missing' | 'longitude_missing' | 'ephemeris_not_loaded' | 'unsupported' | 'needs_data_files' | 'out_of_range' | 'error' }`
  (`latitude_missing`: the birth has no place with coordinates; the planets are still shown; nothing is guessed), and `notes[]`, typed facts to show calmly:
  `{ code: 'polar_latitude_fallback', requested, used }`, `{ code: 'ephemeris_degraded', reason }`, `{ code: 'bodies_unavailable', ids, reason }` (reason `needs_data_files`...),
  `{ code: 'pack_fallback', reason, wanted, in_use }`.
- `ChartReason` (the `reason` of a not-computable chart) gained `latitude_missing` (today it appears only in `houses.reason`: the planets of a birth without a place still compute), `school_unknown`, `option_invalid`, `ephemeris_unavailable`, `chart_data_invalid`. Existing: `birth_missing`, `birth_time_unknown`, `gender_missing`, `gender_unsupported`, `longitude_missing` (true solar time without a birth longitude, ziwei or bazi), `date_out_of_range`, `orb_invalid`.
- `GET /api/entities/:id/charts` gained `packs: ChartPackStatus[]` (as above). Payloads carry the new options, `ephemeris`, `natal.houses`, `natal.angles`, `chart_data {pack, hash, school}` (ziwei, bazi) exactly as the core handoffs say.
  The ETag covers the pack status too. `POST .../charts/copy`, the bundle `charts` section, `{{western.natal}}`, `{{ziwei.*}}`, `{{bazi.*}}` and MCP `get_entity_chart` carry houses and angles under the **same gate** as before
  (`chartsMayLeave`: profile none, or pseudonymize with `keep_birth_data` and without month-coarsened dates); `get_astro_context` stays the personal-data-free sky.
- Reading transits against the natal chart (bundle `charts` section, behind the same gate) show the transit planets' natal house when the natal houses exist.

## 5. About page credit

`GET /api/about` (public) gained `credits: [{ id: 'swiss-ephemeris', name: 'Swiss Ephemeris', holder: 'Astrodienst AG', url: 'https://www.astro.com/swisseph/', license: 'AGPL-3.0' }]` (optional field; render each as
"name, (c) holder, licence, link"; use your own i18n text for the sentence around it).

## Not done / for later

See the ADR. Owner questions are in the final report of the stream and in ADR-0054.
