// MRE (milestone MRE, docs/ideas/mre-reverse-engineer.md): the types and Zod schemas that several briefs share.
// The contract that explains them is docs/handoffs/mre-contracts.md. Constants and schemas only: no logic.
// Pure and browser-safe (no node: import); the same module runs in a Web Worker, in a server worker thread and in the web app.
// Rules this file enforces by TYPE (contracts section 11): a hard predicate returns intervals, a soft one returns a score,
// and the prune path accepts only the first (`HardEvaluation`). Nothing here states what an event, a house or a palace means (P2).
import { z } from 'zod';
import {
  I18nObject,
  IanaTz,
  IsoDate,
  PackRef,
  ruleIssue,
  Sha256Hex,
  Timestamp,
} from '../domain/common.js';

// ------------------------------------------------------------------------------------------------ constants

/** Bumped by hand when a kernel or the derive logic changes what a case derives to; part of `input_hash`. */
export const RECTIFY_ENGINE_VERSION = '1.0.0';
/** Format id of the mirror file of a case (`cases/*.md` front matter `schema`). Not a JSON Schema file; the contract is the Zod below. */
export const RECTIFY_CASE_SCHEMA = 'seshatlas/rectify-case/v1';

/** Instants are UTC epoch MILLISECONDS (integers). Whole-second kinds compare exactly, root-found edges within `PARITY`. */
export const PARITY = Object.freeze({ root_found_tolerance_ms: 1000, bisect_ms: 500 });

export const RECTIFY_LIMITS = Object.freeze({
  /** The default search range, and the size above which the set-up screen shows a warning (20 years). */
  default_range_years: 20,
  /** Above this a stronger confirmation is shown whatever the estimate says: full 四柱 repeat about every 60 years. */
  confirm_range_years: 60,
  /** The span the libraries are measured over; a range outside it is refused (`VALIDATION_FAILED`, `RANGE_OUT_OF_SPAN`). */
  span: Object.freeze({ from: '1900-01-01', to: '2030-12-31' }),
  max_places: 5,
  max_answers: 200,
  /** Previous values kept per answer (so "undo this change" works without a revision per keystroke). */
  max_history: 5,
  max_title_chars: 200,
  max_notes_chars: 5000,
  max_text_answer_chars: 500,
  /** Windows listed in a result; the rest are counted (`windows_total`). */
  max_listed_windows: 500,
  /** Default cap on 紫微 charts per derive (about 2.4 s on a laptop). */
  default_max_charts: 240,
  max_variants: 96,
  /** A written summary cache is refused above this many bytes of JSON. */
  max_summary_bytes: 4096,
  max_revisions_per_case: 200,
  max_case_bytes: 262_144,
});

/** Thresholds of the warning ladder (contracts 7.4). The level is decided on the HIGH end of the estimate range. */
export const ESTIMATE_THRESHOLDS = Object.freeze({
  /** Under this a run starts by itself and the one-line estimate stays visible. */
  auto_ms: 1000,
  /** Over this the stronger confirmation (repeat the estimate, offer narrowing, offer the server) is shown. */
  confirm_ms: 30_000,
  /** The server answers inline under this estimate, else it starts a job. */
  server_inline_ms: 2000,
});
/** The range around the point estimate: low = point x low, high = point x high (tuned by MRE.2b within the stated test bar). */
export const ESTIMATE_BAND = Object.freeze({ low: 0.6, high: 2.5 });
export const BENCHMARK_BUDGET_MS = 200;

export const RUNNER_TIMING = Object.freeze({
  heartbeat_ms: 500,
  /** No message for this long while a job runs: the browser killed the worker. */
  silence_ms: 10_000,
  /** The engine yields (progress, heartbeat) at least this often while it works. */
  checkpoint_ms: 100,
});

/** A question whose best expected gain is under this many bits is hidden. */
export const GAIN_EPSILON_BITS = 0.05;

/** Test-only seeds and helpers live in `testing/`; this is the only place a number may be spelled for a golden case. */
export const GOLDEN_SEED = 20_261_106;

// ------------------------------------------------------------------------------------------------ ids

const slug = (max: number) =>
  z.string().regex(new RegExp(`^[a-z][a-z0-9_]{0,${max - 1}}$`), 'Invalid id');
export const QuestionId = slug(64);
export type QuestionId = z.infer<typeof QuestionId>;
export const OptionId = slug(40);
export type OptionId = z.infer<typeof OptionId>;
export const VariantId = slug(32);
export const PlaceId = z.string().regex(/^p[1-5]$/, 'Invalid place id');
export type PlaceId = z.infer<typeof PlaceId>;
export const TechniqueId = z.string().regex(/^[a-z][a-z0-9_.-]{0,63}$/);
export const RuleId = z.string().regex(/^[a-z][a-z0-9_.-]{0,63}$/);
/** An answer is keyed by its question id; a repeatable question (events) adds `#<n>`, counted from 1. */
export const AnswerKey = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,63}(#[1-9][0-9]{0,2})?$/, 'Invalid answer key');
export type AnswerKey = z.infer<typeof AnswerKey>;
/** Job id: a server job is an `Id`; a browser job is a counter text. */
export const JobId = z.string().min(1).max(64);
export type JobId = z.infer<typeof JobId>;

// ------------------------------------------------------------------------------------------------ capabilities and runners

export const CAPABILITY_IDS = [
  'kernel.pillars',
  'kernel.sun',
  'kernel.angles',
  'civil.tz',
  'chart.ziwei',
  'ephemeris.astronomy',
  'ephemeris.swiss',
] as const;
export const Capability = z.enum(CAPABILITY_IDS);
export type Capability = z.infer<typeof Capability>;

export const RUNNER_KINDS = ['browser-worker', 'server'] as const;
export const RunnerKind = z.enum(RUNNER_KINDS);
export type RunnerKind = z.infer<typeof RunnerKind>;

/** What each runner can do. `ephemeris.swiss` is native code: server only. A browser Swiss is not planned. */
export const RUNNER_PROVIDES: Readonly<Record<RunnerKind, readonly Capability[]>> = Object.freeze({
  'browser-worker': [
    'kernel.pillars',
    'kernel.sun',
    'kernel.angles',
    'civil.tz',
    'chart.ziwei',
    'ephemeris.astronomy',
  ],
  server: [...CAPABILITY_IDS],
});

// ------------------------------------------------------------------------------------------------ intervals

/** Half-open [start, end) of UTC epoch milliseconds. */
export const Interval = z
  .strictObject({ start: z.int(), end: z.int() })
  .refine((i) => i.end > i.start, {
    message: 'An interval ends after it starts',
    params: { code: 'INTERVAL_EMPTY' },
  });
export type Interval = z.infer<typeof Interval>;

/** Sorted, disjoint, non-adjacent (touching intervals are merged): the normal form every kernel returns. */
export const IntervalSet = z.array(Interval).superRefine((xs, ctx) => {
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1];
    const b = xs[i];
    if (a && b && b.start <= a.end)
      ruleIssue(
        ctx,
        'INTERVALS_NOT_NORMAL',
        'Intervals must be sorted, disjoint and not touching',
        [i],
      );
  }
});
export type IntervalSet = readonly Interval[];

