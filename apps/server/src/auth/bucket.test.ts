import { describe, expect, it } from 'vitest';
import { TokenBucket } from './bucket.js';

const policy = { capacity: 100, refillPerSec: 10, maxKeys: 2 };

describe('TokenBucket', () => {
  it('lets a burst through, then says how long to wait', () => {
    const b = new TokenBucket(policy);
    expect(b.take('a', 60, 0)).toBe(0);
    expect(b.take('a', 40, 0)).toBe(0);
    expect(b.take('a', 10, 0)).toBe(1000); // 10 tokens at 10 a second
    expect(b.take('a', 10, 500)).toBe(500); // half of that has passed (a refusal takes nothing)
    expect(b.take('a', 10, 1000)).toBe(0);
  });

  it('refills up to the capacity and no further', () => {
    const b = new TokenBucket(policy);
    b.take('a', 100, 0);
    expect(b.take('a', 100, 3_600_000)).toBe(0);
    expect(b.take('a', 1, 3_600_000)).toBe(100);
  });

  it('a cost above the capacity is held to it, so it can pass once the bucket is full', () => {
    const b = new TokenBucket(policy);
    expect(b.take('a', 5000, 0)).toBe(0);
    expect(b.take('a', 5000, 0)).toBe(10_000);
    expect(b.take('a', 5000, 10_000)).toBe(0);
  });

  it('keeps each key apart and forgets the least recently used one', () => {
    const b = new TokenBucket(policy);
    b.take('a', 100, 0);
    b.take('b', 100, 0);
    b.take('c', 100, 0); // evicts 'a'
    expect(b.take('a', 100, 0)).toBe(0); // 'a' starts full again (this evicts 'b')
    expect(b.take('c', 1, 0)).toBeGreaterThan(0); // 'c' is still tracked, and empty
  });

  it('a clock that goes back adds nothing', () => {
    const b = new TokenBucket(policy);
    b.take('a', 100, 10_000);
    expect(b.take('a', 10, 0)).toBe(1000);
  });
});
