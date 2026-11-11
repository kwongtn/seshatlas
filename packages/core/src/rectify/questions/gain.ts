// MRE questions/ (E3): expected information gain of a question over the feasible time (plan 6.6).

/**
 * `log2|F| - sum_o p_o log2|F_o|` in bits, with `sizes` = |F_o| (ms kept by each answer) and `total` = |F|. The cells may overlap or
 * leave gaps (a probe stands for a whole month or year), so the weights are normalised: `p_o = |F_o| / sum |F_o|`. For a true
 * partition (sizes add up to `total`) this is the entropy of the partition. Never negative; 0 when nothing is feasible.
 */
export function informationGain(sizes: readonly number[], total: number): number {
  let sum = 0;
  for (const s of sizes) sum += s;
  if (sum <= 0 || total <= 0) return 0;
  let after = 0;
  for (const s of sizes) if (s > 0) after += (s / sum) * Math.log2(s);
  return Math.max(0, Math.log2(total) - after);
}

/** Round to 9 decimals: `Math.log2` may differ in the last digit between engines, and the result must be byte-identical (contracts 11.8). */
export const r9 = (x: number): number => Math.round(x * 1e9) / 1e9;
