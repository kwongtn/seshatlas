// In-memory sliding-window limiter for MCP calls per client and for the public OAuth endpoints per
// address. State dies with the process: a restart buys an abuser at most one window (documented in
// the M4 security review).

export interface Verdict {
  ok: boolean;
  retryAfterMs: number;
}

export class SlidingWindow {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly maxKeys = 10_000) {}

  /** Counts a call for `key` unless it is over `limit` within `windowMs`. */
  hit(key: string, limit: number, windowMs: number, now: number): Verdict {
    const cutoff = now - windowMs;
    const list = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (list.length >= limit) {
      this.hits.set(key, list);
      return { ok: false, retryAfterMs: Math.max(1, (list[0] ?? now) + windowMs - now) };
    }
    list.push(now);
    this.hits.delete(key); // re-insert last: the map iterates oldest first
    this.hits.set(key, list);
    if (this.hits.size > this.maxKeys) {
      const oldest = this.hits.keys().next().value;
      if (oldest !== undefined) this.hits.delete(oldest);
    }
    return { ok: true, retryAfterMs: 0 };
  }

  /** Forget a key (a deleted client). */
  drop(key: string): void {
    this.hits.delete(key);
  }
}
