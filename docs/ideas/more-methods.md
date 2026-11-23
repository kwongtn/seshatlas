# MM ideas: more methods, taken from a catalogue of what other tools cover

Status: **ideation only. Nothing here is built or promised; the owner's answer of 2026-11-18 (box below) is a decision, everything else is a recommendation.**
Written 2026-11-24 for the owner, who asked for this plan after a review of the RoxyAPI TypeScript SDK (`@roxyapi/sdk` 1.3.12, MIT code) read
as a **menu of methods to support**. The working name `MM` (More methods) is mine; the owner names it (question 16). Facts about this repository
come from reading the files and running the probes listed in Appendix A on 2026-11-24. Facts about the catalogue come from the SDK's
`specs/openapi.json` (270 operations in 21 namespaces; the same 270 on 1.3.9 and on 1.3.12). Section 11 has the questions.

> **Decision of 2026-11-18 (owner answer)**
>
> 1. The SDK is a catalogue of methods to record and support; the owner has **no intention of using its API**. (The owner's words.)
>
> Plan rules that follow from it, not owner words: Seshatlas never calls that service, never holds its key and never copies its editorial text; each system is built the Seshatlas way (the person draws and names, the app calculates, tables and wording live in packs).
> Today the server makes no outbound connection at all (`docs/security-review.md` N8); this plan keeps it so.

## 1. Summary and recommendation

- **The catalogue covers 16 method systems** (the other five namespaces are forecast, PDF reports, location, languages and usage). **13 fit Seshatlas cleanly**, three are borderline
  (biorhythm, Vastu, Ayurveda), and none is excluded as a *method*. What does not carry over is specific **outputs** (section 4.2): draws and casts, sign horoscopes, forecast prose, scores and verdicts, advice.
- **Four of the 13 are already built, at least in part** (tarot, I Ching, Western astrology, and Chinese astrology for 八字 and the calendar), so for those this plan is *extra* on top.
- **Five tiers, cheapest first**
  1. **MM.1 Packs.** Oracle decks (angel numbers, crystals, Hebrew letters), spread packs (tarot career-7 and love-5, Tree of Life) and a dream symbol dictionary. No provider code. One of the packs needs a small code change (I Ching English text, 6.1).
  2. **MM.2 Place data.** A city to latitude, longitude and IANA time zone lookup, offline. Not a method, but every chart needs it, and today the app has "no geocoding anywhere".
  3. **MM.3 Calendar and arithmetic providers.** Mesoamerican calendars, the Hebrew date, numerology and gematria, and the Chinese almanac facts that `lunar-typescript` already holds.
  4. **MM.4 Western extras.** Returns, progressions, solar arc, profections, lots, fixed stars, aspect patterns, parallels, eclipses, synastry and composite. All calculation; Swiss Ephemeris already does it.
  5. **MM.5 to MM.7 Big provider families.** Vedic (the largest: 58 of the 270 operations), Human Design, Feng Shui.
- **Recommended order:** MM.0 (shared foundations) first; then MM.1 and MM.2 together (disjoint code); MM.3; MM.4; MM.5; then MM.6 and MM.7 in either order. **Thinnest useful cut:** MM.0 to MM.3b (about 23 to 30 agent-days):
  packs, places, the Mesoamerican calendar and the Hebrew date. No heavy provider. SPEC edits it needs (section 9): E1, E3 (two sections), E4, E8, E9 and, for the I Ching English text, E10.
- **Not planned** (sections 4.2 and 6.8): every draw, cast, random pick and "daily X" endpoint (P1); horoscopes and forecast prose, compatibility and strength verdicts, advice (P2); astrocartography
  and local-space maps (they need a world map, and the CSP allows no third-party tiles); the three borderline systems until the owner asks; PDF reports (M9 has its own).
- **The real cost is not the maths.** It is (a) what every provider must be wired into (5.1), and (b) **reference text**: the catalogue's editorial text is proprietary and may not be copied, so every
  meaning, name list and background comes from public-domain or open sources through the M8 guide-pack pipeline, with owner sign-off (5.4).

## 2. How the catalogue was read

| What | Result (SDK 1.3.12, 2026-11-24) |
|---|---|
| Size | 270 operations (103 GET, 167 POST) in 21 namespaces; 16 are method systems |
| Code and service | The TypeScript code is MIT. The hosted service it calls has the licence "Proprietary" (its terms are at `roxyapi.com/policy/terms`); a paying customer may store results (terms, section 5.1), but Seshatlas takes no subscription and uses none of it. **Nothing is imported, called or copied.** |
| Fits by kind | **200**: 114 calculations (candidate providers) and 86 reference lookups (candidate pack content) |
| Fits as raw numbers only | **25**: the headline is a score, verdict or advice (Appendix B) |
| Never | **30**: 19 draw, cast, random or "daily pick" operations (P1) and 11 horoscope or forecast-prose operations (P2). Appendix B lists the operation ids |
| Not methods | 15: 9 PDF reports, 3 location, 2 languages, 1 usage |

**Caveats.** The split is my own classification by operation name and summary, with GET read as reference and POST as calculation; it mislabels a few calendar GETs (almanac day, moon phases are
calculations). It measures the catalogue, not the methods; section 4 is per system. "Fits" says the *kind* of thing fits the principles, not that the catalogue's data or text is reusable.

## 3. The fit test (SPEC section 2)

Every candidate was judged by these rules. They are the acceptance rules of this plan, and the tests of section 8 enforce them.

| Rule | From | What it means here |
|---|---|---|
| **R1 The person names the item.** | P1, P10 | Nothing picks, draws or suggests a card, line, stone, number or date. A catalogue "cast", "random" or "daily X" is, here, the person drawing physically and naming the item (SPEC 8.4's daily draw uses the one default deck; choosing another deck in the wizard works today, a one-tap button per deck is MM.8). A number a method needs (KP horary 1 to 249, if it is ever built) is typed by the person, never prefilled, remembered, autocompleted or suggested. |
| **R2 Calculation, not interpretation.** | P2 | Providers return raw facts, rendered with the footer "Computed by `<id>` v`<version>`. This is a calculation, not an interpretation." Scores, verdicts, "strength", "compatible", advice and forecasts are not produced. A rule that held is shown as "rule held" with its pack and source (the MRE precedent, decision 28 b). A tradition's **name** for a placement or a time slot (庙, 化忌, Rahu Kaal) is pack data shown as a name, with no added sentence (the 亮度 and 四化 precedent); a tradition's **verdict list** (宜忌, "lucky directions") is not shown by default. Where the line falls for each system is question 23. |
| **R3 Tables are packs; code is the algorithm.** | P4, P9 | Letter values, star tables, wheel orders and conventions are YAML chart-data packs with selectable schools (SPEC 12.8). Several packs per method, the person chooses (ADR-0045). Layouts are code (docs/CHART-STYLE-PACKS.md). |
| **R4 Local only.** | P5, P7 | No network call, no CDN, no tiles. Libraries already installed do the work (Appendix A). |
| **R5 One egress gate.** | P7 | Anything that carries birth data, a place or a name leaves only through the gate of SPEC 10.5. New kinds of data need a rule written down first (5.2). |
| **R6 Reference text is sourced.** | P2, P4, M8 | Meanings and backgrounds come from public-domain or open sources, cited per entry, drafted by agents, signed off by the owner (5.4). Text meant for an LLM bundle is a meanings pack; guide text never enters a bundle. |
| **R7 Records stay human.** | P3, P10 | A provider's snapshot is recomputable from stored inputs (P3). Nothing a provider computes is written to the record without a human action. |

## 4. The catalogue mapped

### 4.1 Per system

"Ops" counts the catalogue's operations as fit / raw-numbers-only / never.

| System | Ops | Seshatlas today | Plan | Slice |
|---|---|---|---|---|
| Tarot | 2 / 0 / 8 | Built: RWS, round tarot, ten built-in spreads (six list tarot), daily draw | Spread packs career-7 and love-5 (optional) | MM.1 |
| I Ching | 5 / 0 / 4 | Built: 64 hexagrams, 384 line texts, 8 trigrams, nuclear and changing, **classical Chinese only** | English text pack (needs a small code change, 6.1) | MM.1 |
| Western | 34 / 1 / 4 | Built: natal, transits, Swiss houses, six ayanamsas, nodes, Lilith, Chiron, asteroids. Progressions and solar arc exist **only inside MRE** as rectification techniques | Returns, progressions, solar arc, profections, lots, fixed stars, patterns, parallels, eclipses, event list, synastry, composite | MM.4 |
| Chinese | 10 / 4 / 2 | Built: 八字, 农历, 干支, 节气, 生肖 | Almanac facts (建除, 二十八宿, 冲, 九星, 太岁) from `lunar-typescript`; branch relations are the pending M8.5 `relations.yaml` | MM.3d |
| Mesoamerican | 17 / 1 / 0 | None | Tzolkin, Haab, Long Count, Calendar Round, Aztec day sign | MM.3a |
| Kabbalah | 11 / 1 / 0 | Tarot decks carry Hebrew-letter correspondences | Hebrew date (platform `Intl`), Omer count, gematria, birth angels; Hebrew letters and Tree of Life as packs | MM.3b, MM.3c, MM.1 |
| Numerology | 18 / 1 / 1 | None | Pythagorean and Chaldean as schools; needs a person-typed spelling (5.2); gematria goes with it | MM.3c |
| Vedic | 49 / 7 / 2 | Sidereal longitudes with six ayanamsas | Jyotish layer, dasha, panchang, vargas, KP, ashtakavarga, rule-held checks, matching points, square layouts | MM.5 |
| Human Design | 12 / 0 / 0 | None | Bodygraph facts from two instants (birth and the 88 degree design moment) | MM.6 |
| Feng Shui | 11 / 0 / 0 | `property` entity type exists; no facing field | Kua, Eight Mansions, Flying Stars, annual stars and afflictions | MM.7 |
| Crystals | 10 / 0 / 2 | None | Oracle deck pack, correspondences as fields | MM.1 |
| Angel numbers | 3 / 0 / 1 | None | Oracle deck pack of number sequences | MM.1 |
| Dreams | 3 / 0 / 2 | The `freeform` method and reading tags | A symbol dictionary as an `oracle` deck with meanings; the person chooses every symbol (6.1) | MM.1 |
| Biorhythm | 2 / 3 / 1 | None | **Parked** (question 4) | MM.8 |
| Vastu | 7 / 3 / 0 | None | **Parked** (question 4) | MM.8 |
| Ayurveda | 4 / 4 / 0 | None | **Parked**; the sunrise timings come free with MM.5 | MM.8 |
| Forecast | 2 / 0 / 3 | `horizon` and the transit report for one instant | Only the dated event list, without scores | MM.4c |
| Reports | 0 / 0 / 9 | M9 print-view reports | Not used | none |
| Location | 0 / 0 / 3 | Manual decimal degrees ("no geocoding anywhere", `apps/web/src/lib/reading/location.ts`) | Offline places | MM.2 |
| Languages, usage | 0 / 0 / 3 | en, zh-CN, zh-TW; ms and ja prepared | Not used | none |

### 4.2 What does not carry over (outputs, not methods)

| Catalogue output | Rule | In Seshatlas instead |
|---|---|---|
| 19 draw, cast, random and "daily X" operations (tarot draws and spreads, yes/no, I Ching casts, daily crystal, symbol, number, biorhythm, angel number) | R1 | The person draws and names the item. "Daily" is a daily draw with the deck the person chooses (one default deck today; a button per deck is MM.8). The app gives no yes or no answer. |
| 4 sign horoscopes, 3 forecast digests and timelines, daily readings (Chinese, Vedic, KP finance), the annual forecast | R2 | Not built. A person or an LLM writes interpretations, stored with provenance (P6). |
| 25 score, verdict or advice operations (compatibility scores, Day Master strength, Guna Milan "compatible", Ayurveda regimens, Vastu room verdicts, date finders) | R2, R1 | Keep the raw numbers where they exist (koota points, inter-aspects, pillar counts). A date finder would "suggest" a date, so it is not built; the almanac shows facts for a date the person names. |
| Astrocartography, local space | R4 | Not planned: they need a world map. |

## 5. Foundations (MM.0)

### 5.1 What a new provider is wired into

Measured on `bazi` and `ziwei` (word search, 2026-11-24): `bazi` is named in 120 non-test code and data files, about 65 test files, 16 e2e specs and 28 ADRs; `ziwei` in 146, about 86, 20 and 31 (word search; a count that includes test-support files gives 91 and 121). Most of that is **later features that name the provider** (pictures, the learners' section, rectification, glossaries), and the first provider commit (9d10bf2) added five providers at once, so the real cost of one provider cannot be read from it.
What a new id must be **registered in** is a short list:

| Layer | Registration points |
|---|---|
| core | `providers/registry.ts` (the `PROVIDERS` literal: id, version, `appliesTo`, `requires`); `api/views/context.ts` (`CHART_PROVIDER_IDS`, `CHART_EXPORT_KINDS`, the style family enum); `domain/settings.ts` (a `ChartSettings` group, defaults, resolve, explicit keys); `domain/export.ts` (`ChartRef.view`); `packs/context.ts`, `methods/pack-choice.ts`, `guides/choice.ts`, `chartviz/terms.ts` (built-in adapter, chosen pack, guide scope, term kinds) |
| server | `context/charts.ts` (the variables table and dispatch), `context/charts-export.ts`, `llm/bundle.ts` (the charts section), `packs/chart-choices.ts`, `settings/routes.ts`, `mcp/tools-entities.ts` (`get_astro_context` adds `western-astrology` to the configured providers; `get_entity_chart` enumerates `CHART_PROVIDER_IDS`) |
| web | `charts/` (entity charts, card, language, last chart, print, export), `settings/MethodPacks.svelte`, `settings/ChartStyles.svelte`, the composer's variable names, `help/scopes.ts`, the i18n catalogs (en, zh-CN, generated zh-TW) |
| packs and scripts | `methods/<id>-default/` (the chart-data pack; the Western pack is `methods/western-astrology/`), `guides/<id>-glossary/`, `packages/packs/README.md`, `scripts/generate-chart-packs/` |
| tests | `chart-terms-coverage.test.ts`, `chartviz/terms.test.ts`, `providers/snapshot.test.ts`, `packs.test.ts`, the server context tests, an e2e spec |

**Needs no change:** the JSON Schemas (no provider enum), the MCP package (no provider ids; the server's `mcp/tools-entities.ts` above does enumerate them), the database (`provider_id` is free text, so no migration), the compose default (`lunar,moon`).
**Two kinds of provider.** *Calendar* providers (MM.3a, MM.3b) would apply to a reading's date and to an entity (`appliesTo: ['reading', 'entity']`; `lunar` and `moon` are reading-only today). A reading provider runs only if the operator lists it in `SESHATLAS_PROVIDERS` (default `lunar,moon`) **and** the person's switch is on, and `get_astro_context` follows the same two conditions; the Settings context section lists only `lunar` and `moon` today. MM.3d is an amendment of the `lunar` payload, not a provider.
*Chart* providers (the rest, including `western-events` of MM.4c) apply to an entity like `ziwei` and `bazi`.
**MM.0 adds the guard that does not exist today:** a registry test that fails when a provider id is missing from any of the enumerations above (the closest today is `snapshot.test.ts`). The estimates of section 7 assume registration, a chart page, the bundle section, variables, a glossary, Settings and tests; **not** pictures, learners' flows or rectification hooks, which are later slices, as M7 and M8.5 were for the existing three.

### 5.2 Name-derived values and the gate (built with MM.3c)

**Today.** A chart leaves through one gate, `chartsMayLeave(profile, options, coarsenDates)` (`bundle/render.ts:98-108`): profile `none`, or `pseudonymize` with `keep_birth_data` and no month coarsening; `strip` never. A companion, `chartPlaceMayLeave(profile, options)` (`render.ts:115-118`), decides whether the birth **place** may travel, which houses and angles reveal to about a kilometre: only under `none` or with `keep_locations`; otherwise the chart is computed with `withhold_place` and says so (SPEC 10.5). Both read the profile and options only, never what is being released.
It has five server call sites (the bundle `charts` section, the chart prompt variables, the entity-page copy, the file export, MCP `get_entity_chart`) and two web pre-checks. Names are protected for another reason: **no name ever reaches a provider.** `ProviderInput` is `{ occurred_at, tz, location?, birth?, gender? }` (`providers/types.ts:11-21`)
and no payload type carries an entity name. So a number computed from a name would pass every gate today.

**Rule proposed (E6).**
1. A name-derived provider (numerology, gematria) takes a **spelling the person typed** on the entity (E5), never the entity's `name`. `ProviderInput` gains an optional `spelling`; it enters the cache key as a **hash**, never as text.
2. A payload and its rendered text carry **the numbers and the school only**: no spelling and no letter-by-letter breakdown. The page shows the breakdown by recomputing in the browser from the entity; it is never stored and never exported.
3. The numbers leave only when the chart gate allows. No new gate function. Under `pseudonymize` they are computed from the real spelling and so travel next to a pseudonym: a small, stated residual leak (a number narrows a name to the people who share it) that the person accepts by turning on `keep_birth_data`.
4. A pair (MM.4d, MM.5e) passes the same gate with both entities listed: `resolveProfile` already takes several entities and returns the strictest of their floors (`redaction/profile.ts:32-49`). `ExportRecord.entity_ids` is already an array (`domain/export.ts:113`); only `chart_ref` describes a single chart, and MM.0 checks that it can describe a pair.
5. Payloads of the new providers carry their own `library`, `options` and pack `{ id@version, hash, school }`, as the three chart payloads do: the `context_snapshots` table records options only through `input_hash`, and holds one snapshot per owner and provider.
6. **Place.** Every new provider that derives from the place (houses and angles in MM.4a and MM.4d, the Vedic Ascendant, whole-sign houses and KP cusps in MM.5, sunrise-based panchang, hora and choghadiya, the composite angles) honours `withhold_place` as `western-astrology` does: without `chartPlaceMayLeave` it is computed without them and says so. The gate matrix of section 8 includes `keep_locations`.
7. **The spelling is a name term.** `spellings` join the redactor's name terms beside `name` and `aliases` (`redaction/redactor.ts:66-77`), so a typed spelling in a note or any text is replaced under `pseudonymize` and `strip`. The bundle's entity block, MCP entity reads, the mirror and the entity transfer are each listed in MM.3c as places that learn the new field.

**Found on the way, not part of MM.** The web pre-check `copyGate` (`apps/web/src/lib/charts/copy.ts:17-23`) reads neither the copy profile, nor `strip`, nor month coarsening, so it can show "ok" where the server refuses with `CHARTS_WITHHELD`. The server is authoritative, so this is a wrong hint, not a leak. The month-coarsening test is also written inline in six places.
Also: the owner's own copies of the data (the plain-file mirror, which carries `derived_charts` in each entity file's front matter, the backup, the per-entity export and the entity-transfer zip) pass no chart gate. That is by design (P5, files are the backup), and 10.5 names four gated surfaces only, so MM treats them as the owner's copies and only makes sure the new fields and snapshots round-trip through them (section 8). Whether any of them should count as an export under 10.5 is the owner's reading of the SPEC, not a change this plan makes.

### 5.3 Property facts (built with MM.7)

A `property` entity exists, with the same `birth` block as a person (a date and time, `tz`, `location`, `time_known`; `domain/entity.ts:36-45`), but nothing says which way the building faces. The entity schema is a strict object (`entity.ts:67`), so a new field is a schema change (E5).
Proposal: on an entity of type `property`, an optional `property` object with `facing_degrees` (0 to 360, as measured with a compass, never suggested) and an optional `period` (1 to 9). Without `period`, the period comes from the date in `birth.datetime`, which for a property is the completion or move-in date the person chose (named in `birth.source`); which date counts is a school (6.7).
The new fields are written by the person (P10), round-trip through the plain-file mirror and the entity transfer (P5), and leave only inside the Feng Shui payload through the chart gate. Errors: `FACING_REQUIRED`, `PERIOD_INVALID`.

### 5.4 Content sourcing

The catalogue has 86 reference lookups (names, meanings, tables). The Seshatlas side of that is the same pipeline M8 used for its guides (`docs/GUIDE-PACKS.md`, `docs/ideas/m8-beginner-mode.md` section 5):
**Haiku collectors** gather evidence with citations, read-only, notes in the scratchpad; **one Sonnet consolidator** drafts the entries; the writer's six tests per sentence and the **P2 lint** (second person, predictive modals, value words) run; `scripts/check-guide-citations.mjs` checks that each cited URL answers and each quote occurs on its page (it needs the network and is not part of `corepack pnpm check`);
an independent second pass sets `checked_by`; every entry ships as `draft` until the owner signs off (`docs/WORDING-REVIEW.md`). A source is a `cite` (edition and page, or a URL with the date read), a quote is at most 300 characters and only from a public-domain or SPDX-licensed text, and an entry has 1 to 12 sources.
Rules that matter here:

- **Never from the catalogue.** Its text is proprietary. No agent brief may quote it, and no pack may paraphrase it; the evidence step starts from primary and scholarly sources.
- **Two kinds of text, kept apart.** A **guide pack** (glossary, background) is for the person's reading and never enters a bundle, an export or an MCP response. A **meanings pack** (the `meanings/<locale>.yaml` of a deck) can enter a bundle (`meanings_in_bundle`, default true), so it is the only place for text that should reach an LLM, such as a dream symbol's association.
- **Deck review is prose.** The deck schema is closed and has no review flag: a draft is marked in `license.note`, in `ATTRIBUTION.md` and in `docs/WORDING-REVIEW.md`, as `round-tarot-78` is. (Spreads do have `needs_owner_review`, see 6.1.)
- **Honest certainty, and where it lives.** A modern tradition (angel numbers, crystal lore, Human Design) is labelled as modern, never as ancient, with a `certainty` of `traditional` or `disputed` and a source that says so. That label can live only in a **guide pack's background entry** and in `ATTRIBUTION.md`: a deck's meaning has no `source` or `certainty` field (`meanings.v1.json` is closed), so it does not travel with the text that reaches an LLM. An optional field on a meaning would be an Appendix A.3 edit (E11, question 24).

## 6. Slices

Every slice starts with an **evidence step** (Haiku collectors fetch sources and tables with citations, one Sonnet consolidator writes the pack, the M8 pattern, 5.4) and ends with `corepack pnpm check`
green, en and zh-CN strings plus generated zh-TW, an ADR, and, when it adds built-in assets, a rebuilt Docker image booted read-only (AGENTS.md). Every table carries a `source` note. Where two
reputable sources disagree, the difference becomes a **school** (12.8), never a silent choice.

**The provider contract (MM.3 to MM.7).** SPEC 12.1 as built: `id`, `version`, `appliesTo`, `requires`, `compute`, `render`, `cacheKey`. Options resolve in the order person, school, built-in default,
and are recorded in the payload (library versions, resolved options and `{ pack: id@version, hash, school }`), as the three chart payloads do. A chart that cannot be computed is a typed state with a stable code and a plain reason, never a
guess: the existing `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `GENDER_REQUIRED`, `DATE_OUT_OF_RANGE`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`, `EPHEMERIS_UNAVAILABLE`, plus new ones named per slice (`SPELLING_REQUIRED`, `FACING_REQUIRED`, `PERIOD_INVALID`, `WINDOW_REQUIRED`; `PLACE_REQUIRED` already exists in the Learn API and is reused). Output is raw facts and the footer of 12.1. Prompt variables are `{{<prefix>.<section>}}` (the Western prefix is `western`, not `western-astrology`).

### 6.1 MM.1 Packs (no provider code)

| Pack | Kind | Content | Notes |
|---|---|---|---|
| `angel-numbers-core` | deck, `system: oracle`, `structure: freeform` | Repeated and mirrored sequences: 000, 111 to 999, 1010, 1111, 1212, 1234 and so on. The list is chosen in the evidence step; the catalogue's list is not copied | The person names the sequence they noticed. A sequence not in the deck goes in the reading's note; a digit-root lookup for any number is MM.8. Card `correspondences.theme` feeds the oracle facts of a bundle (the statistics read only `element`) |
| `crystals-core` | deck, oracle | 60 to 100 stones; `correspondences.element` (feeds the oracle facts and the element statistics) and colour, chakra, planet, zodiac sign and birthstone month (stored and shown, searched in the picker) | Associations only; certainty and sources go in a guide pack and `ATTRIBUTION.md` (5.4); no healing or medical claim in any text (README disclaimer). The person draws from a pouch and names the stone |
| `hebrew-letters` | deck, oracle | 22 letters and 5 final forms, value, Sefer Yetzirah class (mother, double, simple) as `correspondences` | Public-domain sources; the tarot decks already carry some of these correspondences |
| `tarot-career-7`, `tarot-love-5`, `tree-of-life-10` | spread packs (`systems: [tarot]`) | Positions with names and short position meanings | **Built-in spreads are generated:** they go into `scripts/generate-packs/spreads.ts` (`SPREADS`), because `generate:packs` deletes any spread folder not listed there. Edits: the exact spread list of `packages/packs/packs.test.ts:259-274`, the pack count of line 446 (24 today), and `scripts/generate-packs/generated.test.ts`. `needs_owner_review` exists on spreads but a test (`packs.test.ts:276-280`) asserts no built-in spread carries it, so the review goes in `docs/WORDING-REVIEW.md` unless the owner wants the flag and the test changed |
| `dream-symbols-core` | deck plus meanings, `system: oracle` | 150 to 300 symbols, neutral associations; sources in the evidence note and a companion guide pack (question 10) | A dream is an **`oracle` reading** (a deck's `system` or `canonical_system` must equal the reading method, `apps/server/src/readings/adapter.ts:44-46`, so not `freeform`): the dream text in `context_notes`, the symbols as `extra` placements (no spread needed, up to 200), reading tags for search (tags are indexed by full-text search, statistics and filters). `question` is required, so it holds the dream's title. The person chooses every symbol; nothing is detected in the dream text. Whether the wizard offers extras without a spread is checked in MM.1 |
| I Ching English text | method pack `iching-en-*` | Judgment and the 384 line texts in a public-domain translation (Legge, 1882, to be confirmed edition by edition) | **Needs a small code change:** the loader and adapter read `judgment_zh`, `lines_zh` and `extra_line_zh` only (`methods/iching-data.ts:120-132`, `methods/iching.ts:79-107, 169-171`). The change is locale-keyed text beside the zh fields, which stay valid; SPEC 7.7 describes the `_zh` fields, so it is also an edit there (E10). About 1 to 2 days |

All of it is data under P4 (a person can import the same packs today), and needs no SPEC edit except E10 for the I Ching text. Built-in versions add the usual pack tests, `ATTRIBUTION.md`, and the Docker rebuild check.

### 6.2 MM.2 Place data

- **What.** A city search that returns name, country, latitude, longitude and the IANA time zone, used by the reading and birth location fields. The typed decimal degrees stay possible and win.
- **Data.** A gazetteer of cities of about 15,000 people or more with Chinese names, for example GeoNames (CC BY 4.0; attribution in `ATTRIBUTION.md` and the About page). The licence and size are confirmed in the evidence step; I have not measured the file.
- **Shape.** A pure `places` module in core with an in-memory index built on first use (no SQL, so the portability guard is untouched). Prefix and accent-folded matching, CJK substring matching, 12 results, and an empty query matches nothing, like the card picker (`card-search.ts`).
  A server route `GET /api/places/search`, cookie session, rate limited, **never logging the query** (a place is personal). A combobox in the location field that reuses the card chooser's pattern (WCAG 2.2 AA, keyboard complete).
- **Pluggable or built in.** The owner prefers data (decision 24). A `places` pack kind would let several gazetteers coexist and the person choose, but a new kind is **new end to end**, not one more folder: `PACK_KINDS` (`core/packs/types.ts:63-69`), a manifest `places.yaml`, a schema (SPEC Appendix A, so a SPEC edit, E7), a validator, the installer and the built-in roots (`apps/server/src/packs/builtin.ts:10`), the Docker copy (`apps/server/scripts/build.mjs` and `build-copies-packs.test.ts`), a Settings chooser, and a size budget: a gazetteer is thousands of rows where today's largest table files are far smaller (chart data is capped at 200,000 values).
  About 4 to 6 agent-days more than shipping it as a bundled asset like the Swiss files (which needs none of that). Question 14.
- **Limits.** The zone id is today's zone; for old births the existing historical-offset code (MRE civil variants) decides. No street addresses, no external lookup.
- **Tests.** Fixtures (Kuala Lumpur, 吉隆坡, Reykjavik, an accented name), empty query, axe, 390 px, zh-CN and zh-TW, e2e "pick a city, lat/lon and zone fill in, then edit them".

### 6.3 MM.3 Calendar and arithmetic providers

**MM.3a Mesoamerican (`mesoamerican`).** Input: the civil date in its time zone. Options and schools: `correlation` (the Goodman-Martinez-Thompson constant 584283 by default, 584285 as the second in common use, further rows by pack),
`aztec_alignment` (the sources differ; the evidence step decides what the rows are). Payload: Long Count, Tzolkin number and day sign, Haab day and month, Calendar Round, the thirteen-day group, the Nine Lords of the Night,
year bearer, and the Aztec day sign, number and group. Packs: `day-signs.yaml` (20 signs in Maya and Nahuatl names with a glyph key), `haab-months.yaml`, `lords.yaml`, `schools.yaml`; names only, meanings go to a guide pack.
Fixtures: 2012-12-21 is Long Count 13.0.0.0.0, 4 Ahau, 3 Kankin under 584283 (a widely published anchor, confirmed in the evidence note), plus one anchor per correlation. Pure core code, runs in the browser. Care: the K'iche' day count
is a living practice; the background says so and cites respectfully, and zh names are glosses for WORDING-REVIEW.

**MM.3b Hebrew date (`hebrew`).** The date comes from the platform's `Intl` Hebrew calendar (verified here: 2026-11-18 is 8 Kislev 5787 in Node 24). Month names are normalised to keys in code (leap-year Adar I and II).
Risk: ICU data differs between engines, so the evidence step compares Node and Chromium; the Hebrew calendar is arithmetic, so a small own implementation is the fallback. Options: `day_begins` (`midnight` default, or `sunset` with a place, using the existing sun kernel `rectify/sun/sun.ts`).
Also the Omer count with its pairing table and the 72 birth angels by date (two dating conventions as schools; names only). This slice is date-based only: no name is involved. Fixtures: dates checked against a published calendar, Omer day 49, a leap year.

**MM.3c Name-based systems: numerology and gematria (`numerology`, `gematria`).** Input: a person-typed spelling (5.2) and, for numerology, the birth date. This slice builds the `spellings` field (E5) through domain, schema, mirror and transfer, the redactor terms and the gate rule of 5.2.
*Numerology.* Schools (letter tables as YAML): `pythagorean` (default) and `chaldean`. Options: `master_numbers` (11, 22, 33; or 11 and 22; or none), `y_rule` (consonant, vowel, or by context), `life_path_method` (reduce each part, or sum all digits). Payload: numbers only, each with its pre-reduction compound: life path, birth day, expression, soul urge, personality, maturity, karmic debt hits (13, 14, 16, 19), karmic lessons, personal year, month and day for a named date, pinnacles and challenges, bridge numbers.
Not built: the catalogue's compatibility "love match" score and the seeded "number of the day". Fixtures: worked by hand inside the tests, with the steps written out, including a master number inside a sum.
*Gematria.* Ciphers as a pack (`ciphers.yaml`: standard, with finals, ordinal, small, Atbash); Latin to Hebrew transliteration tables as packs (several, the person chooses) or Hebrew typed directly; output is the values only, no "matching words". `SPELLING_REQUIRED` applies to Latin input.
Meanings of numbers and letters are a guide or meanings pack, never in the provider output.

**MM.3d Chinese almanac facts (a block of the existing `lunar` payload).** `lunar-typescript` 1.8.6 already returns, for any date: 建除十二神 (`getZhiXing`), 二十八宿 (`getXiu`), the clash animal (`getDayChongDesc`),
the nine stars of year, month and day (`getYearNineStar` and the like), the 太岁 position (`getYearPositionTaiSui`). These are shown as **facts** in an optional block, switched in Settings, off by default (it adds to every bundle); with the switch off the 12.2 payload, its version and its cache key are unchanged. Not shown by default: 宜 and 忌 lists, 彭祖百忌, the 煞 direction and the lucky-position lists; they read as advice. Whether to offer them behind a switch of their own is question 5 (b). The clash animal (冲) is a relation and stays. A date finder ("best day for X") is not built: it would suggest (P1).
Fixtures: 2026-11-18 is 建除 收, 宿 箕 and day clash 庚寅 虎 (read from the library here). Turning the block on adds a part to the cache key, so stored snapshots recompute on the next read (P3).

### 6.4 MM.4 Western extras

Built on the Swiss backend that exists. The probes of 2026-11-24 (Appendix A) show that eclipses, solar and lunar crossings, rise and set, and all four house systems under tropical and sidereal modes work with the three bundled data files.
The one exception is the **fixed stars**: `fixstar2_ut` fails without `sefstars.txt`, which is not bundled (source reading suggests the missing file is the cause; it was not tested with the file present).

- **MM.4a Timing charts (`western-timing`).** Input: a natal entity and a target date or year the person names. Solar return (the Sun back on its natal longitude, `solcross_ut`), lunar return (`mooncross_ut`), planetary returns (root finding on `calc_ut`), secondary
  progressions (a day for a year; the year length is a school), solar arc (`true` or `naibod` as options), annual profections (the age gives the house, the time lord comes from `rulerships.yaml` with `traditional` and `modern` schools). Each chart is the usual positions, angles and houses at the computed moment, for the birth place or a place the person names.
  The progressions and solar-arc code that already exists in MRE (`rectify/soft/western/western.ts`) is **promoted to a shared kernel** that both use; MRE's tests stay as they are and prove nothing changed.
- **MM.4b Extra natal blocks (options of `western-astrology`, all off by default).** Arabic lots (formulas in `lots.yaml` as a closed shape: add, subtract, plus, reverse at night; day or night from the Sun's house), fixed stars (a star list and an orb as a pack; **requires bundling `sefstars.txt`**, the same dual licence as the other Swiss files, a decision like ADR-0057; without it the block is listed unavailable with the reason), aspect patterns (stellium, grand trine, T-square, grand cross, yod, kite, mystic rectangle: geometric detection over the existing aspect list, names in a pack), declination parallels.
- **MM.4c Event list (`western-events`, `appliesTo: ['entity']`).** Input: a natal entity and a **window the person names** (a start and an end, at most one year; there is no default window and no "next N days"). Output: dated events in that window, sorted by date: exact transit-to-natal aspects with the orb at exactness, ingresses, stations, eclipses with the natal point they touch, new and full moons. It lists astronomical events; it picks no date for anything, ranks nothing and adds **no significance score and no digest** (R2). It reaches a bundle only as a section the person turns on for a window they named, through the gate. Error: `WINDOW_REQUIRED`. Whether it is built at all is question 22.
- **MM.4d Synastry and composite (`western-synastry`).** Two entities with exact birth: inter-aspects within the orb preset, house overlays, the composite midpoint chart (the shorter-arc midpoint, with an option for how composite houses are made). The effective profile is the stricter of the two entities (10.5), both consents apply, and the export record names both entities. No compatibility score.
- Relocation is an option on natal (a place the person names); astrocartography and local space are not planned.

### 6.5 MM.5 Vedic (`vedic` and `kp`)

Seshatlas has the sidereal longitudes (six ayanamsas, SPEC 12.4). The Jyotish layer is a separate provider id so the Western payload stays clean; both share the ephemeris backend.

- **MM.5a Core.** Rashi and degree, nakshatra and pada (13°20' and 3°20'; probed: the Moon of the 1990-01-15 06:30 UT birth falls in nakshatra index 10, pada 3, under Lahiri), nakshatra lord, whole-sign houses by default (`houses_ex` with `W`; works under sidereal modes), retrograde, own, exalted and debilitated
  states from a pack table (`dignities.yaml`, the same kind of table as 紫微 亮度). **Vimshottari dasha** (120 years; the nine planet-year values are a pack table) to three levels by default, two finer levels as an option, off and marked as not in common use like 流分 (decision 28 b). `dasha_system` is a school (`vimshottari`,
  and `ashtottari` or `yogini` as further rows of the same table shape); `year_length` is an option (the sources use different year lengths). **Panchang:** tithi, nakshatra, yoga, karana, weekday from the Sun and Moon; sunrise and sunset from `rise_trans` (works with the bundled files); hora, choghadiya, Rahu Kaal and the like as day-division arithmetic with the order in a pack. Node: mean or true.
  Errors: `PLACE_REQUIRED` for anything that needs sunrise.
- **MM.5b Divisional charts.** D2 to D60 as declarative rules in `vargas.yaml` (a closed vocabulary: parts, start sign by sign type, and explicit tables for the irregular ones such as D30 and D60; no expressions and no code, the 12.8 rule). The navamsa (D9) first. Bhava chalit as an option.
- **MM.5c KP (`kp`).** The Krishnamurti ayanamsa and Placidus cusps already exist. Add the 249-part star, sub and sub-sub lord table (derived from the dasha proportions; a pack, with the derivation checked in a test), lords per planet and cusp, and ruling planets at a moment. **KP horary is not in this slice** (MM.8): the typed number 1 to 249 needs somewhere to live (a reading's `cast`, with a `cast_schema` as the I Ching has, is the likely home) and a rule against every kind of prefill, because SPEC 8.1 pre-fills each step from the last reading of the same method (R1, question 17).
- **MM.5d Ashtakavarga and rule-held checks.** Ashtakavarga bindu tables (a pack). The placement facts that the tradition's checks are built on, as **rule held** lines that state only the geometry: "Mars is in house 7 from the Ascendant (pack `mars-houses-default`, source ...)", "Saturn is in the 12th sign from the natal Moon sign on 2026-11-24". No severity, no remedy, no verdict. The tradition's own name for the pattern (Manglik, Kalsarpa, Sade Sati) is shown only if the owner says so (question 21): decision 28 b blessed the "rule held" pattern for rectification only, and `docs/WORDING-REVIEW.md` still has an open question on whether such labels read as claims. Shadbala and the 301-entry yoga catalogue are not built: large, school-dependent and interpretive (MM.8).
- **MM.5e Matching points.** Ashtakoota (36 points) and Dashakoot as **points per koota** only, table-driven; no total and no "compatible" verdict (the sum out of 36 is the score; question 21). Both charts pass the gate as in MM.4d.
- **MM.5f Square layouts.** North and South Indian chart pictures as a new layout family in the chart-image system (docs/CHART-STYLE-PACKS.md says layouts are code; the M7 plan lists Vedic squares as LATER). Without it a Vedic chart is tables only, and will feel half-built.

### 6.6 MM.6 Human Design (`human-design`)

Input: the birth date, time and zone (no place needed). Two instants: birth, and the **design moment**, when the Sun stood 88 degrees of longitude behind its birth position. Probed here for the 1990 birth: solving with `solcross_ut` and by bisection agree (about 87.0 days earlier; correctness against a published chart is a fixture of the evidence step).
The 64 gates are 5.625 degrees each around the wheel, and line, colour, tone and base are successive subdivisions of a gate (by 6, 6, 6 and 5); the wheel order and its start longitude are the pack `wheel.yaml`. Centres, the 36 channels and their gate pairs are `centres.yaml` and `channels.yaml`.
From the activations the code derives which centres and channels are defined, the **type**, **authority**, **profile** and **definition** by the usual rule order (written in the pack as an ordered list the code walks, so a school can reorder or replace it), and the incarnation cross from a table.
Node: mean or true. Not in the provider output: strategy, signature, not-self theme, keynotes (advice and interpretation, R2). Names of gates and channels are shipped only if their licence allows (question 9). A bodygraph picture is a new layout family and is MM.8 (like MM.5f). Whether type and authority names are shown is question 9. Errors: `BIRTH_TIME_UNKNOWN` (the design moment needs the time).

### 6.7 MM.7 Feng Shui (`feng-shui`)

- **Personal:** Kua number and group from the birth year and gender; the year boundary is an option (立春 or 正月初一, as 紫微 has); Eight Mansions directions from a pack table (`mansions.yaml`).
- **Property:** natal Flying Stars from a period (1 to 9) and the facing in degrees: the 24 mountains, the earth-plate table, the forward or backward flight by the yin or yang of the mountain star; mountain, water and base plates. The replacement-star rule is a school (`standard` or `ti-gua`), and so is which date sets the period (completion or move-in, 5.3).
- **Time:** annual and monthly stars and the 太岁 position come straight from `lunar-typescript` (`getYearNineStar`, `getMonthNineStar`, `getYearPositionTaiSui`); the three killings are a small table and the Five Yellow is where star 5 flies in the annual plate.
- Needs the property facts of 5.3. Facing is taken **as measured** and the report says whether it is a compass reading; no magnetic declination correction (that needs a model; question 18). Errors: `FACING_REQUIRED`, `PERIOD_INVALID`. Not built: structure names with good or bad text.

### 6.8 MM.8 Later and parked

Biorhythm, Vastu (the geometry part is fine, the verdicts are not) and Ayurveda constitution and regimens are parked until the owner asks (question 4). Also later: Shadbala and the yoga catalogue (MM.5d); the digit-root lookup for a number not in the angel-number deck; a Chinese-name numerology by stroke count (五格, a tradition the catalogue does not have; question 8); automatic romanisation of 中文 names (a convention and a library; not planned);
the bodygraph picture (6.6); KP horary (6.5); a world-map layer; a one-tap daily draw per deck (the default deck is one setting today, SPEC 8.4).

## 7. Slicing (agent-days)

Estimated **by analogy with the MRE table** (for instance MRE.6, three traditions of soft techniques, is 9 to 11), not measured. Every step runs `corepack pnpm check`, adds en, zh-CN and generated zh-TW strings, and is safe to stop after.

| Step | Scope | Tests | Days |
|---|---|---|---|
| **MM.0 Foundations** | The registry guard (5.1), the per-system Settings switch (E9), the P2 lint extended to meanings packs and provider renders (advisory), a check that `chart_ref` can describe a pair | registry guard; lint fixtures | 3-4 |
| **MM.1 Packs** | Section 6.1: three decks, three spreads, the dream pack, the I Ching English change and pack | validation fixtures, pack counts, Docker boot; content review | 8-11 (content dominates) |
| **MM.2 Place data** | Section 6.2 as a bundled asset (a `places` pack kind adds 4-6) | lookup fixtures, axe, e2e | 5-6 |
| **MM.3a Mesoamerican** | 6.3 | anchors per correlation, round trips | 4-5 |
| **MM.3b Hebrew date** | 6.3 | calendar fixtures, engine parity | 3-4 |
| **MM.3c Numerology and gematria** | 6.3, plus the `spellings` field through domain, schema, mirror and transfer, the redactor terms and the gate rule (5.2) | hand-worked fixtures, gate matrix, mirror and ET round trip | 8-10 |
| **MM.3d Almanac facts** | 6.3 | library fixtures, off-by-default | 2-3 |
| **MM.4a Timing charts** | returns, progressions (shared kernel with MRE), solar arc, profections | self-consistency, MRE tests unchanged | 6-8 |
| **MM.4b Extra natal blocks** | lots, fixed stars (needs the file), patterns, parallels | pattern fixtures, hostile packs | 5-7 |
| **MM.4c Event list** | dated events in a window | exactness fixtures, eclipse dates | 4-5 |
| **MM.4d Synastry and composite** | two-entity provider, stricter-profile gate | gate matrix for pairs | 5-6 |
| **MM.5a Vedic core** | rashi, nakshatra, dasha, panchang | dasha sums to 120 years, panchang fixtures | 10-12 |
| **MM.5b Vargas** | D2 to D60 rules | published varga fixtures | 5-6 |
| **MM.5c KP** | sub-lord table, lords per planet and cusp, ruling planets | table derivation test | 5-7 |
| **MM.5d Ashtakavarga, rule held** | bindu tables, rule-held lines | table fixtures, no-verdict lint | 4-5 |
| **MM.5e Matching points** | koota tables | points fixtures | 3-4 |
| **MM.5f Square layouts** | North and South Indian pictures | deterministic SVG snapshots, axe | 6-8 |
| **MM.6 Human Design** | bodygraph facts | wheel and design-moment fixtures | 8-10 |
| **MM.7 Feng Shui** | Kua, mansions, flying stars, annual stars, plus the property facts through domain, schema, mirror and transfer (5.3) | published chart fixtures, mirror and ET round trip | 8-10 |
| **Total** | | | **102-131** (106-137 with the `places` pack kind) |

**Thinnest useful cut:** MM.0, MM.1, MM.2, MM.3a and MM.3b, about **23 to 30 days**: packs, places and two calendars. No heavy provider. After it the order of section 1 holds; MM.5 is the largest single investment and can wait for the owner's view of the earlier ones.

**Not in the table.** The glossary terms and the backgrounds of each new system, and the owner's review of them. By M8's own figures (a chart glossary of 135 terms for three systems was 5 to 6 days, the two tranches of backgrounds 11 to 15), expect a few days of terms per system and more for backgrounds, plus the owner's sign-off of hundreds of agent drafts, which is the real bottleneck (M8 shipped them as drafts for that reason). **Confidence in the table: medium-low;** it is by analogy, and the evidence steps may change the picture of any single system.

## 8. Tests and acceptance

- **Golden fixtures.** Each provider has fixtures from cited published sources, plus hand-worked cases whose steps are written in the test. Independent cross-checks (for example Swiss `swetest` output) are captured **once** in the slice's evidence note, not run in CI.
  Where two reputable sources disagree the test pins both, one per school.
- **Determinism and recording.** The same inputs give byte-identical payloads and Markdown; `cacheKey` changes with every option; the snapshot records the provider version, library versions, resolved options and pack `{ id@version, hash, school }` (12.8).
- **P1 guards.** `corepack pnpm guard` stays green (no random-number calls outside the allow-list). If KP horary is ever built, a test fails the build when its number field has a default, a placeholder, a suggestion, a random control, a prefill from the last reading, autocomplete or a recent-values list. A static test checks that no new module imports a network module (R4).
- **P2 lint (extended in MM.0).** Today the lint (`GUIDE_P2_LINT`, `guides/p2.ts`) covers guide packs only, so MM.0 extends it to meanings packs and to provider render strings. It is a heuristic and advisory, and a clean run proves nothing (`docs/GUIDE-PACKS.md`). It checks every new pack text and provider render: no text states what a placement, number or day "means" or "brings"; a rule that held is worded as "rule held" with pack and source; no score, verdict or "compatible".
- **Gate matrix (5.2).** For every new provider, every profile (`none`; `pseudonymize` with and without `keep_birth_data` and with and without `keep_locations`; `strip`) and every egress site (bundle charts section, prompt variables, entity-page copy, MCP, and the pair case of MM.4d and MM.5e): the payload leaves or is withheld exactly as the rule says, a name-derived breakdown never leaves under `pseudonymize` or `strip`, an ExportRecord is written, and if it cannot be written nothing is copied; a part derived from the place is absent unless `chartPlaceMayLeave` allows it.
- **User scope and portability.** Every new route has a cross-user matrix recipe (`corepack pnpm mutation:user-scope`, `node scripts/check-user-scope.mjs`); no new SQL construct (`corepack pnpm portability`); the place index is in memory.
- **Packs.** Valid and invalid fixtures per error code; the 12.8 hostile-input refusals (reserved key, oversized table, a table that does not exist, rules that start from each other in a circle, a school naming a missing table) for every new chart-data pack; two packs of one method coexist and the chosen one wins.
- **Mirror and transfer.** The new entity fields (5.2, 5.3) round-trip through the plain-file mirror and the entity transfer (P5).
- **i18n and terms.** en, zh-CN and the generated zh-TW (`corepack pnpm i18n:zh-tw --check`); the chart-term coverage test is extended to every new term; Sanskrit, Hebrew, Maya and Nahuatl names are listed in `docs/WORDING-REVIEW.md` for a native reader.
- **UI.** axe in all states, keyboard-only flow, 390 px, forced colours; an e2e spec per new provider page; a spec that a system's page and bundle section are absent while its Settings switch is off.
- **Docker.** After any built-in asset (packs, gazetteer, `sefstars.txt`), rebuild the image on OrbStack and boot it read-only; the pack and chart smokes pass (AGENTS.md, memory of 2026-11-05).
- **Roadmap acceptance sentence (proposed for the SPEC row).** "Each new provider is off until switched on (a reading provider also needs the operator's list); every provider's output is a calculation with the 12.1 footer; nothing draws, picks or suggests; every egress passes the gates of 10.5; the golden fixtures of each slice pass."

## 9. SPEC, README and schema touch points (none authorised)

`SPEC.md`, `README.md` and `schemas/` (generated from SPEC Appendix A, ADR-0002) belong to the owner; AGENT-RULES says an authorisation is per round and lists the exact edits. **Nothing below is authorised, and nothing in this plan edits them.** MM.1 (packs) needs nothing from it except E10, for the I Ching English text.
If the owner says go (question 3), the exact text of every edit is drafted first in `docs/handoffs/mm-spec-proposal.md` (the way M8's fifteen edits were) and applied only as listed.

| # | Where | Edit | Needed by |
|---|---|---|---|
| E1 | SPEC 16 and the numbering note; README Roadmap and Features | A row for MM (name per question 16) with the acceptance sentence of section 8 | the first slice |
| E2 | SPEC 12.1 | `requires` gains `'spelling'` and `'property'`; a sentence on calendar providers (reading and entity) and chart providers (entity) | MM.3c, MM.7 |
| E3 | SPEC 12 | One section per provider in the style of 12.4 to 12.6: mesoamerican, hebrew, numerology, gematria, western-timing, western-events, western-synastry, vedic, kp, human-design, feng-shui; amendments to 12.2 (the almanac block) and 12.4 (the extra natal blocks) | each slice, with its slice |
| E4 | SPEC 12.8 and docs/CHART-DATA-PACKS.md | The chart-data pack file names and schools of each new method | each slice |
| E5 | SPEC 5.9 and Appendix A.10 (then `schemas/entity.v1.json`); 14.3 mirror | Optional `spellings` (`latin`, `hebrew`) on an entity; on a `property` entity an optional `facing_degrees` and `period` (5.2, 5.3) | MM.3c, MM.7 |
| E6 | SPEC 10.5 | The rules of 5.2: name-derived values, `spellings` as name terms, the place rule for new providers, pairs | MM.3c |
| E7 | SPEC 6 and a new Appendix A schema; 14.3 | A `places` pack kind, only if question 14 is (b) | MM.2 (b) |
| E8 | SPEC 6.6 | The prose list of adapters gains the new ids (Appendix A.9 leaves `adapter` an open pattern and needs no edit) | each slice |
| E9 | SPEC 5.13 (Settings) | A per-system switch (`methods.<id>.enabled`, off by default, question 7) and one option group per system beside the `charts` group | MM.0, each slice |
| E10 | SPEC 7.7 and 6.6 | The I Ching hexagram text: locale-keyed fields beside `judgment_zh`, `lines_zh` and `extra_line_zh` | MM.1 |
| E11 | SPEC Appendix A.3 | An optional `source` and `certainty` on a meaning, only if question 24 is (a) | MM.1 |

**What each cut needs.** MM.1 packs: nothing, except E10 for the I Ching English text (the pack can wait). MM.2 as a bundled asset: nothing; the data licence goes in `docs/LICENSING.md` and `docs/ATTRIBUTION-deps.md` (agent-owned), and 12.8 already says the Swiss data files follow the library's dual licence, which covers `sefstars.txt`. The thinnest cut: E1, E3 (mesoamerican, hebrew), E4, E8, E9 and E10. Each later slice adds its own E3, E4 and E8; E5 and E6 arrive with MM.3c; E2 and the property part of E5 with MM.7.

Everything else the plan adds (providers, packs, routes, UI) is code and data under existing rules and needs an ADR, not a SPEC edit.

## 10. Risks and unknowns

| Risk / unknown | Why | Mitigation |
|---|---|---|
| Reference text and licences | The catalogue's editorial text is proprietary; modern traditions (angel numbers, Human Design, crystal lore) have copyrighted source texts | Public-domain and open sources only, cited per entry; the M8 pipeline with owner sign-off; no catalogue text in the repo (Appendix B holds operation ids only); names shipped only when their licence is confirmed (question 9) |
| False authority | A neat table reads as fact; some systems have thin evidence | Every background entry carries a certainty (M8); wording says "tradition", never "will"; the disclaimer of the README applies; crystal and Ayurveda text makes no health claim |
| Name-derived values leak | A number computed from a real name travels under a pseudonym | 5.2: numbers only, no breakdown unless profile `none`, `spellings` as redactor name terms; the gate matrix tests it |
| School and option explosion | Nine new providers multiply Settings | Each provider is off until switched on (question 7); one Settings group per system; defaults are the common conventions; options appear only for an enabled system |
| Bundle size and token cost | More context per reading | Off by default; per-reading context toggles as for the existing providers; the almanac block is a switch of its own |
| Declarative rules too weak | Human Design types, dasha systems and varga rules may need code | The 12.8 precedent: tables in packs, the rule walker in code, and the pack may only choose between rules the code has |
| Library facts | `Intl` Hebrew data may differ between engines; `sefstars.txt` was not tested with the file present; `lunar-typescript` almanac data is trusted, not audited | Engine parity test in MM.3b; fixed stars listed unavailable without the file; almanac fixtures read from the library and checked against a published almanac in the evidence step |
| Conventions disagree | Ayanamsa, year length, correlation constants, replacement stars | Schools, never silent choices; the snapshot records which |
| Cultural and religious material | The K'iche' day count, Kabbalah and Jyotish are living traditions | Respectful, sourced backgrounds; names in the originals with glosses; a native reader for zh wording (WORDING-REVIEW) |
| Layout work balloons | Square charts and bodygraphs are new picture families | Closed node vocabulary as in M7; tables first, pictures as their own slice |
| Collision with work in flight | MM.3c and MM.7 add entity fields (`spellings`, the property facts), and the entity-transfer work (ET) is changing the entity domain, the mirror and the transfer; i18n catalogs are shared | MM.0 to MM.3b do not touch the entity domain and can start any time; sequence MM.3c and MM.7 after ET lands (question 15); new strings in their own catalog area |
| Scope against the roadmap | M10 and M11 are still planned; this adds 102 to 131 days | Slices release separately behind their switches; the thinnest cut is useful alone; the owner sets the order |
| Unknowns | Whether the owner wants more than a few of these; how the evidence steps resolve the disagreements; the real size of the gazetteer; whether an unbounded spread exists for dreams; whether the picker's browse list copes with 2,000 symbols (type-ahead returns 12 hits, the browse list has no virtualisation that I found) | Evidence steps first; measure in MM.1 and MM.2; the dream pack starts small |

## 11. Questions for the owner (recommended default first)

1. [x] **Direction.** **Answered 2026-11-18: the SDK is a catalogue only; its API is never used (box at the top).**
2. [ ] **Scope and order.** *Open.* (a) MM.0, then MM.1 and MM.2 together, MM.3, MM.4, MM.5, then MM.6 and MM.7. (b) Only the thinnest cut (MM.0 to MM.3b) for now. (c) Only MM.1 (packs). **Default a**; b is the cheap way to look before committing 100 days.
3. [ ] **SPEC edits (yours).** *Open.* (a) When you say go, I draft the exact text of every edit in section 9 in `docs/handoffs/mm-spec-proposal.md` (as M8 did), and you authorise the round. (b) Start with MM.1, which needs no SPEC change except E10 (the I Ching English text; that pack can wait). **Default a**, with b possible first.
4. [ ] **Borderline systems: biorhythm, Vastu, Ayurveda.** *Open.* (a) Parked. (b) Biorhythm only, as numbers with no rating. (c) All three, calculations only. **Default a**: no human act, a predictive-looking curve, health advice.
5. [ ] **Chinese almanac.** *Open.* (a) A facts block (建除, 二十八宿, 冲, 九星, 太岁), off by default; 宜忌 and 彭祖百忌 not shown. (b) The same, plus an opt-in switch for 宜忌. (c) No almanac. **Default a.**
6. [ ] **Date finders (择日, "best day for X").** *Open.* (a) Never built: it would suggest a date (P1). (b) A view over a list of dates the person names, showing facts per date and never ranking. **Default a.**
7. [ ] **Off by default.** *Open.* (a) Every new **provider** is off until switched on in Settings (calm interface, no extra tokens in bundles, like MCP and Professional); a reading provider also needs the operator's `SESHATLAS_PROVIDERS` list. Built-in packs install like any pack and the person chooses; they have no switch. (b) On. **Default a.**
8. [ ] **Names.** *Open.* (a) A Latin spelling the person types in an explicit field; no automatic romanisation of 中文 names; the rules of 5.2; the numbers travel whenever `keep_birth_data` lets a chart travel. Chinese-name numerology by stroke count (五格) is outside this plan. (b) The same, with its own switch in the redaction options for name-derived numbers. (c) (a) and add 五格 as MM.3e (it needs stroke tables and a source). **Default a.**
9. [ ] **Human Design wording.** *Open.* (a) Gates, lines, centres and channels by number and id; the names of gates, channels and centres, and the type, profile, authority and definition labels, only after the evidence step confirms their licence; no keynotes, strategy, signature or not-self text (authority is the tradition's decision advice, so it is held to the same check). (b) Numbers only, no labels. **Default a.**
10. [ ] **Dream dictionary source.** *Open.* (a) A small curated set with neutral associations, sourced in the evidence note and a companion guide pack. (b) Import a public-domain dictionary whole (period wording, often predictive, shown as a source text). **Default a.**
11. [ ] **Crystal and similar wording.** *Open.* (a) Associations, with the certainty in a guide pack and `ATTRIBUTION.md`; no health claim. (b) A deck of names with no meanings. **Default a.**
12. [ ] **Vedic scope.** *Open.* (a) MM.5a to MM.5e; Shadbala and the yoga catalogue later. (b) MM.5a only first. (c) Everything, Shadbala included. **Default a.**
13. [ ] **Vedic and bodygraph pictures.** *Open.* (a) Square layouts right after MM.5a; the bodygraph later. (b) Tables only until you ask. **Default a.**
14. [ ] **Places.** *Open.* (a) A bundled asset first, like the Swiss files: no SPEC edit, and the thin cut stays thin; a pack kind can follow. (b) A `places` pack kind now: several gazetteers, the person chooses (a SPEC edit, 4 to 6 more days, a size budget; 6.2). **Default a.** You have said you prefer data over built-in (decision 24), so this is yours: a gazetteer is the weakest case for several coexisting packs, since one good list serves everyone, and the pack kind is new end to end.
15. [ ] **Place in the order.** *Open.* (a) MM.0 to MM.3b any time (they do not touch the entity domain); MM.3c and MM.7 after the entity-transfer work lands; the rest in the order of section 1, at your pace beside M10 and M11. (b) After M11. (c) Everything now. **Default a.**
16. [ ] **Name.** *Open.* (a) "More methods", id `MM`. (b) Another name. **Default a.**
17. [ ] **KP horary (a typed number 1 to 249).** *Open.* (a) Parked (MM.8) until the owner chooses where the number lives (a reading's `cast`, as the I Ching) and the no-prefill rule of section 8 is designed. (b) Design and build it with MM.5c. **Default a.**
18. [ ] **Feng Shui facing.** *Open.* (a) Taken as measured, with a plain note whether it is a compass reading. (b) Add a magnetic declination model (a data table by place and year). **Default a.**
19. [ ] **Fixed-star file.** *Open.* (a) Bundle `sefstars.txt` after the evidence step confirms its licence and that it works (a decision like ADR-0057). (b) No fixed stars. **Default a.**
20. [ ] **Release shape.** *Open.* (a) Each slice ships on its own behind its Settings switch. (b) One release when all are done. **Default a.**
21. [ ] **Verdict-adjacent facts (MM.5d, MM.5e).** *Open.* (a) Placement geometry as rule-held lines without the tradition's pattern name (no "Manglik", "Kalsarpa", "Sade Sati"), and points per koota with no total. (b) The pattern names as pack labels, and the total, each with pack and source. (c) Not built. **Default a**, because the sum out of 36 is the score and a dosha name is a verdict in a word.
22. [ ] **Event list (MM.4c).** *Open.* (a) Built as in 6.4: a window the person names, dated astronomical events, no score, no default window. (b) Not built. **Default a.**
23. [ ] **Value-laden names.** *Open.* The tradition's own names for a placement or time slot, which R2 proposes to show as plain names with no added sentence (the 亮度 and 四化 precedent): 建除 破 and 危, Rahu Kaal, the choghadiya names (Amrit, Shubh, Kaal, Udveg), the Eight Mansions directions, the "afflictions", the three killings and the Five Yellow, karmic debt, karmic lessons and challenges. (a) Shown as names, no added sentence. (b) Hidden behind an opt-in. (c) Numbers and positions only. **Default a**; this is the line the owner should draw, system by system.
24. [ ] **Source and certainty on a meaning.** *Open.* (a) Add optional `source` and `certainty` fields to a meaning (Appendix A.3, E11), so they travel with text that reaches an LLM. (b) Keep them in the guide pack and `ATTRIBUTION.md` only. **Default b** (no SPEC edit); a is the honest way to carry a modern tradition's label into a bundle.

## Appendix A. What was verified and what was not

**Read in the repo (2026-11-24):** `docs/AGENT-RULES.md`, `AGENTS.md`; SPEC sections 2, 8.4, 10.5, 12, 14.4, 16, 17; `docs/ideas/mre-reverse-engineer.md` (format, slicing, questions) and the headings of the other ideas docs; `docs/OPEN-QUESTIONS.md`; `schemas/deck.v1.json`, `schemas/spread.v1.json`;
`packages/core/src/methods/{ids,freeform,oracle,iching,iching-data}.ts`; `packages/core/src/providers/{registry,ephemeris,lunar}.ts`; `packages/core/src/rectify/types.ts` (soft technique ids) and `rectify/sun/`; `packages/core/src/domain/entity.ts`; `apps/web/src/lib/reading/{location,card-search}.ts` and `CardChooser.svelte`;
`apps/server/src/context/charts.ts`, `packs/chart-choices.ts`, `db/schema.ts`; the registration points of 5.1 (read, not changed).

**Probes run (2026-11-24, scratchpad, outside the repo; Node 24):**
- `sweph` 2.10.3-8 exports 107 names (104 functions) and 48 sidereal modes. With the three bundled files (`sepl_18`, `semo_18`, `seas_18`) these work with no extra file: solar and lunar eclipses (2026-02-17 annular, 2026-03-03 total), `solcross_ut` and `mooncross_ut`, `rise_trans` (Kuala Lumpur sunrise 07:00:56, sunset 18:58:44 local on 2026-11-24), `houses_ex` for Placidus, Whole Sign, Koch and Equal under tropical, Lahiri and Krishnamurti modes, ayanamsa values, mean nodes, a sidereal Moon with nakshatra and pada, and the Human Design design moment (the Sun 88 degrees behind: solving by `solcross_ut` and by bisection agree, 1989-10-20 06:28:49 UT for a 1990-01-15 06:30 UT birth; correctness not checked).
  Chiron and Ceres need `seas_18` (bundled). **`fixstar2_ut` fails** ("could not find star name regulus"): `sefstars.txt` is not bundled, and the likely cause was not tested with the file present.
- `lunar-typescript` 1.8.6 has the almanac methods named in 6.3 (`getZhiXing`, `getXiu`, `getDayChongDesc`, `getDaySha`, `getYearNineStar`, `getMonthNineStar`, `getYearPositionTaiSui`, `getDayYi`, `getDayJi`, `getPengZuGan`); for 2026-11-18 it returned 建除 收, 宿 箕, clash (庚寅) 虎.
- Node `Intl` with `en-u-ca-hebrew` gave 2026-11-18 as 8 Kislev 5787.
- A search of the source for each candidate system found none built, apart from sidereal longitudes (SPEC 12.4) and the progressions and solar arc inside MRE.

**Catalogue.** SDK 1.3.9 (read 2026-11-18) and 1.3.12 (2026-11-24): `specs/openapi.json`, README and package metadata, and the service's terms and pricing pages (read once, 2026-11-18: results may be stored, no free or personal plan, the licence of the service is "Proprietary"). The terms may have changed since. The classification of section 2 is mine.

**Not verified:**
- the correctness of any formula, table or convention of any system (each evidence step does that, with cited sources);
- the catalogue's response payloads (only its operation list was read);
- `sefstars.txt` with the file present; ICU Hebrew-calendar parity across engines; the gazetteer's size and licence; whether an unbounded spread exists for dreams; the card browse list at 2,000 cards;
- every zh wording; the legal status of any reference text, of the Human Design vocabulary and of the service's terms (a prompt for the owner, not advice);
- the agent-day estimates (by analogy with MRE, not measured).

## Appendix B. Operations that do not carry over

Generated from `specs/openapi.json` of SDK 1.3.12 by a throwaway script (not in the repo); only operation ids are recorded, no catalogue text. Reports (9), location (3), languages (2) and usage (1) are not methods and are not listed.

**P1: the service draws, casts or picks (19)**
- Tarot: getDailyCard, drawCards, castCareerSpread, castCelticCross, castCustomSpread, castLoveSpread, castThreeCard, castYesNo
- I Ching: castReading, castDailyReading, getDailyHexagram, getRandomHexagram
- Crystals: getDailyCrystal, getRandomCrystal. Dreams: getDailyDreamSymbol, getRandomSymbols. Angel numbers: getDailyAngelNumber. Numerology: getDailyNumber. Biorhythm: getDailyBiorhythm

**P2: horoscope or forecast prose (11)**
- Western: getDailyHoroscope, getWeeklyHoroscope, getMonthlyHoroscope, getYearlyHoroscope
- Chinese: getDailyZodiacReading, calculateAnnualForecast. Vedic: getVedicDailyReading, getKpDailyFinance
- Forecast: generateDigest, findSignificantDates, generateTimeline

**P2: the headline is a score, verdict or advice; only the raw numbers fit (25)**
- Western: calculateCompatibility. Numerology: calculateNumCompatibility. Biorhythm: calculateBioCompatibility, getForecast, getReading
- Chinese: calculateBaziCompatibility, getZodiacCompatibility, calculateDayMasterStrength, lookupAuspiciousDays. Mesoamerican: calculateMayanCompatibility. Kabbalah: calculateNameCompatibility
- Vedic: calculateGunMilan, calculateDashakoot, calculatePapasamyam, detectYogas, checkManglikDosha, checkKalsarpaDosha, checkSadhesati (the three checks become "rule held" lines, MM.5d)
- Ayurveda: calculateAyurvedicConstitution, getRitucharya, getDinacharyaSchedule, getDailyAyurvedaReading
- Vastu: calculatePlotAnalysis, calculateRoomCompliance, findGrihaPraveshDates