// ------------------------------------------------------------------------------------------------ answers

export const AnswerState = z.enum(['answered', 'skipped', 'unknown', 'declined', 'cleared']);
export type AnswerState = z.infer<typeof AnswerState>;
/** `certain` prunes with the stated precision, `think_so` widens by the pack margin, `guess` only ranks (never prunes). */
export const CONFIDENCES = ['certain', 'think_so', 'guess'] as const;
export const Confidence = z.enum(CONFIDENCES);
export type Confidence = z.infer<typeof Confidence>;

export const TIME_PRECISIONS = ['exact', '5min', '15min', '60min'] as const;
export const DATE_PRECISIONS = ['day', 'month', 'year'] as const;
export const Precision = z.enum([...TIME_PRECISIONS, ...DATE_PRECISIONS]);
export type Precision = z.infer<typeof Precision>;

export const EVENT_CATEGORIES = [
  'marriage',
  'divorce',
  'child_birth',
  'bereavement',
  'relocation',
  'education',
  'career_start',
  'career_change',
  'illness_or_accident',
  'windfall_or_loss',
] as const;
export const EventCategory = z.enum(EVENT_CATEGORIES);
export type EventCategory = z.infer<typeof EventCategory>;

export const ClockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm');
/** Local date and time without an offset (the offset is a separate field where it matters). */
export const LocalDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/);
/** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`: the precision of an event date is the length of what the person knew. */
export const LooseDate = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/);

/** A 干支 as indexes: stem 0..9 (甲..癸), branch 0..11 (子..亥); stem and branch pair only when both are even or both odd. */
export const GanZhi = z
  .strictObject({ stem: z.int().min(0).max(9), branch: z.int().min(0).max(11) })
  .refine((g) => g.stem % 2 === g.branch % 2, {
    message: 'A stem and a branch pair by parity',
    params: { code: 'GANZHI_PARITY' },
  });
export type GanZhi = z.infer<typeof GanZhi>;

/** The value of an answer. The kind must be one the question's predicate accepts (`PREDICATE_VALUE_KINDS`). */
export const AnswerValue = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('choice'), option: OptionId }),
  z.strictObject({ kind: z.literal('ganzhi'), ganzhi: GanZhi }),
  /** 时辰 as branch indexes 0..11 (子 = 0); several when the person is unsure which of neighbouring hours. */
  z.strictObject({
    kind: z.literal('branches'),
    branches: z.array(z.int().min(0).max(11)).min(1).max(12),
  }),
  /** 生肖 or any single branch. */
  z.strictObject({ kind: z.literal('branch'), branch: z.int().min(0).max(11) }),
  /** Zodiac sign of the tropical zodiac: 0 = Aries ... 11 = Pisces. */
  z.strictObject({ kind: z.literal('sign'), sign: z.int().min(0).max(11) }),
  /** 0 = Sunday ... 6 = Saturday, on the local civil date. */
  z.strictObject({ kind: z.literal('weekday'), weekday: z.int().min(0).max(6) }),
  z.strictObject({
    kind: z.literal('lunar_date'),
    year: z.int().min(1850).max(2100).optional(),
    month: z.int().min(1).max(12),
    day: z.int().min(1).max(30),
    leap: z.boolean().optional(),
  }),
  /** 起运 age as printed: years, months, days. */
  z.strictObject({
    kind: z.literal('yun_age'),
    years: z.int().min(0).max(10),
    months: z.int().min(0).max(11),
    days: z.int().min(0).max(30),
  }),
  /** A local civil clock time, or a span of it (`to` after `from`; a span across midnight is two answers). */
  z.strictObject({ kind: z.literal('clock'), from: ClockTime, to: ClockTime.optional() }),
  z.strictObject({ kind: z.literal('date_range'), from: IsoDate, to: IsoDate }),
  z.strictObject({
    kind: z.literal('year_range'),
    from_year: z.int().min(1850).max(2100),
    to_year: z.int().min(1850).max(2100),
  }),
  /** "How old are you now": a pure value, `as_of` is the day it was said. */
  z.strictObject({ kind: z.literal('age_now'), years: z.int().min(0).max(130), as_of: IsoDate }),
  z.strictObject({
    kind: z.literal('event'),
    category: EventCategory,
    date: LooseDate,
    note: z.string().max(200).optional(),
  }),
  z.strictObject({
    kind: z.literal('text'),
    text: z.string().max(RECTIFY_LIMITS.max_text_answer_chars),
  }),
]);
export type AnswerValue = z.infer<typeof AnswerValue>;
export type AnswerValueKind = AnswerValue['kind'];

const answerFields = {
  state: AnswerState,
  value: AnswerValue.optional(),
  precision: Precision.optional(),
  confidence: Confidence.optional(),
};
function answerRules(a: { state: AnswerState; value?: unknown }, ctx: z.RefinementCtx) {
  if (a.state === 'answered' && a.value === undefined)
    ruleIssue(ctx, 'ANSWER_VALUE_REQUIRED', 'An answered question needs a value', ['value']);
  if (a.state !== 'answered' && a.value !== undefined)
    ruleIssue(ctx, 'ANSWER_VALUE_UNEXPECTED', 'Only an answered question has a value', ['value']);
}

/** What the web sends; the server stamps `answered_at` and keeps the history. */
export const AnswerInput = z.strictObject(answerFields).superRefine(answerRules);
export type AnswerInput = z.infer<typeof AnswerInput>;

