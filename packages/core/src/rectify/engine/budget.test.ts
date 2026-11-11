import { describe, expect, it } from 'vitest';
import { goldenPack } from '../testing/golden.js';
import { CaseSettings, type CaseSettingsInput, type DeriveInput } from '../types.js';
import { affordablePack, QUESTION_BUDGET_MS, questionBudget } from './budget.js';
import { derive } from './derive.js';
import { buildDeriveInput } from './input.js';

const YEAR = 365 * 86_400_000;
const places = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    lat: 31,
    lon: 121 + i,
    tz: 'Asia/Shanghai',
  }));
const settingsOf = (over: Partial<CaseSettingsInput> = {}) =>
  CaseSettings.parse({ places: places(1), gender: 'male', ...over });
const inputOf = (over: Partial<CaseSettingsInput> = {}, pack = goldenPack()): DeriveInput =>
  buildDeriveInput({
    stage: 'hard',
    runner: 'browser-worker',
    settings: settingsOf(over),
    answers: {},
    pack,
    tz: { source: { kind: 'manual' }, places: {} },
  });
const solar = {
  id: 'solar',
  late_zi_next_day: true,
  true_solar_time: true,
  year_divide: 'lichun',
} as const;
// Two of the three share their conventions (as the reference cases of estimate/ do): the model still prices three groups.
const THREE_SCHOOLS = [
  { id: 'a', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
  { id: 'b', late_zi_next_day: false, true_solar_time: false, year_divide: 'lunar_new_year' },
  { id: 'c', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
] as const;
// Four civil rules that need no zone data, so a derive over many groups runs without a tz table.
const FOUR_CIVIL = [
  { id: 'c1', kind: 'manual_offset', minutes: 480 },
  { id: 'c2', kind: 'manual_offset', minutes: 450 },
  { id: 'c3', kind: 'manual_offset', minutes: 420 },
  { id: 'c4', kind: 'manual_offset', minutes: 540 },
] as const;
const ids = (p: { questions: { id: string }[] }) => p.questions.map((q) => q.id);
const PILLARS = ['pillar_year', 'pillar_month', 'pillar_day', 'pillar_hour', 'hour_branch'];
const budgetOf = (over: Partial<CaseSettingsInput>, years: number, groups: number) =>
  questionBudget(inputOf(over), years * YEAR, groups);

// The prices behind these numbers were measured on the E7 code (docs/handoffs/mre-E7-status.md, section F5): a pillar question costs
// 1.9 ms per year and group once its walk is cached (0.3 ms plain, 41 ms with 真太阳时), 农历 5 ms per year and 30 ms per group, 起运 2.2
// ms per year, Sun 39, Ascendant 35, Midheaven 17 and Moon 12 ms per year and (civil rule, place). The planner's bound usually leaves
// the dear four out for nothing; they are priced in full so the budget holds without it.
describe('questionBudget: the question phase has a budget that follows the measured costs', () => {
  it('the budget is 8 s of measured laptop time, the wait the old table allowed', () => {
    expect(QUESTION_BUDGET_MS).toBe(8_000);
  });

  it('keeps every question for the default school at 20 years, Sun and angles priced in (2.4 s)', () => {
    const input = inputOf();
    const b = questionBudget(input, 20 * YEAR, 1);
    expect(b.pack).toBe(input.pack);
    expect(b.skipped).toEqual([]);
    expect(b.kept_ms).toBe(2447);
    expect(affordablePack(input, 20 * YEAR, 1)).toBe(input.pack);
  });

  it('keeps the questions when the hull is small, whatever the school', () => {
    const input = inputOf({ schools: [solar] });
    expect(affordablePack(input, 0.5 * YEAR, 1)).toBe(input.pack);
  });

  it('keeps all five pillar questions at 20 years with two live variants (the old table dropped four of them)', () => {
    const input = inputOf();
    const b = questionBudget(input, 20 * YEAR, 2);
    expect(b.pack).toBe(input.pack);
    expect(b.kept_ms).toBe(2835);
  });

  it('keeps all pillar questions at 20 years with three schools and no answers (3.2 s, was 4.3 s with them left out)', () => {
    const input = inputOf({ schools: [...THREE_SCHOOLS] });
    const b = questionBudget(input, 20 * YEAR, 3);
    expect(ids(b.pack)).toEqual(expect.arrayContaining(PILLARS));
    expect(b.pack).toBe(input.pack);
    expect(b.kept_ms).toBe(3223);
  });

  it('keeps the pillar questions of one 真太阳时 school at 20 years: one cached walk of 0.85 s serves all five (4.1 s)', () => {
    const input = inputOf({ schools: [solar] });
    const b = questionBudget(input, 20 * YEAR, 1);
    expect(b.pack).toBe(input.pack);
    expect(b.kept_ms).toBe(4068);
  });

  it('leaves out the pillar questions when the cache cannot hold the walks of five 真太阳时 groups, and says what each cost', () => {
    // 5 groups x 95,445 segments is over the cache's 400,000: every pillar question walks every group again (21 s for the five
    // questions measured, 4.2 s for one). The 时辰 question is the cheapest of them and the first to find the budget too small.
    const input = inputOf({ schools: [solar] });
    const b = questionBudget(input, 20 * YEAR, 5);
    expect(b.skipped).toEqual([
      { id: 'hour_branch', cost_ms: 4157, left_ms: 813 },
      { id: 'pillar_year', cost_ms: 4287, left_ms: 813 },
      { id: 'pillar_month', cost_ms: 4287, left_ms: 813 },
      { id: 'pillar_day', cost_ms: 4287, left_ms: 813 },
      { id: 'pillar_hour', cost_ms: 4287, left_ms: 813 },
    ]);
    expect(ids(b.pack)).not.toContain('pillar_year');
    expect(ids(b.pack)).toContain('weekday');
    expect(ids(b.pack)).toEqual(ids(inputOf().pack).filter((id) => ids(b.pack).includes(id)));
    expect(b.pack.hash).toBe(input.pack.hash);
  });

  it('leaves out the Sun and Ascendant questions first at 20 years and twelve groups (4 civil rules x 3 schools)', () => {
    const b = budgetOf({ schools: [...THREE_SCHOOLS], civil: [...FOUR_CIVIL] }, 20, 12);
    expect(b.skipped).toEqual([
      { id: 'asc_sign', cost_ms: 2798, left_ms: 736 },
      { id: 'sun_state', cost_ms: 3118, left_ms: 736 },
    ]);
    expect(ids(b.pack)).toEqual(expect.arrayContaining(PILLARS));
    expect(b.kept_ms).toBe(7264);
  });

  it('60 years x 24 groups: finishes inside the budget, skips what does not fit and reports why', () => {
    const b = budgetOf(
      { schools: [...THREE_SCHOOLS], civil: [...FOUR_CIVIL], places: places(2) },
      60,
      24,
    );
    expect(b.skipped).toEqual([
      { id: 'pillar_year', cost_ms: 3166, left_ms: 1352 },
      { id: 'pillar_month', cost_ms: 3166, left_ms: 1352 },
      { id: 'pillar_day', cost_ms: 3166, left_ms: 1352 },
      { id: 'pillar_hour', cost_ms: 3166, left_ms: 1352 },
      { id: 'yun_age', cost_ms: 3406, left_ms: 1352 },
      { id: 'lunar_date', cost_ms: 7915, left_ms: 1352 },
      { id: 'mc_sign', cost_ms: 8155, left_ms: 1352 },
      { id: 'asc_sign', cost_ms: 16789, left_ms: 1352 },
      { id: 'sun_state', cost_ms: 18708, left_ms: 1352 },
    ]);
    // The question is skipped because its price is more than what is left, never for another reason.
    for (const s of b.skipped) expect(s.cost_ms).toBeGreaterThan(s.left_ms);
    expect(b.kept_ms).toBe(6648);
    expect(b.kept_ms).toBeLessThanOrEqual(QUESTION_BUDGET_MS);
    expect(ids(b.pack)).toEqual(
      expect.arrayContaining(['weekday', 'zodiac_animal', 'clock_span', 'hour_branch']),
    );
  });

  it('prices 起运 twice when the gender is unknown (one probe set per gender), nothing else changes', () => {
    const known = budgetOf(
      { schools: [...THREE_SCHOOLS], civil: [...FOUR_CIVIL], places: places(2) },
      60,
      24,
    );
    const unknown = budgetOf(
      { schools: [...THREE_SCHOOLS], civil: [...FOUR_CIVIL], places: places(2), gender: 'unknown' },
      60,
      24,
    );
    expect(known.skipped.find((s) => s.id === 'yun_age')?.cost_ms).toBe(3406);
    expect(unknown.skipped.find((s) => s.id === 'yun_age')?.cost_ms).toBe(6572);
    expect(unknown.skipped.filter((s) => s.id !== 'yun_age')).toEqual(
      known.skipped.filter((s) => s.id !== 'yun_age'),
    );
  });

  it('prices no Sun, Ascendant or Midheaven question without a place', () => {
    const input = inputOf({ places: [] });
    expect(questionBudget(input, 20 * YEAR, 1).kept_ms).toBe(628);
  });

  it('whatever the size, what is kept fits the budget and every skipped question exceeded what was left', () => {
    for (const years of [1, 5, 20, 40, 60]) {
      for (const groups of [1, 2, 3, 6, 12, 24, 96]) {
        for (const school of [THREE_SCHOOLS[0], solar]) {
          const b = budgetOf({ schools: [school] }, years, groups);
          expect(b.kept_ms, `${years} y x ${groups}`).toBeLessThanOrEqual(QUESTION_BUDGET_MS);
          for (const s of b.skipped) expect(s.cost_ms).toBeGreaterThan(s.left_ms);
          expect(b.pack.questions.length + b.skipped.length).toBe(goldenPack().questions.length);
        }
      }
    }
  });

  it('is a function of its arguments (same input, same pack, same report)', () => {
    const input = inputOf({ schools: [solar] });
    const a = questionBudget(input, 20 * YEAR, 5);
    const b = questionBudget(input, 20 * YEAR, 5);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('derive says when the budget left questions out', () => {
  // Twenty groups (4 manual civil rules x 5 places) over 60 years: the Sun question alone is priced at 47 s, the weekday at 0.1 s.
  const pack = (keep: string[]) => {
    const p = goldenPack();
    return { ...p, questions: p.questions.filter((q) => keep.includes(q.id)) };
  };

  it('sets questions_trimmed and keeps the cheap question when one is too dear', async () => {
    const input = buildDeriveInput({
      stage: 'hard',
      runner: 'browser-worker',
      settings: CaseSettings.parse({
        range: { from: '1965-01-01', to: '2024-12-31', entered_as: 'solar' },
        places: places(5),
        gender: 'male',
        civil: [...FOUR_CIVIL],
      }),
      answers: {},
      pack: pack(['weekday', 'sun_state']),
      tz: { source: { kind: 'manual' }, places: {} },
    });
    const res = await derive(input);
    expect(res.questions_trimmed).toBe(true);
    const asked = [...res.next_questions.map((q) => q.question), ...res.settle];
    expect(asked).toContain('weekday');
    expect(asked).not.toContain('sun_state');
  });

  it('leaves the flag out when nothing was left out', async () => {
    const input = buildDeriveInput({
      stage: 'hard',
      runner: 'browser-worker',
      settings: CaseSettings.parse({
        range: { from: '1990-01-01', to: '1994-12-31', entered_as: 'solar' },
        places: places(1),
        gender: 'male',
        civil: [FOUR_CIVIL[0]],
      }),
      answers: {},
      pack: pack(['weekday', 'sun_state']),
      tz: { source: { kind: 'manual' }, places: {} },
    });
    const res = await derive(input);
    expect('questions_trimmed' in res).toBe(false);
  });
});
