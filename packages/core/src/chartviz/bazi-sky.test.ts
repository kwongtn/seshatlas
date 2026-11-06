// The geometry and lookups of the 八字 "sky at birth" ring: the south-up layout, the sectors and 节气, the
// sidereal-to-tropical shift and the reading of an untrusted western payload.
import { describe, expect, it } from 'vitest';
import type { WesternPayload } from '../providers/western.js';
import {
  baziSkyRows,
  locate,
  MONTH_BRANCHES,
  SKY_BODIES,
  SOLAR_TERMS,
  sectorStart,
  skyAngle,
  skyOf,
  termLongitude,
  tropical,
} from './bazi-sky.js';
import { layoutBodies, polar } from './geometry.js';

describe('skyAngle: south-up, longitude clockwise', () => {
  it('puts 夏至 (90°) at the top, 秋分 (180°) right, 冬至 (270°) at the bottom, 春分 (0°) left', () => {
    expect(skyAngle(90)).toBe(90);
    expect(skyAngle(180)).toBe(0);
    expect(skyAngle(270)).toBe(270);
    expect(skyAngle(0)).toBe(180);
    const top = polar(skyAngle(90), 100);
    expect([top.x, top.y]).toEqual([200, 100]);
    const right = polar(skyAngle(180), 100);
    expect([right.x, right.y]).toEqual([300, 200]);
    const bottom = polar(skyAngle(270), 100);
    expect([bottom.x, bottom.y]).toEqual([200, 300]);
    const left = polar(skyAngle(0), 100);
    expect([left.x, left.y]).toEqual([100, 200]);
  });

  it('moves clockwise as the longitude grows, and wraps at 360', () => {
    expect(skyAngle(315)).toBe(225); // 立春, between 春分 (left) and 冬至 (bottom)
    const p = polar(skyAngle(315), 100);
    expect(p.x).toBeLessThan(200); // left half
    expect(p.y).toBeGreaterThan(200); // below the middle: 立春 sits between 子 (below) and 卯 (left)
    expect(skyAngle(359.99)).toBeCloseTo(180.01, 6);
    expect(skyAngle(360)).toBe(180);
    expect(skyAngle(-90)).toBe(skyAngle(270));
  });
});

describe('the tables', () => {
  it('has 12 branches and 24 terms, each term 15° after the last, 立春 at 315°', () => {
    expect(MONTH_BRANCHES).toHaveLength(12);
    expect(SOLAR_TERMS).toHaveLength(24);
    expect(termLongitude(0)).toBe(315);
    expect(termLongitude(1)).toBe(330);
    expect(termLongitude(23)).toBe(300);
    const at = (name: string) => termLongitude(SOLAR_TERMS.indexOf(name as never));
    expect([at('春分'), at('夏至'), at('秋分'), at('冬至')]).toEqual([0, 90, 180, 270]);
    // The branch sectors open at the 节 (the even terms).
    expect(MONTH_BRANCHES.map((_, k) => sectorStart(k))).toEqual([
      315, 345, 15, 45, 75, 105, 135, 165, 195, 225, 255, 285,
    ]);
    expect(MONTH_BRANCHES.map((_, k) => termLongitude(2 * k))).toEqual(
      MONTH_BRANCHES.map((_, k) => sectorStart(k)),
    );
    // 卯, 午, 酉 and 子 are centred on the equinoxes and solstices.
    for (const [branch, centre] of [
      ['卯', 0],
      ['午', 90],
      ['酉', 180],
      ['子', 270],
    ] as const)
      expect(sectorStart(MONTH_BRANCHES.indexOf(branch)) + 15).toBe(centre === 0 ? 360 : centre);
  });
});

describe('locate', () => {
  it('opens 寅 at 立春 exactly, and 丑 just before it', () => {
    expect(locate(315)).toMatchObject({ branch: '寅', termName: '立春', nextTermName: '雨水' });
    expect(locate(314.99)).toMatchObject({ branch: '丑', termName: '大寒', nextTermName: '立春' });
  });

  it('puts every exact term boundary in the sector and term that open there', () => {
    SOLAR_TERMS.forEach((name, k) => {
      const here = locate(termLongitude(k));
      expect(here.termName).toBe(name);
      expect(here.nextTermName).toBe(SOLAR_TERMS[(k + 1) % 24]);
      expect(here.sector).toBe(Math.floor(k / 2));
      // A hundredth of a degree earlier is still the previous term.
      expect(locate(termLongitude(k) - 0.01).termName).toBe(SOLAR_TERMS[(k + 23) % 24]);
    });
  });

  it('wraps: 0° is 春分 in 卯, and 359.99° is still 惊蛰 in 卯 (the sector opens at 345°)', () => {
    expect(locate(0)).toMatchObject({ branch: '卯', termName: '春分' });
    expect(locate(359.99)).toMatchObject({ branch: '卯', termName: '惊蛰', nextTermName: '春分' });
    expect(locate(360)).toEqual(locate(0));
    expect(locate(123.4)).toMatchObject({ branch: '未', termName: '大暑', nextTermName: '立秋' });
  });
});