/** One state of an answer at a time. */
export const AnswerSnapshot = z
  .strictObject({ ...answerFields, answered_at: Timestamp })
  .superRefine(answerRules);
export type AnswerSnapshot = z.infer<typeof AnswerSnapshot>;
/** The current answer plus its last five previous states, newest first. */
export const AnswerEntry = z
  .strictObject({
    ...answerFields,
    answered_at: Timestamp,
    history: z.array(AnswerSnapshot).max(RECTIFY_LIMITS.max_history),
  })
  .superRefine(answerRules);
export type AnswerEntry = z.infer<typeof AnswerEntry>;
export const AnswersMap = z
  .record(AnswerKey, AnswerEntry)
  .refine((m) => Object.keys(m).length <= RECTIFY_LIMITS.max_answers, {
    message: 'Too many answers',
    params: { code: 'ANSWERS_TOO_MANY' },
  });
export type AnswersMap = z.infer<typeof AnswersMap>;
/** An answer the engine may read: answered, not ignored. `skipped`, `unknown`, `declined` and `cleared` are inert. */
export type Answer = AnswerEntry & { key: AnswerKey };

// ------------------------------------------------------------------------------------------------ case settings

export const Place = z.strictObject({
  id: PlaceId,
  name: z.string().trim().min(1).max(100).optional(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  /** The zone of the place at the time (the person picks it; no lookup from lat/lon). */
  tz: IanaTz,
});
export type Place = z.infer<typeof Place>;

export const DateRangeSetting = z
  .strictObject({ from: IsoDate, to: IsoDate, entered_as: z.enum(['solar', 'lunar']) })
  .refine((r) => r.to >= r.from, {
    message: 'The range ends after it starts',
    params: { code: 'RANGE_ORDER' },
  });
export type DateRangeSetting = z.infer<typeof DateRangeSetting>;

/** How the clock of the birth day maps to a UTC instant. Offsets come from `TzSet` (explicit input), never from the runner's own ICU. */
export const CivilVariant = z.discriminatedUnion('kind', [
  /** The tz rule of the place for that date (default). */
  z.strictObject({ id: VariantId, kind: z.literal('tz_rule') }),
  /** A fixed offset the person types, in minutes east of UTC. */
  z.strictObject({
    id: VariantId,
    kind: z.literal('manual_offset'),
    minutes: z.int().min(-840).max(840),
  }),
  /** Local mean time of the place: longitude x 4 minutes. */
  z.strictObject({ id: VariantId, kind: z.literal('lmt') }),
]);
export type CivilVariant = z.infer<typeof CivilVariant>;

/** A school as three conventions (the chart schools of SPEC 12.8 are presets of these: contracts 4.4). */
export const SchoolConventions = z.strictObject({
  late_zi_next_day: z.boolean(),
  true_solar_time: z.boolean(),
  year_divide: z.enum(['lichun', 'lunar_new_year']),
});
export type SchoolConventions = z.infer<typeof SchoolConventions>;
export const SchoolVariant = z.strictObject({
  id: VariantId,
  label: z.string().max(80).optional(),
  ...SchoolConventions.shape,
});
export type SchoolVariant = z.infer<typeof SchoolVariant>;

export const CaseGender = z.enum(['female', 'male', 'unknown']);
export type CaseGender = z.infer<typeof CaseGender>;

/** Where the UTC-offset segments came from; recorded so a difference between sources shows as a note. */
export const TzSource = z.strictObject({
  kind: z.enum(['server', 'browser', 'manual']),
  /** Free text of the ICU or tz data version, if known. */
  data_version: z.string().max(40).optional(),
  /** sha256 of the canonical JSON of the segments used. */
  hash: Sha256Hex.optional(),
});
export type TzSource = z.infer<typeof TzSource>;

export const DEFAULT_CIVIL: CivilVariant[] = [{ id: 'tz', kind: 'tz_rule' }];
export const DEFAULT_SCHOOLS: SchoolVariant[] = [
  { id: 'common', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
];

export const CaseSettings = z.strictObject({
  range: DateRangeSetting.nullable().default(null),
  places: z.array(Place).max(RECTIFY_LIMITS.max_places).default([]),
  gender: CaseGender.default('unknown'),
  civil: z.array(CivilVariant).min(1).max(4).default(DEFAULT_CIVIL),
  schools: z.array(SchoolVariant).min(1).max(6).default(DEFAULT_SCHOOLS),
  ignored_answers: z.array(AnswerKey).max(RECTIFY_LIMITS.max_answers).default([]),
  tz_source: TzSource.nullable().default(null),
  /** The person's order; the chooser takes the first runner that provides what a step requires. */
  runner_order: z.array(RunnerKind).min(1).max(2).default(['browser-worker', 'server']),
  /** Soft techniques are off until the person turns them on (MRE.6). */
  soft: z
    .strictObject({ enabled: z.boolean(), techniques: z.array(TechniqueId).max(20) })
    .default({ enabled: false, techniques: [] }),
  max_charts: z.int().min(0).max(2000).default(RECTIFY_LIMITS.default_max_charts),
});
export type CaseSettings = z.output<typeof CaseSettings>;
export type CaseSettingsInput = z.input<typeof CaseSettings>;

/** One combination the search tried: a window can fit several. `place` is null when no place is given. */
export const VariantKey = z.strictObject({
  civil: VariantId,
  school: VariantId,
  gender: z.enum(['female', 'male']),
  place: PlaceId.nullable(),
});
export type VariantKey = z.infer<typeof VariantKey>;

// ------------------------------------------------------------------------------------------------ time-zone segments

/** From (inclusive) to (exclusive) epoch ms the UTC offset is `offset_s` seconds east. */
export const TzSegment = z.strictObject({
  from: z.int(),
  to: z.int(),
  offset_s: z.int().min(-86_400).max(86_400),
});
export type TzSegment = z.infer<typeof TzSegment>;
/** The explicit tz input of a derive: per place, resolved once by whoever holds the case. `manual_offset` and `lmt` need no segments. */
export const TzSet = z.strictObject({
  source: TzSource,
  places: z.record(PlaceId, z.array(TzSegment).max(2000)),
});
export type TzSet = z.infer<typeof TzSet>;

/**
 * The pillars in force on [start, end) (UTC epoch ms, end exclusive) for one (civil variant, place, school) walk; the segments of
 * a walk cover its range without gaps. Produced by `pillars/` (K2a), read by `predicates/`, `calendar/` and `engine/`.
 */
export interface PillarSegment {
  readonly start: number;
  readonly end: number;
  readonly year: GanZhi;
  readonly month: GanZhi;
  readonly day: GanZhi;
  readonly hour: GanZhi;
}

/** The feasible instants of each variant, keyed by `variantKey(v)` (`interval/`, K0): the engine hands it to the question selector. */
export type IntervalSetByVariant = ReadonlyMap<string, IntervalSet>;

// ------------------------------------------------------------------------------------------------ predicates (hard returns intervals, soft returns a score)

export const HARD_PREDICATE_KINDS = [
  'pillar_equals',
  'hour_branch_in',
  'sun_state',
  'weekday',
  'lunar_date',
  'zodiac_animal',
  'yun_age',
  'moon_sign',
  'asc_sign',
  'mc_sign',
  'clock_between',
  'date_between',
] as const;
export const HardPredicateKind = z.enum(HARD_PREDICATE_KINDS);
export type HardPredicateKind = z.infer<typeof HardPredicateKind>;
export const PILLAR_NAMES = ['year', 'month', 'day', 'hour'] as const;
export const SUN_STATE_OPTIONS = ['dark', 'light', 'dawn_or_dusk'] as const;

/** Declarative parameters only: a pack picks a kind and its numbers; it cannot ship code, an expression or a regex. */
export const HardPredicateSpec = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('pillar_equals'), pillar: z.enum(PILLAR_NAMES) }),
  z.strictObject({ kind: z.literal('hour_branch_in') }),
  z.strictObject({
    kind: z.literal('sun_state'),
    dark_below_deg: z.number().min(-18).max(0).default(-6),
    light_above_deg: z.number().min(-6).max(6).default(-0.833),
  }),
  z.strictObject({ kind: z.literal('weekday') }),
  z.strictObject({ kind: z.literal('lunar_date') }),
  z.strictObject({ kind: z.literal('zodiac_animal') }),
  /** `sect` is the 起运 method of lunar-typescript (1 or 2). */
  z.strictObject({
    kind: z.literal('yun_age'),
    sect: z.union([z.literal(1), z.literal(2)]).default(1),
  }),
  z.strictObject({ kind: z.literal('moon_sign') }),
  z.strictObject({ kind: z.literal('asc_sign') }),
  z.strictObject({ kind: z.literal('mc_sign') }),
  z.strictObject({ kind: z.literal('clock_between') }),
  z.strictObject({ kind: z.literal('date_between') }),
]);
export type HardPredicateSpec = z.infer<typeof HardPredicateSpec>;

