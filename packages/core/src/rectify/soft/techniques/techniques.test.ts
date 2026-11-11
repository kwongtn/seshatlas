import { describe, expect, test } from 'vitest';
import {
  type AnswerEntry,
  type AnswerValue,
  CaseSettings,
  type Question,
  type QuestionPack,
  type Technique,
} from '../../types.js';
import {
  chosenTechniques,
  defaultTechniqueIds,
  eventWhen,
  NO_SCORE,
  orbFor,
  parseSignificator,
  ruleCitation,
  ruleSpecs,
  rulesForEvent,
  softEvents,
  sumSoftScores,
  techniqueIssues,
} from './index.js';

const words = { en: 'Text' };
const technique = (over: Partial<Technique> = {}): Technique => ({
  id: 'tech_a',
  kind: 'western.transit_to_angle',
  tradition: 'western',
  name: words,
  enabled_default: false,
  requires: ['ephemeris.astronomy'],
  orb_by_precision: { day: 1, month: 2, year: 3 },
  rules: [
    {
      id: 'marriage_a',
      event: 'marriage',
      significators: ['planet:venus', 'angle:dsc', 'aspect:conjunction'],
      label: words,
    },
    {
      id: 'marriage_b',
      event: 'marriage',
      significators: ['planet:saturn', 'angle:asc'],
      label: words,
    },
    {
      id: 'divorce_a',
      event: 'divorce',
      significators: ['planet:pluto', 'angle:dsc'],
      label: words,
    },
  ],
  source: 'Test table, not a real one',
  ...over,
});
const question = (id: string, soft: boolean): Question => ({
  id,
  category: soft ? 'events' : 'date',
  strength: soft ? 'soft' : 'hard',
  predicate: soft ? { kind: 'technique_rule', technique: 'tech_a' } : { kind: 'weekday' },
  ...(soft ? { repeat: 3 } : {}),
  reliability: 0.5,
  effort: 2,
  text: words,
  why: words,
});
const pack = (techniques: Technique[] = [technique()]): QuestionPack => ({
  ref: 'rectification-test@1.0.0',
  hash: '0123456789abcdef',
  name: { en: 'Test pack' },
  questions: [question('marriage', true), question('weekday', false)],
  techniques,
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});
const at = '2026-11-12T10:00:00+08:00';
const answer = (value: AnswerValue, extra: Partial<AnswerEntry> = {}): AnswerEntry => ({
  state: 'answered',
  value,
  answered_at: at,
  history: [],
  ...extra,
});
const event = (date: string): AnswerValue => ({ kind: 'event', category: 'marriage', date });

describe('techniqueIssues', () => {
  test('a table the techniques can read has none', () => {
    expect(techniqueIssues(technique())).toEqual([]);
  });

  test.each([
    ['an id with no colon', { significators: ['venus', 'angle:asc'] }, 'venus is not a western id'],
    [
      'a palace in a western rule',
      { significators: ['palace:spouse', 'planet:venus', 'angle:asc'] },
      'palace:spouse is not a western id',
    ],
    [
      'a body that is not Sun to Pluto',
      { significators: ['planet:chiron', 'angle:asc'] },
      'planet:chiron is not in the western list for planet',
    ],
    ['no angle', { significators: ['planet:venus'] }, 'no angle id'],
    ['no planet', { significators: ['angle:asc', 'aspect:trine'] }, 'no planet id'],
    [
      'an id twice',
      { significators: ['planet:venus', 'planet:venus', 'angle:asc'] },
      'an id is listed twice',
    ],
  ])('refuses %s', (_name, patch, line) => {
    const t = technique({
      rules: [{ id: 'bad', event: 'marriage', label: words, ...patch }],
    });
    expect(techniqueIssues(t).join('\n')).toContain(line);
  });

  test('each tradition has its own vocabulary and its own required id', () => {
    const rule = (significators: string[]) => ({
      id: 'r',
      event: 'marriage' as const,
      significators,
      label: words,
    });
    expect(techniqueIssues({ tradition: 'ziwei', rules: [rule(['palace:spouse'])] })).toEqual([]);
    expect(techniqueIssues({ tradition: 'ziwei', rules: [rule(['planet:venus'])] })).not.toEqual(
      [],
    );
    expect(
      techniqueIssues({
        tradition: 'bazi',
        rules: [rule(['ten_god:direct_wealth', 'gender:male'])],
      }),
    ).toEqual([]);
    expect(techniqueIssues({ tradition: 'bazi', rules: [rule(['gender:male'])] })).toEqual([
      'rule r: no ten_god id',
    ]);
  });

  test('parseSignificator splits at the first colon only', () => {
    expect(parseSignificator('planet:venus')).toEqual({ ns: 'planet', name: 'venus' });
    expect(parseSignificator('venus')).toBeNull();
    expect(parseSignificator(':venus')).toBeNull();
  });
});

