# MM.4b status (Western extra blocks: lots, aspect patterns, declination parallels; fixed stars NOT built): evidence step (2026-11-24) and build (2026-11-25)

Evidence step only, written 2026-11-24 by the Sonnet consolidator from two Haiku collectors' notes, re-checked against the repo, the primary
texts and scripts run for this note. **Read first:** `docs/handoffs/mm-contracts.md` (2.2, 2.3, 3, 5.5, 5.6, 5.9, 6.3), `docs/ideas/more-methods.md`
(5.4, 6.4, Appendix A). Nothing under `packages/`, `apps/`, `schemas/`, `SPEC.md` or `README.md` was touched. Every fixture below was
recomputed here with scripts in the scratchpad (not in the repo). Tags: CONFIRMED (source), COMPUTED ONLY (script), NOT CONFIRMED, UNCLEAR.

## 1. Status
**Update 2026-11-26: the fixed stars are built** (the owner answered "Go ahead": E3b and E4b applied; ADR-0124: the star block, the optional `star?` on `EphemerisBackend`, the bundled `sefstars.txt`). Where this file says the stars are not built, that is out of date. **Update 2026-11-25:** round R-4b was authorised by the owner **without fixed stars** (E3a and E4a only) and applied (`spec-edit-log.md`); the three blocks are **built: see section 9**. Sections 1 to 8 are the evidence as written (they still describe the fixed-star part, which is not built).
- Evidence step done 2026-11-24. **Round R-4b is not drafted or authorised. Nothing is built.** No ADR yet.
- Stops that need the owner before the build (contract 2.3): the licence of `sefstars.txt` (Q1), an optional star function on
  `EphemerisBackend` (Q2), which lot schools ship (Q5), the pack-version question (Q11). Everything is in section 6.
- Two findings change the plan: (1) declination needs **no interface change** (section 2d); (2) the contract's "cache key does not change with
  the blocks off" holds only if two traps are avoided (section 3, correction C2).
- Fixed stars can be split off: lots, patterns and parallels can be built first (Q12).

## 2. Evidence per block

### 2a. Lots (needs the Ascendant, so houses, so the birth place)
Closed shape: `lon = plus + add - subtract` (arcs in the order of the signs, mod 360); at night, when `reverse_at_night`, `add` and `subtract` swap.
Primary texts read: Firmicus Maternus, Mathesis (Kroll and Skutsch Latin, via Thayer; public domain); Ptolemy, Tetrabiblos (Ashmand 1822; PD); Lilly,
Christian Astrology (1647; PD; archive.org OCR); Valens, Anthology (M. Riley draft translation, GPL-2.0 repo, **text licence UNCLEAR**; Greek not read).

| Lot | Formula (day / night) | Status | Source | Ships? |
|---|---|---|---|---|
| Fortune | Asc + Moon - Sun / Asc + Sun - Moon | CONFIRMED | Firmicus IV.17 (day Sun to Moon, night Moon to Sun, added to the horoscope; Latin read) | yes |
| Fortune, no reversal | Asc + Moon - Sun day and night | CONFIRMED | Ptolemy ch. XIII "the part of Fortune" (Ashmand): "in all cases, both by night and day"; Lilly pp.143-144: reversal is what "some have used", Ptolemy's way is the consensus of his day | yes, as a school |
| Spirit (Daimon) | Asc + Sun - Moon / Asc + Moon - Sun | CONFIRMED (one primary text, draft translation) | Valens II.22 text (day: Moon to Sun; night: Sun to Moon) | yes, if Q5 accepts the citation |
| Spirit as printed by Firmicus | same arcs as Fortune | CONFLICT | Firmicus IV.18 prints Fortune's arcs. INFERENCE: his VI.45 and VI.46 (arcs from Daimon to Fortune) would be zero if Daimon equalled Fortune, so IV.18 as printed cannot be what he uses later | no |
| Eros / Love | Asc + Venus - Spirit | NOT CONFIRMED | only a translator's footnote in Valens IV.11 citing Paulus ch. 23 (not read); Wikipedia summary agrees | no |
| Necessity | Mercury and Fortune, direction disputed | CONFLICT | Valens footnote (Fortune to Mercury) vs Wikipedia (reverse) vs Firmicus VI.46 (Fortune and Daimon) | no |
| Courage, Victory | Fortune-Mars, Spirit-Jupiter | NOT CONFIRMED | Wikipedia summary only; not in Valens, Firmicus or Lilly | no |
| Nemesis | Saturn (Wikipedia) vs Moon (Firmicus VI.56, night clause only, day clause corrupt) | CONFLICT | | no |
| Marriage, Death | none | NOT CONFIRMED | not in Lilly (he says the Arabians have many other parts "of which we make very little use"), Firmicus or Valens | no |
| Firmicus "desires" and "necessity" | day: Daimon to Fortune / Fortune to Daimon; night reversed | CONFIRMED (Latin VI.45, VI.46) | the names collide with the Valens/Paulus lots of other formulas and need operands that are lots | not in the first cut |

**The pack can ship honestly: Fortune (two schools) and Spirit (one school, Valens).** Everything else stays out until a source is read; no formula was invented.
Where authors split: Fortune at night (Firmicus, Valens-era practice and the modern summary reverse; Ptolemy and Lilly 1647 do not); Spirit (Valens vs
Firmicus as printed); Eros, Necessity, Nemesis (bodies differ). Lilly 1647 has Fortune only: no Spirit, Marriage or Death.
Neither side of the Fortune split is shown to be "the common convention" by the primary texts, so it is a school and an owner choice (2.3, Q5).

**Sect rule.** Day = Sun above the horizon. No primary text read states it as a rule. Lilly defines "above the earth" as houses 12 to 7 (OCR lines
18415 and 19692 of the archive.org text; page numbers not pinned). Two rules are implementable without a backend change:
`sun-house` (the Sun is in houses 7 to 12 of the chart's own houses; the plan's wording) and `sun-horizon` ((Sun - Asc) mod 360 >= 180).
COMPUTED ONLY: they agree in all seven systems whose cusp 1 is the Ascendant (0 of 480 instants differ per system and latitude, three latitudes) and
differ in **Whole Sign in 125 of 1440 instants (8.7 percent)**: fixture D below. A true altitude test (refraction, disc) would need a new backend call;
not offered. Lots and sect are a whole-chart-frame arithmetic: in the sidereal zodiac all inputs shift by one offset, so the lot is in the chart's frame.

**Gate (5.5).** Lots use the Ascendant, so they are place-derived: with `withhold_place` the block is `unavailable` with the existing reason
`place_withheld`, without a place `location_required` (both already in `Missing`, western.ts:66-70); with no birth time `natal` is `not_computable`
and there is no block. No new code and no new egress site: the block lives inside the existing Western payload.