/** The value kinds each hard predicate accepts. `sun_state` takes a `choice` among `SUN_STATE_OPTIONS`. */
export const PREDICATE_VALUE_KINDS = {
  pillar_equals: ['ganzhi'],
  hour_branch_in: ['branches'],
  sun_state: ['choice'],
  weekday: ['weekday'],
  lunar_date: ['lunar_date'],
  zodiac_animal: ['branch'],
  yun_age: ['yun_age'],
  moon_sign: ['sign'],
  asc_sign: ['sign'],
  mc_sign: ['sign'],
  clock_between: ['clock'],
  date_between: ['date_range', 'year_range', 'age_now'],
} as const satisfies Record<HardPredicateKind, readonly AnswerValueKind[]>;

/** What each hard predicate needs; a runner that lacks one makes the question unavailable with a plain reason, never silently dropped. */
export const PREDICATE_REQUIRES = {
  pillar_equals: ['kernel.pillars', 'civil.tz'],
  hour_branch_in: ['kernel.pillars', 'civil.tz'],
  sun_state: ['kernel.sun', 'civil.tz'],
  weekday: ['civil.tz'],
  lunar_date: ['kernel.pillars', 'civil.tz'],
  zodiac_animal: ['kernel.pillars', 'civil.tz'],
  yun_age: ['kernel.pillars', 'civil.tz'],
  moon_sign: ['ephemeris.astronomy'],
  asc_sign: ['kernel.angles', 'civil.tz'],
  mc_sign: ['kernel.angles', 'civil.tz'],
  clock_between: ['civil.tz'],
  date_between: [],
} as const satisfies Record<HardPredicateKind, readonly Capability[]>;

/** The unit of the margin a `think_so` answer widens by, per kind (`certain` widens by the stated precision only). */
export const MARGIN_UNITS = {
  pillar_equals: 'days',
  hour_branch_in: 'minutes',
  sun_state: 'minutes',
  weekday: 'days',
  lunar_date: 'days',
  zodiac_animal: 'days',
  yun_age: 'yun_days',
  moon_sign: 'degrees',
  asc_sign: 'degrees',
  mc_sign: 'degrees',
  clock_between: 'minutes',
  date_between: 'days',
} as const satisfies Record<HardPredicateKind, 'minutes' | 'days' | 'degrees' | 'yun_days'>;
/** A pack's margin table: how far a `think_so` answer widens, in the unit of `MARGIN_UNITS`. A kind left out uses the engine default. */
export const MarginTable = z.partialRecord(HardPredicateKind, z.number().min(0).max(1000));
export type MarginTable = z.infer<typeof MarginTable>;

export const SOFT_TECHNIQUE_KINDS = [
  'western.transit_to_angle',
  'western.secondary_progression',
  'western.solar_arc',
  'ziwei.liunian_sihua',
  'bazi.dayun_liunian',
] as const;
export const SoftPredicateSpec = z.strictObject({
  kind: z.literal('technique_rule'),
  technique: TechniqueId,
  rule: RuleId.optional(),
});
export type SoftPredicateSpec = z.infer<typeof SoftPredicateSpec>;

export interface HardEvaluation {
  readonly kind: 'hard';
  /** The instants (in the variant's search range) where the fact holds, widened by the margin. */
  readonly intervals: IntervalSet;
}
/** A count, never a probability: how many pack-listed rules the events satisfy out of how many were tried. */
export const SoftScore = z.strictObject({ held: z.int().min(0), tried: z.int().min(0) });
export type SoftScore = z.infer<typeof SoftScore>;
export interface SoftEvaluation {
  readonly kind: 'soft';
  readonly score: SoftScore;
}

