// The geometry of the 24 solar terms ring in the lunar block (screen only, no DOM). The names and their order are the 八字 sky ring's own
// list (`SOLAR_TERMS` of core's chartviz/bazi-sky.ts, from 立春, the order the calculation writes them), never a second table. The ring
// puts 立春 at the top and the terms clockwise, 15 degrees apart. It is a calendar ring, not the ecliptic one of the 八字 tab, so it does
// not carry longitudes. The payload names the current and the next term; a name that is not in the list (a change of the calendar
// library) draws nothing rather than a guess.
import { SOLAR_TERMS } from '@seshatlas/core/chartviz';
import { ringPoint } from './sky.js';

/** Radii in the 240 x 240 picture: the circle, the inner end of a tick, the label centres. A tick runs from `rim` to `tick`. */
export const TERM_RING = { rim: 74, tick: 80, label: 98 } as const;

export type RingTerm = {
  name: string;
  /** Degrees clockwise from the top. */
  angle: number;
  label: { x: number; y: number };
  tick: { x1: number; y1: number; x2: number; y2: number };
  mark: 'current' | 'next' | null;
};

/** The 24 terms in order with the current and the next marked, or null when either name is not one of the 24. */
export function solarTermRing(currentName: string, nextName: string) {
  const names: readonly string[] = SOLAR_TERMS;
  const current = names.indexOf(currentName);
  const next = names.indexOf(nextName);
  if (current < 0 || next < 0) return null;
  return {
    current,
    next,
    terms: names.map((name, k): RingTerm => {
      const a = ringPoint(15 * k, TERM_RING.rim);
      const b = ringPoint(15 * k, TERM_RING.tick);
      return {
        name,
        angle: 15 * k,
        label: ringPoint(15 * k, TERM_RING.label),
        tick: { x1: a.x, y1: a.y, x2: b.x, y2: b.y },
        mark: k === current ? 'current' : k === next ? 'next' : null,
      };
    }),
  };
}
