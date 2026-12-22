// The "regroup" block of rule packs (docs/ideas/rules-packs.md): the three trigrams of the half that holds the changing
// line(s), one each from the primary, its nuclear and the relating hexagram, paired again into six hexagrams. Pure and
// derived (never stored). The app never picks a half: with changing lines in both, the caller says which.

import { TRIGRAM_BITS } from './iching-data.js';
import { hexagramNumber } from './iching-order.js';

/** The I Ching pack's trigram keys, in the order of `TRIGRAM_BITS`. */
export const TRIGRAM_KEYS = ['qian', 'dui', 'li', 'zhen', 'xun', 'kan', 'gen', 'kun'] as const;
export type TrigramKey = (typeof TRIGRAM_KEYS)[number];

export type RegroupHalf = 'lower' | 'upper';
/** A pair names the upper then the lower trigram: 1 primary, 2 nuclear, 3 relating. */
export type RegroupPair = '12' | '21' | '13' | '31' | '23' | '32';

export type Regroup =
  | {
      ok: true;
      half: RegroupHalf;
      /** The used half of the primary, nuclear and relating hexagram. */
      trigrams: [TrigramKey, TrigramKey, TrigramKey];
      rows: { pair: RegroupPair; number: number }[];
    }
  | { ok: false; reason: 'invalid_cast' | 'no_changing_line' | 'both_halves' };

export interface CastHexagrams {
  /** Six line bits, bottom to top, 1 yang and 0 yin. */
  primary: string;
  nuclear: string;
  /** null when no line changes. */
  relating: string | null;
  /** Positions 1 to 6 of the changing lines. */
  changing: number[];
}

/** The line bits of a cast's hexagrams; null unless `lines` are six values from 6 to 9, bottom line first. */
export function castHexagrams(lines: readonly number[] | null): CastHexagrams | null {
  if (!Array.isArray(lines) || lines.length !== 6) return null;
  if (!lines.every((v) => v === 6 || v === 7 || v === 8 || v === 9)) return null;
  const yang = lines.map((v) => v % 2);
  const changing = lines.flatMap((v, i) => (v === 6 || v === 9 ? [i + 1] : []));
  const primary = yang.join('');
  return {
    primary,
    nuclear: primary.slice(1, 4) + primary.slice(2, 5),
    relating: changing.length
      ? yang.map((b, i) => (changing.includes(i + 1) ? 1 - b : b)).join('')
      : null,
    changing,
  };
}

/** `half` counts only when both halves change. */
export function regroup(lines: readonly number[], opts?: { half?: RegroupHalf }): Regroup {
  const cast = castHexagrams(lines);
  if (!cast) return { ok: false, reason: 'invalid_cast' };
  if (cast.relating === null) return { ok: false, reason: 'no_changing_line' };
  const lower = cast.changing.some((p) => p <= 3);
  const upper = cast.changing.some((p) => p > 3);
  const half = lower && upper ? opts?.half : lower ? 'lower' : 'upper';
  if (half !== 'lower' && half !== 'upper') return { ok: false, reason: 'both_halves' };
  const from = half === 'lower' ? 0 : 3;
  const bits = [cast.primary, cast.nuclear, cast.relating].map((h) => h.slice(from, from + 3)) as [
    string,
    string,
    string,
  ];
  const pairs: RegroupPair[] = ['12', '21', '13', '31', '23', '32'];
  return {
    ok: true,
    half,
    trigrams: bits.map((b) => TRIGRAM_KEYS[TRIGRAM_BITS.indexOf(b)]) as [
      TrigramKey,
      TrigramKey,
      TrigramKey,
    ],
    rows: pairs.map((pair) => {
      const [up, low] = [Number(pair[0]) - 1, Number(pair[1]) - 1];
      // Lines run bottom to top: the lower trigram comes first. Every six-bit string has a number.
      return { pair, number: hexagramNumber('king-wen', `${bits[low]}${bits[up]}`) as number };
    }),
  };
}
