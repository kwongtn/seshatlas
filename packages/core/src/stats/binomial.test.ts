import { describe, expect, it } from 'vitest';
import { binomialLogPmf, binomialTwoSidedP, logFactorial } from './binomial.js';

/** The definition, summed directly over the whole support with exact binomial coefficients (n ≤ 50). */
function bruteForce(x: number, n: number, p: number): number {
  const row = [1];
  for (let i = 1; i <= n; i++) row[i] = ((row[i - 1] ?? 0) * (n - i + 1)) / i; // exact below 2^53
  const pmf = row.map((c, k) => c * p ** k * (1 - p) ** (n - k));
  const d = (pmf[x] ?? 0) * (1 + 1e-7);
  return Math.min(
    1,
    pmf.filter((v) => v <= d).reduce((a, b) => a + b, 0),
  );
}

describe('logFactorial', () => {
  it('matches known values', () => {
    expect(logFactorial(0)).toBe(0);
    expect(logFactorial(1)).toBe(0);
    expect(logFactorial(5)).toBeCloseTo(Math.log(120), 14);
    expect(logFactorial(18)).toBeCloseTo(Math.log(6402373705728000), 13);
    expect(logFactorial(19)).toBeCloseTo(Math.log(121645100408832000), 13);
    // ln(100!) and ln(170!) to 14 significant digits (standard tables).
    expect(logFactorial(100)).toBeCloseTo(363.73937555556347, 10);
    expect(logFactorial(170)).toBeCloseTo(706.5730622457874, 10);
  });

  it('steps by ln n across the table/series seam and at large n', () => {
    for (const n of [17, 18, 19, 20, 21, 1000, 100_000])
      expect(logFactorial(n) - logFactorial(n - 1)).toBeCloseTo(Math.log(n), 9);
  });

  it('rejects non-integers and negatives', () => {
    expect(() => logFactorial(-1)).toThrow(RangeError);
    expect(() => logFactorial(1.5)).toThrow(RangeError);
  });
});

describe('binomialTwoSidedP, hand-computed', () => {
  it('n = 10, p = 1/2, x = 8: 2·(C(10,8)+C(10,9)+C(10,10))/2^10 = 112/1024', () => {
    expect(binomialTwoSidedP(8, 10, 0.5)).toBeCloseTo(112 / 1024, 14);
    expect(binomialTwoSidedP(2, 10, 0.5)).toBeCloseTo(112 / 1024, 14);
  });

  it('n = 10, p = 0.1, x = 3: no lower outcome is as unlikely, so P(X ≥ 3) = 0.0701908264', () => {
    // 1 - 0.9^10 - 10·0.1·0.9^9 - 45·0.01·0.9^8
    expect(binomialTwoSidedP(3, 10, 0.1)).toBeCloseTo(0.0701908264, 10);
  });

  it('n = 10, p = 0.3, x = 0: P(X = 0) + P(X ≥ 7) = 0.0282475249 + 0.0105920784', () => {
    // P(6) = 0.0367569090 > P(0) = 0.7^10 = 0.0282475249 >= P(7) = 0.0090016920
    expect(binomialTwoSidedP(0, 10, 0.3)).toBeCloseTo(0.0388396033, 10);
  });

  it('R binom.test(682, 925, p = 0.75) reports p-value = 0.3825', () => {
    // R documentation example (Conover 1971); https://rdrr.io/r/stats/binom.test.html
    expect(binomialTwoSidedP(682, 925, 0.75)).toBeCloseTo(0.3825, 4);
  });

  it('x at the mean, and degenerate p', () => {
    expect(binomialTwoSidedP(5, 10, 0.5)).toBe(1);
    expect(binomialTwoSidedP(0, 5, 0)).toBe(1);
    expect(binomialTwoSidedP(1, 5, 0)).toBe(0);
    expect(binomialTwoSidedP(5, 5, 1)).toBe(1);
    expect(binomialTwoSidedP(4, 5, 1)).toBe(0);
  });

  it('rejects out-of-range input', () => {
    expect(() => binomialTwoSidedP(11, 10, 0.5)).toThrow(RangeError);
    expect(() => binomialTwoSidedP(1, 10, 1.5)).toThrow(RangeError);
    expect(() => binomialTwoSidedP(1, -1, 0.5)).toThrow(RangeError);
  });
});

describe('binomialTwoSidedP against the definition', () => {
  it('equals brute force for every x, n ≤ 50 and a grid of p', () => {
    for (const n of [1, 2, 3, 7, 13, 36, 50])
      for (const p of [1 / 78, 1 / 36, 0.1, 0.25, 1 / 3, 0.5, 0.9])
        for (let x = 0; x <= n; x++) {
          const want = bruteForce(x, n, p);
          const got = binomialTwoSidedP(x, n, p);
          expect(Math.abs(got - want), `x=${x} n=${n} p=${p}`).toBeLessThanOrEqual(
            1e-12 + 1e-9 * want,
          );
        }
  });
});

describe('large n (log space)', () => {
  const n = 100_000;
  const p = 1 / 78;

  it('the pmf sums to 1 (to 1e-9: ln(n!) ≈ 1e6 carries about 1e-10 of rounding)', () => {
    let sum = 0;
    for (let k = 0; k <= n; k++) sum += Math.exp(binomialLogPmf(k, n, p));
    expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
  });

  it('p-values are finite, in [0, 1], 1 near the mean and shrink away from it', () => {
    const mean = Math.round(n * p); // 1282
    expect(binomialTwoSidedP(mean, n, p)).toBeGreaterThan(0.95);
    let last = 1;
    for (const dx of [10, 40, 80, 120, 200]) {
      const v = binomialTwoSidedP(mean + dx, n, p);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(last);
      last = v;
    }
    // About 5.6 standard deviations (sd ≈ 35.6): the normal tail gives 2.2e-8; the binomial is skewed
    // right, so the exact two-sided value is of that order.
    const far = binomialTwoSidedP(mean + 200, n, p);
    expect(far).toBeGreaterThan(1e-10);
    expect(far).toBeLessThan(1e-6);
    expect(binomialTwoSidedP(n, n, p)).toBe(0); // underflows to 0, never NaN
    expect(binomialTwoSidedP(0, n, p)).toBeLessThan(1e-300);
  });
});
