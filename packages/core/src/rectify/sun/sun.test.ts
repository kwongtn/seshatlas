import { Body, Equator, Horizon, Observer, SearchRiseSet } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { contains, intersect, measure, union, widen } from '../interval/index.js';
import { intIn, mulberry32 } from '../testing/prng.js';
import { PARITY, SUN_STATE_OPTIONS } from '../types.js';
import { sunriseSunset, sunStateIntervals } from './sun.js';

const DAY = 86_400_000;
const MIN = 60_000;
const alt = (ms: number, lat: number, lon: number): number => {
  const obs = new Observer(lat, lon, 0);
  const d = new Date(ms);
  const eq = Equator(Body.Sun, d, obs, true, true);
  return Horizon(d, obs, eq.ra, eq.dec).altitude;
};

// London, Kuala Lumpur, Sydney, Helsinki-ish, polar (the places the brief names)
const PLACES = [
  { name: '51.5 N', lat: 51.5, lon: -0.12 },
  { name: '3 N', lat: 3.14, lon: 101.69 },
  { name: '33 S', lat: -33.87, lon: 151.21 },
  { name: '60 N', lat: 60.17, lon: 24.94 },
];

describe('sunriseSunset', () => {
  for (const p of PLACES) {
    it(`equals SearchRiseSet at ${p.name} on a seeded set of days`, () => {
      const next = mulberry32(51);
      const obs = new Observer(p.lat, p.lon, 0);
      for (let i = 0; i < 40; i++) {
        const day = Date.UTC(1990, 0, 1) + intIn(next, 0, 12_000) * DAY;
        const r = sunriseSunset(p.lat, p.lon, day);
        const rise = SearchRiseSet(Body.Sun, obs, 1, new Date(day), 1);
        const set = SearchRiseSet(Body.Sun, obs, -1, new Date(day), 1);
        expect(r.rise).toBe(rise ? rise.date.getTime() : null);
        expect(r.set).toBe(set ? set.date.getTime() : null);
        expect(r.polar).toBeNull();
        if (r.rise !== null)
          expect(Math.abs(alt(r.rise, p.lat, p.lon) + 0.8333)).toBeLessThan(0.25); // limb + refraction
      }
    });
  }

  it('matches a published value: London, 2024-06-21, sunrise 03:43 UTC and sunset 20:21 UTC (within 3 minutes)', () => {
    const r = sunriseSunset(51.5074, -0.1278, Date.UTC(2024, 5, 21));
    expect(Math.abs((r.rise ?? 0) - Date.UTC(2024, 5, 21, 3, 43))).toBeLessThan(3 * MIN);
    expect(Math.abs((r.set ?? 0) - Date.UTC(2024, 5, 21, 20, 21))).toBeLessThan(3 * MIN);
  });

  it('flags polar day and polar night at 70 N and neither at the equinox', () => {
    expect(sunriseSunset(70, 25, Date.UTC(2024, 5, 21))).toEqual({
      rise: null,
      set: null,
      polar: 'day',
    });
    expect(sunriseSunset(70, 25, Date.UTC(2024, 11, 21))).toEqual({
      rise: null,
      set: null,
      polar: 'night',
    });
    const eq = sunriseSunset(70, 25, Date.UTC(2024, 2, 20));
    expect(eq.polar).toBeNull();
    expect(eq.rise).not.toBeNull();
    expect(eq.set).not.toBeNull();
    // south pole side flips the seasons
    expect(sunriseSunset(-70, 0, Date.UTC(2024, 11, 21)).polar).toBe('day');
  });
});

