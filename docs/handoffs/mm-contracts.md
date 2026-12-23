# MM: more chart methods on the entity page (contract)

Status: contract, 2026-11-24. **Nothing is started and no SPEC edit is authorised.** The plan and the reasons are in
`docs/ideas/more-methods.md` (cited below as "plan"); this file is the instruction to build the part of it that belongs on the entity page.
Read first: `AGENTS.md`, `docs/AGENT-RULES.md`, the plan sections named per slice, `docs/handoffs/mm-spec-proposal.md`,
`docs/handoffs/et-status.md` (the last change to the entity domain, mirror and transfer). `SPEC.md`, `README.md` and `schemas/` are NOT touched by
the build (section 2.2). The working name "MM" is the plan's; the owner has not named it.

Facts about the code below were collected read-only on 2026-11-24 at commit `8ff1ea1` (`file:line`). **Read each file again right before you edit it**;
line numbers drift in a shared tree.

## 1. What the owner asked for (2026-11-24)

The owner read the plan and asked which of its systems belong in the entity page's birth-chart area, then asked for a contract to build them in a
suggested order. That is **the only thing the owner has said**. It is not an answer to the plan's questions (section 2.1) and not a SPEC authorisation (section 2.2).

In scope, in this order (each is its own slice; section 4):
**MM.0** groundwork, **MM.3a** Mesoamerican, **MM.3b** Hebrew date, **MM.4b** Western extra blocks, **MM.4a** Western timing, an **owner review**,
**MM.6** Human Design, **MM.5** Vedic (5a, 5f, 5b, 5c, 5d), **MM.3c** numerology and gematria, **MM.7** Feng Shui.

Not built here (and not to be started from this file): oracle and spread packs and the dream dictionary (plan MM.1), place data (MM.2), almanac facts (MM.3d),
the dated event list (MM.4c), synastry and composite (MM.4d), Ashtakoota and Dashakoot matching (MM.5e: they need two entities), the parked systems
(biorhythm, Vastu, Ayurveda), KP horary, Shadbala and the yoga catalogue, a bodygraph picture, astrocartography, Chinese-name numerology (五格), date finders,
and anything that draws, casts or suggests. Section 8 lists them again with the reason.

## 2. Gates

### 2.1 Decisions this contract assumes (the owner has not made them)

The plan's section 11 has 24 questions, all open except question 1. This contract takes the plan's recommended default for each one below. **Each is
an assumption, not a decision.** If the owner answers otherwise, the slice named in the last column changes.

