import { describe, expect, it } from 'vitest';
import { cacheKey, ResponseCache } from './cache.js';

describe('ResponseCache', () => {
  it('evicts the least recently used entry first, and get counts as use', () => {
    const c = new ResponseCache(2, 1000);
    c.set('a', '1');
    c.set('b', '2');
    expect(c.get('a')).toBe('1');
    c.set('c', '3');
    expect(c.get('b')).toBeUndefined();
    expect([c.get('a'), c.get('c')]).toEqual(['1', '3']);
  });

  it('holds at most maxBytes, and never an answer above half of it', () => {
    const c = new ResponseCache(10, 100);
    c.set('big', 'x'.repeat(60));
    expect(c.get('big')).toBeUndefined();
    c.set('a', 'x'.repeat(40));
    c.set('b', 'y'.repeat(40));
    c.set('c', 'z'.repeat(40)); // 120 > 100: 'a' goes
    expect(c.get('a')).toBeUndefined();
    expect(c.size).toBe(2);
  });

  it('replacing a key does not double count it', () => {
    const c = new ResponseCache(10, 100);
    for (let i = 0; i < 20; i++) c.set('a', 'x'.repeat(40));
    c.set('b', 'y'.repeat(40));
    expect(c.get('a')).toBeDefined();
  });

  it('the key is a hash of the parts: equal parts, equal key', () => {
    expect(cacheKey([1, 'a', { x: 2 }])).toBe(cacheKey([1, 'a', { x: 2 }]));
    expect(cacheKey([1, 'a'])).not.toBe(cacheKey([1, 'b']));
    expect(cacheKey([1, 'a'])).toMatch(/^[0-9a-f]{64}$/);
  });
});
