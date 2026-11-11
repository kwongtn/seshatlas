import { CaseSettings, type Question } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { PACK, resultOf } from '../run/run.fixtures.js';
import {
  boundingOf,
  defaultsOf,
  documentsOf,
  inputFrom,
  kindsOf,
  nextKey,
  suggestedOf,
  valueFrom,
} from './questions.js';

const text = { en: 'x' };
const q = (over: Partial<Question> & Pick<Question, 'id'>): Question => ({
  category: 'date',
  strength: 'hard',
  predicate: { kind: 'weekday' },
  reliability: 0.8,
  effort: 1,
  text,
  why: text,
  ...over,
});
const none = () => undefined;

describe('nextKey', () => {
  it('uses the question id for a plain question and closes it once it has an answer in any state', () => {
    expect(nextKey(q({ id: 'a' }), [], none)).toBe('a');
    for (const state of ['answered', 'skipped', 'unknown', 'declined'] as const)
      expect(nextKey(q({ id: 'a' }), ['a'], () => state)).toBeNull();
  });

  it('opens a cleared answer again', () => {
    expect(nextKey(q({ id: 'a' }), ['a'], () => 'cleared')).toBe('a');
  });

  it('numbers a repeatable question from 1, takes the first free number, and closes at its limit', () => {
    const events = q({
      id: 'events',
      repeat: 2,
      predicate: { kind: 'technique_rule', technique: 't' },
    });
    expect(nextKey(events, [], none)).toBe('events#1');
    const held =
      (...held: string[]) =>
      (k: string) =>
        held.includes(k) ? ('answered' as const) : undefined;
    expect(nextKey(events, ['events#1'], held('events#1'))).toBe('events#2');
    expect(nextKey(events, ['events#1', 'events#2'], held('events#1', 'events#2'))).toBeNull();
    // a cleared slot is free again; an answer to another question never counts
    const state = (k: string) =>
      k === 'events#1'
        ? ('cleared' as const)
        : k === 'events#2'
          ? ('answered' as const)
          : undefined;
    expect(nextKey(events, ['events#1', 'events#2', 'other'], state)).toBe('events#1');
  });
});

describe('what is suggested', () => {
  const ctx = { settings: CaseSettings.parse({}), answers: {} };

  it('follows the engine list when there is a result, skipping ids the pack does not have', () => {
    const next = (question: string) => ({
      question,
      gain_bits: 1,
      effort: 1,
      rank: 1,
      from: resultOf().measure_before,
      to_expected: resultOf().measure_after,
    });
    const out = suggestedOf(
      PACK,
      resultOf({ next_questions: [next('year_pillar'), next('gone'), next('born')] }),
      ctx,
    );
    expect(out.map((s) => s.question.id)).toEqual(['year_pillar', 'born']);
    expect(out[0]?.next?.gain_bits).toBe(1);
  });

  it('without a result falls back to the hard questions of the pack in its own order, documents apart', () => {
    const pack = {
      ...PACK,
      questions: [q({ id: 'doc', category: 'documents' }), q({ id: 'b' }), q({ id: 'a' })],
    };
    expect(suggestedOf(pack, null, ctx).map((s) => s.question.id)).toEqual(['b', 'a']);
    expect(documentsOf(pack, null, ctx).map((d) => d.id)).toEqual(['doc']);
  });

  it('lists the records and bounding questions the engine names', () => {
    const result = resultOf({
      settle: ['born'],
      low_input: {
        ...resultOf().low_input,
        state: 'no_range',
        bounding_questions: ['born', 'nope'],
      },
    });
    expect(documentsOf(PACK, result, ctx).map((d) => d.id)).toEqual(['born']);
    expect(boundingOf(PACK, result).map((d) => d.id)).toEqual(['born']);
    expect(boundingOf(PACK, null)).toEqual([]);
  });
});

