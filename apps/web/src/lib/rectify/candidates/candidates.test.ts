import { CaseSettings, QuestionPack, TimeWindow } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import {
  answerLabel,
  durationParts,
  gendersOf,
  isSelected,
  offsetText,
  schoolNames,
  selectionOf,
  spanText,
  spread,
} from './candidates.js';

const HOUR = 3_600_000;
const v = (over: Partial<TimeWindow['variants'][number]> = {}) => ({
  civil: 'tz',
  school: 'common',
  gender: 'female' as const,
  place: null,
  ...over,
});
const win = (start: number, ms: number, variants = [v()]) =>
  TimeWindow.parse({
    id: `${start}-${start + ms}`,
    start,
    end: start + ms,
    variants,
    local: [],
    supported_by: [],
  });

const text = { en: 'Question', 'zh-CN': '问题' };
const pack = QuestionPack.parse({
  ref: 'cand-test@1.0.0',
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
      text: { en: 'Born between', 'zh-CN': '出生于' },
      why: text,
    },
  ],
  techniques: [],
  schools: [
    {
      id: 'common',
      name: { en: 'Common', 'zh-CN': '通行' },
      conventions: { late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
    },
  ],
  default_school: 'common',
  margins: {},
  warnings: [],
});

describe('the headline figures', () => {
  it('finds the narrowest and the widest, and none for no windows', () => {
    expect(spread([])).toBeNull();
    expect(spread([win(0, 2 * HOUR), win(HOUR, 600_000), win(9 * HOUR, 5 * HOUR)])).toEqual({
      narrowest: 600_000,
      widest: 5 * HOUR,
    });
  });

  it.each([
    [500, [{ unit: 'ms', n: 500 }]],
    [1000, [{ unit: 's', n: 1 }]],
    [
      90_000,
      [
        { unit: 'm', n: 1 },
        { unit: 's', n: 30 },
      ],
    ],
    [2 * HOUR + 5000, [{ unit: 'h', n: 2 }]],
    [
      27 * HOUR + 20 * 60_000,
      [
        { unit: 'd', n: 1 },
        { unit: 'h', n: 3 },
      ],
    ],
  ])('words a width of %i ms with its largest unit and the one below', (ms, parts) => {
    expect(durationParts(ms)).toEqual(parts);
  });
});

describe('the clock of a window', () => {
  it('writes an offset with seconds only when it has some', () => {
    expect(offsetText(28_800)).toBe('UTC+08:00');
    expect(offsetText(-12_600)).toBe('UTC-03:30');
    expect(offsetText(29_143)).toBe('UTC+08:05:43');
  });

  it('writes the end with its date only when it is another day, and seconds only when an end has some', () => {
    expect(spanText('1990-05-01T10:15', '1990-05-01T11:05')).toEqual({
      from: '1990-05-01 10:15',
      to: '11:05',
    });
    expect(spanText('1990-05-01T23:30:00', '1990-05-02T00:20:00')).toEqual({
      from: '1990-05-01 23:30',
      to: '1990-05-02 00:20',
    });
    expect(spanText('1990-05-01T10:15:00', '1990-05-01T10:15:30')).toEqual({
      from: '1990-05-01 10:15:00',
      to: '10:15:30',
    });
  });
});

describe('the choice of a window', () => {
  it('writes the window, and the variant only when one variant fits', () => {
    const one = win(0, HOUR);
    const two = win(0, HOUR, [v(), v({ gender: 'male' })]);
    expect(selectionOf(one, '2026-11-12T10:00:00Z')).toEqual({
      start: 0,
      end: HOUR,
      variant: v(),
      selected_at: '2026-11-12T10:00:00Z',
    });
    expect(selectionOf(two, '2026-11-12T10:00:00Z').variant).toBeNull();
    expect(isSelected(selectionOf(one, 'x'), one)).toBe(true);
    expect(isSelected(selectionOf(one, 'x'), win(0, 2 * HOUR))).toBe(false);
    expect(isSelected(null, one)).toBe(false);
  });
});

describe('names', () => {
  const chain = ['en'];
  it('words an answer by its question, with the copy number, and by its key when the pack lacks it', () => {
    expect(answerLabel(pack, 'born', chain)).toBe('Born between');
    expect(answerLabel(pack, 'born#2', ['zh-CN', 'en'])).toBe('出生于 #2');
    expect(answerLabel(pack, 'gone', chain)).toBe('gone');
    expect(answerLabel(null, 'born', chain)).toBe('born');
  });

  it('names the schools a window fits in the case order: its own label, else the pack preset, else the id', () => {
    const settings = CaseSettings.parse({
      schools: [
        { id: 'common', late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
        {
          id: 'mine',
          label: 'My school',
          late_zi_next_day: false,
          true_solar_time: false,
          year_divide: 'lichun',
        },
        { id: 'other', late_zi_next_day: false, true_solar_time: true, year_divide: 'lichun' },
      ],
    });
    const w = win(0, HOUR, [
      v({ school: 'other' }),
      v({ school: 'common' }),
      v({ school: 'mine' }),
    ]);
    expect(schoolNames(w, settings, pack, chain)).toEqual(['Common', 'My school', 'other']);
  });

  it('lists the genders a window fits, female first', () => {
    expect(gendersOf(win(0, HOUR, [v({ gender: 'male' }), v()]))).toEqual(['female', 'male']);
    expect(gendersOf(win(0, HOUR))).toEqual(['female']);
  });
});
