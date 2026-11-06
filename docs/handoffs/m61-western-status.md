# M6.1 stream: Western astrology options and the Swiss Ephemeris backend (status and API)

Status: built 2026-11-05 (core, server, pack, docs); what stream F still wires is at the end. Design, licence, verification and shortcuts:
[ADR-0051](../adr/0051-swiss-ephemeris-and-western-options.md). These are calculations: nothing draws or interprets, and the render
still ends with `Computed by western-astrology v1. This is a calculation, not an interpretation.` (`version` stays `'1'`: other
streams' tests pin the footer; the cache key carries a `w2` token, so every snapshot written before is stale and is recomputed.)

## For stream F: what to call

```ts
// core (`@seshatlas/core`)
westernAstrologyProvider.compute(input, opts)   // unchanged call; `opts` gained the keys below
parseWesternData(files)                         // pack data -> WesternData (throws ChartError CHART_DATA_INVALID)
westernDataProblems(files)                      // loader check -> {file, message}[] (hostile-input rules)
DEFAULT_WESTERN_DATA                            // the built-in aspects / orb presets / bodies (same as the YAML pack)
HOUSE_SYSTEMS, AYANAMSAS                        // the selectable code-defined choices
setEphemerisBackend(b | null), degradedBackend(reason, detail?)   // the registry (server boot only)
// server (`apps/server/src/ephemeris`)
await initEphemeris({ dataDir, log })           // call once at boot: registers Swiss, or the degraded astronomy-engine
```

### `ProviderOptions` keys for `western-astrology` (all optional; defaults are applied, checked, and written to the payload)

| key | values | default | notes |
|---|---|---|---|
| `house_system` | `placidus` `koch` `whole-sign` `equal` `porphyry` `regiomontanus` `campanus` `topocentric` | `placidus` | Placidus and Koch become Porphyry inside the polar circle: `natal.houses.fallback: 'polar_latitude'` |
| `zodiac` | `tropical` `sidereal` | `tropical` | `sidereal` needs Swiss: otherwise `ChartError EPHEMERIS_UNAVAILABLE` (never a silent tropical chart) |
| `ayanamsa` | `lahiri` `fagan-bradley` `raman` `krishnamurti` `j2000` `true-citra` | `lahiri` | used only when `zodiac: 'sidereal'` |
| `node` | `true` `mean` | `true` | |
| `lilith` | `none` `mean` `true` | `none` | `true` = osculating apogee |
| `extra_bodies` | ids from the pack's bodies.yaml (`chiron`, `ceres`, `pallas`, `juno`, `vesta`) | `[]` | need data files: else listed in `unavailable` with `needs_data_files` |
| `orb_preset` | an id from orbs.yaml: `modern` `traditional` `tight` | the preset marked default | |
| `orbs` | `{ [aspectId]: 0..30 }` | none | laid over a `by: aspect` preset; ignored by a moiety preset |
| `minor_aspects` | boolean | `false` | adds the aspects marked `minor` that the preset gives an orb for |
| `chart_data` | the active method pack's `LoadedMethod.data` | built-in | `{ './aspects.yaml': {...}, './orbs.yaml': {...}, './bodies.yaml': {...} }` |

Bad value: `ChartError` `OPTION_INVALID` (or `ORB_INVALID` for an orb outside 0-30); bad pack data: `CHART_DATA_INVALID`.
Suggested HTTP: 400 for the first two, 422 for `CHART_DATA_INVALID` and `EPHEMERIS_UNAVAILABLE`.

### Payload (additive to ADR-0046; `WesternPayload` in core)

New: `ephemeris {backend, version, data, modes[], degraded|null}`, `options` gained `ayanamsa`, `ayanamsa_degrees`, `orb_preset`,
`body_orbs`, `minor_aspects`, `node`, `lilith`; `houses` is now the system asked for; `labels {bodies, aspects, preset}` (names from the
pack data), `transit_unavailable[]`. `BodyPosition` gained `latitude`, `speed`, `house` (natal), `natal_house` (transit bodies);
`body`, `WesternAspect.a/b/aspect` are now plain strings (pack ids). `natal` gained `unavailable[]`, `houses`, `angles[]`.
`natal.houses` is `{status:'ok', system, used, fallback, latitude, longitude, cusps[12]}` or `{status:'unavailable', reason}` with
reason `location_required` (no birth place), `ephemeris_not_loaded` (Swiss failed to load; see `ephemeris.degraded`),
`unsupported` (astronomy-engine has no houses), `out_of_range`, `error`.
The i18n keys `charts.aspect.<id>` exist only for the five major aspects: use `payload.labels.aspects[id]` for the rest.

## Done (this stream)

- Core: `ephemeris.ts` (backend interface, registry, `degradedBackend`), `ephemeris-astronomy.ts` (default backend), `western-data.ts` +
  `western-defaults.ts` (pack data format, validator, parser, built-in data), `western.ts` (provider logic), `western-render.ts` (en, zh-CN,
  zh-TW: houses table, angles, planets in houses, extra bodies, minor aspects, ayanamsa, house-system and ephemeris lines). The loader
  (`packs/check-other.ts`, `checkMethod`) refuses an `adapter: western-astrology` pack whose data fails `westernDataProblems`.
- Pack: `packages/packs/methods/western-astrology/` (`method.yaml`, `aspects.yaml`, `orbs.yaml`, `bodies.yaml`); the built-in installer picks it up
  like `iching`, so `GET /api/methods` lists it (the packs test now expects 19 pack folders).
- Server: `apps/server/src/ephemeris/` (`swiss.ts`, `index.ts`), called from `main.ts` after `createContext` (one line). `sweph` is a native
  module in `scripts/build.mjs` and `native-lock.test.ts`; `allowBuilds: sweph: false` in `pnpm-workspace.yaml`.
- Docker: image built and booted `--read-only`, non-root, `--cap-drop ALL` on linux/arm64 (OrbStack); the log line was
  `{"backend":"swisseph","version":"2.10.03","data":"moshier","msg":"ephemeris ready"}`; the Sun at J2000 and the Placidus Ascendant inside the
  container equal the macOS values to the last digit. Image and container removed.

## Open for F

- Pass the options above from the settings (a `charts.western` group or similar) on every `compute`/`cacheKey` call, and
  `chart_data` / `chart_pack` from the active `western-astrology` method pack (`methodDataFor` / `pickMethodPack` in `readings/method-context.ts`;
  nothing is passed = the built-in data). The UI choices: `HOUSE_SYSTEMS`, `AYANAMSAS` (code), presets/aspects/bodies from `parseWesternData`.
- Map `ChartError` codes: `OPTION_INVALID`/`ORB_INVALID` 400; `CHART_DATA_INVALID`, `EPHEMERIS_UNAVAILABLE` 422. Show the payload's
  `ephemeris.degraded` (Swiss not loaded) and `natal.houses.reason`/`fallback` and `*_unavailable` lists calmly; they are facts, not errors.
- Show `labels.aspects[id]`/`labels.bodies[id]` for names: the web i18n has `charts.aspect.*` for the five major aspects only.
- `SNAPSHOT_LOCALES` is still `zh-CN, en`; add `zh-TW` when the zh-TW stream is ready.
- Operator note (ADR-0051): optional Swiss data files go in `<data dir>/ephemeris/` (`sepl_18.se1`, `semo_18.se1`, `seas_18.se1`), read at boot.
- Redaction: a western payload with houses holds the birth place and time (personal data) exactly like the other charts: same gate (ADR-0049).
- Nothing in core or the server reads a setting to turn Swiss off; to force astronomy-engine call `setEphemerisBackend(null)`.
