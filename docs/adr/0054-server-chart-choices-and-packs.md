# ADR-0054: Server chart choices, chart-data pack selection and the ephemeris status

Status: accepted, 2026-11-06. Update ([ADR-0057](0057-bundled-swiss-ephemeris-data.md)): the status lists the bundled files too (`source`, `years`) and adds
`planet_years` and `asteroid_years`. Wires the finished core work of [ADR-0051](0051-swiss-ephemeris-and-western-options.md) (Swiss Ephemeris, western options) and
[ADR-0052](0052-chart-data-packs-and-schools.md) (chart-data packs and schools) into the server, on top of [ADR-0045](0045-pluggable-method-packs.md),
[ADR-0047](0047-m6-server-charts.md), [ADR-0049](0049-m6-review-fixes.md) and [ADR-0050](0050-chart-copy-record.md). API for the web stream:
[m61-server-status](../handoffs/m61-server-status.md). These are calculations: nothing here draws, casts or interprets (P1, P2).

## Decisions

1. **Options per provider.** `chartOptions` (one bag for ziwei, bazi and western, ADR-0047) is replaced by `chartOptionsFor(app, id, source, language)`
   (`context/chart-options.ts`). Each provider gets its own settings group and the files of its own pack; nothing leaks across (a test spies each provider's
   `compute`). A reading's western sky (`providerOptions`, when the operator lists `western-astrology`) and MCP `get_astro_context` use the western options too.
2. **Only what the person set is passed on.** Settings keys that are absent or `null` are not sent to the provider, so a school's conventions (ADR-0052:
   `year_divide: exact`, `yun_method: minute`, ...) really decide them; the person's own value wins. `GET /api/settings/charts` still shows every default and
   adds `explicit` (the keys that are set) so the page can say "from the school". `null` clears a key. Consequence for 紫微: a `year_divide` of `normal` that the
   person once saved beats the `lichun-boundary` school until they clear it. `late_zi_next_day` (app setting) is always passed to 紫微 (M6 behaviour, so the shipped
   `zi-same-day` school changes nothing for an app default of "same day") and to 八字 only when it is on or when `bazi.late_zi_next_day` says otherwise; otherwise a school
   decides (default: same day).
