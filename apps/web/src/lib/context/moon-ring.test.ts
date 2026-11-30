// The geometry of the moon phase ring: the octants are core's list, the marker stands where the phase angle says and always inside the
// arc of the octant core cuts it into, and a phase that is not one of the eight draws nothing.
import { MOON_OCTANTS, moonFacts, moonOctant } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { MOON_RING, moonRing, octantArc } from './moon-ring.js';
import { ringPoint } from './sky.js';

/** Degrees between two angles of a circle, 0 to 180. */
const apart = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};
/** The angle (degrees clockwise from the top) of a point of the picture. */
const angleOf = (p: { x: number; y: number }) =>
  ((Math.atan2(p.x, -p.y) * 180) / Math.PI + 360) % 360;

describe('ringPoint', () => {
  it('measures clockwise from the top, y down, and never writes -0', () => {
    expect(ringPoint(0, 10)).toEqual({ x: 0, y: -10 });
    expect(ringPoint(90, 10)).toEqual({ x: 10, y: 0 });
    expect(ringPoint(180, 10)).toEqual({ x: 0, y: 10 });
    expect(ringPoint(270, 10)).toEqual({ x: -10, y: 0 });
    expect(Object.is(ringPoint(0, 10).x, 0)).toBe(true);
    expect(Object.is(ringPoint(180, 10).x, 0)).toBe(true);
  });
});

describe('moonRing', () => {
  it('holds the eight octants of core in order, centred on 0, 45 ... 315 degrees, one of them current', () => {
    const ring = moonRing({ phase: 'waxing_gibbous', phase_angle: 130 });
    expect(ring?.octants.map((o) => o.phase)).toEqual([...MOON_OCTANTS]);
    expect(ring?.octants.map((o) => o.angle)).toEqual([0, 45, 90, 135, 180, 225, 270, 315]);
    expect(ring?.octants.filter((o) => o.current).map((o) => o.phase)).toEqual(['waxing_gibbous']);
    expect(ring?.now).toBe(3);
    // The new moon is at the top and the full moon at the bottom; the first quarter is on the right (waxing is lit on the right).
    expect(ring?.octants[0]?.at).toEqual({ x: 0, y: -MOON_RING.moon });
    expect(ring?.octants[4]?.at).toEqual({ x: 0, y: MOON_RING.moon });
    expect(ring?.octants[2]?.at.x).toBeGreaterThan(0);
    expect(ring?.octants[6]?.at.x).toBeLessThan(0);
    // The lit fraction of the small moons: 0, a crescent, half, a gibbous, all, and back.
    expect(ring?.octants.map((o) => o.illumination)).toEqual([
      0, 0.1464, 0.5, 0.8536, 1, 0.8536, 0.5, 0.1464,
    ]);
  });

  it('puts the marker on the ring at the phase angle', () => {
    for (const a of [0, 90, 180, 270]) {
      expect(moonRing({ phase: 'new', phase_angle: a })?.marker).toEqual(
        ringPoint(a, MOON_RING.arc),
      );
    }
    expect(moonRing({ phase: 'new', phase_angle: 360 })?.marker).toEqual({
      x: 0,
      y: -MOON_RING.arc,
    });
    expect(moonRing({ phase: 'new', phase_angle: -90 })?.marker).toEqual(
      ringPoint(270, MOON_RING.arc),
    );
  });

  it('keeps the marker inside the arc of the octant core names, for every angle (the edges 22.5 and 337.5 included)', () => {
    for (let a = 0; a < 360; a += 0.5) {
      const phase = moonOctant(a);
      const ring = moonRing({ phase, phase_angle: a });
      const centre = (ring?.octants.find((o) => o.current)?.angle ?? NaN) as number;
      expect(
        apart(angleOf(ring?.marker ?? { x: 0, y: 0 }), centre),
        `angle ${a}`,
      ).toBeLessThanOrEqual(22.5 + 0.01);
    }
  });

  it('agrees with the payload of the moon provider at real instants', () => {
    for (const at of [
      '2026-02-17T10:00:00+08:00',
      '2026-06-15T12:00:00+08:00',
      '2026-11-30T03:00:00+08:00',
    ]) {
      const moon = moonFacts({ occurred_at: at, tz: 'Asia/Kuala_Lumpur' });
      const ring = moonRing(moon);
      expect(ring?.octants.find((o) => o.current)?.phase).toBe(moon.phase);
      expect(apart(angleOf(ring?.marker ?? { x: 0, y: 0 }), moon.phase_angle)).toBeLessThan(0.1);
    }
  });

  it('draws nothing for a phase that is not one of the eight, or an angle that is not a number', () => {
    expect(moonRing({ phase: 'blue_moon' as never, phase_angle: 10 })).toBeNull();
    expect(moonRing({ phase: 'new', phase_angle: Number.NaN })).toBeNull();
  });
});

describe('octantArc', () => {
  it('runs clockwise over the octant with a small gap to its neighbours', () => {
    // Octant 0 spans -22.5 to 22.5 degrees: it starts left of the top and ends right of it.
    const m = /^M(-?[\d.]+) (-?[\d.]+)A84 84 0 0 1 (-?[\d.]+) (-?[\d.]+)$/.exec(octantArc(0));
    expect(m).not.toBeNull();
    const [x0, , x1] = [Number(m?.[1]), Number(m?.[2]), Number(m?.[3])];
    expect(x0).toBeLessThan(0);
    expect(x1).toBeGreaterThan(0);
    expect(x0).toBeCloseTo(-x1, 1);
  });
});
