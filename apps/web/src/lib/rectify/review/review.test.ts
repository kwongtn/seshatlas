import { type AnswerValue, QuestionPack } from '@seshatlas/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadArea } from '../../i18n/index.svelte.js';
import { measure, resultOf } from '../run/run.fixtures.js';
import {
  auditOf,
  describeValue,
  editKindOf,
  fieldsOf,
  groupAnswers,
  kindsOf,
  precisionsOf,
  questionIdOf,
  valueFrom,
} from './review.js';

beforeAll(async () => {
  await Promise.all([loadArea('rectify'), loadArea('rectifyReview')]);
});

const text = { en: 'x' };
const q = (id: string, category: string, predicate: object, extra: object = {}) => ({
  id,
  category,
  strength: 'hard',
  predicate,
  reliability: 0.8,
  effort: 1,
  text,
  why: text,
  ...extra,
});
const PACK = QuestionPack.parse({
  ref: 'review-test@1.0.0',
  hash: '0123456789abcdef',
  name: text,
  questions: [
    q('born', 'date', { kind: 'date_between' }),
    q('hour', 'time_of_day', { kind: 'hour_branch_in' }),
    q('year_pillar', 'chart_facts', { kind: 'pillar_equals', pillar: 'year' }),
    q(
      'marriage',
      'events',
      { kind: 'technique_rule', technique: 't' },
      { strength: 'soft', repeat: 3 },
    ),
  ],
  techniques: [],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});
const question = (id: string) => PACK.questions.find((x) => x.id === id);

describe('groups', () => {
  it('puts each answer under its question category, in pack order and by repeat number', () => {
    const groups = groupAnswers(
      ['marriage#10', 'zz', 'year_pillar', 'marriage#2', 'born', 'hour'],
      PACK,
    );
    expect(groups.map((g) => [g.id, g.rows.map((r) => r.key)])).toEqual([
      ['date', ['born']],
      ['time_of_day', ['hour']],
      ['chart_facts', ['year_pillar']],
      ['events', ['marriage#2', 'marriage#10']],
      ['unknown', ['zz']],
    ]);
    expect(groups[0]?.rows[0]?.question?.id).toBe('born');
    expect(groups[4]?.rows[0]?.question).toBeUndefined();
  });

  it('puts everything under "other" while no pack is loaded, and nothing when there are no answers', () => {
    expect(groupAnswers(['b', 'a#1'], null).map((g) => [g.id, g.rows.map((r) => r.key)])).toEqual([
      ['other', ['a#1', 'b']],
    ]);
    expect(groupAnswers([], PACK)).toEqual([]);
  });

  it('reads the question id of a repeated key', () => {
    expect(questionIdOf('marriage#3')).toBe('marriage');
    expect(questionIdOf('born')).toBe('born');
  });
});

describe('the kinds of value', () => {
  it('a hard question takes what its predicate takes, a soft one an event, an unknown one nothing', () => {
    expect(kindsOf(question('born'))).toEqual(['date_range', 'year_range', 'age_now']);
    expect(kindsOf(question('hour'))).toEqual(['branches']);
    expect(kindsOf(question('marriage'))).toEqual(['event']);
    expect(kindsOf(undefined)).toEqual([]);
  });

  it('the editor starts with the kind of the value, else the first the question takes', () => {
    const year: AnswerValue = { kind: 'year_range', from_year: 1990, to_year: 1991 };
    expect(editKindOf(question('born'), { state: 'answered', value: year })).toBe('year_range');
    expect(editKindOf(question('born'), { state: 'cleared' })).toBe('date_range');
    expect(editKindOf(undefined, { state: 'cleared' })).toBeNull();
  });

  it('a clock and the hour branches take a time precision, a date a date precision, the rest none', () => {
    expect(precisionsOf('clock')).toEqual(['exact', '5min', '15min', '60min']);
    expect(precisionsOf('branches')).toEqual(['exact', '5min', '15min', '60min']);
    expect(precisionsOf('date_range')).toEqual(['day', 'month', 'year']);
    expect(precisionsOf('event')).toEqual(['day', 'month', 'year']);
    expect(precisionsOf('ganzhi')).toEqual([]);
    expect(precisionsOf('sign')).toEqual([]);
  });
});

