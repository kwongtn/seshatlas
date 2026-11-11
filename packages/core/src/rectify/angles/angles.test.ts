import {
  Horizon,
  MakeTime,
  Observer,
  RotateVector,
  Rotation_ECT_EQD,
  SphereFromVector,
  Vector,
} from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { engineLongitude } from '../../providers/ephemeris-astronomy.js';
import { contains, intersect, measure, union } from '../interval/index.js';
import { intIn, mulberry32 } from '../testing/prng.js';
import { PARITY } from '../types.js';
import { ASC_MAX_ABS_LAT, ascMc, gmstDeg, moonSignIntervals, signIntervals } from './angles.js';

const DAY = 86_400_000;
const norm360 = (x: number) => ((x % 360) + 360) % 360;
const wrap180 = (x: number) => norm360(x + 180) - 180;
const signOf = (lon: number) => Math.floor(norm360(lon) / 30);
const SIGNS = Array.from({ length: 12 }, (_, i) => i);
/** Kuala Lumpur, London, Sydney, Helsinki, Quito, Reykjavik-ish and a place just inside the limit. */
const PLACES = [
  { name: 'KL', lat: 3.14, lon: 101.69 },
  { name: 'London', lat: 51.5, lon: -0.12 },
  { name: 'Sydney', lat: -33.87, lon: 151.21 },
  { name: 'Helsinki', lat: 60.17, lon: 24.94 },
  { name: 'Quito', lat: -0.2, lon: -78.5 },
  { name: 'Ushuaia', lat: -54.8, lon: -68.3 },
  { name: 'limit', lat: 66.4, lon: 10 },
];
const T0 = Date.UTC(1988, 5, 21, 0, 0, 0);

/** Horizontal coordinates of the ecliptic point (longitude `lon`, latitude 0, of date) for an observer: an oracle that does not use the closed forms. */
function horizonOf(lon: number, ms: number, lat: number, obsLon: number) {
  const date = new Date(ms);
  const v = new Vector(
    Math.cos((lon * Math.PI) / 180),
    Math.sin((lon * Math.PI) / 180),
    0,
    MakeTime(date),
  );
  const eq = RotateVector(Rotation_ECT_EQD(date), v);
  const s = SphereFromVector(eq);
  return {
    ...Horizon(date, new Observer(lat, obsLon, 0), s.lon / 15, s.lat),
    dec: s.lat,
  };
}

describe('gmstDeg', () => {
  it('is the sidereal time of J2000.0 (280.4606 degrees mean) and stays in [0, 360)', () => {
    const j2000 = Date.UTC(2000, 0, 1, 12);
    expect(Math.abs(gmstDeg(j2000) - 280.46062)).toBeLessThan(0.005); // the apparent time differs by the equation of the equinoxes
    const next = mulberry32(3);
    for (let i = 0; i < 200; i++) {
      const g = gmstDeg(
        Date.UTC(1900, 0, 1) + intIn(next, 0, 47_500) * DAY + intIn(next, 0, DAY - 1),
      );
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThan(360);
    }
  });
  it('gains 360.9856 degrees a day', () => {
    const d = wrap180(gmstDeg(T0 + DAY) - gmstDeg(T0));
    expect(d).toBeCloseTo(0.98565, 3);
  });
});

