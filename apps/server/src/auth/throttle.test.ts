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

describe('LoginThrottle with several keys (MU.1, T4)', () => {
  it('slows an address and an account on their own, and either one stops the attempt', () => {
    const t = new LoginThrottle({ ...policy, globalFreeFailures: 1000 });
    for (let i = 0; i < 2; i++) t.fail(['ip:1', 'acct:ada'], 0, false);
    expect(t.retryAfterMs(['ip:1', 'acct:bea'], 0, false)).toBe(1000); // the address is slow
    expect(t.retryAfterMs(['ip:2', 'acct:ada'], 0, false)).toBe(1000); // so is the account, from any address
    expect(t.retryAfterMs(['ip:2', 'acct:bea'], 0, false)).toBe(0);
  });

  it('feeds the global counter only for attempts that ask for it, and a known account is never slowed by it', () => {
    const t = new LoginThrottle(policy); // 4 free failures in the global counter
    for (let i = 0; i < 4; i++) t.fail([`ip:${i}`, `name:ghost${i}`], 0, true);
    expect(t.retryAfterMs(['ip:new', 'name:ghost9'], 0, true)).toBe(1000); // an unknown name waits ...
    expect(t.retryAfterMs(['ip:new', 'acct:ada'], 0, false)).toBe(0); // ... a known account does not
    // failures of known accounts leave the global counter alone
    const u = new LoginThrottle(policy);
    for (let i = 0; i < 20; i++) u.fail([`ip:${i}`, `acct:a${i}`], 0, false);
    expect(u.retryAfterMs(['ip:new', 'name:ghost'], 0, true)).toBe(0);
  });

  it('takes a reservation back on success only where it was made', () => {
    const t = new LoginThrottle(policy);
    const keys = ['ip:1', 'acct:ada'];
    expect(t.attempt(keys, 0, false)).toBe(0);
    t.succeed(keys, false);
    expect(t.retryAfterMs(keys, 0, false)).toBe(0);
    expect(t.attempt('x', 0)).toBe(0);
    for (let i = 0; i < 3; i++) t.fail(`other${i}`, 0);
    t.succeed('x'); // takes back its one reservation in the global counter
    expect(t.retryAfterMs('fresh', 0)).toBe(0); // 3 left, below the 4 free ones
  });

  it('keeps its old single-key behaviour', () => {
    const t = new LoginThrottle(policy);
    t.fail('a', 0);
    t.fail('a', 0);
    expect(t.retryAfterMs('a', 0)).toBe(1000);
  });
});