### 2b. Fixed stars (needs `sefstars.txt`)
- **Library.** `sweph` 2.10.3-8 exports `fixstar2_ut` (re-run: works). With the file on the ephemeris path all six test stars answer (section 5);
  without it Regulus, Algol, Aldebaran, Antares, Sirius and Fomalhaut fail with `could not find star name ...` (flag -1) but **Spica still answers**
  (the C library has built-in records for Spica and a few others), so availability must be decided by file presence, not by the error text, and
  `errorReason` (`apps/server/src/ephemeris/swiss.ts:76-83`, regex `/not found/`) would class that text as `error`. Name strings: `Name,nomenclature`
  (`Regulus,alLeo`); the name part is case-insensitive and spaces are removed, the nomenclature part after the comma is **case-sensitive**; the pair is needed because
  the file holds duplicate records. Sidereal `fixstar2_ut` is not tested.
- **The file.** Not in the repo. Upstream `aloistr/swisseph` `ephe/sefstars.txt`, 136,618 bytes, sha256 `18b0dcafbe5b7240773daba2c038a325f5b3fc4163f61e0a7f4e92abd4f517c6`
  (same at the pinned commit `cae9ecd4...` and on master). 1,360 records; no licence or copyright line; header cites S. Moshier, V. Abramov, D. Koch, SIMBAD (CDS), the
  IAU star-name list of 2017 and an ApJ paper for the Galactic Centre.
- **Licence, exact state (UNCLEAR: this is a contract 2.3 stop).** For bundling: the Swiss `LICENSE` (AGPL or Professional) names no data files; the upstream `ephe`
  folder has no licence file; the Swiss Ephemeris documentation (`doc/swisseph.htm` section 2.6 at the pinned commit, read today) says "A database of fixed stars is included
  with Swiss Ephemeris" and that `sefstars.txt` was made from the SIMBAD database in 2011 and is updated; ADR-0057 read the `ephe` folder as part of the Swiss Ephemeris but decided
  the three `.se1` files only; `docs/LICENSING.md:67-72` says "`*.se1`, `*.sef` and so on". **Against:** the third-party inputs (SIMBAD/CDS, Moshier, IAU names) carry no licence
  statement in the file; secondary pages (a library guide and a third-party site, found by search; not CDS itself) report SIMBAD as ODbL, which has share-alike terms for derived
  databases; the CDS pages tried (two) answered 404 and `astro.com` refused the connection, so no primary licence text was read. Whether the file may be shipped under the project's AGPL
  choice is a reading, not legal advice; it needs the owner's ruling and an ADR like ADR-0057.
- **Alternatives.** (A) Ship the block with the file after the owner confirms Q1: bundle by the ADR-0057 route (pinned hash in `SHA256SUMS`, provenance in `README`, licence
  and SIMBAD acknowledgement in `scripts/notices.mjs:39-42,78-81`, `docs/LICENSING.md`, `docs/ATTRIBUTION-deps.md:13`; rebuild and boot the Docker image, 5.6). (B) List the block
  unavailable (contract 6.3): `natal.fixed_stars = { status: 'unavailable', reason }`, with `needs_data_files` when the file is absent and `ephemeris_not_loaded` / `unsupported`
  on a backend without a star function; the other three blocks ship.
- **Interface change (Q2).** `EphemerisBackend` (`packages/core/src/providers/ephemeris.ts:85-106`) has no star method. The change: an **optional**
  `star?(q: { star: string; jd: number; ayanamsa: Ayanamsa | null }): StarResult` with `StarResult = { ok: true; lon; lat; mag: number; mode } | { ok: false; reason: UnavailableReason }`
  (no new reason: `needs_data_files` covers the absent file). Additive and optional, so astronomy-engine and `degradedBackend` (`:124`) are untouched; but it is a shared interface,
  hence a contract 2.3 question. The Swiss implementation sits beside `body` in `swiss.ts` (check the file first, then `sw.fixstar2_ut(name, jd, base | sidereal)`).
  Also touched: `files.ts:12` (`SWISS_DATA_NAME` does not match the name), `files.ts:45-93`, `index.ts:39-46,52-73`, `status.ts`, `bundled.test.ts`, and `swiss.ts:104`
  (a folder with only `sefstars.txt` would not set the path).
- **Star list.** The plan and contract give none. Candidates, both public domain: the **four royal stars** named by Robson, *The Fixed Stars and Constellations in Astrology* (1923), entry
  for Aldebaran, p. 120 (CONFIRMED by the OCR text, the scan page not viewed): Aldebaran, Regulus, Antares, Fomalhaut; the **fifteen Behenian stars** of Agrippa, *Three Books of Occult
  Philosophy* (Freake, 1651) II ch. XLVII (names CONFIRMED; the mapping of his descriptive names to modern stars is from Wikipedia, secondary; the Pleiades are carried by Alcyone, which
  Robson says lies within about 1 degree of the group). Wikipedia's "royal stars" article lists a different, Persian four; the two lists share only Antares: owner choice (Q4). All 16
  library strings were checked present in the file (section 4).
- **Orb.** CONFIRMED from the scan (Robson 1923 p. 103, PDF page index 96): for conjunction and opposition, **1st magnitude 7 deg 30', 2nd 5 deg 30', 3rd 3 deg 40', 4th 1 deg 30'**.
  Contract 6.3 asks for conjunction only: do not widen. Lilly's "five degrees" is a rule for significators near kingly stars of the first or second magnitude: a different rule. No
  source read gives "1 degree". The class of each star is by the file's V magnitude rounded to the nearest class (a pack author's assignment, NOT CONFIRMED against Robson's own class per star).

### 2c. Aspect patterns
Detection runs over the natal aspect list the chart already has, so **no pattern orbs are needed** (each pair uses the preset's orb for its aspect). Geometry (angles are mathematical
definitions; thresholds are the open part):

| Pattern | Geometry over aspects | Members | Constraint in the definition | Status |
|---|---|---|---|---|
| Grand trine | all three pairs trine | 3 | same element: NOT CONFIRMED, OWNER? | geometry CONFIRMED (secondary); textbook NOT CONFIRMED |
| T-square | A-B opposition; C square to both | 3 | same modality: NOT CONFIRMED, OWNER? | as above |
| Grand cross | A-C, B-D oppositions; the four sides square | 4 | same modality: Wikipedia states it, no source | CONFIRMED (secondary, Wikipedia, which cites none) |
| Yod | A-B sextile; C quincunx to both | 3 | none | Wikipedia (definition tagged "citation needed"); Hamaker-Zondag 2000 NOT read |
| Kite | grand trine plus D opposite one vertex; D sextile to the other two | 4 | sextiles part of it: OWNER? | NOT CONFIRMED (web only) |
| Mystic rectangle | A-C, B-D oppositions; A-B, C-D sextile; B-C, D-A trine | 4 | none | NOT CONFIRMED (web only) |
| Stellium | cluster | 3 or 4 | by sign, by house or by a span of 8 to 10 degrees (popular press) | NOT CONFIRMED; OWNER? |