describe('ascMc', () => {
  it('puts the Ascendant on the eastern horizon and the Midheaven on the upper meridian (astronomy-engine as oracle)', () => {
    const next = mulberry32(11);
    for (let i = 0; i < 300; i++) {
      const ms = Date.UTC(1900, 0, 1) + intIn(next, 0, 47_500) * DAY + intIn(next, 0, DAY - 1);
      const lat = (next() * 2 - 1) * 66;
      const lon = (next() * 2 - 1) * 180;
      const r = ascMc(ms, lat, lon);
      const asc = horizonOf(r.asc as number, ms, lat, lon);
      expect(Math.abs(asc.altitude)).toBeLessThan(0.002);
      expect(asc.azimuth).toBeGreaterThan(0);
      expect(asc.azimuth).toBeLessThan(180); // east of the meridian
      const mc = horizonOf(r.mc, ms, lat, lon);
      expect(Math.abs(mc.altitude - (90 - Math.abs(lat - mc.dec)))).toBeLessThan(0.002); // the upper culmination
    }
  });
  it('knows the textbook case: equator, sidereal time 0 gives 0 Cancer for the Ascendant and 0 Aries for the Midheaven', () => {
    // Find an instant at Greenwich where sidereal time is about 0, from the gain per day.
    let t = T0;
    t += ((360 - gmstDeg(t)) / 360.98564736629) * DAY;
    const r = ascMc(t, 0, 0);
    expect(Math.abs(wrap180(r.mc - 0))).toBeLessThan(0.01);
    expect(Math.abs(wrap180((r.asc as number) - 90))).toBeLessThan(0.01);
  });
  it('is undefined inside the polar circle and defined just outside it', () => {
    expect(ascMc(T0, 70, 25).asc).toBeNull();
    expect(ascMc(T0, -70, 25).asc).toBeNull();
    expect(ascMc(T0, 70, 25).mc).toBeGreaterThanOrEqual(0);
    expect(ascMc(T0, ASC_MAX_ABS_LAT, 25).asc).not.toBeNull();
    expect(ASC_MAX_ABS_LAT).toBeLessThan(90 - 23.46); // clear of the circle for every year of 1900-2030
  });
});

