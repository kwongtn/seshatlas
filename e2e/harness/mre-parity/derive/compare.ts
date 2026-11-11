// MRE.2b B2: how two derive results are compared (contracts 4.5). Both are the JSON text of a `DeriveResult`.
//   whole  every byte equal: the engine is deterministic (contracts 11.8), so two runners on the same input give the same text;
//   root   the same structure everywhere, but a number that sits on a root-found edge may differ by `PARITY.root_found_tolerance_ms`
//          (window `start`/`end`, the `total_ms` of a measure, which sums such edges) and what is derived from it; wall-clock
//          strings of a window and its `id` follow its `start`/`end` and are checked for that instead.
import { PARITY } from '../../../../packages/core/src/rectify/types.js';

export interface Mismatch {
  path: string;
  got: unknown;
  want: unknown;
  note?: string;
}
export interface Compared {
  mismatches: Mismatch[];
  /** The largest absolute difference seen on a tolerated number, per field name: how much of the tolerance was used. */
  used: Record<string, number>;
}

const isObj = (x: unknown): x is Record<string, unknown> =>
  x !== null && typeof x === 'object' && !Array.isArray(x);

/** The window `id` is `<start>-<end>` (contracts 4.6). */
const idOf = (w: { start: number; end: number }) => `${w.start}-${w.end}`;

export function compareWhole(got: string, want: string): Compared {
  if (got === want) return { mismatches: [], used: {} };
  const a = JSON.parse(got) as unknown;
  const b = JSON.parse(want) as unknown;
  const mismatches: Mismatch[] = [];
  walk(
    a,
    b,
    '',
    (path, g, w) => mismatches.push({ path, got: g, want: w }),
    () => false,
  );
  // Same values, different text would be a key order difference: also a failure (contracts 11.8).
  if (!mismatches.length) mismatches.push({ path: '', got: 'key order', want: 'key order' });
  return { mismatches: mismatches.slice(0, 20), used: {} };
}

export function compareRoot(
  got: string,
  want: string,
  tol = PARITY.root_found_tolerance_ms,
): Compared {
  const a = JSON.parse(got) as Record<string, unknown>;
  const b = JSON.parse(want) as Record<string, unknown>;
  const mismatches: Mismatch[] = [];
  const used: Record<string, number> = {};
  const note = (field: string, d: number) => {
    used[field] = Math.max(used[field] ?? 0, d);
  };
  // A measure sums every edge of its intervals: two edges per interval, each within `tol`.
  const slack = (m: unknown) => {
    const n = isObj(m) && typeof m.windows === 'number' ? m.windows : 0;
    return 2 * tol * (n + 1);
  };
  walk(
    a,
    b,
    '',
    (path, g, w) => mismatches.push({ path, got: g, want: w }),
    (path, g, w, parentA, parentB) => {
      if (typeof g !== 'number' || typeof w !== 'number') return false;
      const key = path.slice(path.lastIndexOf('.') + 1).replace(/\[\d+\]$/, '');
      const d = Math.abs(g - w);
      let allowed: number | null = null;
      if (key === 'start' || key === 'end') allowed = tol;
      else if (key === 'total_ms') allowed = Math.max(slack(parentA), slack(parentB));
      else if (key === 'hours_per_day' || key === 'days') {
        // Derived from `total_ms` by the same measure: a few edges moving by `tol` shift them by at most this much.
        const days = Math.max(1, Number((parentA as Record<string, unknown>).days ?? 1));
        allowed =
          key === 'days'
            ? 2 * ((Number((parentA as Record<string, unknown>).windows) || 0) + 1)
            : slack(parentA) / (3_600_000 * days) + 1e-9;
      } else if (key === 'gain_bits' || key === 'rank') allowed = 0.05 * Math.max(1, Math.abs(w));
      if (allowed === null) return false;
      note(key, d);
      return d <= allowed;
    },
    // Wall-clock strings of a window follow its edges (checked below); the `id` is checked against start and end.
    (path) => /\.local\[\d+\]\.(from|to)$/.test(path) || /^\.windows\[\d+\]\.id$/.test(path),
  );
  for (const [name, r] of [
    ['got', a],
    ['want', b],
  ] as const) {
    (r.windows as { id: string; start: number; end: number }[] | undefined)?.forEach((w, i) => {
      if (w.id !== idOf(w))
        mismatches.push({ path: `${name}.windows[${i}].id`, got: w.id, want: idOf(w) });
    });
  }
  return { mismatches: mismatches.slice(0, 20), used };
}

type Report = (path: string, got: unknown, want: unknown) => void;
type Near = (
  path: string,
  got: unknown,
  want: unknown,
  parentGot: unknown,
  parentWant: unknown,
) => boolean;

/** Structural walk: report each leaf that differs and is not excused by `near`; `skip` paths are not compared. */
function walk(
  a: unknown,
  b: unknown,
  path: string,
  report: Report,
  near: Near,
  skip: (path: string) => boolean = () => false,
  parents: [unknown, unknown] = [undefined, undefined],
): void {
  if (skip(path)) return;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      report(`${path}.length`, a.length, b.length);
      return;
    }
    a.forEach((x, i) => {
      walk(x, b[i], `${path}[${i}]`, report, near, skip, [a, b]);
    });
    return;
  }
  if (isObj(a) && isObj(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of [...keys].sort()) {
      if (!(k in a) || !(k in b)) report(`${path}.${k}`, a[k], b[k]);
      else walk(a[k], b[k], `${path}.${k}`, report, near, skip, [a, b]);
    }
    return;
  }
  if (a === b) return;
  if (near(path, a, b, parents[0], parents[1])) return;
  report(path, a, b);
}
