import { describe, expect, it } from 'vitest';
import { LoginThrottle } from './throttle.js';

const policy = {
  freeFailures: 2,
  globalFreeFailures: 4,
  baseDelayMs: 1000,
  maxDelayMs: 8000,
  windowMs: 60_000,
  maxTrackedKeys: 3,
};

describe('LoginThrottle', () => {
  it('backs off per key, doubling, capped', () => {
    const t = new LoginThrottle(policy);
    t.fail('a', 0);
    t.fail('a', 0);
    expect(t.retryAfterMs('a', 0)).toBe(1000);
    t.fail('a', 1000);
    expect(t.retryAfterMs('a', 1000)).toBe(2000);
    for (let i = 0; i < 10; i++) t.fail('a', 2000);
    expect(t.retryAfterMs('a', 2000)).toBe(8000);
    t.succeed('a');
    expect(t.retryAfterMs('b', 2000)).toBeGreaterThan(0); // the global counter still remembers
  });

  it('slows every address once many addresses fail', () => {
    const t = new LoginThrottle(policy);
    for (const k of ['1', '2', '3', '4']) t.fail(k, 0);
    expect(t.retryAfterMs('fresh', 0)).toBe(1000);
    expect(t.retryAfterMs('fresh', 61_000)).toBe(0); // forgotten after the window
  });

  it('bounds the number of tracked addresses', () => {
    const t = new LoginThrottle({ ...policy, globalFreeFailures: 1000 });
    for (const k of ['1', '2', '3', '4', '5']) {
      t.fail(k, 0);
      t.fail(k, 0);
    }
    expect(t.retryAfterMs('1', 0)).toBe(0); // evicted
    expect(t.retryAfterMs('5', 0)).toBe(1000);
  });
});