describe('sunStateIntervals', () => {
  const sampleCheck = (
    p: { lat: number; lon: number },
    range: { start: number; end: number },
    state: (typeof SUN_STATE_OPTIONS)[number],
    dark: number,
    light: number,
  ) => {
    const res = sunStateIntervals({
      ...p,
      range,
      state,
      dark_below_deg: dark,
      light_above_deg: light,
      marginMin: 0,
    });
    let checked = 0;
    for (let t = range.start + 3 * MIN; t < range.end; t += 7 * MIN) {
      const a = alt(t, p.lat, p.lon);
      // skip the few minutes around an edge: a cut is only as exact as the bisection (PARITY.root_found_tolerance_ms)
      if (Math.abs(a - dark) < 0.02 || Math.abs(a - light) < 0.02) continue;
      const want =
        state === 'dark' ? a < dark : state === 'light' ? a > light : a >= dark && a <= light;
      expect(contains(res, t), `${state} at ${new Date(t).toISOString()} alt ${a.toFixed(3)}`).toBe(
        want,
      );
      checked++;
    }
    return { res, checked };
  };

  for (const p of PLACES) {
    for (const state of SUN_STATE_OPTIONS) {
      it(`${state} edges agree with sampled altitude at ${p.name}`, () => {
        const start = Date.UTC(2024, 2, 18);
        const { checked } = sampleCheck(p, { start, end: start + 4 * DAY }, state, -6, -0.833);
        expect(checked).toBeGreaterThan(700);
      });
    }
  }

  it('uses the thresholds it is given (astronomical twilight -18, a 5 degree light cut)', () => {
    const start = Date.UTC(2024, 8, 22);
    sampleCheck(
      PLACES[0] as (typeof PLACES)[number],
      { start, end: start + 3 * DAY },
      'dark',
      -18,
      5,
    );
    sampleCheck(
      PLACES[0] as (typeof PLACES)[number],
      { start, end: start + 3 * DAY },
      'light',
      -18,
      5,
    );
    sampleCheck(
      PLACES[0] as (typeof PLACES)[number],
      { start, end: start + 3 * DAY },
      'dawn_or_dusk',
      -18,
      5,
    );
  });

  it('dark, light and dawn_or_dusk partition the range', () => {
    const range = { start: Date.UTC(2024, 4, 1), end: Date.UTC(2024, 4, 11) };
    const args = {
      lat: 51.5,
      lon: -0.12,
      range,
      dark_below_deg: -6,
      light_above_deg: -0.833,
      marginMin: 0,
    };
    const dark = sunStateIntervals({ ...args, state: 'dark' });
    const light = sunStateIntervals({ ...args, state: 'light' });
    const dawn = sunStateIntervals({ ...args, state: 'dawn_or_dusk' });
    expect(intersect(dark, light)).toEqual([]);
    expect(intersect(dark, dawn)).toEqual([]);
    expect(intersect(light, dawn)).toEqual([]);
    expect(union(union(dark, light), dawn)).toEqual([range]);
    expect(light.length).toBe(10); // one daylight stretch per day
  });

  it('gives one daylight stretch per day over a leap year, inside the range', () => {
    const range = { start: Date.UTC(2024, 0, 1, 12), end: Date.UTC(2025, 0, 1, 12) };
    const light = sunStateIntervals({
      lat: 3.14,
      lon: 101.69,
      range,
      state: 'light',
      dark_below_deg: -6,
      light_above_deg: -0.833,
      marginMin: 0,
    });
    expect(light.length).toBe(366); // the range starts and ends at 20:00 KL time, after sunset, so no stretch is cut
    expect(light[0]?.start).toBeGreaterThanOrEqual(range.start);
    expect(light.at(-1)?.end).toBeLessThanOrEqual(range.end);
  });

  it('adds the margin on both sides of each edge and never leaves the range', () => {
    const range = { start: Date.UTC(2024, 2, 18), end: Date.UTC(2024, 2, 22) };
    const base = {
      lat: 3.14,
      lon: 101.69,
      range,
      state: 'light' as const,
      dark_below_deg: -6,
      light_above_deg: -0.833,
    };
    const exact = sunStateIntervals({ ...base, marginMin: 0 });
    const wide = sunStateIntervals({ ...base, marginMin: 30 });
    expect(wide).toEqual(intersect(widen(exact, 30 * MIN), [range]));
    expect(measure(wide)).toBeGreaterThan(measure(exact));
    // every sampled instant within 29 minutes of true daylight is inside
    for (let t = range.start; t < range.end; t += 5 * MIN) {
      const near = [-29, -15, 0, 15, 29].some((d) => alt(t + d * MIN, 3.14, 101.69) > -0.833);
      if (near) expect(contains(wide, t)).toBe(true);
    }
  });

  it('crossings are bisected to the PARITY tolerance: the cut sits within 1 s of the altitude threshold', () => {
    const start = Date.UTC(2024, 5, 1);
    const light = sunStateIntervals({
      lat: 51.5,
      lon: -0.12,
      range: { start, end: start + 3 * DAY },
      state: 'light',
      dark_below_deg: -6,
      light_above_deg: -0.833,
      marginMin: 0,
    });
    expect(light.length).toBe(3);
    for (const x of light) {
      for (const edge of [x.start, x.end]) {
        if (edge === start || edge === start + 3 * DAY) continue;
        const before = alt(edge - PARITY.root_found_tolerance_ms, 51.5, -0.12);
        const after = alt(edge + PARITY.root_found_tolerance_ms, 51.5, -0.12);
        expect((before + 0.833) * (after + 0.833)).toBeLessThanOrEqual(0); // the sign changes inside +-1 s
      }
    }
  });

  it('polar day, polar night and a grazing winter noon at high latitude', () => {
    const june = { start: Date.UTC(2024, 5, 20), end: Date.UTC(2024, 5, 23) };
    const dec = { start: Date.UTC(2024, 11, 20), end: Date.UTC(2024, 11, 23) };
    const base = { dark_below_deg: -6, light_above_deg: -0.833, marginMin: 0 };
    // 70 N, midsummer: the Sun never sets
    expect(sunStateIntervals({ lat: 70, lon: 25, range: june, state: 'light', ...base })).toEqual([
      june,
    ]);
    expect(sunStateIntervals({ lat: 70, lon: 25, range: june, state: 'dark', ...base })).toEqual(
      [],
    );
    // 70 N, midwinter: noon altitude is about -3.4 degrees, so never light, twilight around noon, dark otherwise
    expect(sunStateIntervals({ lat: 70, lon: 25, range: dec, state: 'light', ...base })).toEqual(
      [],
    );
    const twilight = sunStateIntervals({
      lat: 70,
      lon: 25,
      range: dec,
      state: 'dawn_or_dusk',
      ...base,
    });
    expect(twilight.length).toBe(3);
    for (const x of twilight) expect(x.end - x.start).toBeGreaterThan(60 * MIN);
    // 78 N, midwinter: the Sun stays below -6, so the whole range is dark
    expect(sunStateIntervals({ lat: 78, lon: 15, range: dec, state: 'dark', ...base })).toEqual([
      dec,
    ]);
    expect(
      sunStateIntervals({ lat: 78, lon: 15, range: dec, state: 'dawn_or_dusk', ...base }),
    ).toEqual([]);
  });

  it('crosses a five month polar night in one call: no light from November to January, light on both sides', () => {
    const range = { start: Date.UTC(2024, 9, 1), end: Date.UTC(2025, 3, 1) };
    const light = sunStateIntervals({
      lat: 80,
      lon: 15,
      range,
      state: 'light',
      dark_below_deg: -6,
      light_above_deg: -0.833,
      marginMin: 0,
    });
    expect(contains(light, Date.UTC(2024, 9, 5, 12))).toBe(true);
    expect(contains(light, Date.UTC(2025, 2, 25, 12))).toBe(true);
    expect(
      intersect(light, [{ start: Date.UTC(2024, 10, 1), end: Date.UTC(2025, 0, 31) }]),
    ).toEqual([]);
  });

  it('returns nothing for an empty range and refuses a negative margin', () => {
    const base = {
      lat: 0,
      lon: 0,
      state: 'light' as const,
      dark_below_deg: -6,
      light_above_deg: -0.833,
      marginMin: 0,
    };
    expect(sunStateIntervals({ ...base, range: { start: 5, end: 5 } })).toEqual([]);
    expect(() =>
      sunStateIntervals({ ...base, range: { start: 0, end: DAY }, marginMin: -1 }),
    ).toThrow(RangeError);
  });
});
