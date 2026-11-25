// Declination parallels (SPEC §12.4, MM.4b): two bodies are in parallel when their declinations are equal within the orb on the same side
// of the equator, in contraparallel when their magnitudes are equal within the orb on opposite sides (zero or more is north). A body is
// out of bounds when the magnitude of its declination exceeds the mean obliquity of date (the pack leaves the Sun out of that test).
// Pure functions over declinations; no place is read. Facts only (P2).
import type { Missing } from './western.js';
import type { ParallelsData } from './western-data.js';

export type DeclinationRow = {
  body: string;
  /** Degrees, positive north, rounded to 0.01. */
  declination: number;
  out_of_bounds: boolean;
};
export type ParallelPair = {
  a: string;
  b: string;
  kind: 'parallel' | 'contraparallel';
  /** Difference of the declinations (parallel) or of their magnitudes (contraparallel), degrees, rounded to 0.01. */
  orb: number;
};

export type WesternParallels =
  | {
      status: 'ok';
      /** The pack's orb, degrees, inclusive. */
      orb: number;
      /** The mean obliquity of the ecliptic of date at birth (IAU 2006), degrees, rounded to 0.0001. */
      obliquity: number;
      declinations: DeclinationRow[];
      pairs: ParallelPair[];
      unavailable: { id: string; reason: Missing }[];
      /** The pack's note on the table: the orb rests on the sources it names. */
      source: string;
    }
  | { status: 'unavailable'; reason: Missing };

const round2 = (x: number) => Math.round(x * 100) / 100 + 0;

/** The declination rows and the parallels among `dec` (unrounded declination by body id), in the order of the pack's body list. */
export function findParallels(
  table: ParallelsData,
  dec: ReadonlyMap<string, number>,
  obliquity: number,
): { declinations: DeclinationRow[]; pairs: ParallelPair[] } {
  const rows = table.bodies.flatMap((id) =>
    dec.has(id) ? [{ id, d: dec.get(id) as number }] : [],
  );
  const pairs: ParallelPair[] = [];
  rows.forEach((x, i) => {
    for (const y of rows.slice(i + 1)) {
      const same = x.d >= 0 === y.d >= 0;
      const orb = round2(same ? Math.abs(x.d - y.d) : Math.abs(Math.abs(x.d) - Math.abs(y.d)));
      if (orb <= table.orb)
        pairs.push({ a: x.id, b: y.id, kind: same ? 'parallel' : 'contraparallel', orb });
    }
  });
  return {
    declinations: rows.map(({ id, d }) => ({
      body: id,
      declination: round2(d),
      out_of_bounds: !table.out_of_bounds.exclude.includes(id) && Math.abs(d) > obliquity,
    })),
    pairs,
  };
}
