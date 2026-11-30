// The geometry of the moon phase ring (screen only, no DOM, no scene: moon and lunar are context snapshots, not chart providers).
// The eight octants are core's own list (`MOON_OCTANTS`, the order of the payload's `phase`). The ring reads like the disc beside it:
// new moon at the top, the waxing half on the right (first quarter at 3 o'clock), full moon at the bottom, the waning half on the
// left, the phase angle growing clockwise. Octant `i` is centred on `45 * i` degrees and spans 45 degrees, as core's `moonOctant`
// cuts them. Nothing here says what a phase means: it places numbers the calculation already made.
import { MOON_OCTANTS, type MoonOctant, type MoonPayload } from '@seshatlas/core';
import { ringPoint } from './sky.js';

/** Radii in the 200 x 200 picture: the octant arcs, and the centres of the small moons that stand in them. */
export const MOON_RING = { arc: 84, moon: 59 } as const;
/** The gap left between two arcs, in degrees at the ring. */
const GAP = 3;

const norm360 = (a: number) => ((a % 360) + 360) % 360;

/** The arc of octant `i` (a path, drawn clockwise). */
export function octantArc(i: number, r: number = MOON_RING.arc): string {
  const from = ringPoint(45 * i - 22.5 + GAP / 2, r);
  const to = ringPoint(45 * i + 22.5 - GAP / 2, r);
  return `M${from.x} ${from.y}A${r} ${r} 0 0 1 ${to.x} ${to.y}`;
}

export type RingOctant = {
  phase: MoonOctant;
  /** Degrees clockwise from the top of the octant's centre (and its phase angle). */
  angle: number;
  arc: string;
  /** Where the small moon of the octant stands. */
  at: { x: number; y: number };
  /** The lit fraction at the octant's centre angle, for its small moon. */
  illumination: number;
  current: boolean;
};

/**
 * The eight octants, the one the payload is in, and the marker at `phase_angle` on the ring. Null when the payload's phase is not one of
 * the eight (a later provider version) or its angle is not a number: then nothing is drawn rather than guessed.
 */
export function moonRing(moon: Pick<MoonPayload, 'phase' | 'phase_angle'>) {
  const now = MOON_OCTANTS.indexOf(moon.phase);
  if (now < 0 || !Number.isFinite(moon.phase_angle)) return null;
  return {
    now,
    marker: ringPoint(norm360(moon.phase_angle), MOON_RING.arc),
    octants: MOON_OCTANTS.map(
      (phase, i): RingOctant => ({
        phase,
        angle: 45 * i,
        arc: octantArc(i),
        at: ringPoint(45 * i, MOON_RING.moon),
        illumination: Number(((1 - Math.cos((45 * i * Math.PI) / 180)) / 2).toFixed(4)),
        current: i === now,
      }),
    ),
  };
}
