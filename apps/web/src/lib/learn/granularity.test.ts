// The granularity ladder (plan 5.3 as code): each input subset gives exactly the listed controls and units, and every
// disabled one has a plain reason. A 紫微 chart without a 时辰 says BIRTH_TIME_UNKNOWN; nothing is guessed.
import { describe, expect, it } from 'vitest';
import {
  announcesLiveChange,
  CADENCE_MS,
  CONTROLS,
  type ControlId,
  cadenceOf,
  EXTENSION_UNITS,
  FACTS,
  type Fact,
  fallbackUnit,
  finerThanDay,
  isUnit,
  type Known,
  planView,
  UNITS,
  type Unit,
  VIEWS,
  type View,
  viewForUnit,
} from './granularity.js';

const ALL: Known = { date: true, time: true, place: true, zone: true, gender: true, shichen: true };
const subsets = (): Known[] =>
  Array.from({ length: 1 << FACTS.length }, (_, mask) =>
    Object.fromEntries(FACTS.map((f, i) => [f, (mask & (1 << i)) !== 0])),
  );
const ids = (plan: ReturnType<typeof planView>) => plan.controls.map((c) => c.id);
const unitsOf = (plan: ReturnType<typeof planView>) => plan.units.map((u) => u.unit);
const upTo = (u: Unit) => UNITS.slice(0, UNITS.indexOf(u) + 1);

// The plan's table, view by view, when everything is known: the controls in display order and the units the ladder reaches.
const FULL: Record<View, { controls: ControlId[]; units: Unit[]; off?: ControlId[] }> = {
  'western-planets': {
    controls: ['date', 'time', 'zone', 'place'],
    units: upTo('day'),
    off: ['place'],
  },
  'western-houses': {
    controls: ['date', 'time', 'zone', 'place', 'houseSystem', 'nodeType', 'extraBodies'],
    units: upTo('day'),
  },
  'western-sky': {
    controls: [
      'date',
      'time',
      'zone',
      'place',
      'houseSystem',
      'nodeType',
      'extraBodies',
      'asOfDate',
      'asOfTime',
    ],
    units: upTo('day'),
  },
  'bazi-natal': {
    controls: ['date', 'gender', 'time', 'shichen', 'zone', 'lateZi', 'place', 'trueSolarTime'],
    units: [],
  },
  'bazi-luck': { controls: ['date', 'gender', 'time', 'zone'], units: upTo('year') },
  'bazi-flow': {
    controls: ['date', 'gender', 'time', 'shichen', 'zone', 'lateZi', 'asOfDate', 'asOfTime'],
    units: upTo('shichen'),
  },
  'ziwei-natal': {
    controls: ['date', 'shichen', 'gender', 'time', 'zone', 'place', 'trueSolarTime'],
    units: [],
  },
  'ziwei-periods': {
    controls: ['date', 'shichen', 'gender', 'time', 'zone', 'place'],
    units: upTo('year'),
  },
  'ziwei-month-day': {
    controls: ['date', 'shichen', 'gender', 'time', 'zone', 'place', 'asOfDate'],
    units: upTo('day'),
  },
  'ziwei-hour': {
    controls: ['date', 'shichen', 'gender', 'time', 'zone', 'place', 'asOfDate', 'asOfTime'],
    units: upTo('shichen'),
  },
  'ziwei-fine': {
    controls: ['date', 'shichen', 'gender', 'time', 'zone', 'place', 'asOfDate', 'asOfTime'],
    units: upTo('shichen'),
  },
};
// What each view cannot run without (plan 5.3, "Needs at least").
const NEEDS: Record<View, Fact[]> = {
  'western-planets': ['date'],
  'western-houses': ['date', 'time', 'place', 'zone'],
  'western-sky': ['date', 'time', 'place', 'zone'],
  'bazi-natal': ['date', 'gender'],
  'bazi-luck': ['date', 'gender'],
  'bazi-flow': ['date', 'gender'],
  'ziwei-natal': ['date', 'shichen', 'gender'],
  'ziwei-periods': ['date', 'shichen', 'gender'],
  'ziwei-month-day': ['date', 'shichen', 'gender'],
  'ziwei-hour': ['date', 'shichen', 'gender'],
  'ziwei-fine': ['date', 'shichen', 'gender'],
};
// Controls that wait for a fact the person may not have; the rest are the inputs that fill the facts.
const CONTROL_NEEDS: Partial<Record<ControlId, Fact[]>> = {
  zone: ['time'],
  lateZi: ['time'],
  trueSolarTime: ['time', 'place'],
  houseSystem: ['date', 'time', 'place', 'zone'],
  nodeType: ['date', 'time', 'place', 'zone'],
  extraBodies: ['date', 'time', 'place', 'zone'],
};
// In the western houses views the zone is an input of the chart, so it never waits (it is a required fact there).
const WAITS = (view: View, id: ControlId): Fact[] =>
  (view === 'western-houses' || view === 'western-sky') && id === 'zone'
    ? []
    : (CONTROL_NEEDS[id] ?? []);

