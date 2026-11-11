// MRE.2b R1: small fixed inputs for the runner tests. Test-only (not imported by the app).
import {
  type Benchmark,
  buildDeriveInput,
  CaseSettings,
  type DeriveInput,
  QuestionPack,
} from '@seshatlas/core';

const pack = QuestionPack.parse({
  ref: 'runner-test@1.0.0',
  hash: '0123456789abcdef',
  name: { en: 'Runner test' },
  questions: [],
  techniques: [],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});

/** A three-day range, no place, no answer: `derive` finishes at once and lists one window. */
export function smallInput(range = { from: '1990-05-01', to: '1990-05-03' }): DeriveInput {
  return buildDeriveInput({
    stage: 'hard',
    runner: 'browser-worker',
    settings: CaseSettings.parse({ range: { ...range, entered_as: 'solar' } }),
    answers: {},
    pack,
    tz: { source: { kind: 'manual' }, places: {} },
  });
}

export const BENCHMARK: Benchmark = {
  runner: 'browser-worker',
  duration_ms: 210,
  costs: {
    pillar_segment_us: 0.06,
    sun_day_us: 70,
    angle_solve_us: 3.7,
    soft_unit_us: 185,
    chart_ms: 20,
    startup_ms: 14,
  },
};
