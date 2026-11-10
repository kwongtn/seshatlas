// A token bucket per key (the session): the limiter of the learners' routes (ADR-0094). Tokens are milliseconds of ESTIMATED
// compute, so a cheap settle request and a 64-instant 紫微 flow are not the same one request. The cost is estimated from the
// request alone (no stopwatch), so a refusal is the same on every machine and in every test. In memory, like `LoginThrottle`.

export interface BucketPolicy {
  /** The most tokens a key holds (a burst), in estimated milliseconds of compute. */
  capacity: number;
  /** Tokens added per second. */
  refillPerSec: number;
  maxKeys: number;
}

/** A burst of four seconds of compute, then 200 ms per second (a fifth of one core) sustained. */
export const DEFAULT_LEARN_BUCKET: BucketPolicy = {
  capacity: 4000,
  refillPerSec: 200,
  maxKeys: 1000,
};

export class TokenBucket {
  private readonly keys = new Map<string, { tokens: number; at: number }>();

  constructor(private readonly policy: BucketPolicy = DEFAULT_LEARN_BUCKET) {}

  /** 0 = go ahead (the cost is taken); else the milliseconds to wait. A cost above the capacity is held to it, so it can still pass once the bucket is full. */
  take(key: string, cost: number, now: number): number {
    const { capacity, refillPerSec, maxKeys } = this.policy;
    const e = this.keys.get(key);
    const tokens = e
      ? Math.min(capacity, e.tokens + (Math.max(0, now - e.at) * refillPerSec) / 1000)
      : capacity;
    const need = Math.min(cost, capacity);
    const left = tokens >= need ? tokens - need : tokens;
    this.keys.delete(key); // re-insert: Map order is least-recently-used first
    this.keys.set(key, { tokens: left, at: now });
    while (this.keys.size > maxKeys) {
      const oldest = this.keys.keys().next().value;
      if (oldest === undefined) break;
      this.keys.delete(oldest);
    }
    return tokens >= need ? 0 : Math.ceil(((need - tokens) * 1000) / refillPerSec);
  }
}
