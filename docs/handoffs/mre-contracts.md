# MRE contract: milestone MRE (Reverse engineer, birth-time rectification), MRE.0 to MRE.7

Status: the contract the build agents work to. Written 2026-11-12 by the architect. Plan: `docs/ideas/mre-reverse-engineer.md` (read it; this file does not repeat its reasoning). Binding rules: `docs/AGENT-RULES.md`.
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
| Heavy work off the request path | `apps/server/src/jobs/*` is only backup and mirror. The server bundle is esbuild with two entries (`apps/server/scripts/build.mjs`: `main`, `lib`); a `worker_threads` worker needs a third entry. e2e starts the server with `tsx src/main.ts` (`e2e/harness/server.ts`), the image with `node dist/main.js`: R2 must work under both and in vitest |
| Browsers Playwright has | `@playwright/test` 1.64.1; installed: **chromium** and **webkit** (`~/Library/Caches/ms-playwright`); **no Firefox**. `playwright.config.ts` has the webkit project only with `E2E_WEBKIT=1`. B1 tries `playwright install firefox` and reports "not run" if it cannot; a skipped engine is never reported as passed |
| Foreign keys | `PRAGMA foreign_keys = ON` (`db/open.ts`), so `ON DELETE SET NULL/CASCADE` work; explicit code does the same for counts |
| Offline cache | The service worker caches authenticated `GET /api` JSON network-first (`service-worker/index.ts`, `isApi`). **Decision D-OFFLINE: `/api/rectify/*` is excluded from it** (life events are among the most sensitive records; the plan's "browser compute works offline" is about compute, the case lives on the server). S3 edits `isApi`. Owner may reverse (section 12) |
| `Gender` is already a core export | My name is `CaseGender`. The window type is `TimeWindow` (not `Window`: it is the DOM global in web code) |

## 2. File map: one owner per file

**Rule:** a path is owned by exactly one brief of its wave. A brief edits another brief's file only where section 2.4 says (additive seams). Folders are owned whole. The "architect" files below are frozen: a type change goes through section 11.11.

### 2.1 Core (`packages/core/src/`)

| Path | Owner | Note |
|---|---|---|
| `rectify/types.ts`, `rectify/api.ts`, `rectify/index.ts`, `rectify/types.test.ts`, `rectify/testing/prng.ts` | architect (done) | constants, Zod, views; `mulberry32` for tests |
| `rectify/interval/`, `rectify/civil/`, `rectify/sun/` | K1 | interval algebra; tz segments, civil variants, clock/weekday intervals; sun windows |
| `rectify/pillars/` | K2 | pillar segmenter and the lunar/zodiac/yun helpers |
| `rectify/angles/` | K3 | GMST, ASC/MC, sign intervals, Moon sign |
| `rectify/predicates/` | E1 | hard predicate evaluators, margins, requires |
| `rectify/engine/` (except `golden.test.ts`) | E2 | derive, variants, windows, meter, audit, low input, `input_hash` |
| `rectify/questions/` | E3 | gain, selection, settle list |
| `rectify/conflicts/` | E4 | leave-one-out finder |
| `rectify/testing/golden.ts` (+ test) | E5a | seeded synthetic people with true facts from the PRODUCTION providers |
| `rectify/engine/golden.test.ts` | E5b | property tests |
| `rectify/pack/` | P1 | parsers, validator, `QuestionPack` builder, choice |
| `rectify/runner/` | R4 | `requires` chooser, plain-reason mapping |
| `rectify/estimate/` | R3 | unit counts, benchmark, estimate |
| `rectify/adopt/` | A1 | provenance string, Rodden mapping, default time |
| `rectify/soft/index.ts`, `soft/techniques/` | SO1 | loader helpers, scoring types, barrel with the sub-barrels below pre-declared |
| `rectify/soft/western/`, `soft/ziwei/`, `soft/bazi/`, `soft/support/` | SO2, SO3, SO4, SO5 | one folder each |
| `rectify/boundary.test.ts` | X1 | isomorphic, P1/P2/P10 tests |
| `api/routes-rectify.ts`; one spread line in `api/routes.ts`; three codes in `errors.ts` | S1 | route table |
| `domain/settings.ts` (the `compute` group) | S4 | |
| `domain/entity.ts` (`reliability` on `EntityBirth`), `domain/parity.test.ts` | A1 | additive |
| `packs/context.ts` (`'rectification'` in `BUILTIN_ADAPTERS`), `packs/check-other.ts` (the hook) | P1 | additive, two hunks |
| `api/views/entities.ts` (`PurgeRemoved.cases_detached`, optional) | D3 | additive |

### 2.2 Server (`apps/server/src/`)

| Path | Owner | Note |
|---|---|---|
| `db/schema.ts` (append a section), `drizzle/0012_*.sql`, `drizzle/meta/*` | S2 | under the schema lock |
| `rectify/routes.ts` (aggregator) and the stub handler files | S1 | frozen after S1; each stub file below is then replaced whole by its owner |
| `rectify/capabilities.ts` | S4 | `GET /api/rectify/capabilities` |
| `config.ts` (the `compute` operator group), `context.ts` only if AppContext needs it | S4 | |
| `rectify/store.ts`, `rectify/cases.ts` | D1 | repository; list/create/get/patch/answer undo |
| `rectify/case-trash.ts`, `rectify/revisions.ts`, `rectify/summary.ts` | D2 | delete/restore/purge, versions, summary cache, stale |
| `rectify/mirror.ts`; additive hunks in `mirror/export.ts` and `mirror/import.ts`; `rectify/purge.ts`; additive hunk in `entities/purge.ts`; backup test | D3 | |
| `rectify/pack-choice.ts`, `rectify/pack.ts` | E6 | active pack, `GET /api/rectify/pack`; case pack refs |
| `rectify/derive.ts` (handlers), `rectify/runner.ts`, `rectify/worker.ts`, `rectify/jobs.ts`, `rectify/estimate.ts`, `rectify/tz.ts`; `scripts/build.mjs` (third entry) | R2 | |
| `rectify/adopt.ts` | A2 | |

### 2.3 Web, e2e, packs, docs

| Path | Owner |
|---|---|
| `apps/web/src/routes/rectify/+layout.ts`, `[id]/+layout.ts`, stub `+page.svelte` files of every route, `lib/shell/AppShell.svelte` (nav), `service-worker/index.ts` (`isApi`), `lib/i18n/catalogs.ts` (areas), stub area files | S3 |
| `routes/rectify/[id]/+layout.svelte`, `[id]/+page.svelte`, `lib/rectify/case/`, `lib/rectify/shared/` (`Meter`, `SavedStatus`, `CaveatNote`, `EstimateBox`), `lib/rectify/run/run.svelte.ts`, area `rectify` | U0 |
| `lib/rectify/runner/` (`derive.worker.ts`, `browser-runner.ts`, `tz-source.ts`) | R1 |
| `routes/rectify/+page.svelte`, `lib/rectify/start/`, area `rectifyStart` | U1 |
| `routes/rectify/[id]/setup/+page.svelte`, `lib/rectify/setup/`, area `rectifySetup` | U2 |
| `lib/rectify/run/` components (`RunPanel`, `EstimateWarning`, `RunProgress`, `UnavailableList`), area `rectifyRun` | U3 |
| `routes/rectify/[id]/questions/+page.svelte`, `lib/rectify/questions/`, area `rectifyQuestions` | U4 |
| `routes/rectify/[id]/candidates/+page.svelte`, `lib/rectify/candidates/`, area `rectifyCandidates` | U5 |
| `routes/rectify/[id]/review/+page.svelte`, `lib/rectify/review/`, area `rectifyReview` | U6 |
| `lib/rectify/adopt/` (`AdoptDialog`, restore), person page provenance (additive in `lib/entities/`), area `rectifyAdopt` | U7 |
| `lib/rectify/settings/` (`ComputeSection`), one mount line in the settings page | U8 |
| `lib/rectify/soft/`, area `rectifySoft` | SO6 |
| `lib/rectify/compare/` | C1 |
| `e2e/harness/mre-parity/**`, `e2e/tests/mre-parity.spec.ts`, `e2e/playwright.config.ts` (a firefox project) | B1 |
| `e2e/harness/mre.ts`, `e2e/tests/mre-flow.spec.ts`, `mre-review.spec.ts`, `mre-resume.spec.ts`, `mre-runners.spec.ts` | T1 |
| `e2e/tests/mre-adopt.spec.ts`, `mre-privacy.spec.ts`, `mre-a11y.spec.ts` | T2 |
| `packages/packs/methods/rectification-default/**`, `packages/packs/rectification.test.ts`, `docs/RECTIFICATION-PACKS.md` | P2 |
| `packages/packs/methods/rectification-soft/**` (the built-in rule table, off until enabled) | SO1 |
| `docs/adr/0101-*` | architect (done). Reserved: 0102 K-kernels, 0103 storage and routes, 0104 mirror and purge, 0105 pack adapter, 0106 engine and questions, 0107 runners and estimate, 0108 adopt, 0109 web, 0110 soft, 0111 compare, 0112 review. Each brief writes its own |
| `docs/handoffs/mre-<ID>-status.md` | each brief (short: what exists, what is deferred, numbers). Never edit another brief's status file |

### 2.4 Allowed additive seams (the only cross-owner edits)

`api/routes.ts` one spread line (S1) and `app.ts` one spread line (S1); `errors.ts` three codes and `web/src/lib/errors.ts` + `i18n/{en,zh-CN}/ops.ts` three messages (S1); `domain/settings.ts` (S4); `domain/entity.ts` (A1); `packs/context.ts`,
`packs/check-other.ts` (P1); `entities/purge.ts` and `views/entities.ts` and the web purge dialog row (D3); `scripts/build.mjs` (R2); `playwright.config.ts` (B1). Read the file again right before editing (AGENT-RULES).

## 3. Public TypeScript signatures

Types are in `rectify/types.ts` (import from `@seshatlas/core`). Everything below is pure, synchronous unless `Promise` is shown, takes no clock (time is an argument), and has no `node:` import.

```ts
// interval/ (K1). Instants are UTC epoch ms; sets are normal form (sorted, disjoint, non-touching).
normalize(xs: readonly Interval[]): IntervalSet
union(a: IntervalSet, b: IntervalSet): IntervalSet
intersect(a: IntervalSet, b: IntervalSet): IntervalSet
subtract(a: IntervalSet, b: IntervalSet): IntervalSet
complement(a: IntervalSet, within: Interval): IntervalSet
widen(a: IntervalSet, ms: number): IntervalSet            // each interval grows by ms both sides, then normalised
measure(a: IntervalSet): number                           // total ms
contains(a: IntervalSet, t: number): boolean

// civil/ (K1)
buildTzSegments(tz: string, fromMs: number, toMs: number): TzSegment[]       // Intl; seconds precision where Intl gives it; the ONLY file in rectify/ that may touch Intl
variantSegments(v: CivilVariant, place: Place, tzSegments: readonly TzSegment[], range: Interval): TzSegment[]  // tz_rule: as given; manual_offset: one segment; lmt: lon*240 s
utcToLocal(ms: number, segs: readonly TzSegment[]): { local: string; offset_s: number }
localToUtc(localMs: number, segs: readonly TzSegment[]): number[]            // 0 (gap), 1 or 2 (fold) instants
clockIntervals(range: Interval, segs: readonly TzSegment[], from: string, to: string | undefined, marginMin: number): IntervalSet
weekdayIntervals(range: Interval, segs: readonly TzSegment[], weekday: number, marginDays: number): IntervalSet
tzSetHash(set: TzSet['places']): string                                      // sha256 hex of canonical JSON

// sun/ (K1)
sunriseSunset(lat: number, lon: number, dayStartUtcMs: number): { rise: number | null; set: number | null; polar: 'day' | 'night' | null }
sunStateIntervals(a: { lat: number; lon: number; range: Interval; state: (typeof SUN_STATE_OPTIONS)[number]; dark_below_deg: number; light_above_deg: number; marginMin: number }): IntervalSet

// pillars/ (K2). `segs` is the offset in force; school conventions select 子时 and 真太阳时 and the year boundary.
pillarSegments(a: { range: Interval; segs: readonly TzSegment[]; school: SchoolConventions; lon?: number }): PillarSegment[]
//   PillarSegment = { start: number; end: number; year: GanZhi; month: GanZhi; day: GanZhi; hour: GanZhi }  (end exclusive; union covers range)
pillarIntervals(segments: readonly PillarSegment[], pillar: 'year' | 'month' | 'day' | 'hour', g: GanZhi, marginDays: number): IntervalSet
hourBranchIntervals(segments: readonly PillarSegment[], branches: readonly number[], marginMin: number): IntervalSet
lunarDateIntervals(a: { range: Interval; segs: readonly TzSegment[]; month: number; day: number; leap?: boolean; year?: number; marginDays: number }): IntervalSet
zodiacIntervals(segments: readonly PillarSegment[], branch: number, marginDays: number): IntervalSet
yunAgeIntervals(a: { segments: readonly PillarSegment[]; gender: 'female' | 'male'; sect: 1 | 2; years: number; months: number; days: number; marginYunDays: number }): IntervalSet

// angles/ (K3). Degrees, tropical, ecliptic longitude 0..360.
gmstDeg(ms: number): number
ascMc(ms: number, lat: number, lon: number): { asc: number | null; mc: number }   // asc null where undefined (polar)
signIntervals(a: { body: 'asc' | 'mc'; sign: number; lat: number; lon: number; range: Interval; marginDeg: number }): IntervalSet   // roots bisected to PARITY.bisect_ms
moonSignIntervals(a: { sign: number; range: Interval; marginDeg: number }): IntervalSet                                          // capability ephemeris.astronomy

// predicates/ (E1)
evaluateHard: HardPredicateFn
predicateRequires(spec: HardPredicateSpec): readonly Capability[]
acceptsValue(spec: HardPredicateSpec, value: AnswerValue): boolean                // PREDICATE_VALUE_KINDS + option sets
resolveMargin(kind: HardPredicateKind, confidence: Confidence | undefined, pack: QuestionPack, school: SchoolVariant): number | null   // null = guess: ranks only, no prune

// engine/ (E2)
derive(input: DeriveInput, hooks?: RunHooks): Promise<DeriveResult>              // pure; yields via hooks.checkpoint() at least every RUNNER_TIMING.checkpoint_ms
effectiveRange(settings: CaseSettings, answers: AnswersMap): Interval | null     // the case range, narrowed/bounded by date_between answers; null = unbounded
effectiveCapabilities(input: Pick<DeriveInput, 'answers' | 'settings' | 'pack' | 'capabilities' | 'stage' | 'technique_ids'>): Capability[]
inputHash(input: DeriveInput): string                                            // section 4.9
canonicalJson(x: unknown): string
variantsOf(settings: CaseSettings): VariantKey[]                                 // civil x school x gender(2 if unknown) x place(or null), sorted, <= max_variants else RangeError code VARIANTS_TOO_MANY

// questions/ (E3)
selectNext(a: { input: DeriveInput; feasible: IntervalSetByVariant; n: number }): NextQuestion[]
settleList(a: { input: DeriveInput; feasible: IntervalSetByVariant }): QuestionId[]
appliesNow(q: Question, ctx: { settings: CaseSettings; answers: AnswersMap }): boolean

// conflicts/ (E4)
findConflicts(a: { input: DeriveInput; feasible: (answers: AnswersMap) => Promise<boolean>; maxSet?: number }, hooks?: RunHooks): Promise<Conflict[]>

// pack/ (P1)
parseRectifyData(files: Readonly<Record<string, unknown>>): { data: ParsedRectifyData | null; problems: PackProblem[]; warnings: PackProblem[] }
rectifyDataIssues(files: Readonly<Record<string, unknown>>): { problems: PackProblem[]; warnings: PackProblem[] }   // the hook of check-other.ts (same shape as ziweiDataIssues)
buildQuestionPack(ref: string, files: Readonly<Record<string, unknown>>): QuestionPack | null
rectifyPackHash(files: Readonly<Record<string, unknown>>): string                // contentHash (16 hex), as chart-data packs
//   PackProblem = { file: string; message: string }

// runner/ (R4)
chooseRunner(a: { requires: readonly Capability[]; order: readonly RunnerKind[]; available: Readonly<Record<RunnerKind, boolean>>; serverOff: 'operator' | 'person' | null }):
  { ok: true; runner: RunnerKind } | { ok: false; requires: Capability; reason: Unavailable['reason'] }
planDerive(a: { input: DeriveInput; order; available; serverOff }): { hard: RunnerKind | null; soft: { technique: string; runner: RunnerKind }[]; unavailable: Unavailable[] }

// estimate/ (R3)
countUnits(a: { settings: CaseSettings; answers: AnswersMap; pack: QuestionPack; stage: DeriveStage }): UnitCounts
runBenchmark(a: { runner: RunnerKind; now: () => number; budgetMs?: number }): Benchmark                // ~BENCHMARK_BUDGET_MS of the real kernels; `now` is injected (performance.now)
estimate(a: { units: UnitCounts; bench: Benchmark; notes?: EstimateNote[] }): Estimate                     // section 7.3
levelOf(high_ms: number): EstimateLevel

// adopt/ (A1)
adoptSource(a: { caseId: string; window: { start: number; end: number }; support?: { held: number; tried: number }; date: string }): string   // "rectified (MRE case <id>, window <a>-<b>, support <n of m>, <date>)"
defaultAdoptTime(window: { start: number; end: number }): number                                           // middle, rounded to 5 minutes, inside the window
isDocumentedBirth(b: EntityBirth | null): boolean                                                           // time_known exact, or reliability AA/A, or a source that is not "rectified ..."
roddenOf(a: { source: 'documented' | 'memory' | 'biography' | 'conflicting' | 'unknown' | 'rectified' }): 'AA' | 'A' | 'B' | 'DD' | 'X' | 'C'
```

`IntervalSetByVariant` = `ReadonlyMap<string, IntervalSet>` keyed by `variantKey(v)` (E2 exports `variantKey(v: VariantKey): string = civil|school|gender|place`). `ParsedRectifyData` = `{ questions: Question[]; techniques: Technique[]; schools: SchoolPreset[]; default_school: string | null; margins: MarginTable }`.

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

## 5. Database

Two tables, portable subset only (AGENT-RULES, `docs/ideas/m11-postgres.md` section 4): text ids, JSON as text, RFC 3339 text and an `*_ms` integer, `index`/`uniqueIndex`, `references`. No `json_extract`, no `rowid`, no generated column, no trigger. Appended to `apps/server/src/db/schema.ts` under a heading `// ---- MRE ----`:

```ts
export const rectificationCases = sqliteTable(
  'rectification_cases',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id').notNull().references(() => users.id),
    /** Set null when the person is purged; the case is detached and its notes scrubbed (D3). */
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
- **`entity_id`** may point at any live or trashed entity of the same user (checked: `REFERENCE_INVALID` otherwise). Trashing the entity leaves the case. Purging it detaches (D3, section 6.4).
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
| `GET /api/rectify/cases/:id/estimate` | `EstimateQuery` | `Estimate` | `COMPUTE_DISABLED` (runner=server) | `derive.ts` |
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
- `POST .../cases`: `title` is the only required field. Default `settings` = `CaseSettings.parse({})`, `answers` = `{}`, `packs` = the active rectification pack (E6 supplies `activePackRef(app, userId)`; D1 calls it, with a stub returning null until E6 lands), `engine_version` = `RECTIFY_ENGINE_VERSION`, `status: open`, `revision: 0`. Audit `rectify.case.create` (counts: none).
- `PATCH`: one transaction; `answers` merge by key (section 4.1); `settings` replaces; a change to `settings.range`, `places`, `civil`, `schools`, `gender`, an answer, or the pack clears nothing stored (derived data is not stored) but clears `summary` and `input_hash` (they no longer describe the case). Writes `updated_at`, `updated_ms`. **Last write wins per answer key; no `If-Match`** (shortcut: single owner, one tab at a time; revisit with MU). Leaving a case page is a `POST .../revisions {reason:'leave'}` from the web, not a PATCH side effect.
- Revision numbers are 1, 2, 3 ... per case; `rectification_cases.revision` is the newest. A revision is written on: `leave` and `manual` (web), `upgrade` (D2: the first PATCH or open after the engine version or pack hash changed, written once before the case is touched), `adopt` and `before_restore` (server). At most `max_revisions_per_case`; the oldest `leave` revision is dropped first.
- `revisions/:revision/restore`: writes a `before_restore` revision of the current state, then replaces answers, settings, packs, selection and engine_version with the snapshot's, clears summary. It never touches the person's birth data (Adopt's undo does).
- `PUT summary`: validates `CaseSummaryCache`; refuses (`VALIDATION_FAILED`, finding `SUMMARY_STALE`) if its `engine_version` is not the current one; stores it with `input_hash`. The server cannot verify that the numbers are right (it is the person's own cache); the case list marks `stale` only by engine/pack, not by recomputing.
- `GET pack`: `ref` absent = the active pack for new cases; a `ref` that is installed returns that pack (a case may have been made with an older one). Not personal data; `Cache-Control: no-store` like the rest.
- `GET tz-segments`: the server's own ICU; `data_version` is `process.versions.icu + '/' + process.versions.tz` if present. At most 2000 segments, range at most the span; else `VALIDATION_FAILED`.
- `derive` and `estimate` with the server runner: first check `computeAvailable(app, userId)` (section 8) and throw `COMPUTE_DISABLED`; then the quotas; then the estimate gate (`COMPUTE_TOO_LARGE` if `point_ms > max_job_seconds * 1000`).

### 6.2 Logging and audit

Request log is the existing one (method, path, status, ms). Derive logs `{ route, job, runner, stage, phase, ms, units (counts), code }` only. **Never** a title, note, answer, place, name, tz string or window. Audit actions (counts and codes only, `jobs/audit.ts`): `rectify.case.create`, `rectify.case.delete`, `rectify.case.restore`, `rectify.case.purge`, `rectify.derive` (`{runner, stage, ms, windows}`), `rectify.adopt` (`{window_ms, wrote_tz, wrote_location, replaced_documented}`), `rectify.adopt.undo`.

### 6.3 Reading the pack

`activePackRef(app, userId)` (E6, `pack-choice.ts`) = `settings.method_packs.active.rectification` if installed, else the enabled pack whose id is `rectification-default`, else the first enabled pack of the adapter (ADR-0045 rule, via `pickMethodPack`-style code in `readings/method-context.ts`). `PUT /api/settings` already validates the active pack of an adapter (`checkActiveMethodPacks`); `rectification` joins it by being an installed method adapter. Swapping the pack changes the questions, never the engine.

### 6.4 Purge of a person (D3)

`plan()` in `entities/purge.ts` gains: cases with `entity_id = row.id` (live and trashed): `cases_detached` count in `PurgeRemoved` (optional field, default 0, so older clients are unchanged), and, when `scrub.names_in_text` is on, `title` and `notes` of those cases are run through the same `textScrubber`. In the transaction: `update rectification_cases set entity_id = null` (explicit, though the FK would), then the scrubbed fields. A case's answers hold no names by design (event notes are capped at 200 characters and go through the scrubber too). The preview counts equal the purge counts (existing test pattern).

## 7. Runners, protocol, estimator

### 7.1 A job is a pure function

`DeriveInput` is a pure, structured-clone-clean description (case JSON, pack JSON, tz segments, capability set); `derive(input, hooks)` returns a `DeriveResult`. The same input on either runner gives the same result up to `PARITY`. Nothing in `derive` reads a clock, a network, a file or the environment.

### 7.2 Messages (types in `types.ts`)

`WorkerRequest`: `start {job, input}`, `cancel {job}`. `WorkerEvent`: `ready`, `progress {job, progress:{phase,done,total}}`, `heartbeat {job, at_ms}`, `result {job, result}`, `error {job, code, detail?}`. `JobPhase` order: `prepare tz pillars sun angles intersect charts soft rank questions` (a phase a case does not need is skipped, never reported with total 0).

- **Cancel:** the main thread calls `worker.terminate()` (browser) or `worker.terminate()` on the `worker_threads` worker (server). A cooperative `cancel` message is only read at a checkpoint. A cancelled job leaves no partial result and nothing to undo (derive is pure); the web shows the previous result unchanged.
- **Heartbeat:** the engine yields to the event loop at least every `RUNNER_TIMING.checkpoint_ms` (100 ms) by `await hooks.checkpoint()`; the runner's `checkpoint` posts a `heartbeat` when 500 ms passed since the last message. A synchronous kernel loop cannot send a heartbeat by itself, so **every kernel loop that can exceed 100 ms is chunked by its caller** (E2 chunks by segment/day counts from the benchmark, never by `Date.now()` modulo). The web declares the worker lost after `RUNNER_TIMING.silence_ms` (10 s) without any message, says so in words, and offers a rerun or the server runner.
- **Progress:** `{ phase, done, total }`; the remaining time shown is recomputed from the observed rate of the current phase, never from the estimate.
- **Errors:** `RUNNER_ERROR_CODES`. `TIME_BUDGET` (server `max_job_seconds`), `MEMORY` (server `resourceLimits`), `WORKER_LOST` (browser silence), `UNAVAILABLE` (a `requires` the runner lacks, raised before work), `INPUT_INVALID` (Zod refused the input), `CANCELLED`, `INTERNAL`. `detail` is a short technical word, never data.

### 7.3 Estimator (R3) and thresholds

`countUnits` gives exact counts from the case; `runBenchmark` times ~`BENCHMARK_BUDGET_MS` (200 ms) of the real kernels once per session (the server: once at boot, in `jobs.ts`, cached); `estimate` multiplies and brackets:

```text
point_ms = startup_ms + (segments*pillar_segment_us + sun_days*sun_day_us + angle_solves*angle_solve_us + soft_units*soft_unit_us)/1000 + charts*chart_ms
low_ms = point_ms * ESTIMATE_BAND.low ; high_ms = point_ms * ESTIMATE_BAND.high
level  = high_ms < ESTIMATE_THRESHOLDS.auto_ms (1000)  -> 'auto'   (starts by itself; the one-line estimate stays visible)
         high_ms > ESTIMATE_THRESHOLDS.confirm_ms (30000) -> 'confirm' (strong confirmation: repeat the estimate, offer narrowing and the server)
         else 'run' (the person presses Run after reading the warning)
```

`UnitCounts`: `variants` = |civil| x |schools| x (places or 1) x (2 if gender unknown else 1); pillar walks are per (civil, school, place) and gender only multiplies the cheap 起运 step, so `segments = walks * (days*13 + years*24)` (13 = the day boundary and twelve 时辰 boundaries; 24 = the 节; 20 years gives about 95,000 as plan 6.3); `sun_days = days * places` when a `sun_state` answer is active; `angle_solves` = active asc/mc answers x days x 2 x places, Moon answers x days/2; `charts` = soft stage only: min(`max_charts`, expected survivors) when a 紫微 technique is selected, else 0; `soft_units` = selected techniques x events x listed windows. Notes: `range_over_default` (range > 20 y), `range_over_confirm` (> 60 y), `many_variants` (> 12), `charts_capped`, `soft_on`, `no_range` (no effective range: units are zero and nothing runs; the web explains and offers the whole span).
Acceptance bars (R3): on the CI machine the measured time lies in `[low_ms, high_ms]` for at least 90% of 20 reference cases and always within a factor of 3 of the range; `high_ms` is monotone non-decreasing in range length and in variants; the three thresholds fire exactly at the constants; the constants may be tuned inside `ESTIMATE_BAND` but only in `types.ts` through the amendment rule (11.11).

### 7.4 The `requires` ladder and the chooser

Each hard predicate kind declares `PREDICATE_REQUIRES`; each `Technique` declares `requires` (and optionally `accepts`). `RUNNER_PROVIDES` is the table of what each runner has. The hard stage runs on the first runner in `settings.runner_order` that provides **all** capabilities the active answers require (in v1 every hard kind is browser capable, so the hard stage always runs in the browser unless the person put `server` first or the browser failed). Each soft technique takes the first runner in the order that provides its `requires` (or one of its `accepts`). Unavailable means a plain reason, shown, **never a silent drop or degrade**: `server_disabled_by_operator`, `server_disabled_by_person`, `no_runner_provides`. The audit column names the runner and capability that ran (`capabilities_used`), and `input_hash` holds the capability set.

### 7.5 Browser runner (R1) and server runner (R2)

Browser: a module Web Worker (`new Worker(new URL('./derive.worker.ts', import.meta.url), { type: 'module' })`), one at a time per tab; libraries (`lunar-typescript`, `astronomy-engine`, `iztro`) load inside it, `iztro` lazily and only when a 紫微 step runs; the worker is created on entering `/rectify/[id]` and terminated on leaving. `tz-source.ts` fetches `GET /api/rectify/tz-segments` per place (source `server`, one data set for both runners = parity) and falls back to the browser's own `buildTzSegments` when offline (source `browser`, a visible "civil-time data differs" note when the recorded `tz_source.hash` differs).
Server: `worker_threads` worker (`rectify/worker.ts`), `resourceLimits: { maxOldGenerationSizeMb: 512 }`, one running derive per process (`max_concurrent`), per user `per_user.concurrent` and `per_user.jobs_per_day` (counted per local day of the owner's zone from the `audit_events` rows of action `rectify.derive` by `user_id` and `created_at`, no new table and no JSON query; `shortcut:` across a DST change the day boundary may be an hour off), a timer at `max_job_seconds`. The route answers `inline` when the estimate is under `ESTIMATE_THRESHOLDS.server_inline_ms`, else creates a job (in-memory registry in `jobs.ts`; a job dies with the process; finished jobs are kept 10 minutes then dropped; a result is returned once and again until dropped). The worker file works in three places and R2 proves all three: vitest (a TS worker under the test loader), `tsx src/main.ts` (e2e), `node dist/main.js` (Docker: add the entry `rectify-worker` to `build.mjs`; verify with `docker build` and a smoke call on OrbStack).

## 8. The compute setting

- **Operator** (`apps/server/src/config.ts`, parsed with the existing `optionalFlag`/integer helpers, problems reported like the others, defaults from `DEFAULT_COMPUTE_OPERATOR`): `SESHATLAS_COMPUTE_SERVER_ENABLED` (default `true`), `SESHATLAS_COMPUTE_SERVER_MAX_JOB_SECONDS` (60), `SESHATLAS_COMPUTE_SERVER_MAX_CONCURRENT` (1), `SESHATLAS_COMPUTE_SERVER_PER_USER_CONCURRENT` (1), `SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY` (50, an agent default). Names are `COMPUTE_ENV` in `types.ts`. `config.compute: ComputeOperator`.
- **Person:** `settings.compute: { server: boolean }`, optional in the settings document (absent = `DEFAULT_COMPUTE_PERSON`, on), added to `settingsFields` in `domain/settings.ts`; `PUT /api/settings` takes it like any group. It can be turned on while the operator forbids (the stored intent survives), but `available` is the AND.
- **Where capabilities are exposed:** `GET /api/rectify/capabilities` (`RectifyCapabilities.compute.server`): `available = operator_enabled && person_enabled`, plus the limits. The server runner appears in `runners` only when available. **Not** the session response (shared, hot); the SPEC proposal S2 names the alternative.
- **Enforcement is server-side:** every server derive/estimate checks the AND and answers `COMPUTE_DISABLED`; the web hiding the runner is a courtesy. Cheap routes (cases, packs, tz-segments, summary) work either way. The browser writes the summary back with `PUT summary`.
- **SPEC:** the edits are NOT authorised. This setting is a deviation from SPEC 14.8 and 5.13 recorded in ADR-0101; `docs/handoffs/mre-spec-proposal.md` has the exact text (S1 to S6).
- **Honest privacy note** (web copy, U8): browser compute sends no derive input to a compute path or its logs, but the saved case lives on the server either way.

## 9. i18n

Prefix `rectify.` for every UI string of the section; nav `nav.rectify` (shell area, S3); error strings `error.<CODE>` (ops area, S1). Question wording is **pack data** (`text`, `why`, `help` per locale), not catalog strings (P4).
Lazy areas (registered once by S3 in `LAZY_AREAS`, `MessageKey`, and the zh-TW `import.meta.glob` exclusion plus `LAZY_ZH_TW`, with stub files so the types exist and typecheck is green from day one):

| Area (key in `LAZY_AREAS`) | Files (`en/`, `zh-CN/`, generated `zh-TW/`) | Key prefix | Owner | Loaded by |
|---|---|---|---|---|
| `rectify` | `rectify.ts` | `rectify.` (shell: tabs, list, saved status, meter, caveat, estimate/warning words shared by screens, compute switch) | U0 (S3 creates it) | `routes/rectify/+layout.ts` and the settings page |
| `rectifyStart` | `rectify-start.ts` | `rectify.start.` | U1 | `/rectify` |
| `rectifySetup` | `rectify-setup.ts` | `rectify.setup.` | U2 | `[id]/setup` |
| `rectifyRun` | `rectify-run.ts` | `rectify.run.` (warning, estimate, progress, cancel, unavailable reasons) | U3 | `[id]/+layout.ts` |
| `rectifyQuestions` | `rectify-questions.ts` | `rectify.q.` | U4 | `[id]/questions` |
| `rectifyCandidates` | `rectify-candidates.ts` | `rectify.cand.` | U5 | `[id]/candidates` |
| `rectifyReview` | `rectify-review.ts` | `rectify.review.` | U6 | `[id]/review` |
| `rectifyAdopt` | `rectify-adopt.ts` | `rectify.adopt.` | U7 | the adopt dialog |
| `rectifySoft` | `rectify-soft.ts` | `rectify.soft.` | SO6 | candidates, when soft is on |

Rules: (1) a brief edits **only its own** `en/<file>.ts` and `zh-CN/<file>.ts`; a word it needs from another area is a duplicate key under its own prefix (cheap). (2) The generated `zh-TW` file of an area is produced by `corepack pnpm i18n:zh-tw`; commit only your own area's `zh-TW` file and leave other files the generator touched (they belong to their owners). (3) zh-CN is hand-written and complete, with the P2 discipline of section 11.2. (4) UI strings are mechanics: where the data came from, what is held or not, what it costs. They never say what an event, a house, a palace or a 十神 means. (5) `help` terms for Beginner mode: U-briefs may add `help.app.rectify-*` terms to the existing `help` area **only through U0** (one owner of that file for the section). (6) zh-CN wording of the section goes to `docs/WORDING-REVIEW.md` (U0 appends once at the end of W5).

## 10. The briefs

**Format.** `ID`, title, **model** (haiku/sonnet), **owns**, **needs** (briefs whose merged output it uses; "sig" means only the signature in section 3, so it can run in the same wave), **deliver**, **tests**, **accept**, **commit** (Conventional Commit scope). Every brief: reads `docs/AGENT-RULES.md`, this file and the plan sections it names; commits with explicit paths and the trailer `Co-Authored-By: Claude Code <noreply@anthropic.com>`; runs `corepack pnpm exec biome check --write <own paths>`, the package typecheck and its focused tests (`cd <pkg> && corepack pnpm exec vitest run <path>`); writes `docs/handoffs/mre-<ID>-status.md` (under 40 lines) and, where listed, an ADR. Nobody spawns agents. A brief that cannot meet "accept" stops and reports, it does not weaken the test.

### 10.0 The waves at a glance

| Wave | Briefs (model) | Needs from earlier |
|---|---|---|
| W1 seams | S1 routes+stubs (sonnet), S2 tables+0012 (haiku), S3 web skeleton (sonnet), S4 compute setting (sonnet) | the architect commit |
| W2 | K1 interval/civil/sun (sonnet), K2 pillars (sonnet), K3 angles (sonnet), D1 cases CRUD (sonnet), D2 trash/versions/summary (sonnet), D3 mirror/backup/purge (sonnet), P1 pack adapter (sonnet) | D1, D3, D2 need S1, S2 (D2 needs D1's first commit `store.ts`) |
| W3 | E1 predicates, E2 derive, E3 questions, E5a golden generator, P2 default pack (all sonnet), B1 browser spike (sonnet), X1 boundary tests (haiku) | E1 needs K1-K3; E2 needs E1 (signature) and K1-K2; E3 needs E1; P2 needs P1; B1 needs K1-K3 |
| W4a | E4 conflicts, E5b property tests, R3 estimator (sonnet), R4 chooser (haiku), A1 adopt core (haiku) | E4 needs E2, E5a; E5b needs E2-E4, E5a; R3 needs E2, K1-K3 |
| W4b | E6 pack reading (first), R2 server runner, R1 browser runner, A2 adopt server, U0 web stores (all sonnet) | E6 needs P1, P2, D1; R2 needs S4, R3, R4, E2, E6; R1 needs B1, E2, R3, R4; A2 needs A1, D1, D2; U0 needs S1, S3, R1, R3, R4, D1 |
| W5 | U1-U7 (sonnet), U8 (haiku); then T1, T2 (sonnet) | U0; U7 needs A2; T1 needs U1-U6, T2 needs U7, T1 |
| W6 | SO1-SO6, C1 (sonnet), DOC (haiku) | SO2-SO4 need SO1, K3; SO5 needs E2, SO2-SO4; SO6 needs SO5, U2; C1 needs U5 |
| W7 | Z1, Z2, Z3 (sonnet), Z4 (haiku) | everything |

### Wave W1: seams (4 briefs, parallel; they touch disjoint shared files)

- **S1** Route contract and server stubs. *sonnet.* Owns `api/routes-rectify.ts`, spread line in `api/routes.ts`, `errors.ts` (4 codes), `apps/server/src/rectify/routes.ts` + stub files `capabilities.ts cases.ts case-trash.ts revisions.ts summary.ts pack.ts derive.ts adopt.ts` (each exports `xxxHandlers = { ... } satisfies Partial<Handlers>` whose handlers throw `new AppError('NOT_FOUND', { detail: 'not implemented yet' })`), one spread line in `app.ts`, web `lib/errors.ts` + `i18n/{en,zh-CN}/ops.ts` (4 strings; run `i18n:zh-tw`). Deliver: the 22 routes of section 6 with the exact `errors` lists. Tests: route-table test (every key has a handler; all are session/CSRF as listed; none is in the MCP surface), `api/path.test.ts` still green, a server test that each stub answers 404 until replaced. Accept: `corepack pnpm check` green. Commit: `feat(core): MRE route contract and server stubs (MRE.2 S1)`.
- **S2** Tables and migration. *haiku.* Owns `db/schema.ts` (appended section), `drizzle/0012_*`, `drizzle/meta/*`. Deliver: section 5 verbatim, the lock procedure. Tests: `src/db/migrate.test.ts` still passes; a new test inserts a case, a revision, deletes the case (revisions cascade) and sets `entity_id` null by deleting an entity. Accept: `corepack pnpm portability` and `check` green; the SQL has no ALTER. Commit: `feat(server): MRE case tables and migration 0012 (MRE.2 S2)`.
- **S3** Web seams. *sonnet.* Owns `routes/rectify/` skeleton (every route of section 2.3 as a stub page that renders its screen name and an `EmptyState`), `[id]/+layout.ts` (loads areas), `lib/i18n/catalogs.ts` (the 9 areas of section 9, `MessageKey` union, glob exclusion, `LAZY_ZH_TW`), stub area files in en/zh-CN (`export default {} as const` / `satisfies Catalog<typeof en>`), `nav.rectify` (+ an icon from `Icon.svelte`, adding one only with a reason) in `AppShell.svelte`, `isApi` exclusion in `service-worker/index.ts` (D-OFFLINE). Tests: `catalogs.test.ts`, the layout test, a test that `/api/rectify/` is not cached. Accept: `check` green; the nav entry shows in en, zh-CN, zh-TW at 390 px without overflow. Commit: `feat(web): MRE route and catalog skeleton (MRE.3 S3)`.
- **S4** Compute setting. *sonnet.* Owns `config.ts` compute group, `domain/settings.ts` `compute`, `rectify/capabilities.ts`, a helper `computeAvailable(app, userId): { available; operator_enabled; person_enabled; reason }` in `rectify/capabilities.ts`. Tests: config parsing (defaults, bad values reported), settings round trip (PUT keeps it, an old document without it parses), capabilities for operator on/off x person on/off, logged-out is 401. Accept: section 8 exactly; the env names read from `COMPUTE_ENV`. Commit: `feat(server): MRE compute setting and capabilities (MRE.2b S4)`.

### Wave W2: kernels, storage, pack adapter (7 briefs, parallel)

- **K1** Intervals, civil time, sun. *sonnet.* Owns `rectify/interval/`, `civil/`, `sun/`. Deliver: section 3 signatures; `buildTzSegments` handles pre-1900 seconds where Intl gives them (else minute rounding recorded as a `shortcut:` comment, as `time.ts` does). Tests: algebra property tests (seeded `mulberry32`; idempotence, De Morgan, measure additivity); `variantSegments`/`utcToLocal`/`localToUtc` differential against `zonedTimestamp` across KL 1982 and Shanghai 1986-91 folds and gaps and the 1582 gap; `sunriseSunset` against `astronomy-engine` `SearchRiseSet` directly and polar day/night at 70 N; `sunStateIntervals` twilight edges. Accept: Node differential tests pass; no `node:` import; the three folders export through their barrels. ADR-0102 (shared with K2, K3: K1 writes it, K2/K3 append a section in their status files instead). Commit: `feat(core): MRE kernels - intervals, civil time, sun (MRE.0 K1)`.
- **K2** Pillar segmenter. *sonnet.* Owns `rectify/pillars/`. Deliver: `pillarSegments` and the helpers on the instant axis for a given offset segment list and school (子时 both conventions, 真太阳时 via `trueSolarShiftSeconds` semantics, year divide), without calling `baziFacts` per sample (the point is speed: about 5 µs per sample budget). Tests: **the differential test**: for 5,000 seeded instants spread over 1900-2030 and several places, the segment containing the instant gives the same four pillars as `baziFacts`; every segment boundary instant and the second before it are checked; 子时 and 真太阳时 on/off; the plan 3.3 recurrence table reproduced (median civil days per pillar combination, within the stated figures; a 节 inside a day may add a few). Accept: zero mismatches; timing note in the status file. Commit: `feat(core): MRE pillar segmenter (MRE.0 K2)`.
- **K3** Angle kernel. *sonnet.* Owns `rectify/angles/`. Deliver: GMST via `astronomy-engine` `SiderealTime`, ASC/MC closed forms, `signIntervals` (root-finding, bisect to 500 ms), `moonSignIntervals`. Tests: ASC/MC against the Swiss `houses()` (agreement 0.01 degree) on 2,000 seeded (instant, lat, lon), polar cases marked undefined and the differential test says where they agree; sign intervals checked by sampling inside and outside; Moon sign edges against `EphemerisBackend.body`. The Swiss backend is server-only: the test lives in `apps/server/src/rectify/angles-swiss.test.ts` (K3 owns that one file) and uses `createSwissBackend` as `learn/budget` tests do. Commit: `feat(core): MRE angle kernel (MRE.0 K3)`.
- **D1** Case repository and CRUD. *sonnet.* Owns `rectify/store.ts`, `cases.ts`. Deliver: `ownCase`, list (cursor on `updated_ms, id`), create, get, patch (section 6.1), answer merge with five-deep history and undo, `stale`, `answer_count`, size caps, audit. Tests: save to reload identical; edit answer 3 then undo gives the first state; history stops at five; another user's case is 404 on every route (a second user inserted directly); no title/answer in logs (capture the logger); `entity_id` of another user is `REFERENCE_INVALID`. Accept: `check` green for server. ADR-0103. Commit: `feat(server): MRE cases - repository, autosave, undo (MRE.2 D1)`.
- **D2** Trash, versions, summary. *sonnet.* Owns `case-trash.ts`, `revisions.ts`, `summary.ts`. Deliver: soft delete/restore/purge (tombstone + audit), revisions list/save/get/restore with `before_restore`, the `upgrade` revision rule, summary put with stale checks. Tests: purge removes revisions and leaves a tombstone; restore of a revision then undo; `max_revisions_per_case`; a summary from another engine version is refused. Commit: `feat(server): MRE case trash, versions and summary (MRE.2 D2)`.
- **D3** Mirror, backup, person purge. *sonnet.* Owns `rectify/mirror.ts`, `rectify/purge.ts`, additive hunks of `mirror/export.ts`, `mirror/import.ts`, `entities/purge.ts`, `views/entities.ts` (`cases_detached`), the web purge preview row. Deliver: section 4.8 and 6.4. Tests: mirror round trip (export, wipe, import, then `inputHash` of the rebuilt case equals the original; a stub hash function is enough until E2 lands: compare canonical JSON of answers and settings), order and report for a missing entity, a case file that fails Zod is refused by name, **a backup restored in a fresh data dir contains both tables**, purge preview counts equal purge counts, `title`/`notes` scrub, no personal data in the audit details. ADR-0104. Commit: `feat(server): MRE cases in the mirror, backup test, person purge detaches cases (MRE.2 D3)`.
- **P1** Pack adapter. *sonnet.* Owns `rectify/pack/`, additive hunks in `packs/context.ts`, `packs/check-other.ts`. Deliver: section 4.7: parsers, `rectifyDataIssues`, `buildQuestionPack`, hash, choice helper, the `rectification` adapter registered, the hook in `checkMethod`. Tests: valid and invalid fixtures per refusal code (under `fixtures/packs/invalid/rectify-*` and `valid/`); two packs coexist; an `adapter: rectification` pack with `input_kind` other than `questionnaire` is refused; the unknown-key case proves "a pack cannot ship code". Accept: `corepack pnpm check` incl. `schemas:check` green (no `schemas/` change). ADR-0105. Commit: `feat(core): MRE question-pack adapter and validator (MRE.4 P1)`.

### Wave W3: engine, spike, default pack (7 briefs)

- **E1** Predicates. *sonnet.* Owns `rectify/predicates/`. Needs K1-K3 (merged). Deliver: `evaluateHard` for the 12 kinds using the kernels, `resolveMargin`, `acceptsValue`, `predicateRequires`. Tests: per kind, sample instants inside and outside the intervals recomputed from the production providers; margins widen and `guess` returns null; a value kind the predicate does not take is refused; the type test that a `SoftEvaluation` cannot reach `PruneInput` stays green. Commit: `feat(core): MRE hard predicates (MRE.1 E1)`.
- **E2** Derive. *sonnet.* Owns `rectify/engine/` (not `golden.test.ts`). Needs E1 (sig), K1. Deliver: `derive`, `variantsOf`, `variantKey`, search-space construction (`effectiveRange`), per-variant intersection, clustering into windows, `local` clocks, meter, audit, low-input per 6.2 (the five states), `inputHash` and `canonicalJson`, hooks/checkpoints, `DeriveResult` Zod-valid. Soft stage entry point returns `windows` unchanged plus `support: undefined` until SO5. Tests: the 6.2 table (nothing, year only, 时辰 only, pillar only, place only) never errors and never blocks; the same answers in any key order give byte-identical output (`canonicalJson`); `input_hash` rules of 4.9 (excluded and included fields, each tested by changing it); progress and checkpoints fire; a pre-aborted hook yields `CANCELLED`. Commit: `feat(core): MRE derive and low-input behaviour (MRE.1 E2)`.
- **E3** Next question. *sonnet.* Owns `rectify/questions/`. Needs E1, K1. Deliver: gain over the hard-pruned set (uniform measure over feasible minutes), `effective_gain = reliability x gain`, `rank = effective_gain / effort`, ties by pack order then id, `applies_when`, hidden under `GAIN_EPSILON_BITS`, documents separate (`settleList`), soft questions only when no hard question clears epsilon. Tests: hand-computed gain for a two-option partition; deterministic order; a question whose `applies_when` fails is hidden; documents never in `next_questions`. Commit: `feat(core): MRE question selection by information gain (MRE.1 E3)`.
- **E5a** Golden people generator. *sonnet.* Owns `rectify/testing/golden.ts` (+ test). Deliver: seeded (`GOLDEN_SEED`) people with a true instant, place, gender, and **true facts computed from the production providers** (`baziFacts`, `zonedTimestamp`, `trueSolarShiftSeconds`, `EphemerisBackend`, `SearchRiseSet`), plus a degrader producing subsets in several orders, plus a deliberately false fact maker. Tests: determinism; the facts match the providers; coverage of KL 1982, Shanghai 1986-91 and polar births. No `Math.random` (guard). Commit: `test(core): MRE golden synthetic people (MRE.1 E5a)`.
- **P2** Default pack and authors' guide. *sonnet.* Owns `packages/packs/methods/rectification-default/**`, `packages/packs/rectification.test.ts`, `docs/RECTIFICATION-PACKS.md`. Needs P1. Deliver: `method.yaml` (id `rectification-default`, `publisher: builtin`, MIT/CC0 note as other built-ins), `questions.yaml` (documents, date, time_of_day, place, chart_facts, circumstances: only what the 12 hard kinds can do; en and zh-CN hand-written and complete; zh-TW converted from zh-CN once with the OpenCC `s2twp` converter the catalog generator uses, committed as data and noted in `source` as machine converted and unreviewed), `schools.yaml` (common, late-zi-same-day, lichun year, true solar; margins), no `techniques.yaml`. The wording follows P2 (section 11.2): "why asked" is arithmetic only. Tests: the pack installs through `installPackFiles`, validates with zero warnings, every question's value kind is accepted by its predicate, every locale present, P2 lint (`guides/p2.ts` word lists) clean in en and zh-CN. `build.mjs` already copies `methods`. Commit: `feat(packs): built-in rectification question pack (MRE.4 P2)`.
- **B1** Browser spike. *sonnet.* Owns `e2e/harness/mre-parity/**`, `e2e/tests/mre-parity.spec.ts`, the firefox project in `playwright.config.ts`, `docs/handoffs/mre-spike-status.md`. Needs K1-K3. Deliver: esbuild (`platform=browser`, esm, minified; add `esbuild` as a devDependency of `@seshatlas/e2e` with the version of `apps/server`) bundles of the kernels, `lunar-typescript`, `astronomy-engine` and (lazy) `iztro` into a module worker; a seeded battery (500 cases per kernel, `mulberry32`) run in Node (golden JSON) and in Chromium, WebKit (`E2E_WEBKIT=1`), and Firefox if installable (`corepack pnpm --filter @seshatlas/e2e exec playwright install firefox`; report "not run" if it fails); whole-second boundaries exact, root-found within 1000 ms; bundle sizes raw and gzip per chunk; the benchmark prototype timing each unit cost in each engine and under CDP CPU throttling 4x in Chromium; a finding if a library fails in an engine. Accept: parity passes in every available engine or the failures are listed with the kernel and case; the sizes are compared with SPEC 14.6. Commit: `test(e2e): MRE kernel parity across browsers, bundle sizes, benchmark (MRE.0 B1)`.
- **X1** Boundary tests. *haiku.* Owns `rectify/boundary.test.ts`. Deliver the P-rule tests of section 11 as executable checks: no `node:` or `@seshatlas/core/node` import under `rectify/`; no `Date.now`/`new Date()`/`performance.now` outside the injected-clock sites listed in the test (`estimate/` takes `now`); no `Intl` outside `civil/`; the MCP tool list and `mcpRoutes` contain nothing named rectify/case; no route of `routes-rectify.ts` accepts a bearer token (all `auth: 'session'`); P2: a deny-list test over the `rectify*` catalog areas and the built-in pack for sentences that pair an event or house word with a meaning verb, using the `guides/p2.ts` lint (skipped for areas that do not exist yet; it becomes strict as areas land). Commit: `test(core): MRE boundary rules - isomorphic, P1, P2, P10 (MRE.1 X1)`.

### Wave W4: conflicts, tests, runners, estimator, adopt, pack reading (10 briefs; start 4a first)

4a (core and pure): **E4**, **E5b**, **R3**, **R4**, **A1**. 4b (server and web, after 4a is merged): **E6**, **R1**, **R2**, **A2**, **U0**.

- **E4** Conflicts. *sonnet.* Owns `rectify/conflicts/`. Needs E2. Deliver: when the result is empty, the smallest set (size 1, then 2, ... up to `maxSet` = 4) of answers whose removal makes the feasible set non-empty, by leave-one-out over a fast `feasible` function; `likely_causes` from which variant dimension (civil, school) would make it non-empty. Tests: a deliberately false fact (E5a) is named and "ignore" restores the truth; no crash with 200 answers (bounded work); deterministic order. Commit: `feat(core): MRE contradiction finder (MRE.1 E4)`.
- **E5b** Property tests. *sonnet.* Owns `rectify/engine/golden.test.ts`. Needs E2, E3, E4, E5a. Deliver the section-11 properties: the truth stays inside the windows for true degraded subsets; adding a true fact never grows the feasible measure; any order gives byte-identical output; question selection deterministic; low-input table. Commit: `test(core): MRE golden-case properties of the hard-fact engine (MRE.1 E5b)`.
- **R3** Estimator. *sonnet.* Owns `rectify/estimate/`. Needs E2 (`effectiveRange`), K1-K3. Deliver section 7.3. Tests: its acceptance bars; monotonicity; thresholds; `now` injected. Commit: `feat(core): MRE estimate and benchmark (MRE.2b R3)`.
- **R4** Runner chooser. *haiku.* Owns `rectify/runner/`. Deliver `chooseRunner`, `planDerive`, the unavailable mapping. Tests: table over operator/person/runner order x `requires`. Commit: `feat(core): MRE runner chooser and unavailable reasons (MRE.2b R4)`.
- **A1** Adopt core. *haiku.* Owns `rectify/adopt/`, `domain/entity.ts` `reliability`, `domain/parity.test.ts`. Deliver section 3 adopt functions; `reliability: z.enum(['AA','A','B','C','DD','X','XX']).optional()` on `EntityBirth`; parity test row. Tests: parity with `schemas/entity.v1.json`; `defaultAdoptTime` inside the window and a multiple of 5 minutes (a window narrower than 5 minutes takes its middle); `isDocumentedBirth` cases. Commit: `feat(core): MRE adopt helpers and EntityBirth.reliability (MRE.5 A1)`.
- **E6** Engine reads packs. *sonnet.* Owns `rectify/pack-choice.ts`, `rectify/pack.ts`. Needs P1, P2, D1. Deliver: `activePackRef`, `loadQuestionPack(app, ref)` (cached by ref+hash), `GET /api/rectify/pack`, `PUT /api/settings` accepting the `rectification` adapter in `method_packs.active`, D1's create using it, `stale: ['pack']` when the case's hash differs. Tests: two packs coexist and the person's choice changes the questions, not the engine; a pack update makes old cases stale; the recorded pack is served by `?ref=`. Commit: `feat(server): MRE active pack and pack route (MRE.4 E6)`.
- **R2** Server runner and routes. *sonnet.* Owns the files of section 2.2 under R2. Needs S4, R3, R4, E2. Deliver section 7.5 and the routes of section 6 (estimate, derive, job, cancel, tz-segments); quotas from `audit_events`; the server benchmark at boot; `build.mjs` entry. Tests: parity with the in-process `derive` on E5a cases; `COMPUTE_DISABLED` for operator-off and person-off; `COMPUTE_TOO_LARGE`; `COMPUTE_BUSY` with `Retry-After`; cancel terminates and frees the slot; time budget; per-user and daily quota; job of another user is 404; **the worker runs under vitest, tsx and the Docker image** (`docker build` per `deploy/`, smoke call). ADR-0107. Commit: `feat(server): MRE server runner, jobs, quotas, estimate route (MRE.2b R2)`.
- **R1** Browser runner. *sonnet.* Owns `lib/rectify/runner/`. Needs B1 findings, E2, R3. Deliver section 7.5 browser half: worker, client (start, progress, cancel, heartbeat watchdog), `tz-source.ts`, on-device benchmark once per session. Tests: a jsdom/worker-shim unit test of the state machine (ready, progress, silence 10 s -> `WORKER_LOST`, cancel -> `terminate`); the real-browser check is B1's harness plus T1. Commit: `feat(web): MRE browser worker runner (MRE.2b R1)`.
- **A2** Adopt server. *sonnet.* Owns `rectify/adopt.ts`. Needs A1, D1, D2. Deliver: `adopt` (the entity's birth gets `datetime` = `birth_time`, `time_known: approximate`, `reliability: C`, `source` from `adoptSource`, `tz` and `location` only if ticked, `birth_lunar` and the chart caches refreshed exactly as `patchEntity` does, `case.status = adopted`, a revision `adopt` holding `previous_birth`), refusal rules (`birth_time` outside the window, an `exact`/documented current birth without the typed `confirm_replace` = `shortId(entity.id)`), `adopt/undo` (restores `previous_birth` from the newest `adopt` revision, case back to `open`). Tests: never overwrites a documented value without the confirm; restore round trip; the person page's chart cache is refreshed; audit has counts only; a case with no entity is `NO_ENTITY`. ADR-0108. Commit: `feat(server): MRE adopt with provenance and restore (MRE.5 A2)`.
- **U0** Web case store and shared pieces. *sonnet.* Owns the files of section 2.3 under U0. Needs S1, S3, R1, R3, R4, D1. Deliver: the case store (load, autosave with a quiet "Saved" region, per-answer patch, undo, ignore, revisions on leave), the run store (`run.svelte.ts`: pick runner by `planDerive`, estimate, level, auto-run under 1 s, progress, cancel, summary write-back, stale handling, offline/disabled states), the shell layout with tabs, `Meter` (with a screen-reader summary), `SavedStatus`, `CaveatNote`, `EstimateBox`, the `rectify` area strings, `help.app.rectify-*` terms. Tests: store unit tests with a fake client and fake runner; autosave debounce and failure message; component tests; axe on the layout. ADR-0109 (the web layering). Commit: `feat(web): MRE case store, run store and shared pieces (MRE.3 U0)`.

### Wave W5: screens and e2e (8 + 2 briefs; screens in parallel, e2e after)

All screens: keyboard complete, WCAG 2.2 AA, 390 px, no colour-only meaning, en/zh-CN/zh-TW, component tests beside the code, `axe` in each state in a component or e2e test, **no sentence saying what anything means (P2)**. A screen shows, for every number, where it came from.

- **U1** Start (`/rectify`). *sonnet.* One honest paragraph (plan 3.1 and 3.2 in plain words), the case list (title, summary, stale mark, trash view), New case (optional person link). Commit `feat(web): MRE start screen (MRE.3 U1)`.
- **U2** Set-up. *sonnet.* Range (solar or 农历, via `GET /api/birth/lunar-to-solar`; 20-year default; warnings at 20 and 60), up to 5 places (name, lat, lon, tz picker), gender, civil-time variants, schools (from the pack presets), runner order, soft toggle (hidden until SO6). Commit `feat(web): MRE set-up screen (MRE.3 U2)`.
- **U3** Run panel. *sonnet.* `RunPanel`, `EstimateWarning` (where it runs, battery warning, cancelling loses nothing), the three levels, the strong confirm with narrowing offers and the server option, `RunProgress` with remaining time and Cancel, `UnavailableList` with the plain reasons, lost-worker message. Commit `feat(web): MRE run panel - warning, estimate, progress, cancel (MRE.3 U3)`.
- **U4** Questions. *sonnet.* One question at a time by gain, "why asked" always visible (via Hint/toggletip where a term needs help), Skip / I don't know / Prefer not to say, the documents group, the meter, the low-input guidance (what is missing and which answer would bound the search). Commit `feat(web): MRE questions screen (MRE.3 U4)`.
- **U5** Candidates. *sonnet.* Windows list (date, local clock range per civil variant, school variants, answers that pruned), headline "N windows; narrowest X, widest Y", conflicts with "ignore this answer", "what would settle it", select, unavailable techniques, tables-only compare (C1 adds charts). Commit `feat(web): MRE candidates screen (MRE.3 U5)`.
- **U6** Review. *sonnet.* Answers by category with edit, clear, skip, ignore, undo; the live diff "feasible time X to Y, windows N to M" (only when the estimate level is `auto`, else a button); the audit column (pruned / ranked / inert, with the reason code worded). Commit `feat(web): MRE review screen (MRE.3 U6)`.
- **U7** Adopt dialog and provenance. *sonnet.* Needs A2. The dialog states exactly what will be written; time picker inside the window (default middle, labelled "a time inside the window, not a measured time"); tz/location ticks; typed confirm; result with Restore; the person page shows the source and `reliability` of a rectified birth (additive in `lib/entities/`). Commit `feat(web): MRE adopt dialog and provenance on the person page (MRE.5 U7)`.
- **U8** Settings. *haiku.* `ComputeSection` (the switch, operator lock shown when `available` is false because of the operator, the honest privacy note), a line pointing to the existing Method packs list for choosing the rectification pack, one mount line. Commit `feat(web): MRE compute switch in Settings (MRE.2b U8)`.
- **T1** e2e flow. *sonnet.* After U1-U6. Owns `e2e/harness/mre.ts` and `mre-flow`, `mre-review`, `mre-resume`, `mre-runners` specs: create a case, answer through the UI, windows shrink, edit an answer and the diff updates, reload resumes the same screen, cancel works, `SESHATLAS_COMPUTE_SERVER_ENABLED=false` hides the server runner and a browser-capable case still derives, a worker killed mid-run shows the lost message. Chromium, WebKit when `E2E_WEBKIT=1`. Commit `test(e2e): MRE flow, review, resume, runners (MRE.3 T1)`.
- **T2** e2e adopt, privacy, a11y. *sonnet.* After U7, T1. `mre-adopt` (documented value needs the typed confirm; Restore), `mre-privacy` (no case in any export: bundle, clipboard, file, MCP; nothing in the service-worker cache; logs have no data), `mre-a11y` (axe in all states and the five modes of `m85-a11y`: forced colours, 390 px, 200% text, zh-TW dark). Commit `test(e2e): MRE adopt, privacy and accessibility (MRE.3 T2)`.

### Wave W6: soft evidence, compare, docs (8 briefs)

- **SO1** Techniques schema and built-in table. *sonnet.* Owns `rectify/soft/index.ts`, `soft/techniques/`, `packages/packs/methods/rectification-soft/**`. Deliver: the loader for `techniques.yaml`, the scoring types, a minimal sourced built-in table (each rule with `source`, off until enabled; **every table row's source is a named, citable text or the row is not shipped**), the P2 line (`rule of pack X, source Y; techniques not validated` in the UI). Tests: invalid fixtures; the sentence check of X1 becomes strict. Commit `feat(core): MRE technique tables (MRE.6 SO1)`.
- **SO2** Western techniques. *sonnet.* Owns `soft/western/`. Transits to ASC/MC, secondary progressions, solar arc, using `ephemeris.astronomy` (browser capable) or `ephemeris.swiss` (declared per technique, `accepts` with budget). Closed forms through K3. Commit `feat(core): MRE western soft techniques (MRE.6 SO2)`.
- **SO3** 紫微 technique. *sonnet.* Owns `soft/ziwei/`: 流年 四化 palace hits per 时辰 using `ziweiFacts` on survivors only, cached by (date, 时辰, gender, school, pack hash), capped by `max_charts` and reporting `charts.skipped`. Commit `feat(core): MRE ziwei soft technique (MRE.6 SO3)`.
- **SO4** 八字 technique. *sonnet.* Owns `soft/bazi/`: 大运 and 流年 relations from `baziFacts`. Commit `feat(core): MRE bazi soft technique (MRE.6 SO4)`.
- **SO5** Support, control, hold-out. *sonnet.* Owns `soft/support/` and the soft stage of `derive` (a hook point E2 left): per window `{held, tried}`, the same counts for windows shifted every 20 minutes either side (the control), the hold-out guard (drop two events, did the ranking hold), `support` filled, **no soft rule reaches the prune path** (type-level and a test that the windows' time ranges are identical with soft on and off). Per-technique runner parity. Commit `feat(core): MRE soft support, shifted-window control, hold-out (MRE.6 SO5)`.
- **SO6** Soft UI. *sonnet.* Owns `lib/rectify/soft/`, area `rectifySoft`, the soft toggle in U2's setting (additive, U2 leaves a labelled slot): the always-present caveat, support shown as counts, the control and the hold-out result, "rule of pack X, source Y; techniques not validated", technique availability. Commit `feat(web): MRE soft evidence panel (MRE.6 SO6)`.
- **C1** Compare with charts. *sonnet.* Owns `lib/rectify/compare/`. Two or three windows side by side: pillars, 紫微 palace summary, ASC/MC at the window ends, drawn with the M7 scenes (`SceneFigure`, `ChartWheel`) from the existing chart routes/providers on the middle of each window as an `approximate` birth; link to the Learn section for a term if `/learn` exists (it does). Charts only the compared windows. Tests: DOM snapshot of the compare view; link present. Commit `feat(web): MRE compare with chart pictures (MRE.7 C1)`.
- **DOC** Docs. *haiku.* Owns the ADRs not written by briefs, `docs/handoffs/mre-status.md` (the index of the briefs' status files), the Learn/README-free cross links (**not** README.md or SPEC.md), `docs/WORDING-REVIEW.md` append for zh-CN, `docs/OPEN-QUESTIONS.md` append for section 12. Commit `docs: MRE status index, wording review and open questions (MRE DOC)`.

### Wave W7: review and hardening (4 briefs)

- **Z1** Security and privacy review. *sonnet.* Reads every route and log line: uid scoping on all 22 routes with a second user, no data in logs and audit, CSRF, body bounds, derive input bounds (the server builds the input; a client cannot send one except `windows` and `tz`, both bounded and validated), SW cache, purge preview equals purge, no case in any export, no MCP exposure, the worker cannot be driven to read files. Findings with fixes. ADR-0112. Commit `fix(server): MRE review fixes (MRE Z1)`.
- **Z2** Accessibility sweep. *sonnet.* Repeat the `m85-a11y` method on `/rectify`: matrix of modes by states, keyboard, focus under sticky bar, reflow, targets, live regions of progress and saved status, screen-reader summary of the meter. Fixes. Commit `fix(web): MRE accessibility sweep (MRE Z2)`.
- **Z3** Pilot and numbers. *sonnet.* Runs the full e2e in every available engine, the parity battery once more, and the estimator bars; measures the real hard-phase time for 20 and 60 years on this machine; writes the numbers (not claims) to `docs/handoffs/mre-z3-status.md`. Owner pilot case instructions. Commit `docs: MRE measured numbers (MRE Z3)`.
- **Z4** Close. *haiku.* `corepack pnpm check` green, uncommitted leftovers swept per AGENT-RULES, status index current, the list of owner questions (section 12) final. Commit `docs: MRE closing status (MRE Z4)`.

## 11. Cross-cutting rules

1. **P1.** Nothing draws, shuffles, picks or samples. The grid, the clustering and the question order are deterministic. Test code uses `mulberry32` from `rectify/testing/prng.ts` (seeded, `GOLDEN_SEED`); `scripts/check-no-randomness.mjs` stays green; no export named `draw`, `shuffle`, `pick` or `random`.
2. **P2.** The app computes and never writes interpretation. No string of the app (catalog areas `rectify*`, the built-in pack's `text`/`why`/`help`, error messages) states what an event, a house, a palace or a 十神 means or implies. Soft rules appear only as `rule of pack X (source Y): held / not held`, the pack name and source filled from pack data, with "techniques not validated". "Why asked" explains arithmetic only ("it cuts the feasible time from about 14 h to about 6 h"). The `guides/p2.ts` word-list lint runs over every string in en, zh-CN, zh-TW (X1). A significator table that has no citable source is not shipped.
3. **P10.** Every write to a case has a human origin (cookie session, CSRF). Adopt needs a confirm step and writes provenance. There is no agent write path: no MCP tool, no bearer-token route, no LLM-assisted answer in v1 (if one is ever added its answers stay `pending`). A case appears in no bundle, composer, clipboard, file export or MCP response (T2 proves it).
4. **Hard vs soft by type.** A hard predicate returns a `HardEvaluation` (intervals); a soft one a `SoftEvaluation` (a count). `PruneInput` accepts hard only; a test with `@ts-expect-error` (in `types.test.ts`) guards it, and SO5 adds the behavioural twin (soft on/off leaves the time ranges identical). `guess` confidence never prunes.
5. **A pack cannot ship code.** The Zod grammar is the whole language: strict objects, closed `kind` unions, numbers with bounds, ids matching fixed patterns, no free regex, no expression, no path, no URL that is fetched. `applies_when` is a closed object. Strings are inert text (control and bidi characters refused).
6. **Logging.** Counts, durations and codes only (6.2). No answers, titles, notes, names, places, tz strings, windows or `input_hash` of a person in a log line or an audit detail. Reviewed in Z1; a test captures the logger in D1, D3, R2 and A2.
7. **Isomorphic core.** `rectify/` imports no `node:` module and nothing from `@seshatlas/core/node`; no wall clock (`now` is injected); `Intl` only in `civil/`. The same files run in a Web Worker, a `worker_threads` worker and the web app. Every kernel is differential-tested against the production provider it mirrors, on seeded inputs, in Node; B1 repeats the battery in the browsers.
8. **Determinism.** Same `DeriveInput` gives byte-identical `DeriveResult` JSON: keys in a fixed order, arrays sorted by the rules in this file, ties by pack order then id, no `Map` iteration over unsorted keys.
9. **SQL.** Portable subset (section 5); new data access is `async` and goes through `store.ts`; no `json_each`/`json_extract`; counting JSON contents happens in TypeScript.
10. **Shared tree.** Edit only your paths; the seams of 2.4 are additive and re-read right before editing; biome only on your paths; `i18n:zh-tw` commits only your own area file; the schema lock for `schema.ts`; never `git add -A`.
11. **Amending `types.ts` / `api.ts`.** These are frozen. A brief that needs a change (an added optional field, a new constant, a fix) states it in its status file under "Contract changes needed" with the exact diff; the orchestrator applies it between waves with a haiku brief that edits only those two files and `types.test.ts`, then re-runs `corepack pnpm --filter @seshatlas/core typecheck`. Only additive, optional changes are accepted inside a wave; anything else waits for the wave boundary. Do not work around a type with a cast.
12. **Tests.** Colocated vitest in the owning package; web tests beside components; e2e in `e2e/tests/mre-*.spec.ts` with harness `e2e/harness/mre.ts`; every e2e test installs the clock rule of `m85-clock.ts` if it depends on "now". An e2e run that needs a browser not installed says so and skips that engine visibly.
13. **Commits.** Section 10's scope lines, explicit paths, the author identity of AGENT-RULES, trailer `Co-Authored-By: Claude Code <noreply@anthropic.com>`. Never push, never `--amend`, never commit `.codex/` or `.mcp.json`.
14. **Status and ADR.** Each brief writes `docs/handoffs/mre-<ID>-status.md` (what exists, what is deferred, numbers, "Contract changes needed", open questions) and, where section 10 names one, its ADR from the reserved numbers.
15. **Failure honesty.** A technique or runner that cannot run is listed unavailable with its reason; a result is never mixed across ephemerides (the capability set is in `input_hash`); a range over the cap is allowed with the warning, not refused; a contradiction is named, not an empty list.

## 12. What needs the owner afterwards

1. **SPEC edits S1 to S6** (`docs/handoffs/mre-spec-proposal.md`): the five compute variables, the person switch, the two case records, the 14.2 list, the 14.3 clause. Until then ADR-0101 records the deviation. Also say whether the capabilities report may stay a route of its own or must move into the session response.
2. **D-OFFLINE:** `/api/rectify/*` is not cached by the service worker (life events stay off the device's cache storage). Reverse it if "open my case offline" matters more.
3. **Wording review:** zh-CN and zh-TW of the whole section, and the pack question wording, go to `docs/WORDING-REVIEW.md` (machine-converted zh-TW has been read by nobody).
4. **Sources of the soft tables:** each significator rule needs a citable source; the owner (or a practitioner they trust) must approve the built-in `rectification-soft` rows before soft techniques are offered in a release. The research of plan 3.5 says they may be noise; the UI says so.
5. **Hardware and engines:** Firefox is not installed here (B1 tries; if it cannot, "not run"); a real phone (slowdown factor, battery, a killed worker) and real WebKit/Firefox screen-reader checks are manual (`docs/handoffs/m85-screen-reader-checklist.md` is the pattern).
6. **Pilot case:** the plan asks for a pilot on the owner's own case before UI polish (plan section 12); Z3 writes the steps.
7. **Defaults the architect chose that the owner may change:** `jobs_per_day` 50, server `max_job_seconds` 60, estimate band 0.6 to 2.5, `COMPUTE_DISABLED` as HTTP 403, auto-run threshold 1 s on the high end of the range, the window cap 500, no revision for every keystroke (five-deep history instead), last-write-wins on autosave.
8. **Legal prompt (not advice):** storing other people's birth and life-event data (family, clients) is a normal use here, the case is the owner's working note; whether that needs anything for a hosted service is the owner's call before any hosting.
9. **Order:** the plan's question 12 default was "after M7/M8"; they are built, so MRE ships before M9 and MU as the plan recommended. Say if it should wait.
