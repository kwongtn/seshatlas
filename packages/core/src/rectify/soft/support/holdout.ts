// MRE soft/support: the hold-out guard (brief SO5). Pure arithmetic on counts; no technique, no clock, no random source.
// The ranking of windows is by the share of tried rules that held (`held / tried`, compared by cross-multiplication, no averaging).
// A window is "at the front" when its share is the best among the windows that tried anything. The guard drops two events at a time,
// every pair in turn, and asks whether each window kept its place at the front or outside it.
import type { SoftScore } from '../../types.js';

/** Events dropped at once. */
export const HOLDOUT_DROP = 2;
/** Fewer events than this cannot be tested: after the drop fewer than two would be left to rank by. */
export const HOLDOUT_MIN_EVENTS = HOLDOUT_DROP + 2;

/** The indexes of the windows with the best share among those that tried something. Empty when none tried. */
function front(totals: readonly SoftScore[]): ReadonlySet<number> {
  let best: SoftScore | null = null;
  for (const t of totals)
    if (t.tried > 0 && (best === null || t.held * best.tried > best.held * t.tried)) best = t;
  const out = new Set<number>();
  if (best === null) return out;
  for (const [i, t] of totals.entries())
    if (t.tried > 0 && t.held * best.tried === best.held * t.tried) out.add(i);
  return out;
}

/**
 * `cells[w][e]` is the count of event `e` over window `w`. Returns, per window, `true` when its place at the front (in or out) is the
 * same after every possible drop of two events, `false` when some drop moves it, and `null` for every window when the test cannot be
 * made: fewer than two windows, fewer than `HOLDOUT_MIN_EVENTS` events, or no window tried anything.
 */
export function holdoutStable(cells: readonly (readonly SoftScore[])[]): (boolean | null)[] {
  const untested = cells.map(() => null);
  const events = cells[0]?.length ?? 0;
  if (cells.length < 2 || events < HOLDOUT_MIN_EVENTS) return untested;
  const totals = cells.map((row) =>
    row.reduce((s, x) => ({ held: s.held + x.held, tried: s.tried + x.tried }), {
      held: 0,
      tried: 0,
    }),
  );
  const full = front(totals);
  if (full.size === 0) return untested;
  const stable = cells.map(() => true);
  for (let i = 0; i < events; i++)
    for (let j = i + 1; j < events; j++) {
      const after = front(
        cells.map((row, w) => {
          const t = totals[w] as SoftScore;
          const a = row[i] as SoftScore;
          const b = row[j] as SoftScore;
          return { held: t.held - a.held - b.held, tried: t.tried - a.tried - b.tried };
        }),
      );
      for (let w = 0; w < cells.length; w++) if (after.has(w) !== full.has(w)) stable[w] = false;
    }
  return stable;
}
