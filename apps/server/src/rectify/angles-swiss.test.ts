// MRE K3: the angle kernel (packages/core/src/rectify/angles) against the Swiss Ephemeris, which is server-only, so this test
// lives here (as learn/interpolate-budget.test.ts does). Instants, latitudes and longitudes come from a low-discrepancy
// sequence, a fixed arithmetic rule (no random source). Set ANGLES_REPORT=1 to print the measured differences.
import {
  ASC_MAX_ABS_LAT,
  ascMc,
  type EphemerisBackend,
  julianDay,
  moonSignIntervals,
  signIntervals,
} from '@seshatlas/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';

const DAY = 86_400_000;
const norm360 = (x: number) => ((x % 360) + 360) % 360;
const wrap180 = (x: number) => norm360(x + 180) - 180;
const signOf = (lon: number) => Math.floor(norm360(lon) / 30);
/** The R3 sequence of Roberts (2018): the i-th point of [0,1)^3, no random source. */
const PLASTIC = 1.324717957244746;
const point = (i: number): [number, number, number] => [
  (0.5 + (i + 1) / PLASTIC) % 1,
  (0.5 + (i + 1) / PLASTIC ** 2) % 1,
  (0.5 + (i + 1) / PLASTIC ** 3) % 1,
];
const Y1900 = Date.UTC(1900, 0, 1);
const Y2030 = Date.UTC(2031, 0, 1);

let sw: EphemerisBackend;
beforeAll(async () => {
  sw = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
});
const report = (line: string) => {
  if (process.env.ANGLES_REPORT) console.info(line);
};
const houses = (ms: number, lat: number, lon: number) => {
  const r = sw.houses({ jd: julianDay(ms), lat, lon, system: 'porphyry', ayanamsa: null });
  if (!r.ok) throw new Error(`Swiss houses refused ${ms} ${lat} ${lon}`);
  return r;
};
const swissMoon = (ms: number) => {
  const r = sw.body({ body: 'moon', jd: julianDay(ms), ayanamsa: null });
  if (!r.ok) throw new Error(`Swiss moon refused ${ms}`);
  return r.lon;
};

describe('ASC and MC against Swiss houses()', () => {
  it('agree to 0.01 degree on 2,000 instants of 1900-2030 at |latitude| up to the limit', () => {
    let worstAsc = 0;
    let worstMc = 0;
    for (let i = 0; i < 2000; i++) {
      const [u, v, w] = point(i);
      const ms = Math.round(Y1900 + u * (Y2030 - Y1900));
      const lat = (v * 2 - 1) * ASC_MAX_ABS_LAT;
      const lon = w * 360 - 180;
      const mine = ascMc(ms, lat, lon);
      const swiss = houses(ms, lat, lon);
      const dAsc = Math.abs(wrap180((mine.asc as number) - swiss.asc));
      const dMc = Math.abs(wrap180(mine.mc - swiss.mc));
      expect(dAsc, `asc ${ms} ${lat} ${lon}`).toBeLessThan(0.01);
      expect(dMc, `mc ${ms} ${lat} ${lon}`).toBeLessThan(0.01);
      worstAsc = Math.max(worstAsc, dAsc);
      worstMc = Math.max(worstMc, dMc);
    }
    report(
      `ASC worst ${worstAsc.toFixed(5)} deg, MC worst ${worstMc.toFixed(6)} deg over 2000 instants`,
    );
  });

  it('leaves the Ascendant undefined inside the polar circle; the Midheaven still agrees with Swiss there', () => {
    for (let i = 0; i < 300; i++) {
      const [u, v, w] = point(i + 5000);
      const ms = Math.round(Y1900 + u * (Y2030 - Y1900));
      const lat = (i % 2 ? -1 : 1) * (66.6 + v * 23.3); // 66.6 to 89.9, both hemispheres
      const lon = w * 360 - 180;
      const mine = ascMc(ms, lat, lon);
      expect(mine.asc).toBeNull();
      expect(Math.abs(wrap180(mine.mc - houses(ms, lat, lon).mc))).toBeLessThan(0.01);
    }
  });

  it('puts the sign of Swiss Ascendant and Midheaven inside the interval set of that sign, and no other sign', () => {
    let checked = 0;
    for (let i = 0; i < 300; i++) {
      const [u, v, w] = point(i + 9000);
      const ms = Math.round(Y1900 + u * (Y2030 - Y1900));
      const lat = (v * 2 - 1) * ASC_MAX_ABS_LAT;
      const lon = w * 360 - 180;
      const swiss = houses(ms, lat, lon);
      const range = { start: ms - DAY, end: ms + DAY };
      for (const body of ['asc', 'mc'] as const) {
        const angle = body === 'asc' ? swiss.asc : swiss.mc;
        if (Math.min(norm360(angle) % 30, 30 - (norm360(angle) % 30)) < 0.01) continue; // closer to an edge than the two agree
        const sign = signOf(angle);
        const mine = signIntervals({ body, sign, lat, lon, range, marginDeg: 0 });
        const other = signIntervals({ body, sign: (sign + 5) % 12, lat, lon, range, marginDeg: 0 });
        expect(
          mine.some((iv) => iv.start <= ms && ms < iv.end),
          `${body} ${ms}`,
        ).toBe(true);
        expect(other.some((iv) => iv.start <= ms && ms < iv.end)).toBe(false);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(500);
  });
});

describe('Moon sign edges against EphemerisBackend.body', () => {
  // ADR-0051: astronomy-engine and Swiss differ by up to 0.0183 degrees for the Moon over 1900-2100.
  const TOL_DEG = 0.025;
  it('every ingress of two years lies within 0.025 degrees of the sign boundary in the Swiss longitude', () => {
    const range = { start: Date.UTC(1999, 0, 1), end: Date.UTC(2001, 0, 1) };
    let worst = 0;
    let edges = 0;
    for (let sign = 0; sign < 12; sign++) {
      for (const iv of moonSignIntervals({ sign, range, marginDeg: 0 })) {
        for (const [t, boundary] of [
          [iv.start, 30 * sign],
          [iv.end, 30 * (sign + 1)],
        ] as const) {
          if (t === range.start || t === range.end) continue;
          const d = Math.abs(wrap180(swissMoon(t) - boundary));
          expect(d, `sign ${sign} edge ${t}`).toBeLessThan(TOL_DEG);
          worst = Math.max(worst, d);
          edges++;
        }
      }
    }
    expect(edges).toBeGreaterThan(300);
    report(`Moon ingress: ${edges} edges, worst gap to Swiss ${worst.toFixed(5)} deg`);
  });

  it('puts the Swiss Moon sign inside the interval set of that sign on 300 instants of 1900-2030', () => {
    let checked = 0;
    for (let i = 0; i < 300; i++) {
      const [u] = point(i + 20000);
      const ms = Math.round(Y1900 + u * (Y2030 - Y1900 - 3 * DAY)) + DAY;
      const lon = swissMoon(ms);
      if (Math.min(norm360(lon) % 30, 30 - (norm360(lon) % 30)) < TOL_DEG) continue;
      const sign = signOf(lon);
      const set = moonSignIntervals({
        sign,
        range: { start: ms - DAY, end: ms + DAY },
        marginDeg: 0,
      });
      expect(
        set.some((iv) => iv.start <= ms && ms < iv.end),
        `${ms}`,
      ).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(280);
  });
});