describe('the ladder when everything is known', () => {
  it.each(VIEWS)('%s: the controls and units the plan lists', (view) => {
    const plan = planView(view, ALL);
    expect(plan.blocked).toBeUndefined();
    expect(plan.missing).toEqual([]);
    expect(ids(plan)).toEqual(FULL[view].controls);
    expect(unitsOf(plan)).toEqual(FULL[view].units);
    expect(plan.units.every((u) => u.enabled && u.reasonKey === undefined)).toBe(true);
    const off = plan.controls.filter((c) => !c.enabled).map((c) => c.id);
    expect(off).toEqual(FULL[view].off ?? []);
  });

  it('a place changes nothing for the planets, and the control says so', () => {
    const place = planView('western-planets', ALL).controls.find((c) => c.id === 'place');
    expect(place).toEqual({
      id: 'place',
      enabled: false,
      reasonKey: 'learn.reason.planetsGeocentric',
    });
  });
});

describe('every subset of what is known (64 per view)', () => {
  for (const view of VIEWS) {
    it(`${view}: runs exactly when its facts are known, and every off control and unit says why`, () => {
      for (const known of subsets()) {
        const plan = planView(view, known);
        const has = (f: Fact) => (f === 'shichen' ? !!(known.shichen || known.time) : !!known[f]);
        const missing = NEEDS[view].filter((f) => !has(f));
        const label = JSON.stringify(known);
        expect(plan.missing, label).toEqual(missing);
        expect(plan.blocked === undefined, label).toBe(missing.length === 0);
        // The same controls in the same order, whatever is known: only their state changes.
        expect(ids(plan), label).toEqual(FULL[view].controls);
        expect(unitsOf(plan), label).toEqual(FULL[view].units);
        for (const c of plan.controls) {
          const waits = WAITS(view, c.id);
          const never = FULL[view].off?.includes(c.id) ?? false;
          const expected = !never && waits.every(has);
          expect(c.enabled, `${label} ${c.id}`).toBe(expected);
          expect(c.reasonKey !== undefined, `${label} ${c.id} reason`).toBe(!expected);
        }
        for (const u of plan.units) {
          expect(u.enabled, `${label} ${u.unit}`).toBe(missing.length === 0);
          expect(u.reasonKey !== undefined).toBe(missing.length > 0);
        }
      }
    });
  }

  it('a 紫微 chart without a 时辰 says BIRTH_TIME_UNKNOWN, as a message and not a guess', () => {
    for (const view of VIEWS.filter((v) => v.startsWith('ziwei'))) {
      for (const known of subsets()) {
        const plan = planView(view, known);
        const noShichen = !known.shichen && !known.time;
        if (noShichen) {
          expect(plan.blocked, `${view} ${JSON.stringify(known)}`).toEqual({
            code: 'BIRTH_TIME_UNKNOWN',
            reasonKey: 'learn.reason.birthTimeUnknown',
          });
          expect(plan.units.every((u) => !u.enabled)).toBe(true);
        } else if (plan.blocked) expect(plan.blocked.code).toBe('NEEDS_FACTS');
      }
    }
  });

  it('only 紫微 asks for a 时辰: 八字 and the Western views have another reason', () => {
    const noTime: Known = { date: true, gender: true, place: true, zone: true };
    expect(planView('bazi-natal', noTime).blocked).toBeUndefined();
    expect(planView('western-houses', noTime).blocked?.code).toBe('NEEDS_FACTS');
    expect(planView('ziwei-hour', noTime).blocked?.code).toBe('BIRTH_TIME_UNKNOWN');
  });

  it('a 时辰 alone is enough for 紫微 (no minute known), a birth time implies one', () => {
    expect(
      planView('ziwei-natal', { date: true, gender: true, shichen: true }).blocked,
    ).toBeUndefined();
    expect(
      planView('ziwei-natal', { date: true, gender: true, time: true }).blocked,
    ).toBeUndefined();
  });

  it('the plan 5.3 rows: what a missing birth time still allows', () => {
    // Planets only: a date is enough; the Moon would be a range band (the lab's word), the zone waits for a time.
    const planets = planView('western-planets', { date: true });
    expect(planets.blocked).toBeUndefined();
    expect(planets.controls.find((c) => c.id === 'zone')?.reasonKey).toBe(
      'learn.reason.zoneNeedsTime',
    );
    // 八字 natal: date and gender are enough; the late-子 rule and 真太阳时 wait for a time (and a place).
    const bazi = planView('bazi-natal', { date: true, gender: true });
    expect(bazi.blocked).toBeUndefined();
    expect(bazi.controls.find((c) => c.id === 'lateZi')).toEqual({
      id: 'lateZi',
      enabled: false,
      reasonKey: 'learn.reason.needsTime',
    });
    expect(bazi.controls.find((c) => c.id === 'trueSolarTime')?.reasonKey).toBe(
      'learn.reason.needsPlaceAndTime',
    );
    // 八字 大运: the same two facts run the cycles.
    expect(planView('bazi-luck', { date: true, gender: true }).blocked).toBeUndefined();
  });
});

