import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareTimestamps,
  formatInTz,
  isValidTimeZone,
  offsetMatchesTz,
  parseTimestamp,
  toOffsetTimestamp,
  tzOffsetMinutes,
  wallClock,
  zonedTimestamp,
} from './time.js';

const KL = 'Asia/Kuala_Lumpur'; // +08:00, no DST
const NY = 'America/New_York'; // DST: 2026-03-08 and 2026-11-01
const KOLKATA = 'Asia/Kolkata'; // +05:30
const ADELAIDE = 'Australia/Adelaide'; // +09:30 / +10:30 DST

describe('parseTimestamp', () => {
  it('reads the instant and the written offset', () => {
    expect(parseTimestamp('2026-10-31T17:48:00+08:00')).toEqual({
      epochMs: Date.UTC(2026, 9, 31, 9, 48),
      offsetMinutes: 480,
    });
    expect(parseTimestamp('2026-10-31T09:48:00.250Z')?.epochMs).toBe(
      Date.UTC(2026, 9, 31, 9, 48, 0, 250),
    );
    expect(parseTimestamp('2026-01-01T00:00:00-05:30')?.offsetMinutes).toBe(-330);
  });

  it.each([
    '2026-10-31T17:48:00', // no offset
    '2026-10-31T17:48+08:00', // no seconds
    '2026-02-29T00:00:00Z', // not a leap year
    '2026-10-31T24:00:00Z',
    '2026-10-31t17:48:00z',
    '2026-10-31T17:48:00+24:00',
    '2026-10-31 17:48:00Z',
  ])('rejects %s', (ts) => {
    expect(parseTimestamp(ts)).toBeUndefined();
  });

  it('compares by instant, not by text', () => {
    expect(compareTimestamps('2026-10-31T17:48:00+08:00', '2026-10-31T09:48:00Z')).toBe(0);
    expect(compareTimestamps('2026-10-31T17:48:00+08:00', '2026-10-31T09:49:00Z')).toBe(-1);
    expect(() => compareTimestamps('nope', '2026-10-31T09:49:00Z')).toThrow(RangeError);
  });
});

describe('zones and offsets', () => {
  it('validates IANA names only', () => {
    expect(isValidTimeZone(KL)).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(isValidTimeZone('+08:00')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
  });

  it('computes offsets across DST and half-hour zones', () => {
    const jan = Date.UTC(2026, 0, 15, 12);
    const jul = Date.UTC(2026, 6, 15, 12);
    expect(tzOffsetMinutes(KL, jan)).toBe(480);
    expect(tzOffsetMinutes(KL, jul)).toBe(480);
    expect(tzOffsetMinutes(NY, jan)).toBe(-300);
    expect(tzOffsetMinutes(NY, jul)).toBe(-240);
    expect(tzOffsetMinutes(KOLKATA, jan)).toBe(330);
    expect(tzOffsetMinutes(ADELAIDE, jan)).toBe(630);
    expect(tzOffsetMinutes(ADELAIDE, jul)).toBe(570);
  });

  it('writes the zone offset at the instant', () => {
    const at = Date.UTC(2026, 9, 31, 9, 48);
    expect(toOffsetTimestamp(at, KL)).toBe('2026-10-31T17:48:00+08:00');
    expect(toOffsetTimestamp(at, NY)).toBe('2026-10-31T05:48:00-04:00');
    expect(toOffsetTimestamp(at, KOLKATA)).toBe('2026-10-31T15:18:00+05:30');
    expect(toOffsetTimestamp(at, 'UTC')).toBe('2026-10-31T09:48:00+00:00');
    expect(toOffsetTimestamp(at + 7, KL)).toBe('2026-10-31T17:48:00.007+08:00');
  });

  it('checks that the written offset agrees with the zone', () => {
    expect(offsetMatchesTz('2026-10-31T17:48:00+08:00', KL)).toBe(true);
    expect(offsetMatchesTz('2026-10-31T09:48:00Z', KL)).toBe(false);
    expect(offsetMatchesTz('2026-07-01T09:00:00-04:00', NY)).toBe(true);
    expect(offsetMatchesTz('2026-07-01T09:00:00-05:00', NY)).toBe(false);
    expect(offsetMatchesTz('2026-10-31T17:48:00+08:00', 'Nowhere/Land')).toBe(false);
  });
});

describe('wall clock', () => {
  it('round-trips a wall-clock time in a zone', () => {
    expect(zonedTimestamp('2026-10-31T17:48', KL)).toBe('2026-10-31T17:48:00+08:00');
    expect(zonedTimestamp('2026-01-10T08:15:30', ADELAIDE)).toBe('2026-01-10T08:15:30+10:30');
    expect(wallClock('2026-10-31T09:48:00Z', KL)).toBe('2026-10-31T17:48:00');
    expect(wallClock('2026-10-31T17:48:00+08:00', KOLKATA)).toBe('2026-10-31T15:18:00');
  });

  it('moves a time in a spring-forward gap per the disambiguation', () => {
    expect(zonedTimestamp('2026-03-08T02:30', NY)).toBe('2026-03-08T03:30:00-04:00');
    expect(zonedTimestamp('2026-03-08T02:30', NY, 'later')).toBe('2026-03-08T03:30:00-04:00');
    expect(zonedTimestamp('2026-03-08T02:30', NY, 'earlier')).toBe('2026-03-08T01:30:00-05:00');
    expect(() => zonedTimestamp('2026-03-08T02:30', NY, 'reject')).toThrow(/skipped/);
  });

  it('picks an instant in a fall-back overlap per the disambiguation', () => {
    expect(zonedTimestamp('2026-11-01T01:30', NY)).toBe('2026-11-01T01:30:00-04:00');
    expect(zonedTimestamp('2026-11-01T01:30', NY, 'later')).toBe('2026-11-01T01:30:00-05:00');
    expect(() => zonedTimestamp('2026-11-01T01:30', NY, 'reject')).toThrow(/ambiguous/);
  });

  it('rejects malformed wall times', () => {
    expect(() => zonedTimestamp('2026-02-30T10:00', KL)).toThrow(RangeError);
    expect(() => zonedTimestamp('31/10/2026 17:48', KL)).toThrow(RangeError);
    expect(() => zonedTimestamp('2026-10-31T17:48', 'Nowhere/Land')).toThrow(RangeError);
  });

  it('adds calendar days keeping the local time across DST', () => {
    expect(addDays('2026-03-01T09:00:00-05:00', 21, NY)).toBe('2026-03-22T09:00:00-04:00');
    expect(addDays('2026-10-31T17:48:00+08:00', 21, KL)).toBe('2026-11-21T17:48:00+08:00');
    expect(addDays('2026-12-25T20:00:00+05:30', 7, KOLKATA)).toBe('2027-01-01T20:00:00+05:30');
  });
});

describe('formatInTz', () => {
  it("formats in the record's zone, not the runtime's", () => {
    const ts = '2026-10-31T17:48:00+08:00';
    const opts = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;
    expect(formatInTz(ts, KL, 'en-GB', opts)).toBe('17:48');
    expect(formatInTz(ts, NY, 'en-GB', opts)).toBe('05:48');
    expect(formatInTz(ts, KOLKATA, 'en-GB', opts)).toBe('15:18');
    expect(formatInTz(ts, KL, ['zh-CN'], { dateStyle: 'long' })).toBe('2026年10月31日');
  });
});