describe('tropical', () => {
  it('leaves a tropical longitude, rounded to the hundredth', () => {
    expect(tropical(123.456, 'tropical', null)).toBe(123.46);
    expect(tropical(360, 'tropical', null)).toBe(0);
  });

  it('adds the ayanamsa to a sidereal longitude, wrapping at 360', () => {
    expect(tropical(100, 'sidereal', 24.15)).toBe(124.15);
    expect(tropical(340, 'sidereal', 24.15)).toBe(4.15);
    expect(tropical(0.1, 'sidereal', -0.2)).toBe(359.9);
  });

  it('cannot tell a sidereal longitude without the ayanamsa', () => {
    expect(tropical(100, 'sidereal', null)).toBeNull();
  });
});

describe('the markers do not collide across 0°', () => {
  it('spreads two bodies at 359° and 1° apart, still straddling the wrap', () => {
    const [a, b] = layoutBodies([359, 1], 8);
    expect(Math.abs((((b as number) - (a as number) + 540) % 360) - 180)).toBeCloseTo(8);
  });
});

describe('skyOf', () => {
  const body = (id: string, longitude: number) => ({ body: id, longitude });
  const western = (
    over: Record<string, unknown> = {},
    bodies = SKY_BODIES.map((b, i) => body(b, 10 + 40 * i)),
  ) =>
    ({
      options: { zodiac: 'tropical', ayanamsa: null, ayanamsa_degrees: null },
      natal: { status: 'ok', bodies },
      ...over,
    }) as unknown as WesternPayload;

  it('reads the seven bodies in table order', () => {
    const sky = skyOf(western());
    expect(sky.ok && sky.bodies.map((b) => b.body)).toEqual([...SKY_BODIES]);
    expect(sky.ok && sky.bodies[2]?.lon).toBe(90);
  });

  it('says why there is no sky', () => {
    expect(skyOf(null)).toEqual({ ok: false, reason: 'western' });
    expect(skyOf(undefined)).toEqual({ ok: false, reason: 'western' });
    expect(skyOf(western({ natal: { status: 'not_computable' } }))).toEqual({
      ok: false,
      reason: 'natal',
    });
    expect(skyOf(western({ natal: null }))).toEqual({ ok: false, reason: 'natal' });
    expect(skyOf(western({}, [body('moon', 5)]))).toEqual({ ok: false, reason: 'natal' }); // no Sun
  });

  it('brings a sidereal chart to the tropical ecliptic with the natal ayanamsa', () => {
    const sidereal = western({
      options: {
        zodiac: 'sidereal',
        ayanamsa: 'lahiri',
        ayanamsa_degrees: { as_of: 24.2, natal: 23.7 },
      },
    });
    const sky = skyOf(sidereal);
    expect(sky.ok && sky.bodies[0]?.lon).toBe(33.7); // the Sun, 10 + 23.7
    expect(sky.ok && sky.bodies[1]?.lon).toBe(73.7);
  });

  it('draws nothing from a sidereal chart without its ayanamsa', () => {
    for (const ayanamsa_degrees of [
      null,
      { as_of: 24.2, natal: null },
      { as_of: 24, natal: Number.NaN },
    ])
      expect(
        skyOf(western({ options: { zodiac: 'sidereal', ayanamsa: 'lahiri', ayanamsa_degrees } })),
      ).toEqual({
        ok: false,
        reason: 'ayanamsa',
      });
  });

  it('leaves out a body without a finite longitude instead of drawing NaN', () => {
    const bad = SKY_BODIES.map((b, i) => body(b, i === 3 ? Number.NaN : 10 * (i + 1)));
    (bad[4] as { longitude: unknown }).longitude = '99';
    const sky = skyOf(western({}, bad));
    expect(sky.ok && sky.bodies.map((b) => b.body)).toEqual([
      'sun',
      'moon',
      'mercury',
      'jupiter',
      'saturn',
    ]);
  });
});

describe('baziSkyRows', () => {
  it('is the seven bodies with their month branch and 节气, in table order, or null without a sky', () => {
    const western = {
      options: { zodiac: 'tropical', ayanamsa: null, ayanamsa_degrees: null },
      natal: {
        status: 'ok',
        bodies: SKY_BODIES.map((b, i) => ({ body: b, longitude: 10 + 40 * i })),
      },
    } as unknown as WesternPayload;
    const rows = baziSkyRows(western);
    expect(rows?.map((r) => r.body)).toEqual([...SKY_BODIES]);
    expect(rows?.[0]).toEqual({ body: 'sun', lon: 10, ...locate(10) });
    expect(baziSkyRows(null)).toBeNull();
    expect(baziSkyRows({ ...western, natal: { status: 'not_computable' } } as never)).toBeNull();
  });
});
