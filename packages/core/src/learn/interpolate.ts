// Interpolation of ephemeris windows for the learners' section (M8.5 L0, ADR-0089). Pure and isomorphic: the same
// functions run in the browser (60 fps scrubbing) and in the server tests that compare them with direct Swiss
// calls. No clock, no randomness, no Node imports. Everything here is angles in degrees on a numeric axis `t`
// (a Julian day, or any other unit, as long as `speed` and the sample instant use the same one).
//
// - Bodies: cubic Hermite spline through the nodes, using the speed Swiss gives for each node.
// - House series (Asc, MC, Vertex, each cusp): no speed is sent, so the tangent comes from the neighbouring nodes
//   (a three-point derivative, which makes the spline a Catmull-Rom spline).
// - A longitude is unwrapped (continuous across 0/360) for the arithmetic and wrapped again (mod 360) for the result.
// - A break is a segment the curve must not cross (polar fallback of the house system, a data-file mode change,
//   an Ascendant that jumps inside the polar circle): a sample inside it is refused, never guessed, and the nodes
//   on both sides are tangent-estimated from their own side only.

/** Degrees into [0, 360). */
export function wrap360(x: number): number {
  const r = x % 360;
  const w = r < 0 ? r + 360 : r; // exact for a value already in range
  return w >= 360 ? 0 : w;
}

/** The shortest signed difference a - b in (-180, 180]. */
const diff180 = (a: number, b: number): number => {
  const d = wrap360(a - b);
  return d > 180 ? d - 360 : d;
};

/**
 * Longitudes made continuous: each value differs from the previous one by less than 180 degrees.
 * shortcut: a step of 180 degrees or more between two neighbouring nodes cannot be told from a step the other way round;
 * the caller keeps its steps below that (the window tiers do: the Moon moves about 3.5 degrees in 6 hours).
 */
export function unwrapAngles(lons: readonly number[]): number[] {
  const out: number[] = [];
  lons.forEach((x, k) => {
    out.push(k === 0 ? x : (out[k - 1] as number) + diff180(x, lons[k - 1] as number));
  });
  return out;
}

export interface AngleSeriesInput {
  /** Instants of the nodes, strictly increasing, in any unit (a Julian day for the Swiss window). */
  t: readonly number[];
  /** Ecliptic longitudes or other angles in degrees, wrapped or not. */
  lon: readonly number[];
  /** Degrees per unit of `t` at each node. Given: cubic Hermite. Absent: Catmull-Rom (tangents from the neighbouring nodes). */
  speed?: readonly number[];
  /** `breaks[k]` is true when the curve is not continuous between node k-1 and node k (`breaks[0]` is ignored). */
  breaks?: readonly boolean[];
}

export type SeriesProblem = 'too_few_nodes' | 'length_mismatch' | 'not_finite' | 'not_increasing';

export interface AngleSeries {
  readonly kind: 'hermite' | 'catmull-rom';
  readonly t: readonly number[];
  /** The nodes as given, wrapped: returned as they are at a node instant. */
  readonly raw: readonly number[];
  /** Unwrapped longitudes. */
  readonly v: readonly number[];
  /** Tangents in degrees per unit of t (the node speeds for a Hermite series). */
  readonly m: readonly number[];
  /** `brk[k]` = break between node k-1 and node k. */
  readonly brk: readonly boolean[];
}

export type SeriesResult = { ok: true; series: AngleSeries } | { ok: false; reason: SeriesProblem };

/** The derivative at x[at] of the parabola through three points (exact for a quadratic, any spacing). */
function slope3(x: readonly number[], y: readonly number[], at: number): number {
  let s = 0;
  for (let i = 0; i < 3; i++) {
    const xi = x[i] as number;
    let li = 0;
    if (i === at) {
      for (let j = 0; j < 3; j++) if (j !== i) li += 1 / (xi - (x[j] as number));
    } else {
      const xa = x[at] as number;
      let prod = 1 / (xi - xa);
      for (let j = 0; j < 3; j++)
        if (j !== i && j !== at) prod *= (xa - (x[j] as number)) / (xi - (x[j] as number));
      li = prod;
    }
    s += (y[i] as number) * li;
  }
  return s;
}

/** Catmull-Rom tangents inside each run of nodes between breaks; the two ends of a run use a one-sided three-point slope. */
function tangents(t: readonly number[], v: readonly number[], brk: readonly boolean[]): number[] {
  const n = t.length;
  const m = new Array<number>(n).fill(0);
  let start = 0;
  for (let k = 1; k <= n; k++) {
    if (k < n && !brk[k]) continue;
    const end = k - 1; // the run is start..end
    const len = end - start + 1;
    for (let i = start; i <= end; i++) {
      if (len === 1) m[i] = 0;
      else if (len === 2)
        m[i] =
          ((v[start + 1] as number) - (v[start] as number)) /
          ((t[start + 1] as number) - (t[start] as number));
      else {
        const a = Math.min(Math.max(i - 1, start), end - 2); // first of the three nodes around i, kept inside the run
        m[i] = slope3(t.slice(a, a + 3), v.slice(a, a + 3), i - a);
      }
    }
    start = k;
  }
  return m;
}

