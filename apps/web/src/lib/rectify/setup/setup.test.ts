import type { CivilVariant, Place, SchoolPreset, SchoolVariant } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import {
  addOffset,
  canAddOffset,
  checkDay,
  choiceOfOrder,
  defaultEnd,
  draftOfPlace,
  freePlaceId,
  lastDayAfter,
  lunarYear,
  ORDER_OF,
  parseMinutes,
  placeOfDraft,
  RUNNER_CHOICES,
  rangeDays,
  rangeLevel,
  rangeYears,
  removeRule,
  samePlaces,
  setOffset,
  toggleRule,
  toggleSchool,
  utcLabel,
} from './setup.js';

describe('range arithmetic', () => {
  it('checks a day as text: empty, not a day, outside the span, ok', () => {
    expect(checkDay('')).toBe('empty');
    expect(checkDay('2023-02-31')).toBe('invalid');
    expect(checkDay('23-1-1')).toBe('invalid');
    expect(checkDay('1899-12-31')).toBe('outside');
    expect(checkDay('2031-01-01')).toBe('outside');
    expect(checkDay('1900-01-01')).toBe('ok');
    expect(checkDay('2030-12-31')).toBe('ok');
    expect(checkDay('2000-02-29')).toBe('ok');
  });

  it('ends a range of n calendar years on the day before the anniversary', () => {
    expect(lastDayAfter('2000-01-01', 20)).toBe('2019-12-31');
    expect(lastDayAfter('1982-06-15', 1)).toBe('1983-06-14');
    expect(lastDayAfter('2000-02-29', 20)).toBe('2020-02-28');
  });

  it('proposes 20 years, and never past the end of the span', () => {
    expect(defaultEnd('1980-03-01')).toBe('2000-02-29');
    expect(defaultEnd('2020-01-01')).toBe('2030-12-31');
  });

  it('warns over 20 and over 60 years, and the default length is exactly fine', () => {
    expect(rangeLevel('2000-01-01', '2019-12-31')).toBe('ok');
    expect(rangeLevel('2000-01-01', '2020-01-01')).toBe('over20');
    expect(rangeLevel('1950-01-01', '2009-12-31')).toBe('over20');
    expect(rangeLevel('1950-01-01', '2010-01-01')).toBe('over60');
    expect(rangeLevel('1900-01-01', '2030-12-31')).toBe('over60');
    expect(rangeLevel('2000-05-05', '2000-05-05')).toBe('ok');
  });

  it('counts days with both ends included, and years to one decimal', () => {
    expect(rangeDays('2000-01-01', '2000-01-01')).toBe(1);
    expect(rangeDays('2000-01-01', '2000-12-31')).toBe(366);
    expect(rangeYears(rangeDays('2000-01-01', '2019-12-31'))).toBe(20);
    expect(rangeYears(rangeDays('1900-01-01', '2030-12-31'))).toBe(131);
  });
});

describe('the 农历 year', () => {
  it('takes a typed or bound year inside what the lookup answers', () => {
    const d = (year: string | number | null) => ({ year, month: '1', day: '1', leap: false });
    expect(lunarYear(d('1985'))).toBe(1985);
    expect(lunarYear(d(1985))).toBe(1985);
    expect(lunarYear(d(null))).toBeNull();
    expect(lunarYear(d(''))).toBeNull();
    expect(lunarYear(d(1900))).toBeNull();
    expect(lunarYear(d(2031))).toBeNull();
    expect(lunarYear(d(1985.5))).toBeNull();
  });
});

describe('places', () => {
  const kl: Place = {
    id: 'p1',
    name: 'Kuala Lumpur',
    lat: 3.139,
    lon: 101.6869,
    tz: 'Asia/Kuala_Lumpur',
  };

  it('round-trips a place through its draft', () => {
    const r = placeOfDraft(draftOfPlace(kl));
    expect('place' in r && samePlaces([r.place], [kl])).toBe(true);
    const noName = placeOfDraft({ ...draftOfPlace(kl), name: '   ' });
    expect('place' in noName && noName.place.name).toBe(undefined);
  });

  it('names the fields the contract refuses, and accepts text from a field', () => {
    const base = draftOfPlace(kl);
    const bad = (patch: Partial<typeof base>) => {
      const r = placeOfDraft({ ...base, ...patch });
      return 'bad' in r ? [...r.bad].sort() : [];
    };
    expect(bad({ lat: 91 })).toEqual(['lat']);
    expect(bad({ lon: '-181' })).toEqual(['lon']);
    expect(bad({ lat: null, lon: '' })).toEqual(['lat', 'lon']);
    expect(bad({ tz: '' })).toEqual(['tz']);
    expect(bad({ tz: 'Mars/Olympus' })).toEqual(['tz']);
    expect(bad({ lat: '3.5', lon: '101.5' })).toEqual([]);
  });

  it('hands out the lowest free id and none past five', () => {
    expect(freePlaceId([])).toBe('p1');
    expect(freePlaceId(['p1', 'p3'])).toBe('p2');
    expect(freePlaceId(['p1', 'p2', 'p3', 'p4', 'p5'])).toBeNull();
  });
});

