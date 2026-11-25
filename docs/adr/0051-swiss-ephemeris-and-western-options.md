# ADR-0051: Swiss Ephemeris backend and the western chart options

Status: accepted, 2026-11-05. Update 2026-11-06 ([ADR-0057](0057-bundled-swiss-ephemeris-data.md)): the optional data files described below now ship with the
server (1800 to 2399), the owner's `ephemeris/` folder extends or overrides them. Owner decisions (2026-11-05): "You may use Swiss Ephemeris. This project will be AGPL too." and
"Implement the famous conventional ones and allow user to choose. Make it open too so users can just swap in something they need if
required." Extends ADR-0046 (houses were "not calculated" there). Code: `packages/core/src/providers/{ephemeris,ephemeris-astronomy,
western,western-data,western-defaults,western-render}.ts`, `apps/server/src/ephemeris/`, the pack `packages/packs/methods/western-astrology/`.
API for the server and web streams: [m61-western-status](../handoffs/m61-western-status.md). These are calculations: nothing draws or
interprets (P1, P2); the render still ends with `Computed by western-astrology v1. This is a calculation, not an interpretation.`

## Library: `sweph` 2.10.3-8 (Swiss Ephemeris 2.10.03)

Checked with `npm view` and the package contents on 2026-11-05.

| Package | Licence | Platforms | Verdict |
|---|---|---|---|
| **`sweph`** (timotejroiko) | `(AGPL-3.0-or-later OR LGPL-3.0-or-later)`; the README: AGPL from 2.10.1, GPL-2.0 up to 2.10.0, LGPL only with a professional Swiss Ephemeris licence | N-API **prebuilds in the tarball** for darwin-arm64, linux-arm64, linux-x64, win32-x64 (no compiler, no download at install); TypeScript types; version-locked to the Swiss Ephemeris; created 2021, updated 2026-08 | **chosen** |
| `@swisseph/node` 1.4.0 | AGPL-3.0 | native prebuilds too; bundles `sepl_18`, `semo_18`, `seas_18` (2 MB) | good alternative; younger (2026-01), and bundling data files was not asked for |
| `swisseph-wasm` 0.1.0 | GPL-3.0-or-later | WASM (browser-safe) | pre-1.0; GPL-3 is compatible with AGPL-3 but the package is too young to depend on |
| `sweph-wasm` 2.6.9 | AGPL-3.0-or-later | WASM, 110 MB unpacked, Node 22+ | too large |
| `swisseph` (mivion), `swisseph-v2` | none / unclear | `node-gyp` compile | needs a compiler in the image; unmaintained or no licence field |

Swiss Ephemeris itself is dual-licensed (AGPL / Swiss Ephemeris Professional Licence, Astrodienst AG). **Seshatlas uses it under the AGPL
option**, which is why the project licence is AGPL-3.0-only; nobody should downgrade to `sweph` 2.10.0 or older (GPL-2.0, not compatible).
The credit "Swiss Ephemeris by Astrodienst AG, https://www.astro.com/swisseph/" belongs on the About page (stream C / `LICENSING.md`).
*Update 2026-11-06: the project licence is now `AGPL-3.0-or-later`, not "-only" ([ADR-0059](0059-agpl-3-or-later.md)); the Swiss Ephemeris is still used under its AGPL option.*
`docs/ATTRIBUTION-deps.md` has the row.

**Native module handling, like `better-sqlite3`/`sharp`:** `sweph` is added to `NATIVE` in `apps/server/scripts/build.mjs` (external to the
esbuild bundle, so `native-lock.mjs` pins it and its two MIT helpers `node-gyp-build` and `node-addon-api` from `pnpm-lock.yaml`, and
`npm ci --omit=dev --ignore-scripts` in the Dockerfile installs them with sha512 integrity). Its `install` script (`node-gyp-build`)
only checks for a prebuild, so it is **denied** in `pnpm-workspace.yaml` (`allowBuilds: sweph: false`, via `pnpm approve-builds '!sweph'`):
nothing compiles anywhere, and a platform without a prebuild degrades (below). `node:24-bookworm-slim` is glibc; Alpine/musl is not covered.

## Isolation

- Core stays browser-safe and imports no Swiss code (`packages/core/src/packs/meta.test.ts` allow-list unchanged). It defines
  `EphemerisBackend` (`ephemeris.ts`): `body({body, jd, ayanamsa})` -> longitude, latitude, speed, or a typed `ok: false`;
  `houses({jd, lat, lon, system, ayanamsa})` -> twelve cusps, Asc, MC, Vertex, the system actually used; `ayanamsa(jd, name)`.
  `astronomy-engine` stays the default backend (`ephemeris-astronomy.ts`: Sun to Pluto, tropical, speed by +-12 h).
- A registry (`setEphemerisBackend`, `getEphemerisBackend`) is filled once at boot: `apps/server/src/main.ts` calls
  `initEphemeris({ dataDir, log })` (`apps/server/src/ephemeris/index.ts`), which loads `sweph` with `await import('sweph')`, runs a Sun
  self-test and registers `createSwissBackend` (`swiss.ts`, the only file that imports the package). A tiny module-level registry rather
  than a `ProviderOptions` member because a backend is a process-wide capability, not a per-call setting, and `ProviderOptions` stays plain data.
- **Fallback, never silent.** If the module cannot load, `initEphemeris` registers `degradedBackend('swisseph_load_failed', detail)`:
  astronomy-engine's numbers (identical to before) with `ephemeris.degraded` in every payload, houses/nodes/asteroids listed as
  `ephemeris_not_loaded`, and a visible line in every render. A sidereal zodiac, which astronomy-engine cannot do, is a typed error
  (`EPHEMERIS_UNAVAILABLE`), never a tropical chart under a sidereal label. Every payload records `ephemeris {backend, version, data, modes}` and
  `library`; the cache key (`inputHash`) carries backend id, library version, configured data (`moshier`, `swieph`, `+seas`) and whether it is degraded,
  so a change of backend makes stored snapshots stale instead of silently different. The key also carries a `w2` token, all resolved options, the
  birth place (houses depend on it), `chart_pack` and a hash of the pack data.
- The provider `version` stays `'1'` on purpose: other streams' tests pin the footer text; staleness comes from `input_hash`.

## Data files (optional)

Built-in Moshier mode needs none: planets about 1 arcsecond (against JPL Horizons below; against the Swiss files at J2000 the Moon differs by
0.09″ and Pluto by 0.24″); the lunar nodes, Lilith and the angles need no files either. Optional files in `<data dir>/ephemeris/` (the Docker volume `/data`):
`sepl_18.se1` and `semo_18.se1` (planets, Moon; 1800-2399, a few hundredths of an arcsecond better) and `seas_18.se1` (Chiron, Ceres, Pallas, Juno,
Vesta, 1800-2399). They come from the Swiss Ephemeris distribution (https://github.com/aloistr/swisseph, folder `ephe/`; same licence as the library).
Without `seas_18.se1` the extra bodies are `needs_data_files`; with the planet files the backend uses them inside their span and Moshier outside it,
and each answer says which (`ephemeris.modes`). Detected at boot (restart after adding files). Tested by hand with the three files (Chiron at J2000
251.617624, the Sun in `swieph` mode, 1700 falling back to `moseph`); the repo test for it runs when `SESHATLAS_TEST_EPHE_DIR` points at a folder with them.

## Options (all in `ProviderOptions`; defaults in bold; all recorded in the payload and the cache key)

| Option | Values | Notes |
|---|---|---|
| `house_system` | **placidus**, koch, whole-sign, equal (from the Ascendant), porphyry, regiomontanus, campanus, topocentric | Swiss letters P K W E O R C T. Only Placidus and Koch are undefined inside the polar circle (|lat| above about 66.56): Swiss answers Porphyry, and the payload says `houses.used: 'porphyry'`, `fallback: 'polar_latitude'` and the render says so. Tested at 66 (Placidus), 67, -70, 90. Other systems work at the poles. |
| `zodiac` | **tropical**, sidereal | |
| `ayanamsa` (sidereal only) | **lahiri**, fagan-bradley, raman, krishnamurti, j2000, true-citra | Swiss `SE_SIDM_LAHIRI` (1; the traditional one, not the ICRC variant), `FAGAN_BRADLEY` (0), `RAMAN` (3), `KRISHNAMURTI` (5), `J2000` (18), `TRUE_CITRA` (27). The offset at the as-of instant and at birth is in the payload and the render. |
| `node` | **true**, mean | the South Node is the North Node + 180 |
| `lilith` | **none**, mean (`SE_MEAN_APOG`), true (`SE_OSCU_APOG`, osculating) | |
| `extra_bodies` | Chiron, Ceres, Pallas, Juno, Vesta | need `seas_18.se1` |
| `orb_preset` | **modern** (8/8/8/7/5 + minors 3/2/2/2/2/2), traditional, tight (3/3/3/3/2) | from `orbs.yaml` |
| `orbs` | per-aspect override 0-30 | as before (ADR-0046); ignored by a moiety preset |
| `minor_aspects` | **false**, true | quincunx 150, semi-sextile 30, sesquiquadrate 135, semi-square 45, quintile 72, biquintile 144 |
| `chart_data` / `chart_pack` | the active method pack's files / its `id@version` | the same keys the ziwei/bazi chart-data packs use (ADR-0052) |

Angles: Ascendant, Midheaven, Descendant, IC and Vertex are computed whenever the houses are (a birth place is stored); retrograde = speed below 0.
Planets in houses compare the rounded longitude with the rounded cusps; a transiting body gets `natal_house` from the natal cusps.

## Open data: the western method pack

Adapter `western-astrology`, `input_kind: chart` (already registered in `BUILTIN_ADAPTERS`), built-in pack
`packages/packs/methods/western-astrology/` with `aspects.yaml`, `orbs.yaml`, `bodies.yaml`. Selected like `iching` (ADR-0045): several packs per adapter, the
person chooses the active one; the server passes its `LoadedMethod.data` as `opts.chart_data` and `id@version` as `opts.chart_pack`.
Formats (`western-data.ts`; `westernDataProblems` is run by `checkMethod` for this adapter, `parseWesternData` by the provider):

- `aspects`: `{id, angle 0-180, kind major|minor, names {locale: text}}`; ids and angles unique.
- `presets`: `{id, names, default?, by: aspect, orbs: {aspectId: 0-30}}` (one orb per aspect, same for every body, like the old `orbs`) or
  `{by: body, aspects: [ids], body_orbs: {bodyId|default: 0-30}}` (moieties: the limit of a pair is half the orb of one plus half of the other). Built in:
  `modern`; `traditional` = Lilly's orbs after Skyscript's table (Sun 15, Moon 12, Saturn 9, Jupiter 9, Mars 7, Venus 7, Mercury 7, others 5; the
  page also lists a wider second set, Sun 17, Moon 12.5, Saturn 10, Jupiter 12, Mars 8, Venus 8, Mercury 7: edit the YAML to use it); `tight`.
- `bodies`: `{id, group planet|point|asteroid|angle, default, aspects?, names}` in display order. `id` must be one the code can place (the ten
  planets, `north_node`, `south_node`, `lilith`, `chiron`, `ceres`, `pallas`, `juno`, `vesta`, `asc`, `mc`, `dsc`, `ic`, `vertex`): a pack renames,
  reorders or hides, it cannot add a body. `aspects: false` keeps a point out of aspects (South Node, Descendant, IC); two angles never aspect each other.
- A pack may give one file only; the other sections keep the built-in data. Hostile input (L3/L4): reserved keys, at most 64 rows per section, names one
  plain line of at most 200 characters (no control or bidi characters, no `|`; the renderer cleans stored labels again) in at most 20 locales, ids `[a-z][a-z0-9_-]{0,31}`, angles 0-180, orbs 0-30, finite numbers only, one issue per kind of problem per file.
- Core is browser-safe and cannot read the pack folder, so `DEFAULT_WESTERN_DATA` (generated from the YAML) is the data used when no pack is passed;
  `western-data.test.ts` fails if it differs from the YAML. The payload carries `labels` (pack names for what it uses), so a render needs nothing else.

House systems and zodiac types are code (library features) and stay code, but selectable.

## Verification

Independent script (kept in the session scratchpad, not the repo) and the committed tests, all on 2026-11-05:

- **Published charts** (`swiss.test.ts`), astrotheme.com pages (AstroDatabank/Rodden rating AA, Placidus), compared in arc minutes (this tool prints
  degrees and minutes only; no cusp table was printed, and astro.com blocked automated reads):
  Albert Einstein (14 Mar 1879 11:30 LMT Ulm): Asc 11°38′ Cancer (-0.2′), MC 12°50′ Pisces (-0.8′), true node (-0.2′), Sun (+0.6′), Moon (-0.2′); Ayrton Senna
  (21 Mar 1960 02:35 -03:00 São Paulo, southern hemisphere): Asc 11°15′ Aquarius (0.0′), MC 8°14′ Scorpio (-0.2′), node (-0.2′); Marilyn Monroe (1 Jun 1926
  09:30 PST Los Angeles): Asc 13°04′ Leo (+0.2′), MC 6°00′ Taurus (0.0′), node (0.0′). Every listed planet falls in the published house (Einstein 7 of
  7, Senna 8 of 8, Monroe 8 of 8). Not listed: three bodies standing 7 to 14′ before a cusp (Monroe's Sun, Pluto, True Lilith), which the page puts in
  the next house, evidently by a near-cusp rule of its own (Swiss `house_pos` gives the Sun 10.996, i.e. house 10). True Lilith (osculating) agrees to 1.0
  to 2.6′ on four charts. Freud's page (Freiberg 1856) was dropped: its published angles correspond to a clock about 14.6 minutes later than the usual
  LMT, the same for Asc, MC and Moon, so the angles agree but the time zone cannot be confirmed.
- **Independent Placidus** (astronomy-engine sidereal time + the textbook semi-arc iteration, no Swiss code): Asc, MC and cusps 11, 12, 2, 3 within
  0.0042° (15″) of Swiss for the five charts above plus London J2000 and Reykjavik 64.1°N (the residue is the script's mean obliquity).
- **Relations** (tests): Whole Sign cusp 1 = 0° of the Ascendant sign, all cusps multiples of 30; Equal = Asc + 30k (0.011°, the rounding); Porphyry trisects
  each quadrant; Descendant/IC opposite Asc/MC; cusp 10 = MC; every system gives twelve cusps in increasing order mod 360; the MC at the 0/360 wrap
  (three instants); southern hemisphere; polar fallback as in the table.
- **Sidereal**: the sidereal longitude of the Moon equals tropical minus the ayanamsa within 0.002° for all six at three dates; the ayanamsas at J2000
  are Lahiri 23.853°, Fagan-Bradley 24.736°, Raman 22.407°, Krishnamurti 23.756°, J2000 -0.004°, True Citra 23.836° (Swiss's own documented values for
  the first two to the arc minute: 23°51′, 24°44′).
- **Nodes**: true vs mean node never more than 2° apart, 1900-2100 monthly (the test asserts < 2°).
- **Backend parity**: Swiss Moshier vs JPL Horizons at the four fixture instants (`fixtures/providers/western.yaml`, 10 bodies): largest 0.0005° (1.8″,
  Moon); astronomy-engine vs Horizons there 0.0048°. Swiss vs astronomy-engine, Sun to Pluto, 1950-2050 every 11 days: largest 0.0057° (Venus); 1900-2100:
  0.0183° (the Moon near 2099). At that worst instant Horizons gives 192.08785° for the Moon: Swiss 192.09199 (+0.004), astronomy-engine 192.11145
  (+0.024), so the gap is astronomy-engine's. Further out the Moshier theory degrades too (measured, not asserted: 1000-1500 up to 0.077° Moon, 2100-3000
  up to 0.25° Moon), still far inside what a chart shows (the charted span is 1000-3000, ADR-0049).
- Determinism (same input, same bytes), BST birth = the equivalent UTC instant (a GMT mistake would move the Ascendant by more than 8°), goldens in
  en, zh-CN and zh-TW (`fixtures/providers/golden/western*.md`, `western-swiss.*.md`), no interpretation words in any render, footer unchanged.
- Docker: `docker build -f deploy/Dockerfile` (linux/arm64, OrbStack), then `docker run --read-only --tmpfs /tmp --cap-drop ALL` as the `node` user: the log says
  `ephemeris ready` (swisseph 2.10.03, moshier) and the Sun at J2000 and the Placidus Ascendant computed inside the container equal the macOS values to the last digit.
  The image carries all four prebuilds (the one for the CPU is used); the compiler-free path (`npm ci --ignore-scripts`) is what loaded it.

**Not verified:** cusps 2, 3, 11, 12 and the other seven systems against any published table (only the independent Placidus script and the arithmetic
relations; Koch, Regiomontanus, Campanus and Topocentric rest on the library); Chiron and the asteroids against anything but the library itself; sidereal
values against a published table beyond Lahiri and Fagan-Bradley; the linux-x64 prebuild (only arm64 ran in Docker; the file is the maintainer's); byte-equality
of the unrounded floats across CPU architectures (outputs are rounded to 0.01° and speeds to 0.0001°).

## Shortcuts and risks

- Houses only for the natal part (the birth place). A reading's transit snapshot has no houses of its own, only `natal_house`.
- Planets in houses use the ecliptic longitude against the cusps, not Swiss `house_pos` with the body's latitude: a body with a large latitude (Pluto, Lilith) right at a cusp can land in the neighbouring house in other software.
- `DEFAULT_WESTERN_DATA` repeats the YAML (a test enforces equality). No declination aspects, applying/separating, parts, fixed stars, progressions.
- Swiss Ephemeris holds global state (sidereal mode, data path): the backend sets the mode before every call, which is safe because the calls are synchronous.
- Prebuilt binaries are the maintainer's, not built by us; the lockfile hash pins them but does not prove how they were built. Alpine/musl and other CPUs degrade to astronomy-engine.
- The Chinese names for house systems and Lilith (e.g. 托波森特里克制, 黑月莉莉丝) are my transliterations: a native reader should look at them. The aspect-name data is in the pack.
- AGPL: the running service must offer its source to its users (the project is AGPL-3.0-only); a fork that wants a closed licence needs the Swiss Ephemeris professional licence.

## Questions for the owner (defaults chosen; change by passing an option)

1. Defaults: Placidus, tropical, true node, no Lilith, modern orbs, Asc/MC/Dsc/IC/Vertex shown. Say if the default house system should be Whole Sign or Koch.
2. Ship the three ephemeris files in the image (about 2 MB, `swieph` mode, Chiron and asteroids work out of the box)? Default: no, optional in `/data/ephemeris`.
3. The traditional preset's numbers: Skyscript's emboldened list (above). OK, or the wider list?
4. A native reader for the Chinese names of the new terms.

## Note 2026-11-26 (MM.5a evidence step)
The parenthesis in the Sidereal test line above says the six J2000 ayanamsas are "Swiss's own documented values". Re-reading the Swiss Ephemeris documentation (swisseph.htm and swephprg.htm, 2026-11-26) found only the mean Lahiri value at J2000 (23°51'25".53, about 23.857°; the 23.853 here is probably the library's true value, with nutation, which the documentation does not state at J2000) and no J2000 value for Fagan-Bradley, Raman, Krishnamurti, J2000 or True Citra. Those numbers are most likely what the library returned when the test was written (not checked again), not values the documentation states. The test itself is unchanged.
