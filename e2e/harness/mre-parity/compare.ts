// MRE.0 B1: engine-against-Node comparison. Numbers differ by at most `tol` (0 = exactly equal); everything else must be equal.
export interface Mismatch {
  kernel: string;
  id: string;
  /** Position in the battery of the kernel. */
  index: number;
  path: string;
  got: unknown;
  want: unknown;
  /** The engine's whole result for the case (cut), to see an error object rather than its missing keys. */
  result?: string;
}
export interface Comparison {
  checked: number;
  mismatches: Mismatch[];
  /** Largest numeric difference seen among numbers that differed at all (0 = bit-identical). */
  maxDiff: number;
}

/** The first difference between two JSON values, or null. `seen` collects the largest numeric difference. */
function firstDiff(
  got: unknown,
  want: unknown,
  tol: number,
  path: string,
  seen: { max: number },
): { path: string; got: unknown; want: unknown } | null {
  if (typeof got === 'number' && typeof want === 'number') {
    const d = Math.abs(got - want);
    if (d > seen.max) seen.max = d;
    return d <= tol ? null : { path, got, want };
  }
  if (Array.isArray(got) && Array.isArray(want)) {
    if (got.length !== want.length)
      return { path: `${path}.length`, got: got.length, want: want.length };
    for (let i = 0; i < got.length; i++) {
      const d = firstDiff(got[i], want[i], tol, `${path}[${i}]`, seen);
      if (d) return d;
    }
    return null;
  }
  if (
    got &&
    want &&
    typeof got === 'object' &&
    typeof want === 'object' &&
    !Array.isArray(got) &&
    !Array.isArray(want)
  ) {
    const g = got as Record<string, unknown>;
    const w = want as Record<string, unknown>;
    const keys = [...new Set([...Object.keys(g), ...Object.keys(w)])].sort();
    for (const k of keys) {
      const d = firstDiff(g[k], w[k], tol, `${path}.${k}`, seen);
      if (d) return d;
    }
    return null;
  }
  return got === want ? null : { path, got, want };
}

export function compareResults(
  kernel: string,
  ids: readonly string[],
  got: readonly unknown[],
  want: readonly unknown[],
  tol: number,
): Comparison {
  const out: Comparison = { checked: 0, mismatches: [], maxDiff: 0 };
  if (got.length !== want.length) {
    out.mismatches.push({
      kernel,
      id: '*',
      index: -1,
      path: 'length',
      got: got.length,
      want: want.length,
    });
    return out;
  }
  const seen = { max: 0 };
  for (let i = 0; i < want.length; i++) {
    out.checked++;
    // The wire is JSON: bring Node's results through it too (undefined keys, -0).
    const d = firstDiff(got[i], JSON.parse(JSON.stringify(want[i] ?? null)), tol, '', seen);
    if (d)
      out.mismatches.push({
        kernel,
        id: ids[i] ?? String(i),
        index: i,
        ...d,
        result: JSON.stringify(got[i]).slice(0, 300),
      });
  }
  out.maxDiff = seen.max;
  return out;
}