/** What a hard predicate gets. `margin` is in the unit of `MARGIN_UNITS[kind]`, already resolved from confidence and the pack. */
export interface PredicateContext {
  readonly variant: VariantKey;
  /** The search space of this variant (UTC instants); a hard predicate returns a subset of it. */
  readonly space: IntervalSet;
  readonly place: Place | null;
  readonly civil: CivilVariant;
  readonly school: SchoolVariant;
  /** Offset segments of the variant's place (empty for `manual_offset` and `lmt`). */
  readonly segments: readonly TzSegment[];
  readonly margin: number;
  readonly precision: Precision | undefined;
  readonly capabilities: ReadonlySet<Capability>;
}
export type HardPredicateFn = (
  value: AnswerValue,
  spec: HardPredicateSpec,
  ctx: PredicateContext,
) => HardEvaluation;
export interface SoftContext extends PredicateContext {
  readonly technique: Technique;
  readonly window: Interval;
}
export type SoftPredicateFn = (
  value: AnswerValue,
  spec: SoftPredicateSpec,
  ctx: SoftContext,
) => SoftEvaluation;
/** The ONLY thing the prune path accepts. A `SoftEvaluation` does not type-check here (tested). */
export type PruneInput = readonly HardEvaluation[];

// ------------------------------------------------------------------------------------------------ packs (questions, techniques, schools)

export const QUESTION_CATEGORIES = [
  'documents',
  'date',
  'time_of_day',
  'place',
  'chart_facts',
  'circumstances',
  'family',
  'events',
  'personality',
] as const;
export const QuestionCategory = z.enum(QUESTION_CATEGORIES);
export type QuestionCategory = z.infer<typeof QuestionCategory>;

/** A closed set of fields, never an expression. An unknown field is refused by the loader. */
export const AppliesWhen = z.strictObject({
  place: z.literal('known').optional(),
  range: z.literal('known').optional(),
  gender: z.literal('known').optional(),
  answered: z.array(QuestionId).max(8).optional(),
  unanswered: z.array(QuestionId).max(8).optional(),
});
export type AppliesWhen = z.infer<typeof AppliesWhen>;

export const Question = z
  .strictObject({
    id: QuestionId,
    category: QuestionCategory,
    strength: z.enum(['hard', 'soft']),
    predicate: z.union([HardPredicateSpec, SoftPredicateSpec]),
    /** Options of a `choice` or `branches` value; for `sun_state` a subset of `SUN_STATE_OPTIONS`. */
    options: z.array(OptionId).max(16).optional(),
    /** A repeatable question (events): at most this many answers (`key#1`, `key#2`, ...). */
    repeat: z.int().min(1).max(20).optional(),
    applies_when: AppliesWhen.optional(),
    /** 0..1: how far memory can be trusted for this question; discounts its gain. */
    reliability: z.number().min(0).max(1),
    /** 1 (one tap) .. 5 (find a certificate): divides the gain in the ranking. */
    effort: z.int().min(1).max(5),
    text: I18nObject,
    why: I18nObject,
    help: I18nObject.optional(),
    source: z.string().max(300).optional(),
  })
  .superRefine((q, ctx) => {
    const soft = q.predicate.kind === 'technique_rule';
    if (soft !== (q.strength === 'soft'))
      ruleIssue(ctx, 'QUESTION_STRENGTH_MISMATCH', 'strength must match the predicate kind', [
        'strength',
      ]);
  });
export type Question = z.infer<typeof Question>;

export const SOFT_TRADITIONS = ['western', 'ziwei', 'bazi'] as const;
export const SignificatorRule = z.strictObject({
  id: RuleId,
  event: EventCategory,
  /** Opaque ids the pack uses (`house:7`, `palace:spouse`, `ten_god:officer`); the app never explains them (P2). */
  significators: z
    .array(z.string().regex(/^[a-z][a-z0-9_:.-]{0,39}$/))
    .min(1)
    .max(12),
  /** The rule as the pack words it, shown with the pack and source named. */
  label: I18nObject,
  source: z.string().max(300).optional(),
});
export type SignificatorRule = z.infer<typeof SignificatorRule>;

export const Technique = z.strictObject({
  id: TechniqueId,
  kind: z.enum(SOFT_TECHNIQUE_KINDS),
  tradition: z.enum(SOFT_TRADITIONS),
  name: I18nObject,
  enabled_default: z.boolean(),
  requires: z.array(Capability).min(1).max(4),
  /** Alternatives with a stated error budget in degrees (e.g. astronomy-engine where Swiss is absent). Never silently degraded. */
  accepts: z
    .array(
      z.strictObject({ capability: Capability, error_budget_deg: z.number().positive().max(5) }),
    )
    .max(3)
    .optional(),
  /** Orb by the precision of the event date, in the technique's own unit (degrees for the Western ones). */
  orb_by_precision: z.strictObject({
    day: z.number().positive(),
    month: z.number().positive(),
    year: z.number().positive(),
  }),
  rules: z.array(SignificatorRule).max(200),
  source: z.string().min(1).max(500),
});
export type Technique = z.infer<typeof Technique>;

export const SchoolPreset = z.strictObject({
  id: VariantId,
  name: I18nObject,
  source: z.string().max(300).optional(),
  conventions: SchoolConventions,
  margins: MarginTable.optional(),
});
export type SchoolPreset = z.infer<typeof SchoolPreset>;

/** The three data files of a rectification pack, as the loader reads them. A top-level map by id, like the chart-data packs (ADR-0052). */
export const QuestionsFile = z.strictObject({ questions: z.array(Question).max(400) });
export const TechniquesFile = z.strictObject({ techniques: z.array(Technique).max(40) });
export const SchoolsFile = z.strictObject({
  default: VariantId.optional(),
  /** Used when a school preset leaves a kind out. */
  margins: MarginTable.optional(),
  schools: z.record(VariantId, SchoolPreset.omit({ id: true })),
});

/** A pack as the engine takes it: parsed, validated and fingerprinted. The `hash` is `contentHash` of the data files (16 hex). */
export const QuestionPack = z.strictObject({
  ref: PackRef,
  hash: z.string().regex(/^[0-9a-f]{16}$/),
  name: I18nObject,
  source: z.string().max(300).optional(),
  questions: z.array(Question),
  techniques: z.array(Technique),
  schools: z.array(SchoolPreset),
  default_school: VariantId.nullable(),
  margins: MarginTable,
  /** Loader warnings (wording missing in a locale, a soft question with no rule); never blocks. */
  warnings: z.array(z.string().max(300)).max(40),
});
export type QuestionPack = z.infer<typeof QuestionPack>;