describe('tables', () => {
  test('chosenTechniques keeps the pack order and drops ids the pack lacks', () => {
    const p = pack([technique({ id: 'b_second' }), technique({ id: 'a_first' })]);
    expect(chosenTechniques(p, ['a_first', 'gone', 'b_second']).map((t) => t.id)).toEqual([
      'b_second',
      'a_first',
    ]);
    expect(chosenTechniques(p, undefined)).toEqual([]);
  });

  test('defaultTechniqueIds are the enabled_default ones', () => {
    const p = pack([technique({ id: 'on', enabled_default: true }), technique({ id: 'off' })]);
    expect(defaultTechniqueIds(p)).toEqual(['on']);
  });

  test('a rule applies to the category of its event; each becomes one spec', () => {
    const t = technique();
    expect(rulesForEvent(t, 'marriage').map((r) => r.id)).toEqual(['marriage_a', 'marriage_b']);
    expect(ruleSpecs(t, 'marriage')).toEqual([
      { kind: 'technique_rule', technique: 'tech_a', rule: 'marriage_a' },
      { kind: 'technique_rule', technique: 'tech_a', rule: 'marriage_b' },
    ]);
    expect(ruleSpecs(t, 'education')).toEqual([]);
  });

  test('the orb follows the date precision', () => {
    const t = technique();
    expect([orbFor(t, 'day'), orbFor(t, 'month'), orbFor(t, 'year')]).toEqual([1, 2, 3]);
  });

  test('eventWhen reads the length of the date and never gets finer than what was said', () => {
    expect(eventWhen('2005')).toEqual({ precision: 'year', from: '2005-01-01', to: '2005-12-31' });
    expect(eventWhen('2004-02')).toEqual({
      precision: 'month',
      from: '2004-02-01',
      to: '2004-02-29',
    });
    expect(eventWhen('2005-02')).toEqual({
      precision: 'month',
      from: '2005-02-01',
      to: '2005-02-28',
    });
    expect(eventWhen('1900-02')?.to).toBe('1900-02-28');
    expect(eventWhen('2000-02')?.to).toBe('2000-02-29');
    expect(eventWhen('2005-04-09')).toEqual({
      precision: 'day',
      from: '2005-04-09',
      to: '2005-04-09',
    });
    // A stated coarser precision wins; a finer or time-of-day one does not.
    expect(eventWhen('2005-04-09', 'month')).toEqual({
      precision: 'month',
      from: '2005-04-01',
      to: '2005-04-30',
    });
    expect(eventWhen('2005', 'day')?.precision).toBe('year');
    expect(eventWhen('2005-04-09', '15min')?.precision).toBe('day');
    expect(eventWhen('2005-4-9')).toBeNull();
  });

  test('the citation names the pack and the source, the rule own source first', () => {
    const t = technique();
    const r = t.rules[0];
    if (!r) throw new Error('no rule');
    const c = ruleCitation(pack(), t, r);
    expect(c.pack).toEqual({ ref: 'rectification-test@1.0.0', name: { en: 'Test pack' } });
    expect(c.source).toBe('Test table, not a real one');
    expect(ruleCitation(pack(), t, { ...r, source: 'Rule source' }).source).toBe('Rule source');
  });
});

describe('softEvents', () => {
  const settings = CaseSettings.parse({});
  const events = (answers: Record<string, AnswerEntry>, ignored: string[] = []) =>
    softEvents({ answers, settings: { ...settings, ignored_answers: ignored }, pack: pack() });

  test('live event answers to a soft question, sorted by key', () => {
    const out = events({
      'marriage#2': answer(event('2010-06')),
      'marriage#1': answer(event('2001-03-04'), { precision: 'month' }),
    });
    expect(out.map((e) => [e.key, e.precision, e.from, e.to])).toEqual([
      ['marriage#1', 'month', '2001-03-01', '2001-03-31'],
      ['marriage#2', 'month', '2010-06-01', '2010-06-30'],
    ]);
  });

  test('skipped, ignored, guessed and non-event answers, and answers to a question the pack lacks, are left out', () => {
    const out = events(
      {
        'marriage#1': { state: 'skipped', answered_at: at, history: [] },
        'marriage#2': answer(event('2010')),
        'marriage#3': answer(event('2011'), { confidence: 'guess' }),
        'marriage#4': answer(event('2012'), { confidence: 'think_so' }),
        weekday: answer({ kind: 'weekday', weekday: 3 }),
        'other#1': answer(event('2013')),
      },
      ['marriage#2'],
    );
    expect(out.map((e) => e.key)).toEqual(['marriage#4']);
  });
});

describe('sumSoftScores', () => {
  test('counts add, an empty list is 0 of 0', () => {
    expect(sumSoftScores([])).toEqual(NO_SCORE);
    expect(
      sumSoftScores([
        { held: 1, tried: 2 },
        { held: 0, tried: 3 },
      ]),
    ).toEqual({ held: 1, tried: 5 });
  });
});
