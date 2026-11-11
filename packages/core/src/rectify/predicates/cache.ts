// MRE predicates/ (E7): a per-derive cache of the dear pieces that several predicate calls share (docs/handoffs/mre-E7-status.md).
// A pillar walk (about 90,000 segments for 20 years) is the same for the 60 probes of a pillar question and for the next three pillar
// questions; the Sun's two thresholds are the same for the three sun states. `derive` makes one cache, hands it to the engine and to
// the question phase, and drops it with the derive: there is no module-level state, no clock, and a cached call returns what an uncached
// call returns (tested byte for byte), so the cache only decides how much work is repeated.

/** About 110 bytes a pillar segment (10 MB for a 20-year walk); 400,000 keeps four such walks, the most this cache ever holds. */
export const KERNEL_CACHE_MAX_WEIGHT = 400_000;

export class KernelCache {
  private readonly entries = new Map<string, { value: unknown; weight: number }>();
  private held = 0;

  constructor(private readonly maxWeight: number = KERNEL_CACHE_MAX_WEIGHT) {}

  /**
   * The value for `key`, made by `make` the first time. `weigh` says how much room the value takes (a segment is 1, an interval
   * about a quarter of that); when the total passes the cap the least recently used entries go first, so a case with many
   * variants cannot grow without bound, it only loses the sharing. A value heavier than the cap is returned and not kept.
   */
  memo<T>(key: string, weigh: (value: T) => number, make: () => T): T {
    const hit = this.entries.get(key);
    if (hit) {
      this.entries.delete(key);
      this.entries.set(key, hit); // most recently used goes last
      return hit.value as T;
    }
    const value = make();
    const weight = weigh(value);
    if (weight > this.maxWeight) return value;
    this.entries.set(key, { value, weight });
    this.held += weight;
    for (const [oldest, e] of this.entries) {
      if (this.held <= this.maxWeight) break;
      this.entries.delete(oldest);
      this.held -= e.weight;
    }
    return value;
  }

  /** How many entries are held (tests only). */
  get size(): number {
    return this.entries.size;
  }
}