No textbook (Brady, Hamaker-Zondag, Jones) was reached, so **no pattern threshold is CONFIRMED by two sources**. Findings that shape the design (COMPUTED ONLY, a reference
detector in the scratchpad): (1) the quincunx is `kind: minor`, so with `minor_aspects` off a yod can never be found: list it as not searched (`aspect_not_in_use`: a reason inside `natal.patterns`, not a `ChartErrorCode`, so "Codes: existing only" holds; it needs en, zh-CN and zh-TW strings in `western-render.ts`) instead of
silently absent; (2) a grand cross contains four T-squares and a kite contains a grand trine: a `suppresses` rule is needed; (3) a window stellium overlaps itself (bodies at 100, 104,
109, 112 give two groups of three for a 10-degree window), a one-sign stellium does not; (4) the natal aspect list includes the angles, so whether a pattern may use Ascendant, MC or
Vertex is a default to choose (angles are place-derived: with `place_withheld` there are none anyway). Proposal: the pack carries every threshold as editable data with its source label
(section 4); the owner decides Q9.

### 2d. Declination parallels (no interface change needed)
- Definitions (CONFIRMED, secondary: two web articles; the traditional authors they name were not read): parallel = equal declination on the same side of the equator;
  contraparallel = equal magnitude on opposite sides. Orb: **1 degree is NOT CONFIRMED** (secondary only; one source uses 1 deg 12 min; no textbook read). Robson p. 103 uses
  "conjunction and parallel" for stars with the magnitude orbs, not for planet pairs.
- **Declination is absent today and the backend does not carry it** (`BodyResult`, `ephemeris.ts:58-69`: `lon`, `lat`, `speed`, `mode`; `BodyPosition`, `western.ts:72-90`: none).
  **But it follows from `lon`, `lat` and the obliquity**: sin d = sin b cos e + cos b sin e sin l. COMPUTED ONLY, ten bodies at six instants (1900 to 2100): Swiss `lon`/`lat` with the
  **true** obliquity reproduce `SEFLG_EQUATORIAL` exactly (0.00"); with the **mean** IAU 2006 obliquity (84381.406" - 46.836769" per century ..., coefficients as in ERFA `eraObl06`,
  citing Hilton et al. 2006) the error is at most **8.6"** (nutation in obliquity); astronomy-engine's own `lon`/`lat` with the mean obliquity are within 8.6" of astronomy-engine's equatorial
  vector and within 23.0" of Swiss's. The two backends disagree on an outer planet's declination by up to **18.4"** (Saturn, Uranus, Neptune; the collector's "about 1 arcsecond" was
  Sun, Moon and Mars at one instant only); Swiss files versus Moshier: 0.67". All of that is under 0.01 degree against a 1-degree orb.
- **So S3 is small, additive and core-only: no `BodyResult` change, no backend change.** `skyAt` in `western.ts` computes the declination from the raw `r.lon` and `r.lat` (not the
  payload's values rounded to 0.01), adding the ayanamsa back to `lon` in sidereal mode, and the south node uses `lon + 180`, `-lat`. The only owner question is the obliquity (Q3).
- **Out of bounds** (declination larger in absolute value than the obliquity): J2000 mean obliquity 23 deg 26' 21.406" (CONFIRMED: ERFA `obl06.c`, read today; the USNO table was
  not opened); it falls 46.84" per century (23.569 deg in year 1000, 23.310 in 3000, the provider's span). **Trap, COMPUTED ONLY:** the Sun's declination at the 2026 June solstice is 23.43793,
  above a fixed 23 deg 26' (23.43333) and above the 2026 mean obliquity (23.43584); only the true obliquity (23.43798) and the J2000 value (23.43928) keep it in bounds, and the J2000 value
  fails for the Sun in the years far from 2000. The Sun cannot be out of bounds by definition, so the recommended default excludes it from the test (Q7).
- Which bodies: the plan names none; recommended the ten planets (nodes and angles have no source either way).

## 3. Byte-identity plan (contract 6.3)
With all four options off the payload and Markdown are byte-identical, and the provider version and `cacheKey` do not change. What it takes (read from `western.ts`, `western-data.ts`):
- **Options.** Add `lots`, `fixed_stars`, `patterns`, `parallels` (each `boolean | undefined`) and, only if the owner agrees, `lot_set`, `sect_rule`, `star_set` (string ids) to `ProviderOptions`
  (`providers/types.ts`). `resolveWesternOptions` adds each to `o` **as a conditional spread** in the style of `withhold_place` (`western.ts:299`: `...(opts.lots === true && { lots: true })`), because
  `o` is `JSON.stringify`-ed into the key (`:641`). A wrong type is `OPTION_INVALID` (`bad(key)`). The same goes for payload `options` (only when on).
- **Payload.** The blocks are **new keys under `natal`**, present only when their option is on (absent, not null): `natal.lots`, `natal.fixed_stars`, `natal.patterns`, `natal.parallels`, each
  `{ status: 'ok', ... }` or `{ status: 'unavailable', reason: Missing }`. Their names go in `labels` under new keys, only when on. Lots and stars never enter `natal.aspects`, `bodies` or `angles`.
  Declinations live in `natal.parallels`, not in `BodyPosition`. Do not touch `'w2'` (`:647`) or the provider version.
- **cacheKey.** (1) `hashOf` (`:617`) hashes `JSON.stringify(data)` of the whole `WesternData`; adding the new tables to `WesternData` changes the hash for **every** chart. Hash a shallow copy without the
  new keys (`const { lots, stars, patterns, parallels, ...legacy } = data`), which keeps today's order (`aspects, presets, bodies` in both the defaults and the reader), and append a block's table hash only
  when that block is on. (2) `opts.chart_pack` (`id@version`) is in the key (`:641`) and in the payload `options.pack` (`:601`); the server passes `western-astrology@1.0.0` (`chart-packs.ts:60-62`) and six
  existing lines pin that string (`chart-options.test.ts:193,316,344,471,538`, `charts-houses.test.ts:392`). So **the pack `version` stays 1.0.0** (a boot-time refresh of a built-in with new content under the same
  version installs without conflict: the conflict rule in `apps/server/src/packs/install.ts` is skipped for `source: 'builtin'`); a bump to 1.1.0 changes the key and `options.pack` and moves those six asserts, which is a
  stop (5.9.8). The pack hash recorded for a snapshot changes because the data files change; say so in the ADR. See Q11, C2.
- **Settings layer (checked).** `chartKeyHead` (`chart.ts:123-127`) holds id, version, library versions, as-of and tz: no options; a snapshot stores only `inputHash`, the sha256 of the key (`snapshot.ts:21`). But the server forwards every Western
  setting **including defaults** to `ProviderOptions` (`apps/server/src/context/chart-options.ts:67-76`; `defined()` drops only null and undefined), and `domain/settings.ts` holds the defaults (`:158-168`, `minor_aspects: false` and so on).
  So the new Settings fields (`lots`, `fixed_stars`, `patterns`, `parallels`, and `lot_set`, `sect_rule`, `star_set` if kept) must be **optional with no Zod default and no entry in the defaults object**, passed only when the person sets them:
  a default would add `lots: false` to every option set and change the expected `GET /api/settings` output. The `=== true` conditional spreads above are the second guard.