describe('the fields of the editor', () => {
  const values: AnswerValue[] = [
    { kind: 'choice', option: 'dark' },
    { kind: 'ganzhi', ganzhi: { stem: 6, branch: 6 } },
    { kind: 'ganzhi', ganzhi: { stem: 9, branch: 11 } },
    { kind: 'branches', branches: [0, 1, 11] },
    { kind: 'branch', branch: 4 },
    { kind: 'sign', sign: 11 },
    { kind: 'weekday', weekday: 0 },
    { kind: 'lunar_date', month: 2, day: 30 },
    { kind: 'lunar_date', year: 1988, month: 4, day: 1, leap: true },
    { kind: 'yun_age', years: 3, months: 11, days: 30 },
    { kind: 'clock', from: '04:30' },
    { kind: 'clock', from: '04:30', to: '05:15' },
    { kind: 'date_range', from: '1990-05-01', to: '1990-05-03' },
    { kind: 'year_range', from_year: 1988, to_year: 1990 },
    { kind: 'age_now', years: 36, as_of: '2026-11-12' },
    { kind: 'event', category: 'marriage', date: '2015-06', note: 'a note' },
    { kind: 'event', category: 'child_birth', date: '2018' },
    { kind: 'text', text: 'free words' },
  ];
  it.each(values)('a $kind value comes back unchanged through the fields', (v) => {
    expect(valueFrom(v.kind, fieldsOf(v, undefined, '2026-11-12'))).toEqual({ value: v });
  });

  it('starts a soft question on the event it is named for, and a new age on today', () => {
    const f = fieldsOf(undefined, question('marriage'), '2026-11-12');
    expect(f.ecat).toBe('marriage');
    expect(f.asof).toBe('2026-11-12');
  });

  it('sorts the branches and refuses what the schema refuses', () => {
    const f = fieldsOf(undefined, undefined, '2026-11-12');
    f.branches = [5, 1];
    expect(valueFrom('branches', f)).toEqual({ value: { kind: 'branches', branches: [1, 5] } });
    f.branches = [];
    expect(valueFrom('branches', f)).toEqual({ problem: 'invalid' });
    f.lm = '13';
    expect(valueFrom('lunar_date', f)).toEqual({ problem: 'invalid' });
    f.edate = '2015-13';
    expect(valueFrom('event', f)).toEqual({ problem: 'invalid' });
    f.text = '  ';
    expect(valueFrom('text', f)).toEqual({ problem: 'invalid' });
    f.yfrom = '19x0';
    f.yto = '1990';
    expect(valueFrom('year_range', f)).toEqual({ problem: 'invalid' });
    f.gz = '';
    expect(valueFrom('ganzhi', f)).toEqual({ problem: 'invalid' });
  });

  it('names an end before the start as its own problem', () => {
    const f = fieldsOf(undefined, undefined, '2026-11-12');
    f.cfrom = '05:00';
    f.cto = '04:00';
    expect(valueFrom('clock', f)).toEqual({ problem: 'order' });
    f.dfrom = '1990-05-03';
    f.dto = '1990-05-01';
    expect(valueFrom('date_range', f)).toEqual({ problem: 'order' });
    f.yfrom = '1991';
    f.yto = '1990';
    expect(valueFrom('year_range', f)).toEqual({ problem: 'order' });
    f.dto = '1990-05-03';
    expect(valueFrom('date_range', f)).toEqual({
      value: { kind: 'date_range', from: '1990-05-03', to: '1990-05-03' },
    });
  });
});

