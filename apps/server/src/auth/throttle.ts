// Login throttling (docs/IMPLEMENTATION.md §6): exponential back-off per client address and per account, and a global
// one for names that match no account, so a botnet spread across addresses still slows to a crawl. In memory: a restart resets it,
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

type Keys = string | readonly string[];
const asList = (keys: Keys): readonly string[] => (typeof keys === 'string' ? [keys] : keys);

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
  retryAfterMs(keys: Keys, now: number, useGlobal = true): number {
    return Math.max(
      ...asList(keys).map((k) => this.delay(this.keys.get(k), this.policy.freeFailures, now)),
      useGlobal ? this.delay(this.global, this.policy.globalFreeFailures, now) : 0,
    );
  }

  /**
   * Waits, or counts this attempt as a failure up front (0 = go ahead). Counting before the slow
   * passphrase check means a burst of parallel requests cannot all slip past the back-off;
   * `succeed` takes the reservation back.
   *
   * Login passes the address and the account (or the unknown name) as keys. `useGlobal` is false for an attempt at a known
   * account: the global counter then neither slows it nor grows, so one attacker spraying names cannot lock everybody out (T4).
   */
  attempt(keys: Keys, now: number, useGlobal = true): number {
    const wait = this.retryAfterMs(keys, now, useGlobal);
    if (wait === 0) this.fail(keys, now, useGlobal);
    return wait;
  }

  fail(keys: Keys, now: number, useGlobal = true): void {
    const bump = (e: Entry | undefined): Entry =>
      !e || now - e.lastMs > this.policy.windowMs
        ? { failures: 1, lastMs: now }
        : { failures: e.failures + 1, lastMs: now };
    for (const key of asList(keys)) {
      const next = bump(this.keys.get(key));
      this.keys.delete(key); // re-insert so Map order is least-recently-failed first
      this.keys.set(key, next);
    }
    if (useGlobal) this.global = bump(this.global);
    while (this.keys.size > this.policy.maxTrackedKeys) {
      const oldest = this.keys.keys().next().value;
      if (oldest === undefined) break;
      this.keys.delete(oldest);
    }
  }

  succeed(keys: Keys, useGlobal = true): void {
    for (const key of asList(keys)) this.keys.delete(key);
    if (useGlobal) this.global.failures = Math.max(0, this.global.failures - 1); // the reservation from attempt()
  }
}