- **Section keys.** `readWesternData` scans every file for the top-level keys `aspects`, `presets`, `bodies` (`section()`): the new files use other top-level keys (`lots`, `sect`, `lot_sets`, `stars`,
  `star_orbs`, `star_sets`, `patterns`, `clusters`, `parallels`), and (proposed) **a block's table is read at compute time only when its option is on**, so a bad table cannot fail a chart with the block off (the loader's install-time check still validates every table). A pack that gives none keeps
  the built-in defaults (as for the old three).
- **Files.** `western-data.ts` (readers, row cap 64, operand and star-name checks, `readWesternData` and `westernDataProblems`), `western-defaults.ts` (same data; `western-data.test.ts` compares YAML with
  the defaults and its `files()` helper must list the three new files), `western.ts` (options, blocks, key), `western-render.ts` (new sections after the existing ones, only when present),
  `packages/packs/methods/western-astrology/method.yaml` (`data:` list: three new files; version unchanged), `chart-options.test.ts` and `fixtures/providers/golden/western*.md` (unchanged: the proof).
  `docs/CHART-DATA-PACKS.md` has **no Western section today** (it documents ziwei and bazi, as contract 5.6 says); the build adds one. The `parallels` data lives in `patterns.yaml` (the contract lists three files).
- **Tests.** Existing fixtures and the 22 provider test files unchanged; each block off gives a payload and Markdown deep-equal to today's; a block on changes the key; hostile tables (reserved key,
  oversized table, bad id, an operand that does not exist or is a later lot, a star name outside the regex, a pattern edge naming a missing aspect) give `CHART_DATA_INVALID`; the gate matrix for lots.

## 4. Draft pack files (not written to `packages/`)
Style of the existing Western files. Names are English only: zh-CN and zh-TW names go through `docs/WORDING-REVIEW.md` for a native reader (contract 5.8). Rows marked UNCONFIRMED must not be built until
the owner answers the question named in the comment.

`lots.yaml`
```yaml
# Lots (Arabic parts). Closed shape: lon = plus + add - subtract, arcs in the order of the signs, mod 360. At night, when
# `reverse_at_night` is true, `add` and `subtract` swap. Operands: a body or angle id of bodies.yaml, or the id of a lot listed
# EARLIER in this file (so no circle). Every lot needs the Ascendant (houses), so it is omitted without the birth place.
# Only lots with a source that was read are here. Not shipped (no confirmed formula): eros, necessity, courage, victory, nemesis, marriage, death.
source: "Lots: Firmicus Maternus, Mathesis (Kroll-Skutsch Latin), Ptolemy, Tetrabiblos (Ashmand 1822), Lilly, Christian Astrology (1647): public domain. Valens, Anthology (Riley draft): formula only, text licence UNCLEAR."
sect:
  default: sun-house
  source: "Sect rules: pack rules, NOT CONFIRMED in a primary text. Lilly 1647 defines 'above the earth' as houses 12 to 7."
  rules:
    - { id: sun-house, names: { en: "Sun in houses 7 to 12" }, source: "The plan, 6.4: day or night from the Sun's house." }
    - { id: sun-horizon, names: { en: "Sun above the horizon (Ascendant test)" }, source: "(Sun - Asc) mod 360 >= 180; differs from sun-house only in Whole Sign. OWNER? Q6" }
lots:
  - id: fortune
    names: { en: Lot of Fortune }
    plus: asc
    add: moon
    subtract: sun
    reverse_at_night: true
    source: "Firmicus Maternus, Mathesis IV.17 (Kroll-Skutsch Latin, public domain): day Sun to Moon, night Moon to Sun, from the horoscope."
  - id: fortune-fixed
    names: { en: Lot of Fortune (same formula by day and night) }
    plus: asc
    add: moon
    subtract: sun
    reverse_at_night: false
    source: "Ptolemy, Tetrabiblos, ch. XIII (Ashmand 1822, public domain): 'in all cases, both by night and day'. Lilly, Christian Astrology (1647) pp. 143-144 (public domain): the consensus of his day."
  - id: spirit
    names: { en: Lot of Spirit }
    plus: asc
    add: sun
    subtract: moon
    reverse_at_night: true
    source: "Valens, Anthology II.22 (M. Riley draft translation; text licence UNCLEAR, only the formula is used). Firmicus IV.18 as printed gives Fortune's arcs: not used. OWNER? Q5"
lot_sets:            # the person picks one; the one marked default is used otherwise
  # source: pack grouping of the schools above (Q5)
  - { id: reversed, default: true, names: { en: "Reversed at night (Firmicus, Valens)" }, lots: [fortune, spirit] }
  - { id: ptolemy-lilly, names: { en: "Ptolemy and Lilly" }, lots: [fortune-fixed] }
```