describe('signIntervals', () => {
  for (const body of ['asc', 'mc'] as const) {
    for (const p of PLACES) {
      it(`${body} at ${p.name}: the twelve signs partition a three-day range exactly`, () => {
        const range = { start: T0, end: T0 + 3 * DAY };
        const sets = SIGNS.map((sign) =>
          signIntervals({ body, sign, lat: p.lat, lon: p.lon, range, marginDeg: 0 }),
        );
        const total = sets.reduce((acc, s) => acc + measure(s), 0);
        expect(total).toBe(3 * DAY);
        expect(sets.reduce((acc, s) => union(acc, s), [] as ReturnType<typeof union>)).toEqual([
          range,
        ]);
        // About 3 sidereal days of 12 signs: each sign comes round 3 times (or 4, when it straddles an end).
        for (const s of sets) expect(s.length).toBeGreaterThanOrEqual(3);
      });
    }
  }

  it('answers "is the angle in this sign" like the forward formula, inside and outside, on seeded instants over 1900-2030', () => {
    const next = mulberry32(21);
    for (const body of ['asc', 'mc'] as const) {
      for (let i = 0; i < 120; i++) {
        const t = Date.UTC(1900, 0, 1) + intIn(next, 0, 47_400) * DAY + intIn(next, 0, DAY - 1);
        const lat = (next() * 2 - 1) * 66;
        const lon = (next() * 2 - 1) * 180;
        const range = { start: t - 2 * DAY, end: t + 2 * DAY };
        const angle = body === 'asc' ? (ascMc(t, lat, lon).asc as number) : ascMc(t, lat, lon).mc;
        const here = signOf(angle);
        const other = (here + 1 + intIn(next, 0, 10)) % 12;
        const inSet = signIntervals({ body, sign: here, lat, lon, range, marginDeg: 0 });
        const outSet = signIntervals({ body, sign: other, lat, lon, range, marginDeg: 0 });
        // Skip the few instants within a second of an edge (the edge itself is checked below).
        const edge = Math.min(norm360(angle) % 30, 30 - (norm360(angle) % 30));
        if (edge < 0.0005) continue;
        expect(contains(inSet, t), `${body} ${t} ${lat} ${lon}`).toBe(true);
        expect(contains(outSet, t), `${body} other ${t}`).toBe(false);
      }
    }
  });

  it('puts every edge within PARITY.root_found_tolerance_ms of the angle reaching the sign boundary', () => {
    const next = mulberry32(22);
    let checked = 0;
    for (const body of ['asc', 'mc'] as const) {
      for (let i = 0; i < 60; i++) {
        const t = Date.UTC(1900, 0, 1) + intIn(next, 0, 47_400) * DAY;
        const lat = (next() * 2 - 1) * 66;
        const lon = (next() * 2 - 1) * 180;
        const sign = intIn(next, 0, 11);
        const set = signIntervals({
          body,
          sign,
          lat,
          lon,
          range: { start: t, end: t + 2 * DAY },
          marginDeg: 0,
        });
        const angle = (ms: number) =>
          body === 'asc' ? (ascMc(ms, lat, lon).asc as number) : ascMc(ms, lat, lon).mc;
        for (const iv of set) {
          const tol = PARITY.root_found_tolerance_ms;
          if (iv.start > t) {
            // Entering: a second before it is the sign before, a second after it is this sign.
            expect(signOf(angle(iv.start - tol))).toBe((sign + 11) % 12);
            expect(signOf(angle(iv.start + tol))).toBe(sign);
            checked++;
          }
          if (iv.end < t + 2 * DAY) {
            expect(signOf(angle(iv.end - tol))).toBe(sign);
            expect(signOf(angle(iv.end + tol))).toBe((sign + 1) % 12);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(300);
  });

  it('widens a sign by the margin in degrees of longitude', () => {
    const range = { start: T0, end: T0 + 2 * DAY };
    const base = { body: 'asc' as const, sign: 4, lat: 51.5, lon: -0.12, range };
    const plain = signIntervals({ ...base, marginDeg: 0 });
    const wide = signIntervals({ ...base, marginDeg: 5 });
    expect(measure(wide)).toBeGreaterThan(measure(plain));
    expect(intersect(wide, plain)).toEqual(plain);
    // Sign 4 is 120..150 degrees: with 5 degrees of margin the Ascendant is in the set within 20 degrees of its middle (135).
    const next = mulberry32(5);
    for (let i = 0; i < 400; i++) {
      const t = range.start + intIn(next, 0, 2 * DAY - 1);
      const dist = Math.abs(wrap180((ascMc(t, 51.5, -0.12).asc as number) - 135));
      if (Math.abs(dist - 20) < 0.0005) continue;
      expect(contains(wide, t), `${dist}`).toBe(dist <= 20);
    }
    expect(signIntervals({ ...base, marginDeg: 165 })).toEqual([range]);
  });

  it('refuses what has no answer: a bad sign, a negative margin, an Ascendant inside the polar circle; an empty range is empty', () => {
    const range = { start: T0, end: T0 + DAY };
    const base = { body: 'mc' as const, lat: 51, lon: 0, range, marginDeg: 0 };
    expect(() => signIntervals({ ...base, sign: 12 })).toThrow(RangeError);
    expect(() => signIntervals({ ...base, sign: 1.5 })).toThrow(RangeError);
    expect(() => signIntervals({ ...base, sign: 1, marginDeg: -1 })).toThrow(RangeError);
    expect(() => signIntervals({ ...base, body: 'asc', lat: 70, sign: 1 })).toThrow(RangeError);
    expect(signIntervals({ ...base, lat: 70, sign: 1 }).length).toBeGreaterThan(0); // the Midheaven has no latitude limit
    expect(signIntervals({ ...base, sign: 1, range: { start: T0, end: T0 } })).toEqual([]);
  });

  it('is the same for any range that contains an instant (the answer does not depend on where the search began)', () => {
    const a = signIntervals({
      body: 'asc',
      sign: 7,
      lat: 3.14,
      lon: 101.69,
      range: { start: T0, end: T0 + 10 * DAY },
      marginDeg: 1,
    });
    const b = signIntervals({
      body: 'asc',
      sign: 7,
      lat: 3.14,
      lon: 101.69,
      range: { start: T0 + 3 * DAY + 12_345, end: T0 + 6 * DAY - 777 },
      marginDeg: 1,
    });
    expect(intersect(a, [{ start: T0 + 3 * DAY + 12_345, end: T0 + 6 * DAY - 777 }])).toEqual(b);
  });
});

describe('moonSignIntervals', () => {
  const range = { start: Date.UTC(2001, 0, 1), end: Date.UTC(2001, 0, 1) + 120 * DAY };
  it('partitions the range into the twelve signs, each ingress exactly once', () => {
    const sets = SIGNS.map((sign) => moonSignIntervals({ sign, range, marginDeg: 0 }));
    expect(sets.reduce((acc, s) => acc + measure(s), 0)).toBe(120 * DAY);
    expect(sets.reduce((acc, s) => union(acc, s), [] as ReturnType<typeof union>)).toEqual([range]);
    // 120 days is 4.4 turns: every sign is entered 4 or 5 times.
    for (const s of sets) expect(s.length).toBeGreaterThanOrEqual(4);
  });
  it('has every edge on the sign boundary of the longitude the app computes, within a second', () => {
    for (const sign of [0, 5, 11]) {
      for (const iv of moonSignIntervals({ sign, range, marginDeg: 0 })) {
        if (iv.start > range.start) {
          expect(signOf(engineLongitude('moon', iv.start - 1000))).toBe((sign + 11) % 12);
          expect(signOf(engineLongitude('moon', iv.start + 1000))).toBe(sign);
        }
        if (iv.end < range.end) {
          expect(signOf(engineLongitude('moon', iv.end - 1000))).toBe(sign);
          expect(signOf(engineLongitude('moon', iv.end + 1000))).toBe((sign + 1) % 12);
        }
      }
    }
  });
  it('agrees with an hourly scan of the Moon, in and out of the sign, with and without a margin', () => {
    for (const marginDeg of [0, 2]) {
      const sign = 8;
      const set = moonSignIntervals({ sign, range, marginDeg });
      for (let t = range.start; t < range.end; t += 3_600_000) {
        const dist = Math.abs(wrap180(engineLongitude('moon', t) - (30 * sign + 15)));
        if (Math.abs(dist - (15 + marginDeg)) < 0.2) continue; // within the hour's motion of an edge
        expect(contains(set, t), `${t}`).toBe(dist < 15 + marginDeg);
      }
    }
  });
  it('is independent of where the range begins, and handles a range inside one stay', () => {
    const full = moonSignIntervals({ sign: 3, range, marginDeg: 0 });
    const part = { start: range.start + 9 * DAY + 4321, end: range.start + 70 * DAY - 99 };
    expect(moonSignIntervals({ sign: 3, range: part, marginDeg: 0 })).toEqual(
      intersect(full, [part]),
    );
    const inside = full[1];
    const tiny = { start: (inside?.start ?? 0) + 1000, end: (inside?.start ?? 0) + 5000 };
    expect(moonSignIntervals({ sign: 3, range: tiny, marginDeg: 0 })).toEqual([tiny]);
    expect(moonSignIntervals({ sign: 3, range, marginDeg: 165 })).toEqual([range]);
    expect(() => moonSignIntervals({ sign: -1, range, marginDeg: 0 })).toThrow(RangeError);
  });
});

describe('cost', () => {
  it('prints the cost per day (set ANGLES_REPORT=1)', () => {
    const range = { start: T0, end: T0 + 365 * DAY };
    const t1 = performance.now();
    signIntervals({ body: 'asc', sign: 3, lat: 51.5, lon: -0.12, range, marginDeg: 0 });
    const t2 = performance.now();
    signIntervals({ body: 'mc', sign: 3, lat: 51.5, lon: -0.12, range, marginDeg: 0 });
    const t3 = performance.now();
    moonSignIntervals({ sign: 3, range, marginDeg: 0 });
    const t4 = performance.now();
    if (process.env.ANGLES_REPORT)
      console.info(
        `angles per day (one sign, one year): asc ${(((t2 - t1) / 365) * 1000).toFixed(0)} us, mc ${(((t3 - t2) / 365) * 1000).toFixed(0)} us, moon ${(((t4 - t3) / 365) * 1000).toFixed(0)} us`,
      );
    expect(t4 - t1).toBeLessThan(20_000);
  });
});
