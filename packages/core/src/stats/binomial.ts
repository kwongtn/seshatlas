// Exact binomial test in log space (no overflow for n in the hundreds of thousands).
// Two-sided p-value by the method of small p-values, as R's binom.test and SciPy's binomtest define it:
// the probability of every outcome no more likely than the observed one,
//   p = Σ P(X = k) over k with P(X = k) ≤ P(X = x) · (1 + 1e-7),
// where the 1e-7 relative slack counts outcomes whose probability equals the observed one up to
// rounding. Because the pmf rises to the mode and then falls, that set is a lower tail plus an upper
// tail; each is found by binary search and summed outward from its inner end.

const LN_2PI_HALF = 0.5 * Math.log(2 * Math.PI);
const REL_ERR = 1 + 1e-7;

// n! is exact in a double up to 18!; Math.log of it is correctly rounded.
const SMALL: number[] = [0];
for (let n = 1, f = 1; n <= 18; n++) {
  f *= n;
  SMALL.push(Math.log(f));
}

/** ln(n!) for a non-negative integer. Stirling's series beyond 18 (truncation error below 1e-17). */
export function logFactorial(n: number): number {
  if (!Number.isInteger(n) || n < 0)
    throw new RangeError(`logFactorial needs an integer >= 0: ${n}`);
  const small = SMALL[n];
  if (small !== undefined) return small;
  const x = n + 1; // ln Γ(x)
  const x2 = x * x;
  return (
    (x - 0.5) * Math.log(x) -
    x +
    LN_2PI_HALF +
    (1 / 12 - (1 / 360 - (1 / 1260 - 1 / (1680 * x2)) / x2) / x2) / x
  );
}

function check(n: number, p: number) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`n must be an integer >= 0: ${n}`);
  if (!(p >= 0 && p <= 1)) throw new RangeError(`p must be in [0, 1]: ${p}`);
}

/** ln P(X = k) for X ~ Binomial(n, p); `-Infinity` outside the support. */
export function binomialLogPmf(k: number, n: number, p: number): number {
  check(n, p);
  if (!Number.isInteger(k) || k < 0 || k > n) return -Infinity;
  if (p === 0) return k === 0 ? 0 : -Infinity;
  if (p === 1) return k === n ? 0 : -Infinity;
  return (
    logFactorial(n) -
    logFactorial(k) -
    logFactorial(n - k) +
    k * Math.log(p) +
    (n - k) * Math.log1p(-p)
  );
}

/**
 * ln Σ P(X = k) from k = `start` stepping by `dir` (±1) away from the mode, where terms only shrink.
 * Terms come from the exact ratio P(k+1)/P(k) = (n-k)/(k+1) · p/(1-p); summing stops once the
 * geometric bound on what is left falls below 1e-17 of the sum.
 */
function logTail(start: number, dir: 1 | -1, n: number, p: number): number {
  const odds = p / (1 - p);
  let k = start;
  let term = 1;
  let sum = 0;
  while (k >= 0 && k <= n && term > 0) {
    sum += term;
    const r = dir === 1 ? ((n - k) / (k + 1)) * odds : k / (n - k + 1) / odds;
    term *= r;
    k += dir;
    if (r < 1 && (term * r) / (1 - r) < sum * 1e-17) {
      sum += term;
      break;
    }
  }
  return binomialLogPmf(start, n, p) + Math.log(sum);
}

/** Largest k in [lo, hi] with pred(k) true, for a predicate true on a prefix; lo - 1 if none. */
function lastTrue(lo: number, hi: number, pred: (k: number) => boolean): number {
  let a = lo - 1; // pred holds up to a
  let b = hi; // the answer is at most b
  while (a < b) {
    const m = Math.floor((a + b + 1) / 2); // a < m <= b
    if (pred(m)) a = m;
    else b = m - 1;
  }
  return a;
}

const logAdd = (a: number, b: number) =>
  a === -Infinity
    ? b
    : b === -Infinity
      ? a
      : Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)));

/** Two-sided exact binomial p-value of observing `x` successes in `n` trials with probability `p`. */
export function binomialTwoSidedP(x: number, n: number, p: number): number {
  check(n, p);
  if (!Number.isInteger(x) || x < 0 || x > n) throw new RangeError(`x must be in [0, n]: ${x}`);
  if (p === 0) return x === 0 ? 1 : 0;
  if (p === 1) return x === n ? 1 : 0;
  const m = n * p;
  if (x === m) return 1;
  const limit = binomialLogPmf(x, n, p) + Math.log(REL_ERR);
  const small = (k: number) => binomialLogPmf(k, n, p) <= limit;
  let logP: number;
  if (x > m) {
    // Lower side [0, floor(m)] rises, so the small outcomes there are a prefix 0..y.
    const y = lastTrue(0, Math.floor(m), small);
    logP = logAdd(logTail(x, 1, n, p), y >= 0 ? logTail(y, -1, n, p) : -Infinity);
  } else {
    // Upper side [ceil(m), n] falls, so the small outcomes there are a suffix z..n.
    const z = n - lastTrue(0, n - Math.ceil(m), (j) => small(n - j));
    logP = logAdd(logTail(x, -1, n, p), z <= n ? logTail(z, 1, n, p) : -Infinity);
  }
  return Math.min(1, Math.exp(logP));
}
