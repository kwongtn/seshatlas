import { type AnswerInput, QuestionPack } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import {
  type Draft,
  draftOf,
  emptyDraft,
  entriesOf,
  eventKindsOf,
  freeKey,
  inputOf,
  leftOf,
} from './events.js';

const t = (en: string) => ({ en });
const base = { reliability: 0.6, effort: 3, why: t('x') };
const PACK = QuestionPack.parse({
  ref: 'events-test@1.0.0',
  hash: '0123456789abcdef',
  name: t('Test'),
  questions: [
    {
      ...base,
      id: 'weekday',
      category: 'date',
      strength: 'hard',
      predicate: { kind: 'weekday' },
      text: t('Weekday'),
    },
    ...(['bereavement', 'marriage'] as const).map((id) => ({
      ...base,
      id,
      category: 'events',
      strength: 'soft',
      predicate: { kind: 'technique_rule', technique: 'tech' },
      repeat: id === 'marriage' ? 2 : 1,
      text: t(id),
    })),
    // a soft question that is no event category cannot hold an event answer
    {
      ...base,
      id: 'events',
      category: 'events',
      strength: 'soft',
      predicate: { kind: 'technique_rule', technique: 'tech' },
      text: t('events'),
    },
  ],
  techniques: [],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});

const draft = (over: Partial<Draft>): Draft => ({ ...emptyDraft(), ...over });
const answered = (date: string, over: Partial<AnswerInput> = {}): AnswerInput => ({
  state: 'answered',
  value: { kind: 'event', category: 'marriage', date },
  ...over,
});

describe('the kinds of event', () => {
  it('are the pack’s soft questions that name an event category, in pack order, with their answer keys', () => {
    const kinds = eventKindsOf(PACK);
    expect(kinds.map((k) => k.id)).toEqual(['bereavement', 'marriage']);
    expect(kinds.map((k) => k.keys)).toEqual([['bereavement#1'], ['marriage#1', 'marriage#2']]);
    expect(eventKindsOf(null)).toEqual([]);
  });
});

describe('a draft becomes an answer', () => {
  it('is as long as the chosen exactness and states that precision', () => {
    const f = { year: '2015', month: '6', day: '9', note: ' a note ' };
    expect(inputOf('marriage', draft({ ...f, precision: 'year' }))).toEqual({
      state: 'answered',
      value: { kind: 'event', category: 'marriage', date: '2015', note: 'a note' },
      precision: 'year',
      confidence: 'think_so',
    });
    expect(inputOf('marriage', draft({ ...f, precision: 'month' }))?.value).toMatchObject({
      date: '2015-06',
    });
    expect(
      inputOf('marriage', draft({ ...f, precision: 'day', confidence: 'certain' })),
    ).toMatchObject({
      value: { date: '2015-06-09' },
      precision: 'day',
      confidence: 'certain',
    });
  });

  it('keeps what was typed for "not sure" but states the year', () => {
    expect(
      inputOf('divorce', draft({ year: '2015', month: '6', day: '9', precision: 'unsure' })),
    ).toMatchObject({
      value: { category: 'divorce', date: '2015-06-09' },
      precision: 'year',
    });
    expect(inputOf('divorce', draft({ year: '2015', precision: 'unsure' }))).toMatchObject({
      value: { date: '2015' },
      precision: 'year',
    });
  });

  it('is refused while incomplete or outside the contract', () => {
    expect(inputOf('marriage', draft({ year: '' }))).toBeNull();
    expect(inputOf('marriage', draft({ year: '1700' }))).toBeNull();
    expect(inputOf('marriage', draft({ year: '2015', precision: 'month' }))).toBeNull();
    expect(inputOf('marriage', draft({ year: '2015', month: '6', precision: 'day' }))).toBeNull();
    expect(
      inputOf('marriage', draft({ year: '2015', month: '2', day: '30', precision: 'day' })),
    ).toBeNull();
    expect(
      inputOf('marriage', draft({ year: '2015', month: '13', precision: 'month' })),
    ).toBeNull();
    expect(inputOf('marriage', draft({ year: '2015', day: '3', precision: 'unsure' }))).toBeNull();
    expect(inputOf('marriage', draft({ year: '2015', note: 'x'.repeat(201) }))).toBeNull();
  });
});

describe('entries', () => {
  const [bereavement, marriage] = eventKindsOf(PACK);
  if (!bereavement || !marriage) throw new Error('fixture');
  const answers: Record<string, AnswerInput> = {
    'marriage#1': answered('2015-06', { precision: 'month', confidence: 'certain' }),
    'marriage#2': answered('2020', { precision: 'year' }),
  };
  const answerOf = (k: string) => answers[k];

  it('are the answered slots of a kind, in key order, read at their exactness', () => {
    expect(entriesOf(marriage, answerOf)).toEqual([
      { key: 'marriage#1', precision: 'month', confidence: 'certain', date: '2015-06', note: '' },
      { key: 'marriage#2', precision: 'year', confidence: undefined, date: '2020', note: '' },
    ]);
    expect(entriesOf(bereavement, answerOf)).toEqual([]);
  });

  it('read a longer date with a stated year as "not sure", and a stated precision finer than the date as the date', () => {
    const one = (a: AnswerInput) =>
      entriesOf(marriage, (k) => (k === 'marriage#1' ? a : undefined))[0];
    expect(one(answered('2015-06-09', { precision: 'year' }))?.precision).toBe('unsure');
    expect(one(answered('2015-06', { precision: 'day' }))?.precision).toBe('month');
    expect(one(answered('2015-06-09', { precision: 'month' }))?.precision).toBe('month');
    expect(one(answered('2015-06-09'))?.precision).toBe('day');
  });

  it('go back into a draft', () => {
    const [first] = entriesOf(marriage, answerOf);
    if (!first) throw new Error('fixture');
    expect(draftOf(first)).toEqual({
      precision: 'month',
      year: '2015',
      month: '6',
      day: '',
      confidence: 'certain',
      note: '',
    });
  });

  it('leave the free slot to the next entry: a cleared slot, or a Skip it replaces; none when full', () => {
    expect(freeKey(marriage, answerOf)).toBeNull();
    expect(freeKey(marriage, (k) => (k === 'marriage#2' ? undefined : answers[k]))).toBe(
      'marriage#2',
    );
    expect(freeKey(marriage, (k) => (k === 'marriage#1' ? { state: 'cleared' } : answers[k]))).toBe(
      'marriage#1',
    );
    expect(freeKey(bereavement, () => ({ state: 'skipped' }))).toBe('bereavement#1');
  });

  it('know how a kind was left', () => {
    expect(leftOf(marriage, answerOf)).toBeNull();
    expect(
      leftOf(marriage, (k) => (k === 'marriage#1' ? { state: 'unknown' } : undefined)),
    ).toEqual({
      key: 'marriage#1',
      state: 'unknown',
    });
    expect(leftOf(marriage, () => ({ state: 'cleared' }))).toBeNull();
  });
});