| Plan Q | Topic | Assumed (the plan's default) | Slices that change if the owner differs |
|---|---|---|---|
| 2 | Scope and order | The order of section 4, with a review stop before Human Design | all |
| 3 | SPEC edits | The owner authorises edit rounds one at a time (section 2.2) | all |
| 7 | Off by default | Every new system is off until switched on in Settings (5.3) | all |
| 8 | Names | A Latin spelling the person types; numbers only leave; no 五格 | 3c |
| 9 | Human Design wording | Ids and numbers first; gate, channel, type and authority **names** only after the evidence step confirms their licence; no keynotes, strategy, signature or not-self text | 6 |
| 12 | Vedic scope | 5a to 5d; Shadbala and yogas later. **5e (matching) is left out here** because it needs two entities | 5 |
| 13 | Vedic pictures | Square layouts right after 5a | 5f |
| 15 | Order against other work | MM.3c and MM.7 last, after ET (entity transfer) is in; ET is built per `et-status.md` | 3c, 7 |
| 16 | Name | MM | docs only |
| 19 | Fixed-star file | Bundle `sefstars.txt` after the evidence step confirms the licence and that it works | 4b |
| 20 | Release shape | Each slice ships alone behind its switch | all |
| 21 | Verdict-adjacent facts | Placement geometry as "rule held" lines without the tradition's pattern name; points per koota with no total (koota is out here) | 5d |
| 23 | Value-laden names | A tradition's own name for a placement or time slot (Rahu Kaal, a dignity name, a Kua direction name) is shown as a name with no added sentence | 3a to 7 |
| 24 | Source and certainty on a meaning | Not added (no SPEC Appendix A.3 edit); certainty lives in guide packs and `ATTRIBUTION.md` | glossaries |

If you need an answer that is not in this table, **stop and ask** (section 2.3).

### 2.2 SPEC rounds

`SPEC.md`, `README.md` and `schemas/` belong to the owner (AGENT-RULES). The build **never edits them**. The edits the slices need are drafted in
`docs/handoffs/mm-spec-proposal.md` as rounds (R-0 is drafted; the others are drafted by you, in the same format, after the slice's evidence step).

For every slice, in this order:
1. Run the slice's **evidence step** (5.6). It needs no SPEC edit and may run while an earlier round waits for the owner.
2. Draft the slice's round in `mm-spec-proposal.md` ("Round R-x": where, exact old and new text, validated on a copy of SPEC.md). Commit it.
3. **Stop for that round.** Build only when `docs/AGENT-RULES.md` or your brief shows the owner authorised the round, by name. The owner (or the orchestrator) applies it and logs it in
   `docs/handoffs/spec-edit-log.md`. You do not apply it and you do not add the decision line to AGENT-RULES (it has another agent's uncommitted hunk).
4. Build the slice.

Exceptions that need no round: **MM.0** (a refactor and tests, 4.1). Everything else needs its round first.

Hard stops from the checks: `corepack pnpm schemas:check` (part of `check`) compares `schemas/entity.v1.json` with SPEC Appendix A.10 (ADR-0002), and `entity.v1.json`
has `additionalProperties: false`. So **MM.3c.1 and MM.7.1 cannot go green until their round (R-3c, R-7) is applied.** The settings document has no JSON Schema (it is
Zod in `domain/settings.ts`), so the switch and options need no schema edit; `schemas/*.json` do not list provider ids (checked 2026-11-24).

### 2.3 Stop and ask the owner

Stop, write the question in the slice's status file, and do not guess, when:
- a licence is unclear (a name list, a table, `sefstars.txt`, any Human Design vocabulary), or two reputable sources disagree and neither is the common convention;
- you would need to change SPEC.md, README.md, `schemas/`, or any existing provider's output;
- a wording could read as advice, a verdict or a prediction (P2) and the pack or the plan does not settle it;
- a slice needs an interface or a table the plan did not foresee (for example an `EphemerisBackend` change, a new `ChartRef.view`).

## 3. The principles, applied

| Principle | What it means for every slice |
|---|---|
| **P1** No draw, pick, suggest | No random call outside the guard's allow-list (`corepack pnpm guard`). No default window, no "best date", no suggested target. Every input a method needs (a year for a return, a spelling, a facing) is typed by the person, never prefilled, remembered or suggested. |
| **P2** Calculate, never interpret | Providers return raw facts and end each render with `Computed by <id> v<version>. This is a calculation, not an interpretation.` (SPEC 12.1; grep the existing footer helper and reuse it). No score, verdict, strength, "compatible", advice or forecast. A tradition's name for a placement is pack data shown as a name only (Q23). A rule that held is worded "rule held", with its pack and source. Run the P2 lint (`GUIDE_P2_LINT`, `packages/core/src/guides/p2-words.ts`) on every pack text and add a test that scans every provider render string for the same words. |
| **P3** Recomputable | A payload is a function of stored inputs and recorded options, libraries and pack `{ id@version, hash, school }` (12.8). Nothing a provider computes is written to the record by itself. A disabled system's stored snapshot is never read (5.3). |
| **P4** Everything is data | Tables are YAML chart-data packs with schools (12.8), not code constants. Built-in packs load through the user-pack path. Code holds the algorithm. |
| **P5** Files are the backup | Every new entity field round-trips the plain-file mirror, the backup and the entity transfer (5.7). |
| **P7** Privacy | Every egress passes the chart gate and, for place-derived parts, the place gate (5.5). New data that is name-derived or place-like gets its rule written down first (5.7). |
| **P9** Layers | Built-in packs are never edited by a person; a swapped pack is a new id. |
| **P10** Human origin | The person types the spelling, the facing, the target date and every option. Nothing is written to the record by a provider. |

Also binding, from AGENT-RULES: the database-portability rules (new columns use `text`, `integer`, `real`, `bool()` or `json()` only, through the Drizzle lock, `corepack pnpm portability`
green, no new baseline entry), the privacy rule (log no name, text, spelling, date of birth or place), WCAG 2.2 AA and keyboard-complete UI, en and zh-CN complete with zh-TW generated.

## 4. Scope, order and dependencies

The slices touch the same hot files (5.2). **Run slices one at a time, in this order.** Inside a slice, writers work in parallel on disjoint paths (5.10).
Day figures are the plan's section 7, by analogy with MRE, not commitments.

| # | Slice | Provider id (settings group) | Shows as | Round | `check` blocked until the round? | Plan days |
|---|---|---|---|---|---|---|
| 1 | **MM.0** groundwork | none | no visible change | none | no | 3-4 (part) |
| 2 | **MM.3a** Mesoamerican | `mesoamerican` (`mesoamerican`) | own tab | R-0 then R-3a | no | 4-5 |
| 3 | **MM.3b** Hebrew date | `hebrew` (`hebrew`) | own tab | R-3b | no | 3-4 |
| 4 | **MM.4b** Western extra blocks | none; options of `western-astrology` (group `western`) | blocks on the Western tab | R-4b | no | 5-7 |
| 5 | **MM.4a** Western timing | `western-timing` (`western_timing`), on demand | panel on the Western tab | R-4a | no | 6-8 |
| | **OWNER REVIEW STOP** (section 4.1) | | | | | |
| 6 | **MM.6** Human Design | `human-design` (`human_design`) | own tab | R-6 | no | 8-10 |
| 7 | **MM.5a** Vedic core | `vedic` (`vedic`) | own tab | R-5a | no | 10-12 |
| 8 | **MM.5f** Square layouts | pictures for `vedic` | pictures in the tab | R-5f | no | 6-8 |
| 9 | **MM.5b** Divisional charts | inside `vedic` | blocks in the tab | R-5b | no | 5-6 |
| 10 | **MM.5c** KP | `kp` (`kp`) | own tab | R-5c | no | 5-7 |
| 11 | **MM.5d** Ashtakavarga, rule held | inside `vedic` | blocks in the tab | R-5d | no | 4-5 |
| 12 | **MM.3c.1** `spellings` field | none | a field in the entity form | R-3c | **yes** | part of 8-10 |
| 13 | **MM.3c.2** Numerology | `numerology` (`numerology`) | own tab | R-3c | no | part of 8-10 |
| 14 | **MM.3c.3** Gematria | `gematria` (`gematria`) | own tab | R-3c | no | part of 8-10 |
| 15 | **MM.7.1** `property` facts | none | fields in the entity form | R-7 | **yes** | part of 8-10 |
| 16 | **MM.7.2** Kua and Eight Mansions | `feng-shui` (`feng_shui`) | own tab | R-7 | no | part of 8-10 |
| 17 | **MM.7.3** Flying Stars, annual stars | inside `feng-shui` | blocks in the tab | R-7 | no | part of 8-10 |

### 4.1 Owner review stop

After MM.4a, stop and write `docs/handoffs/mm-status.md` (5.10) for the owner: what shipped, what each switch does, what the tabs look like, what the evidence steps
found, and the plan's open questions that are still open. **Do not start MM.6 until the owner says to.** MM.5 is the largest single investment (plan section 1).

### 4.2 Tabs

The person page may end with up to eleven tabs (three built-in plus eight providers). That is accepted: **only an enabled system has a tab** (5.3), `Tabs.svelte` wraps tabs onto a
second line instead of scrolling (`apps/web/src/lib/components/Tabs.svelte:81`), and it already does roving tabindex with arrow keys, Home and End. **No grouped tab**: one tab per
provider id. Check 390 px and keyboard-only with every system on (the e2e spec of MM.3a does it, each later slice re-runs it).

## 5. The cross-cutting contract

### 5.1 A chart provider here

SPEC 12.1 as built: `id`, `version`, `appliesTo`, `requires`, `compute`, `render`, `cacheKey` (`packages/core/src/providers/types.ts:78-89`). `requires` has **no runtime reader**
(it is documentation), so applicability is enforced by 5.4, not by that field. The registry is `PROVIDERS` in `providers/registry.ts:119-125` (an open `Record<string, ContextProvider>`).
The closed list of entity chart ids is `CHART_PROVIDER_IDS` in `api/views/context.ts:33`; a new id is added there and typed everywhere through it.

For each new provider:
- `appliesTo: ['entity']`. `SESHATLAS_PROVIDERS` refuses entity-only ids by design (`registry.ts:144-161`); leave that. **There is no operator list for these systems.**
- `version: '1'`. It is bumped when output changes (12.1). Every option is in `cacheKey`; the head is `chartKeyHead` (`providers/chart.ts:96`), the birth part `birthKey` (`:103`).
- The payload is a JSON object with a **fixed key order**, and records `library` versions, the resolved `options` and, when a pack applies, `pack: { id@version, hash, school }` (12.8). Library versions that a test compares with `package.json` live in `LIB_VERSIONS` (`providers/chart.ts:12`); add any new library there.
- `render(payload, locale)` is deterministic Markdown ending with the footer (P2 row above). Prompt variables are `{{<prefix>.<section>}}`, one per payload section plus `footer`. The prefix is the settings group name. `api/views/llm.ts:40` only describes the existing names (`ziwei.*`, `bazi.*`, `western.*`); find where the composer resolves `{{...}}` variables, check there whether an underscore is accepted, and if it is not use the id with hyphens removed and say so in the ADR.
- New error codes extend `ChartErrorCode` (`providers/chart.ts:18-29`) and **must be mapped** in `REASON` (5.4).
- Pure core code. No network module, no `Math.random`, no clock read inside `compute` (the as-of instant comes from the input, as `asOfOf` does).
- Pure date or arithmetic providers run in core and could run in the browser; nothing here requires that, but do not import `node:` modules into `packages/core/src/providers`.

| Provider id | Settings group | Prompt prefix (proposed) | Applies to |
|---|---|---|---|
| `mesoamerican` | `mesoamerican` | `mesoamerican` | entity |
| `hebrew` | `hebrew` | `hebrew` | entity |
| `western-timing` | `western_timing` | not in prompts (view only, 4.5) | entity, on demand, **not in `CHART_PROVIDER_IDS`** |
| `human-design` | `human_design` | `human_design` | entity |
| `vedic`, `kp` | `vedic`, `kp` | `vedic`, `kp` | entity |
| `numerology`, `gematria` | same | same | entity |
| `feng-shui` | `feng_shui` | `feng_shui` | entity |

### 5.2 Registration checklist (collected 2026-11-24; the plan's 5.1 is the shorter list)

A new id in `CHART_PROVIDER_IDS` must be handled at each point. **Several are `if/else` chains whose last branch is Western**, so a missing branch compiles and silently renders Western: MM.0 removes those first.

**core** (`packages/core/src`)
- `providers/registry.ts:119-125` PROVIDERS entry; `providers/chart.ts` error codes (`:18-29`), `requireBirth` (`:50`), `requireGender` (`:62`), `chartApplicability` (`:77`).
- `api/views/context.ts`: `CHART_PROVIDER_IDS` (`:33`), `ChartReason` (`:36-52`, a closed enum), `ChartState` (`:95-110`), copy request `provider_id` enum (`:177-178`), `CHART_EXPORT_KINDS` (`:195`, pictures only), style family (`:281`, pictures only).
- `domain/settings.ts`: `ChartSettingsInput` (`:40`, a strict object, one group per system), `ChartSettings` (`:96-131`), `DEFAULT_CHART_SETTINGS` (`:135-168`), `resolveChartSettings` (`:194-207`), `explicitChartKeys` (`:213-224`, **hard-codes** `['ziwei','bazi','western']`).
- `domain/export.ts:83-91` `ChartRef`: `providers` is `z.array(z.string())` (open); `view` is a closed enum used by pictures only.
- `packs/context.ts:21-30` `BUILTIN_ADAPTERS`; `packs/check-other.ts:138` (western) and `:163-164` (ziwei, bazi) dispatch a method pack to its parser; `methods/pack-choice.ts:39-43` `BUILTIN_PACK_ID`; `guides/choice.ts:6-17` `BUILTIN_GUIDE_SCOPES`.
- `api/views/llm.ts:40` (a comment naming the variable groups; the prefixes are enforced elsewhere, see 5.1); `bundle/render.ts:98-118` the two gates, `:218`.
- Pictures only (5f): `chartviz/terms.ts:10` `CHART_TERM_KINDS` and `:109` `SPACES`, `chartviz/export-strings.ts:12`, `chartviz/style.ts:513`, `api/views/learn.ts:196`.

**server** (`apps/server/src`)
- `context/charts.ts`: `CHART_IDS` (`:45-46`), `REASON` (`:68-80`), `applicable` (`:191-198`, **requires gender for every non-Western id and feeds Western `'male'`**), the loop `for (const id of CHART_IDS)` (`:282`, ungated), reuse (`:299-303`), `ENTITY_IDS` (`:405`), `CHART_VARIABLES` (`:431-435`), `VARIABLE_PROVIDER` (`:449`), `chartText` (`:496-517`, **final `else` is Western**).
- `context/chart-options.ts:35-74` `chartOptionsFor` (**Western is the fall-through**); `context/chart-packs.ts:98-102`, `:132-185` (school check loop at `:141`), `:191-217`; `packs/chart-choices.ts:18` `CHART_ADAPTERS`, `:56-90`.
- `settings/routes.ts:135-168` `chartsView` and `mergeCharts` (loop over groups at `:159`), `:208-217` PUT check, `:243-256` PATCH check.
- `context/charts-route.ts:14,33` (`GET /api/entities/:id/charts`, writes nothing); `entities/page.ts:170` `ensureEntitySnapshots` (the entity page writes the snapshots: `context/snapshots.ts:144` deletes all of the owner's rows then inserts); `entities/page.ts:211-212`.
- Egress: `llm/bundle.ts:468-489` (gates) and `:546-552` (**a literal provider list at `:550`**); `context/charts-export.ts:136,144` (+ kinds `:71-84`, `:320-333`); `context/charts-copy.ts:44,59`; `mcp/tools-entities.ts:264,279` (`get_entity_chart`, enumerates `CHART_IDS` `:281-283`); web `charts/export.ts:122,130`.
- Mirror and backup: `mirror/export.ts:365-377` and `:417` (`derived_charts` when `withCharts`); `mirror/import.ts:532,594-598`.

**web** (`apps/web/src/lib`)
- `charts/EntityCharts.svelte:54` (**hard-coded `PROVIDERS`**), tabs `:247-262`, body `:278`; `charts/ChartView.svelte:31,44-52` (an unlisted id lands on the failure text); `charts/ChartCard.svelte:86,111,216` (**`:111` styles any unlisted id as 八字**); `charts/ChartPrint.svelte:92,99`.
- `charts/copy.ts:9-13` `CHART_TAB`; `charts/last-chart.svelte.ts:8-9` (`known()` drops an unlisted id from memory); `charts/language.ts:10` (**a hand-written `ChartProvider` union**) and `:73-75`; `charts/export.ts:19-23` (`EXPORT_KINDS`, exhaustive `Record`); `charts/payload.ts:16,23,30` (one guard per provider); `charts/records.ts:27`.
- `settings/ChartsForm.svelte:104-106,210-228,262`; `settings/ChartStyles.svelte:18` (pictures only); `settings/MethodPacks.svelte:36` (groups come from data, no edit).
- `help/Background.svelte` takes `scope={id}`; a guide's `scope` must equal the provider id.
- i18n: `i18n/{en,zh-CN}/charts.ts` hand-written, `zh-TW/charts.ts` **generated** (`corepack pnpm i18n:zh-tw`; `--check` is in `check`), lazy area `charts` (`i18n/catalogs.ts:97-103`).

**packs and tests**
- Method pack folder under `packages/packs/methods/<id>-default/`; `packages/packs/packs.test.ts:438-446` expects **24** pack folders (decks, spreads, methods, prompts; guides not counted): bump it by one per new method folder. Each folder validates with zero errors and zero warnings.
- A method folder needs no line in `apps/server/scripts/build.mjs` (the `methods` folder is copied whole; `build-copies-packs.test.ts:30-32` guards it).
- Existing tests that enumerate: `providers/snapshot.test.ts:99-100` (`CONTEXT_PROVIDER_IDS` is compared as a literal list: update it with the new ids), `context/chart-options.test.ts:191-193`, `chart-terms-coverage.test.ts` and `chartviz/terms.test.ts` (**pictures only**: a tab with tables adds no term kind).

### 5.3 The enable switch (built by MM.3a, the first consumer)

There is no per-provider switch today (the nearest patterns are `professional.enabled`, `ProfessionalSection.svelte:205-209`, and the MCP switch). Build one, **in the `charts` group**, not in a new tree:

- Each new system has a group in `ChartSettingsInput` (named in 5.1) with `enabled?: boolean | null` (null clears, like every key of that object) and its options. Unset means **off**. The three built-in systems have no switch.
- A pure core helper `enabledChartIds(charts)` returns the built-in three plus every id whose group has `enabled === true`, in `CHART_PROVIDER_IDS` order. **Every reader goes through it**:
  the loop at `charts.ts:282`, `ENTITY_IDS` (`:405`), `ensureEntitySnapshots`, `chartVariables`, the bundle `charts` section (`llm/bundle.ts:546-552`), `charts-export`, `charts-copy`, MCP `get_entity_chart`, the mirror export of `derived_charts` (`mirror/export.ts:365-377`), and the web tab list.
  A stored snapshot of a disabled provider is **filtered out at read** (it is dropped for good the next time `writeSnapshots` runs, but until then it must not appear anywhere: a switch that only stops computing would leak it into a bundle or a mirror).
- Switching off needs no cache clear and no migration. Switching on computes on the next read (P3).
- `explicitChartKeys` (`domain/settings.ts:213-224`), `mergeCharts` (`settings/routes.ts:159`), `chartsView` (`:135-147`) and the web `ChartsForm.svelte` body (`:210-228`) all list the groups: add the new groups to each, and derive the list from one constant where you touch them.
- Settings UI: one row per system in the Charts form with a `Switch` (the pattern of `ProfessionalSection`), hint "While it is off, nothing changes", and that system's options shown **only while it is on**. Strings go into the settings area in en and zh-CN.
- Not built: an operator environment variable, and any combination with `SESHATLAS_PROVIDERS`. The plan's "operator list plus person switch" is for reading providers; these are entity-only.

### 5.4 Applicability, typed states, errors

`applicable()` (`charts.ts:191-198`) calls the core `chartApplicability(input, opts)` (`providers/chart.ts:77`), which is **not provider-aware**: it always requires a birth with a time and a gender, and the server feeds Western `'male'` to get past it. Replace it by a table in core, keyed by chart id, **before any new provider** (MM.0):

```ts
CHART_NEEDS: Record<ChartId, { time: 'time' | 'date'; gender: boolean; place: 'none' | 'optional' | 'required' }>
```

with `chartApplicability(id, input, opts)` reading it. The three built-in rows reproduce today's behaviour exactly (ziwei and bazi: time and gender; western: time, no gender, place optional).
`time: 'date'` is checked by a new `requireBirthDate(input)`: a birth must exist (`BIRTH_REQUIRED`); `time_known` may be any of `exact`, `approximate`, `date_only`, `unknown` (the last two only hide the time of day: `hidesTime` in `apps/web/src/lib/entities/entity.ts:38`).
**The civil date is the date of `birth.datetime` read in `birth.tz`.** Trap: check how the entity form stores a `date_only` birth (`birthBody`, `entities/entity.ts:214-233`) and prove with tests, for one zone east and one zone west of UTC, that the date read back is the date typed.

Errors: a code is a stable string in `ChartErrorCode`; the server maps it to a `ChartReason` through `REASON` (`charts.ts:68-80`, three renamed keys) and **falls back silently to `date_out_of_range` for an unmapped code** (`charts.ts:185`). MM.0 makes `REASON` an exhaustive `Record<ChartErrorCode, ChartReason>` so an unmapped code fails the type check. Every new code is added to `ChartErrorCode`, to `ChartReason` (`api/views/context.ts:36-52`), to `REASON`, to the web strings (`charts.reason.*`: find where the existing reasons are worded) and to the typed-state tests.
Codes by slice are in section 6. Existing codes to reuse: `BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`, `LONGITUDE_REQUIRED`, `DATE_OUT_OF_RANGE`, `OPTION_INVALID`, `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`, `EPHEMERIS_UNAVAILABLE`.
A chart that cannot be computed is a typed state with a code and a plain reason, never a guess.

### 5.5 Egress: the chart gate and the place gate

**A provider that reads only the birth date is still birth data.** A Tzolkin and Haab pair, or a Hebrew date, with the year and month that `pseudonymize` keeps, gives back the exact date. So **every new provider passes `chartsMayLeave`** (profile `none`, or `pseudonymize` with `keep_birth_data` and no month coarsening; `strip` never) at every site, and every part that depends on the birth place (houses, angles, Ascendant, whole-sign houses, sunrise-based times, lots that use the Ascendant) also passes `chartPlaceMayLeave` (`none`, or `keep_locations`). Without it the part is omitted and the chart says so, as Western does (SPEC 10.5).

Call sites to cover (collected): `chartsMayLeave` at `bundle/render.ts:218`, `llm/bundle.ts:478`, `charts-export.ts:136`, `charts-copy.ts:44`, `mcp/tools-entities.ts:264`, web `charts/export.ts:122`; `chartPlaceMayLeave` at `llm/bundle.ts:468`, `charts-export.ts:144`, `charts-copy.ts:59`, `mcp/tools-entities.ts:279`, web `charts/export.ts:130`. **The bundle's `texts(charts, ['lunar','moon'])` list is ungated: a new provider must never be added there.** Also web `copyGate` (`charts/copy.ts:17-23`) is a hint only and is known to read neither the copy profile nor month coarsening; the server is authoritative. Do not fix it here.

**Gate matrix test (every provider slice).** For each new provider, each profile (`none`; `pseudonymize` with and without `keep_birth_data`, with and without `keep_locations`, with and without `coarsen_dates: month`; `strip`) and each egress site above (bundle section, prompt variables, entity-page copy, file export, MCP `get_entity_chart`): the text leaves exactly when the gate allows it, a place-derived part is absent unless the place gate allows it, an ExportRecord is written when something is copied, and if it cannot be written nothing is copied. A new provider with no picture writes `chart_ref: { kind: 'entity_chart', providers: [id], ... }` with no `view`.

### 5.6 Evidence step, packs, guides

Every slice starts with an **evidence step** (plan section 5.4, `docs/GUIDE-PACKS.md`), read-only, producing `docs/handoffs/mm-<slice>-status.md` with an "Evidence" section:
- **Haiku collectors** gather tables, conventions and fixtures from primary and scholarly sources, each with a citation (edition and page, or a URL with the date read; a quote is at most 300 characters and only from public-domain or SPDX-licensed text). Collectors are read-only and report facts only. One **Sonnet consolidator** drafts the pack.
- **Never from the catalogue the plan was prompted by.** Do not read that SDK or its service, do not fetch its site, and do not put its name or any of its text in a brief, a pack, a test or a comment (plan 5.4, owner decision of 2026-11-18). Its operation list is a menu of what exists, nothing more.
- **Golden fixtures come from the evidence step**, each with its citation. The fixtures the plan mentions (2012-12-21 is Long Count 13.0.0.0.0, 4 Ahau, 3 Kankin under correlation 584283; 2026-11-18 is 8 Kislev 5787 in Node 24's `Intl`) are **leads to confirm**, not facts. The Human Design design-moment figures in the plan are explicitly unverified; use none.
- Where two reputable sources disagree, the difference becomes a **school** in `schools.yaml`, never a silent choice (12.8). A choice that is not "the common convention" goes to the owner (2.3).
- **Packs.** Each system has a built-in method pack `<id>-default` (adapter = the provider id, `input_kind: chart`, publisher `builtin`). Layout follows `bazi-default` (`packages/packs/methods/bazi-default/method.yaml`): table files with a top-level `tables` or `sets` key, and `schools.yaml` with `default:` and `schools:`. `docs/CHART-DATA-PACKS.md` documents ziwei and bazi only; Western has its own reader (`providers/western-data.ts:132,270,280`) with defaults duplicated in `providers/western-defaults.ts`. **For each new provider write a parser in `packages/core/src/providers/chart-data-<id>.ts` after `chart-data-bazi.ts`** (use the shared helpers `hostile`, `filesByName`, `schoolsOf`, `pickSchool`, `contentHash` in `chart-data.ts`), register it in `packs/check-other.ts` and `packs/context.ts`, and add a section for it to `docs/CHART-DATA-PACKS.md` (an agent-owned file) with `# example-pack:` blocks (they are loaded by `providers/chart-data-docs.test.ts`).
- **Hostile input** (12.8; tests for each new pack): a reserved key (`__proto__`, `constructor`, `prototype`), an oversized table (the limit is 200,000 values in total and 60 entries per map in the shared helpers), an id that is not `^[a-z][a-z0-9-]{0,39}$`, a table that does not exist, rules that start from each other in a circle, a school naming a missing table. A table that is wrong but valid cannot be caught: each table carries a `source` note.
- **Generated or hand-written.** `scripts/generate-chart-packs/index.ts` writes only `ziwei-default` and `bazi-default` from library data. A table that comes from a library (for example `lunar-typescript` for Feng Shui annual stars) may be generated the same way (a new module and an entry in that index, and `generated.test.ts` asserts the committed files equal the output); a table from a book is hand-written YAML with its `source`.
- **Glossary** (`packages/packs/guides/<id>-glossary/`): drafted by the Sonnet consolidator, every item `review: { status: draft, drafted_by: agent }`, sources per term, `scope` equal to the provider id, zero P2-lint warnings (`guides.test.ts` fails on one), `ATTRIBUTION.md` over 500 characters. The gate is `packages/packs/guides.test.ts`. A modern tradition is labelled modern with a `certainty`. **A tab may ship before its glossary**, but it must show no (i) button without a term behind it. Add the glossary's review to `docs/WORDING-REVIEW.md`; the owner signs off, you do not.
- **Docker.** After any built-in asset (a pack, `sefstars.txt`), rebuild the image on OrbStack and boot it read-only (`AGENTS.md`); run the chart smokes (`scripts/docker-chart-*-smoke.mjs`, `docker-guide-smoke.mjs`).

### 5.7 Entity fields: `spellings` (MM.3c.1) and `property` (MM.7.1)

An entity is **typed columns**, not a JSON blob (`apps/server/src/db/schema.ts:540-581`; JSON columns `consent`, `birth`, `birth_lunar`, `client`). A new optional field is a new `json()` column through a Drizzle migration under the lock (AGENT-RULES), and touches, in this order:

1. core: `domain/entity.ts` `entityFields` (`:158-176`), `CreateEntity` (`:179`), `PatchEntity` (`:194`; strict objects, unknown keys rejected), `api/views/entities.ts:41` `EntityView` (a `z.object` that **strips**: a field missing here vanishes from every response), `ProviderInput` (`providers/types.ts:11-21`).
2. server: schema and migration; `entities/store.ts:395-475` (`createEntity`, `patchEntity`); `entities/page.ts`.
3. **mirror:** `mirror/entity-file.ts` `entityFront` (`:38-72`, an explicit field list: **an unlisted field is dropped on export**), `parseEntityFile` (`:155-204`), `mirror/import.ts:564-565` (strict `Entity`: **an unknown key is refused on import**, so an older build cannot read a newer mirror: say so in the ADR) and `writeEntities` (`:609-613`).
4. **entity transfer:** `entities/transfer/zip-read.ts:247` (strict parse), `plan.ts`, `commit.ts:110-130,169`, `merge.ts:147-201`. A brought entry carries the field (the whole mirror file). **A placeholder stub never carries it** (`NameFields`, `zip-read.ts:214-221`; `placeholders.ts`). Extend the transfer **LEAK TEST** (`apps/server/src/entities/transfer/export.test.ts`) so a spelling or a facing of an entry that became a placeholder appears nowhere in the zip.
5. **purge and scrub:** the entity purge (`entities/scrub.ts` and the purge module; ET-8 in `OPEN-QUESTIONS.md` records what the purge does not yet scrub) must clear `spellings`.
6. web: `entities/entity.ts` `EntityDraft` (`:287`), `entityDraft` (`:300`), `entityBody` (`:318`), `EntityForm.svelte` (the `PLACED` map `:82-100`, the section where gender sits, `:263-275`).
7. SPEC Appendix A.10 and 5.9 (E5, round R-3c or R-7): **not by you** (2.2).

**`spellings`: `{ latin?: string, hebrew?: string }`.** NFC-normalised, trimmed, 1 to 200 characters each, no control characters; Hebrew letters only in `hebrew` (points stripped). Rules (plan 5.2, E6), tightened here:
- A name-derived provider takes `ProviderInput.spelling` (the typed spelling), never the entity `name`. The value enters `cacheKey` **as a hash, never as text** (reuse the hash that `contentHash` in `chart-data.ts:190` uses; if it is not synchronous in core, hash where the key is built and pass only the hash).
- The payload and render carry **numbers and the school only**: no spelling, no letter-by-letter breakdown. The page may recompute the breakdown in the browser from the entity; it is never stored, exported or logged.
- The numbers leave through the chart gate only (5.5). Under `pseudonymize` they travel beside a pseudonym: a small, stated residual leak the person accepts by turning on `keep_birth_data`. Say it in the ADR.
- `spellings` are **name terms for the redactor** (`redaction/redactor.ts:66-77`, beside `name` and `aliases`), so a spelling pasted into a note is replaced under `pseudonymize` and `strip`.
- **Decision proposed here (stricter than the plan):** the bundle's entity block and MCP entity reads **do not carry `spellings` at all**. Nothing needs them (the providers read them server-side), and a field that never leaves cannot leak. Mirror, backup, the entity's own export and the transfer carry it (P5).
- Not indexed by search. Not logged.

**`property`: `{ facing_degrees?: number, period?: 1..9 }`, only on `type: property`.** `facing_degrees` is a number in `[0, 360)` as measured with a compass (no suggestion, no declination correction: plan Q18 default); an out-of-range facing is refused at save with `FACING_INVALID` and an out-of-range period with `PERIOD_INVALID` (a 422 with a stable code; reuse the existing validation-problem shape). A `property` object on another type is refused. `ProviderInput` gains `property?`. It leaves only inside the Feng Shui payload, through the chart gate.

### 5.8 Web

- `EntityCharts.svelte`: **replace the hard-coded list** (`:54`) by the ids the server sent states for, in `CHART_PROVIDER_IDS` order. The three built-in tabs keep their behaviour exactly (a missing state still shows `charts.notShown`). A new system appears only if the server sent a state (it sends none while the system is off). Selection falls back to the first `ok` tab, not to `'ziwei'` when that tab is absent.
- `ChartView.svelte`: a branch per new provider (a `Payload` guard in `charts/payload.ts` beside `ziweiPayload` and `baziPayload`) rendering **tables** (the existing `StackedRows.svelte`, `PositionsTable.svelte` and `CountsTable.svelte` are the vocabulary; read them first). No new picture family before 5f. The footer is shown. `ChartCard`, `ChartPrint` and `ChartExportButton` must handle a provider with no picture explicitly (today `ChartCard.svelte:111` styles any unlisted id as 八字, and `ChartExportButton.svelte:75` falls back to `'western'`): a provider with no picture offers **copy as text** (the gate applies, 5.5) and **no picture, no print view**. Keep the three built-in systems' behaviour byte-identical.
- Tab labels: `charts.tab.<id>` in en and zh-CN (add to `CHART_TAB`, `charts/copy.ts:9-13`; **zh names of Maya, Nahuatl, Hebrew, Sanskrit and Human Design terms are listed in `docs/WORDING-REVIEW.md` for a native reader**, you do not settle them).
- The reason shown for a blocked tab states the exact fix ("Add a time of birth", "Type a spelling on the entry"), as the built-in tabs do.
- Accessibility: every new control has a visible label, is keyboard-complete, passes axe in every state, works at 390 px and in forced colours. A year or date control (4a) is a text or date input with no default value.
- i18n: new strings in the `charts` area (en, zh-CN) and the settings area; then `corepack pnpm i18n:zh-tw`. zh-TW is generated, never hand-edited.

### 5.9 Tests and acceptance (every provider slice)

1. **Golden fixtures** with citations from the evidence step, plus hand-worked cases whose steps are written in the test. Independent cross-checks (a published chart, a reference tool's output) are captured once in the status file, not run in CI.
2. **Determinism and recording:** the same inputs give byte-identical payload and Markdown; `cacheKey` changes with every option; the snapshot records provider version, libraries, options, pack `{ id@version, hash, school }`.
3. **Typed states:** one test per error code with the exact `code` and `reason`.
4. **Gate matrix** (5.5) and **switch-off test**: with the system off, no state, no tab, no snapshot read, no bundle text, no variable, no MCP output, no export, no `derived_charts` in the mirror; with it on, all of them appear.
5. **Packs:** valid and invalid fixtures per error code, the hostile-input refusals (5.6), two packs of one adapter coexist and the chosen one wins, the pack-count test bumped, `guides.test.ts` green.
6. **P1/P2 guards:** `corepack pnpm guard` green; a test scans every render string and pack text of the slice with the P2 word lists; no new module imports a network module.
7. **User scope and portability:** every new route has a cross-user recipe (`apps/server/src/test/cross-user/`; `corepack pnpm mutation:user-scope` stays at 16 of 16); `corepack pnpm portability` green with **no new baseline entry**.
8. **Existing tests unchanged.** No existing expected value changes. If one must, stop (2.3).
9. **Web:** a unit test of the tab (`EntityCharts.svelte.test.ts` has 36 tests: add a new file, do not rewrite it), axe, keyboard, 390 px; an **e2e spec** per provider (helper `person(diary, name, over)` in `e2e/harness/m6.ts:34`; the spec turns the system on through `PATCH /api/settings`, opens the tab, checks the typed-state fix text and the gate); a spec that the tab is **absent while the switch is off**.
10. i18n: `corepack pnpm i18n:zh-tw --check`; new terms listed in `docs/WORDING-REVIEW.md`.
11. **Docker** rebuilt and booted when a built-in asset was added (5.6).
12. `corepack pnpm check` green for your area, then commit (5.10).

Roadmap acceptance sentence (proposed for the SPEC row): "Each new provider is off until switched on; every provider's output is a calculation with the 12.1 footer; nothing draws, picks or suggests; every egress passes the gates of 10.5; the golden fixtures of each slice pass."

### 5.10 How to work

- `AGENTS.md`: use subagents to parallelise and to keep your context short. **Haiku** for collection (reading files, running commands, fetching sources, inventories); **Sonnet** for consolidation, code and moderate judgement; no Opus unless the orchestrator says so. At most 2 or 3 Sonnet agents at once. Give each a self-contained brief (goal, files to read, what is ruled out, the shape of the answer, and `AGENTS.md` + `docs/AGENT-RULES.md`). Collectors are read-only; their notes go in the scratchpad, not the repo.
- **Writers work on disjoint paths** within a slice: for example (a) core provider, pack parser and tests, (b) pack YAML content and glossary, (c) server wiring, (d) web and i18n. The shared hot files (5.2) have **one writer at a time**; read each again right before editing and make additive, minimal edits.
- Run `corepack pnpm ...` (never bare `pnpm`). Biome only on your own paths: `corepack pnpm exec biome check --write <paths>`; never `format` and never `biome --write .`.
- **Commit as you go**, with the AGENT-RULES procedure: explicit paths, the owner's identity in the env vars, `git add -- <paths>` then `git commit -m ... -- <same paths>`, a Conventional Commit subject, a 2 to 4 line body and **your own** `Co-Authored-By` trailer, never `git add -A`, never push, never commit `.codex/`, `.mcp.json` or `graphify-out/`. Do not commit a shared file that holds another agent's unfinished hunks.
- **ADR:** one per slice in `docs/adr/`. **Take the next free number at the moment you commit** (a number fixed in advance collides in a shared tree). Sections as in ADR-0117: the owner's inputs, decisions, why, consequences. Record every deviation from the plan.
- **Status:** `docs/handoffs/mm-<slice>-status.md` per slice (evidence, fixtures with citations, decisions, what was not verified) and one index `docs/handoffs/mm-status.md` in the shape of `et-status.md`. Update `docs/CHART-DATA-PACKS.md`, `docs/WORDING-REVIEW.md`, `docs/ATTRIBUTION-deps.md` and `docs/LICENSING.md` when a pack, a table or a data file with its own licence is added, and `docs/TRYING-IT-OUT.md` with how to switch the system on.
- **Final report per slice** (AGENT-RULES, under 300 words): done, deferred, deviations, risks, what another area must do, and any question that really needs the owner.

## 6. The slices

Each slice states only what is specific to it. Plan section numbers say where the reasoning is. "Fixture leads" are to be confirmed by the evidence step (5.6).

### 6.0 MM.0 Groundwork (no visible change, no round)

Goal: make a missing registration fail at compile or test time, and make the three live providers go through the same tables a new one will. **Behaviour of the three built-in systems must not change by a byte.**
1. `CHART_NEEDS` and `chartApplicability(id, input, opts)` (5.4). Remove the Western `'male'` feed (`charts.ts:193-194`).
2. `REASON` an exhaustive `Record<ChartErrorCode, ChartReason>`; delete the silent fallback (`charts.ts:185`).
3. Replace the `if/else` chains by exhaustive dispatch over `ChartId` (a `switch` with a `never` check): `chartText` (`charts.ts:496-517`), `chartOptionsFor` (`chart-options.ts:35-74`), `CHART_VARIABLES` and `VARIABLE_PROVIDER` as `Record<ChartId, ...>` (`charts.ts:431-449`), `chartChoiceProblems`' school loop (`chart-packs.ts:141`).
4. Replace the literal lists by constants derived from `CHART_PROVIDER_IDS`: `llm/bundle.ts:550` (keep `['lunar','moon']` as it is), `charts/last-chart.svelte.ts:8-9`, `charts/language.ts:10` (the `ChartProvider` type), `EntityCharts.svelte:54` (5.8). Fix the silent fall-throughs `ChartCard.svelte:111`, `ChartPrint.svelte:92`, `ChartExportButton.svelte:75` so an unlisted id is handled explicitly (5.8).
5. A **registration guard** test in three places: core (every id in `CHART_PROVIDER_IDS` is in `PROVIDERS` with `appliesTo` containing `entity`, has a `CHART_NEEDS` row, and the set of entity-applicable provider ids equals `CHART_PROVIDER_IDS` plus the declared on-demand list `['western-timing']` once it exists), server (every id has a `chartText` branch, option mapping, variable group and bundle inclusion), web (every id has `charts.tab.*`, a `known()` entry and a language mapping).
6. `domain/export.ts:91`: leave `view` alone (pictures only).
Proof: the whole existing suite passes with **no expected value edited**; the new guards fail when you temporarily add a fake id (do this once by hand and say so in the status file).

### 6.1 MM.3a Mesoamerican (`mesoamerican`, plan 6.3a)

The first consumer: it also builds the shared pieces of 5.3 (the switch, `enabledChartIds`, the Settings row, the dynamic tab list), `requireBirthDate` (5.4), the pack parser pattern (5.6) and the e2e spec that checks every system together.
- `requires: ['birth']`, time `'date'`, gender no, place none. Input: the civil date of the birth (5.4). Dates before 1582-10-15 are refused with `DATE_OUT_OF_RANGE` (no Julian handling, no guess).
- Options and schools: `school` (from `schools.yaml`), `correlation` (`584283` default; `584285` second; further rows by pack), `aztec_alignment` (the rows are whatever the evidence step finds and cites; if sources differ, each is a school). Defaults are the common conventions, cited.
- Payload (keys, in this order): `long_count` (baktun, katun, tun, winal, kin), `tzolkin` (number, sign key), `haab` (day, month key), `calendar_round`, `thirteen_day_group`, `lord_of_night`, `year_bearer`, `aztec` (sign key, number, group), plus `library`, `options`, `pack`. Names are pack keys; display names come from the pack and the active locale.
- Pack `mesoamerican-default`: `day-signs.yaml` (20 signs, Maya and Nahuatl names, a glyph key), `haab-months.yaml`, `lords.yaml`, `schools.yaml`. **Names only**; meanings go to the glossary.
- Fixture leads: 2012-12-21 is 13.0.0.0.0, 4 Ahau, 3 Kankin under 584283; one anchor per correlation constant, each from a cited source.
- Care: the K'iche' day count is a living practice; the background says so and cites respectfully; zh glosses go to `docs/WORDING-REVIEW.md`.
- Codes: existing only. Round: R-0, then R-3a (plan E3, E4, E8).
- Stop: tab, switch, bundle text, variables, MCP and gate matrix green; Docker boot; ADR; status file.

### 6.2 MM.3b Hebrew date (`hebrew`, plan 6.3b)

- `requires: ['birth']`, time `'date'`, place optional (needed only for `day_begins: sunset`).
- **Implementation: own arithmetic in core** (molad and the four postponement rules; month lengths by year type; leap-year Adar I and II), **with Node's `Intl` Hebrew calendar as the test oracle** over a wide span of dates plus published anchors from the evidence step. Deviation from the plan, which used `Intl` first and an own implementation as the fallback: the arithmetic has to be written for the oracle test anyway, and shipping it removes a runtime dependency on ICU data that differs between engines (P3). Normalise month names to keys in code.
- Options and schools: `day_begins` (`midnight` default; `sunset` needs a place and a time: refuse with `LONGITUDE_REQUIRED` or `BIRTH_TIME_UNKNOWN`, never guess). For sunset reuse the existing kernel `rectify/sun/sun.ts` `sunriseSunset` (`:24`, importable via `rectify/index.ts:16-17`); the evidence step states the sunset convention and cites it. `angel_dating` (two conventions as schools; names only).
- Payload: `date` (year, month key, day, leap flag), `omer` (day 1 to 49, or null outside the count), `angel` (index 1 to 72 and key, by the chosen convention), `library`, `options`, `pack`.
- Pack `hebrew-default`: `months.yaml`, `omer.yaml` (the pairing table), `angels.yaml` (names, from public-domain sources), `schools.yaml`.
- Place derived: only the `sunset` convention; a `sunset` result passes the place gate (5.5).
- Fixture leads: 8 Kislev 5787 on 2026-11-18; Omer day 49; a leap year; ICU against the arithmetic over the whole supported range.
- Codes: existing only. Round: R-3b.

### 6.3 MM.4b Western extra blocks (options of `western-astrology`, plan 6.4)

- Four options in the existing `western` group, **each off by default and absent unless the person sets it**: `lots`, `fixed_stars`, `patterns`, `parallels`. With all four off, **planets, signs, aspects, houses and angles, and the Markdown, are byte-identical to today** (test with the existing fixtures). The recorded pack version and hash may change if the pack changes (state it in the ADR); the provider version and the cache key do not change with the blocks off.
- Data goes in the built-in pack `western-astrology` (hand-written, `aspects/orbs/bodies` today): new files `lots.yaml` (formulas in a closed shape: add, subtract, plus, reverse at night), `fixed-stars.yaml` (a star list and an orb), `patterns.yaml` (pattern names and their geometry thresholds). Add the same defaults in `providers/western-defaults.ts` and extend the western reader (`western-data.ts`). Hostile-input tests as in 5.6. "Applying the built-in pack changes nothing" still holds for the old tables.
- Blocks: Arabic lots (day or night from the Sun's house: **needs houses, so place-derived**: omitted without the place gate, with the reason), fixed stars (conjunction to a planet within the orb), aspect patterns (stellium, grand trine, T-square, grand cross, yod, kite, mystic rectangle; geometric detection over the existing aspects), declination parallels and contraparallels.
- **Fixed stars need `sefstars.txt`**, which is not bundled and **has not been tested with the file present** (plan 6.4, Appendix A). Evidence step: confirm the licence (the Swiss data files fall under the library's dual licence, SPEC 12.8) and that `fixstar2_ut` works with it. If it does, bundle it by the ADR-0057 route and extend the backend (`EphemerisBackend`, `providers/ephemeris.ts:85-106`, has no star function: add an optional one; the astronomy fallback lacks it, so the block is listed unavailable there with `EPHEMERIS_UNAVAILABLE`). If it does not, ship the other three blocks and list fixed stars unavailable.
- **Declination:** check whether the backend's body result carries declination; if not, adding it is an interface change: record it in the ADR and ask (2.3) if it is not a small, additive change.
- Web: four switches in the Western group of the Charts form; the blocks appear as extra sections of the Western tab (tables).
- Codes: existing only. Round: R-4b (plan E3 amendment of 12.4, E4).

### 6.4 MM.4a Western timing (`western-timing`, plan 6.4)

An **on-demand view, never stored, never in a bundle, an export, a copy or MCP** in this slice (each would be a new egress path needing its own gate matrix; plan MM.4c has the same rule). It is registered in `PROVIDERS` for the contract (`render`, `cacheKey`, version, footer) but is **not** in `CHART_PROVIDER_IDS` and is not computed by `ensureEntitySnapshots`; the registration guard (6.0) lists it as the one declared on-demand id.
- Techniques, one per request: `solar-return`, `lunar-return`, `planetary-return`, `secondary-progression`, `solar-arc`, `profection`. Input: a natal entity with an exact birth, a **target the person types** (a year or a date; no default, no "next year", no suggestion), and optionally a place the person names (default: the birth place). Errors: `TARGET_REQUIRED` (new), `DATE_OUT_OF_RANGE` (Western supports 1000 to 3000), `BIRTH_TIME_UNKNOWN`, `LONGITUDE_REQUIRED` when a chart at a place is asked and none exists.
- Options and schools: `solar_arc` (`true` or `naibod`), `progression_year_length` (the sources differ: school; the evidence step names the rows), `profection_rulers` (`traditional` default, `modern`; `rulerships.yaml` is added to the existing built-in `western-astrology` pack, which MM.4b already extends: no new adapter, no new pack folder, no pack-count change, and E8 needs no `western-timing` entry).
- Output: the usual Western payload shape (positions, aspects, houses and angles) **at the computed moment**, plus a `technique` block (technique, target, the computed instant, the options). Reuse `WesternPayload` and `WesternChart.svelte` for display.
- **Kernel extraction.** Progressions and solar arc exist **only inside the MRE closure** `createWesternSoft` (`rectify/soft/western/western.ts:155`; the technique ids are at `rectify/types.ts:525-526`) and are not exported. Extract the pure arithmetic into a shared core module that both MRE and this provider import. **MRE's tests stay exactly as they are and prove nothing changed**; MRE's outputs are byte-identical. If you cannot extract without touching an MRE test expectation, stop (2.3).
- **Returns by root finding over `EphemerisBackend.body`** (bisection or secant on the body's longitude); do **not** extend the interface for this. It works with the Swiss backend and degrades with the astronomy fallback as the Western provider does (a sidereal request is refused, never shown as tropical).
- Route: `GET /api/entities/:id/charts/timing?technique=...&target=...[&place...]`, access `own`, writes nothing, a typed `not_computable` state like `charts` has, a cross-user recipe, the entity's `deleted_at` rule as the other chart routes. The shape is yours; write it into the ADR first. Place-derived parts need no place gate because nothing leaves (view only); say so in the ADR.
- Web: a "Timing" panel under the Western tab: a technique select, a year or date input with no default, the options, a Compute button, the result as the Western tables. `charts.timing.*` strings.
- Round: R-4a (plan E3: a section for `western-timing`, E4). Switch: `western_timing.enabled`.

### 6.5 MM.6 Human Design (`human-design`, plan 6.6)

**Start only after the owner review stop (4.1).**
- `requires: ['birth']`, time `'time'` (`BIRTH_TIME_UNKNOWN` for a date-only birth: the design moment needs the time; an `approximate` time is computed and flagged as the other charts do), gender no, place none.
- Two instants: birth, and the **design moment**, when the Sun stood 88 degrees of longitude behind its birth position. Find it by bisection over `EphemerisBackend.body` (plan 6.6 probed that two methods agree; **its correctness against published charts is not verified**: it is a fixture of the evidence step).
- Pack `human-design-default`: `wheel.yaml` (gate order and start longitude; 64 gates of 5.625 degrees; line, colour, tone, base as successive subdivisions by 6, 6, 6, 5), `centres.yaml`, `channels.yaml` (36), `rules.yaml` (an **ordered list the code walks** for type, authority, profile and definition, so a school can reorder or replace it; the code only chooses between rules it has, 12.8), `crosses.yaml`, `schools.yaml`. Options: `node` (`mean` or `true`), `school`.
- Output is **ids and numbers**: both activation sets (body, gate, line, colour, tone, base), defined centres and channels, `type_id`, `authority_id`, `profile`, `definition_id`, `cross_id`, the design instant. **Not in the output, in any slice:** strategy, signature, not-self theme, keynotes (advice and interpretation, R2). **Names** of gates, channels, centres, types and authorities go in an **optional `names.yaml`, absent from the built-in pack until the owner confirms the licence** (Q9). A render without names shows ids and numbers.
- The evidence step records which part of the vocabulary is the project's to ship; treat a doubt as a stop (2.3).
- Codes: existing only. Round: R-6.

### 6.6 MM.5 Vedic and KP (`vedic`, `kp`, plan 6.5)

**The largest slice (plan: 33 to 42 days for 5a to 5d). Each sub-slice is its own commit series, round and ADR section.** Matching points (5e) are not built.

**5a Core (`vedic`).** `requires: ['birth']`, time `'time'`, place optional but needed for the Ascendant, whole-sign houses and sunrise: **without a place the chart still gets its sidereal positions, nakshatras and dasha, and says why there are no houses**, as Western does (SPEC 12.4); the place-derived parts pass the place gate (5.5).
- Sidereal longitudes exist (six ayanamsas, `providers/ephemeris.ts:21-28`; `EphemerisBackend.body` takes the ayanamsa); whole-sign houses exist (`HOUSE_SYSTEMS`, `:8-17`). Options: `ayanamsa` (default `lahiri`), `node` (mean or true), `house_system` (default whole-sign), `dasha_system` (a school: `vimshottari` default; `ashtottari`, `yogini` as further rows of the same table shape), `dasha_levels` (3 default; two finer levels off and marked "not in common use" like 流分, decision 28 b), `year_length`.
- Payload: rashi and degree, nakshatra, pada and lord (13 degrees 20 minutes and 3 degrees 20 minutes), whole-sign houses, retrograde flag, own/exalted/debilitated state **as a pack name** (Q23: shown as a name, no added sentence), Vimshottari dasha to the chosen level, and **panchang** facts (tithi, nakshatra, yoga, karana, weekday; sunrise and sunset via the existing `rectify/sun/sun.ts` `sunriseSunset`; hora, choghadiya and Rahu Kaal as day-division arithmetic with the order in a pack, shown as names).
- Pack `vedic-default`: `dignities.yaml`, `dasha.yaml` (the nine planet-year values; the 120-year total is asserted by a test), `nakshatras.yaml`, `panchang.yaml`, `schools.yaml`.
- Codes: existing, plus `PLACE_REQUIRED` only if a place-only request exists (it already exists in the Learn API; reuse it).

**5f Square layouts (pictures).** North and South Indian charts as a new layout family in the chart-image system (`docs/CHART-STYLE-PACKS.md`: layouts are code; closed node vocabulary as in M7). This is the one place that adds chart-term kinds: it touches every picture list of 5.2 (`CHART_EXPORT_KINDS`, `CHART_TERM_KINDS` and `SPACES`, `export-strings.ts`, `style.ts`, `ChartStyles.svelte`, `picture-state`, `ChartExportButton`, the print route) and **needs terms for every mark** (`chart-terms-coverage.test.ts`: "a mark with no (i): write its term, give it a group, or name it in KNOWN_NO_TEXT", and `KNOWN_NO_TEXT` is empty). **Before coding, write the list of every closed list it touches into the status file and have it reviewed.** Deterministic SVG snapshots, axe, keyboard, forced colours.

**5b Divisional charts.** D2 to D60 as declarative rules in `vargas.yaml` (a closed vocabulary: parts, start sign by sign type, explicit tables for the irregular ones such as D30 and D60; no expressions, no code). The navamsa (D9) first.
**5c KP (`kp`).** The Krishnamurti ayanamsa and Placidus cusps exist. Add the 249-part star, sub and sub-sub lord table (derived from the dasha proportions; a pack, with the derivation checked by a test), lords per planet and cusp, and ruling planets at a moment. **No horary.**
**5d Ashtakavarga and rule-held lines.** Bindu tables as a pack. The placement facts that the tradition's checks rest on are shown as **"rule held" lines that state only geometry**, with pack and source ("Mars is in house 7 from the Ascendant (pack ..., source ...)"), **without the tradition's pattern name** (Q21 default). No severity, no remedy, no verdict, no total.
Rounds: R-5a, R-5f, R-5b, R-5c, R-5d.

### 6.7 MM.3c Numerology and gematria (`numerology`, `gematria`, plan 6.3c)

**Last, with MM.7.** Three steps; the first needs R-3c applied because it changes Appendix A.10.
- **3c.1 `spellings`** (5.7), with no provider: domain, migration, mirror, transfer (leak test), purge, redactor terms, the form, **and the gate rule written into the ADR**. Errors: `SPELLING_REQUIRED` (new) for a provider that needs a spelling and finds none.
- **3c.2 Numerology.** Schools (letter tables as YAML): `pythagorean` (default), `chaldean`. Options: `master_numbers` (11, 22, 33; or 11, 22; or none), `y_rule` (consonant, vowel, by context), `life_path_method` (reduce each part, or sum all digits). Payload: **numbers only**, each with its pre-reduction compound: life path, birth day, expression, soul urge, personality, maturity, karmic debt hits (13, 14, 16, 19), karmic lessons, pinnacles and challenges, bridge numbers; personal year, month and day for a date **the person names** (never "today": no default; same rule as 4a). Name-derived parts need a spelling; the birth-date parts do not (`time: 'date'`). Not built: a "love match" number, a seeded "number of the day". The tradition's names (karmic debt, lessons, challenges) are shown as names (Q23). Fixtures worked by hand inside the tests, steps written out, including a master number inside a sum.
- **3c.3 Gematria.** Ciphers as a pack (`ciphers.yaml`: standard, with finals, ordinal, small, Atbash); Latin-to-Hebrew transliteration tables as packs, several, the person chooses, or Hebrew typed directly; output is the values only, no "matching words". `SPELLING_REQUIRED` applies to Latin input.
- Meanings of numbers and letters are glossary text, never in a provider output.

### 6.8 MM.7 Feng Shui (`feng-shui`, plan 6.7 and 5.3)

**Last, with MM.3c.**
- **7.1 `property` facts** (5.7), with no provider; needs R-7 applied. Errors: `FACING_INVALID` and `PERIOD_INVALID` at save; `FACING_REQUIRED` from the provider when a property has no facing.
- **7.2 Kua and Eight Mansions** (a person): from the birth year and gender; `time: 'date'`, gender required (reuse `requireGender` and `gender_other_as`). Option `year_boundary` (立春 or 正月初一, as 紫微 has; the default is whatever the evidence step cites as the common convention). Eight Mansions directions from a pack table (`mansions.yaml`) shown as names (Q23).
- **7.3 Flying Stars and annual stars** (a property, `property.facing_degrees` present): the 24 mountains, the earth-plate table, forward or backward flight by the yin or yang of the mountain star; mountain, water and base plates; `period` from `property.period` or else from the date in `birth.datetime` (which date counts, completion or move-in, is a school). The replacement-star rule is a school (`standard`, `ti-gua`). Annual and monthly stars and the 太岁 position come straight from `lunar-typescript` (`getYearNineStar`, `getMonthNineStar`, `getYearPositionTaiSui`); the three killings are a small table and the Five Yellow is where star 5 flies in the annual plate. The year is a date **the person names** (no default).
- One provider, two sections: `kua` (needs gender) and `flying_stars` (needs `property`). An entity with neither is `not_computable`. Facing is **as measured**, and the render says it is a compass reading.
- Not built: structure names with good or bad text; a magnetic declination correction (plan Q18 default).

## 7. Deviations from `docs/ideas/more-methods.md`

| Plan | This contract | Why |
|---|---|---|
| Switch at `methods.<id>.enabled` (E9) | `charts.<group>.enabled` | The settings merge, validation, view and form are all keyed by `charts` groups; a second tree duplicates them (5.3). Needs the owner's nod; R-0 follows it |
| MM.0 builds the switch, the P2 lint extension and the pair check | MM.0 is only the registration refactor and guards; the switch is built by MM.3a (its first consumer); the P2 lint is a test per slice; no pair check | No code before its first user; pairs are out of scope (MM.4d and MM.5e are not built) |
| "A reading provider needs the operator list and the person's switch" | Entity providers have only the person's switch | `SESHATLAS_PROVIDERS` refuses entity-only ids by design, and entity charts ignore it; there is nothing to combine |
| Hebrew date from `Intl` | Own arithmetic, `Intl` as test oracle | 6.2 |
| MM.4a progressions and solar arc "promoted to a shared kernel" | Extracted from a closure; MRE tests unchanged is the proof | They are not exported today (`createWesternSoft`) |
| MM.4a returns by `solcross_ut` | Root finding over `EphemerisBackend.body` | Avoids an interface change; the interface has no crossing function |
| Panchang sunrise by `rise_trans` | The existing `sunriseSunset` kernel | It exists, is importable and has tests; cross-check against Swiss once in the evidence note |
| `spellings` known to the bundle entity block and MCP entity reads | Neither carries it | Nothing needs it there; a field that never leaves cannot leak |
| Matching points (MM.5e) in the Vedic scope | Not built | They need two entities |
| The plan's `3a` and `3b` as possible one tab | One tab per provider id | Fewer concepts; tabs wrap; only enabled systems show |

## 8. Not built (and why)

| Item | Why |
|---|---|
| Oracle decks, spread packs, dream dictionary, I Ching English text (MM.1) | Reading content, not entity charts. They need only packs (plus one SPEC edit, E10, for the I Ching text) and can be taken up by their own brief |
| Place data (MM.2) | Not an entity chart; the entity form takes decimal degrees today. Question 14 is open |
| Chinese almanac facts (MM.3d) | An amendment of the reading-oriented `lunar` payload |
| Event list (MM.4c), synastry and composite (MM.4d), matching (MM.5e) | A window or a pair, not one entity's chart; a pair view and its gate matrix come first |
| Biorhythm, Vastu, Ayurveda | Parked (plan question 4) |
| KP horary, Shadbala, the yoga catalogue, a bodygraph picture | Plan MM.8 |
| Automatic romanisation of 中文 names, 五格 | Plan Q8 default |
| Any draw, cast, random pick, "daily X", date finder, score, verdict, advice, forecast | P1 and P2 |

## 9. Checklist: before you say a slice is done

- [ ] Evidence note with citations; every fixture cited; disagreements are schools; licences confirmed or the item left out and asked about.
- [ ] Round drafted, authorised by name, applied by someone else, logged.
- [ ] Provider, pack and parser; `CHART_PROVIDER_IDS` and every list of 5.2; exhaustive dispatch holds; the registration guard is green.
- [ ] Switch off: nothing anywhere. Switch on: tab, bundle, variables, MCP, copy, export, mirror.
- [ ] Gate matrix, place gate, typed states for every code, determinism, hostile packs, P2 scan, `guard`, `portability` (no baseline change), cross-user recipes, `mutation:user-scope` 16 of 16.
- [ ] en, zh-CN, generated zh-TW; axe, keyboard, 390 px; e2e spec; the tab absent while off.
- [ ] Built-in asset: Docker rebuilt and booted read-only; smokes pass.
- [ ] ADR (next free number at commit time), slice status file, `mm-status.md`, docs updated (5.10), WORDING-REVIEW entries.
- [ ] `corepack pnpm check` green for your area; committed with the AGENT-RULES procedure; not pushed.
- [ ] Report under 300 words.