/** The pack a case was made with. */
export const CasePacks = z.strictObject({
  rectification: z
    .strictObject({ ref: PackRef, hash: z.string().regex(/^[0-9a-f]{16}$/) })
    .nullable(),
});
export type CasePacks = z.infer<typeof CasePacks>;

// ------------------------------------------------------------------------------------------------ derive: input and result

export const DERIVE_STAGES = ['hard', 'soft'] as const;
export const DeriveStage = z.enum(DERIVE_STAGES);
export type DeriveStage = z.infer<typeof DeriveStage>;

export const JOB_PHASES = [
  'prepare',
  'tz',
  'pillars',
  'sun',
  'angles',
  'intersect',
  'charts',
  'soft',
  'rank',
  'questions',
] as const;
export const JobPhase = z.enum(JOB_PHASES);
export type JobPhase = z.infer<typeof JobPhase>;
export const Progress = z.strictObject({
  phase: JobPhase,
  done: z.int().min(0),
  total: z.int().min(0),
});
export type Progress = z.infer<typeof Progress>;

/** A measure of what is left. `days` counts distinct local civil days; `hours_per_day` is the mean feasible hours on those days. */
export const Measure = z.strictObject({
  total_ms: z.int().min(0),
  windows: z.int().min(0),
  days: z.int().min(0),
  hours_per_day: z.number().min(0).max(24),
});
export type Measure = z.infer<typeof Measure>;

/** Caps of the per-rule outcome (`RuleRef` table and the index lists of a window); generous, they only stop a corrupt result. */
const MAX_RULE_REFS = 5000;
const MAX_RULE_INDICES = 100_000;

export const TimeWindow = z.strictObject({
  /** Deterministic: `<start>-<end>`. */
  id: z.string().min(3).max(40),
  start: z.int(),
  end: z.int(),
  variants: z.array(VariantKey).min(1).max(RECTIFY_LIMITS.max_variants),
  /** The local clock of each (civil variant, place) the window fits: date and time without offset, and the offset used. */
  local: z
    .array(
      z.strictObject({
        civil: VariantId,
        place: PlaceId.nullable(),
        from: LocalDateTime,
        to: LocalDateTime,
        offset_s: z.int(),
      }),
    )
    .max(RECTIFY_LIMITS.max_variants),
  /** The hard answers whose predicates held across this window. */
  supported_by: z.array(AnswerKey).max(RECTIFY_LIMITS.max_answers),
  /** Present after the soft stage: counts only. */
  support: z
    .strictObject({
      held: z.int().min(0),
      tried: z.int().min(0),
      /** The same count for windows shifted by fixed steps either side (the control). */
      control: z
        .array(z.strictObject({ shift_min: z.int(), held: z.int().min(0), tried: z.int().min(0) }))
        .max(12),
      holdout_stable: z.boolean().nullable(),
      /**
       * Which rules held (MRE.6 D, additive and optional: absent in results made before it). Indices into `DeriveResult.rules`,
       * ascending, one per variant of the window in which that rule held, so the length is `held`. Present on every window of a
       * result that carries `rules`.
       */
      held_rules: z.array(z.int().min(0)).max(MAX_RULE_INDICES).optional(),
      /**
       * Only where a listed rule was not tried: its index, once per variant of the window in which it was not tried (no place, no
       * chart, an event before the window). Absent means every listed rule was tried in every variant, so the tried count is
       * `rules.length x variants.length` less the length of this list, and `tried` says so.
       */
      untried_rules: z.array(z.int().min(0)).max(MAX_RULE_INDICES).optional(),
    })
    .optional(),
});
export type TimeWindow = z.infer<typeof TimeWindow>;

/** One rule of one dated entry that was tried in at least one window: the answer key, the technique id and the rule id. */
export const RuleRef = z.strictObject({ answer: AnswerKey, technique: TechniqueId, rule: RuleId });
export type RuleRef = z.infer<typeof RuleRef>;

export const AuditRole = z.enum(['pruned', 'ranked', 'ignored', 'inert', 'unavailable']);
export type AuditRole = z.infer<typeof AuditRole>;
export const AuditRow = z.strictObject({
  answer: AnswerKey,
  role: AuditRole,
  before: Measure,
  after: Measure,
  /** Why it did nothing (`guess`, `no_place`, `needs_capability`); a stable code, worded by the web. */
  reason: z.string().max(40).optional(),
  requires: Capability.optional(),
});
export type AuditRow = z.infer<typeof AuditRow>;

export const CONFLICT_CAUSES = ['memory', 'civil_time_rule', 'school'] as const;
export const Conflict = z.strictObject({
  /** The smallest set of answers that cannot all be true together (found by leave-one-out). */
  answers: z.array(AnswerKey).min(1).max(6),
  likely_causes: z.array(z.enum(CONFLICT_CAUSES)).max(3),
});
export type Conflict = z.infer<typeof Conflict>;

export const NextQuestion = z.strictObject({
  question: QuestionId,
  gain_bits: z.number().min(0),
  effort: z.int().min(1).max(5),
  rank: z.number().min(0),
  /** "It cuts the feasible time from `from` to about `to`": numbers for the sentence, no words. */
  from: Measure,
  to_expected: Measure,
});
export type NextQuestion = z.infer<typeof NextQuestion>;

export const Unavailable = z.strictObject({
  what: z.enum(['question', 'technique']),
  id: z.string().max(80),
  requires: Capability,
  reason: z.enum([
    'server_disabled_by_operator',
    'server_disabled_by_person',
    'no_runner_provides',
  ]),
});
export type Unavailable = z.infer<typeof Unavailable>;

