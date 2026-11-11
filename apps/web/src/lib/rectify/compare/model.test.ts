import { ascMc, CaseSettings, type TimeWindow } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { anglesAt, COMPARE_MAX, drawnAt, fixedZone, signAt, signText } from './model.js';

const HOUR = 3_600_000;
const MINUTE = 60_000;

/** A window of `len` ms from `start`, fitting one variant on a clock with the given offset. */
function windowOf(
  start: number,
  len: number,
  over: { offset_s: number; place: string | null; civil?: string; gender?: 'female' | 'male' },
): TimeWindow {
  const civil = over.civil ?? 'tz';
  const wall = (ms: number) => new Date(ms + over.offset_s * 1000).toISOString().slice(0, 19);
  return {
    id: `${start}-${start + len}`,
    start,
    end: start + len,
    variants: [{ civil, school: 'common', gender: over.gender ?? 'female', place: over.place }],
    local: [
      {
        civil,
        place: over.place,
        from: wall(start),
        to: wall(start + len),
        offset_s: over.offset_s,
      },
    ],
    supported_by: [],
  };
}

const berlin = { id: 'p1', name: 'Sampleton', lat: 49, lon: 12, tz: 'Europe/Berlin' };
const placed = CaseSettings.parse({ places: [berlin], gender: 'female' });
const bare = CaseSettings.parse({});
const t0 = Date.parse('2026-03-01T11:30:00Z');

describe('drawnAt', () => {
  it('draws a window at its middle minute, on the place zone and its clock', () => {
    const d = drawnAt(windowOf(t0, HOUR, { offset_s: 3600, place: 'p1' }), placed);
    expect(d).toMatchObject({
      ms: Date.parse('2026-03-01T12:00:00Z'),
      date: '2026-03-01',
      time: '13:00',
      tz: 'Europe/Berlin',
      place: { lat: 49, lon: 12 },
      placeName: 'Sampleton',
      gender: 'female',
      civil: 'tz',
      clock: { from: '2026-03-01 12:30', to: '2026-03-01 13:30' },
    });
  });

  it('cuts the instant to the minute of the wall clock, also on a clock with seconds', () => {
    // Asia/Shanghai in 1895 was +08:05:43: a 5-minute multiple of UTC is not a minute of that clock, and the two must still agree.
    const offset = 8 * 3600 + 5 * 60 + 43;
    const shanghai = CaseSettings.parse({
      places: [{ id: 'p1', lat: 31.2, lon: 121.5, tz: 'Asia/Shanghai' }],
    });
    const start = Date.parse('1895-06-01T00:00:00Z');
    const d = drawnAt(windowOf(start, 20 * MINUTE, { offset_s: offset, place: 'p1' }), shanghai);
    expect((d?.ms ?? 1) + offset * 1000).toSatisfy((wall: number) => wall % MINUTE === 0);
    expect(d?.time).toMatch(/^\d\d:\d\d$/);
  });

  it('an offset with seconds and no place zone has no name to send', () => {
    const w = windowOf(Date.parse('1895-06-01T00:00:00Z'), 20 * MINUTE, {
      offset_s: 8 * 3600 + 343,
      place: null,
    });
    expect(drawnAt(w, bare)).toBeNull();
  });

  it('a case with no place is drawn on the UTC+8 clock', () => {
    const d = drawnAt(
      windowOf(t0, HOUR, { offset_s: 8 * 3600, place: null, gender: 'male' }),
      bare,
    );
    expect(d).toMatchObject({ tz: 'Etc/GMT-8', place: null, gender: 'male', time: '20:00' });
  });

  it('local mean time has no zone name: nothing to draw', () => {
    const lmt = CaseSettings.parse({ places: [berlin], civil: [{ id: 'lmt', kind: 'lmt' }] });
    const w = windowOf(t0, HOUR, { offset_s: 12 * 240, place: 'p1', civil: 'lmt' });
    expect(drawnAt(w, lmt)).toBeNull();
  });

  it('takes the first variant of the window that can be drawn', () => {
    const settings = CaseSettings.parse({
      places: [berlin],
      civil: [
        { id: 'lmt', kind: 'lmt' },
        { id: 'tz', kind: 'tz_rule' },
      ],
    });
    const w = windowOf(t0, HOUR, { offset_s: 3600, place: 'p1' });
    w.variants.unshift({ civil: 'lmt', school: 'common', gender: 'female', place: 'p1' });
    w.local.unshift({
      civil: 'lmt',
      place: 'p1',
      from: w.local[0]?.from ?? '',
      to: w.local[0]?.to ?? '',
      offset_s: 2880,
    });
    expect(drawnAt(w, settings)?.civil).toBe('tz');
  });
});

describe('fixedZone', () => {
  it('names whole-hour offsets with the inverted sign of the Etc zones', () => {
    expect(fixedZone(8 * 3600)).toBe('Etc/GMT-8');
    expect(fixedZone(-5 * 3600)).toBe('Etc/GMT+5');
    expect(fixedZone(0)).toBe('Etc/UTC');
    expect(fixedZone(5.5 * 3600)).toBeNull();
    expect(fixedZone(15 * 3600)).toBeNull();
  });
});

describe('signAt', () => {
  it('reads sign, degree and minute, and carries a rounded-up minute', () => {
    expect(signAt(0)).toEqual({ sign: 'aries', deg: 0, min: 0 });
    expect(signAt(95.5)).toEqual({ sign: 'cancer', deg: 5, min: 30 });
    expect(signAt(29.9999)).toEqual({ sign: 'aries', deg: 30, min: 0 });
    expect(signAt(-10)).toEqual({ sign: 'pisces', deg: 20, min: 0 });
    expect(signText({ sign: 'leo', deg: 7, min: 5 }, 'Leo')).toBe('Leo 7°05′');
  });
});

describe('anglesAt', () => {
  it('is the kernel the search uses, as signs', () => {
    const ms = Date.parse('2026-03-01T12:00:00Z');
    const k = ascMc(ms, 49, 12);
    expect(anglesAt(ms, { lat: 49, lon: 12 })).toEqual({
      asc: signAt(k.asc as number),
      mc: signAt(k.mc),
    });
  });

  it('has no Ascendant inside the polar circle and nothing without a place', () => {
    const polar = anglesAt(Date.parse('2026-03-01T12:00:00Z'), { lat: 70, lon: 20 });
    expect(polar?.asc).toBeNull();
    expect(polar?.mc).toBeDefined();
    expect(anglesAt(0, null)).toBeNull();
  });
});

it('compares at most three windows', () => {
  expect(COMPARE_MAX).toBe(3);
});
