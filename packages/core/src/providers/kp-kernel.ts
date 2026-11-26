// The arithmetic of the KP provider (SPEC §12.17, MM.5c): the 249-part division of the zodiac derived from the ring of the
// nine lords, and the lookup of a sidereal longitude in the pack's table (the sign, the nakshatra, the sub part and the
// sub-sub part). Numbers in, numbers out: the pack's tables arrive as arguments, no ephemeris, no clock, no throw.
//
// Units. The table is in ARCSECONDS from 0 degrees (1,296,000 round the circle). The lookup works in TICKS, thirds of an
// arcsecond (a degree is 10,800 ticks): a sub part of a lord of `y` years of 120 spans `1,200 y` ticks and a sub-sub part of a
// lord of `y'` years inside it spans `10 y y'` ticks, a whole number always, so every sub-sub boundary is a whole number of
// ticks (1,080 of the 2,187 are not whole arcseconds) and no lord is decided by rounding.
import type { KpLord, KpPart, KpProportions } from './chart-data-kp.js';

export const KP_CIRCLE_ARCSEC = 1_296_000;
export const KP_SIGN_ARCSEC = 108_000;
export const KP_NAKSHATRA_ARCSEC = 48_000;
export const KP_SIGN_COUNT = 12;
export const KP_NAKSHATRA_COUNT = 27;
const TICKS_PER_ARCSEC = 3;
const TICKS_PER_DEGREE = 10_800;
const CIRCLE_TICKS = KP_CIRCLE_ARCSEC * TICKS_PER_ARCSEC;

/**
 * The 249 rows from the ring: nakshatra `n` (0 = Ashvini) is 48,000 arcseconds from `n x 48,000`; its nine sub parts start with
 * the lord of the nakshatra (ring position `first + n`) and follow the ring, each `48,000 / total_years` arcseconds a year of
 * its lord (`unit x years`); a sign boundary (a multiple of 108,000) strictly inside a sub part cuts it in two, and a cut row
 * carries `whole`, the stretch of the whole sub part. `total_years` must divide 48,000. This is the check of the pack's table
 * (a test re-derives every row); the provider reads the pack's rows, not this function.
 */
export function deriveKpRows(
  lords: readonly KpLord[],
  totalYears: number,
  firstStarLord: number,
): KpPart[] {
  const unit = KP_NAKSHATRA_ARCSEC / totalYears;
  const rows: KpPart[] = [];
  for (let n = 0; n < KP_NAKSHATRA_COUNT; n++) {
    let at = n * KP_NAKSHATRA_ARCSEC;
    for (let k = 0; k < lords.length; k++) {
      const lord = lords[(firstStarLord + n + k) % lords.length] as KpLord;
      const end = at + unit * lord.years;
      const points = [at];
      for (
        let c = (Math.floor(at / KP_SIGN_ARCSEC) + 1) * KP_SIGN_ARCSEC;
        c < end;
        c += KP_SIGN_ARCSEC
      )
        points.push(c);
      points.push(end);
      for (let i = 0; i + 1 < points.length; i++)
        rows.push({
          row: rows.length + 1,
          from: points[i] as number,
          to: points[i + 1] as number,
          nak: n + 1,
          sub: lord.id,
          whole: points.length > 2 ? [at, end] : null,
        });
      at = end;
    }
  }
  return rows;
}

/**
 * A sidereal longitude in ticks on the circle: `longitude x 10,800` rounded to the nearest millionth of a tick (about 9e-11
 * degree, so a boundary written as `ticks / 10,800` is on the boundary and a longitude a hair below 360 is 0), then taken
 * modulo the circle. A precision rule, not a school: no ephemeris is exact to that.
 */
export function kpTicks(longitude: number): number {
  const x = Math.round(longitude * TICKS_PER_DEGREE * 1e6) / 1e6;
  return (((x % CIRCLE_TICKS) + CIRCLE_TICKS) % CIRCLE_TICKS) + 0;
}

export type KpCell = {
  /** 0 to 11 (0 = Mesha), the sign of the row. */
  sign: number;
  /** Degrees into the sign, [0, 30). */
  degree: number;
  /** 1 to 27: the nakshatra of the row. */
  nak: number;
  /** The row number of the table, 1-based. Not shown by the provider. */
  row: number;
  /** The lord of the nakshatra (the star lord). */
  star: string;
  /** The lord of the row (the sub lord). */
  sub: string;
  /** The lord of the part of the whole sub part (the sub-sub lord), null while the level is off. */
  subSub: string | null;
};

/**
 * The lords of a longitude: the row with `from x 3 <= x < to x 3` (a point on a boundary belongs to the later part), the star
 * lord at ring position `(first_star_lord + nak - 1) mod n`, the sub lord of the row and, when asked, the sub-sub lord: the
 * whole sub part (the `whole` of a cut row, else the row) divided into `n` parts in the ring from the sub lord, each of the
 * share `years / total_years`; the first part whose end lies above the position is the answer. Integers up to the division:
 * `p x total_years < span x cumulative_years` compares two whole numbers at every boundary.
 */
export function kpLookup(
  longitude: number,
  ring: Pick<KpProportions, 'lords' | 'total_years' | 'first_star_lord'>,
  rows: readonly KpPart[],
  withSubSub: boolean,
): KpCell {
  const x = kpTicks(longitude);
  const part = rows.find(
    (r) => r.from * TICKS_PER_ARCSEC <= x && x < r.to * TICKS_PER_ARCSEC,
  ) as KpPart;
  const { lords, total_years: total } = ring;
  const n = lords.length;
  let subSub: string | null = null;
  if (withSubSub) {
    const [a, b] = part.whole ?? [part.from, part.to];
    const span = (b - a) * TICKS_PER_ARCSEC;
    const p = x - a * TICKS_PER_ARCSEC;
    const start = lords.findIndex((l) => l.id === part.sub);
    let cumulative = 0;
    for (let i = 0; i < n && subSub === null; i++) {
      const lord = lords[(start + i) % n] as KpLord;
      cumulative += lord.years;
      if (p * total < span * cumulative) subSub = lord.id;
    }
  }
  const sign = Math.floor(part.from / KP_SIGN_ARCSEC);
  return {
    sign,
    degree: (x - sign * KP_SIGN_ARCSEC * TICKS_PER_ARCSEC) / TICKS_PER_DEGREE,
    nak: part.nak,
    row: part.row,
    star: (lords[(ring.first_star_lord + part.nak - 1) % n] as KpLord).id,
    sub: part.sub,
    subSub,
  };
}
