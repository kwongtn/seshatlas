// Lots (SPEC §12.4, MM.4b): a point given by a closed formula the pack declares, `longitude = plus + add - subtract`, the arcs counted
// in the order of the signs, modulo 360; by night `add` and `subtract` swap for a lot marked as reversing. Pure arithmetic over positions:
// the pack holds the formulas (P4), the code holds the rule. Names of the lots, never a meaning (P2).
import type { ZodiacSign } from './moon.js';
import type { Missing } from './western.js';
import type { LotRow, LotSet, SectRuleId } from './western-data.js';

/** Why a lot cannot be given: one of the reasons a chart already lacks something, or an operand the chart does not show. */
export type LotMissing = Missing | 'operand_not_shown';

export type LotPosition = {
  /** A lot id of the pack's lots.yaml. */
  lot: string;
  /** The operands as used in this chart: by night `add` and `subtract` are swapped for a lot that reverses. */
  plus: string;
  add: string;
  subtract: string;
  /** Degrees [0, 360), rounded to 0.01. */
  longitude: number;
  sign: ZodiacSign;
  /** Degrees into the sign, [0, 30). */
  degree: number;
  /** House 1-12 of the chart's own houses. */
  house: number;
};

export type WesternLots =
  | {
      status: 'ok';
      lot_set: string;
      /** Day or night by the sect rule, which is the pack's own (the pack's note says so). */
      sect: { rule: SectRuleId; chart: 'day' | 'night' };
      lots: LotPosition[];
      unavailable: { id: string; reason: LotMissing }[];
      /** The pack's note on the lots table. */
      source: string;
    }
  | { status: 'unavailable'; reason: LotMissing };

/**
 * Day (true) or night (false). `sun-house`: the Sun is in houses 7 to 12 of the chart's own houses. `sun-horizon`: the Sun's longitude
 * minus the Ascendant's, modulo 360, is at least 180. They differ only where cusp 1 is not the Ascendant (Whole Sign).
 */
export function isDayChart(
  rule: SectRuleId,
  sun: { longitude: number; house: number },
  asc: number,
): boolean {
  return rule === 'sun-house' ? sun.house >= 7 : (((sun.longitude - asc) % 360) + 360) % 360 >= 180;
}

export type LotLongitude = Omit<LotPosition, 'sign' | 'degree' | 'house'>;

/**
 * The lots of `set`, in the set's order. `at` holds the longitude of every body or angle the chart shows; `missing` gives the reason an
 * operand is not in `at`. A lot listed earlier in the file may be an operand; a lot with an operand that is missing is listed unavailable
 * with that reason. The longitudes are returned unrounded.
 */
export function lotLongitudes(
  lots: readonly LotRow[],
  set: LotSet,
  day: boolean,
  at: Readonly<Record<string, number>>,
  missing: (id: string) => LotMissing,
): { lots: LotLongitude[]; unavailable: { id: string; reason: LotMissing }[] } {
  const known = new Map<string, number>(Object.entries(at));
  const failed = new Map<string, LotMissing>();
  const done = new Map<string, LotLongitude>();
  for (const lot of lots) {
    const swap = !day && lot.reverse_at_night;
    const add = swap ? lot.subtract : lot.add;
    const subtract = swap ? lot.add : lot.subtract;
    const ops = [lot.plus, add, subtract];
    const gap = ops.find((op) => !known.has(op));
    if (gap !== undefined) {
      failed.set(lot.id, failed.get(gap) ?? missing(gap));
      continue;
    }
    const get = (id: string) => known.get(id) as number;
    const longitude = (((get(lot.plus) + get(add) - get(subtract)) % 360) + 360) % 360;
    known.set(lot.id, longitude);
    done.set(lot.id, { lot: lot.id, plus: lot.plus, add, subtract, longitude });
  }
  return {
    lots: set.lots.flatMap((id) => done.get(id) ?? []),
    unavailable: set.lots.flatMap((id) => {
      const reason = failed.get(id);
      return reason ? [{ id, reason }] : [];
    }),
  };
}
