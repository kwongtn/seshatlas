// MRE R2a: the server's zone data (tz.ts): it covers exactly what the engine demands, records where it came from, and agrees with the
// browser's own `buildTzSegments` on the same range (one data set for both runners = parity, contracts 7.5).
import {
  buildTzSegments,
  CaseSettings,
  derive,
  effectiveRange,
  RectifyRangeError,
  TzSet,
  tzSetHash,
} from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { DAY, inputFor, people } from './runner.fixtures.js';
import { serverDeriveInput, serverTzSet, tzDataVersion } from './tz.js';

const KL = { id: 'p1', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' } as const;
const settings = (over: Record<string, unknown> = {}) =>
  CaseSettings.parse({
    range: { from: '1981-12-20', to: '1982-01-10', entered_as: 'solar' },
    places: [KL],
    ...over,
  });

describe('serverTzSet', () => {
  it('covers the padded search range of every place and says it came from the server', () => {
    const s = settings({ places: [KL, { id: 'p2', lat: 31.2, lon: 121.5, tz: 'Asia/Shanghai' }] });
    const cover = effectiveRange(s, {});
    if (!cover) throw new Error('no cover');
    const tz = TzSet.parse(serverTzSet(s, {}));
    expect(Object.keys(tz.places)).toEqual(['p1', 'p2']);
    expect(tz.places.p1).toEqual(buildTzSegments('Asia/Kuala_Lumpur', cover.start, cover.end));
    expect(tz.places.p1?.[0]?.from).toBe(cover.start);
    expect(tz.places.p1?.at(-1)?.to).toBe(cover.end);
    expect(tz.source).toMatchObject({ kind: 'server', hash: tzSetHash(tz.places) });
    expect(tz.source.data_version).toBe(tzDataVersion() ?? undefined);
  });

  it('has the 1982 Kuala Lumpur clock change in its segments (the zone data is real, not UTC+8)', () => {
    const segs = serverTzSet(settings(), {}).places.p1 ?? [];
    expect(segs.map((x) => x.offset_s)).toEqual([7 * 3600 + 1800, 8 * 3600]);
  });

  it('gives empty places with no search range or no place', () => {
    expect(serverTzSet(settings({ range: null }), {}).places).toEqual({});
    expect(serverTzSet(settings({ places: [] }), {}).places).toEqual({});
  });

  it('refuses a range outside the span like effectiveRange', () => {
    const s = settings({ range: { from: '1850-01-01', to: '1850-02-01', entered_as: 'solar' } });
    expect(() => serverTzSet(s, {})).toThrow(RectifyRangeError);
  });

  it('the data version is at most 40 characters', () => {
    expect((tzDataVersion() ?? '').length).toBeLessThanOrEqual(40);
  });
});

describe('serverDeriveInput', () => {
  it('builds the server input and the engine accepts its zone data (no tz_coverage)', async () => {
    const input = inputFor(people(1)[0] as never, { keys: ['weekday'], padDays: 5 });
    expect(input.capabilities).toContain('ephemeris.swiss');
    const r = await derive(input);
    expect(r.windows.length).toBeGreaterThan(0);
  });

  it("uses the caller's zone data when given", () => {
    const tz = { source: { kind: 'browser' as const }, places: {} };
    const input = serverDeriveInput({
      stage: 'hard',
      settings: settings(),
      answers: {},
      pack: inputFor(people(1)[0] as never, { keys: [] }).pack,
      tz,
    });
    expect(input.tz).toBe(tz);
    expect(DAY).toBeGreaterThan(0);
  });
});
