// MRE.3 U0b: small fixed inputs for the run store and the case frame tests. Test-only (not imported by the app).
import {
  type AnswersMap,
  type Benchmark,
  CaseSettings,
  type CaseView,
  type DeriveResult,
  type Estimate,
  QuestionPack,
  type RectifyCapabilities,
} from '@seshatlas/core';

export const ID = '018f3b2a-7c1d-7e4b-9a2f-3c5d6e7f8091';
export const HASH = 'a'.repeat(64);

const text = { en: 'x' };
export const PACK = QuestionPack.parse({
  ref: 'run-test@1.0.0',
  hash: '0123456789abcdef',
  name: text,
  questions: [
    {
      id: 'born',
      category: 'date',
      strength: 'hard',
      predicate: { kind: 'date_between' },
      reliability: 0.8,
      effort: 1,
      text,
      why: text,
    },
    {
      id: 'year_pillar',
      category: 'chart_facts',
      strength: 'hard',
      predicate: { kind: 'pillar_equals', pillar: 'year' },
      reliability: 0.8,
      effort: 2,
      text,
      why: text,
    },
  ],
  techniques: [
    {
      id: 'swiss_only',
      kind: 'western.transit_to_angle',
      tradition: 'western',
      name: text,
      enabled_default: false,
      requires: ['ephemeris.swiss'],
      orb_by_precision: { day: 1, month: 2, year: 3 },
      rules: [],
      source: 'test',
    },
  ],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});

export const at = '2026-11-12T10:00:00+08:00';
export const SHORT = { from: '1990-05-01', to: '1990-05-03', entered_as: 'solar' as const };
export const LONG = { from: '1970-01-01', to: '1989-12-31', entered_as: 'solar' as const };
export const PILLAR: AnswersMap = {
  year_pillar: {
    state: 'answered',
    value: { kind: 'ganzhi', ganzhi: { stem: 6, branch: 6 } },
    answered_at: at,
    history: [],
  },
};

export function caseView(
  over: Partial<Omit<CaseView, 'settings'>> & { settings?: Partial<CaseSettings> } = {},
): CaseView {
  const { settings, ...rest } = over;
  return {
    id: ID,
    title: 'A case',
    status: 'open',
    entity_id: null,
    answer_count: 0,
    summary: null,
    stale: [],
    created_at: at,
    updated_at: at,
    deleted_at: null,
    answers: {},
    settings: CaseSettings.parse({ range: SHORT, ...settings }),
    packs: { rectification: { ref: PACK.ref, hash: PACK.hash } },
    engine_version: '1.0.0',
    selection: null,
    notes: '',
    revision: 0,
    input_hash: null,
    ...rest,
  };
}

export const BENCH: Benchmark = {
  runner: 'browser-worker',
  duration_ms: 200,
  costs: {
    pillar_segment_us: 0.06,
    sun_day_us: 70,
    angle_solve_us: 3.7,
    soft_unit_us: 185,
    chart_ms: 20,
    startup_ms: 14,
  },
};
/** Every pillar walk costs 400 us: 20 years is about 38 s, so the high end passes the 30 s of the strong confirmation. */
export const SLOW: Benchmark = { ...BENCH, costs: { ...BENCH.costs, pillar_segment_us: 400 } };
/** About 100 us a segment: 20 years is about 10 s, between `auto` and `confirm`. */
export const MEDIUM: Benchmark = { ...BENCH, costs: { ...BENCH.costs, pillar_segment_us: 100 } };

export const measure = { total_ms: 3_600_000, windows: 1, days: 1, hours_per_day: 1 };
export function resultOf(over: Partial<DeriveResult> = {}): DeriveResult {
  return {
    stage: 'hard',
    engine_version: '1.0.0',
    input_hash: HASH,
    capabilities_used: ['civil.tz'],
    measure_before: measure,
    measure_after: measure,
    windows: [],
    windows_total: 0,
    audit: [],
    conflicts: [],
    next_questions: [],
    settle: [],
    unavailable: [],
    low_input: {
      state: 'ok',
      missing: [],
      bounding_questions: [],
      axes: { date_days: 3, time_of_day_minutes: 1440 },
      offer_whole_span: false,
    },
    charts: { made: 0, skipped: 0 },
    ...over,
  };
}

export const window = (start: number, end: number) => ({
  id: `${start}-${end}`,
  start,
  end,
  variants: [{ civil: 'tz', school: 'common', gender: 'male' as const, place: null }],
  local: [],
  supported_by: [],
});

export const caps = (
  over: Partial<RectifyCapabilities['compute']['server']> = {},
): RectifyCapabilities => ({
  engine_version: '1.0.0',
  compute: {
    server: {
      available: true,
      operator_enabled: true,
      person_enabled: true,
      max_job_seconds: 60,
      per_user_concurrent: 1,
      jobs_per_day: 50,
      ...over,
    },
  },
  runners: {},
  active_pack: null,
});

export const estimateOf = (
  level: Estimate['level'],
  runner: Estimate['runner'] = 'server',
): Estimate => ({
  runner,
  units: {
    days: 3,
    segments: 0,
    variants: 1,
    sun_days: 0,
    angle_solves: 0,
    charts: 0,
    soft_units: 0,
  },
  point_ms: 100,
  low_ms: 60,
  high_ms: 250,
  level,
  notes: [],
});