/** The five states of 6.2 (mapping in contracts E2b): how much the engine could do with what it was given. */
export const LowInput = z.strictObject({
  state: z.enum(['nothing', 'time_axis_only', 'date_axis_only', 'no_range', 'ok']),
  /** Plain codes the web words ("a date range", "a place"). */
  missing: z.array(z.enum(['range', 'place', 'gender'])).max(3),
  /** Questions whose answers would bound the search, cheapest first. */
  bounding_questions: z.array(QuestionId).max(5),
  axes: z.strictObject({
    date_days: z.int().min(0).nullable(),
    time_of_day_minutes: z.int().min(0).max(1440),
  }),
  /** Offer "search the whole span measured here" as one explicit choice. */
  offer_whole_span: z.boolean(),
});
export type LowInput = z.infer<typeof LowInput>;

export const DeriveLimits = z.strictObject({
  max_charts: z.int().min(0).max(2000),
  max_listed_windows: z.int().min(1).max(RECTIFY_LIMITS.max_listed_windows),
  next_questions: z.int().min(0).max(10),
});
export type DeriveLimits = z.infer<typeof DeriveLimits>;

/** The whole input of a derive. A pure function of this: replayable on either runner (contracts 7.1). JSON-clean (structured clone). */
export const DeriveInput = z.strictObject({
  stage: DeriveStage,
  engine_version: z.string(),
  settings: CaseSettings,
  answers: AnswersMap,
  pack: QuestionPack,
  tz: TzSet,
  /** What the chosen runner provides (a subset of `RUNNER_PROVIDES[runner]`). It is part of `input_hash`; the runner kind is not. */
  capabilities: z.array(Capability).max(CAPABILITY_IDS.length),
  limits: DeriveLimits,
  /** Soft stage: the survivors to score, and the techniques to run (ids). */
  windows: z.array(TimeWindow).max(RECTIFY_LIMITS.max_listed_windows).optional(),
  technique_ids: z.array(TechniqueId).max(20).optional(),
});
export type DeriveInput = z.infer<typeof DeriveInput>;

export const DeriveResult = z.strictObject({
  stage: DeriveStage,
  engine_version: z.string(),
  /** sha256 hex, contracts 4.9. */
  input_hash: Sha256Hex,
  /** The capabilities that actually ran (sorted). */
  capabilities_used: z.array(Capability),
  /** Everything the person gave, then what is left: the meter. */
  measure_before: Measure,
  measure_after: Measure,
  windows: z.array(TimeWindow).max(RECTIFY_LIMITS.max_listed_windows),
  windows_total: z.int().min(0),
  audit: z.array(AuditRow),
  conflicts: z.array(Conflict),
  next_questions: z.array(NextQuestion),
  /** True when some questions wait for a smaller range (U4). Absent means not trimmed. */
  questions_trimmed: z.boolean().optional(),
  /** Questions the time budget left out, with what each costs and what was left (F5). Absent means none were skipped. */
  questions_skipped: z
    .array(z.strictObject({ id: QuestionId, cost_ms: z.int().min(0), left_ms: z.int().min(0) }))
    .max(40)
    .optional(),
  /** Document questions, ordered by gain: "what would settle it". */
  settle: z.array(QuestionId).max(10),
  unavailable: z.array(Unavailable),
  low_input: LowInput,
  /** 紫微 charts made / skipped over `max_charts` (never silently skipped: the web says so). */
  charts: z.strictObject({ made: z.int().min(0), skipped: z.int().min(0) }),
  /**
   * Soft stage (MRE.6 D, additive and optional): the rules tried in at least one window, in a fixed order (answer key, technique in
   * pack order, rule in pack order). `TimeWindow.support.held_rules` and `untried_rules` index into it. Absent: no per-rule data.
   */
  rules: z.array(RuleRef).max(MAX_RULE_REFS).optional(),
});
export type DeriveResult = z.infer<typeof DeriveResult>;

// ------------------------------------------------------------------------------------------------ persisted case shapes

export const CaseStatus = z.enum(['open', 'adopted', 'archived']);
export type CaseStatus = z.infer<typeof CaseStatus>;

/** The window the person is looking at (chosen, not adopted). */
export const CaseSelection = z.strictObject({
  start: z.int(),
  end: z.int(),
  variant: VariantKey.nullable(),
  selected_at: Timestamp,
});
export type CaseSelection = z.infer<typeof CaseSelection>;

/** The small recomputable cache a case list shows. Written by the server after a server derive, or by the browser via `PUT .../summary`. */
export const CaseSummaryCache = z.strictObject({
  input_hash: Sha256Hex,
  engine_version: z.string(),
  stage: DeriveStage,
  runner: RunnerKind,
  capabilities: z.array(Capability).max(CAPABILITY_IDS.length),
  computed_at: Timestamp,
  measure: Measure,
  /** The three narrowest windows. */
  best: z.array(z.strictObject({ start: z.int(), end: z.int() })).max(3),
  conflicts: z.int().min(0).max(20),
});
export type CaseSummaryCache = z.infer<typeof CaseSummaryCache>;

/** `rectification_case_revisions.snapshot`: everything needed to restore a case, and (Adopt) the previous birth of the person. */
export const CaseRevisionSnapshot = z.strictObject({
  answers: AnswersMap,
  settings: CaseSettings,
  packs: CasePacks,
  engine_version: z.string(),
  selection: CaseSelection.nullable(),
  /** Written by Adopt: the person's birth data before the write (an `EntityBirth`, or null when there was none). Checked by the adopt code. */
  previous_birth: z.record(z.string(), z.unknown()).nullable().optional(),
});
export type CaseRevisionSnapshot = z.infer<typeof CaseRevisionSnapshot>;

export const REVISION_REASONS = ['leave', 'manual', 'upgrade', 'adopt', 'before_restore'] as const;
export const RevisionReason = z.enum(REVISION_REASONS);

// ------------------------------------------------------------------------------------------------ estimate and benchmark