3. **New settings (`charts` group, strict Zod, partial PATCH).** ziwei: `school`. bazi: `school`, `bazi_true_solar_time`, `jie_boundary`, `yun_method`,
   `late_zi_next_day`, `show_nayin`, `show_twelve_stages`. western: `house_system`, `zodiac`, `ayanamsa`, `node`, `lilith`, `extra_bodies`, `orb_preset`,
   `minor_aspects`, `orbs`. **`western.orbs` changed meaning**: it is now the person's overrides over the preset (empty by default), no longer the five resolved
   orbs (the preset's own numbers are in `GET /api/methods/:ref/data`). The M6 page sent all five on every save; those become overrides and are removed with
   `null`. The PATCH merges key by key, `null` removes a key, `[]` clears `extra_bodies`.
4. **Validation against the pack in use.** A school (ziwei, bazi), orb preset, extra body (a body of the pack that is not an angle) or orb-override aspect id that the
   *active* pack does not declare is `422 VALIDATION_FAILED` with a finding (`CHART_SCHOOL_UNKNOWN`, `CHART_PRESET_UNKNOWN`, `CHART_BODY_UNKNOWN`,
   `CHART_ASPECT_UNKNOWN`) and a fixed English sentence: nothing the client sent is echoed, and the pointer names only structure. `zodiac: sidereal` is refused
   (`EPHEMERIS_UNAVAILABLE`) while Swiss is not loaded, so the page never ends up with every western chart unable to compute. `PUT /api/settings` runs the
   same check for what that save *changes* (a changed value, or any choice of an adapter whose active pack changed), so a stale value never blocks an unrelated save
   and switching the pack cannot leave a school the new pack lacks. If it happens anyway (a restored mirror, a removed pack) the chart is the typed state
   `school_unknown` / `option_invalid`, never a silent default.
5. **Chart-data packs are method packs with their own defaults.** `ziwei`, `bazi`, `western-astrology` packs coexist; `method_packs.active[adapter]` (human only: the
   settings route rejects ids that are not installed and enabled for the adapter; MCP has no write path; an import never changes it) picks one. Core's
   `defaultMethodPack` now knows that the built-ins are `ziwei-default` and `bazi-default` (`BUILTIN_PACK_ID`); without it an imported pack whose id sorts first
   (`ziwei-alt`) would have become the default. The server passes the pack's `LoadedMethod.data` (same object every time: the providers cache their parse by identity)
   as `chart_data` and `id@version` as `chart_pack`; the snapshots record the pack in their payload and cache key. A hostile pack is refused at install by the existing
   loader (`checkMethod`, L3/L4); a test imports the four invalid fixtures.
6. **Stale, nothing else.** Installing an update (or a replacement) of a chart-data pack changes the `id@version`/content hash in the cache key, so exactly the
   dependent charts are recomputed on next read; other charts keep their stored snapshots and ids, and no reading is reindexed (`reindexMethodReadings` finds no cast
   reading for these adapters). The in-memory chart cache (64) is keyed by the same hash, so it cannot serve an older option or pack.
7. **A pack that is gone falls back visibly.** `method_packs.active.ziwei = 'x'` with `x` disabled or not installed: the built-in serves, `ChartPackStatus.fallback`
   says `{reason: 'disabled' | 'not_installed', wanted}` in `GET /api/settings/charts` and `GET /api/entities/:id/charts`, and every chart of that adapter carries a
   `pack_fallback` note. With no pack installed at all the built-in data of the code runs (same numbers; `in_use: null`).
8. **Catalog.** `GET /api/methods` items of these adapters gain `schools` + `default_school` or `presets` + `default_preset` (`MethodChoice`: id, name, description,
   source). `GET /api/methods/:ref/data` answers with what a picker needs instead of the tables: schools with the conventions they preset; presets with their orbs,
   the aspects and the bodies. No file reference, no path (a test greps for them). Names go through the person's language chain; the pack's own `source` notes are shown as text.
9. **Typed houses state and notes.** `ChartState` gained `houses` (`ok` with `system`/`used`/`fallback`, or `unavailable` with `latitude_missing`, `longitude_missing`,
   `ephemeris_not_loaded`, `unsupported`, `needs_data_files`, `out_of_range`, `error`) and `notes[]` (`polar_latitude_fallback`, `ephemeris_degraded`,
   `bodies_unavailable`, `pack_fallback`), derived from the computed payload; `ChartReason` gained `latitude_missing`, `school_unknown`, `option_invalid`,
   `ephemeris_unavailable`, `chart_data_invalid`. A birth without a place still gets its planets; houses and angles say `latitude_missing`. Nothing is guessed.
10. **One privacy gate.** Houses and angles are in the same payload as the rest of the western chart, so `chartsMayLeave` (ADR-0049) already covers the bundle
    `charts` section, `{{western.*}}`, the copy route (ADR-0050) and MCP `get_entity_chart`; `get_astro_context` has no natal part. Tests run the matrix none /
    keep_birth_data / pseudonymize / strip / month-coarsened dates for all of them with real houses. Reading transits against the natal chart (transit planets in
    natal houses, `Natal house` column) appear only in the `charts` section and `{{western.transits}}`, behind that gate.
11. **Ephemeris status.** `GET /api/ephemeris` (session): `{backend, swiss_version, mode, houses_available, asteroids_available, reason?, data_files[]}`. `initEphemeris`
    scans `<data dir>/ephemeris/` once (`ephemeris/files.ts`): only names that look like Swiss data (`sepl_18.se1`, `semo_*.se1`, `seas_*.se1`, ...) are candidates; each must
    be a regular file (a link is refused: `lstat`), not empty and at most 16 MB. One bad candidate and the folder is not handed to the library (Moshier mode,
    `reason: ephemeris_files_rejected`, the file listed with its reason). The files are only read by the Swiss library as data, never executed or parsed by us. File names
    are listed (cleaned), paths never. A load failure registers the degraded backend as before, with the error text stripped of paths (it ends up in payloads).
12. **About credit.** `GET /api/about` (public) gains `credits: [{id, name, holder, url, license}]` with the Swiss Ephemeris / Astrodienst AG entry
    (`docs/LICENSING.md`), always present.

## Tests

`context/chart-options.test.ts` (validation, per-provider options, school precedence, stale by option/pack, 64-entry cache, pack coexistence, update, hostile packs,
disabled/missing pack, unknown school, mirror round trip), `context/charts-houses.test.ts` (houses and angles states, polar fallback, no place, degraded and absent Swiss,
the privacy matrix for the bundle section, `{{western.natal}}`, copy, MCP, and the list not computing), `ephemeris/status.test.ts` (status, simulated load failure, data
folder checks, About credit). Existing tests updated: `charts.test.ts` and core `chart-variables.test.ts` for the orbs meaning.

## Shortcuts and risks

- The orbs meaning changed (item 3); only a database that already holds M6 orbs is affected, and the owner can remove them with `null`.
- `explicit` lists what is stored; an explicit value equal to the default still counts as explicit (and beats a school).
- A `PUT /api/settings` that changes only `method_packs` is checked for the school/preset of that adapter only when the `charts` group in the same body carries one.
- `PUT /api/settings` keeps any top-level group the body omits (so a partial document cannot reset `charts` or `method_packs`; N12); a group that is sent, even `{}`, replaces it.
- `data_files` is a boot snapshot: files added later show after a restart (as the library reads them at boot).
- The sidereal check runs at save time against the backend loaded now; a document restored from a mirror onto a server without Swiss yields `ephemeris_unavailable` states, not a tropical chart.
- `sepl_18.se1`-style files from other spans (`sepl_12.se1`) are accepted by the name check and used by the library for dates in their span; nothing verifies their content (the
  library does). A damaged data file is the library's problem; the size and file-type checks stop a planted link or huge file.
- Not done: a UI-visible "unknown option" for western extra bodies after a pack switch beyond `option_invalid` on the chart; no per-user (multi-user) settings split.

## Questions for the owner (defaults chosen)

1. A school's conventions yield to anything the person saved explicitly. Alternative: make choosing a school clear the conventions it sets. Default: the person's value wins.
2. 紫微 always follows the app 晚子时 setting (M6), whatever the school; 八字 follows its school unless the app setting is on or `bazi.late_zi_next_day` is set.
3. Sidereal is refused at save when Swiss is not loaded (rather than saved and shown as unavailable).
