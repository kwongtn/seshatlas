# MRE contract: milestone MRE (Reverse engineer, birth-time rectification), MRE.0 to MRE.7

Status: the contract the build agents work to. Written 2026-11-12 by the architect; **reviewed and corrected the same day by the completeness critic (section 13 lists every change; the waves of section 10 are the critic's re-cut)**. Plan: `docs/ideas/mre-reverse-engineer.md` (read it; this file does not repeat its reasoning). Binding rules: `docs/AGENT-RULES.md`.
The shared types are code: `packages/core/src/rectify/types.ts` (domain, engine, packs, protocol) and `packages/core/src/rectify/api.ts` (HTTP views). **Where this file and those two disagree, the code wins and this file is the bug.**
SPEC.md and README.md are NOT edited (the compute setting and the case tables wait for the owner: `docs/handoffs/mre-spec-proposal.md`). The decision record is ADR-0101.

## 1. Scope and the defaults taken

**In:** MRE.0 to MRE.7 (kernels and spike, hard-fact engine, cases and storage, runners/estimate/setting, web, question packs, adopt, soft evidence, compare). **Out (MRE.8 LATER):** primary directions, LLM-assisted help, an MCP read scope, Vedic dasha, a personality pack, a case report.

The owner said "implement MRE". The open questions of plan section 13 take their recommended defaults:

| Q | Default taken |
|---|---|
| 6 range | 20 years by default; above 20 a warning; above 60 the strong confirmation whatever the estimate says; the whole span 1900-2030 only as one explicit choice (`RECTIFY_LIMITS`) |
| 8 personality | Off. v1 ships no personality questions. The loader accepts the category `personality` so a separate optional pack can carry them; the UI marks such a question with a Barnum note (test fixture only) |
| 9 MCP, LLM | None: no MCP tool, no bundle, no composer, no export of a case. A test (X1) keeps it that way |
| 10 techniques | Western transits, secondary progressions, solar arc to ASC/MC; 紫微 流年 四化 palace hits; 八字 大运/流年 relations; **no primary directions** |
| 11 Adopt | Always `approximate`, a time chosen inside the window, previous value kept with Restore, typed confirm to replace an `exact` or documented value |
| 12 placement | "Right now": no waiting on other milestones (M7, M8, M8.5 are built). Release order is the owner's to restate; the tables carry `user_id` (decision 27 d) |
| 13 name | "Reverse engineer" in the nav (`nav.rectify`); "birth-time rectification" in the explanatory text; zh-CN 反推出生时间 (goes to `docs/WORDING-REVIEW.md`; zh-TW is generated) |
| 14 compute setting | The shape of plan 6.5.3, accepted (section 8). The SPEC edit is NOT authorised: ADR-0101 plus `mre-spec-proposal.md` |
| 15 ephemeris | A Western technique that needs only Sun to Pluto declares `ephemeris.astronomy` (browser capable, gap 0.0057 to 0.0183 degrees, ADR-0051); the rest `ephemeris.swiss` (server only) |

### 1.1 Plan claims checked against the CURRENT code (2026-11-12)

| Claim | State now |
|---|---|
| Next ADR is 0101; latest drizzle migration is 0011; next is 0012 | Confirmed (`docs/adr/0100-*`, `apps/server/drizzle/0011_optimal_lady_bullseye.sql`) |
| `packages/core/src/chartviz` exists (M7); `apps/web` has a Learn route (M8.5); Hint/toggletip (M8.0) | Confirmed: `chartviz/index.ts`, `apps/web/src/routes/learn`, `apps/web/src/lib/help/Hint.svelte`, `nav.learn` in `AppShell.svelte`. Compare can draw SVG scenes now (`lib/charts/SceneFigure.svelte`, `ChartWheel.svelte`) |
| SPEC: `rectification` adapter, `questionnaire`, `cases/`, `reliability` are applied | Confirmed in SPEC.md (6.6, A.9, 14.3, 5.9/A.10) and `schemas/entity.v1.json` has `reliability` |
| Code for them | **Not there:** `EntityBirth` (zod, `domain/entity.ts`) has no `reliability` (A1 adds it; `domain/parity.test.ts` compares with the schema); `BUILTIN_ADAPTERS` (`packs/context.ts`) has no `rectification` (P1); `schemas/method.v1.json` already allows `input_kind: questionnaire` |
| Pack data schemas without a SPEC edit | Chart-data packs (ADR-0052) have **no JSON Schema**: their data files are checked in code (`providers/chart-data-*.ts`, hooked in `packs/check-other.ts`), and `scripts/extract-schemas.mjs` only writes the blocks of SPEC Appendix A. A rectification pack does the same: Zod in `rectify/types.ts` (`QuestionsFile`, `TechniquesFile`, `SchoolsFile`) and a validator hooked in `check-other.ts`. **No new file under `schemas/`** |
| No Web Worker in `apps/web/src`; CSP allows workers | Confirmed. `worker-src 'self'` is in `apps/web/vite.config.ts` (hash CSP) and `apps/server/src/http/security.ts`. A module worker built by Vite is same-origin |
| Heavy work off the request path | `apps/server/src/jobs/*` is only backup and mirror. The server bundle is esbuild with two entries (`apps/server/scripts/build.mjs`: `main`, `lib`); a `worker_threads` worker needs a third entry. e2e starts the server with `tsx src/main.ts` (`e2e/harness/server.ts`), the image with `node dist/main.js`: R2a must work under both and in vitest |
| Browsers Playwright has | `@playwright/test` 1.64.1; installed: **chromium** and **webkit** (`~/Library/Caches/ms-playwright`); **no Firefox**. `playwright.config.ts` has the webkit project only with `E2E_WEBKIT=1`. B1 tries `playwright install firefox` and reports "not run" if it cannot; a skipped engine is never reported as passed |
| Foreign keys | `PRAGMA foreign_keys = ON` (`db/open.ts`), so `ON DELETE SET NULL/CASCADE` work; explicit code does the same for counts |
| Offline cache | The service worker caches authenticated `GET /api` JSON network-first (`service-worker/index.ts`, `isApi`). **Decision D-OFFLINE: `/api/rectify/*` is excluded from it** (life events are among the most sensitive records; the plan's "browser compute works offline" is about compute, the case lives on the server). S3 edits `isApi`. Owner may reverse (section 12) |
| `Gender` is already a core export | My name is `CaseGender`. The window type is `TimeWindow` (not `Window`: it is the DOM global in web code) |
| `EntityBirth` and `BirthInput` are both `strictObject`; `storedBirth` (`apps/server/src/entities/birth.ts`) copies the birth fields one by one | `reliability` must be added to BOTH schemas (A1) and copied by `storedBirth` (A2, additive seam), or `PATCH /api/entities` refuses it and any later edit of the birth form drops it. U7 keeps it on a round trip through `BirthDataField.svelte` |
| Config parsing helpers | There is no `optionalFlag`. `loadConfig` has a local `check(name, schema, value, fallback)` and plain `env.X === 'true'` reads (`config.ts`). S4 uses `check` with `z.coerce.number().int()` and a small true/false/1/0 schema |
| `packages/packs` tests | They import `@seshatlas/core` and `@seshatlas/core/node` only (`validatePack`, `readPackDir`); `installPackFiles` is server code (`apps/server/src/packs/install.ts`). Built-ins are installed by scanning `methodsDir` (`packs/builtin.ts`), so a new folder installs itself |
| Pure hashing in core | `@noble/hashes/sha2.js` (a core dependency, used by `providers/chart-data.ts` `contentHash`, `providers/snapshot.ts`). `import crypto` is blocked by `scripts/check-no-randomness.mjs` outside `ids.ts`/`auth`/`oauth`. `rectify/` hashes with noble, synchronously, in every runtime |
| Web icon | `Icon.svelte` is `apps/web/src/lib/components/Icon.svelte` (not `lib/shell`) |
| Entity write helpers | `patchEntity(app, row, body)` and `ownEntity`/`entityRow` are exported from `entities/store.ts`; the chart-cache refresh after a birth change is two calls in the route (`clearChartCache()` from `context/charts.ts`, then `ensureEntitySnapshots(app, userId, row)`); `refreshCharts` itself is route-local. A2 repeats those two calls |
| Randomness guard | It scans `apps`, `packages`, `scripts` (not `e2e/`), flags `Math.random`, `.random(`, `crypto` imports, and exported names `draw`/`shuffle`/`pick`/`random`. A seeded permutation must therefore be named `permute`. `e2e/` is outside the guard: the rule there is by review |
| `audit_events` | Has `user_id`, `action`, `created_at` (text, owner-zone wall time first) and scalar-only `details`; the only index is `(target_type, target_id)`. The daily quota compares the wall-time prefix of `created_at` with the owner's local date, which is exact for a constant zone |

## 2. File map: one owner per file

**Rule:** a path is owned by exactly one brief of its wave, and a brief never depends on a sibling of its own wave (section 10). A brief edits another brief's file only where section 2.4 says (additive seams). Folders are owned whole, except where a row says "stub": a stub is created by an earlier brief as an empty or minimal file so that imports type-check, and **replaced whole** by its owner in a later wave. The "architect" files below are frozen: a type change goes through section 11.11.

### 2.1 Core (`packages/core/src/`)

| Path | Owner | Note |
|---|---|---|
| `rectify/types.ts`, `rectify/api.ts`, `rectify/index.ts`, `rectify/types.test.ts`, `rectify/testing/prng.ts` | architect (done, amended by the critic) | constants, Zod, views; `mulberry32` for tests; `PillarSegment`, `IntervalSetByVariant` |
| `rectify/interval/`, `rectify/sun/` | K0 | interval algebra; sun windows |
| `rectify/civil/` | K1 | tz segments, civil variants, clock/weekday intervals, `tzSetHash` |
| `rectify/pillars/` | K2a | pillar segmenter, pillar/hour/zodiac intervals |
| `rectify/calendar/` | K2b | 农历 date intervals and 起运 age intervals |
| `rectify/angles/` | K3 | GMST, ASC/MC, sign intervals, Moon sign |
| `rectify/predicates/` | E1 | hard predicate evaluators, margins |
| `rectify/engine/` (files `hash.ts`, `variants.ts`, `range.ts`, `limits.ts`, `input.ts`, `capabilities.ts`, barrel) | E2a | hash, variants, range, limits, `buildDeriveInput`, capabilities |
| `rectify/engine/` (everything else except `golden.test.ts`; `soft-stage.ts` is a stub that SO5 later replaces whole) | E2b | derive pipeline, windows, meter, audit, low input; takes over the barrel |
| `rectify/questions/` | E3 | gain, selection, settle list |
| `rectify/conflicts/` | E4 | leave-one-out finder (callback based, no engine import) |
| `rectify/testing/golden.ts` (+ test) | E5a | seeded synthetic people; true facts from the PRODUCTION providers |
| `rectify/engine/golden.test.ts` | E5b | property tests |
| `rectify/pack/` | P1 | parsers, validator, `QuestionPack` builder, hash |
| `rectify/runner/` | R4 | `requires` chooser, plain-reason mapping |
| `rectify/estimate/` | R3 | unit counts, benchmark, estimate |
| `rectify/adopt/` | A1 | provenance string, Rodden mapping, default time |
| `rectify/soft/index.ts`, `soft/techniques/`; empty stub barrels in `soft/western/`, `soft/ziwei/`, `soft/bazi/`, `soft/support/` | SO1 | loader helpers, scoring types, barrel |
| `rectify/soft/western/`, `soft/ziwei/`, `soft/bazi/`, `soft/support/` | SO2, SO3, SO4, SO5 | one folder each (replace SO1's stub barrel whole) |
| `rectify/boundary.test.ts` | X1 | isomorphic, P1/P2/P10 tests |
| `api/routes-rectify.ts`; one spread line in `api/routes.ts`; four codes in `errors.ts` | S1 | route table |
| `domain/settings.ts` (the `compute` group) | S4 | |
| `domain/entity.ts` (`reliability` on `EntityBirth` AND `BirthInput`), `domain/parity.test.ts` | A1 | additive |
| `packs/context.ts` (`'rectification'` in `BUILTIN_ADAPTERS`), `packs/check-other.ts` (the hook in `checkMethod`) | P1 | additive, two hunks |
| `api/views/entities.ts` (`PurgeRemoved.cases_detached`, optional) | D4 | additive |

### 2.2 Server (`apps/server/src/`)

| Path | Owner | Note |
|---|---|---|
| `db/schema.ts` (append a section), `drizzle/0012_*.sql`, `drizzle/meta/*` | S2 | under the schema lock |
| `rectify/routes.ts` (aggregator) and the stub handler files `capabilities.ts cases.ts case-trash.ts revisions.ts summary.ts pack.ts pack-choice.ts derive.ts adopt.ts` | S1 | frozen after S1; each stub is then replaced whole by its owner. `pack-choice.ts` is a stub exporting `activePackRef(app, userId): CasePacks['rectification']` returning null; E6 replaces it |
| `rectify/capabilities.ts` | S4 | replaces S1's stub; `GET /api/rectify/capabilities`, `computeAvailable` |
| `config.ts` (the `compute` operator group), `docs/DEPLOY.md` (one appended section on the five variables) | S4 | |
| `rectify/store.ts`, `rectify/cases.ts` | D1 | repository, `caseView`, `writeRevision`, upgrade rule; list/create/get/patch/answer undo |
| `rectify/case-trash.ts`, `rectify/revisions.ts`, `rectify/summary.ts` | D2 | delete/restore/purge, version routes, summary put |
| `rectify/mirror.ts`; additive hunks in `mirror/export.ts` and `mirror/import.ts`; backup test | D3 | |
| `rectify/purge.ts`; additive hunk in `entities/purge.ts`; the purge-preview row in the web purge dialog (+ its strings) | D4 | |
| `rectify/pack-choice.ts`, `rectify/pack.ts` | E6 | active pack, `loadQuestionPack`, `currentPackHash`, `GET /api/rectify/pack`; replace S1's stubs whole |
| `rectify/worker.ts`, `rectify/runner.ts`, `rectify/jobs.ts`, `rectify/estimate.ts`, `rectify/tz.ts`, `rectify/swiss-backend.ts` (`installSwissBackend`, shared by the worker and a test fixture); `scripts/build.mjs` (third entry); `scripts/docker-mre-smoke.mjs` | R2a | worker thread, job registry, server benchmark, tz resolution |
| `rectify/derive.ts` (handlers: estimate, derive, job, cancel, tz-segments, quotas) | R2b | |
| `rectify/adopt.ts`; additive hunk in `entities/birth.ts` (`storedBirth` copies `reliability`) and its test | A2 | |
| `rectify/angles-swiss.test.ts` | K3 | the one server-side kernel test |

### 2.3 Web, e2e, packs, docs

| Path | Owner |
|---|---|
| `routes/rectify/+layout.ts`, `[id]/+layout.ts`, stub `+page.svelte` files of every route, `lib/shell/AppShell.svelte` (nav), `service-worker/index.ts` (`isApi`), `lib/i18n/catalogs.ts` (areas), stub area files, **stub components with fixed props** `lib/rectify/soft/SoftPanel.svelte`, `lib/rectify/soft/SoftToggle.svelte`, `lib/rectify/compare/ChartCompare.svelte`, `lib/rectify/run/RunPanel.svelte` (replaced whole by SO6, SO6, C1, U3) | S3 |
| `lib/rectify/case/` (case store), `lib/rectify/shared/` (`Meter`, `SavedStatus`, `CaveatNote`), area `rectify` (created by S3; U0a writes the keys of the shared pieces and the `rectify.compute.*` keys of U8), the `help.app.rectify-*` terms | U0a |
| `routes/rectify/[id]/+layout.svelte`, `[id]/+page.svelte`, `lib/rectify/run/run.svelte.ts`, `lib/rectify/shared/EstimateBox.svelte`, the tab/run keys appended to area `rectify` | U0b |
| `lib/rectify/runner/` (`derive.worker.ts`, `worker-handler.ts`, `browser-runner.ts`, `tz-source.ts`) | R1 |
| `routes/rectify/+page.svelte`, `lib/rectify/start/`, area `rectifyStart` | U1 |
| `routes/rectify/[id]/setup/+page.svelte`, `lib/rectify/setup/`, area `rectifySetup` | U2 |
| `lib/rectify/run/` components (`RunPanel`, `EstimateWarning`, `RunProgress`, `UnavailableList`), area `rectifyRun` | U3 |
| `routes/rectify/[id]/questions/+page.svelte`, `lib/rectify/questions/`, area `rectifyQuestions` | U4 |
| `routes/rectify/[id]/candidates/+page.svelte`, `lib/rectify/candidates/`, area `rectifyCandidates` | U5 |
| `routes/rectify/[id]/review/+page.svelte`, `lib/rectify/review/`, area `rectifyReview` | U6 |
| `lib/rectify/adopt/` (`AdoptDialog`, restore), person page provenance and `BirthDataField.svelte` round trip (additive in `lib/entities/`), area `rectifyAdopt` | U7 |
| `lib/rectify/settings/` (`ComputeSection`), one mount line in the settings page | U8 |
| `lib/rectify/soft/`, area `rectifySoft` | SO6 |
| `lib/rectify/compare/`; area `rectifyCompare` (`rectify-compare.ts`, prefix `rectify.compare.`, loaded by the compare component; the tenth area, see section 9) | C1 |
| `e2e/harness/mre-parity/**` (except `derive/`), `e2e/tests/mre-parity.spec.ts`, `e2e/playwright.config.ts` (a firefox project), `docs/handoffs/mre-spike-status.md` | B1 |
| `e2e/harness/mre-parity/derive/**`, `e2e/tests/mre-derive-parity.spec.ts` | B2 |
| `e2e/harness/mre.ts`, `e2e/tests/mre-harness.spec.ts` (its own smoke spec) | T0 |
| `e2e/tests/mre-flow.spec.ts`, `mre-review.spec.ts`, `mre-resume.spec.ts` | T1 |
| `e2e/tests/mre-runners.spec.ts` | T1b |
| `e2e/tests/mre-adopt.spec.ts`, `mre-privacy.spec.ts`, `mre-a11y.spec.ts` | T2 |
| `packages/packs/methods/rectification-default/**`, `packages/packs/rectification.test.ts`, `docs/RECTIFICATION-PACKS.md` | P2 |
| `packages/packs/methods/rectification-soft/**`, `packages/packs/rectification-soft.test.ts` (both deleted 2026-11-12: folded into `rectification-default`, section 16) | SO1 |
| `docs/adr/0101-*` | architect (done). Reserved: 0102 kernels (K0 writes it; K1, K2a, K2b, K3 append a section to their status files), 0103 storage and routes (D1), 0104 mirror and purge (D3; D4 appends to its status file), 0105 pack adapter (P1), 0106 engine and questions (E2b; E2a, E3, E4 append to their status files), 0107 runners and estimate (R2a; R1, R2b, R3, R4 append to status files), 0108 adopt (A2), 0109 web (U0b), 0110 soft (SO1), 0111 compare (C1), 0112 review (Z1). Each brief writes its own |
| `docs/handoffs/mre-<ID>-status.md` | each brief (short: what exists, what is deferred, numbers). Never edit another brief's status file |

### 2.4 Allowed additive seams (the only cross-owner edits)

`api/routes.ts` one spread line (S1) and `app.ts` one spread line (S1); `errors.ts` four codes and `web/src/lib/errors.ts` + `i18n/{en,zh-CN}/ops.ts` four messages (S1); `domain/settings.ts` and `config.ts` (S4); `domain/entity.ts` (A1); `entities/birth.ts` (A2); `packs/context.ts`,
`packs/check-other.ts` (P1); `entities/purge.ts` and `views/entities.ts` and the web purge dialog row (D4); `scripts/build.mjs` (R2a); `playwright.config.ts` (B1); `lib/entities/` person page and birth form (U7); the settings page mount line (U8); `apps/web/vite.config.ts` (R1: `worker: { format: 'es' }`, so the worker's `iztro` stays a lazy chunk); `lib/i18n/catalogs.ts` (C1: the tenth area `rectifyCompare`, three additive hunks). Read the file again right before editing (AGENT-RULES).

## 3. Public TypeScript signatures

Types are in `rectify/types.ts` (import from `@seshatlas/core`). Everything below is pure, synchronous unless `Promise` is shown, takes no clock (time is an argument), and has no `node:` import.

```ts
// interval/ (K0). Instants are UTC epoch ms; sets are normal form (sorted, disjoint, non-touching).
normalize(xs: readonly Interval[]): IntervalSet
union(a: IntervalSet, b: IntervalSet): IntervalSet
intersect(a: IntervalSet, b: IntervalSet): IntervalSet
subtract(a: IntervalSet, b: IntervalSet): IntervalSet
complement(a: IntervalSet, within: Interval): IntervalSet
widen(a: IntervalSet, ms: number): IntervalSet            // each interval grows by ms both sides, then normalised
measure(a: IntervalSet): number                           // total ms
contains(a: IntervalSet, t: number): boolean

// civil/ (K1). `tzSetHash` hashes with @noble/hashes (sync, any runtime); no node:crypto, no WebCrypto.
buildTzSegments(tz: string, fromMs: number, toMs: number): TzSegment[]       // Intl; seconds precision where Intl gives it; the ONLY file in rectify/ that may touch Intl
variantSegments(v: CivilVariant, place: Place | null, tzSegments: readonly TzSegment[], range: Interval): TzSegment[]  // tz_rule: as given (place null: one UTC+8 segment); manual_offset: one segment; lmt: lon*240 s (needs a place)
utcToLocal(ms: number, segs: readonly TzSegment[]): { local: string; offset_s: number }
localToUtc(localMs: number, segs: readonly TzSegment[]): number[]            // 0 (gap), 1 or 2 (fold) instants
clockIntervals(range: Interval, segs: readonly TzSegment[], from: string, to: string | undefined, marginMin: number): IntervalSet
weekdayIntervals(range: Interval, segs: readonly TzSegment[], weekday: number, marginDays: number): IntervalSet
tzSetHash(set: TzSet['places']): string                                      // sha256 hex of canonical JSON

// sun/ (K0)
sunriseSunset(lat: number, lon: number, dayStartUtcMs: number): { rise: number | null; set: number | null; polar: 'day' | 'night' | null }
sunStateIntervals(a: { lat: number; lon: number; range: Interval; state: (typeof SUN_STATE_OPTIONS)[number]; dark_below_deg: number; light_above_deg: number; marginMin: number }): IntervalSet

// pillars/ (K2a). `segs` is the offset in force; school conventions select 子时 and 真太阳时 and the year boundary. `PillarSegment` is in types.ts.
pillarSegments(a: { range: Interval; segs: readonly TzSegment[]; school: SchoolConventions; lon?: number }): PillarSegment[]
pillarIntervals(segments: readonly PillarSegment[], pillar: 'year' | 'month' | 'day' | 'hour', g: GanZhi, marginDays: number): IntervalSet
hourBranchIntervals(segments: readonly PillarSegment[], branches: readonly number[], marginMin: number): IntervalSet
zodiacIntervals(segments: readonly PillarSegment[], branch: number, marginDays: number): IntervalSet   // K2a's helper, unchanged; E1 calls it for zodiac_animal with the 农历 year divide (section 15, item 1)

// calendar/ (K2b). Needs only types.ts and lunar-typescript; the 起运 helper takes ready-made segments (the month pillar changes at each 节).
lunarDateIntervals(a: { range: Interval; segs: readonly TzSegment[]; month: number; day: number; leap?: boolean; year?: number; marginDays: number }): IntervalSet
yunAgeIntervals(a: { segments: readonly PillarSegment[]; gender: 'female' | 'male'; sect: 1 | 2; years: number; months: number; days: number; marginYunDays: number }): IntervalSet

// angles/ (K3). Degrees, tropical, ecliptic longitude 0..360.
gmstDeg(ms: number): number   // the APPARENT sidereal time in degrees (SiderealTime, equation of the equinoxes included), despite the name
ascMc(ms: number, lat: number, lon: number): { asc: number | null; mc: number }   // asc null where undefined (polar)
signIntervals(a: { body: 'asc' | 'mc'; sign: number; lat: number; lon: number; range: Interval; marginDeg: number }): IntervalSet   // marginDeg is degrees of ecliptic longitude; roots bisected to PARITY.bisect_ms; RangeError for body 'asc' above ASC_MAX_ABS_LAT (66.5, ADR-0102)
moonSignIntervals(a: { sign: number; range: Interval; marginDeg: number }): IntervalSet                                          // capability ephemeris.astronomy

// predicates/ (E1). Imports interval/, civil/, sun/, pillars/, calendar/, angles/ (all merged before E1 starts).
evaluateHard: HardPredicateFn
predicateRequires(spec: HardPredicateSpec): readonly Capability[]
acceptsValue(spec: HardPredicateSpec, value: AnswerValue): boolean                // PREDICATE_VALUE_KINDS + option sets
resolveMargin(kind: HardPredicateKind, confidence: Confidence | undefined, pack: Pick<QuestionPack, 'schools' | 'margins'>, school: Pick<SchoolVariant, 'id'>): number | null   // null = guess: ranks only, no prune; looks up pack.schools[id === school.id].margins, then pack.margins, then DEFAULT_MARGINS (E1)
inertReason(spec: HardPredicateSpec, ctx: Pick<PredicateContext, 'place' | 'school'>): InertReason | null   // 'no_place' or 'polar_latitude' (ASC above ASC_MAX_ABS_LAT), computed without the kernels; E2b asks first
class PredicateError (code: no_place | polar_latitude | value_refused | missing_capability)   // evaluateHard throws it when called anyway; the message holds no case data
DEFAULT_MARGINS: Readonly<Record<HardPredicateKind, number>>   // the margin numbers of the built-in pack's schools.yaml

// engine/ (E2a: pure helpers, no kernels, merged first)
variantsOf(settings: CaseSettings): VariantKey[]                                 // civil x school x gender(2 if unknown) x place(or null), sorted, <= max_variants else RangeError code VARIANTS_TOO_MANY
variantKey(v: VariantKey): string                                                // `civil|school|gender|place`; the key of IntervalSetByVariant
effectiveRange(settings: CaseSettings, answers: AnswersMap): Interval | null     // the case range narrowed by date_between answers; null = unbounded; a range outside RECTIFY_LIMITS.span throws RangeError code RANGE_OUT_OF_SPAN
activeHardQuestions(a: Pick<DeriveInput, 'answers' | 'settings' | 'pack'>): { key: AnswerKey; question: Question; entry: AnswerEntry }[]   // answered, not ignored, hard predicate, sorted by key
requiredCapabilities(a: Pick<DeriveInput, 'answers' | 'settings' | 'pack'>): { question: QuestionId; requires: readonly Capability[] }[]   // from PREDICATE_REQUIRES; NOT filtered by any runner
effectiveCapabilities(input: Pick<DeriveInput, 'answers' | 'settings' | 'pack' | 'capabilities' | 'stage' | 'technique_ids'>): Capability[]    // sorted: required (hard answers; for stage soft also the chosen techniques) intersected with input.capabilities
limitsOf(settings: CaseSettings): DeriveLimits                                   // { max_charts: settings.max_charts, max_listed_windows: RECTIFY_LIMITS.max_listed_windows, next_questions: 5 }: a function of settings, so not in the hash
buildDeriveInput(a: { stage: DeriveStage; settings: CaseSettings; answers: AnswersMap; pack: QuestionPack; tz: TzSet; runner: RunnerKind; windows?: TimeWindow[]; technique_ids?: string[] }): DeriveInput   // the ONE constructor, used by the server runner and the web: engine_version = RECTIFY_ENGINE_VERSION, capabilities = RUNNER_PROVIDES[runner] sorted, limits = limitsOf(settings)
deriveInputHash(input: DeriveInput): string                                            // section 4.9
canonicalJson(x: unknown): string
// engine/ (E2b: needs E1, E2a, E3, E4)
derive(input: DeriveInput, hooks?: RunHooks): Promise<DeriveResult>              // pure; yields via hooks.checkpoint() at least every RUNNER_TIMING.checkpoint_ms; calls planQuestions (E3) and findConflicts (E4); throws DeriveError; a throw from checkpoint (CANCELLED) passes through unchanged
// DeriveError: class in engine/error.ts, `code: RunnerErrorCode`, `detail?: string`. derive raises it itself as INPUT_INVALID with detail `schema` (the input fails Zod), `range_out_of_span`, `variants_too_many`, `no_variants`, `technique`, `tz_coverage` (zone data does not cover the padded range) or `range`. The runner maps `code` to its error event; `detail` is a short word, never data.
runSoftStage(input: DeriveInput, windows: readonly TimeWindow[], hooks: RunHooks): Promise<SoftStageResult>   // SoftStageResult = { windows, audit, charts: { made, skipped } }; the soft seam of derive (E2b's stub returns the windows unchanged; SO5 replaces engine/soft-stage.ts whole)

// questions/ (E3)
selectNext(a: { input: DeriveInput; feasible: IntervalSetByVariant; n: number }): NextQuestion[]
settleList(a: { input: DeriveInput; feasible: IntervalSetByVariant }): QuestionId[]
appliesNow(q: Question, ctx: { settings: CaseSettings; answers: AnswersMap }): boolean
planQuestions(a: { input: DeriveInput; feasible: IntervalSetByVariant; n?: number }, hooks?: Pick<RunHooks, 'checkpoint'>): Promise<{ next: NextQuestion[]; settle: QuestionId[] }>   // what derive calls: both lists in one pass with a checkpoint after every probe (selectNext and settleList evaluate every probe twice and cannot checkpoint); n defaults to limits.next_questions
informationGain(sizes: readonly number[], total: number): number   // bits, log2|F| - sum p_o log2|F_o| with p_o = |F_o| / sum |F_o| (questions/gain.ts); QuestionArgs = { input, feasible }

// conflicts/ (E4)
findConflicts(a: { answers: readonly AnswerKey[]; feasible: (keys: readonly AnswerKey[], widen?: 'civil_time_rule' | 'school') => Promise<boolean>; maxSet?: number }, hooks?: RunHooks): Promise<Conflict[]>
//   E4 imports nothing from engine/: derive (E2b) builds the callback (`widen` asks it to also try the other civil rules or every school preset) and passes the active answer keys

// pack/ (P1)
parseRectifyData(files: Readonly<Record<string, unknown>>): { data: ParsedRectifyData | null; problems: PackProblem[]; warnings: PackProblem[] }
rectifyDataIssues(files: Readonly<Record<string, unknown>>): { problems: PackProblem[]; warnings: PackProblem[] }   // the hook of check-other.ts (same shape as ziweiDataIssues)
buildQuestionPack(ref: string, files: Readonly<Record<string, unknown>>): QuestionPack | null
rectifyPackHash(files: Readonly<Record<string, unknown>>): string                // contentHash (16 hex), as chart-data packs
//   PackProblem = { file: string; message: string }

// runner/ (R4)
chooseRunner(a: { requires: readonly Capability[]; order: readonly RunnerKind[]; available: Readonly<Record<RunnerKind, boolean>>; serverOff: 'operator' | 'person' | null }):
  { ok: true; runner: RunnerKind } | { ok: false; requires: Capability | null; reason: Unavailable['reason'] }   // requires is null only when the need names no capability and no runner is usable
planDerive(a: { hard: readonly { question: QuestionId; requires: readonly Capability[] }[]; techniques: readonly { id: string; requires: readonly Capability[]; accepts?: readonly Capability[] }[]; order: readonly RunnerKind[]; available: Readonly<Record<RunnerKind, boolean>>; serverOff: 'operator' | 'person' | null }):
  { hard: RunnerKind | null; soft: { technique: string; runner: RunnerKind; serves: readonly Capability[] }[]; unavailable: Unavailable[] }   // hard is null when no usable runner exists: the web then says 'no runner available here'; a capability-free question gets no Unavailable row; a technique with empty requires throws RangeError
//   R4 imports only types.ts: callers (web run store, server derive handler) pass requiredCapabilities(...) and the pack's selected techniques

// estimate/ (R3)
countUnits(a: { settings: CaseSettings; answers: AnswersMap; pack: QuestionPack; stage: DeriveStage; listed_windows?: number }): UnitCounts
estimateNotes(a: same arguments as countUnits): EstimateNote[]   // the notes of 7.3; the caller passes them to estimate
runBenchmark(a: { runner: RunnerKind; now: () => number; budgetMs?: number; chart_ms?: number }): Benchmark                // SYNC; ~BENCHMARK_BUDGET_MS of the real kernels, without the 紫微 chart (measureChartMs, chart-benchmark.ts, gives chart_ms; default DEFAULT_CHART_MS); `now` is injected (performance.now)
estimate(a: { units: UnitCounts; bench: Benchmark; notes?: EstimateNote[] }): Estimate                     // section 7.3
levelOf(high_ms: number): EstimateLevel

// adopt/ (A1)
adoptSource(a: { caseId: string; window: { start: number; end: number }; support?: { held: number; tried: number }; date: string }): string   // "rectified (MRE case <id>, window <a>-<b>, support <n of m>, <date>)"
defaultAdoptTime(window: { start: number; end: number }): number                                           // middle, rounded to 5 minutes, inside the window
isDocumentedBirth(b: EntityBirth | null): boolean                                                           // time_known exact, or reliability AA or A. A birth rectified by MRE (reliability C, source starts "rectified (MRE") is NOT documented: it may be replaced without the typed confirm
roddenOf(a: { source: 'documented' | 'memory' | 'biography' | 'conflicting' | 'unknown' | 'rectified' }): 'AA' | 'A' | 'B' | 'DD' | 'X' | 'C'
```

`IntervalSetByVariant` (types.ts) = `ReadonlyMap<string, IntervalSet>` keyed by `variantKey(v)` (E2a). `ParsedRectifyData` = `{ questions: Question[]; techniques: Technique[]; schools: SchoolPreset[]; default_school: string | null; margins: MarginTable }`.

## 4. Persisted JSON shapes

All in `rectify/types.ts` as Zod; this section is the index and the rules the Zod cannot say.

| Shape | Zod | Stored in |
|---|---|---|
| answer, five-deep history | `AnswerInput` (wire), `AnswerSnapshot`, `AnswerEntry` (stored), `AnswersMap` | `rectification_cases.answers` |
| case settings | `CaseSettings` (`.parse({})` gives the defaults) | `.settings` |
| packs used | `CasePacks` | `.packs` |
| chosen window | `CaseSelection` | `.selection` |
| summary cache | `CaseSummaryCache` (at most `max_summary_bytes`) | `.summary` |
| revision snapshot | `CaseRevisionSnapshot` | `rectification_case_revisions.snapshot` |

### 4.1 Answers

- Key = question id; a repeatable question (events) uses `id#1`, `id#2`, counted from 1 with no gaps rewritten (a cleared one keeps its number).
- States: `answered` (has a value), `skipped` (the person pressed Skip), `unknown` (I don't know), `declined` (prefer not to say), `cleared` (Review's Clear). **The engine treats the last four identically: inert.** A `guess` confidence is also inert for pruning (it may rank in slice 2).
- Write path: the web sends `AnswerInput` (no time); the server stamps `answered_at` from `serverNow(app)`, pushes the previous snapshot onto `history` (newest first, at most five, oldest dropped), and replaces the entry. An identical new state (same state, value, precision, confidence) changes nothing (no history push).
- Undo: `POST .../answers/:key/undo` makes `history[0]` current and drops it; the displaced current is NOT pushed (a second undo goes further back). Undo with empty history is a no-op that returns the case unchanged.
- Ignore is a setting (`settings.ignored_answers`), not an answer state: an ignored answer keeps its value and shows greyed in Review; the engine skips it.
- Value kind must be accepted by the question's predicate (`PREDICATE_VALUE_KINDS`) and, for `choice`/`branches`, the option must be in the question's `options`. The server validates against the case's pack when it can; an answer to an unknown question is kept (the pack may change) and shown as "not in this pack" in Review.
- A case is bounded: at most `max_answers`, `max_case_bytes` of JSON in all (D1 enforces with `PAYLOAD_TOO_LARGE`).

### 4.2 Case settings

`range` (null = none), `places` (up to 5, each with its IANA `tz`; location is an input only, nothing is looked up), `gender` (`unknown` means the engine tries both), `civil` (1-4 variants; default one `tz_rule`), `schools` (1-6; default one `common`), `ignored_answers`,
`tz_source` (where the offset segments came from), `runner_order`, `soft`, `max_charts`. Presets of the pack (`SchoolPreset`) fill `SchoolVariant`s in the web; the engine reads only `SchoolVariant`s, never the pack's preset list, except for the margin tables.

**No place (decided here; the owner may change it, section 12.13).** A case with `places: []` is legal and must work (a pillar-only start). Its variants have `place: null` and their civil clock is **UTC+8 (the clock `chinaWall` already uses for the year and month pillars)**: `variantSegments(v, null, [], range)` returns one segment of offset 28,800 s for `tz_rule`, and the given offset for `manual_offset`; `variantsOf` drops `lmt` variants when there is no place (they need a longitude). The result's `local` clocks then read UTC+8, and the web says so in one line ("no place: clocks are shown as UTC+8"). Sun and angle questions need a place and are hidden (`appliesNow`, `applies_when: { place: known }`).

### 4.3 What is never stored

Candidate windows, scores, audit, conflicts and next questions are never written to the case. The summary cache is the only derived data, it carries its `input_hash` and `engine_version`, and **the server never trusts it**: `stale` is computed on read from `engine_version` and the pack hash against the current ones (`no_summary` when null).

### 4.4 Schools

The chart schools of SPEC 12.8 stay as they are. The engine's three conventions (`late_zi_next_day`, `true_solar_time`, `year_divide`) are what a school means for pillars; `SchoolPreset.conventions` names them in `schools.yaml`. The 紫微 `year_divide` is `normal` (正月初一) = `lunar_new_year` and `exact` = `lichun`.

### 4.5 Time

Instants are UTC epoch milliseconds. Whole-second boundaries (pillar, 时辰, 节, day boundaries) are compared **exactly** across runners; root-found edges (angle signs, sun events, Moon ingress) are bisected to `PARITY.bisect_ms` (500 ms) and compared within `PARITY.root_found_tolerance_ms` (1000 ms). A local civil time in a gap has no instant, in a fold two; the engine works in instants and the result says which (`TimeWindow.local` holds the offset used).

### 4.6 `TimeWindow.id`

`<start>-<end>` of the window in ms. Two variants that fit the same instants share one window (`variants` lists them). Windows are sorted by `start`, then `end`.

### 4.7 Pack files (P4)

`questions.yaml` = `QuestionsFile`, `techniques.yaml` = `TechniquesFile`, `schools.yaml` = `SchoolsFile`, found by file name in any folder, like the chart-data packs. A pack may ship any subset; wording missing in a locale is a warning with the `en` fallback.
`method.yaml`: `adapter: rectification`, `input_kind: questionnaire`, `data:` lists the files. Loader refusals (code `SCHEMA`, one line per problem, at most 40): an unknown key (strict Zod), unknown predicate kind, a value kind the predicate does not take, an option outside the kind's options,
more than 400 questions or 40 techniques or 200 rules, an id that is not plain, duplicate question ids, an `applies_when` or `answered` reference to an unknown question, a `soft` question naming a technique the pack lacks (**warning**, not refusal), a technique whose `requires` is
outside `CAPABILITY_IDS`, control or bidi characters in any string, any string longer than its cap. A pack cannot carry code, a regex, a path, a URL to fetch or an expression: the Zod is the whole grammar (section 11.5).

### 4.8 Mirror file of a case (`cases/<date>-<slug>-<shortid>.md`, D3)

Front matter (YAML): `schema: seshatlas/rectify-case/v1`, `id`, `entity: "[[entities/<slug>]]"` + `entity_id` (or null), `title`, `status`, `settings`, `engine_version`, `packs`, `selection`, `input_hash`, `revision`, `created_at`, `updated_at`, `deleted_at`.
Body: `# <title>`, the notes in a marker block, `## Answers` a fenced YAML block holding the `AnswersMap` (history included), and one marker block per saved version (`CaseRevisionSnapshot`, capped at `max_revisions_per_case`). **The summary and candidate windows are never written**; import recomputes the stale flag and the derive from the answers.
Import order: after entities; an unknown `entity_id` becomes null with a warning in the import report. A file that fails Zod is refused with `MirrorError` naming the file, not the content.

### 4.9 `input_hash`

The engine function is `deriveInputHash(input)` (E2a), not `inputHash`: core already exports a different `inputHash` (provider snapshot, `providers/snapshot.ts`), and two `export *` of one name break the package barrel. The field name stays `input_hash`.

`sha256` (hex, 64) over `canonicalJson(payload)` with `canonicalJson` = JSON with object keys sorted by code unit, arrays in order, no whitespace, `undefined` omitted. Payload:

```text
{ v: 1, stage, engine_version,
  settings: { range, places, gender, civil, schools, ignored_answers (sorted), + for stage soft: soft, max_charts },     // NOT tz_source, NOT runner_order
  answers: [[key, value, precision|null, confidence|null], ...] sorted by key, only state=answered and not ignored,       // NOT answered_at, NOT history, NOT inert states
  pack: { ref, hash },
  tz: sha256(canonicalJson(tz.places)),                                                                                    // NOT the source kind
  capabilities: effectiveCapabilities(input),                                                                              // sorted; NOT the runner kind
  windows: ids sorted (soft), technique_ids: sorted (soft) }
```

`effectiveCapabilities` = the sorted capabilities, among those the runner provides, that the used predicates and the chosen techniques require (for a technique with `accepts`, the one chosen). Consequences, both tested: the same case gives the same hash from `browser-worker` and `server` while only shared capabilities are used (parity), and a technique run with `ephemeris.astronomy` and the same one run with `ephemeris.swiss` never share a hash.

`DeriveInput.limits` is not an input knob: both runners get it from `buildDeriveInput` (`limitsOf(settings)`), so it is a function of `settings` and stays out of the hash. `sha256` is `@noble/hashes/sha2.js` (sync, isomorphic). `DeriveResult.unavailable` is filled by the engine with `reason: 'no_runner_provides'` only (it cannot know WHY a capability is absent); the plain reason the person reads ("server compute is turned off here") comes from R4's `planDerive`, which knows the switches, and the web prefers it.

## 5. Database

Two tables, portable subset only (AGENT-RULES, `docs/ideas/m11-postgres.md` section 4): text ids, JSON as text, RFC 3339 text and an `*_ms` integer, `index`/`uniqueIndex`, `references`. No `json_extract`, no `rowid`, no generated column, no trigger. Appended to `apps/server/src/db/schema.ts` under a heading `// ---- MRE ----`:

```ts
export const rectificationCases = sqliteTable(
  'rectification_cases',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id').notNull().references(() => users.id),
    /** Set null when the person is purged; the case is detached and its notes scrubbed (D4). */
    entity_id: text('entity_id').references(() => entities.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    answers: json<AnswersMap>('answers').notNull(),
    settings: json<CaseSettings>('settings').notNull(),
    engine_version: text('engine_version').notNull(),
    packs: json<CasePacks>('packs').notNull(),
    selection: json<CaseSelection>('selection'),
    notes: text('notes').notNull(),
    status: text('status', { enum: ['open', 'adopted', 'archived'] }).notNull(),
    summary: json<CaseSummaryCache>('summary'),
    input_hash: text('input_hash'),
    /** The newest revision number written for this case (0 = none). */
    revision: integer('revision').notNull(),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    /** Epoch ms of updated_at: the list order (RFC 3339 text with offsets does not sort by instant). */
    updated_ms: integer('updated_ms').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [
    index('rectification_cases_user').on(t.user_id, t.updated_ms, t.id),
    index('rectification_cases_entity').on(t.entity_id),
    index('rectification_cases_deleted').on(t.deleted_at),
  ],
);

export const rectificationCaseRevisions = sqliteTable(
  'rectification_case_revisions',
  {
    id: text('id').primaryKey(),
    case_id: text('case_id').notNull().references(() => rectificationCases.id, { onDelete: 'cascade' }),
    revision: integer('revision').notNull(),
    snapshot: json<CaseRevisionSnapshot>('snapshot').notNull(),
    reason: text('reason', { enum: ['leave', 'manual', 'upgrade', 'adopt', 'before_restore'] }),
    created_at: text('created_at').notNull(),
  },
  (t) => [uniqueIndex('rectification_case_revisions_case').on(t.case_id, t.revision)],
);
```

Rules:

- **`user_id`** on every case; every query filters on it (section 6 `ownCase`). Revisions carry none (reached only through an owned case, like `revisions`). A case of another user is a uniform `NOT_FOUND`, never 403.
- **`entity_id`** may point at any live or trashed entity of the same user (checked: `REFERENCE_INVALID` otherwise). Trashing the entity leaves the case. Purging it detaches (D4, section 6.4).
- **`deleted_at`** is the trash (DELETE route); the list hides it unless `deleted=only`. Purge is a hard delete of the case (revisions cascade), a `tombstones` row (`record_type: 'rectification_case'`) and an `audit_events` row with counts only.
- Types in `schema.ts` come from `@seshatlas/core` (`import type`); S2 adds the imports.
- **Migration steps (S2, the lock is mandatory):** (1) `mkdir apps/server/drizzle/.lock` (if it fails, wait 30 s and retry); (2) append the section to `schema.ts`; (3) `corepack pnpm --filter @seshatlas/server exec drizzle-kit generate --name mre_cases` and open `0012_mre_cases.sql`: it must hold exactly two `CREATE TABLE` and the four indexes, **no `ALTER` of an existing table**; (4) `corepack pnpm portability`, then `cd apps/server && corepack pnpm exec vitest run src/db`; (5) `rmdir apps/server/drizzle/.lock` (also if a step failed). Never edit an existing migration.
- Backup (`VACUUM INTO`) takes the tables with no change; D3 adds a test that proves it.

## 6. HTTP routes

Spread into `routes` from `api/routes-rectify.ts` (S1), all `auth: 'session'`; reads `csrf: false`, writes `csrf: true`; none reachable with a bearer token or MCP (cookie session only, like `mcpRoutes`). Shapes are the Zod of `rectify/api.ts`. Body limit: the default `json_body_bytes` (the derive and summary shapes are far smaller; `PUT summary` is capped by `max_summary_bytes` in the handler).
Common codes (`COMMON_ERRORS`) apply to all. **`uid(req)` scoping:** every handler starts with `const userId = uid(req)` and reads cases only through `ownCase(req, id, { live })` (D1, in `store.ts`): `where id = ? and user_id = ?`, `NOT_FOUND` if absent, or if trashed and `live` is true. Job ids are scoped the same way (a job of another user is `NOT_FOUND`).

| Key | In | Out | Extra errors | File |
|---|---|---|---|---|
| `GET /api/rectify/capabilities` | | `RectifyCapabilities` | | `capabilities.ts` |
| `GET /api/rectify/cases` | `CaseListQuery` | `CasePage` | | `cases.ts` |
| `POST /api/rectify/cases` (201) | `CreateCase` | `CaseView` | `REFERENCE_INVALID` (entity), `PAYLOAD_TOO_LARGE` | `cases.ts` |
| `GET /api/rectify/cases/:id` | | `CaseView` | | `cases.ts` |
| `PATCH /api/rectify/cases/:id` | `PatchCase` | `CaseView` | `REFERENCE_INVALID`, `PAYLOAD_TOO_LARGE` | `cases.ts` |
| `POST /api/rectify/cases/:id/answers/:key/undo` | | `CaseView` | | `cases.ts` |
| `DELETE /api/rectify/cases/:id` | | `SoftDeleteState` | | `case-trash.ts` |
| `POST /api/rectify/cases/:id/restore` | | `SoftDeleteState` | | `case-trash.ts` |
| `POST /api/rectify/cases/:id/purge` | `CasePurgeBody` (`confirm` = `shortId(id)`) | `CasePurgeResult` | `PURGE_CONFIRMATION_MISMATCH`; `VALIDATION_FAILED` finding `CASE_NOT_DELETED` (the case must be in the trash first) | `case-trash.ts` |
| `GET /api/rectify/cases/:id/revisions` | | `CaseRevisionList` | | `revisions.ts` |
| `POST /api/rectify/cases/:id/revisions` (201) | `SaveVersionBody` | `CaseRevisionSummary` | | `revisions.ts` |
| `GET /api/rectify/cases/:id/revisions/:revision` | | `CaseRevisionView` | | `revisions.ts` |
| `POST /api/rectify/cases/:id/revisions/:revision/restore` | | `CaseView` | | `revisions.ts` |
| `PUT /api/rectify/cases/:id/summary` | `PutSummaryBody` | `PutSummaryResult` | `PAYLOAD_TOO_LARGE` | `summary.ts` |
| `GET /api/rectify/pack` | `PackQuery` | `RectifyPackView` | | `pack.ts` |
| `GET /api/rectify/tz-segments` | `TzSegmentsQuery` | `TzSegmentsView` | | `derive.ts` |
| `GET /api/rectify/cases/:id/estimate` | `EstimateQuery` | `Estimate` | `COMPUTE_DISABLED` | `derive.ts` |
| `POST /api/rectify/cases/:id/derive` | `DeriveRequest` | `DeriveResponse` | `COMPUTE_DISABLED`, `COMPUTE_TOO_LARGE`, `COMPUTE_BUSY` | `derive.ts` |
| `GET /api/rectify/cases/:id/derive/:job` | | `JobView` | | `derive.ts` |
| `DELETE /api/rectify/cases/:id/derive/:job` | | `JobView` | | `derive.ts` |
| `POST /api/rectify/cases/:id/adopt` | `AdoptBody` | `AdoptResult` | `ADOPT_REPLACES_DOCUMENTED`, `VALIDATION_FAILED` (`BIRTH_TIME_OUTSIDE_WINDOW`, `CONFIRM_MISMATCH`, `NO_ENTITY`), `REFERENCE_INVALID` | `adopt.ts` |
| `POST /api/rectify/cases/:id/adopt/undo` | | `AdoptUndoResult` | `VALIDATION_FAILED` (`NOTHING_TO_UNDO`) | `adopt.ts` |

**New error codes (S1, `errors.ts`; add, never change a meaning):**
`COMPUTE_DISABLED` 403 "Server-side compute is switched off here." (findings `OPERATOR_DISABLED` or `PERSON_DISABLED` in `errors[0].code`; the web offers the browser runner),
`COMPUTE_TOO_LARGE` 422 "This search is too large for the server. Narrow it or run it in your browser.",
`COMPUTE_BUSY` 429 "The server is busy with another search. Try again in a moment." (with `Retry-After`; use `rateLimited(ms)` from `http/dispatch.ts`),
`ADOPT_REPLACES_DOCUMENTED` 409 "This person's birth data is documented. Confirm the replacement by typing."
The web adds all four to `KNOWN` in `lib/errors.ts` and `error.<CODE>` strings in `i18n/en/ops.ts` and `zh-CN/ops.ts` (S1 does it once).

### 6.1 Behaviour that is not in the shapes

- An answer key can contain `#` (`events#1`): the web sends it with `encodeURIComponent`, the dispatcher hands the handler the decoded value, `AnswerParams` validates it.
- `POST .../cases` and `PATCH`: a `settings.range` outside `RECTIFY_LIMITS.span` is `VALIDATION_FAILED` with finding `RANGE_OUT_OF_SPAN` (D1). `POST .../cases`: `title` is the only required field. Default `settings` = `CaseSettings.parse({})`, `answers` = `{}`, `packs` = the active rectification pack (`activePackRef(app, userId)` from `pack-choice.ts`: S1's stub returns null, E6 replaces it; D1 only imports it), `engine_version` = `RECTIFY_ENGINE_VERSION`, `status: open`, `revision: 0`. Audit `rectify.case.create` (counts: none).
- `PATCH`: one transaction; `answers` merge by key (section 4.1); `settings` replaces; a change to `settings.range`, `places`, `civil`, `schools`, `gender`, an answer, or the pack clears nothing stored (derived data is not stored) but clears `summary` and `input_hash` (they no longer describe the case). Writes `updated_at`, `updated_ms`. **Last write wins per answer key; no `If-Match`** (shortcut: single owner, one tab at a time; revisit with MU). Leaving a case page is a `POST .../revisions {reason:'leave'}` from the web, not a PATCH side effect.
- Revision numbers are 1, 2, 3 ... per case; `rectification_cases.revision` is the newest. **`writeRevision(tx, row, reason, extra?)` lives in `store.ts` (D1)**, which also drops the oldest `leave` revision at the cap; D2's routes, A2's adopt and D1's own upgrade rule all call it, so no brief needs a sibling's file. A revision is written on: `leave` and `manual` (web), `upgrade` (D1 `ensureUpgradeRevision`, called at the top of PATCH: the first PATCH after the engine version or pack hash changed writes it once, then the case's `engine_version` and `packs` are set to today's; a GET never writes), `adopt` and `before_restore` (server). At most `max_revisions_per_case`; the oldest `leave` revision is dropped first.
- `revisions/:revision/restore`: writes a `before_restore` revision of the current state, then replaces answers, settings, packs, selection and engine_version with the snapshot's, clears summary. It never touches the person's birth data (Adopt's undo does).
- `PUT summary`: validates `CaseSummaryCache`; refuses (`VALIDATION_FAILED`, finding `SUMMARY_STALE`) if its `engine_version` is not the current one; stores it with `input_hash`. The server cannot verify that the numbers are right (it is the person's own cache); the case list marks `stale` only by engine/pack, not by recomputing.
- `GET pack`: `ref` absent = the active pack for new cases; a `ref` that is installed returns that pack (a case may have been made with an older one). Not personal data; `Cache-Control: no-store` like the rest.
- `GET tz-segments`: the server's own ICU; `data_version` is `process.versions.icu + '/' + process.versions.tz` if present. At most 2000 segments, `from` not after `to`, dates only, and a range within the span padded by `TZ_PAD_DAYS` (400, exported by core) plus one day on each side (1898-11-26 to 2032-02-05, which is what the whole-span search asks for); a range beyond that is `VALIDATION_FAILED` with finding `RANGE_OUT_OF_SPAN` (decision after W7, F2).
- `GET .../estimate` is the server's own estimate (`EstimateQuery`: stage and the survivor count; the browser estimates on its device and never calls it). `derive` and `estimate`: first check `computeAvailable(app, userId)` (section 8) and throw `COMPUTE_DISABLED`; then the quotas; then the estimate gate (`COMPUTE_TOO_LARGE` if `point_ms > max_job_seconds * 1000`).

### 6.2 Logging and audit

Request log is the existing one (method, path, status, ms). Derive logs `{ route, job, runner, stage, phase, ms, units (counts), code }` only. **Never** a title, note, answer, place, name, tz string or window. Audit actions (counts and codes only, `jobs/audit.ts`): `rectify.case.create`, `rectify.case.delete`, `rectify.case.restore`, `rectify.case.purge`, `rectify.derive` (`{runner, stage, ms, windows}`), `rectify.adopt` (`{window_ms, wrote_tz, wrote_location, replaced_documented}`), `rectify.adopt.undo`.

### 6.3 Reading the pack

`activePackRef(app, userId)` (E6, `pack-choice.ts`) = `settings.method_packs.active.rectification` if installed, else the enabled pack whose id is `rectification-default`, else the first enabled pack of the adapter (ADR-0045 rule, via `pickMethodPack`-style code in `readings/method-context.ts`). `PUT /api/settings` already validates the active pack of an adapter (`checkActiveMethodPacks`); `rectification` joins it by being an installed method adapter. Swapping the pack changes the questions, never the engine.

### 6.4 Purge of a person (D4)

`plan()` in `entities/purge.ts` gains: cases with `entity_id = row.id` (live and trashed): `cases_detached` count in `PurgeRemoved` (optional field, default 0, so older clients are unchanged), and, when `scrub.names_in_text` is on, `title` and `notes` of those cases are run through the same `textScrubber`. In the transaction: `update rectification_cases set entity_id = null` (explicit, though the FK would), then the scrubbed fields. A case's answers hold no names by design (event notes are capped at 200 characters and go through the scrubber too). The preview counts equal the purge counts (existing test pattern).

## 7. Runners, protocol, estimator

### 7.1 A job is a pure function

`DeriveInput` is a pure, structured-clone-clean description (case JSON, pack JSON, tz segments, capability set); `derive(input, hooks)` returns a `DeriveResult`. The same input on either runner gives the same result up to `PARITY`. Nothing in `derive` reads a clock, a network, a file or the environment.

### 7.2 Messages (types in `types.ts`)

`WorkerRequest`: `start {job, input}`, `cancel {job}`. `WorkerEvent`: `ready`, `progress {job, progress:{phase,done,total}}`, `heartbeat {job, at_ms}`, `result {job, result}`, `error {job, code, detail?}`. `JobPhase` order: `prepare tz pillars sun angles intersect charts soft rank questions` (a phase a case does not need is skipped, never reported with total 0).

- **Cancel:** the main thread calls `worker.terminate()` (browser) or `worker.terminate()` on the `worker_threads` worker (server). A cooperative `cancel` message is only read at a checkpoint. A cancelled job leaves no partial result and nothing to undo (derive is pure); the web shows the previous result unchanged.
- **Heartbeat:** the engine yields to the event loop at least every `RUNNER_TIMING.checkpoint_ms` (100 ms) by `await hooks.checkpoint()`; the runner's `checkpoint` posts a `heartbeat` when 500 ms passed since the last message. A synchronous kernel loop cannot send a heartbeat by itself, so **every kernel loop that can exceed 100 ms is chunked by its caller** (E2 chunks by segment/day counts from the benchmark, never by `Date.now()` modulo). The web declares the worker lost after `RUNNER_TIMING.silence_ms` (10 s) without any message, says so in words, and offers a rerun or the server runner.
- **Progress:** `{ phase, done, total }`; the remaining time shown is recomputed from the observed rate of the current phase, never from the estimate.
- **Errors:** `RUNNER_ERROR_CODES`. `TIME_BUDGET` (server `max_job_seconds`), `MEMORY` (server `resourceLimits`), `WORKER_LOST` (browser silence), `UNAVAILABLE` (a `requires` the runner lacks, raised before work), `INPUT_INVALID` (`detail`: `schema` for a refused Zod parse, else `range_out_of_span`, `variants_too_many`, `no_variants`, `technique`, `tz_coverage`, `range`; section 3 `DeriveError`), `CANCELLED`, `INTERNAL`. `detail` is a short technical word, never data.

### 7.3 Estimator (R3) and thresholds

`countUnits` gives exact counts from the case; `runBenchmark` (sync, without the 紫微 chart) times ~`BENCHMARK_BUDGET_MS` (200 ms) of the real kernels once per session (the server: once per process, on first use or by an explicit call, in `jobs.ts`, cached; section 7.5); `estimate` multiplies and brackets (the formula leaves out the question phase and any contradiction search, section 15 item 11):

```text
point_ms = startup_ms + (segments*pillar_segment_us + sun_days*sun_day_us + angle_solves*angle_solve_us + soft_units*soft_unit_us)/1000 + charts*chart_ms
low_ms = point_ms * ESTIMATE_BAND.low ; high_ms = point_ms * ESTIMATE_BAND.high
level  = high_ms < ESTIMATE_THRESHOLDS.auto_ms (1000)  -> 'auto'   (starts by itself; the one-line estimate stays visible)
         high_ms > ESTIMATE_THRESHOLDS.confirm_ms (30000) -> 'confirm' (strong confirmation: repeat the estimate, offer narrowing and the server)
         else 'run' (the person presses Run after reading the warning)
```

`UnitCounts`: `variants` = |civil| x |schools| x (places or 1) x (2 if gender unknown else 1); pillar walks are per (civil, school, place) and gender only multiplies the cheap 起运 step, so `segments = walks * (days*13 + years*24)`, and 0 unless an active answer requires `kernel.pillars` (13 = the day boundary and twelve 时辰 boundaries; 24 = the 节; 20 years gives about 95,000 as plan 6.3); `days` is the civil days of the effective range, unpadded (the 26 h of `effectiveRange` removed), not multiplied by variants; `sun_days = days * places` when a `sun_state` answer is active; `angle_solves` = active asc/mc answers x days x 2 x places, Moon answers x days (a Moon edge costs about two ASC solves, so one `angle_solve_us` covers ASC, MC and Moon), plus 3 per segment of each 真太阳时 walk (hour-angle readings; the walk itself stays in `segments`); `charts` = soft stage only: min(`max_charts`, expected survivors) when a 紫微 technique is selected, else 0; `soft_units` = selected techniques x events x listed windows. Notes (`estimateNotes`, section 3): `range_over_default` (range > 20 y), `range_over_confirm` (> 60 y), `many_variants` (> 12), `charts_capped`, `soft_on`, `no_range` (no effective range: units are zero and nothing runs; the web explains and offers the whole span).
Acceptance bars (R3): on the CI machine the measured time lies in `[low_ms, high_ms]` for at least 90% of 20 reference cases and always within a factor of 3 of the range; `high_ms` is monotone non-decreasing in range length and in variants; the three thresholds fire exactly at the constants; the constants may be tuned inside `ESTIMATE_BAND` but only in `types.ts` through the amendment rule (11.11).

### 7.4 The `requires` ladder and the chooser

Each hard predicate kind declares `PREDICATE_REQUIRES`; each `Technique` declares `requires` (and optionally `accepts`). `RUNNER_PROVIDES` is the table of what each runner has. The hard stage runs on the first runner in `settings.runner_order` that provides **all** capabilities the active answers require (in v1 every hard kind is browser capable, so the hard stage always runs in the browser unless the person put `server` first or the browser failed). Each soft technique takes the first runner in the order that provides its `requires` (or one of its `accepts`). Unavailable means a plain reason, shown, **never a silent drop or degrade**: `server_disabled_by_operator`, `server_disabled_by_person`, `no_runner_provides`. The audit column names the runner and capability that ran (`capabilities_used`), and `input_hash` holds the capability set.

### 7.5 Browser runner (R1) and server runner (R2a, R2b)

Browser: a module Web Worker (`new Worker(new URL('./derive.worker.ts', import.meta.url), { type: 'module' })`), one at a time per tab; libraries (`lunar-typescript`, `astronomy-engine`, `iztro`) load inside it, `iztro` lazily and only when a 紫微 step runs; the worker is created on entering `/rectify/[id]` and terminated on leaving. `tz-source.ts` fetches `GET /api/rectify/tz-segments` per place (source `server`, one data set for both runners = parity) and falls back to the browser's own `buildTzSegments` when offline (source `browser`, a visible "civil-time data differs" note when the recorded `tz_source.hash` differs).
Server: `worker_threads` worker (`rectify/worker.ts`), `resourceLimits: { maxOldGenerationSizeMb: 512 }`, one running derive per process (`max_concurrent`), per user `per_user.concurrent` and `per_user.jobs_per_day` (quotas and routes are R2b) (counted per local day of the owner's zone from the `audit_events` rows of action `rectify.derive` by `user_id` and the wall-time prefix of `created_at` against the owner's local date, no new table and no JSON query; `shortcut:` a scan on `audit_events`, which has no index on `user_id`/`action`; add one only if the table grows, by the schema lock), a timer at `max_job_seconds`. The route answers `inline` when the estimate is under `ESTIMATE_THRESHOLDS.server_inline_ms`, else creates a job (in-memory registry in `jobs.ts`; a job dies with the process; finished jobs are kept 10 minutes then dropped; a result is returned once and again until dropped). The worker file works in three places and R2a proves all three: vitest (a TS worker under the test loader), `tsx src/main.ts` (e2e), `node dist/main.js` (Docker: add the entry `rectify-worker` to `build.mjs`; verify with `docker build` and a smoke call on OrbStack). The server benchmark (`serverBenchmark()` in `jobs.ts`) is taken once per process, on first use or by an explicit call, and cached; nothing takes it at boot, so the first estimate pays its cost (about 200 ms).

## 8. The compute setting

- **Operator** (`apps/server/src/config.ts`, parsed with `loadConfig`'s local `check(name, schema, value, fallback)` closure: `z.coerce.number().int().min(..).max(..)` for the integers and a small true/false/1/0 schema for the flag, problems pushed into the same list, defaults from `DEFAULT_COMPUTE_OPERATOR`; the five names are also documented in `docs/DEPLOY.md`): `SESHATLAS_COMPUTE_SERVER_ENABLED` (default `true`), `SESHATLAS_COMPUTE_SERVER_MAX_JOB_SECONDS` (60), `SESHATLAS_COMPUTE_SERVER_MAX_CONCURRENT` (1), `SESHATLAS_COMPUTE_SERVER_PER_USER_CONCURRENT` (1), `SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY` (50, an agent default). Names are `COMPUTE_ENV` in `types.ts`. `config.compute: ComputeOperator`.
- **Person:** `settings.compute: { server: boolean }`, optional in the settings document (absent = `DEFAULT_COMPUTE_PERSON`, on), added to `settingsFields` in `domain/settings.ts`; `PUT /api/settings` takes it like any group. It can be turned on while the operator forbids (the stored intent survives), but `available` is the AND.
- **Where capabilities are exposed:** `GET /api/rectify/capabilities` (`RectifyCapabilities.compute.server`): `available = operator_enabled && person_enabled`, plus the limits. The server runner appears in `runners` only when available. **Not** the session response (shared, hot); the SPEC proposal SE2 names the alternative.
- **Enforcement is server-side:** every server derive/estimate checks the AND and answers `COMPUTE_DISABLED`; the web hiding the runner is a courtesy. Cheap routes (cases, packs, tz-segments, summary) work either way. The browser writes the summary back with `PUT summary`.
- **SPEC:** the edits are NOT authorised. This setting is a deviation from SPEC 14.8 and 5.13 recorded in ADR-0101; `docs/handoffs/mre-spec-proposal.md` has the exact text (SE1 to SE6).
- **Honest privacy note** (web copy, U8): browser compute sends no derive input to a compute path or its logs, but the saved case lives on the server either way.

## 9. i18n

Prefix `rectify.` for every UI string of the section; nav `nav.rectify` (shell area, S3); error strings `error.<CODE>` (ops area, S1). Question wording is **pack data** (`text`, `why`, `help` per locale), not catalog strings (P4).
Lazy areas (registered once by S3 in `LAZY_AREAS`, `MessageKey`, and the zh-TW `import.meta.glob` exclusion plus `LAZY_ZH_TW`, with stub files so the types exist and typecheck is green from day one):

| Area (key in `LAZY_AREAS`) | Files (`en/`, `zh-CN/`, generated `zh-TW/`) | Key prefix | Owner | Loaded by |
|---|---|---|---|---|
| `rectify` | `rectify.ts` | `rectify.` (shell: tabs, list, saved status, meter, caveat, estimate/warning words shared by screens, compute switch `rectify.compute.*`) | U0a writes, U0b appends the tab/run keys (S3 creates the stub) | `routes/rectify/+layout.ts` and the settings page |
| `rectifyStart` | `rectify-start.ts` | `rectify.start.` | U1 | `/rectify` |
| `rectifySetup` | `rectify-setup.ts` | `rectify.setup.` | U2 | `[id]/setup` |
| `rectifyRun` | `rectify-run.ts` | `rectify.run.` (warning, estimate, progress, cancel, unavailable reasons) | U3 | `[id]/+layout.ts` |
| `rectifyQuestions` | `rectify-questions.ts` | `rectify.q.` | U4 | `[id]/questions` |
| `rectifyCandidates` | `rectify-candidates.ts` | `rectify.cand.` | U5 | `[id]/candidates` |
| `rectifyReview` | `rectify-review.ts` | `rectify.review.` | U6 | `[id]/review` |
| `rectifyAdopt` | `rectify-adopt.ts` | `rectify.adopt.` | U7 | the adopt dialog |
| `rectifySoft` | `rectify-soft.ts` | `rectify.soft.` | SO6 | candidates, when soft is on |
| `rectifyCompare` | `rectify-compare.ts` | `rectify.compare.` | C1 | the compare view (the Candidates screen, U5) |

The table has ten areas: C1 added `rectifyCompare` (the S3 brief still says nine; this table is the list).

Rules: (1) a brief edits **only its own** `en/<file>.ts` and `zh-CN/<file>.ts`; a word it needs from another area is a duplicate key under its own prefix (cheap). (2) The generated `zh-TW` file of an area is produced by `corepack pnpm i18n:zh-tw`; commit only your own area's `zh-TW` file and leave other files the generator touched (they belong to their owners). (3) zh-CN is hand-written and complete, with the P2 discipline of section 11.2. (4) UI strings are mechanics: where the data came from, what is held or not, what it costs. They never say what an event, a house, a palace or a 十神 means. (5) `help` terms for Beginner mode: U-briefs may add `help.app.rectify-*` terms to the existing `help` area **only through U0a** (one owner of that file for the section). (6) zh-CN wording of the section goes to `docs/WORDING-REVIEW.md`: the DOC brief appends it once, from the finished catalogs (no screen brief touches that file).

## 10. The briefs

**Format.** `ID`, title, **model** (haiku/sonnet), **owns** (section 2), **needs** (briefs of EARLIER waves whose merged output it uses; nothing in a brief depends on a sibling of its own wave, because the folder barrels are empty `export {}` until their owner lands), **deliver**, **tests**, **accept**, **commit** (Conventional Commit scope). Every brief: reads `docs/AGENT-RULES.md`, this file and the plan sections it names; commits with explicit paths and the trailer `Co-Authored-By: Claude Code <noreply@anthropic.com>`; runs `corepack pnpm exec biome check --write <own paths>`, the package typecheck and its focused tests (`cd <pkg> && corepack pnpm exec vitest run <path>`); writes `docs/handoffs/mre-<ID>-status.md` (under 40 lines) and, where listed, an ADR. Nobody spawns agents. A brief that cannot meet "accept" stops and reports, it does not weaken the test.
**Common accept** (every brief, in addition to its own line): its listed tests pass; Biome and the package typecheck are clean on its paths; `corepack pnpm guard` and `corepack pnpm portability` stay green (a test or fixture that needs variety uses `mulberry32` from `rectify/testing/prng.ts`; a seeded permutation is named `permute`, never `shuffle`); no `Math.random`, no `node:` import under `rectify/`; no edit of SPEC.md, README.md or `schemas/`.

### 10.0 The waves at a glance

| Wave | Briefs (model) | Why they can run together |
|---|---|---|
| W1 | S1 routes+stubs (sonnet), S2 tables+0012 (haiku), S3 web skeleton (sonnet), K0 intervals+sun (sonnet), P1 pack adapter (sonnet), A1 adopt core (haiku), R4 runner chooser (haiku), E2a engine helpers (sonnet), E4 conflicts (sonnet), E5a golden generator (sonnet) | Each needs only the architect commit (types.ts, api.ts) |
| W2 | S4 compute setting (sonnet), K1 civil (sonnet), K2a pillars (sonnet), K2b calendar (sonnet), K3 angles (sonnet), D1 cases CRUD (sonnet), P2 default pack (sonnet) | S4 needs S1; K1-K3 need K0; D1 needs S1, S2; P2 needs P1 |
| W3 | E1 predicates (sonnet), D2 trash/versions/summary (sonnet), D3 mirror/backup (sonnet), D4 person purge (sonnet), E6 pack reading (sonnet), B1 browser spike (sonnet), R3 estimator (sonnet), A2 adopt server (sonnet), U0a case store (sonnet) | E1 needs K0-K3; D2-D4 need D1; E6 needs P1, P2, D1; B1 needs K0-K3; R3 needs K0-K3, E2a; A2 needs A1, D1; U0a needs S1, S3, D1 |
| W4 | E3 questions (sonnet), SO1 technique tables (sonnet), X1 boundary tests (haiku), T0 e2e harness (haiku), U1 Start, U2 Set-up, U7 Adopt dialog (sonnet), U8 Settings (haiku) | E3 needs E1, E2a; SO1 needs P1, P2; U1, U2 need U0a, S3; U7 needs U0a, A2; U8 needs U0a, S4; T0 needs D1 |
| W5 | E2b derive (sonnet), SO2 western, SO3 ziwei, SO4 bazi (sonnet) | E2b needs E1, E2a, E3, E4; SO2-SO4 need SO1 (SO2 also K3) |
| W6 | E5b property tests (sonnet), R2a server worker and jobs (sonnet), R1 browser runner (sonnet), B2 derive parity in browsers (sonnet), SO5 support/control/hold-out (sonnet) | all need E2b (R2a also S4, R3, R4, E6; R1 also B1; B2 also B1, E5a, P2; SO5 also SO2-SO4) |
| W7 | R2b derive routes and quotas (sonnet), U0b run store and layout (sonnet), SO6 soft UI (sonnet), C1 compare with charts (sonnet) | R2b needs R2a; U0b needs R1, R3, R4, E2a, E6; SO6 needs SO5; C1 needs S3 |
| W8 | U3 run panel, U4 questions, U5 candidates, U6 review (sonnet) | all need U0b (U5 also U7) |
| W9 | T1 flow/review/resume (sonnet), T1b runners (sonnet), T2 adopt/privacy/a11y (sonnet), DOC (haiku) | T1, T1b, T2 need U1-U8, SO6, C1, R2b, T0; DOC needs the finished catalogs |
| W10 | Z1 security review, Z2 accessibility sweep, Z3 pilot and numbers (sonnet) | everything |
| W11 | Z4 close (haiku) | Z1-Z3 |

59 briefs in 11 waves (the architect's cut had 50 briefs in 7 waves; the critic split the large ones - K1 into K0/K1/K2b, K2 into K2a/K2b, E2 into E2a/E2b, D3 into D3/D4, R2 into R2a/R2b, U0 into U0a/U0b, T1 into T1/T1b - and added T0 and B2 - and re-cut the waves so that no brief needs a sibling of its own wave).

### Wave W1

- **S1** Route contract and server stubs. *sonnet.* Owns `api/routes-rectify.ts`, spread line in `api/routes.ts`, `errors.ts` (4 codes), `apps/server/src/rectify/routes.ts` + stub files `capabilities.ts cases.ts case-trash.ts revisions.ts summary.ts pack.ts pack-choice.ts derive.ts adopt.ts` (each handler file exports `xxxHandlers = { ... } satisfies Partial<Handlers>` whose handlers throw `new AppError('NOT_FOUND', { detail: 'not implemented yet' })`; `pack-choice.ts` exports `activePackRef(app, userId)` returning null; `pack.ts` exports `loadQuestionPack(app, ref): QuestionPack | null` and `currentPackHash(app, ref): string | null`, both returning null), one spread line in `app.ts`, web `lib/errors.ts` + `i18n/{en,zh-CN}/ops.ts` (4 strings; run `i18n:zh-tw`). Deliver: the 22 routes of section 6 with the exact `errors` lists, in the style of `routes-mcp.ts` (`...read`/`...write` helpers, `routes` keys `METHOD /api/path/:param`). Tests: route-table test (22 keys; every key has a handler; all are session/CSRF as listed; none is in the MCP surface), `api/path.test.ts` still green, a server test that each stub answers 404 until replaced. Accept: `corepack pnpm check` green. Commit: `feat(core): MRE route contract and server stubs (MRE.2 S1)`.
- **S2** Tables and migration. *haiku.* Owns `db/schema.ts` (appended section), `drizzle/0012_*`, `drizzle/meta/*`. Deliver: section 5 verbatim, the lock procedure. Tests: `src/db/migrate.test.ts` still passes; a new test inserts a case, a revision, deletes the case (revisions cascade) and sets `entity_id` null by deleting an entity. Accept: `corepack pnpm portability` and `check` green; the SQL has no ALTER. Commit: `feat(server): MRE case tables and migration 0012 (MRE.2 S2)`.
- **S3** Web seams. *sonnet.* Owns `routes/rectify/` skeleton (every route of section 2.3 as a stub page that renders its screen name and an `EmptyState`), `[id]/+layout.ts` (loads areas), `lib/i18n/catalogs.ts` (the 9 areas of section 9, `MessageKey` union, glob exclusion, `LAZY_ZH_TW`), stub area files in en/zh-CN (`export default {} as const` / `satisfies Catalog<typeof en>`), `nav.rectify` (+ an icon from `lib/components/Icon.svelte`, adding one only with a reason) in `AppShell.svelte`, `isApi` exclusion in `service-worker/index.ts` (D-OFFLINE), and four stub components with FIXED props that later briefs replace whole and earlier screens already mount: `lib/rectify/run/RunPanel.svelte` (no props; reads the run store from context, U0b/U3), `lib/rectify/soft/SoftToggle.svelte` (`{ settings: CaseSettings; pack: QuestionPack | null; onchange: (soft: CaseSettings['soft']) => void }`), `lib/rectify/soft/SoftPanel.svelte` (`{ result: DeriveResult; settings: CaseSettings; pack: QuestionPack | null }`), `lib/rectify/compare/ChartCompare.svelte` (`{ windows: TimeWindow[]; settings: CaseSettings }`). Tests: `catalogs.test.ts`, the layout test, a test that `/api/rectify/` is not cached, each stub renders. Accept: `check` green; the nav entry shows in en, zh-CN, zh-TW at 390 px without overflow. Commit: `feat(web): MRE route and catalog skeleton (MRE.3 S3)`.
- **K0** Intervals and sun. *sonnet.* Owns `rectify/interval/`, `rectify/sun/`, ADR-0102. Deliver: the section 3 signatures of both folders (`sunriseSunset` over `astronomy-engine` `SearchRiseSet`, a polar flag at 70 N). Tests: algebra property tests (seeded `mulberry32`; idempotence, commutativity, De Morgan inside a universe, measure additivity, every result passes `IntervalSet`); `sunriseSunset` against `SearchRiseSet` directly at 51.5 N, 3 N, 33 S, 60 N and polar day/night at 70 N; `sunStateIntervals` edges by sampling inside and outside (dark below `dark_below_deg`, light above `light_above_deg`, the rest dawn_or_dusk). Accept: no `node:` import; both folders export through their barrels. Commit: `feat(core): MRE kernels - intervals and sun windows (MRE.0 K0)`.
- **P1** Pack adapter. *sonnet.* Owns `rectify/pack/`, additive hunks in `packs/context.ts` (`'rectification'` in `BUILTIN_ADAPTERS`), `packs/check-other.ts` (a `rectifyDataIssues` branch inside `checkMethod`, next to the ziwei/bazi one). Deliver: section 4.7: parsers, `rectifyDataIssues`, `buildQuestionPack`, `rectifyPackHash` (`contentHash` of `providers/chart-data.ts`), the `input_kind` rule (`questionnaire` only). Tests: valid and invalid fixtures per refusal code (under `fixtures/packs/invalid/rectify-*` and `valid/`); two packs coexist; an `adapter: rectification` pack with `input_kind` other than `questionnaire` is refused; the unknown-key case proves "a pack cannot ship code"; the category `personality` loads. Accept: `corepack pnpm check` incl. `schemas:check` green (no `schemas/` change). ADR-0105. Commit: `feat(core): MRE question-pack adapter and validator (MRE.4 P1)`.
- **A1** Adopt core. *haiku.* Owns `rectify/adopt/`, `domain/entity.ts`, `domain/parity.test.ts`. Deliver the section 3 adopt functions; `reliability: z.enum(['AA','A','B','C','DD','X','XX']).optional()` on BOTH `EntityBirth` and `BirthInput` (both are `strictObject`; SPEC 5.9 and `entity.v1.json` already have it); parity test row. Tests: parity with `schemas/entity.v1.json`; `BirthInput` accepts `reliability` and still refuses an unknown key; `defaultAdoptTime` inside the window and a multiple of 5 minutes (a window narrower than 5 minutes takes its middle); `isDocumentedBirth` cases; `roddenOf` table; `adoptSource` format. Commit: `feat(core): MRE adopt helpers and EntityBirth.reliability (MRE.5 A1)`.
- **R4** Runner chooser. *haiku.* Owns `rectify/runner/`. Imports `types.ts` only. Deliver `chooseRunner`, `planDerive` (the hard stage takes the first runner of `order` that provides the union of the active questions' requires; a question no runner serves is listed unavailable; each technique takes the first runner that provides its `requires` or one of its `accepts`), the unavailable-reason mapping (`server_disabled_by_operator`, `server_disabled_by_person`, `no_runner_provides`). Tests: a table over operator/person switch x runner order x `requires`; a technique needing `ephemeris.swiss` is never dropped or degraded silently. Commit: `feat(core): MRE runner chooser and unavailable reasons (MRE.2b R4)`.
- **E2a** Engine helpers. *sonnet.* Owns the E2a files of `rectify/engine/` (section 2.1) with a barrel. Imports `types.ts` and `@noble/hashes` only (no kernels). Deliver: `variantsOf` (drops `lmt` variants when `places` is empty, section 4.2), `variantKey`, `effectiveRange` (a `date_between` answer of kind `date_range`/`year_range`/`age_now` narrows or bounds the case range; the range is compared with `RECTIFY_LIMITS.span` and a range outside it throws `RangeError` code `RANGE_OUT_OF_SPAN`), `activeHardQuestions`, `requiredCapabilities`, `effectiveCapabilities`, `limitsOf`, `buildDeriveInput` (the ONE constructor of a `DeriveInput`, used by the server runner and the web), `canonicalJson`, `deriveInputHash` (section 4.9). Tests: each field of the 4.9 payload is included or excluded exactly as listed (change it, compare hashes); the same answers in any key order give the same hash; `skipped`, `unknown`, `declined`, `cleared` answers and ignored ones are absent from the hash; `variantsOf` sorted, 2 genders when unknown, VARIANTS_TOO_MANY; `buildDeriveInput` output passes `DeriveInput.parse` and is structured-clone clean; `effectiveCapabilities` is the same for `browser-worker` and `server` when only shared capabilities are used. Commit: `feat(core): MRE variants, input hash and derive input (MRE.1 E2a)`.
- **E4** Conflicts. *sonnet.* Owns `rectify/conflicts/`. Imports `types.ts` only. Deliver: `findConflicts` (section 3): when `feasible(all keys)` is false, the smallest sets (size 1, then 2, ... up to `maxSet` = 4) of keys whose removal makes it true, by leave-one-out over the callback; work bounded (at most 5,000 callback calls, then it returns what it has); `likely_causes`: `memory` always, `civil_time_rule` if `feasible(all keys, 'civil_time_rule')` is true, `school` likewise. Tests with a synthetic callback (a table of pairwise-incompatible keys): the minimal set is named; no crash and bounded calls with 200 keys; deterministic order (by key); hooks `checkpoint` is awaited at least every 100 callback calls. The golden false-fact case runs in E5b. Commit: `feat(core): MRE contradiction finder (MRE.1 E4)`.
- **E5a** Golden people generator. *sonnet.* Owns `rectify/testing/golden.ts` (+ test). Deliver: seeded (`GOLDEN_SEED`, `mulberry32`) `goldenPeople(n)` with a true instant, place, gender, and true facts computed from the PRODUCTION providers available in core (`baziFacts` pillars/时辰/起运, the lunar provider for 农历 and 生肖, `zonedTimestamp`/`Intl` for weekday and clock, `astronomy-engine` `SearchRiseSet` for dark/light, the default ephemeris backend for the Moon sign); ASC and MC are NOT here (core has no houses backend; E5b adds them from K3, whose kernel is checked against Swiss in K3's server test); forced coverage: Kuala Lumpur around 1982-01-01, Shanghai summer 1988, a 70 N birth, a pre-1970 birth; `degrade(person, keep, order)` giving an `AnswersMap` from a subset of facts in a given order (use `permute`, never an export named `shuffle`), `falseFact(person)` (a fact deliberately wrong), and `goldenPack()` (a small `QuestionPack` built in code from the section 4.7 shapes, covering the 12 hard kinds). Tests: determinism (same seed, same people); every fact equals its provider; the forced cases are present. Accept: `corepack pnpm guard` green. Commit: `test(core): MRE golden synthetic people (MRE.1 E5a)`.

### Wave W2

- **S4** Compute setting. *sonnet.* Needs S1 (it replaces S1's stub of `capabilities.ts`). Owns `config.ts` compute group, `domain/settings.ts` `compute`, `rectify/capabilities.ts`, a helper `computeAvailable(app, userId): { available; operator_enabled; person_enabled; reason }` in `rectify/capabilities.ts`, and one appended section of `docs/DEPLOY.md` naming the five variables. Tests: config parsing with `loadConfig`'s `check` (defaults, bad values reported in the same problem list), settings round trip (PUT keeps it, an old document without it parses), capabilities for operator on/off x person on/off, logged-out is 401. Accept: section 8 exactly; the env names read from `COMPUTE_ENV`. Commit: `feat(server): MRE compute setting and capabilities (MRE.2b S4)`.
- **K1** Civil time. *sonnet.* Needs K0. Owns `rectify/civil/`. Deliver the section 3 `civil/` signatures: `buildTzSegments` (the ONLY place in `rectify/` that may touch `Intl`; seconds precision where Intl gives it; else minute rounding as a `shortcut:` comment, as `time.ts` does), `variantSegments`, `utcToLocal`, `localToUtc` (0, 1 or 2 instants), `clockIntervals`, `weekdayIntervals`, `tzSetHash`. Tests: differential against `zonedTimestamp`/`tzOffsetMinutes` across the folds and gaps of Kuala Lumpur 1981/82 and Shanghai 1986-91 and a pre-1900 date (`Asia/Shanghai` 1895 gives +08:05:43), a DST fold and gap in a western zone, `lmt` = longitude x 240 s, `manual_offset`, `place: null` gives one UTC+8 segment; property tests (seeded) that `localToUtc(utcToLocal(t))` contains `t`. Accept: Node differential tests pass; no `node:` import. Commit: `feat(core): MRE kernels - civil time (MRE.0 K1)`.
- **K2a** Pillar segmenter. *sonnet.* Needs K0. Owns `rectify/pillars/`. Deliver: `pillarSegments`, `pillarIntervals`, `hourBranchIntervals`, `zodiacIntervals`: the segments of one walk on the instant axis for a given offset segment list and school (子时 both conventions, 真太阳时 with `trueSolarShiftSeconds` semantics, year divide), without calling `baziFacts` per sample (about 5 µs per sample budget). Tests: **the differential test**: for 5,000 seeded instants spread over 1900-2030 and several places, the segment containing the instant gives the same four pillars as `baziFacts`; every segment boundary instant and the second before it are checked; 子时 and 真太阳时 on/off; the plan 3.3 recurrence table reproduced (median civil days per pillar combination, within the stated figures; a 节 inside a day may add a few). Accept: zero mismatches; timing note in the status file. Commit: `feat(core): MRE pillar segmenter (MRE.0 K2a)`.
- **K2b** Calendar helpers. *sonnet.* Needs K0. Owns `rectify/calendar/`. Deliver: `lunarDateIntervals` (a 农历 month/day, optional year and leap flag, to civil intervals) and `yunAgeIntervals` (a printed 起运 age to intervals around each 节, both `sect` methods of `lunar-typescript`, margin in 起运 days). Tests: `lunarDateIntervals` against `Lunar`/`Solar` conversions for 2,000 seeded dates incl. leap months; `yunAgeIntervals` against `baziFacts` 起运 for 500 seeded births (build the test's segments from the month-pillar changes of `lunar-typescript`; the K2a segmenter is not available yet), both genders, both sects; the 1 day of 起运 = about 11.8 minutes arithmetic of plan 3.2. Commit: `feat(core): MRE calendar and 起运 helpers (MRE.0 K2b)`.
- **K3** Angle kernel. *sonnet.* Needs K0. Owns `rectify/angles/`, `apps/server/src/rectify/angles-swiss.test.ts`. Deliver: GMST via `astronomy-engine` `SiderealTime`, ASC/MC closed forms, `signIntervals` (root-finding, bisect to 500 ms), `moonSignIntervals`. Tests: ASC/MC against the Swiss `houses()` (agreement 0.01 degree) on 2,000 seeded (instant, lat, lon), polar cases marked undefined and the differential test says where they agree; sign intervals checked by sampling inside and outside; Moon sign edges against `EphemerisBackend.body`. The Swiss backend is server-only: that test lives in `angles-swiss.test.ts` and uses `createSwissBackend` as `learn/interpolate-budget.test.ts` does (`bundledEphemerisDir()`). Commit: `feat(core): MRE angle kernel (MRE.0 K3)`.
- **D1** Case repository and CRUD. *sonnet.* Needs S1, S2. Owns `rectify/store.ts`, `cases.ts`. Deliver: `ownCase`, `caseView`/`caseSummary` (exported for D2 and A2), `staleOf` (engine version, and the pack when `currentPackHash` is non-null and differs from the recorded one), `validateAnswers(patch, pack)` (value kind per `PREDICATE_VALUE_KINDS`, option in `options`; applied when `loadQuestionPack` gives a pack, an unknown question is kept), `writeRevision` and `ensureUpgradeRevision` (section 6.1), list (cursor on `updated_ms, id`), create, get, patch (section 6.1, incl. `RANGE_OUT_OF_SPAN`), answer merge with five-deep history and undo, `answer_count`, size caps, audit. Tests: save to reload identical; edit answer 3 then undo gives the first state; history stops at five; another user's case is 404 on every route of cases.ts (a second user inserted directly); no title/answer in logs (capture the logger); `entity_id` of another user is `REFERENCE_INVALID`; a range outside 1900-2030 is refused; the first PATCH after an engine or pack hash change writes one `upgrade` revision and updates the recorded version; a GET never writes. Accept: `check` green for server. ADR-0103. Commit: `feat(server): MRE cases - repository, autosave, undo (MRE.2 D1)`.
- **P2** Default pack and authors' guide. *sonnet.* Needs P1. Owns `packages/packs/methods/rectification-default/**`, `packages/packs/rectification.test.ts`, `docs/RECTIFICATION-PACKS.md`. Deliver: `method.yaml` (id `rectification-default`, `publisher: builtin`, MIT/CC0 note as other built-ins, `input_kind: questionnaire`), `questions.yaml` (documents, date, time_of_day, place, chart_facts, circumstances: only what the 12 hard kinds can do; en and zh-CN hand-written and complete; zh-TW converted from zh-CN once with the OpenCC `s2twp` converter the catalog generator uses, committed as data and noted in `source` as machine converted and unreviewed), `schools.yaml` (common, late-zi-same-day, lichun year, true solar; margins), no `techniques.yaml`, no personality or event question. The wording follows P2 (section 11.2): "why asked" is arithmetic only. Tests (core only, as `packs.test.ts` does): `readPackDir` + `validatePack` with zero findings, `rectifyDataIssues` with zero warnings, `buildQuestionPack` returns a pack, every question's value kind is accepted by its predicate (`PREDICATE_VALUE_KINDS`), every locale present, P2 lint (`guides/p2.ts` word lists) clean in en and zh-CN, `method.yaml` valid against `schemas/method.v1.json`. Installation at boot is E6's test (built-ins install by directory scan). `build.mjs` already copies `methods`. Commit: `feat(packs): built-in rectification question pack (MRE.4 P2)`.

### Wave W3

- **E1** Predicates. *sonnet.* Needs K0, K1, K2a, K2b, K3. Owns `rectify/predicates/`. Deliver: `evaluateHard` for the 12 kinds using the kernels (a stated precision widens a time or date answer by half its width on each side; the pack/school margin widens a `think_so` answer by `MARGIN_UNITS[kind]`; `DEFAULT_MARGINS` for kinds the pack leaves out), `resolveMargin`, `acceptsValue` (value kind and option sets), `predicateRequires` (= `PREDICATE_REQUIRES`). Tests: per kind, sample instants inside and outside the intervals recomputed from the production providers (`baziFacts`, `zonedTimestamp`, `SearchRiseSet`, the default ephemeris backend); margins widen and `guess` returns null; a value kind the predicate does not take is refused; the type test that a `SoftEvaluation` cannot reach `PruneInput` stays green. Commit: `feat(core): MRE hard predicates (MRE.1 E1)`.
- **D2** Trash, versions, summary. *sonnet.* Needs D1. Owns `case-trash.ts`, `revisions.ts`, `summary.ts`. Deliver: soft delete/restore/purge (tombstone `record_type: 'rectification_case'` + audit with counts), revisions list/save/get/restore (calling D1's `writeRevision`; restore writes `before_restore`), summary put with stale checks. Tests: purge removes revisions and leaves a tombstone and requires the case in the trash first; restore of a revision then undo; `max_revisions_per_case` drops the oldest `leave` first; a summary from another engine version is refused; every route of the three files is 404 for another user. Commit: `feat(server): MRE case trash, versions and summary (MRE.2 D2)`.
- **D3** Mirror and backup. *sonnet.* Needs D1. Owns `rectify/mirror.ts`, additive hunks of `mirror/export.ts` and `mirror/import.ts`. Deliver: section 4.8 (writer and importer; import order after entities; unknown `entity_id` becomes null with a report line; a file failing Zod is refused naming the file). Tests: mirror round trip (export, wipe, import: canonical JSON of answers (history included), settings, selection and the saved versions are equal; the derive-level check `deriveInputHash` equal is E6's), report for a missing entity, a case file that fails Zod is refused by name, **a backup restored in a fresh data dir contains both tables**, no personal data in the audit details. ADR-0104. Commit: `feat(server): MRE cases in the mirror and backup test (MRE.2 D3)`.
- **D4** Person purge detaches cases. *sonnet.* Needs D1. Owns `rectify/purge.ts`, additive hunks of `entities/purge.ts` and `api/views/entities.ts` (`cases_detached`, optional), the web purge-dialog preview row and its two strings. Deliver: section 6.4. Tests: preview counts equal purge counts; `entity_id` becomes null; with `scrub.names_in_text` on, `title`, `notes` AND every event answer `note` (answers JSON) go through `textScrubber`, with it off they are untouched; an older client without the field is unchanged; the audit holds counts only. Commit: `feat(server): MRE person purge detaches cases (MRE.2 D4)`.
- **E6** Engine reads packs. *sonnet.* Needs P1, P2, D1. Owns `rectify/pack-choice.ts`, `rectify/pack.ts`. Deliver: `activePackRef`, `loadQuestionPack(app, ref)` (cached by ref+hash, built with `buildQuestionPack` from the installed pack's `loaded.data`) and `currentPackHash` (all replace S1's stubs, which D1 already imports), `GET /api/rectify/pack`, the `stale: ['pack']` rule. `PUT /api/settings` needs no change (`checkActiveMethodPacks` is generic). Tests: the built-in `rectification-default` is installed at boot and is the default; two packs coexist and the person's choice changes the questions, not the engine; a pack update makes old cases stale; the recorded pack is served by `?ref=`; the whole `Question` list of the served pack equals the file's; a PATCH with an answer of a kind the question's predicate does not take is `VALIDATION_FAILED` (D1's `validateAnswers` now sees a pack). Commit: `feat(server): MRE active pack and pack route (MRE.4 E6)`.
- **B1** Browser spike. *sonnet.* Needs K0-K3. Owns `e2e/harness/mre-parity/**` (except `derive/`), `e2e/tests/mre-parity.spec.ts`, the firefox project in `playwright.config.ts`, `docs/handoffs/mre-spike-status.md`. Deliver: esbuild (`platform=browser`, esm, minified; add `esbuild` as a devDependency of `@seshatlas/e2e` with the version of `apps/server`) bundles of the kernels, `lunar-typescript`, `astronomy-engine` and (lazy) `iztro` into a module worker; a seeded battery (500 cases per kernel, `mulberry32` imported by relative path from `packages/core/src/rectify/testing/prng.ts`, as the harness bundles core sources by path anyway) run in Node (golden JSON) and in Chromium, WebKit (`E2E_WEBKIT=1`), and Firefox if installable (`corepack pnpm --filter @seshatlas/e2e exec playwright install firefox`; report "not run" if it fails); whole-second boundaries exact, root-found within 1000 ms; bundle sizes raw and gzip per chunk; the benchmark prototype timing each unit cost in each engine and under CDP CPU throttling 4x in Chromium; a finding if a library fails in an engine. Accept: parity passes in every available engine or the failures are listed with the kernel and case; the sizes are reported against the first-load target of SPEC 14.6 (2 s on a mid-range phone). Commit: `test(e2e): MRE kernel parity across browsers, bundle sizes, benchmark (MRE.0 B1)`.
- **R3** Estimator. *sonnet.* Needs K0-K3, E2a. Owns `rectify/estimate/`. Deliver section 7.3: `countUnits` (uses `variantsOf`, `effectiveRange`), `runBenchmark` (times the real pillar, sun, angle kernels and one `iztro` chart; `now` injected; `soft_unit_us` = `SOFT_UNIT_FACTOR` x `angle_solve_us` as a documented `shortcut:` until Z3 measures the real soft work), `estimate`, `levelOf`. Tests: its acceptance bars on 20 reference cases (a fixed table of settings, not random); monotonicity in range and variants; thresholds fire exactly at the constants; `now` is injected (no clock read). Commit: `feat(core): MRE estimate and benchmark (MRE.2b R3)`.
- **A2** Adopt server. *sonnet.* Needs A1, D1. Owns `rectify/adopt.ts` and the additive hunk of `entities/birth.ts` (`storedBirth` copies `reliability`) with its test. Deliver: `adopt`: the entity's birth is written through `patchEntity(app, row, { birth })` with `datetime` = `birth_time`, `time_known: approximate`, `reliability: C`, `source` from `adoptSource`, `tz` and `location` only if ticked (with no previous birth and `write_tz` off, `tz` is the owner's `settings.tz`, and the dialog says so), then `clearChartCache()` and `ensureEntitySnapshots(app, userId, row)` exactly as the route does; `case.status = adopted`; a revision `adopt` (D1's `writeRevision`) holding `previous_birth`. Refusals: `birth_time` outside the window, an `exact`/AA/A current birth without `confirm_replace` = `shortId(entity.id)` (`isDocumentedBirth`). `adopt/undo` restores `previous_birth` from the newest `adopt` revision and the case goes back to `open`. Tests: never overwrites a documented value without the confirm; restore round trip; the person's chart cache is refreshed; `reliability` survives `storedBirth` and a second `patchEntity` of the same birth; audit has counts only; a case with no entity is `NO_ENTITY`. ADR-0108. Commit: `feat(server): MRE adopt with provenance and restore (MRE.5 A2)`.
- **U0a** Web case store and shared pieces. *sonnet.* Needs S1, S3, D1. Owns `lib/rectify/case/`, `lib/rectify/shared/` (`Meter` with a screen-reader summary, `SavedStatus`, `CaveatNote`), area `rectify` keys for these and for `rectify.compute.*` (the switch, the operator lock, the honest privacy note: U8 only uses them), `help.app.rectify-*` terms. Deliver: the case store (load, per-answer patch with a debounced autosave and a quiet "Saved" region, undo, ignore/unignore, settings patch, revision on leave, failure message that keeps the typed value). Tests: store unit tests with a fake client (autosave debounce, last write wins in order, failure keeps the draft, undo); component tests; axe on the shared pieces. Commit: `feat(web): MRE case store and shared pieces (MRE.3 U0a)`.

### Wave W4

- **E3** Next question. *sonnet.* Needs E1, E2a. Owns `rectify/questions/`. Deliver: `selectNext`, `settleList`, `appliesNow`, and `planQuestions` (both lists in one pass; what E2b calls, section 3) with `informationGain`. Gain over the hard-pruned set with the uniform measure over feasible milliseconds: for each question the partition is its options (`choice`/`branches` options; fixed partitions per kind otherwise: `pillar_equals` the 60 pairs of that pillar, `hour_branch_in` the 12 branches, `weekday` 7, `lunar_date` 12 months, `zodiac_animal` 12, `yun_age` 11 year-bins, `moon_sign`/`asc_sign`/`mc_sign` 12 signs, `clock_between` 24 hours; `date_between` is a bounding question, ranked first while there is no effective range); `F_o` = `F` intersect `evaluateHard(option)`; overlapping options are normalised (`p_o = |F_o| / sum |F_o|`); `gain = log2|F| - sum p_o log2|F_o|`; `effective_gain = reliability x gain`; `rank = effective_gain / effort`; ties by pack order then id; hidden when `applies_when` fails, when the best gain is under `GAIN_EPSILON_BITS`, or when its `requires` are outside `input.capabilities`; documents (category `documents`) go only to `settleList`; soft questions only when no hard question clears epsilon. Tests: hand-computed gain for a two-option partition and for the 12-branch case; deterministic order; a question whose `applies_when` fails is hidden; documents never in `next_questions`; a question needing a missing capability is not proposed. Commit: `feat(core): MRE question selection by information gain (MRE.1 E3)`.
- **SO1** Techniques schema and built-in table. *sonnet.* Needs P1, P2. Owns `rectify/soft/index.ts`, `soft/techniques/`, empty stub barrels (`export {};`) in `soft/western/`, `soft/ziwei/`, `soft/bazi/`, `soft/support/`, `packages/packs/methods/rectification-soft/**`, `packages/packs/rectification-soft.test.ts`, ADR-0110. Deliver: the loader for `techniques.yaml`, the scoring types, and a **complete second pack** `rectification-soft` (the engine takes ONE pack, so it carries a copy of the default questions + the event questions + `techniques.yaml` + `schools.yaml`; the person chooses it in Settings to get soft techniques; nothing is on until the case's `soft.enabled` is ticked). Each rule has a `source` naming a text the agent knows by title (and chapter where known); the status file lists every row as "named from memory, not checked" for the owner (section 12.4). The P2 line (`rule of pack X, source Y; techniques not validated` in the UI). Tests: invalid fixtures; the non-event questions of `rectification-soft` equal the default's (so the copy cannot drift); the sentence check of X1 becomes strict. Commit: `feat(core): MRE technique tables and the soft pack (MRE.6 SO1)`.
- **X1** Boundary tests. *haiku.* Needs S1, S3, P2. Owns `rectify/boundary.test.ts`. Deliver the P-rule tests of section 11 as executable checks: no `node:` or `@seshatlas/core/node` import under `rectify/`; no `Date.now`/`new Date()`/`performance.now` outside the injected-clock sites listed in the test (`estimate/` takes `now`); no `Intl` outside `civil/`; no `crypto`/`random` words; the MCP tool list and `mcpRoutes` contain nothing named rectify/case; no route of `routes-rectify.ts` accepts a bearer token (all `auth: 'session'`); P2: a deny-list test over the `rectify*` catalog areas and the built-in packs for sentences that pair an event or house word with a meaning verb, using the `guides/p2.ts` lint (skipped for areas that do not exist yet; strict once they do; Z4 re-runs it). Commit: `test(core): MRE boundary rules - isomorphic, P1, P2, P10 (MRE.1 X1)`.
- **T0** e2e harness. *haiku.* Needs D1, S1. Owns `e2e/harness/mre.ts`. Deliver: helpers on the pattern of `m85.ts`: start the server with `env` overrides (`SESHATLAS_COMPUTE_SERVER_ENABLED`), install the `m85-clock.ts` clock rule, create a case through the API with given answers/settings/places, fixed golden answer sets (plain literals, no generator), a way to read a case back. Accept: `tsc` on `e2e` green; used by one smoke spec of its own that creates and reads a case. Commit: `test(e2e): MRE harness (MRE.3 T0)`.
- **U1** Start (`/rectify`). *sonnet.* Needs U0a, S3. Owns `routes/rectify/+page.svelte`, `lib/rectify/start/`, area `rectifyStart`. One honest paragraph (plan 3.1 and 3.2 in plain words), the case list (title, summary, stale mark, trash view), New case (optional person link). Commit `feat(web): MRE start screen (MRE.3 U1)`.
- **U2** Set-up. *sonnet.* Needs U0a, S3, E6. Owns `routes/rectify/[id]/setup/+page.svelte`, `lib/rectify/setup/`, area `rectifySetup`. Range (solar or 农历, via `GET /api/birth/lunar-to-solar`; 20-year default; warnings at 20 and 60; a range outside 1900-2030 cannot be typed), up to 5 places (name, lat, lon, tz picker), gender, civil-time variants, schools (from the pack presets), runner order, `SoftToggle` (S3's stub, SO6 fills it). Commit `feat(web): MRE set-up screen (MRE.3 U2)`.
- **U7** Adopt dialog and provenance. *sonnet.* Needs U0a, A2. Owns `lib/rectify/adopt/`, area `rectifyAdopt`, additive edits in `lib/entities/` (person page provenance; `BirthDataField.svelte` keeps `reliability` and `source` on a round trip and shows `reliability` read-only). The dialog states exactly what will be written (including which tz); time picker inside the window (default middle, labelled "a time inside the window, not a measured time"); tz/location ticks; typed confirm; result with Restore. Tests: component tests; editing another birth field after an Adopt leaves `reliability: C` in the PATCH body; axe. Commit `feat(web): MRE adopt dialog and provenance on the person page (MRE.5 U7)`.
- **U8** Settings. *haiku.* Needs U0a, S4. Owns `lib/rectify/settings/` (`ComputeSection`), one mount line in the settings page. The switch, the operator lock shown when `available` is false because of the operator, the honest privacy note (strings from U0a's `rectify.compute.*`), a line pointing to the existing Method packs list for choosing the rectification pack. Commit `feat(web): MRE compute switch in Settings (MRE.2b U8)`.

### Wave W5

- **E2b** Derive. *sonnet.* Needs E1, E2a, E3, E4. Owns the rest of `rectify/engine/` (not `golden.test.ts`) and its barrel; creates `engine/soft-stage.ts` as a stub (`runSoftStage` returns the windows unchanged) that SO5 replaces whole; ADR-0106. Deliver `derive`: validate with `DeriveInput.parse` (`INPUT_INVALID`); per variant build the search space from `effectiveRange`; tz segments from `input.tz` through `variantSegments`; evaluate the active hard answers with `evaluateHard` in key order (chunked so `checkpoint()` runs at least every 100 ms; progress per phase, a phase a case does not need is skipped); intersect; audit rows (`before`/`after` `Measure` per answer; `pruned`, `inert` with reason `guess`/`no_place`, `ignored`, `unavailable` with `requires`); windows = maximal intervals over which the SET of fitting variants is constant (sorted variants, equal neighbours merged; `id` = `<start>-<end>`; at most `max_listed_windows` listed, the rest counted in `windows_total`); `local` clocks via `utcToLocal` per (civil, place); `measure_before` (the space given) and `measure_after`; conflicts through `findConflicts` when nothing is left (the callback re-intersects the answers it is given, and with `widen` also tries the other civil rules or every school preset); `next_questions` and `settle` through E3's `planQuestions` (one pass, a checkpoint after each probe); `low_input` per the table below; `charts: {made: 0, skipped: 0}` in the hard stage; `input_hash` = `deriveInputHash(input)`; `capabilities_used`; `unavailable` with `no_runner_provides`; the soft stage calls `runSoftStage`. **Low input** (no effective range => no windows, no error): no answers of any kind but place/gender => `nothing`; only `hour_branch_in`/`clock_between`/`sun_state` => `time_axis_only` (`axes.time_of_day_minutes` from `hour_branch_in`/`clock_between`); only `weekday`/`lunar_date`/`moon_sign` => `date_axis_only`; anything else (a pillar, 生肖, 起运, ASC/MC, or a mix) => `no_range`; with an effective range => `ok`. `bounding_questions` = the pack's `date_between` questions, lowest effort first (at most 5); `offer_whole_span` true unless `ok`; `missing` has `range` when there is no effective range and `place` when an active answer needs a place and none is set. Tests: the plan 6.2 table (nothing, year only, 时辰 only, pillar only, place only) never errors and never blocks; skipped/unknown/declined/cleared answers give a result byte-identical to each other; the same answers in any key order give byte-identical output (`canonicalJson`); progress and checkpoints fire; a pre-aborted hook yields `CANCELLED`; a range outside the span is `INPUT_INVALID`; a window's `variants` lists every variant that fits it; a case with no place and a printed 八字 plus a range derives with UTC+8 clocks. Commit: `feat(core): MRE derive and low-input behaviour (MRE.1 E2b)`.
- **SO2** Western techniques. *sonnet.* Needs SO1, K3. Owns `soft/western/`. Transits to ASC/MC, secondary progressions, solar arc, using `ephemeris.astronomy` (browser capable) or `ephemeris.swiss` (declared per technique, `accepts` with budget) through `getEphemerisBackend()`. Closed forms through K3. Tests: hand-built event/window cases with a known answer; the same call on `astronomy-engine` stays within the stated error budget. Commit `feat(core): MRE western soft techniques (MRE.6 SO2)`.
- **SO3** 紫微 technique. *sonnet.* Needs SO1. Owns `soft/ziwei/`: 流年 四化 palace hits per 时辰 using `ziweiFacts` on survivors only, cached by (date, 时辰, gender, school, pack hash), capped by `max_charts` and reporting `charts.skipped`. Commit `feat(core): MRE ziwei soft technique (MRE.6 SO3)`.
- **SO4** 八字 technique. *sonnet.* Needs SO1. Owns `soft/bazi/`: 大运 and 流年 relations from `baziFacts`. Commit `feat(core): MRE bazi soft technique (MRE.6 SO4)`.

### Wave W6

- **E5b** Property tests. *sonnet.* Needs E2b, E3, E4, E5a, K3. Owns `rectify/engine/golden.test.ts`. Deliver the section-11 properties on `goldenPeople` and `goldenPack()` (ASC and MC facts are added here from K3's `ascMc`): the truth stays inside the windows for true degraded subsets (every subset size, several orders); adding a true fact never grows the feasible measure; any order gives byte-identical output; `selectNext` is deterministic; a `falseFact` makes `conflicts` name it and ignoring it restores the truth; the low-input table; the forced cases (KL 1982, Shanghai 1988, 70 N, pre-1970) each get a run. Commit: `test(core): MRE golden-case properties of the hard-fact engine (MRE.1 E5b)`.
- **R2a** Server worker and jobs. *sonnet.* Needs S4, R3, R4, E2a, E2b. Owns `rectify/worker.ts`, `runner.ts`, `jobs.ts`, `estimate.ts`, `tz.ts`, `scripts/build.mjs` (third entry `rectify-worker`), `scripts/docker-mre-smoke.mjs` (on the pattern of `docker-guide-smoke.mjs`), ADR-0107. Deliver section 7.5 server half without the HTTP handlers: the `worker_threads` worker (`resourceLimits: { maxOldGenerationSizeMb: 512 }`, `ready`/`progress`/`heartbeat`/`result`/`error` per `WorkerEvent`), `runner.ts` (start, cancel by `terminate()`, time budget `max_job_seconds`), `jobs.ts` (in-memory registry, finished jobs kept 10 minutes, the server benchmark once per process, on first use, and cached), `estimate.ts` (the server's `Estimate`), `tz.ts` (`TzSet` for a case's places from `buildTzSegments`, `data_version` from `process.versions`). The server builds the input with `buildDeriveInput`. Tests: parity with the in-process `derive` on E5a cases; cancel terminates and frees the slot; the time budget; memory limit maps to `MEMORY`; **the worker runs under vitest, under `tsx src/main.ts` (a spawn test) and in the Docker image (`docker build` per `deploy/`, `docker-mre-smoke.mjs`)**. Commit: `feat(server): MRE server worker, jobs and estimate (MRE.2b R2a)`.
- **R1** Browser runner. *sonnet.* Needs B1, E2a, E2b, R3, R4. Owns `lib/rectify/runner/` (`derive.worker.ts`, `browser-runner.ts`, `tz-source.ts`). Deliver section 7.5 browser half: the module worker (lazy libraries inside it), the client (start, progress, cancel by `terminate()`, heartbeat watchdog of `RUNNER_TIMING.silence_ms`), `tz-source.ts` (server segments per place with the offline fallback and the "civil-time data differs" flag), the on-device benchmark once per session (`performance.now` injected into `runBenchmark`). The web chunk of the worker is separate: the entry chunk of the app does not grow (compare the built `_app/immutable` sizes before and after; report them). Tests: a worker-shim unit test of the state machine (ready, progress, silence 10 s -> `WORKER_LOST`, cancel -> `terminate`, a late result after cancel is ignored); the real-browser check is B1/B2 plus T1b. Commit: `feat(web): MRE browser worker runner (MRE.2b R1)`.
- **B2** Derive parity in real browsers. *sonnet.* Needs B1, E2b, E5a, P2. Owns `e2e/harness/mre-parity/derive/**`, `e2e/tests/mre-derive-parity.spec.ts`. Deliver: the B1 bundler applied to `derive` and `buildDeriveInput`; 30 golden people (E5a, imported by relative path) through the REAL `rectification-default` pack (read with `readPackDir`, built with `buildQuestionPack`), each degraded to two answer sets, run in Node and in every available engine (Chromium, WebKit with `E2E_WEBKIT=1`, Firefox if installed): the window ids equal for whole-second kinds and within 1000 ms for root-found edges, `input_hash` equal, and the truth inside the windows; the same battery gives the SPEC acceptance sentence "the browser and server runners give identical candidate sets" (the server runner is the in-process `derive`, R2a proves the worker thread equals it). A skipped engine is printed as "not run", never as passed. Commit: `test(e2e): MRE derive parity across browsers (MRE.2b B2)`.
- **SO5** Support, control, hold-out. *sonnet.* Needs E2b, SO2, SO3, SO4. Owns `soft/support/` and replaces `engine/soft-stage.ts` whole (the only engine file it touches). Per window `{held, tried}`, the same counts for windows shifted every 20 minutes either side (the control), the hold-out guard (drop two events, did the ranking hold), `support` filled, **no soft rule reaches the prune path** (type-level and a test that the windows' time ranges are identical with soft on and off). Per-technique runner parity (`browser-worker` vs `server` for every technique both provide). Commit `feat(core): MRE soft support, shifted-window control, hold-out (MRE.6 SO5)`.

### Wave W7

- **R2b** Derive routes and quotas. *sonnet.* Needs R2a, S4, E6, D1. Owns `rectify/derive.ts` (replaces S1's stub). Deliver the routes of section 6 for estimate, derive (`inline` under `ESTIMATE_THRESHOLDS.server_inline_ms`, else a job), job get, cancel, tz-segments; `computeAvailable` first (`COMPUTE_DISABLED` with the finding code `OPERATOR_DISABLED` or `PERSON_DISABLED`), then quotas (global `max_concurrent`, per-user `concurrent`, `jobs_per_day` from `audit_events` by the wall-time prefix of `created_at`; `COMPUTE_BUSY` with `Retry-After` via `rateLimited`), then the estimate gate (`COMPUTE_TOO_LARGE`); a soft-stage request carries only `windows` and `technique_ids`, validated and bounded; audit `rectify.derive` with counts; the summary cache is written by the server after a server derive. Tests: `COMPUTE_DISABLED` for operator-off and person-off; `COMPUTE_TOO_LARGE`; `COMPUTE_BUSY` with `Retry-After`; per-user and daily quota; a job of another user is 404; no title/answer/place/tz in logs (capture the logger); `tz-segments` bounds (2000 segments, in-span range). Commit: `feat(server): MRE derive routes, quotas, estimate route (MRE.2b R2b)`.
- **U0b** Web run store and shell. *sonnet.* Needs U0a, R1, R3, R4, E2a, E6. Owns `routes/rectify/[id]/+layout.svelte`, `[id]/+page.svelte`, `lib/rectify/run/run.svelte.ts`, `lib/rectify/shared/EstimateBox.svelte`, the tab/run keys of area `rectify`, ADR-0109. Deliver: the layout (tabs Set-up, Questions, Candidates, Review; mounts S3's `RunPanel` stub, `SavedStatus`, `CaveatNote`); `[id]/+page.svelte` resumes the last screen of this case (a per-viewer convenience in `localStorage`, every access in try/catch, default Questions if the case has an answer else Set-up); the run store: loads the pack (`GET pack?ref=`), resolves tz (R1), builds the input with `buildDeriveInput`, plans with `requiredCapabilities` + `planDerive`, estimates (browser: `countUnits` + benchmark + `estimate`; server: `GET estimate`), the three levels, auto-run under `ESTIMATE_THRESHOLDS.auto_ms` (debounced), progress, cancel, lost worker, the summary write-back (`PUT summary`), stale handling, offline/disabled states; a failed derive leaves the answers editable and says why. Tests: store unit tests with a fake client and fake runner (level from the estimate, auto-run only at `auto`, cancel keeps the previous result, stale case prompts a rerun, `COMPUTE_DISABLED` falls back to the browser runner, a derive failure keeps answers editable); axe on the layout. Commit: `feat(web): MRE run store and shell (MRE.3 U0b)`.
- **SO6** Soft UI. *sonnet.* Needs SO5, U0a. Owns `lib/rectify/soft/` (replaces S3's `SoftPanel` and `SoftToggle` stubs whole), area `rectifySoft`. The always-present caveat, support shown as counts, the control and the hold-out result, "rule of pack X, source Y; techniques not validated", technique availability with its plain reason, the "too many windows to chart: answer more first" message from `charts.skipped`, the toggle that is disabled with a plain reason when the active pack has no techniques (and names the soft pack to choose). Commit `feat(web): MRE soft evidence panel (MRE.6 SO6)`.
- **C1** Compare with charts. *sonnet.* Needs S3 (and the M7/M8.5 code that exists). Owns `lib/rectify/compare/` (replaces S3's `ChartCompare` stub whole), ADR-0111. Two or three windows side by side: pillars, 紫微 palace summary, ASC/MC at the window ends, drawn with the M7 scenes (`SceneFigure`, `ChartWheel`) from the existing chart routes/providers on the middle of each window as an `approximate` birth; a link to the Learn section for a term (`/learn` exists). Charts only the compared windows. Tests: DOM snapshot of the compare view; link present. Commit `feat(web): MRE compare with chart pictures (MRE.7 C1)`.

### Wave W8

All screens: keyboard complete, WCAG 2.2 AA, 390 px, no colour-only meaning, en/zh-CN/zh-TW, component tests beside the code, `axe` in each state in a component or e2e test, **no sentence saying what anything means (P2)**. A screen shows, for every number, where it came from.

- **U3** Run panel. *sonnet.* Needs U0b. Owns `lib/rectify/run/` components (`RunPanel` replaces S3's stub whole, `EstimateWarning`, `RunProgress`, `UnavailableList`), area `rectifyRun`. The warning (where it runs, battery warning, cancelling loses nothing), the three levels, the strong confirm with narrowing offers and the server option, `RunProgress` with remaining time and Cancel, `UnavailableList` with the plain reasons from `planDerive` (preferred over the engine's generic one), the lost-worker message, the "civil-time data differs" note, the whole-span offer for `no_range` (sets `settings.range` to the span through the case store). Commit `feat(web): MRE run panel - warning, estimate, progress, cancel (MRE.3 U3)`.
- **U4** Questions. *sonnet.* Needs U0b. Owns `routes/rectify/[id]/questions/+page.svelte`, `lib/rectify/questions/`, area `rectifyQuestions`. One question at a time by gain, "why asked" always visible (via Hint/toggletip where a term needs help), Skip / I don't know / Prefer not to say, the documents group ("what would settle it"), the meter, the low-input guidance (what is missing and which answer would bound the search). Commit `feat(web): MRE questions screen (MRE.3 U4)`.
- **U5** Candidates. *sonnet.* Needs U0b, U7. Owns `routes/rectify/[id]/candidates/+page.svelte`, `lib/rectify/candidates/`, area `rectifyCandidates`. Windows list (date, local clock range per civil variant, school variants, answers that pruned), headline "N windows; narrowest X, widest Y", conflicts with "ignore this answer", "what would settle it", select (writes `selection`), an "Adopt this window" button that opens U7's `AdoptDialog`, unavailable techniques, a tables-only compare, and the mounts of S3's `SoftPanel` and `ChartCompare` stubs (SO6 and C1 already replaced them). Commit `feat(web): MRE candidates screen (MRE.3 U5)`.
- **U6** Review. *sonnet.* Needs U0b. Owns `routes/rectify/[id]/review/+page.svelte`, `lib/rectify/review/`, area `rectifyReview`. Answers by category with edit, clear, skip, ignore, undo; the live diff "feasible time X to Y, windows N to M" (only when the estimate level is `auto`, else a button); the audit column (pruned / ranked / inert, with the reason code worded, and the runner and `capabilities_used` that ran). Commit `feat(web): MRE review screen (MRE.3 U6)`.

### Wave W9

- **T1** e2e flow. *sonnet.* Needs U1-U8, U0b, SO6, C1, T0. Owns `mre-flow`, `mre-review`, `mre-resume` specs: create a case, answer through the UI from nothing (the bounding questions appear and a range is entered), windows shrink, edit an answer and the diff updates, a deliberately wrong answer shows the conflict and "ignore" restores the windows, reload resumes the same screen, a failed derive leaves the answers editable. Chromium, WebKit when `E2E_WEBKIT=1`. Commit `test(e2e): MRE flow, review, resume (MRE.3 T1)`.
- **T1b** e2e runners. *sonnet.* Needs U3, R1, R2b, T0. Owns `mre-runners.spec.ts`: the warning and estimate before a run, cancel works and the previous result stays, `SESHATLAS_COMPUTE_SERVER_ENABLED=false` hides the server runner and a browser-capable case still derives, a worker killed mid-run shows the lost message, the same case run browser-first and server-first gives the same window ids (exact for whole-second boundaries, 1000 ms for root-found edges). Commit `test(e2e): MRE runners (MRE.2b T1b)`.
- **T2** e2e adopt, privacy, a11y. *sonnet.* Needs U1-U8, T0. Owns `mre-adopt` (documented value needs the typed confirm; Restore), `mre-privacy` (no case in any export: bundle, clipboard, file, MCP; nothing in the service-worker cache; logs have no data), `mre-a11y` (axe in all states and the five modes of `m85-a11y`: forced colours, 390 px, 200% text, zh-TW dark). Commit `test(e2e): MRE adopt, privacy and accessibility (MRE.3 T2)`.
- **DOC** Docs. *haiku.* Needs every earlier wave. Owns the ADRs not written by briefs, `docs/handoffs/mre-status.md` (the index of the briefs' status files, and the list of the 22 routes the future MU matrix must cover), the Learn/README-free cross links (**not** README.md or SPEC.md), `docs/WORDING-REVIEW.md` append for zh-CN (from the finished catalogs, once), `docs/OPEN-QUESTIONS.md` append for section 12. Commit `docs: MRE status index, wording review and open questions (MRE DOC)`.

### Wave W10: review and hardening

- **Z1** Security and privacy review. *sonnet.* Reads every route and log line: uid scoping on all 22 routes with a second user, no data in logs and audit, CSRF, body bounds, derive input bounds (the server builds the input; a client cannot send one except `windows` and `tz`, both bounded and validated), SW cache, purge preview equals purge, no case in any export, no MCP exposure, the worker cannot be driven to read files. Findings with fixes. ADR-0112. Commit `fix(server): MRE review fixes (MRE Z1)`.
- **Z2** Accessibility sweep. *sonnet.* Repeat the `m85-a11y` method on `/rectify`: matrix of modes by states, keyboard, focus under sticky bar, reflow, targets, live regions of progress and saved status, screen-reader summary of the meter. Fixes. Commit `fix(web): MRE accessibility sweep (MRE Z2)`.
- **Z3** Pilot and numbers. *sonnet.* Runs the full e2e in every available engine, the parity batteries once more, and the estimator bars; measures the real hard-phase time for 20 and 60 years on this machine and the real soft-unit cost (retuning `SOFT_UNIT_FACTOR` in `estimate/` if it is off by more than 2x); writes the numbers (not claims) to `docs/handoffs/mre-z3-status.md`. Owner pilot case instructions. Commit `docs: MRE measured numbers (MRE Z3)`.

### Wave W11

- **Z4** Close. *haiku.* `corepack pnpm check` green, X1's strict mode confirmed, uncommitted leftovers swept per AGENT-RULES, status index current, the list of owner questions (section 12) final. Commit `docs: MRE closing status (MRE Z4)`.

## 11. Cross-cutting rules

1. **P1.** Nothing draws, shuffles, picks or samples. The grid, the clustering and the question order are deterministic. Test code uses `mulberry32` from `rectify/testing/prng.ts` (seeded, `GOLDEN_SEED`; e2e harnesses import it by relative path, because `e2e/` is outside the guard's roots and the rule there is by review); `scripts/check-no-randomness.mjs` stays green (it also flags `.random(`, `crypto` imports and an export named `draw`, `shuffle`, `pick` or `random`: a seeded permutation is called `permute`).
2. **P2.** The app computes and never writes interpretation. No string of the app (catalog areas `rectify*`, the built-in pack's `text`/`why`/`help`, error messages) states what an event, a house, a palace or a 十神 means or implies. Soft rules appear only as `rule of pack X (source Y): held / not held`, the pack name and source filled from pack data, with "techniques not validated". "Why asked" explains arithmetic only ("it cuts the feasible time from about 14 h to about 6 h"). The `guides/p2.ts` word-list lint runs over every string in en, zh-CN, zh-TW (X1). A significator table that has no citable source is not shipped.
3. **P10.** Every write to a case has a human origin (cookie session, CSRF). Adopt needs a confirm step and writes provenance. There is no agent write path: no MCP tool, no bearer-token route, no LLM-assisted answer in v1 (if one is ever added its answers stay `pending`). A case appears in no bundle, composer, clipboard, file export or MCP response (T2 proves it).
4. **Hard vs soft by type.** A hard predicate returns a `HardEvaluation` (intervals); a soft one a `SoftEvaluation` (a count). `PruneInput` accepts hard only; a test with `@ts-expect-error` (in `types.test.ts`) guards it, and SO5 adds the behavioural twin (soft on/off leaves the time ranges identical). `guess` confidence never prunes.
5. **A pack cannot ship code.** The Zod grammar is the whole language: strict objects, closed `kind` unions, numbers with bounds, ids matching fixed patterns, no free regex, no expression, no path, no URL that is fetched. `applies_when` is a closed object. Strings are inert text (control and bidi characters refused).
6. **Logging.** Counts, durations and codes only (6.2). No answers, titles, notes, names, places, tz strings, windows or `input_hash` of a person in a log line or an audit detail. Reviewed in Z1; a test captures the logger in D1, D3, D4, R2b and A2.
7. **Isomorphic core.** `rectify/` imports no `node:` module and nothing from `@seshatlas/core/node`; no wall clock (`now` is injected); `Intl` only in `civil/`; hashing with `@noble/hashes` (sync). The same files run in a Web Worker, a `worker_threads` worker and the web app. Every kernel is differential-tested against the production provider it mirrors, on seeded inputs, in Node; B1 repeats the battery in the browsers.
8. **Determinism.** Same `DeriveInput` gives byte-identical `DeriveResult` JSON: keys in a fixed order, arrays sorted by the rules in this file, ties by pack order then id, no `Map` iteration over unsorted keys.
9. **SQL.** Portable subset (section 5); new data access is `async` and goes through `store.ts`; no `json_each`/`json_extract`; counting JSON contents happens in TypeScript.
10. **Shared tree.** Edit only your paths; the seams of 2.4 are additive and re-read right before editing; biome only on your paths; `i18n:zh-tw` commits only your own area file; the schema lock for `schema.ts`; never `git add -A`.
11. **Amending `types.ts` / `api.ts`.** These are frozen. A brief that needs a change (an added optional field, a new constant, a fix) states it in its status file under "Contract changes needed" with the exact diff; the orchestrator applies it between waves with a haiku brief that edits only those two files and `types.test.ts`, then re-runs `corepack pnpm --filter @seshatlas/core typecheck`. Only additive, optional changes are accepted inside a wave; anything else waits for the wave boundary. Do not work around a type with a cast.
12. **Tests.** Colocated vitest in the owning package; web tests beside components; e2e in `e2e/tests/mre-*.spec.ts` with harness `e2e/harness/mre.ts`; every e2e test installs the clock rule of `m85-clock.ts` if it depends on "now". An e2e run that needs a browser not installed says so and skips that engine visibly.
13. **Commits.** Section 10's scope lines, explicit paths, the author identity of AGENT-RULES, trailer `Co-Authored-By: Claude Code <noreply@anthropic.com>`. Never push, never `--amend`, never commit `.codex/` or `.mcp.json`.
14. **Status and ADR.** Each brief writes `docs/handoffs/mre-<ID>-status.md` (what exists, what is deferred, numbers, "Contract changes needed", open questions) and, where section 10 names one, its ADR from the reserved numbers.
15. **Failure honesty.** A technique or runner that cannot run is listed unavailable with its reason; a result is never mixed across ephemerides (the capability set is in `input_hash`); a range over the cap is allowed with the warning, not refused; a contradiction is named, not an empty list.
16. **No same-wave dependencies.** A brief's `needs` are briefs of earlier waves, because the folder barrels are `export {}` until their owner lands and a sibling's export cannot be imported. A brief that discovers it needs a sibling's code stops and reports; the orchestrator moves it a wave later.
17. **Stubs are replaced whole.** A stub (S1's route handlers, `pack-choice.ts`, S3's four components, SO1's empty sub-barrels, E2b's `soft-stage.ts`) has a fixed signature or props; its owner replaces the file, never edits around it, and the stub's creator never touches it again.

## 12. What needs the owner afterwards

1. **SPEC edits SE1 to SE6** (`docs/handoffs/mre-spec-proposal.md`): the five compute variables, the person switch, the two case records, the 14.2 list, the 14.3 clause. Until then ADR-0101 records the deviation. Also say whether the capabilities report may stay a route of its own or must move into the session response.
2. **D-OFFLINE:** `/api/rectify/*` is not cached by the service worker (life events stay off the device's cache storage). Reverse it if "open my case offline" matters more.
3. **Wording review:** zh-CN and zh-TW of the whole section, and the pack question wording, go to `docs/WORDING-REVIEW.md` (machine-converted zh-TW has been read by nobody).
4. **Sources of the soft tables:** each significator rule needs a citable source; the owner (or a practitioner they trust) must approve the built-in technique rows (`rectification-soft` until 2026-11-12, now in `rectification-default`, section 16) before soft techniques are offered in a release. The research of plan 3.5 says they may be noise; the UI says so.
5. **Hardware and engines:** Firefox is not installed here (B1 tries; if it cannot, "not run"); a real phone (slowdown factor, battery, a killed worker) and real WebKit/Firefox screen-reader checks are manual (`docs/handoffs/m85-screen-reader-checklist.md` is the pattern).
6. **Pilot case:** the plan asks for a pilot on the owner's own case before UI polish (plan section 12); Z3 writes the steps.
7. **Defaults the architect chose that the owner may change:** `jobs_per_day` 50, server `max_job_seconds` 60, estimate band 0.6 to 2.5, `COMPUTE_DISABLED` as HTTP 403, auto-run threshold 1 s on the high end of the range, the window cap 500, no revision for every keystroke (five-deep history instead), last-write-wins on autosave.
8. **Legal prompt (not advice):** storing other people's birth and life-event data (family, clients) is a normal use here, the case is the owner's working note; whether that needs anything for a hosted service is the owner's call before any hosting.
9. **Order:** the plan's question 12 default was "after M7/M8"; they are built, so MRE ships before M9 and MU as the plan recommended. Say if it should wait.
10. **The soft pack is a full second pack.** (Superseded 2026-11-12: the owner chose the fold, section 16.) The engine takes one pack, so `rectification-soft` (SO1) carries a copy of the default questions plus the event questions and the technique table; the person chooses it in Settings to get soft techniques. The alternative is to fold `techniques.yaml` into `rectification-default` (one pack, but its hash changes and every existing case shows stale). Say which you prefer.
11. **Operator variables live in `docs/DEPLOY.md` until SPEC 14.8 is edited** (S4 appends the section). The SPEC row of section 16 still says "a date range"; refreshing it is yours (proposal, "Not changed, on purpose").
12. **Reliability grade after a manual edit.** Editing the birth form after an Adopt keeps `reliability: C` and the `rectified (...)` source (U7 round-trips both). If you would rather a manual edit clears them, that is a one-line change in `BirthDataField.svelte`.
13. **No place means UTC+8 clocks.** (section 4.2) A case with no place shows and searches civil clocks as UTC+8, the clock the year and month pillars use. The alternative is to require a time zone (the owner's `settings.tz`) in the set-up even when no place is known.

## 13. Critic review (2026-11-12): what was wrong, what changed

The review read the plan (all sections), this contract, the SPEC proposal and `types.ts`/`api.ts` against the repository, and re-cut section 10. `corepack pnpm --filter @seshatlas/core typecheck` and `vitest run src/rectify src/domain/parity.test.ts` pass after the edits.

| # | Finding | Fix |
|---|---|---|
| 1 | **Same-wave dependencies could not compile.** The architect's W2-W6 had briefs "needing" a sibling's signature (K2/K3 on K1's intervals, E2 on E1, D2 on D1, SO2-SO4 on SO1, SO5 on SO2-SO4), but every folder barrel is `export {}` until its owner lands | Waves re-cut into 11 (section 10.0); rule 16 |
| 2 | **E2 and E3 were circular**: `derive` calls `selectNext`, which needs `variantKey`/`IntervalSetByVariant` from the engine; `derive` also calls `findConflicts`, whose signature took a `DeriveInput` | E2 split: E2a (variants, range, hash, `buildDeriveInput`, capabilities; no kernels) in W1, E2b (derive) in W5 after E3 and E4; `IntervalSetByVariant` and `PillarSegment` moved to `types.ts`; `findConflicts` takes answer keys and a callback and imports nothing from the engine |
| 3 | **Runner and capability were circular**: `planDerive(input)` needed `input.capabilities`, which depends on the chosen runner | `requiredCapabilities` (unfiltered, per question) in E2a; `planDerive` takes it and the technique list; `DeriveResult.unavailable` is generic, the plain reason comes from `planDerive` (4.9) |
| 4 | **Two sources for a `DeriveInput`** (server runner, web) and `limits` duplicated `settings.max_charts` | `buildDeriveInput` (E2a) is the only constructor; `limitsOf(settings)` makes `limits` a function of settings, outside the hash |
| 5 | **`EstimateQuery.runner`**: the server cannot estimate a browser device; `COMPUTE_DISABLED (runner=server)` | `EstimateQuery` is `{ stage, windows }` for the server's own estimate (api.ts) |
| 6 | **S1 and S4 both owned `rectify/capabilities.ts` in W1** | S4 moved to W2 and replaces S1's stub |
| 7 | **`reliability` would have been refused and then dropped**: `BirthInput` is strict and `storedBirth` copies fields one by one; any later birth edit would erase the provenance | A1 adds it to `BirthInput`; A2 edits `storedBirth`; U7 round-trips it in `BirthDataField.svelte`; seams list updated |
| 8 | **"Three codes" in 2.1/2.4 vs four in section 6 and S1** | Four everywhere |
| 9 | **Claims that were false**: `optionalFlag` (does not exist), `Icon.svelte` path, P2 tests via `installPackFiles` (a server function; `packages/packs` tests import core only) | Corrected in 1.1, S3, S4, P2; E6 tests the boot install |
| 10 | **The upgrade revision had no owner without a D1/D2 cycle** and a GET would have written | `writeRevision`/`ensureUpgradeRevision` live in D1's `store.ts`; D2, A2 call them; only PATCH writes (6.1) |
| 11 | **Missing tests**: browser vs server derive parity (the SPEC acceptance sentence), the real default pack against golden people, `RANGE_OUT_OF_SPAN`, engine treats skip/unknown/declined/cleared identically, mirror round trip at hash level, event-note scrub on person purge, "civil-time data differs" note, runner and capabilities in the audit column, a derive failure leaves answers editable | B2 added; E2a/E2b/D1/D3/D4/U3/U6/U0b tests extended |
| 12 | **Unowned things**: ADRs 0106, 0110, 0111; `docs/DEPLOY.md` for the five variables; the soft pack's shape (one pack per engine); `entities/birth.ts`; stubs for soft and compare components; the compare/soft mount points | Assigned (2.1-2.3, SO1, S3, S4, A2) |
| 13 | **Briefs too large for one agent**: K1 (three folders), K2 (segmenter plus two calendars), E2, D3 (mirror plus purge plus web row), R2 (worker, jobs, routes, quotas, Docker), U0 (two stores plus shell), T1 | Split as in 10.0 |
| 14 | **Plan claims about repo**: 25 spot-checked, all but the five above true (ADR 0101, migration 0011, `worker-src`, `build.mjs` entries, playwright 1.64.1, `isApi`, `foreign_keys`, `routes-mcp.ts` style, `Handlers`, `checkMethod`, `pickMethodPack`, `serverNow`, `uid`, `rateLimited`, `audit`, `tombstones`, `contentHash`, SPEC `old` strings of the proposal, entity schema `reliability`) | Recorded in 1.1 |
| 15 | **Golden generator and fixtures**: the architect's `prng.ts` is `mulberry32` (good); the guard blocks names `shuffle`/`random` and `crypto` imports, and does not scan `e2e/` | Rule 11.1; E5a uses `permute`; no brief uses a random source |
| 16 | **Core had no ASC/MC oracle in E5a** (Swiss is server-only, astronomy-engine has no houses) | E5a leaves ASC/MC out; E5b adds them from K3, whose kernel K3's server test checks against Swiss |

Not changed: the plan's numbers, SPEC.md, README.md, `schemas/`. Open for the owner: section 12.

## 14. Traceability: plan sections 5 to 11 to briefs and tests

Every requirement of the plan, the brief that builds it, and the test that proves it. A row with two briefs names the pure part first.

| Plan | Requirement | Built by | Proved by |
|---|---|---|---|
| 5 | Answer fields; skipped, unknown, declined, cleared are inert and identical | types.ts, E2a, E2b, D1 | `types.test.ts`; E2a hash test (inert states absent); E2b byte-identical test |
| 5 | Hard classes: `certain` prunes with precision, `think_so` widens, `guess` never prunes | E1 | E1 margin tests; E2b audit `inert/guess`; E5b |
| 5 | Soft evidence only ranks; precision sets the orb; `guess` ignored | SO2-SO5 | SO5 "time ranges identical with soft on and off"; type test |
| 5 | Personality questions off by default, separate pack | P1 (loads), P2 (none shipped), SO1 | P1 fixture, P2 "no personality question" |
| 5 | Contradictions: name the smallest set, ignore restores | E4, E2b, U5 | E4 synthetic table; E5b false fact; T1 |
| 5 | Provenance grades; "rectified" is never AA or A | A1, A2, U7 | A1 `roddenOf`/`isDocumentedBirth`; A2; T2 `mre-adopt` |
| 6.1 | Only answers are stored; derived data recomputed; stale by version | D1, D2, E6 | D1 reload identical, stale rules; E6 pack update; D3/E6 hash round trip |
| 6.2 | Interval sets; closed predicate vocabulary; windows with variants | K0-K3, E1, E2b | kernel differentials; E1 per kind; E2b window test |
| 6.2 | Low input: nothing, year only, 时辰 only, pillar only, place only; never blocks | E2b, U3, U4, T1 | E2b table test; E5b; T1 "from nothing" |
| 6.2 | Range cap 20/60 with warnings; whole-span offer; out-of-span refused | R3 (notes), U2, U3, D1, E2a, E2b | R3 notes; D1 `RANGE_OUT_OF_SPAN`; E2b `INPUT_INVALID`; T1b |
| 6.3 | Cost model; survivors-only charts; cap | R3, SO3 | R3 bars; SO3 `charts.skipped`; Z3 numbers |
| 6.4 | Kernel differentials (KL 1982, Shanghai 1986-91, polar, 子时, 真太阳时) | K1, K2a, K3, E5a | K1 and K2a differentials; K3 Swiss test; E5b forced cases |
| 6.4 | The 1582 gap | out of the 1900-2030 span | refused by D1 and E2b (no kernel work) |
| 6.4 | Same code in Node and Chromium, Firefox, WebKit | B1, B2 | `mre-parity`, `mre-derive-parity` ("not run" is printed, never passed) |
| 6.5 | Runners, `requires`, plain unavailable reasons, never silently dropped | R4, E2b, U3 | R4 table; E3 hides; U3 `UnavailableList` |
| 6.5 | Compute setting, operator wins, quotas, `COMPUTE_*` | S4, R2b, U8 | S4; R2b tests; T1b |
| 6.5 | Warning, calibrated estimate, thresholds, progress, cancel, heartbeat | R3, R1, R2a, U0b, U3 | R3 bars; R1 state machine; R2a cancel; T1b |
| 6.5 | Tz data as an explicit input; "civil-time data differs" | K1, R1, R2a, U3 | K1; R1 `tz-source`; U3 |
| 6.5 | Soft techniques declare `requires`; per-technique runner parity | SO2-SO5 | SO5 parity test |
| 6.6 | Gain over the hard set, reliability, effort, ties, hidden, documents separate | E3, U4 | E3 hand-computed; U4 |
| 6.6 | "Why asked", remaining-uncertainty meter, SR summary | U4, U0a | component tests; axe; T2 |
| 6.7 | Compare: tables, then charts, Learn link | U5, C1 | C1 snapshot and link |
| 6.8 | Two tables, five-deep history, revisions, autosave, trash, purge | S2, D1, D2 | S2 migration test; D1; D2 |
| 6.8 | Mirror `cases/`, backup, person purge | D3, D4 | D3 round trip and backup restore; D4 counts |
| 6.9 | Adopt: inside the window, `approximate`, typed confirm, Restore, provenance | A1, A2, U7 | A2; U7; T2 |
| 7 | Pack adapter, loader checks, several packs, active pack | P1, E6, P2, U8 | P1 fixtures; E6 coexist; P2 |
| 7 | P2 line for rule tables; sourced built-in off until enabled | SO1, SO6, X1 | SO1; X1 strict lint |
| 8 | Five screens; autosave "Saved"; resume; works without the engine | U1-U6, U0a, U0b | component tests; T1 (`mre-resume`, derive failure) |
| 8 | WCAG 2.2 AA, keyboard, 390 px, en/zh-CN/zh-TW | all U-briefs, Z2 | axe per state; T2 `mre-a11y` |
| 9 | No data in logs; no export, MCP, bundle, clipboard; SW cache; uid scoping | D1, D3, D4, R2b, A2, S1, S3, X1 | logger captures; X1; T2 `mre-privacy`; Z1 |
| 9 | Event notes follow the name redaction machinery | D4 (purge scrub) | D4 test |
| 9 | Derive input bounded; a pack cannot ship code | types.ts, R2b, P1 | Zod bounds; P1 unknown-key case |
| 10 | Slicing and thinnest cut | section 10 waves | the slice-1 cut is W1-W9 minus SO*, C1, SO6 |
| 11 | Golden synthetic people; monotone shrink; order invariance; determinism | E5a, E5b | E5b |
| 11 | Boundaries (P1, P2, P10) as tests | X1, types.test.ts | X1; type-level test |
| 11 | Roadmap sentence: browser and server give identical candidate sets | B2, R2a, T1b | B2, R2a parity, T1b |

## 15. Decisions after W3

Taken by the orchestrator: items 1 to 7 after wave W3, items 8 to 12 after wave W7 (both 2026-11-12). Where they differ from the text above, these win. The doc-wording items the status files of K0, K3, R4, E2a, E1 and R3 raised are applied in sections 2.1, 3, 4.9 and 7.3 and in the E2a, D3 and E2b briefs.

1. **`zodiac_animal` reads the 农历 year.** It is read on the 农历 year that starts at 正月初一, whatever the school. Brief E1b (W4) patches E1 to do so; section 10 gets its entry when W4 is cut.
2. **The runner order is followed literally.** A declared alternative (`accepts`, with an error budget) of an earlier runner beats a later runner's exact capability: with the browser first, a technique that requires `ephemeris.swiss` and accepts `ephemeris.astronomy` runs its astronomy alternative in the browser, not on the server's exact Swiss backend (7.4). Exact-first across the order is a later, separate change; the owner or the pack author decides it.
3. **Commit trailer.** The trailer of every brief is `Co-Authored-By: Claude Code <noreply@anthropic.com>` (section 11.13). The first MRE commits used another trailer; they stay as they are and are not rewritten.
4. **`AuditRow.reason` gains `polar_latitude`** (E1's `inertReason`: the Ascendant is not defined above `ASC_MAX_ABS_LAT`). U6 gives it plain wording under `rectify.review.`: the fact and what the engine did with it, never a meaning (P2).
5. **Engine barrel exports** (E2a, E2b): `deriveInputHash`, `liveAnswers(a)` (answered, not ignored, sorted by key: the one filter that `activeHardQuestions` and the hash share) and `RectifyRangeError` (a `RangeError` with a `code`), in addition to the list in section 3.
6. **Firefox was not run in B1.** Chromium and WebKit ran (`E2E_WEBKIT=1`); Firefox stays "not run" (`E2E_FIREFOX=1`, see `docs/handoffs/mre-spike-status.md`). B2 reports it the same way. A skipped engine is never reported as passed.
7. **Pack warnings stay in `QuestionPack.warnings`** until an optional `RECTIFY_DATA_WARNING` code is added to `packs/issues.ts`. It is not needed now; when it is added, it is an additive change to that file.
8. **Event (soft) questions are offered only when `settings.soft.enabled` is true** (E3, accepted). With the switch off, no event question is proposed. With it on, one is proposed only when no hard question clears `GAIN_EPSILON_BITS`, and only with a range and a non-empty feasible set.
9. **A soft rule holds for a window if it holds in at least one of the window's 时辰 charts** (SO3, ADR-0110; accepted). A window that covers several 时辰 gets one chart per 时辰 and `tried` stays the number of rules, so a wider window has more chances. SO5's shifted-window control of the same width is what shows the effect.
10. **Second-person and predictive wording is banned in the `rectify*` catalogs** (en, zh-CN, zh-TW), as in the learn area: the P2 lint of X1 is strict (no "you", "your", "will" in English; no 你, 会, 将要 in Chinese). Fixed in 4717e5b: the copy is reworded in en and zh-CN, zh-TW regenerated, and the set-up test follows the soft toggle.
11. **The question phase takes about 5 s at 20 years with no answers**, and R3's estimate does not include it (E2b measured 5.0 s, E3 4.6 s; a contradiction search is not in the estimate either). Brief E7 fixes both: the cost of the phase and its place in R3's estimate.
12. **Two follow-ups decided after U1 and U8 (planned, not built):** brief U1b adds a purge dialog for trashed cases (the route's `confirm` is the short id), and brief U8b adds the compute section to the Settings in-page index (the page then loads the `rectify` area too, which contract 9 allows).

## 16. Decision of 2026-11-12

The owner decided that life events (marriage, divorce, child birth, bereavement, relocation, education, career start and change, illness or accident, windfall or loss) are first-class in the Reverse engineer and stay rank-only: they re-order candidate windows and never remove one. Where this differs from sections 4.7, 7, 12 and 15, this wins. Brief PK, [ADR-0114](../adr/0114-mre-one-pack-events-and-techniques.md).

1. **One built-in pack.** `rectification-default` carries the seventeen hard questions, the ten event questions, the four school presets and `techniques.yaml` (five techniques, 51 rules). `rectification-soft` and `packages/packs/rectification-soft.test.ts` are deleted. Section 12 item 10 (the second pack) is answered: fold. Section 2's map: `packages/packs/methods/rectification-soft/**` is gone, `rectification-default/**` is owned by PK for this change.
2. **Staleness.** The pack keeps its ref `rectification-default@1.0.0`; its hash changes, so every existing case shows `stale: pack` once and recomputes on its next edit (section 6.1 `ensureUpgradeRevision`, unchanged). A case that recorded `rectification-soft@1.0.0` is stale too and moves to the active pack on its next edit; saved settings that name the retired id fall back to `rectification-default`, and a new choice of it is refused (`METHOD_PACK_UNKNOWN`).
3. **The sources are still unchecked.** Every technique source is named from memory, not checked (section 12 item 4). They are now on the default path; the pack's source text, `ATTRIBUTION.md` and `mre-PK-status.md` keep saying so, and the owner's approval of the rows still gates a release that offers soft techniques.
4. **The soft toggle (`settings.soft.enabled`) may now be switched on automatically by the web once dated events exist (brief B2).** Section 15 item 8 (event questions are offered only when the toggle is on) still describes the server and engine; B2 decides when the web turns it on. The person can switch it off. No technique is `enabled_default`.
5. **What this does not change:** the engine, the hash of any answer, the privacy rules (section 9), P2 wording (the pack's strict lint), and the rule that a technique pack is data only.
6. **Per-rule outcome (brief D, additive and optional, commit `feat(core): MRE per-rule outcomes in the soft result`).** `DeriveResult.rules?: { answer, technique, rule }[]` is one table of the rules tried in at least one window (order: answer key, technique in pack order, rule in pack order). Each window's `support` may carry `held_rules?: number[]` (indices into the table, ascending, one per variant in which the rule held, so its length is `held`) and `untried_rules?: number[]` (present only where a listed rule was not tried: once per variant, so tried = `rules.length x variants.length` less its length). A result without `rules` is an older one: the web words such a window with the counts only. Size: the extra JSON follows the rules that held, not windows x rules x entries: 500 windows with 30 dated entries (about 150 table entries) add about 86 KB with a quarter of the rules held and about 274 KB if every rule held in every window (one variant; each further variant repeats an index), both asserted under 300 KB in `soft/support/support.test.ts`. `ruleCounts(rules, window)` (core) reads the lists back. Merging soft runs of different runners (`mergeSoft`) re-indexes into one table and adds the lists; if any run counted without lists, the merged result has none. The hold-out stays `null` ("Not tested") when merged.