describe('what an answer holds, in words', () => {
  it.each([
    [{ kind: 'ganzhi', ganzhi: { stem: 6, branch: 6 } }, '庚午'],
    [{ kind: 'branches', branches: [0, 1] }, '子, 丑'],
    [{ kind: 'branch', branch: 4 }, 'Dragon (辰)'],
    [{ kind: 'sign', sign: 3 }, 'Cancer'],
    [{ kind: 'weekday', weekday: 6 }, 'Saturday'],
    [{ kind: 'choice', option: 'dawn_or_dusk' }, 'Dawn or dusk'],
    [{ kind: 'lunar_date', month: 2, day: 3 }, 'Lunar month 2, day 3'],
    [
      { kind: 'lunar_date', year: 1988, month: 4, day: 1, leap: true },
      'Lunar year 1988, month 4 (leap month), day 1',
    ],
    [{ kind: 'yun_age', years: 1, months: 0, days: 2 }, '1 year, 0 months, 2 days'],
    [{ kind: 'clock', from: '04:30' }, '04:30'],
    [{ kind: 'clock', from: '04:30', to: '05:00' }, '04:30 to 05:00'],
    [{ kind: 'year_range', from_year: 1988, to_year: 1990 }, '1988 to 1990'],
    [{ kind: 'age_now', years: 36, as_of: '2026-11-12' }, '36 years old on 2026-11-12'],
    [{ kind: 'event', category: 'marriage', date: '2015-06' }, 'Marriage, 2015-06'],
    [
      { kind: 'event', category: 'marriage', date: '2015-06', note: 'n' },
      'Marriage, 2015-06. Note: n',
    ],
    [{ kind: 'text', text: 'free words' }, 'free words'],
  ] as [AnswerValue, string][])('%j reads %s', (v, words) => {
    expect(describeValue(v)).toBe(words);
  });
});

describe('the audit of an answer', () => {
  const m = (windows: number) => ({ ...measure, windows });
  const row = (over: object) => ({
    answer: 'a',
    role: 'pruned' as const,
    before: m(4),
    after: m(1),
    ...over,
  });
  const said = (audit: ReturnType<typeof row>[] | null, over: object = {}) =>
    auditOf({ state: 'answered', ignored: false, audit, key: 'a', ...over });

  it('says what a pruning answer did to the feasible time, with the numbers of the row', () => {
    const s = said([row({})]);
    expect(s.key).toBe('rectify.review.audit.pruned');
    expect(s.params).toEqual({
      from: '4 windows, 1 day, 1 h a day',
      to: '1 window, 1 day, 1 h a day',
    });
  });

  it.each([
    [{ role: 'ranked' }, 'rectify.review.audit.ranked'],
    [{ role: 'ignored' }, 'rectify.review.audit.ignored'],
    [{ role: 'inert', reason: 'guess' }, 'rectify.review.audit.guess'],
    [{ role: 'inert', reason: 'no_place' }, 'rectify.review.audit.noPlace'],
    [{ role: 'inert', reason: 'polar_latitude' }, 'rectify.review.audit.polar'],
    [{ role: 'inert', reason: 'value_refused' }, 'rectify.review.audit.valueRefused'],
    [{ role: 'inert', reason: 'missing_capability' }, 'rectify.review.audit.missingCap'],
    [{ role: 'inert', reason: 'no_rule' }, 'rectify.review.audit.noRule'],
    [{ role: 'inert', reason: 'something_new' }, 'rectify.review.audit.other'],
    [
      { role: 'unavailable', reason: 'needs_capability', requires: 'ephemeris.swiss' },
      'rectify.review.audit.unavailable',
    ],
  ] as const)('%j reads %s', (over, key) => {
    expect(said([row(over)]).key).toBe(key);
  });

  it('names the latitude limit and the part that is missing', () => {
    expect(said([row({ role: 'inert', reason: 'polar_latitude' })]).params).toEqual({ lat: 66.5 });
    expect(
      said([row({ role: 'unavailable', reason: 'needs_capability', requires: 'ephemeris.swiss' })])
        .params,
    ).toEqual({ cap: 'the Swiss Ephemeris' });
  });

  it('puts the person own choices and the missing value before the row, and says when there is no row', () => {
    expect(said([row({})], { ignored: true }).key).toBe('rectify.review.audit.ignored');
    expect(said([row({})], { state: 'cleared' }).key).toBe('rectify.review.audit.noValue');
    expect(said(null).key).toBe('rectify.review.audit.notYet');
    expect(said([]).key).toBe('rectify.review.audit.notIn');
    expect(said([row({ answer: 'b' })]).key).toBe('rectify.review.audit.notIn');
  });

  it('is built on the fixtures a real result has', () => {
    expect(resultOf().audit).toEqual([]);
  });
});