describe('the extension toggle and the finer units', () => {
  it('the slices exist only while the toggle is on', () => {
    expect(unitsOf(planView('ziwei-fine', ALL, false))).toEqual(upTo('shichen'));
    expect(unitsOf(planView('ziwei-fine', ALL, true))).toEqual([...UNITS]);
    expect(planView('ziwei-fine', ALL, false).controls.some((c) => c.id === 'asOfSecond')).toBe(
      false,
    );
    expect(planView('ziwei-fine', ALL, true).controls.at(-1)).toEqual({
      id: 'asOfSecond',
      enabled: true,
    });
    for (const view of VIEWS.filter((v) => !['ziwei-fine', 'bazi-flow'].includes(v)))
      expect(
        unitsOf(planView(view, ALL, true)).some((u) => EXTENSION_UNITS.includes(u as never)),
        view,
      ).toBe(false);
  });

  it('八字 stops at the hour pillar: with the toggle on its slices are listed off, with the reason', () => {
    const plan = planView('bazi-flow', ALL, true);
    const slices = plan.units.filter((u) => EXTENSION_UNITS.includes(u.unit as never));
    expect(slices.map((u) => u.unit)).toEqual(['slice10m', 'slice50s']);
    for (const u of slices)
      expect(u).toMatchObject({ enabled: false, reasonKey: 'learn.reason.baziNoSlices' });
    expect(unitsOf(planView('bazi-flow', ALL, false))).toEqual(upTo('shichen'));
  });

  it('the toggle belongs to the views whose ladder reaches 时辰', () => {
    const toggled = VIEWS.filter((v) => planView(v, ALL).extensionToggle);
    expect(toggled).toEqual(['bazi-flow', 'ziwei-hour', 'ziwei-fine']);
  });

  it('turning it off while a slice is selected falls back to 时辰, and leaves every other unit alone', () => {
    expect(fallbackUnit('slice10m', false)).toBe('shichen');
    expect(fallbackUnit('slice50s', false)).toBe('shichen');
    expect(fallbackUnit('slice50s', true)).toBe('slice50s');
    for (const u of UNITS.filter((x) => !EXTENSION_UNITS.includes(x as never)))
      expect(fallbackUnit(u, false)).toBe(u);
  });

  it('the unit picks the view', () => {
    expect(viewForUnit('ziwei', null)).toBe('ziwei-natal');
    expect(viewForUnit('ziwei', 'decade')).toBe('ziwei-periods');
    expect(viewForUnit('ziwei', 'year')).toBe('ziwei-periods');
    expect(viewForUnit('ziwei', 'month')).toBe('ziwei-month-day');
    expect(viewForUnit('ziwei', 'day')).toBe('ziwei-month-day');
    expect(viewForUnit('ziwei', 'shichen')).toBe('ziwei-hour');
    expect(viewForUnit('ziwei', 'slice10m')).toBe('ziwei-fine');
    expect(viewForUnit('ziwei', 'slice50s')).toBe('ziwei-fine');
    expect(viewForUnit('bazi', undefined)).toBe('bazi-natal');
    expect(viewForUnit('bazi', 'day')).toBe('bazi-flow');
  });
});

describe('cadence and the units', () => {
  it('ticks by the finest active layer (plan 5.5)', () => {
    expect(cadenceOf({ unit: 'slice50s' })).toBe('second');
    expect(cadenceOf({ unit: 'slice10m' })).toBe('minute');
    expect(cadenceOf({ unit: 'shichen' })).toBe('minute');
    expect(cadenceOf({ unit: null, timeOfDay: true })).toBe('minute');
    expect(cadenceOf({ unit: 'day' })).toBe('none');
    expect(cadenceOf({ unit: 'decade', timeOfDay: false })).toBe('none');
    expect(cadenceOf({})).toBe('none');
    // The finest layer wins over a shown time of day.
    expect(cadenceOf({ unit: 'slice50s', timeOfDay: true })).toBe('second');
    expect(CADENCE_MS).toEqual({ second: 1000, minute: 60_000, none: 0 });
  });

  it('knows which units are finer than a day, which exist only as an extension, and which may be announced live', () => {
    expect(UNITS.filter(finerThanDay)).toEqual(['shichen', 'slice10m', 'slice50s']);
    expect(UNITS.filter(announcesLiveChange)).toEqual([
      'decade',
      'year',
      'month',
      'day',
      'shichen',
    ]);
    expect(isUnit('year')).toBe(true);
    expect(isUnit('hour')).toBe(false);
    expect(isUnit(undefined)).toBe(false);
  });

  it('lists every control id the plan names once', () => {
    expect(new Set(CONTROLS).size).toBe(CONTROLS.length);
    for (const view of VIEWS)
      for (const c of planView(view, ALL, true).controls) expect(CONTROLS).toContain(c.id);
  });
});