describe('the answer a form makes', () => {
  const today = '2026-11-12';
  const f = (over: Record<string, string>) => over;

  it('takes the value kinds from the predicate, and an event from a soft rule', () => {
    expect(kindsOf(q({ id: 'a', predicate: { kind: 'date_between' } }))).toEqual([
      'date_range',
      'year_range',
      'age_now',
    ]);
    expect(kindsOf(q({ id: 'a', predicate: { kind: 'technique_rule', technique: 't' } }))).toEqual([
      'event',
    ]);
  });

  it('builds each kind or refuses it', () => {
    expect(valueFrom('ganzhi', f({ pair: '6:6' }), today)).toEqual({
      kind: 'ganzhi',
      ganzhi: { stem: 6, branch: 6 },
    });
    expect(valueFrom('ganzhi', f({ pair: '6:7' }), today)).toBeNull(); // parity
    expect(valueFrom('ganzhi', f({}), today)).toBeNull();
    expect(valueFrom('branches', f({ branches: '0,11' }), today)).toEqual({
      kind: 'branches',
      branches: [0, 11],
    });
    expect(valueFrom('branches', f({ branches: '' }), today)).toBeNull();
    expect(valueFrom('weekday', f({ weekday: '0' }), today)).toEqual({
      kind: 'weekday',
      weekday: 0,
    });
    expect(valueFrom('weekday', f({ weekday: '' }), today)).toBeNull(); // an empty field is not Sunday
    expect(valueFrom('sign', f({ sign: '11' }), today)).toEqual({ kind: 'sign', sign: 11 });
    expect(valueFrom('sign', f({ sign: '12' }), today)).toBeNull();
    expect(valueFrom('clock', f({ from: '07:30' }), today)).toEqual({
      kind: 'clock',
      from: '07:30',
    });
    expect(valueFrom('clock', f({ from: '07:30', to: '08:00' }), today)).toEqual({
      kind: 'clock',
      from: '07:30',
      to: '08:00',
    });
    expect(valueFrom('clock', f({ from: '7:30' }), today)).toBeNull();
    expect(valueFrom('date_range', f({ from: '1990-05-01', to: '1990-05-03' }), today)).toEqual({
      kind: 'date_range',
      from: '1990-05-01',
      to: '1990-05-03',
    });
    expect(valueFrom('date_range', f({ from: '1990-05-04', to: '1990-05-03' }), today)).toBeNull();
    expect(valueFrom('year_range', f({ from_year: '1985', to_year: '1980' }), today)).toBeNull();
    expect(valueFrom('age_now', f({ years: '40' }), today)).toEqual({
      kind: 'age_now',
      years: 40,
      as_of: today,
    });
    expect(valueFrom('yun_age', f({ years: '3', months: '0', days: '0' }), today)).toEqual({
      kind: 'yun_age',
      years: 3,
      months: 0,
      days: 0,
    });
    expect(valueFrom('yun_age', f({ years: '11', months: '0', days: '0' }), today)).toBeNull();
    expect(
      valueFrom('lunar_date', f({ month: '2', day: '9', leap: 'on', year: '' }), today),
    ).toEqual({
      kind: 'lunar_date',
      month: 2,
      day: 9,
      leap: true,
    });
    expect(valueFrom('choice', f({ option: 'dark' }), today)).toEqual({
      kind: 'choice',
      option: 'dark',
    });
    expect(valueFrom('choice', f({ option: '' }), today)).toBeNull();
  });

  it('writes an event date as long as what was typed, and refuses a day without a month or one the month lacks', () => {
    const base = { category: 'marriage' };
    expect(valueFrom('event', f({ ...base, year: '2010' }), today)).toMatchObject({ date: '2010' });
    expect(valueFrom('event', f({ ...base, year: '2010', month: '3' }), today)).toMatchObject({
      date: '2010-03',
    });
    expect(
      valueFrom('event', f({ ...base, year: '2010', month: '3', day: '9', note: ' ' }), today),
    ).toEqual({
      kind: 'event',
      category: 'marriage',
      date: '2010-03-09',
    });
    expect(valueFrom('event', f({ ...base, year: '2010', day: '9' }), today)).toBeNull();
    expect(
      valueFrom('event', f({ ...base, year: '2010', month: '2', day: '30' }), today),
    ).toBeNull();
    expect(
      valueFrom('event', f({ ...base, year: '2011', month: '2', day: '29' }), today),
    ).toBeNull();
    expect(
      valueFrom('event', f({ ...base, year: '2012', month: '2', day: '29' }), today),
    ).not.toBeNull();
    expect(valueFrom('event', f({ ...base, year: '2010', month: '13' }), today)).toBeNull();
    expect(valueFrom('event', f({ ...base, year: '1700' }), today)).toBeNull();
    expect(
      valueFrom('event', f({ ...base, year: '2010', note: 'x'.repeat(201) }), today),
    ).toBeNull();
    expect(valueFrom('event', f({ category: 'nonsense', year: '2010' }), today)).toBeNull();
  });

  it('keeps a number an input handed back as text', () => {
    expect(valueFrom('weekday', { weekday: 3 as unknown as string }, today)).toEqual({
      kind: 'weekday',
      weekday: 3,
    });
  });

  it('puts a rounding on a clock time or a date range, a derived one on an event, and none elsewhere', () => {
    expect(
      inputFrom('clock', { from: '07:30', precision: '15min', confidence: 'think_so' }, today),
    ).toEqual({
      state: 'answered',
      value: { kind: 'clock', from: '07:30' },
      precision: '15min',
      confidence: 'think_so',
    });
    expect(
      inputFrom('clock', { from: '07:30', precision: 'month' }, today)?.precision,
    ).toBeUndefined();
    expect(
      inputFrom('weekday', { weekday: '2', precision: '15min' }, today)?.precision,
    ).toBeUndefined();
    expect(
      inputFrom('date_range', { from: '1990-05-01', to: '1990-05-02', precision: 'month' }, today)
        ?.precision,
    ).toBe('month');
    expect(
      inputFrom(
        'event',
        { category: 'divorce', year: '2001', month: '5', confidence: 'guess' },
        today,
      ),
    ).toMatchObject({
      precision: 'month',
      confidence: 'guess',
    });
    expect(inputFrom('weekday', {}, today)).toBeNull();
  });

  it('starts a document at certain and exact, any other question at "I think so" and a middle rounding', () => {
    expect(defaultsOf(q({ id: 'a', category: 'documents' }), 'clock')).toMatchObject({
      confidence: 'certain',
      precision: 'exact',
    });
    expect(defaultsOf(q({ id: 'a' }), 'clock')).toMatchObject({
      confidence: 'think_so',
      precision: '15min',
    });
    expect(defaultsOf(q({ id: 'a' }), 'date_range')).toMatchObject({
      confidence: 'think_so',
      precision: 'month',
    });
    expect(defaultsOf(q({ id: 'a' }), 'weekday')).toMatchObject({ confidence: 'think_so' });
    expect(defaultsOf(q({ id: 'a' }), 'weekday').weekday).toBeUndefined();
    // text inputs start as '' (never undefined), a 起运 age starts at 0 months and 0 days, and no select has a value
    expect(defaultsOf(q({ id: 'a' }), 'yun_age')).toMatchObject({
      years: '',
      months: '0',
      days: '0',
    });
    const event = defaultsOf(q({ id: 'a' }), 'event');
    expect(event).toMatchObject({ confidence: 'think_so', year: '', month: '', day: '', note: '' });
    expect(event.category).toBeUndefined();
  });
});
