// The ring of the 24 solar terms: the names are the 八字 sky ring's own list in its order (never a second table), 立春 is at the top, the
// current and the next are marked, and a name that is not one of the 24 draws nothing.
import { lunarFacts } from '@seshatlas/core';
import { SOLAR_TERMS } from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import { solarTermRing, TERM_RING } from './solar-terms.js';

describe('solarTermRing', () => {
  it('holds the 24 names of the 八字 list in its order, 15 degrees apart, 立春 at the top', () => {
    const ring = solarTermRing('立春', '雨水');
    expect(ring?.terms.map((k) => k.name)).toEqual([...SOLAR_TERMS]);
    expect(ring?.terms.map((k) => k.angle)).toEqual(Array.from({ length: 24 }, (_, k) => 15 * k));
    expect(ring?.terms[0]?.label).toEqual({ x: 0, y: -TERM_RING.label });
    // Clockwise: the 4th term (春分) is at 45 degrees, to the right of the top.
    expect(ring?.terms[3]?.label.x).toBeGreaterThan(0);
    expect(ring?.terms[3]?.angle).toBe(45);
  });

  it('marks the current term and the next one, and no other', () => {
    const ring = solarTermRing('冬至', '小寒');
    expect(ring?.current).toBe(21);
    expect(ring?.next).toBe(22);
    expect(ring?.terms.filter((k) => k.mark).map((k) => [k.name, k.mark])).toEqual([
      ['冬至', 'current'],
      ['小寒', 'next'],
    ]);
  });

  it('wraps from the last term to the first', () => {
    const ring = solarTermRing('大寒', '立春');
    expect([ring?.current, ring?.next]).toEqual([23, 0]);
  });

  it('draws nothing when either name is not one of the 24 (a change of the calendar library)', () => {
    expect(solarTermRing('立春', 'not a term')).toBeNull();
    expect(solarTermRing('', '雨水')).toBeNull();
    expect(solarTermRing('Lichun', 'Yushui')).toBeNull();
  });

  it('finds the current and the next term of the calendar provider, for a year of days', () => {
    // The library writes Simplified names; every one of a year of days must be found (nothing guessed).
    for (let d = 0; d < 366; d += 3) {
      const at = new Date(Date.UTC(2026, 0, 1 + d, 4)).toISOString().replace('.000Z', '+00:00');
      const p = lunarFacts({ occurred_at: at, tz: 'UTC' });
      const ring = solarTermRing(p.solar_term.current.name, p.solar_term.next.name);
      expect(ring, at).not.toBeNull();
      expect(ring?.next, at).toBe(((ring?.current ?? 0) + 1) % 24);
    }
  });
});
