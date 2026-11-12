import { describe, expect, it } from 'vitest';
import { answered, clock, settingsOf, testPack, yearPillar } from '../engine/e2a.fixtures.js';
import { RectifyRangeError } from '../engine/limits.js';
import { type AnswerEntry, SOFT_TECHNIQUE_KINDS, UnitCounts } from '../types.js';
import { CHARTS_PER_WINDOW, SOFT_KIND_UNITS } from './formulas.js';
import { baseUnitsOf } from './phases.js';
import { type CountArgs, countUnits, estimateNotes } from './units.js';

const range = (from: string, to: string) => ({ from, to, entered_as: 'solar' as const });
const school = (id: string, solar = false, lateZi = true) => ({
  id,
  late_zi_next_day: lateZi,
  true_solar_time: solar,
  year_divide: 'lichun' as const,
});
const place = (id: string) => ({ id, lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' });
const sign = (n: number): AnswerEntry => answered({ kind: 'sign', sign: n });
const sun = (option: string): AnswerEntry => answered({ kind: 'choice', option });
const pack = testPack();
const args = (
  over: Partial<Parameters<typeof settingsOf>[0]> = {},
  answers: Record<string, AnswerEntry> = {},
  extra: Partial<CountArgs> = {},
): CountArgs => ({
  settings: settingsOf(over),
  answers,
  pack,
  stage: 'hard',
  ...extra,
});
// 1980-01-01 to 1989-12-31 is 3,653 days; walkSegments(3653) = 3653 x 13 + 3653 / 365.2425 x 24 = 47,729.
const TEN_YEARS = { days: 3653, segments: 47_729 };

describe('countUnits, the hard stage', () => {
  it('counts a pillar walk of the range: about 95,000 segments for 20 years (plan 6.3)', () => {
    const u = countUnits(args({}, { year_pillar: answered(yearPillar) }));
    // The hard-stage counts are exact; the object also carries the optional question-phase counts (phases.test.ts).
    expect(baseUnitsOf(u)).toEqual({
      ...TEN_YEARS,
      variants: 1,
      sun_days: 0,
      angle_solves: 0,
      charts: 0,
      soft_units: 0,
    });
    const twenty = countUnits(
      args({ range: range('2000-01-01', '2019-12-31') }, { year_pillar: answered(yearPillar) }),
    );
    expect(twenty.days).toBe(7305);
    expect(twenty.segments).toBe(95_445);
    expect(UnitCounts.parse(baseUnitsOf(twenty))).toEqual(baseUnitsOf(twenty));
  });

  it('walks only when an answer needs the pillar kernel', () => {
    const u = countUnits(args({}, { clock: answered(clock), dark: sun('dark') }));
    expect(u.segments).toBe(0);
    expect(u.days).toBe(3653);
  });

  it('a walk is per civil rule x school x place; gender only doubles the variants', () => {
    const base = args({}, { year_pillar: answered(yearPillar) });
    expect(countUnits({ ...base, settings: settingsOf({ gender: 'unknown' }) })).toMatchObject({
      variants: 2,
      segments: TEN_YEARS.segments,
    });
    const many = settingsOf({
      places: [place('p1'), place('p2')],
      civil: [
        { id: 'tz', kind: 'tz_rule' },
        { id: 'man', kind: 'manual_offset', minutes: 480 },
      ],
      schools: [school('common'), school('late', false, false)],
    });
    const u = countUnits({ ...base, settings: many });
    expect(u.variants).toBe(2 * 2 * 2);
    expect(u.segments).toBe(2 * 2 * 2 * TEN_YEARS.segments);
  });

  it('a 真太阳时 walk is still its segments, plus three ASC solves each for its hour-angle readings', () => {
    const u = countUnits(
      args(
        { schools: [school('common'), school('solar', true)] },
        { year_pillar: answered(yearPillar) },
      ),
    );
    expect(u.segments).toBe(2 * TEN_YEARS.segments);
    expect(u.angle_solves).toBe(3 * TEN_YEARS.segments);
  });

  it('sun searches are per place and a dawn_or_dusk answer costs two thresholds', () => {
    const two = { places: [place('p1'), place('p2')] };
    expect(countUnits(args(two, { dark: sun('dark') })).sun_days).toBe(2 * 3653);
    expect(countUnits(args(two, { dark: sun('dawn_or_dusk') })).sun_days).toBe(4 * 3653);
    expect(countUnits(args({ places: [] }, { dark: sun('dark') })).sun_days).toBe(0);
  });

  it('ASC is two solves a day per place, the Moon one a day', () => {
    const u = countUnits(
      args({ places: [place('p1'), place('p2')] }, { asc: sign(0), moon: sign(4) }),
    );
    expect(u.angle_solves).toBe(2 * 2 * 3653 + 3653);
  });

  it('an ignored or unanswered question costs nothing', () => {
    const answers = { asc: sign(0), moon: { ...sign(1), state: 'skipped' as const } };
    expect(countUnits(args({ ignored_answers: ['asc'] }, answers)).angle_solves).toBe(0);
  });

  it('a date answer narrows the range', () => {
    const u = countUnits(
      args(
        {},
        {
          when: answered({ kind: 'date_range', from: '1985-03-01', to: '1985-03-31' }),
          year_pillar: answered(yearPillar),
        },
      ),
    );
    expect(u.days).toBe(31);
    expect(u.segments).toBe(Math.round(31 * 13 + (31 / 365.2425) * 24));
  });

  it('contradicting date answers leave nothing to search, without a note', () => {
    const answers = {
      when: answered({ kind: 'date_range', from: '1985-03-01', to: '1985-03-31' }),
      'when#2': answered({ kind: 'date_range', from: '1987-03-01', to: '1987-03-31' }),
      year_pillar: answered(yearPillar),
    };
    const a = args({}, answers);
    expect(countUnits(a)).toMatchObject({ days: 0, segments: 0 });
    expect(estimateNotes(a)).toEqual([]);
  });

  it('no range and no date answer: nothing runs, and the note says so', () => {
    const a = args({ range: null }, { year_pillar: answered(yearPillar), asc: sign(0) });
    expect(countUnits(a)).toEqual({
      days: 0,
      segments: 0,
      variants: 1,
      sun_days: 0,
      angle_solves: 0,
      charts: 0,
      soft_units: 0,
    });
    expect(estimateNotes(a)).toEqual(['no_range']);
  });

  it('a range outside the measured span and too many variants throw like the helpers', () => {
    expect(() => countUnits(args({ range: range('1850-01-01', '1860-01-01') }))).toThrow(
      RectifyRangeError,
    );
    const settings = settingsOf({
      places: ['p1', 'p2', 'p3', 'p4', 'p5'].map(place),
      gender: 'unknown',
      civil: [
        { id: 'tz', kind: 'tz_rule' },
        { id: 'man', kind: 'manual_offset', minutes: 480 },
      ],
      schools: [school('s1'), school('s2'), school('s3'), school('s4'), school('s5'), school('s6')],
    });
    expect(() => countUnits({ ...args(), settings })).toThrow(RectifyRangeError);
  });
});

describe('estimateNotes', () => {
  const notes = (from: string, to: string) => estimateNotes(args({ range: range(from, to) }));

  it('flags a range over 20 years and over 60 years by the day', () => {
    expect(notes('2000-01-01', '2019-12-31')).toEqual([]); // 7,305 days: exactly 20 calendar years
    expect(notes('2000-01-01', '2020-01-01')).toEqual(['range_over_default']);
    expect(notes('1960-01-01', '2019-12-31')).toEqual(['range_over_default']); // 21,915 days: 60 years
    expect(notes('1960-01-01', '2020-01-01')).toEqual(['range_over_default', 'range_over_confirm']);
    expect(notes('1900-01-01', '2030-12-31')).toEqual(['range_over_default', 'range_over_confirm']);
  });

  it('flags more than 12 variants', () => {
    const settings = {
      gender: 'unknown' as const,
      schools: [school('s1'), school('s2'), school('s3'), school('s4'), school('s5'), school('s6')],
    };
    expect(estimateNotes(args(settings))).toEqual([]); // 12 is not many
    expect(estimateNotes(args({ ...settings, places: [place('p1'), place('p2')] }))).toEqual([
      'many_variants',
    ]);
  });
});

describe('countUnits, the soft stage', () => {
  const event = (n: number) =>
    answered({ kind: 'event', category: 'marriage', date: `${2000 + n}` });
  const soft = (techniques: string[], over: Partial<CountArgs> = {}): CountArgs =>
    args(
      { soft: { enabled: true, techniques }, max_charts: 100 },
      { 'marriage#1': event(1), 'marriage#2': event(2), year_pillar: answered(yearPillar) },
      { stage: 'soft', ...over },
    );

  it('re-runs none of the hard work', () => {
    const u = countUnits(soft(['transit']));
    expect(u).toMatchObject({ days: 0, segments: 0, sun_days: 0, angle_solves: 0 });
  });

  it('soft units are the weight of each technique x events x windows; the worst case without a result', () => {
    // 'transit' and 'swiss_only' are both western.transit_to_angle (2 units); 'ziwei_flow' is ziwei.liunian_sihua (60).
    expect(countUnits(soft(['transit', 'swiss_only'], { listed_windows: 30 }))).toMatchObject({
      soft_units: (2 + 2) * 2 * 30,
      charts: 0,
    });
    expect(countUnits(soft(['transit'])).soft_units).toBe(2 * 2 * 500);
    expect(countUnits(soft(['ziwei_flow'], { listed_windows: 10 })).soft_units).toBe(60 * 2 * 10);
    expect(estimateNotes(soft(['transit']))).toEqual(['soft_on']);
  });

  it('every technique kind has a weight, and the dearer traditions weigh more than the western ones', () => {
    const kinds = Object.keys(SOFT_KIND_UNITS);
    expect(kinds.sort()).toEqual([...SOFT_TECHNIQUE_KINDS].sort());
    for (const w of Object.values(SOFT_KIND_UNITS)) expect(w).toBeGreaterThan(0);
    expect(SOFT_KIND_UNITS['bazi.dayun_liunian']).toBeGreaterThan(
      SOFT_KIND_UNITS['western.solar_arc'],
    );
  });

  it('a 紫微 technique makes CHARTS_PER_WINDOW charts a window, capped by max_charts', () => {
    expect(countUnits(soft(['ziwei_flow'], { listed_windows: 20 })).charts).toBe(
      20 * CHARTS_PER_WINDOW,
    );
    expect(estimateNotes(soft(['ziwei_flow'], { listed_windows: 20 }))).toEqual(['soft_on']);
    expect(countUnits(soft(['ziwei_flow'], { listed_windows: 400 })).charts).toBe(100);
    expect(estimateNotes(soft(['ziwei_flow'], { listed_windows: 400 }))).toEqual([
      'charts_capped',
      'soft_on',
    ]);
    // 30 windows want 120 charts: over the cap of 100, so the note is raised though fewer windows than charts are listed.
    expect(estimateNotes(soft(['ziwei_flow'], { listed_windows: 30 }))).toEqual([
      'charts_capped',
      'soft_on',
    ]);
  });

  it('soft off, or no technique chosen, costs nothing and the hard stage never counts soft', () => {
    const off = soft(['transit']);
    expect(
      countUnits({
        ...off,
        settings: { ...off.settings, soft: { enabled: false, techniques: ['transit'] } },
      }),
    ).toMatchObject({ soft_units: 0, charts: 0 });
    expect(countUnits(soft([]))).toMatchObject({ soft_units: 0, charts: 0 });
    expect(countUnits({ ...soft(['ziwei_flow']), stage: 'hard' })).toMatchObject({
      soft_units: 0,
      charts: 0,
    });
  });
});
