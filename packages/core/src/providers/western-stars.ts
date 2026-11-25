// Fixed stars (SPEC §12.4, MM.4b): a body is in conjunction with a star when the shorter way round between their longitudes is within the orb
// of the star's magnitude class. The orb of each class is a value of the pack (`star_orbs`); the class of a star is the pack author's
// assignment. Conjunction only: no opposition, no aspect, no meaning of a star (P2), and no applying or separating (the signed
// difference is given, nothing is derived from it). The star positions come from the ephemeris backend; this module is pure arithmetic over them.
import { type ZodiacSign, zodiacSignOf } from './moon.js';
import type { Missing } from './western.js';
import type { StarOrbRow, StarsData } from './western-data.js';

export type StarConjunction = {
  /** A star id of the pack's fixed-stars.yaml. */
  star: string;
  /** A body id of the chart's natal body list. */
  body: string;
  /** The star's ecliptic longitude of date (tropical), degrees [0, 360), rounded to 0.01. */
  longitude: number;
  /** The star's ecliptic latitude, degrees, rounded to 0.01. */
  latitude: number;
  sign: ZodiacSign;
  /** Degrees into the sign, [0, 30). */
  degree: number;
  /** The body's longitude minus the star's, the shorter way round, signed (a body ahead of the star in the order of the signs is positive), rounded to 0.01. */
  difference: number;
  /** The distance from the star: the magnitude of `difference`. */
  orb: number;
  /** The pack's magnitude class of the star, which decides the orb. */
  magnitude_class: number;
  /** The V magnitude the star file gives, rounded to 0.01. */
  mag: number;
};

export type WesternStars =
  | {
      status: 'ok';
      /** The star set used (an id of the pack's `star_sets`). */
      star_set: string;
      /** The orb row used (an id of the pack's `star_orbs`) and its orb in degrees by magnitude class. */
      orb_row: string;
      orbs: Record<string, number>;
      /** The data the star answers used (sorted), e.g. `swieph`. */
      modes: string[];
      conjunctions: StarConjunction[];
      /** Stars of the set the backend could not place, with its reason. */
      unavailable: { id: string; reason: Missing }[];
      /** The pack's note on the stars table. */
      source: string;
    }
  | { status: 'unavailable'; reason: Missing };

/** A star as the backend placed it, longitude and latitude already rounded to 0.01. */
export type StarPoint = {
  id: string;
  longitude: number;
  latitude: number;
  mag: number;
  magnitude_class: number;
};

const round2 = (x: number) => Math.round(x * 100) / 100 + 0;

/** The orb row in use: the one marked default, else the first. */
export const starOrbRow = (t: StarsData): StarOrbRow =>
  (t.star_orbs.find((x) => x.default) ?? t.star_orbs[0]) as StarOrbRow;

/** `body` minus `star`, the shorter way round, in [-180, 180), rounded to 0.01 (wrap-safe at 0 and 360). */
export const signedDifference = (body: number, star: number): number =>
  round2(((((body - star) % 360) + 360 + 180) % 360) - 180);

/**
 * The conjunctions of `bodies` with `stars`, in the order of the stars and then of the bodies. A conjunction is `|difference| <= orb` of the
 * star's class (inclusive, on the 0.01 values the chart shows). A class the orb row has no value for is skipped (the loader refuses such a pack).
 */
export function findStarConjunctions(
  stars: readonly StarPoint[],
  bodies: readonly { body: string; longitude: number }[],
  orbs: Readonly<Record<string, number>>,
): StarConjunction[] {
  const out: StarConjunction[] = [];
  for (const s of stars) {
    const limit = orbs[String(s.magnitude_class)];
    if (limit === undefined) continue;
    for (const b of bodies) {
      const difference = signedDifference(b.longitude, s.longitude);
      const orb = Math.abs(difference);
      if (orb <= limit)
        out.push({
          star: s.id,
          body: b.body,
          longitude: s.longitude,
          latitude: s.latitude,
          sign: zodiacSignOf(s.longitude),
          degree: round2(s.longitude % 30),
          difference,
          orb,
          magnitude_class: s.magnitude_class,
          mag: s.mag,
        });
    }
  }
  return out;
}
