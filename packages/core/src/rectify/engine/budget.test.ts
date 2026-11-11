import { describe, expect, it } from 'vitest';
import { goldenPack } from '../testing/golden.js';
import { CaseSettings, type DeriveInput } from '../types.js';
import { affordablePack, QUESTION_BUDGET_MS } from './budget.js';
import { buildDeriveInput } from './input.js';

const YEAR = 365 * 86_400_000;
const inputOf = (over: Partial<CaseSettings> = {}): DeriveInput =>
  buildDeriveInput({
    stage: 'hard',
    runner: 'browser-worker',
    settings: CaseSettings.parse({
      places: [{ id: 'p1', lat: 31, lon: 121, tz: 'Asia/Shanghai' }],
      gender: 'male',
      ...over,
    }),
    answers: {},
    pack: goldenPack(),
    tz: { source: { kind: 'manual' }, places: {} },
  });
const solar = {
  id: 'solar',
  late_zi_next_day: true,
  true_solar_time: true,
  year_divide: 'lichun',
} as const;
const ids = (p: { questions: { id: string }[] }) => p.questions.map((q) => q.id);

describe('affordablePack: the question phase has a budget', () => {
  it('keeps every question for the default school, even at 20 years', () => {
    const input = inputOf();
    expect(affordablePack(input, 20 * YEAR, 1)).toBe(input.pack);
  });
  it('keeps the questions when the hull is small, whatever the school', () => {
    const input = inputOf({ schools: [solar] });
    expect(affordablePack(input, 0.5 * YEAR, 1)).toBe(input.pack);
  });
  it('leaves out the dearest questions first (the 真太阳时 pillar walks) and keeps the order of the rest', () => {
    const input = inputOf({ schools: [solar] });
    const out = affordablePack(input, 20 * YEAR, 1);
    const kept = ids(out);
    expect(kept).not.toContain('pillar_day');
    expect(kept).not.toContain('hour_branch');
    expect(kept).toContain('weekday');
    expect(kept).toEqual(ids(input.pack).filter((id) => kept.includes(id)));
    expect(out.hash).toBe(input.pack.hash);
  });
  it('two live variants at 20 years no longer fit, and the pillar questions go first', () => {
    const input = inputOf();
    const out = affordablePack(input, 20 * YEAR, 2);
    expect(ids(out).length).toBeLessThan(ids(input.pack).length);
    expect(ids(out)).not.toContain('pillar_year');
    expect(ids(out)).toContain('weekday');
  });
  it('is a function of its arguments', () => {
    const input = inputOf({ schools: [solar] });
    expect(ids(affordablePack(input, 20 * YEAR, 2))).toEqual(
      ids(affordablePack(input, 20 * YEAR, 2)),
    );
    expect(QUESTION_BUDGET_MS).toBeGreaterThan(10_200);
  });
});