export const UnitCounts = z.strictObject({
  /** Civil days in the search range, summed over variants where the work is per day. */
  days: z.int().min(0),
  /** Pillar segments to walk (about 95,000 for 20 years per variant). */
  segments: z.int().min(0),
  variants: z.int().min(1),
  sun_days: z.int().min(0),
  angle_solves: z.int().min(0),
  charts: z.int().min(0),
  soft_units: z.int().min(0),
  /** Optional question-phase counts (E7); absent means zero. Meaning as `PhaseUnits` in estimate/phases.ts. */
  question_segments: z.int().min(0).exactOptional(),
  question_share: z.number().min(0).max(1).exactOptional(),
  question_sun_days: z.int().min(0).exactOptional(),
  question_angle_solves: z.int().min(0).exactOptional(),
  search_factor: z.number().min(0).exactOptional(),
});
export type UnitCounts = z.infer<typeof UnitCounts>;
/** Benchmarked costs of one unit on THIS device: microseconds, except `chart_ms` and `startup_ms`. */
export const UnitCosts = z.strictObject({
  pillar_segment_us: z.number().min(0),
  sun_day_us: z.number().min(0),
  angle_solve_us: z.number().min(0),
  soft_unit_us: z.number().min(0),
  chart_ms: z.number().min(0),
  startup_ms: z.number().min(0),
});
export type UnitCosts = z.infer<typeof UnitCosts>;
export const Benchmark = z.strictObject({
  runner: RunnerKind,
  duration_ms: z.number().min(0),
  costs: UnitCosts,
});
export type Benchmark = z.infer<typeof Benchmark>;

export const ESTIMATE_LEVELS = ['auto', 'run', 'confirm'] as const;
export const EstimateLevel = z.enum(ESTIMATE_LEVELS);
export type EstimateLevel = z.infer<typeof EstimateLevel>;
export const EstimateNote = z.enum([
  'range_over_default',
  'range_over_confirm',
  'many_variants',
  'charts_capped',
  'soft_on',
  'no_range',
]);
export type EstimateNote = z.infer<typeof EstimateNote>;
export const Estimate = z.strictObject({
  runner: RunnerKind,
  units: UnitCounts,
  point_ms: z.number().min(0),
  low_ms: z.number().min(0),
  high_ms: z.number().min(0),
  level: EstimateLevel,
  notes: z.array(EstimateNote).max(6),
});
export type Estimate = z.infer<typeof Estimate>;

// ------------------------------------------------------------------------------------------------ job messages (worker protocol)

export const RUNNER_ERROR_CODES = [
  'CANCELLED',
  'TIME_BUDGET',
  'MEMORY',
  'WORKER_LOST',
  'UNAVAILABLE',
  'INPUT_INVALID',
  'INTERNAL',
] as const;
export const RunnerErrorCode = z.enum(RUNNER_ERROR_CODES);
export type RunnerErrorCode = z.infer<typeof RunnerErrorCode>;

/** Main thread to worker. Cancel is `terminate()` in both runners; the message exists for a cooperative stop between checkpoints. */
export const WorkerRequest = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('start'), job: JobId, input: DeriveInput }),
  z.strictObject({ type: z.literal('cancel'), job: JobId }),
]);
export type WorkerRequest = z.infer<typeof WorkerRequest>;

/** Worker to main thread. `detail` is a stable code or a short technical word, never an answer, a name or a place. */
export const WorkerEvent = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('ready') }),
  z.strictObject({ type: z.literal('progress'), job: JobId, progress: Progress }),
  /** Every 500 ms while a job runs; `at_ms` counts from the start of the job. */
  z.strictObject({ type: z.literal('heartbeat'), job: JobId, at_ms: z.int().min(0) }),
  z.strictObject({ type: z.literal('result'), job: JobId, result: DeriveResult }),
  z.strictObject({
    type: z.literal('error'),
    job: JobId,
    code: RunnerErrorCode,
    detail: z.string().max(80).optional(),
  }),
]);
export type WorkerEvent = z.infer<typeof WorkerEvent>;

/** Hooks a runner gives the engine; the engine calls `checkpoint()` at least every `RUNNER_TIMING.checkpoint_ms` of work. */
export interface RunHooks {
  progress(p: Progress): void;
  /** Resolves after the event loop had a turn (posts the heartbeat). Throws a `RunnerErrorCode` error if the job was cancelled. */
  checkpoint(): Promise<void>;
}

export const JOB_STATES = ['queued', 'running', 'done', 'failed', 'cancelled'] as const;
export const JobState = z.enum(JOB_STATES);
export type JobState = z.infer<typeof JobState>;

// ------------------------------------------------------------------------------------------------ the compute setting

/** Operator level (environment, contracts 8). `enabled: false` wins over everything. */
export const ComputeOperator = z.strictObject({
  enabled: z.boolean(),
  max_job_seconds: z.int().min(1).max(3600),
  max_concurrent: z.int().min(1).max(16),
  per_user: z.strictObject({
    concurrent: z.int().min(1).max(8),
    jobs_per_day: z.int().min(1).max(100_000),
  }),
});
export type ComputeOperator = z.infer<typeof ComputeOperator>;
export const DEFAULT_COMPUTE_OPERATOR: ComputeOperator = {
  enabled: true,
  max_job_seconds: 60,
  max_concurrent: 1,
  per_user: { concurrent: 1, jobs_per_day: 50 },
};
/** Person level: the `compute` group of the settings document. Default on; it can only be on when the operator allows it. */
export const ComputePerson = z.strictObject({ server: z.boolean() });
export type ComputePerson = z.infer<typeof ComputePerson>;
export const DEFAULT_COMPUTE_PERSON: ComputePerson = { server: true };
export type ComputeSetting = { operator: ComputeOperator; person: ComputePerson };

/** The environment variables of the operator level. Unset = the default above; `_ENABLED` accepts `true`/`false`/`1`/`0`. */
export const COMPUTE_ENV = Object.freeze({
  enabled: 'SESHATLAS_COMPUTE_SERVER_ENABLED',
  max_job_seconds: 'SESHATLAS_COMPUTE_SERVER_MAX_JOB_SECONDS',
  max_concurrent: 'SESHATLAS_COMPUTE_SERVER_MAX_CONCURRENT',
  per_user_concurrent: 'SESHATLAS_COMPUTE_SERVER_PER_USER_CONCURRENT',
  jobs_per_day: 'SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY',
});

/** What the web is told (`GET /api/rectify/capabilities`): whether the server runner may be offered, and its limits. */
export const ComputeCapabilities = z.strictObject({
  server: z.strictObject({
    /** operator allows AND the person has not switched it off. */
    available: z.boolean(),
    operator_enabled: z.boolean(),
    person_enabled: z.boolean(),
    max_job_seconds: z.int().nullable(),
    per_user_concurrent: z.int().nullable(),
    jobs_per_day: z.int().nullable(),
  }),
});
export type ComputeCapabilities = z.infer<typeof ComputeCapabilities>;
