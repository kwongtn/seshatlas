// M6 independent review: dates at and beyond the ends of what the libraries read, and the typed answers.
import { describe, expect, it } from 'vitest';
import { ChartError } from './chart.js';
import {
  baziProvider,
  lunarProvider,
  westernAstrologyProvider,
  ziweiProvider,
} from './registry.js';
import type { ProviderInput } from './types.js';

const entity = (datetime: string, over: Partial<ProviderInput> = {}): ProviderInput => ({
  occurred_at: '2026-11-05T12:00:00+00:00',
  tz: 'UTC',
  gender: 'female',
  birth: { datetime, tz: 'UTC', time_known: 'exact', calendar: 'solar' },
  ...over,
});
const code = async (run: () => unknown) => {
  try {
    await run();
    return 'ok';
  } catch (e) {
    return e instanceof ChartError ? e.code : (e as Error).name;
  }
};

describe('the days dropped in October 1582 and the years past the library', () => {
  it('bazi and ziwei answer DATE_OUT_OF_RANGE, the lunar provider a RangeError (never a plain Error or TypeError)', async () => {
    for (const d of ['1582-10-05T12:00:00+00:00', '1582-10-14T12:00:00+00:00']) {
      expect(await code(() => baziProvider.compute(entity(d), {}))).toBe('DATE_OUT_OF_RANGE');
      expect(await code(() => ziweiProvider.compute(entity(d), {}))).toBe('DATE_OUT_OF_RANGE');
      expect(await code(() => lunarProvider.compute({ occurred_at: d, tz: 'UTC' }, {}))).toBe(
        'RangeError',
      );
    }
    const edge = '9999-12-31T23:00:00+00:00';
    expect(
      await code(() => lunarProvider.compute({ occurred_at: edge, tz: 'Asia/Shanghai' }, {})),
    ).toBe('RangeError');
    expect(
      await code(() => baziProvider.compute(entity(edge, { tz: 'Asia/Shanghai' }), {})),
    ).not.toBe('TypeError');
    // the days around the gap are fine
    expect(await code(() => baziProvider.compute(entity('1582-10-04T12:00:00+00:00'), {}))).toBe(
      'ok',
    );
    expect(await code(() => baziProvider.compute(entity('1582-10-15T12:00:00+00:00'), {}))).toBe(
      'ok',
    );
  });
});

describe('years 1 to 99 are literal (Date.UTC would read them as 1901 to 1999)', () => {
  it('ziwei of year 50 is the chart of year 50, equal to 八字 of year 50 and different from 1950', async () => {
    const at = (y: string) => entity(`${y}-03-12T10:30:00+00:00`);
    const z50 = await ziweiProvider.compute(at('0050'), {});
    const z1950 = await ziweiProvider.compute(at('1950'), {});
    const b50 = await baziProvider.compute(at('0050'), {});
    expect(z50.astrolabe.chineseDate).toBe(
      ['year', 'month', 'day', 'hour'].map((k) => b50.pillars[k as 'year'].ganzhi).join(' '),
    );
    expect(z50.astrolabe.chineseDate).not.toBe(z1950.astrolabe.chineseDate);
  });
});

describe('the Western sky outside 1000-3000 is refused before the slow part', () => {
  it('answers DATE_OUT_OF_RANGE at once for the transit and for the natal part', async () => {
    const t0 = Date.now();
    for (const d of [
      '0999-12-31T12:00:00+00:00',
      '3001-01-01T00:00:00+00:00',
      '9999-06-15T12:00:00+00:00',
    ]) {
      expect(
        await code(() => westernAstrologyProvider.compute({ occurred_at: d, tz: 'UTC' }, {})),
      ).toBe('DATE_OUT_OF_RANGE');
      expect(
        await code(() =>
          westernAstrologyProvider.compute(
            entity(d, { occurred_at: '2026-11-05T12:00:00+00:00' }),
            {},
          ),
        ),
      ).toBe('DATE_OUT_OF_RANGE');
    }
    expect(Date.now() - t0).toBeLessThan(500);
    expect(
      await code(() =>
        westernAstrologyProvider.compute(
          { occurred_at: '1000-01-01T00:00:00+00:00', tz: 'UTC' },
          {},
        ),
      ),
    ).toBe('ok');
    expect(
      await code(() =>
        westernAstrologyProvider.compute(
          { occurred_at: '3000-12-31T23:59:00+00:00', tz: 'UTC' },
          {},
        ),
      ),
    ).toBe('ok');
  });
});

describe('hostile orbs reach the provider only through a caller, and are refused', () => {
  it('NaN, negative, huge, strings and __proto__ are ORB_INVALID', async () => {
    const orbs = JSON.parse('{"__proto__": 99}') as Record<string, number>;
    for (const o of [
      { square: Number.NaN },
      { square: -1 },
      { square: 1e308 },
      { square: '5' as never },
      orbs,
    ]) {
      expect(
        await code(() =>
          westernAstrologyProvider.compute(
            { occurred_at: '2026-11-05T12:00:00+00:00', tz: 'UTC' },
            { orbs: o as never },
          ),
        ),
      ).toBe('ORB_INVALID');
    }
  });
});