describe('clock rules', () => {
  const tz: CivilVariant = { id: 'tz', kind: 'tz_rule' };

  it('adds and removes rules but keeps one, and never goes past four', () => {
    const both = toggleRule([tz], 'lmt', true);
    expect(both.map((v) => v.kind)).toEqual(['tz_rule', 'lmt']);
    expect(toggleRule(both, 'lmt', true)).toHaveLength(2);
    expect(toggleRule(both, 'lmt', false).map((v) => v.kind)).toEqual(['tz_rule']);
    expect(toggleRule([tz], 'tz_rule', false)).toEqual([tz]);
    expect(removeRule([tz], 'tz')).toEqual([tz]);

    let four = addOffset(addOffset(both));
    expect(four.map((v) => v.id)).toEqual(['tz', 'lmt', 'off1', 'off2']);
    expect(canAddOffset(four)).toBe(false);
    expect(addOffset(four)).toHaveLength(4);
    expect(toggleRule(removeRule(four, 'tz'), 'tz_rule', true)).toHaveLength(4);
    four = removeRule(four, 'off1');
    expect(addOffset(four).map((v) => v.id)).toEqual(['tz', 'lmt', 'off2', 'off1']);
  });

  it('keeps at most two fixed offsets even when there is room', () => {
    const two = addOffset(addOffset([tz]));
    expect(two).toHaveLength(3);
    expect(canAddOffset(two)).toBe(false);
  });

  it('sets an offset only on a fixed one, and reads minutes strictly', () => {
    const [a, b] = addOffset([tz]).slice(0, 2) as [CivilVariant, CivilVariant];
    expect(setOffset([a, b], 'off1', 450)[1]).toEqual({
      id: 'off1',
      kind: 'manual_offset',
      minutes: 450,
    });
    expect(setOffset([a, b], 'tz', 450)[0]).toEqual(a);
    expect(parseMinutes('480')).toBe(480);
    expect(parseMinutes('-840')).toBe(-840);
    expect(parseMinutes('841')).toBeNull();
    expect(parseMinutes('1.5')).toBeNull();
    expect(parseMinutes('')).toBeNull();
    expect(utcLabel(480)).toBe('UTC+08:00');
    expect(utcLabel(-210)).toBe('UTC-03:30');
    expect(utcLabel(0)).toBe('UTC+00:00');
  });
});

describe('school conventions', () => {
  const preset = (id: string, over: Partial<SchoolPreset['conventions']> = {}): SchoolPreset => ({
    id,
    name: { en: id },
    conventions: { late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun', ...over },
  });
  const presets = [
    preset('common'),
    preset('same_day', { late_zi_next_day: false }),
    preset('solar', { true_solar_time: true }),
  ];
  const common: SchoolVariant = {
    id: 'common',
    late_zi_next_day: true,
    true_solar_time: false,
    year_divide: 'lichun',
  };

  it('adds a preset in the pack order and drops it again, never the last', () => {
    const two = toggleSchool([common], presets, 'solar', true);
    expect(two.map((s) => s.id)).toEqual(['common', 'solar']);
    expect(two[1]).toEqual({
      id: 'solar',
      late_zi_next_day: true,
      true_solar_time: true,
      year_divide: 'lichun',
    });
    const three = toggleSchool(two, presets, 'same_day', true);
    expect(three.map((s) => s.id)).toEqual(['common', 'same_day', 'solar']);
    expect(toggleSchool(three, presets, 'solar', false).map((s) => s.id)).toEqual([
      'common',
      'same_day',
    ]);
    expect(toggleSchool([common], presets, 'common', false)).toEqual([common]);
  });

  it('keeps a school the pack does not know, after the pack ones, and lets it go', () => {
    const odd: SchoolVariant = {
      id: 'mine',
      label: 'Mine',
      late_zi_next_day: false,
      true_solar_time: true,
      year_divide: 'lunar_new_year',
    };
    const next = toggleSchool([odd], presets, 'common', true);
    expect(next.map((s) => s.id)).toEqual(['common', 'mine']);
    expect(toggleSchool(next, presets, 'mine', false).map((s) => s.id)).toEqual(['common']);
  });

  it('stops at six and ignores an unknown id', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ ...common, id: `x${i}` }));
    expect(toggleSchool(many, presets, 'common', true)).toHaveLength(6);
    expect(toggleSchool([common], presets, 'nope', true)).toEqual([common]);
  });
});

describe('runner order', () => {
  it('maps every choice to an order and back', () => {
    for (const c of RUNNER_CHOICES) expect(choiceOfOrder(ORDER_OF[c])).toBe(c);
    expect(ORDER_OF['browser-server']).toEqual(['browser-worker', 'server']);
  });
});
