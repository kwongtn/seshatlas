import { julianDay } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { assemble, SIDEREAL_DEG_PER_DAY } from './sky.js';
import { at, sky } from './test-fixtures.js';

const opts = {
  house_system: 'placidus',
  node: 'true',
  lilith: 'none',
  zodiac: 'tropical',
  extra_bodies: [],
} as const;
const place = { lat: 49, lon: 12 };
const noon = at('2026-03-01T12:00:00Z');

describe('a frame read from a window', () => {
  it('agrees with the server at the exact instant: bodies within 0.001 degrees, angles and cusps within 0.002', () => {
    const f = assemble([sky('sandbox-time')], { ms: noon, tz: 'Europe/Berlin', place, opts });
    const e = assemble([sky('sandbox-exact')], { ms: noon, tz: 'Europe/Berlin', place, opts });
    expect(f.complete).toBe(true);
    expect(e.complete).toBe(true);
    const diff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
    let checked = 0;
    for (const [id, x] of e.exact) {
      const y = f.exact.get(id);
      expect(y, id).toBeDefined();
      expect(diff(x.lon, (y as { lon: number }).lon), id).toBeLessThan(
        ['asc', 'mc', 'dsc', 'ic', 'vertex'].includes(id) ? 0.002 : 0.001,
      );
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(15);
    const n = f.payload.natal;
    expect(n?.status === 'ok' && n.houses.status === 'ok' && n.houses.cusps.length).toBe(12);
  });

  it('is incomplete outside every window, and says which sample was missing', () => {
    const f = assemble([sky('sandbox-time')], {
      ms: at('2026-03-05T12:00:00Z'),
      tz: 'UTC',
      place,
      opts,
    });
    expect(f.complete).toBe(false);
    expect(f.misses.get('moon')).toBe('out_of_window');
    expect(f.misses.get('houses')).toBe('out_of_window');
  });

  it('a window made for another latitude or house system gives no houses (incomplete), not a wrong chart', () => {
    expect(
      assemble([sky('sandbox-time')], { ms: noon, tz: 'UTC', place: { lat: 50, lon: 12 }, opts })
        .complete,
    ).toBe(false);
    expect(
      assemble([sky('sandbox-time')], {
        ms: noon,
        tz: 'UTC',
        place,
        opts: { ...opts, house_system: 'koch' },
      }).complete,
    ).toBe(false);
  });

  it('a chart with no place reads the bodies only and has no houses', () => {
    const f = assemble([sky('sandbox-time')], { ms: noon, tz: 'UTC', opts });
    expect(f.complete).toBe(true);
    const n = f.payload.natal;
    expect(n?.status === 'ok' && n.houses.status).toBe('unavailable');
    expect(n?.status === 'ok' && n.bodies.length).toBeGreaterThanOrEqual(10);
  });

  it('a change of longitude is a time shift of the houses, and does not touch the planets', () => {
    const w = sky('sandbox-time');
    const a = assemble([w], { ms: noon, tz: 'UTC', place: { lat: 49, lon: 27 }, opts });
    const shifted = noon + (15 / SIDEREAL_DEG_PER_DAY) * 86_400_000;
    const b = assemble([w], { ms: Math.round(shifted), tz: 'UTC', place, opts });
    const asc = (f: typeof a) => f.exact.get('asc')?.lon as number;
    expect(Math.abs(asc(a) - asc(b))).toBeLessThan(0.001);
    expect(a.exact.get('sun')?.lon).toBeCloseTo(
      assemble([w], { ms: noon, tz: 'UTC', place, opts }).exact.get('sun')?.lon as number,
      9,
    );
  });

  it('the polar window serves Porphyry for a Placidus request, and the payload says so', () => {
    const f = assemble([sky('polar-time')], {
      ms: at('2026-03-01T12:00:00Z'),
      tz: 'UTC',
      place: { lat: 67, lon: 12 },
      opts,
    });
    const n = f.payload.natal;
    expect(
      n?.status === 'ok' &&
        n.houses.status === 'ok' && [n.houses.system, n.houses.used, n.houses.fallback],
    ).toEqual(['placidus', 'porphyry', 'polar_latitude']);
  });

  it('a southern place reads like any other (no break, 12 cusps)', () => {
    const f = assemble([sky('southern-time')], {
      ms: at('2026-03-01T12:00:00Z'),
      tz: 'UTC',
      place: { lat: -41.3, lon: 174.8 },
      opts,
    });
    expect(f.complete).toBe(true);
    expect([...f.misses.values()]).not.toContain('break');
  });

  it('a date axis holds the angles at whole days: a node is read, an hour away is refused', () => {
    const w = sky('sandbox-date');
    const node = at('2026-02-10T12:00:00Z'); // the request starts at 12:00 UTC (13:00 in Berlin): nodes are at that clock time
    const ok = assemble([w], { ms: node, tz: 'Europe/Berlin', place, opts });
    expect(ok.complete).toBe(true);
    const off = assemble([w], { ms: node + 3_600_000, tz: 'Europe/Berlin', place, opts });
    expect(off.complete).toBe(false);
    expect(off.misses.get('houses')).toBe('out_of_window');
    expect(off.misses.get('sun')).toBeUndefined();
  });

  it('a latitude axis serves its instant at any latitude from 60 S to 60 N, and nothing beyond', () => {
    const w = sky('sandbox-latitude');
    const at55 = assemble([w, sky('sandbox-time')], {
      ms: noon,
      tz: 'UTC',
      place: { lat: 55.3, lon: 12 },
      opts,
    });
    expect(at55.complete).toBe(true);
    const n = at55.payload.natal;
    expect(n?.status === 'ok' && n.houses.status).toBe('ok');
    const beyond = assemble([w], { ms: noon, tz: 'UTC', place: { lat: 70, lon: 12 }, opts });
    expect(beyond.misses.get('houses')).toBe('out_of_window');
  });

  it('does not interpolate across the change of data set at 1800: every body is refused as a break, the houses are read', () => {
    const w = sky('old-time');
    const f = assemble([w], { ms: at('1799-12-31T23:30:00Z'), tz: 'UTC', place, opts });
    expect(f.misses.get('moon')).toBe('break');
    expect(f.complete).toBe(true); // a break is an answer, not a missing window
    const n = f.payload.natal;
    expect(n?.status === 'ok' && n.unavailable.some((u) => u.id === 'moon')).toBe(true);
    expect(n?.status === 'ok' && n.unavailable.some((u) => u.id === 'sun')).toBe(true);
    expect(n?.status === 'ok' && n.houses.status).toBe('ok');
  });

  it('the exact window answers only its own instant, place and house system', () => {
    const e = sky('sandbox-exact');
    expect(e.isFor(julianDay(noon), place, 'placidus')).toBe(true);
    expect(e.isFor(julianDay(noon + 60_000), place, 'placidus')).toBe(false);
    expect(e.isFor(julianDay(noon), { lat: 49, lon: 13 }, 'placidus')).toBe(false);
    expect(e.isFor(julianDay(noon), place, 'koch')).toBe(false);
    expect(e.isFor(julianDay(noon), undefined, 'placidus')).toBe(false);
  });
});
