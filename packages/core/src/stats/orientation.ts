// Orientation distribution per deck (SPEC §5.14).
import { byKey, tally } from './select.js';
import type { CountRow, StatsReading } from './types.js';

export interface OrientationDistribution {
  deck_id: string;
  n: number;
  /** Shares sum to 1; by count descending, then key. */
  orientations: CountRow[];
}

export function orientationDistribution(
  readings: readonly StatsReading[],
): OrientationDistribution[] {
  const byDeck = new Map<string, string[]>();
  for (const r of readings)
    for (const p of r.placements) {
      const keys = byDeck.get(p.deck_id);
      if (keys) keys.push(p.orientation_key);
      else byDeck.set(p.deck_id, [p.orientation_key]);
    }
  return [...byDeck]
    .sort(([a], [b]) => byKey(a, b))
    .map(([deck_id, keys]) => ({ deck_id, n: keys.length, orientations: tally(keys) }));
}
