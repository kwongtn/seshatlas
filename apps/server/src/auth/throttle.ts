// Login throttling (docs/IMPLEMENTATION.md §6): exponential back-off per client address and a global
// one, so a botnet spread across addresses still slows to a crawl. In memory: a restart resets it,
// which costs an attacker a restart they cannot trigger.

export interface ThrottlePolicy {
  /** Failures allowed before the back-off starts. */
  freeFailures: number;
  globalFreeFailures: number;
  baseDelayMs: number;
  maxDelayMs: number;
  /** Failures older than this are forgotten. */
  windowMs: number;
  maxTrackedKeys: number;
}

export const DEFAULT_THROTTLE: ThrottlePolicy = {
  freeFailures: 3,
  globalFreeFailures: 20,
  baseDelayMs: 1000,
  maxDelayMs: 15 * 60_000,
  windowMs: 60 * 60_000,
  maxTrackedKeys: 10_000,
};

interface Entry {
  failures: number;
  lastMs: number;
}

export class LoginThrottle {
  private readonly keys = new Map<string, Entry>();
  private global: Entry = { failures: 0, lastMs: 0 };

  constructor(private readonly policy: ThrottlePolicy = DEFAULT_THROTTLE) {}

  private delay(e: Entry | undefined, free: number, now: number): number {
    if (!e || now - e.lastMs > this.policy.windowMs || e.failures < free) return 0;
    const wait = Math.min(
      this.policy.baseDelayMs * 2 ** (e.failures - free),
      this.policy.maxDelayMs,
    );
    return Math.max(0, e.lastMs + wait - now);
  }

  /** Milliseconds the caller must wait before the next attempt (0 = go ahead). */
  retryAfterMs(key: string, now: number): number {
    return Math.max(
      this.delay(this.keys.get(key), this.policy.freeFailures, now),
      this.delay(this.global, this.policy.globalFreeFailures, now),
    );
  }

  /**
   * Waits, or counts this attempt as a failure up front (0 = go ahead). Counting before the slow
   * passphrase check means a burst of parallel requests cannot all slip past the back-off;
   * `succeed` takes the reservation back.
   */
  attempt(key: string, now: number): number {
    const wait = this.retryAfterMs(key, now);
    if (wait === 0) this.fail(key, now);
    return wait;
  }

  fail(key: string, now: number): void {
    const bump = (e: Entry | undefined): Entry =>
      !e || now - e.lastMs > this.policy.windowMs
        ? { failures: 1, lastMs: now }
        : { failures: e.failures + 1, lastMs: now };
    const next = bump(this.keys.get(key));
    this.keys.delete(key); // re-insert so Map order is least-recently-failed first
    this.keys.set(key, next);
    this.global = bump(this.global);
    while (this.keys.size > this.policy.maxTrackedKeys) {
      const oldest = this.keys.keys().next().value;
      if (oldest === undefined) break;
      this.keys.delete(oldest);
    }
  }

  succeed(key: string): void {
    this.keys.delete(key);
    this.global.failures = Math.max(0, this.global.failures - 1); // the reservation from attempt()
  }
}
