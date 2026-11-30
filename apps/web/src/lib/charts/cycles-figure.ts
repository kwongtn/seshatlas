// What the pictures of the cycles family (MM.D: the Mesoamerican birth day, the two Feng Shui pictures) share: the three details a
// picture can be drawn at, the same three words the export route takes as `density`.
import type { Direction } from './figure.js';

export type CycleDensity = 'glyphs' | 'labelled' | 'full';
export const CYCLE_DENSITIES = [
  'glyphs',
  'labelled',
  'full',
] as const satisfies readonly CycleDensity[];

/**
 * Where an arrow key leads in a picture whose marks stand in one reading order (a ring of parts, then the marks inside it): Right and
 * Down go to the next, Left and Up to the one before, Home to the first and End to the last; a key at an end stays. The ring is not wrapped
 * (Home and End are the way round), as no grid row is. A key that is not one of `keys` stays where it is.
 */
export const linearNavigate =
  (keys: readonly string[]) =>
  (active: string, d: Direction): string => {
    const at = keys.indexOf(active);
    if (at < 0) return active;
    if (d === 'Home') return keys[0] ?? active;
    if (d === 'End') return keys[keys.length - 1] ?? active;
    const next = at + (d === 'Right' || d === 'Down' ? 1 : -1);
    return keys[Math.min(keys.length - 1, Math.max(0, next))] ?? active;
  };