`fixed-stars.yaml`
```yaml
# Fixed stars. `lib` is the name string passed to the Swiss Ephemeris star file (sefstars.txt): "Name,nomenclature", the part after the comma is
# case-sensitive. It reaches a native library, so it is checked with ^[A-Za-z][A-Za-z0-9 ]{0,31},[A-Za-z0-9]{2,8}$ and is not a display name.
# `v` is the V magnitude in sefstars.txt (a fact); `class` is the pack author's magnitude class: v rounded to the nearest class, at least 1. UNCONFIRMED against Robson's own class.
# At most 64 rows. Needs sefstars.txt (Q1, Q2); without it the block is listed unavailable.
source: "Star data: Swiss Ephemeris sefstars.txt (Astrodienst AG; compiled from S. Moshier, V. Abramov, D. Koch, SIMBAD at CDS): licence UNCLEAR, Q1. V magnitudes are from that file. Orbs: Robson (1923), public domain."
star_orbs:
  - id: robson-1923
    default: true
    names: { en: "Robson (1923), by magnitude class" }
    orbs: { 1: 7.5, 2: 5.5, 3: 3.6667, 4: 1.5 }   # 7 30', 5 30', 3 40', 1 30'
    source: "Robson, The Fixed Stars and Constellations in Astrology (1923) p. 103, read on the scan: for conjunction and opposition; used here for the conjunction only."
stars:
  - { id: aldebaran, lib: "Aldebaran,alTau", v: 0.86, class: 1, names: { en: Aldebaran } }
  - { id: regulus, lib: "Regulus,alLeo", v: 1.4, class: 1, names: { en: Regulus } }
  - { id: antares, lib: "Antares,alSco", v: 0.91, class: 1, names: { en: Antares } }
  - { id: fomalhaut, lib: "Fomalhaut,alPsA", v: 1.16, class: 1, names: { en: Fomalhaut } }
  - { id: algol, lib: "Algol,bePer", v: 2.12, class: 2, names: { en: Algol } }
  - { id: alcyone, lib: "Alcyone,etTau", v: 2.87, class: 3, names: { en: Alcyone (Pleiades) } }   # carries the Pleiades group
  - { id: capella, lib: "Capella,alAur", v: 0.08, class: 1, names: { en: Capella } }
  - { id: sirius, lib: "Sirius,alCMa", v: -1.46, class: 1, names: { en: Sirius } }
  - { id: procyon, lib: "Procyon,alCMi", v: 0.37, class: 1, names: { en: Procyon } }
  - { id: alkaid, lib: "Alkaid,etUMa", v: 1.86, class: 2, names: { en: Alkaid } }
  - { id: algorab, lib: "Algorab,deCrv", v: 2.94, class: 3, names: { en: Algorab } }
  - { id: spica, lib: "Spica,alVir", v: 0.97, class: 1, names: { en: Spica } }
  - { id: arcturus, lib: "Arcturus,alBoo", v: -0.05, class: 1, names: { en: Arcturus } }
  - { id: alphecca, lib: "Alphecca,alCrB", v: 2.24, class: 2, names: { en: Alphecca } }
  - { id: vega, lib: "Vega,alLyr", v: 0.03, class: 1, names: { en: Vega } }
  - { id: deneb-algedi, lib: "Deneb Algedi,deCap", v: 2.83, class: 3, names: { en: Deneb Algedi } }
star_sets:           # Q4: the person picks one
  - id: royal
    default: true
    names: { en: "Royal stars (Robson 1923, p. 120)" }
    source: "Robson (1923) p. 120, entry for Aldebaran, from the OCR text (scan page not viewed): the four named there."
    stars: [aldebaran, regulus, antares, fomalhaut]
  - id: behenian
    names: { en: "Behenian stars (Agrippa 1651, II.XLVII)" }
    source: "Agrippa, Three Books of Occult Philosophy (Freake 1651) II ch. XLVII, public domain: names. Mapping of his descriptive names to stars: Wikipedia, secondary."
    stars: [algol, alcyone, aldebaran, capella, sirius, procyon, regulus, alkaid, algorab, spica, arcturus, alphecca, antares, vega, deneb-algedi]
```

`patterns.yaml` (also carries the `parallels` data)
```yaml
# Aspect patterns, detected over the natal aspect list the chart already has: each edge uses the active orb preset (no pattern orbs). A pattern
# whose aspects are not in use (the quincunx is minor) is listed as not searched. Nodes are interchangeable, so a match is a set of bodies.
# GEOMETRY ONLY: no textbook was reached, thresholds below are UNCONFIRMED (Q9). `suppresses` hides a smaller pattern wholly inside this one.
source: "Pattern geometry: mathematical definitions as given by Wikipedia (secondary); no textbook was reached, so every threshold here is UNCONFIRMED (Q9). The parallels orb: two web articles (secondary), UNCONFIRMED (Q8). Obliquity: IAU 2006 (Hilton et al. 2006) as in ERFA obl06."
patterns:
  - { id: grand-trine, names: { en: grand trine }, nodes: [a, b, c], edges: [[a, b, trine], [b, c, trine], [a, c, trine]] }
  - { id: t-square, names: { en: T-square }, nodes: [a, b, c], edges: [[a, b, opposition], [a, c, square], [b, c, square]] }
  - id: grand-cross
    names: { en: grand cross }
    nodes: [a, b, c, d]
    edges: [[a, b, square], [b, c, square], [c, d, square], [d, a, square], [a, c, opposition], [b, d, opposition]]
    suppresses: [t-square]
  - { id: yod, names: { en: yod }, nodes: [a, b, c], edges: [[a, b, sextile], [a, c, quincunx], [b, c, quincunx]] }
  - id: kite
    names: { en: kite }
    nodes: [a, b, c, d]
    edges: [[a, b, trine], [b, c, trine], [a, c, trine], [d, a, opposition], [d, b, sextile], [d, c, sextile]]   # the two sextiles: OWNER? (some definitions stop at the opposition)
    suppresses: [grand-trine]
  - id: mystic-rectangle
    names: { en: mystic rectangle }
    nodes: [a, b, c, d]
    edges: [[a, b, sextile], [b, c, trine], [c, d, sextile], [d, a, trine], [a, c, opposition], [b, d, opposition]]
# Not required by any pattern here: the same element or modality (NOT CONFIRMED; would be `same: element` or `same: modality` per pattern).
include_angles: false            # whether Ascendant, MC and Vertex may be members. OWNER? default chosen by the pack author, no source.
clusters:
  - { id: stellium, names: { en: stellium }, by: sign, min_bodies: 3, source: "UNCONFIRMED: no textbook; some use a span of 8 to 10 degrees (popular press), which overlaps itself." }
parallels:                       # declination parallels and contraparallels, natal only
  source: "UNCONFIRMED: orb 1 degree from two web articles (secondary), no textbook; boundary from the IAU 2006 mean obliquity (ERFA obl06), not from a textbook."
  orb: 1                         # inclusive, rounded to 0.01 like the aspect orbs. Q8
  bodies: [sun, moon, mercury, venus, mars, jupiter, saturn, uranus, neptune, pluto]
  out_of_bounds: { boundary: mean-obliquity, exclude: [sun] }   # boundary: mean-obliquity (IAU 2006, ERFA obl06 coefficients) | j2000 | fixed 23.4333. Q7
```

`method.yaml` (draft additions; `version` stays `1.0.0`, Q11). `sefstars.txt` lives in `apps/server/ephemeris-data/`, not in the pack, so the pack stays CC0.
```yaml
data: [./aspects.yaml, ./orbs.yaml, ./bodies.yaml, ./lots.yaml, ./fixed-stars.yaml, ./patterns.yaml]
license:
  spdx: "CC0-1.0"
  note: "(existing note) Lot formulas, pattern geometry, star names and orbs are facts; sources: Firmicus (Kroll-Skutsch), Ptolemy (Ashmand 1822), Lilly (1647), Agrippa (Freake 1651), Robson (1923), all public domain. Star positions come from the Swiss Ephemeris star file, which is not part of this pack."
```

## 5. Fixtures
**Lots.**

