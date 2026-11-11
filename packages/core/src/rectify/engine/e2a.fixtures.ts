// Test fixtures of the E2a helpers only (not exported from the barrel): a small pack, answers and a derive input built in code.
import {
  type AnswerEntry,
  type AnswerValue,
  CaseSettings,
  type DeriveInput,
  type HardPredicateSpec,
  type Question,
  type QuestionPack,
  type RunnerKind,
  type Technique,
} from '../types.js';
import { buildDeriveInput } from './input.js';

const text = { en: 'x' };
export const hardQuestion = (
  id: string,
  predicate: HardPredicateSpec,
  extra: Partial<Question> = {},
): Question => ({
  id,
  category: 'chart_facts',
  strength: 'hard',
  predicate,
  reliability: 0.8,
  effort: 2,
  text,
  why: text,
  ...extra,
});
const softQuestion = (id: string, technique: string): Question => ({
  id,
  category: 'events',
  strength: 'soft',
  predicate: { kind: 'technique_rule', technique },
  repeat: 3,
  reliability: 0.6,
  effort: 3,
  text,
  why: text,
});
const technique = (id: string, extra: Partial<Technique>): Technique => ({
  id,
  kind: 'western.transit_to_angle',
  tradition: 'western',
  name: text,
  enabled_default: false,
  requires: ['ephemeris.swiss'],
  orb_by_precision: { day: 1, month: 2, year: 3 },
  rules: [],
  source: 'test',
  ...extra,
});

export const testPack = (): QuestionPack => ({
  ref: 'rectification-test@1.0.0',
  hash: '0123456789abcdef',
  name: text,
  questions: [
    hardQuestion('year_pillar', { kind: 'pillar_equals', pillar: 'year' }),
    hardQuestion('hour', { kind: 'hour_branch_in' }),
    hardQuestion('dark', { kind: 'sun_state', dark_below_deg: -6, light_above_deg: -0.833 }),
    hardQuestion('moon', { kind: 'moon_sign' }),
    hardQuestion('asc', { kind: 'asc_sign' }),
    hardQuestion('when', { kind: 'date_between' }),
    hardQuestion('clock', { kind: 'clock_between' }),
    softQuestion('marriage', 'transit'),
  ],
  techniques: [
    technique('transit', {
      accepts: [{ capability: 'ephemeris.astronomy', error_budget_deg: 0.02 }],
    }),
    technique('swiss_only', {}),
    technique('ziwei_flow', {
      kind: 'ziwei.liunian_sihua',
      tradition: 'ziwei',
      requires: ['chart.ziwei'],
    }),
  ],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});

const at = '2026-11-12T10:00:00+08:00';
export const answered = (
  value: AnswerValue,
  extra: Partial<Pick<AnswerEntry, 'precision' | 'confidence'>> = {},
): AnswerEntry => ({ state: 'answered', value, answered_at: at, history: [], ...extra });
export const inert = (state: 'skipped' | 'unknown' | 'declined' | 'cleared'): AnswerEntry => ({
  state,
  answered_at: at,
  history: [],
});

export const yearPillar: AnswerValue = { kind: 'ganzhi', ganzhi: { stem: 6, branch: 6 } };
export const clock: AnswerValue = { kind: 'clock', from: '08:00', to: '10:00' };

export const settingsOf = (patch: Partial<CaseSettings> = {}): CaseSettings =>
  CaseSettings.parse({
    range: { from: '1980-01-01', to: '1989-12-31', entered_as: 'solar' },
    places: [{ id: 'p1', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' }],
    gender: 'female',
    ...patch,
  });

export function inputOf(
  over: {
    stage?: 'hard' | 'soft';
    runner?: RunnerKind;
    settings?: CaseSettings;
    answers?: Record<string, AnswerEntry>;
    technique_ids?: string[];
  } = {},
): DeriveInput {
  return buildDeriveInput({
    stage: over.stage ?? 'hard',
    runner: over.runner ?? 'browser-worker',
    settings: over.settings ?? settingsOf(),
    answers: over.answers ?? { year_pillar: answered(yearPillar), clock: answered(clock) },
    pack: testPack(),
    tz: {
      source: { kind: 'server' },
      places: { p1: [{ from: -2_000_000_000_000, to: 4_000_000_000_000, offset_s: 28_800 }] },
    },
    ...(over.technique_ids ? { technique_ids: over.technique_ids } : {}),
  });
}
