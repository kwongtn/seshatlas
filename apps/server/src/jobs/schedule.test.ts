import { toOffsetTimestamp } from '@seshatlas/core';
import { describe, expect, test } from 'vitest';
import { lastMonthlySlot, lastSlot, nextSlot } from './schedule.js';

const KL = 'Asia/Kuala_Lumpur';
const at = (iso: string) => Date.parse(iso);
const show = (ms: number, tz: string) => toOffsetTimestamp(ms, tz);

describe('daily slots in the owner zone', () => {
  test('before, at and after the slot', () => {
    const slot = '03:30';
    expect(show(lastSlot(at('2026-10-31T09:48:00Z'), KL, slot), KL)).toBe(
      '2026-10-31T03:30:00+08:00',
    );
    expect(show(nextSlot(at('2026-10-31T09:48:00Z'), KL, slot), KL)).toBe(
      '2026-11-01T03:30:00+08:00',
    );
    // 01:00 KL is before today's slot: the last one was yesterday's.
    expect(show(lastSlot(at('2026-10-30T17:00:00Z'), KL, slot), KL)).toBe(
      '2026-10-30T03:30:00+08:00',
    );
    expect(show(nextSlot(at('2026-10-30T17:00:00Z'), KL, slot), KL)).toBe(
      '2026-10-31T03:30:00+08:00',
    );
    // exactly on the slot: it counts as passed
    const exact = at('2026-10-30T19:30:00Z');
    expect(lastSlot(exact, KL, slot)).toBe(exact);
    expect(nextSlot(exact, KL, slot)).toBe(exact + 24 * 3_600_000);
  });

  test('follows the zone across a DST change (America/New_York, 2026-11-01)', () => {
    const NY = 'America/New_York';
    const before = lastSlot(at('2026-11-01T12:00:00Z'), NY, '03:30');
    expect(show(before, NY)).toBe('2026-11-01T03:30:00-05:00');
    // the slot before it was in daylight time: 25 hours earlier, the same wall time
    const prev = lastSlot(before - 1, NY, '03:30');
    expect(show(prev, NY)).toBe('2026-10-31T03:30:00-04:00');
    expect(before - prev).toBe(25 * 3_600_000);
    expect(show(nextSlot(before, NY, '03:30'), NY)).toBe('2026-11-02T03:30:00-05:00');
    // 2026-03-08 spring forward: 02:30 does not exist, the slot lands after the gap
    const gap = nextSlot(at('2026-03-08T05:00:00Z'), NY, '02:30');
    expect(show(gap, NY)).toBe('2026-03-08T03:30:00-04:00');
  });
});

describe('monthly slots (retention)', () => {
  const slot = '03:30';
  test('is the slot of the first day of the month, this month once it has passed, else last month', () => {
    // mid-month: this month's 1st
    expect(show(lastMonthlySlot(at('2026-10-31T09:48:00Z'), KL, slot), KL)).toBe(
      '2026-10-01T03:30:00+08:00',
    );
    // on the 1st before the slot (01:00 KL): last month's
    expect(show(lastMonthlySlot(at('2026-10-31T17:00:00Z'), KL, slot), KL)).toBe(
      '2026-10-01T03:30:00+08:00',
    );
    expect(show(lastMonthlySlot(at('2026-10-31T19:29:00Z'), KL, slot), KL)).toBe(
      '2026-10-01T03:30:00+08:00',
    );
    // exactly on the slot: it counts as passed
    const exact = at('2026-10-31T19:30:00Z'); // 2026-11-01 03:30 KL
    expect(lastMonthlySlot(exact, KL, slot)).toBe(exact);
    expect(show(lastMonthlySlot(exact + 3 * 24 * 3_600_000, KL, slot), KL)).toBe(
      '2026-11-01T03:30:00+08:00',
    );
  });

  test('crosses the year and follows the zone across DST', () => {
    expect(show(lastMonthlySlot(at('2026-12-31T18:00:00Z'), KL, slot), KL)).toBe(
      '2026-12-01T03:30:00+08:00',
    );
    const NY = 'America/New_York';
    // 2026-11-01 03:30 New York is after the fall-back (-05:00); the 1st of October was in daylight time
    expect(show(lastMonthlySlot(at('2026-11-01T12:00:00Z'), NY, slot), NY)).toBe(
      '2026-11-01T03:30:00-05:00',
    );
    expect(show(lastMonthlySlot(at('2026-10-31T12:00:00Z'), NY, slot), NY)).toBe(
      '2026-10-01T03:30:00-04:00',
    );
  });
});
