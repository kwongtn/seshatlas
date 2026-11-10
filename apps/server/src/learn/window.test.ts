import { describe, expect, it } from 'vitest';
import { bodyBreaks, localDays, packBody, round6, runs, zoneOffsets } from './window.js';

const at = (iso: string) => Date.parse(iso);

describe('zoneOffsets', () => {
  it('a zone without a change is one entry', () => {
    expect(
      zoneOffsets('Asia/Kuala_Lumpur', at('2025-01-01T00:00:00Z'), at('2025-12-31T00:00:00Z')).map(
        (o) => o.utc_offset_s,
      ),
    ).toEqual([28800]);
  });

  it('finds each change of a year to the second: London twice, Lord Howe by thirty minutes, Chatham at +12:45', () => {
    const london = zoneOffsets(
      'Europe/London',
      at('2025-01-01T00:00:00Z'),
      at('2026-01-01T00:00:00Z'),
    );
    expect(london.map((o) => o.utc_offset_s)).toEqual([0, 3600, 0]);
    const jd = (iso: string) => at(iso) / 86_400_000 + 2440587.5;
    expect(london[1]?.from_jd).toBeCloseTo(jd('2025-03-30T01:00:00Z'), 9);
    expect(london[2]?.from_jd).toBeCloseTo(jd('2025-10-26T01:00:00Z'), 9);
    const howe = zoneOffsets(
      'Australia/Lord_Howe',
      at('2025-01-01T00:00:00Z'),
      at('2026-01-01T00:00:00Z'),
    );
    expect(howe.map((o) => o.utc_offset_s)).toEqual([39600, 37800, 39600]);
    expect(
      zoneOffsets('Pacific/Chatham', at('2025-06-01T00:00:00Z'), at('2025-06-02T00:00:00Z'))[0]
        ?.utc_offset_s,
    ).toBe(45900);
  });

  it('a window of an hour that crosses a change sees it', () => {
    const o = zoneOffsets(
      'America/New_York',
      at('2025-03-09T06:30:00Z'),
      at('2025-03-09T07:30:00Z'),
    );
    expect(o.map((x) => x.utc_offset_s)).toEqual([-18000, -14400]);
  });
});

describe('localDays', () => {
  it('keeps the local clock time across a DST change (a day of 23 hours)', () => {
    const days = localDays('America/New_York', at('2025-03-08T12:00:00-05:00'), 3);
    expect(days.map((d) => new Date(d).toISOString())).toEqual([
      '2025-03-08T17:00:00.000Z',
      '2025-03-09T16:00:00.000Z',
      '2025-03-10T16:00:00.000Z',
    ]);
  });

  it('a clock time the zone skips moves forward, one it repeats takes the earlier', () => {
    const gap = localDays('America/New_York', at('2025-03-08T02:30:00-05:00'), 2);
    expect(new Date(gap[1] as number).toISOString()).toBe('2025-03-09T07:30:00.000Z'); // 03:30 EDT
    const repeat = localDays('America/New_York', at('2025-10-31T01:30:00-04:00'), 2);
    expect(new Date(repeat[1] as number).toISOString()).toBe('2025-11-01T05:30:00.000Z');
    const fold = localDays('America/New_York', at('2025-11-01T01:30:00-04:00'), 2);
    expect(new Date(fold[1] as number).toISOString()).toBe('2025-11-02T05:30:00.000Z'); // the first 01:30, in EDT
  });
});

describe('packing', () => {
  it('unwraps across 0/360, rounds to 1e-6, and lists the breaks by index', () => {
    const lon = [359.9, 0.1, 0.3, 0.5];
    const speed = [0.2, 0.2, 0.2, 0.2123456789];
    const mode = ['swieph', 'swieph', 'moseph', 'moseph'];
    const p = packBody({ ok: true, lon, speed, mode }, false);
    expect(p.lon).toEqual([359.9, 360.1, 360.3, 360.5]);
    expect(p.speed[3]).toBe(0.212346);
    expect(p.breaks).toEqual([2]);
    expect(p.modes).toEqual([
      { from: 0, mode: 'swieph' },
      { from: 2, mode: 'moseph' },
    ]);
    expect(bodyBreaks(lon, mode)).toEqual([false, false, true, false]);
  });

  it('an exact instant is sent as it came', () => {
    const p = packBody(
      { ok: true, lon: [123.456789123456], speed: [-0.1234567891234], mode: ['swieph'] },
      true,
    );
    expect(p.lon).toEqual([123.456789123456]);
    expect(p.speed).toEqual([-0.1234567891234]);
  });

  it('round6 and runs', () => {
    expect(round6(1.23456749)).toBe(1.234567);
    expect(runs(['a', 'a', 'b', 'a'])).toEqual([
      { from: 0, value: 'a' },
      { from: 2, value: 'b' },
      { from: 3, value: 'a' },
    ]);
  });
});
