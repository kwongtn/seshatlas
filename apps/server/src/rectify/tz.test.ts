// MRE R2a, F6: the server's zone data (tz.ts): it is padded by `TZ_PAD_DAYS` like the browser's, records where it came from, and equals
// what `GET /api/rectify/tz-segments` serves for the padded range (one data set for both runners = parity, contracts 7.5).
import {
  buildTzSegments,
  CaseSettings,
  derive,
  effectiveRange,
  RectifyRangeError,
  TZ_PAD_DAYS,
  type TzSegmentsView,
  TzSet,
  tzSetHash,
} from '@seshatlas/core';
import { afterAll, describe, expect, it } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import { DAY, inputFor, people } from './runner.fixtures.js';
import { serverDeriveInput, serverTzSet, tzDataVersion } from './tz.js';

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const KL = { id: 'p1', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' } as const;
const settings = (over: Record<string, unknown> = {}) =>
  CaseSettings.parse({
    range: { from: '1981-12-20', to: '1982-01-10', entered_as: 'solar' },
    places: [KL],
    ...over,
  });

const servers: TestServer[] = [];
afterAll(async () => {
  while (servers.length) await servers.pop()?.close();
});

describe('serverTzSet', () => {
  it('covers the search range plus TZ_PAD_DAYS on both sides, whole days, and says it came from the server', () => {
    const s = settings({ places: [KL, { id: 'p2', lat: 31.2, lon: 121.5, tz: 'Asia/Shanghai' }] });
    const cover = effectiveRange(s, {});
    if (!cover) throw new Error('no cover');
    const from = Date.parse(isoDay(cover.start - TZ_PAD_DAYS * DAY));
    const to = Date.parse(isoDay(cover.end + TZ_PAD_DAYS * DAY)) + DAY;
    const tz = TzSet.parse(serverTzSet(s, {}));
    expect(Object.keys(tz.places)).toEqual(['p1', 'p2']);
    expect(tz.places.p1).toEqual(buildTzSegments('Asia/Kuala_Lumpur', from, to));
    expect(tz.places.p1?.[0]?.from).toBe(from);
    expect(tz.places.p1?.at(-1)?.to).toBe(to);
    expect(from).toBeLessThan(cover.start - (TZ_PAD_DAYS - 1) * DAY); // it reaches past the range the engine demands
    expect(to).toBeGreaterThan(cover.end + (TZ_PAD_DAYS - 1) * DAY);
    expect(tz.source).toMatchObject({ kind: 'server', hash: tzSetHash(tz.places) });
    expect(tz.source.data_version).toBe(tzDataVersion() ?? undefined);
  });

  it('has the 1982 Kuala Lumpur clock change in its segments (the zone data is real, not UTC+8)', () => {
    const segs = serverTzSet(settings(), {}).places.p1 ?? [];
    expect(segs.map((x) => x.offset_s)).toEqual([7 * 3600 + 1800, 8 * 3600]);
  });

  it('equals what GET /api/rectify/tz-segments serves for the padded range (a zone with changes near both edges)', async () => {
    const NY = { id: 'p3', lat: 40.7, lon: -74, tz: 'America/New_York' } as const;
    const s = settings({
      range: { from: '1990-06-01', to: '1990-06-30', entered_as: 'solar' },
      places: [KL, NY],
    });
    const cover = effectiveRange(s, {});
    if (!cover) throw new Error('no cover');
    const q = `from=${isoDay(cover.start - TZ_PAD_DAYS * DAY)}&to=${isoDay(cover.end + TZ_PAD_DAYS * DAY)}`;
    const server = await testServer();
    servers.push(server);
    await server.client.setup();
    const set = serverTzSet(s, {});
    for (const p of [KL, NY]) {
      const view = await server.client.ok<TzSegmentsView>(
        server.client.get(`/api/rectify/tz-segments?tz=${p.tz}&${q}`),
      );
      expect(set.places[p.id]).toEqual(view.segments);
    }
    expect(set.places.p3?.length).toBeGreaterThan(2); // the clock changes either side of the range are in the data
  }, 30_000);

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
