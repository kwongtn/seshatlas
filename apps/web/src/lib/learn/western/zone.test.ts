import { describe, expect, it } from 'vitest';
import { dayNumber } from '../axis-format.js';
import { civilOf, clockText, instantOf, isoUtc, offsetAt, offsetText } from './zone.js';

const berlin = { kind: 'iana', id: 'Europe/Berlin' } as const;
const kl = { kind: 'iana', id: 'Asia/Kuala_Lumpur' } as const;

describe('the civil clock of a zone and its instant', () => {
  it('reads the offset of a zone at an instant, daylight saving included', () => {
    expect(offsetAt(berlin, Date.UTC(2026, 0, 15, 12))).toBe(3600);
    expect(offsetAt(berlin, Date.UTC(2026, 6, 15, 12))).toBe(7200);
    expect(offsetAt(kl, Date.UTC(2026, 0, 15))).toBe(8 * 3600);
    expect(offsetAt({ kind: 'fixed', seconds: -19_800 }, 0)).toBe(-19_800);
  });

  it('the history of the clock: Malaysia was UTC+7:30 in 1970 (the zone data of this browser)', () => {
    expect(offsetAt(kl, Date.UTC(1970, 0, 1))).toBe(7.5 * 3600);
  });

  it('civil parts of an instant, with midnight as 00 and the years of the range', () => {
    const c = civilOf(berlin, Date.UTC(2026, 2, 1, 23, 30)); // 00:30 on the 2nd in Berlin
    expect([c.year, c.month, c.dayOfMonth, c.hour, c.minute]).toEqual([2026, 3, 2, 0, 30]);
    expect(c.day).toBe(dayNumber(2026, 3, 2));
    expect(c.minutes).toBe(30);
    expect(civilOf({ kind: 'fixed', seconds: 0 }, Date.UTC(1000, 0, 2)).year).toBe(1000);
    expect(civilOf({ kind: 'fixed', seconds: 0 }, Date.UTC(2999, 11, 30)).year).toBe(2999);
  });

  it('the same clock reading in another zone is another instant', () => {
    const day = dayNumber(2026, 3, 1);
    const a = instantOf(berlin, day, 14 * 60);
    const b = instantOf(kl, day, 14 * 60);
    expect(a.ms).toBe(Date.UTC(2026, 2, 1, 13));
    expect(b.ms).toBe(Date.UTC(2026, 2, 1, 6));
    expect(a.issue).toBeUndefined();
  });

  it('a reading the clock skipped is read after the gap, and a reading it showed twice is the earlier one', () => {
    const spring = dayNumber(2026, 3, 29); // Berlin: 02:00 became 03:00
    const gap = instantOf(berlin, spring, 2 * 60 + 30);
    expect(gap.issue).toBe('gap');
    expect(clockText(berlin, gap.ms)).toBe('2026-03-29 03:30');
    const fall = dayNumber(2026, 10, 25); // 03:00 became 02:00
    const twice = instantOf(berlin, fall, 2 * 60 + 30);
    expect(twice.issue).toBe('overlap');
    expect(twice.ms).toBe(Date.UTC(2026, 9, 25, 0, 30)); // the first 02:30, still summer time
  });

  it('a what-if offset keeps the clock reading and moves the instant by the change of offset', () => {
    const day = dayNumber(2026, 3, 1);
    const at0 = instantOf({ kind: 'fixed', seconds: 0 }, day, 600).ms;
    const at8 = instantOf({ kind: 'fixed', seconds: 8 * 3600 }, day, 600).ms;
    expect(at0 - at8).toBe(8 * 3600_000);
  });

  it('round trip: civil of the instant of a reading is the reading', () => {
    for (const rule of [berlin, kl, { kind: 'fixed', seconds: 19_800 } as const])
      for (const [y, m, d, min] of [
        [2026, 3, 1, 14 * 60 + 5],
        [1995, 7, 9, 0],
        [2100, 12, 31, 1439],
        [1400, 5, 5, 700],
      ] as const) {
        const day = dayNumber(y, m, d);
        const c = civilOf(rule, instantOf(rule, day, min).ms);
        expect([c.day, c.minutes]).toEqual([day, min]);
      }
  });

  it('writes an instant as RFC 3339 in UTC and an offset in words', () => {
    expect(isoUtc(Date.UTC(2026, 2, 1, 12))).toBe('2026-03-01T12:00:00Z');
    expect(isoUtc(Date.UTC(1000, 0, 2, 3, 4, 5, 6))).toBe('1000-01-02T03:04:05.006Z');
    expect([offsetText(0), offsetText(8 * 3600), offsetText(-19_800), offsetText(20_700)]).toEqual([
      'UTC',
      'UTC+8',
      'UTC-5:30',
      'UTC+5:45',
    ]);
  });
});