/** Checks the nodes and prepares them for `sampleAngleSeries` (unwrap, tangents). Nothing is thrown. */
export function makeAngleSeries(input: AngleSeriesInput): SeriesResult {
  const { t, lon, speed, breaks } = input;
  const n = t.length;
  if (n < 2) return { ok: false, reason: 'too_few_nodes' };
  if (lon.length !== n || (speed && speed.length !== n) || (breaks && breaks.length !== n))
    return { ok: false, reason: 'length_mismatch' };
  const finite = (xs: readonly number[]) => xs.every(Number.isFinite);
  if (!finite(t) || !finite(lon) || (speed && !finite(speed)))
    return { ok: false, reason: 'not_finite' };
  for (let k = 1; k < n; k++)
    if ((t[k] as number) <= (t[k - 1] as number)) return { ok: false, reason: 'not_increasing' };
  const v = unwrapAngles(lon);
  const brk = Array.from({ length: n }, (_, k) => k > 0 && breaks?.[k] === true);
  return {
    ok: true,
    series: {
      kind: speed ? 'hermite' : 'catmull-rom',
      t: [...t],
      raw: lon.map(wrap360),
      v,
      m: speed ? [...speed] : tangents(t, v, brk),
      brk,
    },
  };
}

export type AngleSample =
  | {
      ok: true;
      /** [0, 360). At a node instant: the node's own value, exactly. */
      lon: number;
      /** Degrees per unit of t (the derivative of the curve). */
      speed: number;
      /** `speed < 0`, so the flag is right at any instant, not only at the nodes. */
      retrograde: boolean;
    }
  | {
      ok: false;
      reason: 'out_of_window' | 'break' | 'not_finite';
      /** For `break`: the instants of the nodes on both sides of the segment that is not interpolated. */
      from?: number;
      to?: number;
    };

/** The index k of the segment [t[k], t[k+1]] holding `x` (the last segment for the final instant). */
function segmentOf(t: readonly number[], x: number): number {
  let lo = 0;
  let hi = t.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((t[mid] as number) <= x) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function sampleAngleSeries(s: AngleSeries, x: number): AngleSample {
  if (!Number.isFinite(x)) return { ok: false, reason: 'not_finite' };
  const last = s.t.length - 1;
  if (x < (s.t[0] as number) || x > (s.t[last] as number))
    return { ok: false, reason: 'out_of_window' };
  const k = segmentOf(s.t, x);
  const t0 = s.t[k] as number;
  const t1 = s.t[k + 1] as number;
  // A node instant answers with the node itself (a break next to it does not matter).
  for (const j of [k, k + 1])
    if (x === (s.t[j] as number)) {
      const sp = s.m[j] as number;
      return { ok: true, lon: s.raw[j] as number, speed: sp, retrograde: sp < 0 };
    }
  if (s.brk[k + 1]) return { ok: false, reason: 'break', from: t0, to: t1 };
  const dt = t1 - t0;
  const u = (x - t0) / dt;
  const u2 = u * u;
  const u3 = u2 * u;
  const v0 = s.v[k] as number;
  const v1 = s.v[k + 1] as number;
  const m0 = (s.m[k] as number) * dt;
  const m1 = (s.m[k + 1] as number) * dt;
  const value =
    (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * m1;
  const speed =
    ((6 * u2 - 6 * u) * v0 +
      (3 * u2 - 4 * u + 1) * m0 +
      (-6 * u2 + 6 * u) * v1 +
      (3 * u2 - 2 * u) * m1) /
    dt;
  return { ok: true, lon: wrap360(value), speed, retrograde: speed < 0 };
}

/**
 * The curvature limit for a house series on a uniform grid, in degrees of third difference (see `findBreaks`). Calibrated
 * against Swiss on 1.2 million segments (21 latitudes from 85 N to 67.5 S, 3 dates, steps of 1, 2 and 4 minutes, all 15
 * series): every segment kept at 0.01 was within 0.00055 degrees of a direct call, the budget being 0.002 (ADR-0089).
 */
export const HOUSE_CURVE_LIMIT = 0.01;

/**
 * Where one series of nodes must not be interpolated: `result[k]` is true between node k-1 and node k when
 * - a tag changed (the house system actually used, the data mode: `tags` are series over the same nodes), or
 * - the third difference of the (unwrapped) values around the segment, or around the segment before or after it, exceeds
 *   `maxCurve` degrees. The Catmull-Rom error is a fixed small fraction of that number, so the limit keeps the error inside
 *   a budget whatever the cause: an Ascendant that jumps inside the polar circle, a Vertex that flips near the equator,
 *   cusps that race when the latitude approaches the polar circle. It assumes a uniform grid, which the windows are.
 */
export function findBreaks(
  lons: readonly number[],
  opts: { tags?: readonly (readonly string[])[]; maxCurve?: number },
): boolean[] {
  const n = lons.length;
  const out = Array.from(
    { length: n },
    (_, k) => k > 0 && !!opts.tags?.some((g) => g[k] !== g[k - 1]),
  );
  const limit = opts.maxCurve;
  if (limit === undefined || n < 4) return out;
  const u = unwrapAngles(lons);
  const third = (a: number) =>
    Math.abs(
      (u[a + 3] as number) - 3 * (u[a + 2] as number) + 3 * (u[a + 1] as number) - (u[a] as number),
    );
  // Segment s joins nodes s and s+1; its Catmull-Rom stencil starts at s-1 (kept inside the series).
  const seg = Array.from({ length: n - 1 }, (_, s) => third(Math.min(Math.max(s - 1, 0), n - 4)));
  for (let s = 0; s < n - 1; s++)
    if (Math.max(seg[s - 1] ?? 0, seg[s] as number, seg[s + 1] ?? 0) > limit) out[s + 1] = true;
  return out;
}
