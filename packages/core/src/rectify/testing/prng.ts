// A tiny seeded generator for test code and fixtures (never for the app: P1, and scripts/check-no-randomness.mjs blocks the
// real sources). The same seed gives the same numbers on every machine. Not exported from the package entry.

/** mulberry32: returns a function giving floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [lo, hi] (both inclusive). */
export const intIn = (next: () => number, lo: number, hi: number): number =>
  lo + Math.floor(next() * (hi - lo + 1));

/** One element of a non-empty list, by the generator. */
export const oneOf = <T>(next: () => number, xs: readonly T[]): T =>
  xs[intIn(next, 0, xs.length - 1)] as T;
