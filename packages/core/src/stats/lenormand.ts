// Lenormand (SPEC §5.14): adjacency pair counts in grid spreads and card-in-house frequency, over
// `lenormand` readings. Cards are keyed by canonical key, else card ref.
import { isAdjacent } from '../methods/grid.js';
import { byKey } from './select.js';
import type { StatsPlacement, StatsReading } from './types.js';

export interface LenormandStats {
  /** Readings with at least one grid placement. */
  grid_readings: number;
  /** Orthogonal neighbours (left/right, above/below), unordered: `a` sorts before `b`. */
  adjacent_pairs: { a: string; b: string; count: number }[];
  houses: { key: string; house: number; count: number }[];
}

const keyOf = (p: StatsPlacement) => p.canonical ?? p.card_ref;

export function lenormandStats(readings: readonly StatsReading[]): LenormandStats {
  const pairs = new Map<string, number>();
  const houses = new Map<string, number>();
  let grid_readings = 0;
  for (const r of readings) {
    if (r.method !== 'lenormand') continue;
    const cells = r.placements.filter(
      (p) => typeof p.row === 'number' && typeof p.col === 'number',
    );
    if (cells.length) grid_readings++;
    for (let i = 0; i < cells.length; i++)
      for (let j = i + 1; j < cells.length; j++) {
        const [p, q] = [cells[i], cells[j]];
        if (!p || !q) continue;
        const [a, b] = [
          { row: p.row ?? 0, col: p.col ?? 0 },
          { row: q.row ?? 0, col: q.col ?? 0 },
        ];
        if (!isAdjacent(a, b)) continue;
        const pair = [keyOf(p), keyOf(q)].sort(byKey).join('\0');
        pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
      }
    for (const p of r.placements)
      if (typeof p.house === 'number') {
        const k = `${keyOf(p)}\0${p.house}`;
        houses.set(k, (houses.get(k) ?? 0) + 1);
      }
  }
  return {
    grid_readings,
    adjacent_pairs: [...pairs]
      .map(([k, count]) => {
        const [a = '', b = ''] = k.split('\0');
        return { a, b, count };
      })
      .sort((x, y) => y.count - x.count || byKey(x.a, y.a) || byKey(x.b, y.b)),
    houses: [...houses]
      .map(([k, count]) => {
        const [key = '', house = '0'] = k.split('\0');
        return { key, house: Number(house), count };
      })
      .sort((x, y) => y.count - x.count || byKey(x.key, y.key) || x.house - y.house),
  };
}
