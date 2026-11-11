import { describe, expect, it } from 'vitest';
import { buildDeriveInput } from '../engine/input.js';
import { variantKey, variantsOf } from '../engine/variants.js';
import {
  type AnswerEntry,
  type AnswerValue,
  CaseSettings,
  type DeriveInput,
  type HardPredicateSpec,
  type IntervalSet,
  NextQuestion,
  type Question,
  type QuestionPack,
  type RunnerKind,
} from '../types.js';
import { appliesNow, informationGain, planQuestions, selectNext, settleList } from './index.js';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const text = { en: 'x' };
const q = (id: string, predicate: HardPredicateSpec, extra: Partial<Question> = {}): Question => ({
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
const soft = (id: string): Question => ({
  id,
  category: 'events',
  strength: 'soft',
  predicate: { kind: 'technique_rule', technique: 'transit' },
  repeat: 2,
  reliability: 0.6,
  effort: 3,
  text,
  why: text,
});
const packOf = (questions: Question[]): QuestionPack => ({
  ref: 'rectification-test@1.0.0',
  hash: '0123456789abcdef',
  name: text,
  questions,
  techniques: [],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});

/** Kuala Lumpur: UTC+8 all through the 1980s. */
const KL = { id: 'p1', name: 'KL', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' } as const;
const OSLO = { id: 'p1', name: 'Tromso', lat: 70, lon: 19, tz: 'Europe/Oslo' } as const;
const SPAN = { from: Date.UTC(1980, 0, 1), to: Date.UTC(1990, 0, 1) };
const tzOf = (offset_s: number) => ({
  source: { kind: 'manual' as const },
  places: { p1: [{ from: SPAN.from, to: SPAN.to, offset_s }] },
});
/** Local midnight in Kuala Lumpur of a civil date. */
const klMidnight = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) - 8 * HOUR;

const answered = (value: AnswerValue): AnswerEntry => ({
  state: 'answered',
  value,
  answered_at: '2026-11-12T10:00:00+08:00',
  history: [],
});
const withState = (state: 'skipped' | 'cleared'): AnswerEntry => ({
  state,
  answered_at: '2026-11-12T10:00:00+08:00',
  history: [],
});

function inputOf(
  questions: Question[],
  over: {
    settings?: Partial<CaseSettings>;
    answers?: Record<string, AnswerEntry>;
    place?: typeof KL | typeof OSLO | null;
    runner?: RunnerKind;
  } = {},
): DeriveInput {
  const place = over.place === undefined ? KL : over.place;
  return buildDeriveInput({
    stage: 'hard',
    settings: CaseSettings.parse({
      range: { from: '1984-03-01', to: '1984-03-31', entered_as: 'solar' },
      places: place ? [place] : [],
      gender: 'female',
      ...over.settings,
    }),
    answers: over.answers ?? {},
    pack: packOf(questions),
    tz: tzOf(place === OSLO ? 3600 : 8 * 3600),
    runner: over.runner ?? 'browser-worker',
  });
}
/** The same feasible set for every variant of the case. */
function feasibleOf(input: DeriveInput, set: IntervalSet) {
  return new Map(variantsOf(input.settings).map((v) => [variantKey(v), set]));
}
const weekdays = (start: number, days: number): IntervalSet => [{ start, end: start + days * DAY }];
const ids = (xs: NextQuestion[]) => xs.map((x) => x.question);

describe('informationGain (hand-computed)', () => {
  it('a 1 : 3 split of the feasible time is 0.8113 bits', () => {
    expect(informationGain([1 * HOUR, 3 * HOUR], 4 * HOUR)).toBeCloseTo(0.811278, 5);
  });
  it('twelve equal cells are log2(12) bits, one cell is nothing', () => {
    expect(informationGain(Array(12).fill(2 * HOUR), 24 * HOUR)).toBeCloseTo(Math.log2(12), 9);
    expect(informationGain([5 * HOUR], 5 * HOUR)).toBe(0);
  });
  it('cells that overlap completely are normalised and tell nothing', () => {
    expect(informationGain([2 * HOUR, 2 * HOUR], 2 * HOUR)).toBe(0);
  });
  it('nothing feasible gives 0', () => {
    expect(informationGain([], 0)).toBe(0);
    expect(informationGain([0, 0], HOUR)).toBe(0);
  });
});

describe('gain over the real predicates', () => {
  const weekday = q('weekday', { kind: 'weekday' });
  it('seven civil days keep one weekday each: log2(7) bits, rank = reliability x gain / effort', () => {
    const input = inputOf([weekday]);
    const f = feasibleOf(input, weekdays(klMidnight(1984, 3, 5), 7));
    const [first] = selectNext({ input, feasible: f, n: 5 });
    expect(first?.question).toBe('weekday');
    expect(first?.gain_bits).toBeCloseTo(Math.log2(7), 8);
    expect(first?.rank).toBeCloseTo((0.8 * Math.log2(7)) / 2, 8);
    expect(first?.effort).toBe(2);
    expect(first?.from).toEqual({ total_ms: 7 * DAY, windows: 1, days: 7, hours_per_day: 24 });
    // After a weekday answer one day in seven is left.
    expect(first?.to_expected).toEqual({ total_ms: DAY, windows: 1, days: 1, hours_per_day: 24 });
  });
  it('eight days: one weekday keeps two, the others one: 2.75 bits', () => {
    const input = inputOf([weekday]);
    const f = feasibleOf(input, weekdays(klMidnight(1984, 3, 5), 8));
    expect(selectNext({ input, feasible: f, n: 5 })[0]?.gain_bits).toBeCloseTo(2.75, 8);
  });
  it('the twelve 时辰 of whole days are log2(12) bits', () => {
    const input = inputOf([q('hour', { kind: 'hour_branch_in' })]);
    const f = feasibleOf(input, weekdays(klMidnight(1984, 3, 5), 7));
    expect(selectNext({ input, feasible: f, n: 5 })[0]?.gain_bits).toBeCloseTo(Math.log2(12), 8);
  });
  it('the 24 clock hours are log2(24) bits', () => {
    const input = inputOf([q('clock', { kind: 'clock_between' })]);
    const f = feasibleOf(input, weekdays(klMidnight(1984, 3, 5), 7));
    expect(selectNext({ input, feasible: f, n: 5 })[0]?.gain_bits).toBeCloseTo(Math.log2(24), 8);
  });
  it('three whole years: a year question is log2(3) bits; a year pillar sees 4 lichun years (1.74)', () => {
    const input = inputOf([
      q('when', { kind: 'date_between' }),
      q('year_pillar', { kind: 'pillar_equals', pillar: 'year' }),
    ]);
    const f = feasibleOf(input, weekdays(klMidnight(1984, 1, 1), 366 + 365 + 365));
    const out = selectNext({ input, feasible: f, n: 5 });
    const by = (id: string) => out.find((x) => x.question === id)?.gain_bits ?? Number.NaN;
    expect(by('when')).toBeCloseTo(Math.log2(3), 4);
    // 1984 starts before 立春 (癸亥, 34 days), then 甲子 365, 乙丑 365 and 丙寅 332 days: H(34, 365, 365, 332).
    const p = [34, 365, 365, 332].map((d) => d / 1096);
    expect(by('year_pillar')).toBeCloseTo(-p.reduce((s, x) => s + x * Math.log2(x), 0), 1);
  });
  it('a 农历 birthday keeps one day in about 354: about 8.5 bits over two years', () => {
    const input = inputOf([q('lunar', { kind: 'lunar_date' })]);
    const f = feasibleOf(input, weekdays(klMidnight(1984, 1, 1), 731));
    const gain = selectNext({ input, feasible: f, n: 5 })[0]?.gain_bits ?? 0;
    expect(gain).toBeGreaterThan(8.1);
    expect(gain).toBeLessThan(8.9);
  });
  it('every hard kind can be asked and gains something over two years', () => {
    const kinds: HardPredicateSpec[] = [
      { kind: 'pillar_equals', pillar: 'month' },
      { kind: 'hour_branch_in' },
      { kind: 'sun_state', dark_below_deg: -6, light_above_deg: -0.833 },
      { kind: 'weekday' },
      { kind: 'lunar_date' },
      { kind: 'zodiac_animal' },
      { kind: 'yun_age', sect: 1 },
      { kind: 'moon_sign' },
      { kind: 'asc_sign' },
      { kind: 'mc_sign' },
      { kind: 'clock_between' },
      { kind: 'date_between' },
    ];
    const input = inputOf(kinds.map((k, i) => q(`k${i}`, k)));
    const f = feasibleOf(input, weekdays(klMidnight(1984, 1, 1), 731));
    const out = selectNext({ input, feasible: f, n: 20 });
    // The 起运 age of two birth years is a long chain of narrow cells; zodiac needs more than a year to differ.
    expect(out.map((x) => x.question).sort()).toEqual(kinds.map((_, i) => `k${i}`).sort());
    for (const x of out) expect(NextQuestion.safeParse(x).success).toBe(true);
  });
});

describe('selection rules', () => {
  const a = q('a', { kind: 'weekday' });
  const b = q('b', { kind: 'weekday' });
  const input = (qs: Question[], over: Parameters<typeof inputOf>[1] = {}) => inputOf(qs, over);
  const week = (i: DeriveInput) => feasibleOf(i, weekdays(klMidnight(1984, 3, 5), 7));

  it('is deterministic and breaks ties by pack order', () => {
    const i = input([a, b]);
    expect(ids(selectNext({ input: i, feasible: week(i), n: 5 }))).toEqual(['a', 'b']);
    expect(selectNext({ input: i, feasible: week(i), n: 5 })).toEqual(
      selectNext({ input: i, feasible: week(i), n: 5 }),
    );
    const j = input([b, a]);
    expect(ids(selectNext({ input: j, feasible: week(j), n: 5 }))).toEqual(['b', 'a']);
  });
  it('ranks by gain over effort and honours n', () => {
    const cheap = q('hour', { kind: 'hour_branch_in' }, { effort: 1 });
    const dear = q('clock', { kind: 'clock_between' }, { effort: 5 });
    const i = input([dear, a, cheap]);
    const out = selectNext({ input: i, feasible: week(i), n: 2 });
    expect(ids(out)).toEqual(['hour', 'a']);
    expect(selectNext({ input: i, feasible: week(i), n: 0 })).toEqual([]);
  });
  it('hides a question whose applies_when fails, and one that needs a missing capability', () => {
    const asc = q('asc', { kind: 'asc_sign' }, { applies_when: { place: 'known' } });
    const noPlace = input([a, asc], { place: null });
    expect(ids(selectNext({ input: noPlace, feasible: week(noPlace), n: 5 }))).toEqual(['a']);
    const withPlace = input([a, asc]);
    expect(ids(selectNext({ input: withPlace, feasible: week(withPlace), n: 5 }))).toContain('asc');
    // A runner without the angle kernel: the question is not proposed (the run store lists it as unavailable).
    const noAngles = {
      ...withPlace,
      capabilities: withPlace.capabilities.filter((c) => c !== 'kernel.angles'),
    };
    expect(ids(selectNext({ input: noAngles, feasible: week(noAngles), n: 5 }))).toEqual(['a']);
  });
  it('sets aside a question that cannot prune any variant (no place, polar Ascendant)', () => {
    const asc = q('asc', { kind: 'asc_sign' });
    const bare = input([a, asc], { place: null });
    expect(ids(selectNext({ input: bare, feasible: week(bare), n: 5 }))).toEqual(['a']);
    const polar = input([a, asc], { place: OSLO });
    expect(ids(selectNext({ input: polar, feasible: week(polar), n: 5 }))).toEqual(['a']);
  });
  it('does not ask again what was answered or skipped, and asks again what was cleared', () => {
    const i = input([a, b], {
      answers: { a: answered({ kind: 'weekday', weekday: 1 }), b: withState('skipped') },
    });
    expect(selectNext({ input: i, feasible: week(i), n: 5 })).toEqual([]);
    const j = input([a, b], { answers: { a: withState('cleared') } });
    expect(ids(selectNext({ input: j, feasible: week(j), n: 5 }))).toEqual(['a', 'b']);
  });
  it('hides a question whose best gain is under epsilon', () => {
    // One civil day: a weekday question cannot cut it. Twelve 时辰 still can.
    const i = input([a, q('hour', { kind: 'hour_branch_in' })]);
    const f = feasibleOf(i, weekdays(klMidnight(1984, 3, 5), 1));
    expect(ids(selectNext({ input: i, feasible: f, n: 5 }))).toEqual(['hour']);
  });
  it('an unknown gender (two variants) changes the 起运 question only', () => {
    const qs = [q('hour', { kind: 'hour_branch_in' }), q('yun', { kind: 'yun_age', sect: 1 })];
    const run = (gender: 'female' | 'unknown') => {
      const i = input(qs, { settings: { gender } });
      return selectNext({
        input: i,
        feasible: feasibleOf(i, weekdays(klMidnight(1984, 1, 1), 731)),
        n: 5,
      });
    };
    const by = (xs: NextQuestion[], id: string) => xs.find((x) => x.question === id);
    expect(by(run('unknown'), 'hour')).toEqual(by(run('female'), 'hour'));
    expect(by(run('unknown'), 'yun')?.gain_bits).not.toBe(by(run('female'), 'yun')?.gain_bits);
  });
  it('gives nothing for an empty feasible set', () => {
    const i = input([a]);
    expect(selectNext({ input: i, feasible: feasibleOf(i, []), n: 5 })).toEqual([]);
    expect(selectNext({ input: i, feasible: new Map(), n: 5 })).toEqual([]);
  });
  it('shows documents only in the settle list, ordered by reliability x gain', () => {
    const docClock = q(
      'doc_clock',
      { kind: 'clock_between' },
      { category: 'documents', reliability: 0.95, effort: 5 },
    );
    const docDate = q(
      'doc_date',
      { kind: 'date_between' },
      { category: 'documents', reliability: 0.98, effort: 4 },
    );
    const i = input([docClock, a, docDate]);
    const f = feasibleOf(i, weekdays(klMidnight(1984, 3, 5), 7));
    expect(ids(selectNext({ input: i, feasible: f, n: 5 }))).toEqual(['a']);
    // Seven days: a date document keeps one of 1 year bin (0 bits); the clock document keeps an hour in 24.
    expect(settleList({ input: i, feasible: f })).toEqual(['doc_clock']);
  });
  it('with no range at all only a date question is proposed, cheapest first; date documents settle', () => {
    const when = q('when', { kind: 'date_between' }, { effort: 1, reliability: 0.9 });
    const dearer = q('when2', { kind: 'date_between' }, { effort: 3, reliability: 0.9 });
    const doc = q('doc_date', { kind: 'date_between' }, { category: 'documents', effort: 4 });
    const i = input([dearer, a, when, doc], { settings: { range: null } });
    const out = selectNext({ input: i, feasible: new Map(), n: 5 });
    expect(ids(out)).toEqual(['when', 'when2']);
    expect(out[0]).toMatchObject({ gain_bits: 0, from: { total_ms: 0, windows: 0, days: 0 } });
    expect(settleList({ input: i, feasible: new Map() })).toEqual(['doc_date']);
    // A date answer gives a range again, and then the normal rules apply.
    const bounded = input([when, a], {
      settings: { range: null },
      answers: { other: answered({ kind: 'year_range', from_year: 1984, to_year: 1984 }) },
    });
    const f = feasibleOf(bounded, weekdays(klMidnight(1984, 3, 5), 7));
    expect(ids(selectNext({ input: bounded, feasible: f, n: 5 }))).toContain('a');
  });
  it('event questions appear only when soft is on and no hard question clears epsilon', () => {
    const one = (i: DeriveInput) => feasibleOf(i, weekdays(klMidnight(1984, 3, 5), 1));
    const off = input([a, soft('marriage')]);
    expect(selectNext({ input: off, feasible: one(off), n: 5 })).toEqual([]);
    const on = input([a, soft('marriage')], {
      settings: { soft: { enabled: true, techniques: [] } },
    });
    const out = selectNext({ input: on, feasible: one(on), n: 5 });
    expect(out).toMatchObject([{ question: 'marriage', gain_bits: 0, rank: 0 }]);
    // A hard question that clears epsilon comes first and the event question waits.
    const both = input([soft('marriage'), a], {
      settings: { soft: { enabled: true, techniques: [] } },
    });
    expect(ids(selectNext({ input: both, feasible: week(both), n: 5 }))).toEqual(['a']);
    // Two answers fill a question with repeat 2.
    const full = input([soft('marriage')], {
      settings: { soft: { enabled: true, techniques: [] } },
      answers: {
        'marriage#1': answered({ kind: 'event', category: 'marriage', date: '2010' }),
        'marriage#2': withState('skipped'),
      },
    });
    expect(selectNext({ input: full, feasible: one(full), n: 5 })).toEqual([]);
  });
});

describe('appliesNow', () => {
  const settings = (over: Partial<CaseSettings> = {}) => CaseSettings.parse(over);
  const place = { id: 'p1', lat: 1, lon: 1, tz: 'Asia/Kuala_Lumpur' };
  const base = q('x', { kind: 'weekday' });
  const ctx = (s: CaseSettings, answers: Record<string, AnswerEntry> = {}) => ({
    settings: s,
    answers,
  });
  it('no applies_when always applies', () => {
    expect(appliesNow(base, ctx(settings()))).toBe(true);
  });
  it('place, gender and range need to be known', () => {
    const w = (applies_when: Question['applies_when']) =>
      q('x', { kind: 'weekday' }, { applies_when });
    expect(appliesNow(w({ place: 'known' }), ctx(settings()))).toBe(false);
    expect(appliesNow(w({ place: 'known' }), ctx(settings({ places: [place] })))).toBe(true);
    expect(appliesNow(w({ gender: 'known' }), ctx(settings()))).toBe(false);
    expect(appliesNow(w({ gender: 'known' }), ctx(settings({ gender: 'male' })))).toBe(true);
    expect(appliesNow(w({ range: 'known' }), ctx(settings()))).toBe(false);
    const range = { from: '1984-01-01', to: '1984-12-31', entered_as: 'solar' as const };
    expect(appliesNow(w({ range: 'known' }), ctx(settings({ range })))).toBe(true);
    // A date answer is a range too.
    const dated = answered({ kind: 'year_range', from_year: 1984, to_year: 1985 });
    expect(appliesNow(w({ range: 'known' }), ctx(settings(), { when: dated }))).toBe(true);
  });
  it('answered and unanswered read live answers only', () => {
    const w = (applies_when: Question['applies_when']) =>
      q('x', { kind: 'weekday' }, { applies_when });
    const a1 = answered({ kind: 'weekday', weekday: 2 });
    expect(appliesNow(w({ answered: ['y'] }), ctx(settings()))).toBe(false);
    expect(appliesNow(w({ answered: ['y'] }), ctx(settings(), { y: a1 }))).toBe(true);
    expect(appliesNow(w({ answered: ['y'] }), ctx(settings(), { y: withState('skipped') }))).toBe(
      false,
    );
    expect(
      appliesNow(w({ answered: ['y'] }), ctx(settings({ ignored_answers: ['y'] }), { y: a1 })),
    ).toBe(false);
    expect(appliesNow(w({ answered: ['y'] }), ctx(settings(), { 'y#2': a1 }))).toBe(true);
    expect(appliesNow(w({ unanswered: ['y'] }), ctx(settings(), { y: a1 }))).toBe(false);
    expect(appliesNow(w({ unanswered: ['y'] }), ctx(settings()))).toBe(true);
  });
});

describe('planQuestions', () => {
  it('gives the same lists as the two sync functions and gives the event loop turns', async () => {
    const pack = [
      q('doc_clock', { kind: 'clock_between' }, { category: 'documents', effort: 5 }),
      q('weekday', { kind: 'weekday' }),
      q('hour', { kind: 'hour_branch_in' }),
    ];
    const input = inputOf(pack);
    const feasible = feasibleOf(input, weekdays(klMidnight(1984, 3, 5), 7));
    let turns = 0;
    const plan = await planQuestions({ input, feasible }, { checkpoint: async () => void turns++ });
    expect(plan.next).toEqual(selectNext({ input, feasible, n: input.limits.next_questions }));
    expect(plan.settle).toEqual(settleList({ input, feasible }));
    expect(plan.settle).toEqual(['doc_clock']);
    expect(turns).toBeGreaterThan(30);
    expect((await planQuestions({ input, feasible, n: 1 })).next).toHaveLength(1);
  });
});
