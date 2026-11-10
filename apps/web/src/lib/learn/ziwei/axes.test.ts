// The unit lists of the stack (M8.5 L6a): which parent a list belongs to, which unit holds an instant (the lists tile their parent, so at most
// one does), a half of a 闰月 holds only its own days, and how a unit reads in a typed twin. Real lists from the providers.
import {
  type DailyUnit,
  epochMs,
  type MonthlyUnit,
  type YearlyUnit,
  ziweiAxis,
} from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import {
  type AnyUnit,
  covers,
  depthOf,
  LEVEL_UNIT,
  LEVELS,
  specFor,
  unitFromKey,
  unitHolding,
  unitKey,
  within,
} from './axes.js';
import { chartOf, OWNER_TZ, sampleBody } from './test-data.js';

const chart = chartOf(sampleBody());
const opts = { as_of_tz: OWNER_TZ };

describe('the lists tile their parent and the instant is in exactly one unit', () => {
  it('years of a decade, months of a lunar year with the 闰月, days of a month, 时辰 of a day', async () => {
    const decadal = await ziweiAxis(chart, { layer: 'decadal' }, opts);
    const at = epochMs('2023-04-01T12:00:00+08:00');
    const di = unitHolding(decadal.units, at);
    const decade = decadal.units[di];
    expect(decade && covers(decadal.units, at)).toBe(true);
    const yearly = await ziweiAxis(
      chart,
      specFor('yearly', decade as AnyUnit) as { layer: 'yearly'; decadal: number },
      opts,
    );
    const yi = unitHolding(yearly.units, at);
    const year = yearly.units[yi] as YearlyUnit;
    expect(year.year).toBe(2023);
    const monthly = await ziweiAxis(
      chart,
      specFor('monthly', year) as { layer: 'monthly'; year: number },
      opts,
    );
    expect(monthly.units).toHaveLength(14);
    const first = monthly.units.findIndex((m) => m.is_leap && m.part === 'first');
    expect(unitHolding(monthly.units, epochMs(monthly.units[first]?.from as string))).toBe(first);
    // each instant is inside exactly one unit: the list tiles
    for (const list of [decadal.units, yearly.units, monthly.units] as {
      from: string;
      to: string;
    }[][])
      list.forEach((u, i) => {
        if (i > 0) expect(u.from).toBe((list[i - 1] as { to: string }).to);
      });
    const leap = monthly.units[first] as MonthlyUnit;
    const daily = await ziweiAxis(
      chart,
      specFor('daily', leap) as { layer: 'daily'; year: number; month: number; leap: boolean },
      opts,
    );
    // the whole month lists 30 days or so; the first half holds only its own fifteen
    const firstHalf = within(daily.units, leap);
    expect(firstHalf).toHaveLength(leap.day_range[1] - leap.day_range[0] + 1);
    const second = monthly.units[first + 1] as MonthlyUnit;
    expect(within(daily.units, second)[0]?.day).toBe(leap.day_range[1] + 1);
    const day = daily.units[0] as DailyUnit;
    const hourly = await ziweiAxis(
      chart,
      specFor('hourly', day) as { layer: 'hourly'; date: string },
      opts,
    );
    expect(hourly.units.length).toBeGreaterThanOrEqual(12);
  }, 60_000);

  it('before and after the whole list: the nearest end (never -1), and `covers` says it is outside', async () => {
    const decadal = await ziweiAxis(chart, { layer: 'decadal' }, opts);
    const first = epochMs(decadal.units[0]?.from as string);
    expect(unitHolding(decadal.units, first - 1)).toBe(0);
    expect(unitHolding(decadal.units, epochMs('2300-01-01T00:00:00+08:00'))).toBe(
      decadal.units.length - 1,
    );
    expect(covers(decadal.units, first - 1)).toBe(false);
    expect(unitHolding([], 5)).toBe(-1);
  }, 60_000);
});

describe('twin text and step sizes', () => {
  it('a unit reads as the key the twin accepts, dashes of any kind alike', async () => {
    const decadal = await ziweiAxis(chart, { layer: 'decadal' }, opts);
    const units = decadal.units as AnyUnit[];
    for (const [i, u] of units.entries())
      expect(unitFromKey('decadal', units, unitKey('decadal', u))).toBe(i);
    const range = units.find((u) => (u as { kind: string }).kind === 'decadal');
    expect(
      unitFromKey('decadal', units, unitKey('decadal', range as AnyUnit).replace('-', '–')),
    ).toBe(units.indexOf(range as AnyUnit));
    expect(unitFromKey('decadal', units, 'nonsense')).toBeUndefined();
  }, 60_000);

  it('the scrubbers shown follow the step size; the slices show all five lists', () => {
    expect(LEVELS.map((l) => LEVEL_UNIT[l])).toEqual(['decade', 'year', 'month', 'day', 'shichen']);
    expect(depthOf('decade')).toBe(1);
    expect(depthOf('day')).toBe(4);
    expect(depthOf('shichen')).toBe(5);
    expect(depthOf('slice10m')).toBe(5);
    expect(depthOf('slice50s')).toBe(5);
    expect(specFor('yearly', undefined)).toBeUndefined();
    expect(specFor('decadal', undefined)).toEqual({ layer: 'decadal' });
  });
});