| Id | Inputs | Steps | Result | Status |
|---|---|---|---|---|
| L1 | Lilly 1647 pp. 143-144 worked example: Asc 23 deg 27' Leo = 143.4500, Moon 21 deg 18' Virgo = 171.3000, Sun 4 deg 18' Aries = 4.3000 (the sign glyphs are OCR, read from the numbers) | Moon - Sun = 167.0000 (5 signs 17 deg); + Asc = 310.4500 | Fortune 10 deg 27' Aquarius, as Lilly prints. By the horizon test the Sun is above (220.85 >= 180): a day chart, so both schools agree | CONFIRMED (Lilly 1647, OCR) |
| LA | 2000-01-01 12:00 UT, Greenwich (51.4779 N, 0.0015 W), Placidus, tropical: Sun 280.3689, Moon 223.3238, Asc 24.2629; Sun in house 10 (day) | Moon - Sun = 302.9548; Sun - Moon = 57.0452 | Fortune 24.2629 + 302.9548 = 327.2177 (Aq 27.22). Spirit 24.2629 + 57.0452 = 81.3081 (Ge 21.31) | COMPUTED ONLY |
| LB | 2000-01-01 00:00 UT, same place: Sun 279.8592, Moon 217.2933, Asc 187.0283; Sun in house 4 (night) | Moon - Sun = 297.4341; Sun - Moon = 62.5659 | Fortune reversed 187.0283 + 62.5659 = 249.5942 (Sg 9.59); Fortune fixed 187.0283 + 297.4341 - 360 = 124.4624 (Le 4.46); Spirit (night) 124.4624 | COMPUTED ONLY |
| LD | 2000-01-01 16:45 UT, same place: Sun 280.5707, Moon 225.7002, Asc 110.5114; (Sun - Asc) mod 360 = 170.059; Sun in house 6 (Placidus), house 7 (Whole Sign) | by `sun-horizon` and by Placidus: night; by Whole Sign `sun-house`: day | night: Fortune 165.3820 (Vi 15.38); day: 55.6409 (Ta 25.64). The sect rule moves the lot by 109.7 degrees | COMPUTED ONLY |

Values: `sweph` 2.10.3-8 with the three bundled files (`SEFLG_SWIEPH`); the lot arithmetic was redone separately in Python. Rounded to 0.01 in a test (the payload rounds so).

