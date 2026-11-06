// Filtering (SPEC §5.14) and the small counting helpers every metric shares.
import type { PlacementRole } from '../domain/enums.js';
import { epochMs } from '../time.js';
import type { CountRow, StatsFilter, StatsReading } from './types.js';

export const DEFAULT_ROLES: readonly PlacementRole[] = ['position'];

/** Code-unit order: the same in every runtime and locale. */
export const byKey = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The readings the filter keeps, each with only the placements of `include_roles`, in
 * `occurred_at` order (ties by id) so every result is deterministic.
 */
export function selectReadings(
  readings: readonly StatsReading[],
  filter: StatsFilter = {},
): StatsReading[] {
  const roles = new Set(filter.include_roles ?? DEFAULT_ROLES);
  const from = filter.date_range?.from ? epochMs(filter.date_range.from) : -Infinity;
  const to = filter.date_range?.to ? epochMs(filter.date_range.to) : Infinity;
  return readings
    .filter((r) => {
      const t = epochMs(r.occurred_at);
      return (
        t >= from &&
        t < to &&
        (filter.method === undefined || r.method === filter.method) &&
        (filter.deck === undefined || r.deck_id === filter.deck) &&
        (filter.querent === undefined || r.querent === filter.querent) &&
        (filter.tags ?? []).every((tag) => r.tags.includes(tag))
      );
    })
    .map((r) => ({ ...r, placements: r.placements.filter((p) => roles.has(p.role)) }))
    .filter((r) =>
      (filter.canonical ?? []).every((key) => r.placements.some((p) => p.canonical === key)),
    )
    .sort((a, b) => epochMs(a.occurred_at) - epochMs(b.occurred_at) || byKey(a.id, b.id));
}

/** `count / total`, 0 for an empty total. */
export const ratio = (count: number, total: number) => (total ? count / total : 0);

/** Tally keys; rows by count descending, then key. `keep` adds zero rows for keys that must show. */
export function tally(keys: Iterable<string>, keep: readonly string[] = []): CountRow[] {
  const m = new Map<string, number>(keep.map((k) => [k, 0]));
  let total = 0;
  for (const k of keys) {
    m.set(k, (m.get(k) ?? 0) + 1);
    total++;
  }
  return [...m]
    .sort(([a, x], [b, y]) => y - x || byKey(a, b))
    .map(([key, count]) => ({ key, count, share: ratio(count, total) }));
}
