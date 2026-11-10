import { julianDay } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { arc, arcText, dms, dmsText, signedArc, speedText } from './format.js';
import {
  bandOf,
  buildReadout,
  cellTexts,
  changedCells,
  changesBetween,
  motionOf,
  ramc,
  siderealClock,
} from './readout.js';
import { assemble } from './sky.js';
import { at, sky } from './test-fixtures.js';

const opts = {
  house_system: 'placidus',
  node: 'true',
  lilith: 'none',
  zodiac: 'tropical',
  extra_bodies: [],
} as const;
const frame = (ms: number) =>
  assemble([sky('sandbox-time')], { ms, tz: 'UTC', place: { lat: 49, lon: 12 }, opts });

describe('degrees, minutes and seconds', () => {
  it('splits a longitude into its sign and carries a second that rounds up to 60', () => {
    expect(dms(0)).toEqual({ sign: 'aries', degrees: 0, minutes: 0, seconds: 0 });
    expect(dms(102.5686)).toMatchObject({ sign: 'cancer', degrees: 12, minutes: 34, seconds: 7 });
    expect(dms(29.999999)).toMatchObject({ sign: 'taurus', degrees: 0, minutes: 0, seconds: 0 });
    expect(dms(359.9999999).sign).toBe('aries');
    expect(dms(-10).sign).toBe('pisces');
    expect(dmsText({ degrees: 12, minutes: 4, seconds: 7 })).toBe('12° 04′ 07″');
  });
  it('signed arcs are the shortest way round, with no sign for zero', () => {
    expect(arc(350, 10)).toBe(20);
    expect(arc(10, 350)).toBe(-20);
    expect(arc(0, 180)).toBe(180);
    expect(arcText(signedArc(3.2 + 5 / 3600))).toBe('+3° 12′ 05″');
    expect(arcText(signedArc(-0.5))).toBe('-0° 30′ 00″');
    expect(signedArc(0.00001).sign).toBe(0);
    expect(speedText(-0.2314)).toBe('-0.231');
    expect(speedText(13.1763)).toBe('+13.176');
  });
});

describe('the readout of a frame', () => {
  const f = frame(at('2026-03-01T12:00:00Z'));
  const r = buildReadout(f);

  it('lists the angles then the bodies, from the unrounded longitudes, with the house and the speed of a body', () => {
    expect(r.bodies.slice(0, 2).map((b) => b.id)).toEqual(['asc', 'mc']);
    const moon = r.bodies.find((b) => b.id === 'moon');
    expect(moon?.speed).toBeGreaterThan(10);
    expect(moon?.house).toBeGreaterThanOrEqual(1);
    expect(r.bodies.find((b) => b.id === 'asc')?.speed).toBeUndefined();
    const exactSun = f.exact.get('sun')?.lon as number;
    expect(r.bodies.find((b) => b.id === 'sun')?.lon).toBe(exactSun);
  });

  it('marks retrograde from the speed', () => {
    for (const b of r.bodies.filter((x) => !x.angle))
      expect(b.retrograde, b.id).toBe((b.speed ?? 0) < 0);
  });

  it('tightness is a ratio of the orb to its limit, in three bands', () => {
    expect([bandOf(1, 9), bandOf(4, 9), bandOf(8, 9)]).toEqual(['tight', 'medium', 'wide']);
    for (const a of r.aspects) expect(a.limit).toBeGreaterThan(0);
  });

  it('applying means the pair is getting closer to the exact angle', () => {
    const pos = { a: { lon: 10, speed: 1 }, b: { lon: 100, speed: 0 } };
    const at = (id: string) => (id === 'a' ? pos.a : pos.b);
    // a square (90): b is 90 ahead of a; a moves forward, b stays, so the distance from 90 is 0: exact
    expect(motionOf({ a: 'a', b: 'b', aspect: 'square', orb: 0 }, at)).toBe('exact');
    pos.b.lon = 98; // 88 ahead: a gains on b, so the gap shrinks: separating from 90? no: 88 -> 87 moves away from 90
    expect(motionOf({ a: 'a', b: 'b', aspect: 'square', orb: 2 }, at)).toBe('separating');
    pos.b.lon = 102; // 92 ahead: a gains, the gap shrinks towards 90
    expect(motionOf({ a: 'a', b: 'b', aspect: 'square', orb: 2 }, at)).toBe('applying');
    expect(motionOf({ a: 'a', b: 'zz', aspect: 'square', orb: 2 }, () => undefined)).toBe(
      'unknown',
    );
  });
});

describe('what changed between two readouts', () => {
  it('names the aspects formed and lost, the bodies that changed sign or house, and the cells that differ', () => {
    const a = buildReadout(frame(at('2026-03-01T06:00:00Z')));
    const b = buildReadout(frame(at('2026-03-02T05:00:00Z')));
    const c = changesBetween(a, b);
    expect(c.asc?.sign).toBeDefined();
    expect(c.formed.length + c.lost.length + c.houses.length + c.signs.length).toBeGreaterThan(0);
    const cells = changedCells(cellTexts(a), cellTexts(b));
    expect(cells.size).toBeGreaterThan(0);
    // an unchanged readout changes nothing
    expect(changesBetween(a, a)).toMatchObject({ formed: [], lost: [], signs: [], houses: [] });
    expect(changedCells(cellTexts(a), cellTexts(a)).size).toBe(0);
    expect(changesBetween(undefined, a).formed).toEqual([]);
  });
});

describe('the sidereal time behind the houses', () => {
  it('the Midheaven of the server follows from it: tan MC = tan RAMC / cos(obliquity)', () => {
    const e = assemble([sky('sandbox-exact')], {
      ms: at('2026-03-01T12:00:00Z'),
      tz: 'UTC',
      place: { lat: 49, lon: 12 },
      opts,
    });
    const mc = e.exact.get('mc')?.lon as number;
    const r = (ramc(julianDay(at('2026-03-01T12:00:00Z')), 12) * Math.PI) / 180;
    const eps = (23.4366 * Math.PI) / 180;
    const lon =
      ((Math.atan2(Math.sin(r), Math.cos(r) * Math.cos(eps)) * 180) / Math.PI + 360) % 360;
    expect(Math.abs(((lon - mc + 540) % 360) - 180)).toBeLessThan(0.01);
  });
  it('is 15 degrees an hour, and a sidereal day is 4 minutes shorter than a solar one', () => {
    const a = ramc(julianDay(at('2026-03-01T12:00:00Z')), 0);
    const b = ramc(julianDay(at('2026-03-02T12:00:00Z')), 0);
    expect((b - a + 360) % 360).toBeCloseTo(0.98564736629, 5);
    expect(ramc(julianDay(at('2026-03-01T12:00:00Z')), 15)).toBeCloseTo((a + 15) % 360, 9);
    expect(siderealClock(15)).toEqual({ hours: 1, minutes: 0, seconds: 0 });
    expect(siderealClock(359.9)).toMatchObject({ hours: 23, minutes: 59 });
    expect(siderealClock(359.9999)).toMatchObject({ hours: 0 }); // rounds up to the next day
  });
});