**Fixed stars** (COMPUTED ONLY for the library; the file's catalogue values are CONFIRMED). `fixstar2_ut`, JD 2451545.0 (2000-01-01 12:00 UT), default flags (Moshier, speed; flag 260), ecliptic of date; with the
Swiss planet files (flag 258) the values agree to 0.0001 degree. Reference: the file's own ICRS RA/Dec (`sefstars.txt` lines 64-70), converted here to the J2000 ecliptic (mean obliquity 84381.406") and compared with the
library called with J2000, no aberration, no nutation, no deflection flags: differences below, in arcseconds. The file's positions equal the infobox values on Wikipedia, which cites van Leeuwen 2007
(Hipparcos new reduction; the paper was not read, pointer only). No published apparent position of date was compared.

| Star (`lib`) | Longitude | Latitude | Lon speed (deg/day) | J2000 check (lon", lat") |
|---|---|---|---|---|
| Regulus,alLeo | 149.829040 | +0.464813 | 0.000117 | +0.04, +0.01 |
| Spica,alVir | 203.836145 | -2.054285 | 0.000139 | +0.02, +0.02 |
| Algol,bePer | 56.168193 | +22.430076 | -0.000036 | -0.03, -0.01 |
| Aldebaran,alTau | 69.790320 | -5.467602 | -0.000012 | -0.02, -0.02 |
| Antares,alSco | 249.753425 | -4.569717 | 0.000093 | +0.01, +0.01 |
| Sirius,alCMa | 104.085307 | -39.605066 | 0.000046 | +0.06, -0.24 (parallax, inferred) |

Test shape: one case per row, the conjunction test is a synthetic planet longitude `star longitude + (class orb - 0.01)` (hit) and `+ (class orb + 0.01)` (miss); a case with no file expects `needs_data_files`
for all six (and Spica must also be listed unavailable, not shown).

**Patterns** (COMPUTED ONLY: the reference detector; longitudes in degrees, `modern` preset orbs: trine 8, square 7, sextile 5, quincunx 3, opposition 8; minor aspects on unless stated).

| Case | Longitudes | Expected |
|---|---|---|
| grand trine, exact / near | 10, 130, 250 / 10, 130.5, 252 | grand trine of the three |
| T-square, exact / near / miss | 0, 180, 90 / 0, 178, 92 / 0, 180, 100 | T-square / T-square / none (the arm is 10 off a square, limit 7) |
| grand cross | 0, 90, 180, 270 | grand cross only (the four T-squares are suppressed) |
| yod, exact / near | 0, 60, 210 / 0, 59, 208 | yod; with `minor_aspects` off: not searched, `aspect_not_in_use` |
| kite | 0, 120, 240, 180 | kite only (the grand trine is suppressed) |
| mystic rectangle | 0, 60, 180, 240 | mystic rectangle |
| stellium | 100, 104, 109, 112, 200 | by sign (min 3): one stellium of the four (all in Cancer); by a 10-degree window: two overlapping groups (0,1,2) and (1,2,3); by an 8-degree window: (1,2,3) only |

**Parallels** (hand-worked; the orb is `abs(difference)`, rounded to 0.01, inclusive; a side is north when the declination is >= 0).

| Declinations | Result |
|---|---|
| +20.60, +20.15 | parallel, orb 0.45 |
| +20.60, -20.30 | contraparallel, orb 0.30 |
| +10.00, +11.00 / +10.00, +11.01 | parallel, orb 1.00 (edge, in) / none |
| +0.30, -0.40 | not a parallel (opposite sides); contraparallel, orb 0.10 |
| 23.50 against boundary 23.4358 / 23.40 | out of bounds / in bounds |

COMPUTED ONLY, a **Swiss, server-side fixture**: 2026-11-24 12:00 UT, Swiss files, declination derived as the build will derive it (backend `lon`, `lat` and the IAU 2006 mean obliquity 23.43578): Sun -20.6011, Moon +25.1217,
Mercury -13.7161, Venus -9.2205, Mars +13.6861, Jupiter +13.4208, Saturn +0.8419, Uranus +20.7497, Neptune -0.6073, Pluto -23.5236. With orb 1: parallel Mars-Jupiter 0.2653; contraparallel Sun-Uranus 0.1486, Mercury-Mars 0.0300,
Mercury-Jupiter 0.2953, Saturn-Neptune 0.2346. Out of bounds (mean obliquity, Sun excluded): Moon and Pluto (also under 23.4333 and 23.4393). The test asserts the **set of pairs and their kinds exactly** and each orb only to +-0.01.
**Rounding-edge cases:** Mars-Jupiter, Mercury-Jupiter and Saturn-Neptune sit within 0.0004 of a 0.005 edge, so their rounded values (0.27, 0.30, 0.23) are not asserted; with astronomy-engine's own `lon`/`lat` Saturn-Neptune is 0.2381 and rounds to 0.24
(its Neptune declination differs from Swiss by up to 13"). Do not "fix" a correct build to match a rounded value. Declination errors against the library's own equatorial output are in 2d.

## 6. Open questions for the owner
1. **`sefstars.txt` licence and bundling (contract 2.3 stop).** (a) Rule that the star file is part of the Swiss Ephemeris (docs section 2.6) and bundle it by the ADR-0057 route, accepting the SIMBAD/ODbL
   question; (b) bundle only after a primary CDS/SIMBAD licence is read; (c) no fixed stars. Recommended: (b), meanwhile list the block unavailable. Otherwise: (a) lets MM.4b ship stars in one round; (c) drops the star files and Q2, Q4, Q10.
2. **Star function on `EphemerisBackend` (2.3, an interface).** (a) An optional `star?` method as in 2b; (b) a separate star module outside the backend. Recommended: (a). Otherwise (b) duplicates the backend/degraded wiring and the cache key must carry the star data by hand.
3. **Declination.** (a) Compute in core from `lon`, `lat` and the mean obliquity (no interface change, at most 8.6" off); (b) the true obliquity (exact, needs nutation in core); (c) add declination to `BodyResult` (a second `calc_ut` per body, the interface change the contract feared).
   Recommended: (a). Otherwise (c) is a 2.3 stop and a Swiss cost per body.
4. **Star set.** (a) Royal four (Robson), default, plus the Behenian fifteen as a second set; (b) royal four only; (c) another list (the Persian four on Wikipedia; Lilly's kingly stars). Recommended: (a). The pack lets the person swap it anyway.
5. **Lots.** (a) Fortune (reversed at night, default; fixed by day and night as the second set) and Spirit (Valens); (b) Fortune only (Spirit rests on one draft translation of unclear licence); (c) add Firmicus's desires and necessity lots after the Spirit question.
   Recommended: (a); Eros, Necessity, Courage, Victory, Nemesis, Marriage, Death wait for a source. If you prefer (b) the pack has no Valens dependency at all.
6. **Sect rule.** (a) `sun-house` (the plan's wording; default); (b) `sun-horizon` (the same in seven house systems, a true horizon test in Whole Sign); (c) both selectable. Recommended: (c) with (a) default. Otherwise a Whole Sign chart can call a Sun below the horizon "day" in 8.7 percent of instants.
7. **Out-of-bounds boundary.** (a) Mean obliquity of date, Sun excluded; (b) fixed 23 deg 26'; (c) J2000 value. Recommended: (a). With (b) or (c) the Sun can be flagged at a solstice or in distant years.
8. **Parallel orb.** (a) 1 degree, labelled "secondary sources only"; (b) hold the block until a textbook is read. Recommended: (a) as an editable pack value.
9. **Pattern thresholds.** (a) Patterns use the preset's aspect orbs, stellium by sign (min 3), no element or modality rule, angles excluded, kite includes its sextiles, yod not searched when minor aspects are off; (b) any of these differently. Recommended: (a);
   it needs no unsourced number. Otherwise add `max_orb`, `same` or a span to the pack.
10. **Star orb.** (a) Robson by class (7.5, 5.5, 3.67, 1.5), conjunction only, default; (b) add a tighter preset the owner names (no source read gives 1 degree). Recommended: (a).
11. **Pack version.** (a) Keep `western-astrology` at 1.0.0 (key and `options.pack` unchanged, the six pinned asserts stay); (b) bump to 1.1.0 (the key, `options.pack` and those six asserts change: a 2.3 stop). Recommended: (a).
12. **Release in parts.** (a) One round R-4b, built in two steps: lots, patterns, parallels first (no interface or licence stop if Q3 is (a)), fixed stars after Q1 and Q2; (b) one release. Recommended: (a).

## 7. Contract corrections (verified against the files; none applied)
- **C1 (6.3, line 342).** Old: `the astronomy fallback lacks it, so the block is listed unavailable there with \`EPHEMERIS_UNAVAILABLE\`)`. New: `the astronomy fallback lacks it, so the block is listed unavailable there with the payload reason
  \`unsupported\` (\`ephemeris_not_loaded\` when the Swiss backend failed to load), and \`needs_data_files\` when \`sefstars.txt\` is absent: the \`Missing\` reasons of \`western.ts\`, never the thrown code \`EPHEMERIS_UNAVAILABLE\`, which fails the whole chart (\`western.ts:530\`) and is not a per-block state`.
  Why: `EPHEMERIS_UNAVAILABLE` is a `ChartError` mapped by `REASON` (`charts.ts:80`); items missing from a chart use `Missing` (`western.ts:66-70`). "Codes: existing only" (line 345) stays true.
- **C2 (6.3, line 339).** Old: `The recorded pack version and hash may change if the pack changes (state it in the ADR); the provider version and the cache key do not change with the blocks off.`
  New: `The pack version stays 1.0.0: \`opts.chart_pack\` is part of the cache key (\`western.ts:641\`) and of \`options.pack\`, and six existing assertions pin \`western-astrology@1.0.0\` (\`chart-options.test.ts:193,316,344,471,538\`, \`charts-houses.test.ts:392\`). \`hashOf\` hashes only the three existing sections, plus the table of each block that is on. The recorded pack hash changes (state it in the ADR); a version bump is an owner decision (2.3).`
  Why: as written the two halves of the sentence contradict each other, and adding tables to `WesternData` changes `hashOf` for every chart.
- **C3 (6.3, line 342, an update).** Old: `which is not bundled and **has not been tested with the file present**`. New: `which is not bundled. Tested 2026-11-24 with the file from the pinned commit: \`fixstar2_ut\` works (flag 260 or 258); without the file five of six test stars fail but Spica answers from a built-in record, so availability is decided by file presence`.
- **C4 (6.3, line 343, an update).** Old: `check whether the backend's body result carries declination; if not, adding it is an interface change`. New: `the body result carries no declination; it is computed in core from \`lon\`, \`lat\` and the IAU 2006 mean obliquity (at most 8.6" from the library's own equatorial output), so no \`BodyResult\` or backend change is needed; the obliquity choice goes to the owner`.
- **Dropped collector claims (phantom: the files do not contain them; grep of `mm-contracts.md`, `more-methods.md`, `mm-spec-proposal.md`, no hit).** "The contract's Brady title is wrong" (no "Brady" or "Eagle"), "the contract's Agrippa translator is Tyson" (no "Tyson", "Agrippa"),
  "the contract's four royal stars are Regulus, Aldebaran, Antares, Fomalhaut" (no "royal", "Fomalhaut"), "the contract attributes Spirit, Marriage and Death to Lilly" (no "Lilly"). Those premises came from the collectors' briefs. The collector's note that the royal four have no
  confirmed origin is also superseded: Robson 1923 names them. Do not raise any of these again.

## 8. What was not verified; licence notes
**Not verified.**
- Valens in Greek (Pingree), Paulus Alexandrinus, Brennan, Dykes, Hamaker-Zondag, Jones, Brady, the traditional parallel authors: not read; every "NOT CONFIRMED" above stays so until a library check.
- The Lilly worked example's sign glyphs and the lines used for "above the earth" are OCR; page numbers beyond pp. 143-144 are not pinned. Robson p. 120 (royal stars) is OCR text only; Robson p. 103 was read on the scan.
- Agrippa's descriptive star names mapped to modern stars (only Wikipedia); Robson's class for each star.
- Sidereal `fixstar2_ut`; `SEFLG_SWIEPH` with no `.se1` in the path; sequential-number names; a published apparent star position of date. The Swiss versus astronomy-engine gap (18.4") was measured, not explained.
- The astro.com licence page (connection refused) and any CDS/SIMBAD licence page (404); the USNO obliquity table (the value comes from ERFA, the standard-library mirror of IAU SOFA).
- No code, YAML or test was added to the repo, the draft YAML was only parsed; the Docker image was not rebuilt; `corepack pnpm check` was not run (nothing changed).

**Licence notes.**
- Swiss Ephemeris stays under the AGPL option (`docs/LICENSING.md`). Credit string already in use: "Swiss Ephemeris, (c) Astrodienst AG, <https://www.astro.com/swisseph/>". If the star file ships, add: "Fixed-star data: Swiss Ephemeris `sefstars.txt`
  (Astrodienst AG), compiled from S. Moshier, V. Abramov, D. Koch and the SIMBAD database, CDS, Strasbourg" and the CDS request: "This research has made use of the SIMBAD database, operated at CDS, Strasbourg, France" (Wenger et al. 2000, A&AS 143, 9).
  `docs/ATTRIBUTION-deps.md:13` still says the project licence is `AGPL-3.0-only`; `docs/LICENSING.md` and ADR-0059 say `AGPL-3.0-or-later` (an agent-owned file, left for the owner's say).
- Public domain (age): Firmicus (Kroll-Skutsch Latin, via Thayer), Ptolemy (Ashmand 1822), Lilly 1647, Agrippa (Freake 1651; the Esoteric Archives transcription's own licence is UNCLEAR: the pack uses the names only), Robson 1923 (public domain in the US; other jurisdictions not checked).
  Wikipedia is a pointer only. The obliquity coefficients are scientific facts (IAU 2006, Hilton et al. 2006), read from ERFA's `obl06.c` (BSD-style, derived from IAU SOFA); no code was copied.
- **Valens, Riley draft (UNCLEAR).** The GPL-2.0 is the repo's licence, not stated for the translator's text. **The pack should not depend on it**: it uses only the formula (a fact) with the citation "Anthology II.22", no quotation and no
  paraphrase of the translation. Spirit is the one lot that rests on it; Fortune does not (Q5 option (b) removes the dependency). Do not copy the draft's text anywhere.
- Never used or named: any commercial astrology or divination API, SDK or its site. Search results from such vendors appeared and were not opened.

## 9. Build (2026-11-25)

Decisions and deviations: `docs/adr/0121-mm4b-western-extra-blocks.md`. SPEC 12.4 and 12.8 (R-4b E3a, E4a) are the text built to. **Fixed stars are not built** (no option, no pack file, no backend function).

### What exists
| Area | Where |
|---|---|
| Core | `packages/core/src/providers/western-lots.ts`, `western-patterns.ts`, `western-parallels.ts`, `western-declination.ts`; `western.ts`, `western-data.ts`, `western-defaults.ts`, the western options and the `charts.western` settings keys; `docs/CHART-DATA-PACKS.md` |
| Pack | `lots.yaml` and `patterns.yaml` added to `packages/packs/methods/western-astrology/` (version stays 1.0.0; `method.yaml` data list) |
| Server | `context/chart-options.ts`, `chart-packs.ts`, `charts.ts` (variables, `chartText`), `snapshots.ts` and the sky paths (`skyOptions()`), `mcp/tools-entities.ts`, `learn/routes.ts`, `packs/chart-choices.ts` (`lot_sets`, `sect_rules`) |
| Web | `charts/WesternBlocks.svelte`, `payload.ts`, `settings/ChartsForm.svelte`, Composer variables, `composer.varReason` `block_off`; 34 `charts.we.*` keys, 11 `charts.set.*` keys |
| Tests | core: `western-blocks-off.test.ts` (byte identity, 12 charts) and block tests; server: `western-blocks-{gate,switch,settings,identity}.test.ts` (91); web: tab, form, payload and Composer tests and the no-blocks HTML baselines; `packages/packs/western-blocks-pack.test.ts` (16); `e2e/tests/mm-western-blocks.spec.ts` (13); `scripts/docker-western-blocks-smoke.mjs` |

### Proof
- **Byte identity with the blocks off:** payload, Markdown (zh-CN, zh-TW, en) and `cacheKey` equal the pre-change output for 12 charts; the web tab HTML equals the old one in three languages; every existing Western test passes unchanged.
- `corepack pnpm check`: 10,427 of 10,428 tests passed; the one failure, `rectify/estimate/benchmark.test.ts` "on the real clock takes about the budget" (5.1 s against a 0.6 s ceiling), is a wall-clock test that failed under the 13-minute parallel run and passes twice when run alone; guard, portability, schemas, zh-TW, Biome and every typecheck were green.
- e2e `mm-western-blocks.spec.ts`: 13 of 13 on two runs (Chromium only): off by default, each block on and off through the API and the form, the lot set and sect selects, patterns and the not-searched yod, parallels with the out-of-bounds Moon and Pluto, the gate (strip refuses; `pseudonymize` without `keep_locations` drops the lot rows but keeps patterns and parallels; with it the lots are present), no place, keyboard, 390 px and axe in light and dark.
- Existing e2e: the whole Chromium suite was run once (862 passed). Two specs had stale counts from MM.3a and MM.3b and were updated (`m61-chart-packs`, `m61-a11y`); `m85-perf` fails its three 4x-CPU frame budgets on this machine at the commit before any MM work too; the other failures passed alone.
- Docker (OrbStack): the full image built in 34 s; `docker-western-blocks-smoke.mjs` (Fortune 327.21, Spirit 81.31, obliquity 23.4393, 2 patterns, 3 parallel pairs; clearing the options restores the original payload byte for byte) and the hebrew, mesoamerican, guide, chart-style and chart-PNG smokes all exit 0. The image `seshatlas:mm4b` stays in OrbStack.

### Open and not verified
- The lot values use the displayed 0.01-degree positions, so Fortune reads 327.21 where the unrounded evidence value is 327.2177.
- The pattern thresholds and the parallels orb rest on secondary sources (labelled in the pack); the lots other than Fortune and Spirit are not built; the Valens translation licence is unclear (only his formula is used).
- `operand_not_shown` is a block reason that SPEC 12.4's list does not name. Lot and pattern names are English only in zh renders; the zh terms are in `WORDING-REVIEW.md` ("MM.4b") for the native reader.
- Open for the owner: whether to ever build the star block (the file's licence, and an optional star function on `EphemerisBackend`); the `license.note` of the western pack's `method.yaml` is not extended.
- Not run: WebKit and Firefox e2e, 390 px and forced colours by eye, a real phone, a screen reader.
