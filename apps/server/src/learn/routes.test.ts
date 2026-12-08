// sqlite-only: raw SQLite handle (sqliteClient)
// The learners' routes (M8.5 L1, ADR-0094) through the real app, the real Swiss backend with the bundled data files, a session
// and CSRF: what is served, what is refused, what is never stored or logged, and what a window costs the event loop.
// The expensive cases (a 紫微 flow of 64 instants takes about half a second) run once each.
import { readFileSync } from 'node:fs';
import { Writable } from 'node:stream';
import {
  baziFacts,
  type EphemerisBackend,
  julianDay,
  LearnFlow,
  makeAngleSeries,
  type ProviderOptions,
  SKY_HOUSE_SERIES,
  type SkyBodySeries,
  type SkyWindow,
  SkyWindow as SkyWindowSchema,
  sampleAngleSeries,
  setEphemerisBackend,
  westernFacts,
  ziweiAxis,
  ziweiFacts,
  ziweiFlow,
} from '@seshatlas/core';
import { count, is } from 'drizzle-orm';
import { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { TokenBucket } from '../auth/bucket.js';
import { sha256Hex } from '../auth/crypto.js';
import { chartOptionsFor } from '../context/chart-options.js';
import { chartSource } from '../context/charts.js';
import * as schema from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { learnCache } from './cache.js';

const lines: string[] = [];
let sw: EphemerisBackend;
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  sw = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
  setEphemerisBackend(sw);
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  s = await testServer({}, { log: createLogger('trace', sink) });
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});
afterEach(() => {
  setEphemerisBackend(sw);
});

const WINDOW = '/api/learn/sky-window';
const FLOW = '/api/learn/flow';
const LONDON = { lat: 51.5, lon: -0.1 };
const T0 = '2025-03-01T08:00:00+00:00';
const jd = (iso: string) => julianDay(Date.parse(iso));
const diff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const round2 = (x: number) => Math.round(x * 100) / 100;

type Body = Record<string, unknown>;
const win = (body: Body, client: TestClient = c) => client.post(WINDOW, body);
const window = async (body: Body, client: TestClient = c) =>
  SkyWindowSchema.parse(await client.ok(win(body, client)));
const problem = async (res: Promise<Response> | Response) => {
  const r = await res;
  const text = await r.text();
  return { status: r.status, headers: r.headers, body: JSON.parse(text || '{}') as Problem };
};
interface Problem {
  code?: string;
  errors?: { code: string; pointer?: string }[];
}
const codes = (p: { body: Problem }) => (p.body.errors ?? []).map((e) => e.code);

/** Rows in every table: the routes must leave them as they were. */
async function rowCounts(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const [name, t] of Object.entries(schema))
    if (is(t, SQLiteTable))
      out[name] = (await s.ctx.db.row(s.ctx.db.select({ n: count() }).from(t)))?.n ?? -1;
  return out;
}
/** Names of the tables whose rows contain `needle` as text. */
function tablesHolding(needle: string): string[] {
  const db = sqliteClient(s.ctx.db);
  const names = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  return names
    .filter(({ name }) =>
      db
        .prepare(`SELECT * FROM "${name}"`)
        .all()
        .some((row) => JSON.stringify(row).includes(needle)),
    )
    .map((t) => t.name);
}

/** Longest stretch the event loop did not get a turn while `work` ran, and the total time. */
async function loopLag<T>(work: () => Promise<T>) {
  let max = 0;
  let last = performance.now();
  let stop = false;
  const tick = () => {
    const now = performance.now();
    max = Math.max(max, now - last);
    last = now;
    if (!stop) setImmediate(tick);
  };
  setImmediate(tick);
  const t0 = performance.now();
  const result = await work();
  const ms = performance.now() - t0;
  stop = true;
  await new Promise((r) => setImmediate(r));
  return { result, max, ms };
}
const report = (line: string) => {
  if (process.env.LEARN_ROUTE_REPORT) console.info(line);
};

// ---------------------------------------------------------------------------------------------------------------- access

describe('access: session, method, CSRF, cache headers', () => {
  it('needs a session on both routes', async () => {
    const anon = s.newClient();
    await anon.get('/api/session');
    expect((await win({ from: T0, span_s: 3600, series: ['bodies'] }, anon)).status).toBe(401);
    const flow = await anon.post(FLOW, {
      chart: 'bazi',
      birth: { date: '1990-01-01', tz: 'UTC' },
      gender: 'male',
      at: [],
    });
    expect(flow.status).toBe(401);
  });

  it('is POST only, and a POST without the CSRF token is refused', async () => {
    expect((await c.get(WINDOW)).status).toBe(405);
    expect((await c.get(FLOW)).status).toBe(405);
    const res = await c.post(
      WINDOW,
      { from: T0, span_s: 3600, series: ['bodies'] },
      { noCsrf: true },
    );
    expect(res.status).toBe(403);
  });

  it('answers with no-store and the API security headers, never a cacheable response', async () => {
    const res = await win({ from: T0, span_s: 3600, series: ['bodies'] });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-type')).toMatch(/^application\/json/);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    await res.text();
    const f = await c.post(FLOW, {
      chart: 'bazi',
      birth: { date: '1990-01-01', tz: 'UTC' },
      gender: 'male',
      at: [],
    });
    expect(f.headers.get('cache-control')).toBe('no-store');
  });

  it('the service worker only touches GET, so a POST body never reaches Cache Storage', () => {
    const sw = readFileSync(
      new URL('../../../web/src/service-worker/index.ts', import.meta.url),
      'utf8',
    );
    expect(sw).toMatch(/if \(request\.method !== 'GET'\) return;/);
    // the only calls that store a response are inside the GET-only network-first and cache-first paths
    expect(sw.match(/caches\.open|cache\.put|c\.put/g)?.length).toBeLessThan(6);
  });

  it('needs no stored person and leaves no row anywhere', async () => {
    const before = await rowCounts();
    await window({ from: T0, span_s: 7200, series: ['bodies', 'houses'], place: LONDON });
    await c.ok(
      c.post(FLOW, {
        chart: 'bazi',
        birth: { date: '1987.06.05'.replaceAll('.', '-'), time: '07:43', tz: 'Asia/Tokyo' },
        gender: 'female',
        at: [T0],
      }),
    );
    expect(await rowCounts()).toEqual(before);
    expect(tablesHolding('1987-06-05')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------- consistency

describe('the window agrees with westernFacts', () => {
  const x = '2025-03-01T08:00:00+00:00';
  const input = {
    occurred_at: x,
    tz: 'UTC',
    birth: {
      datetime: x,
      tz: 'UTC',
      time_known: 'exact' as const,
      location: LONDON,
    },
  };
  const first = (b: SkyBodySeries) => b.lon[0] as number;

  async function agrees(options: Body, opts: ProviderOptions) {
    const w = await window({
      from: x,
      exact: true,
      series: ['bodies', 'houses'],
      place: LONDON,
      options,
    });
    const p = westernFacts(input, opts);
    const natal = p.natal;
    if (natal?.status !== 'ok' || natal.houses.status !== 'ok') throw new Error('no natal');
    const served = new Map<string, SkyBodySeries>();
    for (const blk of w.bodies?.blocks ?? [])
      for (const [id, ser] of Object.entries(blk.series)) served.set(id, ser);
    expect([...served.keys()].sort()).toEqual(
      [...new Set(natal.bodies.map((b) => backendId(b.body, w)))].sort(),
    );
    for (const b of natal.bodies) {
      const ser = served.get(backendId(b.body, w)) as SkyBodySeries;
      const lon = b.body === 'south_node' ? first(ser) + 180 : first(ser);
      expect(round2(((lon % 360) + 360) % 360), b.body).toBe(b.longitude);
      if (b.body !== 'south_node') expect((ser.speed[0] as number) < 0, b.body).toBe(b.retrograde);
    }
    const h = w.houses;
    if (h?.status !== 'ok') throw new Error('no houses');
    for (const a of natal.angles)
      if (a.body === 'asc' || a.body === 'mc' || a.body === 'vertex')
        expect(round2((h.series[a.body] as { lon: number[] }).lon[0] as number), a.body).toBe(
          a.longitude,
        );
    for (const cusp of natal.houses.cusps)
      expect(round2((h.series[`cusp${cusp.house}`] as { lon: number[] }).lon[0] as number)).toBe(
        cusp.longitude,
      );
    expect(h.used[0]?.system).toBe(natal.houses.used);
    return w;
  }
  const backendId = (payloadId: string, w: SkyWindow) =>
    payloadId === 'south_node'
      ? `${w.options.node}_node`
      : payloadId === 'north_node'
        ? `${w.options.node}_node`
        : payloadId === 'lilith'
          ? `${w.options.lilith}_lilith`
          : payloadId;

  it('every body, angle and cusp at one instant equals the chart for the same input (default settings)', async () => {
    const w = await agrees({}, {});
    expect(w.options).toMatchObject({ house_system: 'placidus', node: 'true', lilith: 'none' });
  });

  it('also with the options of the request: Koch, mean node, true Lilith, Chiron', async () => {
    const w = await agrees(
      { house_system: 'koch', node: 'mean', lilith: 'true', extra_bodies: ['chiron'] },
      { house_system: 'koch', node: 'mean', lilith: 'true', extra_bodies: ['chiron'] },
    );
    expect(w.options.bodies).toContain('mean_node');
    expect(w.options.bodies).toContain('true_lilith');
    expect(w.options.bodies).toContain('chiron');
  });

  it('a window node at the same instant equals the exact answer to 1e-6 degrees', async () => {
    const ex = await window({ from: x, exact: true, series: ['bodies', 'houses'], place: LONDON });
    const w = await window({ from: x, span_s: 7200, series: ['bodies', 'houses'], place: LONDON });
    for (const blk of w.bodies?.blocks ?? [])
      for (const [id, ser] of Object.entries(blk.series)) {
        const want = ex.bodies?.blocks[0]?.series[id] as SkyBodySeries;
        expect(blk.t[0]).toBe(jd(x));
        expect(diff(ser.lon[0] as number, want.lon[0] as number), id).toBeLessThanOrEqual(5e-7);
        expect(ser.speed[0] as number, id).toBeCloseTo(want.speed[0] as number, 5);
      }
    const h = w.houses;
    const hx = ex.houses;
    if (h?.status !== 'ok' || hx?.status !== 'ok') throw new Error('houses');
    for (const name of SKY_HOUSE_SERIES)
      expect(
        diff(
          (h.series[name] as { lon: number[] }).lon[0] as number,
          (hx.series[name] as { lon: number[] }).lon[0] as number,
        ),
        name,
      ).toBeLessThanOrEqual(5e-7);
  });
});

describe('the wire format keeps the error budget (rounded, unwrapped, interpolated by the core functions the browser runs)', () => {
  it('the Moon over 30 days (a 0/360 crossing) and London houses over a day, against direct calls', async () => {
    const w = await window({
      from: '2025-03-01T00:00:00+00:00',
      span_s: 30 * 86_400,
      series: ['bodies'],
    });
    const blk = w.bodies?.blocks.find((b) => b.series.moon);
    const moon = blk?.series.moon as SkyBodySeries;
    expect(blk?.t[1] as number).toBeCloseTo((blk?.t[0] as number) + 0.25, 12);
    const made = makeAngleSeries({
      t: blk?.t as number[],
      lon: moon.lon,
      speed: moon.speed,
      breaks: blk?.t.map((_, k) => moon.breaks.includes(k)) as boolean[],
    });
    if (!made.ok) throw new Error(made.reason);
    let worst = 0;
    for (let i = 0; i < 200; i++) {
      const at = (blk?.t[0] as number) + 30 * (((i + 0.5) * 0.6180339887498949) % 1);
      const got = sampleAngleSeries(made.series, at);
      const want = sw.body({ body: 'moon', jd: at, ayanamsa: null });
      if (!got.ok || !want.ok) throw new Error('sample');
      worst = Math.max(worst, diff(got.lon, want.lon));
    }
    expect(worst).toBeLessThanOrEqual(0.001);

    const day = await window({
      from: '2025-03-01T00:00:00+00:00',
      span_s: 86_400,
      series: ['houses'],
      place: LONDON,
    });
    const h = day.houses;
    if (h?.status !== 'ok') throw new Error('houses');
    worst = 0;
    for (const [c, name] of SKY_HOUSE_SERIES.entries()) {
      const ser = h.series[name] as { lon: number[]; breaks: number[] };
      const m = makeAngleSeries({
        t: h.t,
        lon: ser.lon,
        breaks: h.t.map((_, k) => ser.breaks.includes(k)),
      });
      if (!m.ok) throw new Error(m.reason);
      for (let i = 0; i < 60; i++) {
        const at = (h.t[0] as number) + (((i + 0.5) * 0.6180339887498949) % 1);
        const got = sampleAngleSeries(m.series, at);
        const want = sw.houses({
          jd: at,
          lat: LONDON.lat,
          lon: LONDON.lon,
          system: 'placidus',
          ayanamsa: null,
        });
        if (!got.ok || !want.ok) throw new Error('sample');
        worst = Math.max(
          worst,
          diff(got.lon, [want.asc, want.mc, want.vertex, ...want.cusps][c] as number),
        );
      }
    }
    expect(worst).toBeLessThanOrEqual(0.002);
  });
});

// ---------------------------------------------------------------------------------------------------------------- tiers and axes

describe('steps, axes and breaks', () => {
  it('a 26 hour live window: Moon, node at 6 h, planets at 1 day, houses every 4 minutes at London', async () => {
    const w = await window({
      from: T0,
      span_s: 26 * 3600,
      series: ['bodies', 'houses'],
      place: LONDON,
      tz: 'Europe/London',
    });
    const fast = w.bodies?.blocks.find((b) => b.series.moon);
    const slow = w.bodies?.blocks.find((b) => b.series.sun);
    expect(Object.keys(fast?.series ?? {}).sort()).toEqual(['moon', 'true_node']);
    expect(fast?.t.length).toBe(Math.ceil(26 / 6) + 1);
    expect(slow?.t.length).toBe(3);
    expect((slow?.t[1] as number) - (slow?.t[0] as number)).toBe(1);
    const h = w.houses;
    if (h?.status !== 'ok') throw new Error('houses');
    expect(h.snap).toBe(false);
    expect(h.t.length).toBe(Math.ceil((26 * 60) / 4) + 1);
    expect((h.t[1] as number) - (h.t[0] as number)).toBeCloseTo(4 / 1440, 8);
    expect(Object.keys(h.series)).toEqual([...SKY_HOUSE_SERIES]);
    expect(h.used).toEqual([{ from: 0, system: 'placidus' }]);
    expect(w.offsets).toEqual([{ from_jd: jd(T0), utc_offset_s: 0 }]);
    // longitudes and speeds are rounded to 1e-6 degrees
    for (const ser of Object.values(fast?.series ?? {}))
      for (const v of ser.lon) expect(Math.round(v * 1e6) / 1e6).toBe(v);
  });

  it('the step follows the latitude: 2 minutes at 64 N, 1 minute at 67 N (Porphyry, with breaks)', async () => {
    const reykjavik = await window({
      from: T0,
      span_s: 6 * 3600,
      series: ['houses'],
      place: { lat: 64.1466, lon: -21.9426 },
    });
    const h = reykjavik.houses;
    if (h?.status !== 'ok') throw new Error('houses');
    expect((h.t[1] as number) - (h.t[0] as number)).toBeCloseTo(2 / 1440, 8);
    expect(h.used).toEqual([{ from: 0, system: 'placidus' }]);

    const polar = await window({
      from: T0,
      span_s: 24 * 3600,
      series: ['houses'],
      place: { lat: 67, lon: 20 },
    });
    const p = polar.houses;
    if (p?.status !== 'ok') throw new Error('houses');
    expect((p.t[1] as number) - (p.t[0] as number)).toBeCloseTo(1 / 1440, 8);
    // requested Placidus, served Porphyry: tagged for every node
    expect(polar.options.house_system).toBe('placidus');
    expect(p.used).toEqual([{ from: 0, system: 'porphyry' }]);
    // the Ascendant jumps inside the polar circle: its curve is broken somewhere, the MC's is not
    expect((p.series.asc as { breaks: number[] }).breaks.length).toBeGreaterThan(0);
    expect((p.series.mc as { breaks: number[] }).breaks).toEqual([]);
  });

  it('a latitude axis: 241 nodes from 60 S to 60 N at one instant, longitude from the place', async () => {
    const w = await window({
      from: T0,
      axis: 'latitude',
      series: ['houses'],
      place: { lat: 0, lon: 20 },
    });
    const h = w.houses;
    if (h?.status !== 'ok') throw new Error('houses');
    expect(h.t[0]).toBe(-60);
    expect(h.t.at(-1)).toBe(60);
    expect(h.t.length).toBe(241);
    expect(w.bodies).toBeUndefined();
    const want = sw.houses({ jd: jd(T0), lat: 40, lon: 20, system: 'placidus', ayanamsa: null });
    if (!want.ok) throw new Error('houses');
    const k = h.t.indexOf(40);
    expect(
      diff((h.series.asc as { lon: number[] }).lon[k] as number, want.asc),
    ).toBeLessThanOrEqual(5e-7);
    expect(
      diff((h.series.cusp11 as { lon: number[] }).lon[k] as number, want.cusps[10] as number),
    ).toBeLessThanOrEqual(5e-7);
  });

  it('a date axis: whole local days at the local clock time, across a DST change, not to be interpolated', async () => {
    const w = await window({
      from: '2025-03-28T12:00:00+00:00',
      span_s: 5 * 86_400,
      axis: 'date',
      series: ['bodies', 'houses'],
      place: LONDON,
      tz: 'Europe/London',
    });
    const h = w.houses;
    if (h?.status !== 'ok') throw new Error('houses');
    expect(h.snap).toBe(true);
    expect(h.t).toEqual([
      jd('2025-03-28T12:00:00Z'),
      jd('2025-03-29T12:00:00Z'),
      jd('2025-03-30T12:00:00+01:00'),
      jd('2025-03-31T12:00:00+01:00'),
      jd('2025-04-01T12:00:00+01:00'),
      jd('2025-04-02T12:00:00+01:00'),
    ]);
    expect((h.series.asc as { breaks: number[] }).breaks).toEqual([]);
    expect(w.offsets.map((o) => o.utc_offset_s)).toEqual([0, 3600]);
    expect(w.offsets[1]?.from_jd).toBe(jd('2025-03-30T01:00:00Z'));
    expect(w.bodies?.blocks.length).toBe(2);
  });

  it('a year of bodies is served at the 12 hour fast tier; the same year with every extra body is refused, not trimmed', async () => {
    const year = await window({
      from: '2025-01-01T00:00:00+00:00',
      span_s: 365 * 86_400,
      series: ['bodies'],
    });
    const fast = year.bodies?.blocks.find((b) => b.series.moon);
    expect((fast?.t[1] as number) - (fast?.t[0] as number)).toBe(0.5);
    const big = await problem(
      win({
        from: '2025-01-01T00:00:00+00:00',
        span_s: 365 * 86_400,
        series: ['bodies'],
        options: {
          lilith: 'true',
          extra_bodies: ['chiron', 'ceres', 'pallas', 'juno', 'vesta'],
        },
      }),
    );
    expect(big.status).toBe(422);
    expect(codes(big)).toEqual(['WINDOW_TOO_LARGE']);
  });
});

// ---------------------------------------------------------------------------------------------------------------- caps and range

describe('caps and the range of years', () => {
  it('houses along time are served for at most 36 hours', async () => {
    const ok = await problem(
      win({ from: T0, span_s: 36 * 3600, series: ['houses'], place: { lat: 67, lon: 20 } }),
    );
    expect(ok.status).toBe(200);
    const no = await problem(
      win({ from: T0, span_s: 36 * 3600 + 60, series: ['houses'], place: LONDON }),
    );
    expect(no.status).toBe(422);
    expect(codes(no)).toEqual(['WINDOW_TOO_LARGE']);
    expect(no.body.errors?.[0]?.pointer).toBe('/body/span_s');
  });

  it('the largest window the caps allow is served (about 6,000 calls, under 60,000 numbers)', async () => {
    // a year of bodies with Chiron, houses once a day at 67 N
    const res = await win({
      from: '2025-01-01T00:00:00+00:00',
      span_s: 365 * 86_400,
      axis: 'date',
      series: ['bodies', 'houses'],
      place: { lat: 67, lon: 20 },
      tz: 'UTC',
      options: { extra_bodies: ['chiron'] },
    });
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text.length).toBeLessThan(1_200_000);
  });

  it('refuses years outside 1000-3000 with a typed error, and serves both limits', async () => {
    for (const from of ['0999-12-31T00:00:00+00:00', '3001-01-01T00:00:00+00:00']) {
      const p = await problem(win({ from, span_s: 3600, series: ['bodies'] }));
      expect(p.status, from).toBe(422);
      expect(codes(p)).toEqual(['DATE_OUT_OF_RANGE']);
    }
    // a window that starts inside and ends outside
    const over = await problem(
      win({ from: '3000-12-31T00:00:00+00:00', span_s: 25 * 3600, series: ['bodies'] }),
    );
    expect(codes(over)).toEqual(['DATE_OUT_OF_RANGE']);
    for (const from of ['1000-01-01T00:00:00+00:00', '3000-12-31T00:00:00+00:00']) {
      const w = await window({
        from,
        span_s: 3 * 3600,
        series: ['bodies', 'houses'],
        place: LONDON,
      });
      expect(w.bodies?.blocks.length).toBeGreaterThan(0);
      expect(w.houses?.status).toBe('ok');
    }
  });

  it('the 1800 edge of the data files: a mode change is a break, and an asteroid is unavailable with a typed reason', async () => {
    const w = await window({
      from: '1799-12-30T00:00:00+00:00',
      span_s: 4 * 86_400,
      series: ['bodies'],
      options: { extra_bodies: ['chiron'] },
    });
    const moon = w.bodies?.blocks.find((b) => b.series.moon)?.series.moon as SkyBodySeries;
    expect(moon.modes.map((m) => m.mode).sort()).toEqual(['moseph', 'swieph']);
    expect(moon.breaks.length).toBe(1);
    expect(moon.breaks[0]).toBe(moon.modes[1]?.from);
    expect(w.bodies?.unavailable).toEqual([
      { body: 'chiron', reason: expect.stringMatching(/^(needs_data_files|out_of_range)$/) },
    ]);
    expect(
      Object.keys(w.bodies?.blocks.flatMap((b) => Object.keys(b.series)) ?? {}).length,
    ).toBeGreaterThan(5);
    // the houses do not read the data files: across the same edge they keep one mode and one curve
    const edge = await window({
      from: '1799-12-31T12:00:00+00:00',
      span_s: 24 * 3600,
      series: ['houses'],
      place: LONDON,
    });
    const h = edge.houses;
    if (h?.status !== 'ok') throw new Error('houses');
    const modes = new Set(
      h.t.map((t) => {
        const r = sw.houses({
          jd: t,
          lat: LONDON.lat,
          lon: LONDON.lon,
          system: 'placidus',
          ayanamsa: null,
        });
        return r.ok ? r.mode : 'none';
      }),
    );
    expect(modes.size).toBe(1);
    expect((h.series.asc as { breaks: number[] }).breaks).toEqual([]);
    // Chiron inside the files is served
    const inside = await window({
      from: '1850-06-01T00:00:00+00:00',
      span_s: 3 * 86_400,
      series: ['bodies'],
      options: { extra_bodies: ['chiron'] },
    });
    expect(inside.bodies?.unavailable).toEqual([]);
    expect(inside.bodies?.blocks.some((b) => b.series.chiron)).toBe(true);
  });
});

describe('without the Swiss Ephemeris', () => {
  it('serves the bodies the engine knows, and says plainly what it cannot give', async () => {
    setEphemerisBackend(null);
    const w = await window({
      from: T0,
      span_s: 7200,
      series: ['bodies', 'houses'],
      place: LONDON,
    });
    expect(w.backend.id).toBe('astronomy-engine');
    expect(w.houses).toEqual({ status: 'unavailable', reason: 'unsupported' });
    expect(w.bodies?.unavailable).toEqual([{ body: 'true_node', reason: 'unsupported' }]);
    expect(w.bodies?.blocks.flatMap((b) => Object.keys(b.series))).toContain('sun');
    const sidereal = await problem(
      win({ from: T0, span_s: 7200, series: ['bodies'], options: { zodiac: 'sidereal' } }),
    );
    expect(sidereal.status).toBe(422);
    expect(codes(sidereal)).toEqual(['EPHEMERIS_UNAVAILABLE']);
  });
});

// ---------------------------------------------------------------------------------------------------------------- hostile bodies

describe('hostile requests are refused with a typed problem, never a 500', () => {
  const ok = { from: T0, span_s: 3600, series: ['bodies'] };
  const cases: [string, Body, string][] = [
    ['a number for from', { ...ok, from: 5 }, 'INVALID_TYPE'],
    ['an offsetless instant', { ...ok, from: '2025-03-01T08:00:00' }, 'INVALID_FORMAT'],
    ['an extra key', { ...ok, count: 3 }, 'UNRECOGNIZED_KEYS'],
    ['a string for the span', { ...ok, span_s: 'NaN' }, 'INVALID_TYPE'],
    ['a fractional span', { ...ok, span_s: 90.5 }, 'INVALID_TYPE'],
    ['a span below a minute', { ...ok, span_s: 59 }, 'TOO_SMALL'],
    ['a span above a year', { ...ok, span_s: 367 * 86_400 }, 'TOO_BIG'],
    ['no span', { from: T0, series: ['bodies'] }, 'SPAN_REQUIRED'],
    ['exact with a span', { ...ok, exact: true }, 'SPAN_UNEXPECTED'],
    ['no series', { ...ok, series: [] }, 'TOO_SMALL'],
    ['three series', { ...ok, series: ['bodies', 'houses', 'bodies'] }, 'TOO_BIG'],
    ['a repeated series', { ...ok, series: ['bodies', 'bodies'] }, 'SERIES_DUPLICATE'],
    ['an unknown series', { ...ok, series: ['aspects'] }, 'INVALID_VALUE'],
    ['houses without a place', { ...ok, series: ['houses'] }, 'PLACE_REQUIRED'],
    ['latitude 91', { ...ok, series: ['houses'], place: { lat: 91, lon: 0 } }, 'TOO_BIG'],
    ['longitude 181', { ...ok, series: ['houses'], place: { lat: 0, lon: 181 } }, 'TOO_BIG'],
    [
      'a latitude as a string',
      { ...ok, series: ['houses'], place: { lat: 'NaN', lon: 0 } },
      'INVALID_TYPE',
    ],
    [
      'a latitude axis with bodies',
      { from: T0, axis: 'latitude', series: ['bodies'], place: { lat: 0, lon: 0 } },
      'SERIES_UNSUPPORTED',
    ],
    ['an unknown zone', { ...ok, tz: 'Mars/Olympus' }, 'TZ_UNKNOWN'],
    [
      'a house system that is not one',
      { ...ok, options: { house_system: 'whole-lot' } },
      'INVALID_VALUE',
    ],
    ['an option that is not one', { ...ok, options: { orbs: { sun: 3 } } }, 'UNRECOGNIZED_KEYS'],
    [
      'seventeen extra bodies',
      { ...ok, options: { extra_bodies: Array.from({ length: 17 }, () => 'chiron') } },
      'TOO_BIG',
    ],
    [
      'a body id with a path in it',
      { ...ok, options: { extra_bodies: ['../etc'] } },
      'INVALID_FORMAT',
    ],
  ];
  it.each(cases)('%s', async (_name, body, code) => {
    const p = await problem(win(body));
    expect(p.status).toBe(422);
    expect(p.body.code).toBe('VALIDATION_FAILED');
    expect(codes(p)).toContain(code);
  });

  it('a body id that is not in the pack, and a malformed or oversized body', async () => {
    const p = await problem(win({ ...ok, options: { extra_bodies: ['pholus'] } }));
    expect(p.status).toBe(422);
    expect(codes(p)).toEqual(['OPTION_INVALID']);
    const json = { 'content-type': 'application/json' };
    expect((await c.request('POST', WINDOW, { body: '{"from":', headers: json })).status).toBe(400);
    expect(
      (await c.request('POST', WINDOW, { body: '{"span_s": NaN}', headers: json })).status,
    ).toBe(400);
    expect(
      (
        await c.request('POST', WINDOW, {
          body: `${'['.repeat(4000)}${']'.repeat(4000)}`,
          headers: json,
        })
      ).status,
    ).toBeLessThan(500);
    const huge = await c.request('POST', WINDOW, {
      body: JSON.stringify({ ...ok, series: ['bodies'], pad: 'x'.repeat(20_000) }),
      headers: json,
    });
    expect(huge.status).toBe(413);
    const hugeFlow = await c.request('POST', FLOW, {
      body: JSON.stringify({ at: Array.from({ length: 2000 }, () => T0) }),
      headers: json,
    });
    expect(hugeFlow.status).toBe(413);
  });

  it('flow: 65 instants, a missing or double selector, an axis for 八字, bad births', async () => {
    const base = { chart: 'bazi', birth: { date: '1990-01-01', tz: 'UTC' }, gender: 'male' };
    const at65 = Array.from({ length: 65 }, () => T0);
    const flowProblem = async (body: Body) => problem(c.post(FLOW, body));
    expect(codes(await flowProblem({ ...base, at: at65 }))).toContain('TOO_BIG');
    expect(codes(await flowProblem({ ...base }))).toContain('AT_OR_AXIS');
    expect(codes(await flowProblem({ ...base, at: [], axis: { layer: 'decadal' } }))).toContain(
      'AT_OR_AXIS',
    );
    expect(codes(await flowProblem({ ...base, axis: { layer: 'decadal' } }))).toContain(
      'AXIS_UNSUPPORTED',
    );
    expect(codes(await flowProblem({ ...base, at: ['yesterday'] }))).toContain('INVALID_FORMAT');
    expect(
      codes(await flowProblem({ ...base, at: [], birth: { date: '1990-02-30', tz: 'UTC' } })),
    ).toContain('INVALID_FORMAT');
    expect(
      codes(
        await flowProblem({
          ...base,
          at: [],
          birth: { date: '1990-01-01', time: '25:00', tz: 'UTC' },
        }),
      ),
    ).toContain('INVALID_FORMAT');
    expect(codes(await flowProblem({ ...base, at: [], gender: 'robot' }))).toContain(
      'INVALID_VALUE',
    );
    expect(
      codes(
        await flowProblem({
          ...base,
          at: [],
          birth: { date: '1990-01-01', tz: 'UTC', name: 'Ada' },
        }),
      ),
    ).toContain('UNRECOGNIZED_KEYS');
    expect(
      codes(await flowProblem({ ...base, at: [], axis: undefined, options: { school: 'x' } })),
    ).toContain('UNRECOGNIZED_KEYS');
    expect(
      codes(
        await flowProblem({
          ...base,
          at: [],
          axis: undefined,
          chart: 'ziwei',
          birth: { date: '1990-01-01', tz: 'UTC', place: { lat: 1, lon: 'x' } },
        }),
      ),
    ).toContain('INVALID_TYPE');
  });
});

// ---------------------------------------------------------------------------------------------------------------- options

describe('options come from the person, and may be overridden only from the enumerations', () => {
  it("the person's own chart settings are in force and printed; an override changes the answer, not the settings", async () => {
    await c.ok(
      c.patch('/api/settings/charts', { western: { house_system: 'koch', lilith: 'mean' } }),
    );
    try {
      const base = await window({
        from: T0,
        span_s: 3600,
        series: ['bodies', 'houses'],
        place: LONDON,
      });
      expect(base.options).toMatchObject({ house_system: 'koch', lilith: 'mean' });
      expect(base.options.bodies).toContain('mean_lilith');
      const over = await window({
        from: T0,
        span_s: 3600,
        series: ['bodies'],
        options: {
          house_system: 'equal',
          lilith: 'none',
          node: 'mean',
          zodiac: 'sidereal',
          ayanamsa: 'lahiri',
        },
      });
      expect(over.options).toMatchObject({
        house_system: 'equal',
        lilith: 'none',
        node: 'mean',
        zodiac: 'sidereal',
        ayanamsa: 'lahiri',
      });
      expect(over.options.bodies).not.toContain('mean_lilith');
      // sidereal longitudes differ from the tropical ones by the ayanamsa (about 24 degrees)
      const trop = await window({ from: T0, span_s: 3600, series: ['bodies'] });
      const sun = (w: SkyWindow) =>
        w.bodies?.blocks.find((b) => b.series.sun)?.series.sun?.lon[0] as number;
      expect(diff(sun(trop), sun(over))).toBeGreaterThan(23);
      const stored = await c.ok<{ western: { house_system: string; lilith: string } }>(
        c.get('/api/settings/charts'),
      );
      expect(stored.western).toMatchObject({ house_system: 'koch', lilith: 'mean' });
    } finally {
      await c.ok(
        c.patch('/api/settings/charts', { western: { house_system: null, lilith: null } }),
      );
    }
  });

  it("a second user gets their own settings, never the first user's", async () => {
    const a = (await c.ok<{ western: { house_system: string } }>(c.get('/api/settings/charts')))
      .western;
    expect(a.house_system).toBe('placidus');
    // user B: a row in users, settings and sessions (the app has no second-user sign-up yet)
    const mine = await s.ctx.db.row(s.ctx.db.select().from(schema.users).limit(1));
    const doc = await s.ctx.db.row(s.ctx.db.select().from(schema.settings).limit(1));
    if (!mine || !doc) throw new Error('no first user');
    const now = new Date(s.ctx.clock()).toISOString();
    await s.ctx.db.exec(
      s.ctx.db
        .insert(schema.users)
        .values({ id: 'user-b', passphrase_hash: null, created_at: now, updated_at: now }),
    );
    await s.ctx.db.exec(
      s.ctx.db.insert(schema.settings).values({
        user_id: 'user-b',
        data: { ...doc.data, charts: { western: { house_system: 'whole-sign', lilith: 'true' } } },
        updated_at: now,
      }),
    );
    const token = 'session-token-of-user-b';
    await s.ctx.db.exec(
      s.ctx.db.insert(schema.sessions).values({
        token_hash: sha256Hex(token),
        user_id: 'user-b',
        created_ms: s.ctx.clock(),
        last_seen_ms: s.ctx.clock(),
        expires_ms: s.ctx.clock() + 3_600_000,
        user_agent: null,
        ip_coarse: null,
      }),
    );
    const b = s.newClient();
    b.cookies.set('seshatlas', token);
    await b.get('/api/session');
    const wb = await window(
      { from: T0, span_s: 3600, series: ['bodies', 'houses'], place: LONDON },
      b,
    );
    expect(wb.options).toMatchObject({ house_system: 'whole-sign', lilith: 'true' });
    const wa = await window({
      from: T0,
      span_s: 3600,
      series: ['bodies', 'houses'],
      place: LONDON,
    });
    expect(wa.options).toMatchObject({ house_system: 'placidus', lilith: 'none' });
    // and the handler asks for the session's own user
    const opts = chartOptionsFor(s.ctx, 'western-astrology', await chartSource(s.ctx, 'user-b'));
    expect(opts.house_system).toBe('whole-sign');
  });
});

// ---------------------------------------------------------------------------------------------------------------- flow

describe('flow: the items are what the providers return, through the route', () => {
  const birth = {
    date: '1990-05-17',
    time: '09:30',
    tz: 'Asia/Kuala_Lumpur',
    place: { lat: 3.139, lon: 101.6869 },
  };
  const person = {
    datetime: '1990-05-17T09:30:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    time_known: 'exact' as const,
    calendar: 'solar' as const,
    location: { lat: 3.139, lon: 101.6869 },
  };
  const owner = async () =>
    await chartSource(
      s.ctx,
      (await s.ctx.db.row(s.ctx.db.select().from(schema.users).limit(1)))?.id ?? null,
    );
  const instants = [
    '2024-02-10T20:15:00+08:00',
    '2025-03-01T00:30:00+08:00',
    '2031-11-23T23:40:00+08:00',
  ];

  it('紫微: every layer at an instant equals ziweiFacts, the head is shared, and the response is the contract', async () => {
    const res = LearnFlow.parse(
      await c.ok(c.post(FLOW, { chart: 'ziwei', birth, gender: 'female', at: instants })),
    );
    if (!('flow' in res) || res.chart !== 'ziwei') throw new Error('flow');
    const o = await owner();
    expect(res.flow.items.map((i) => i.at)).toEqual(instants);
    for (const [n, at] of instants.entries()) {
      const want = await ziweiFacts(
        { occurred_at: at, tz: o.tz, birth: person, gender: 'female' },
        { ...chartOptionsFor(s.ctx, 'ziwei', o), as_of: at },
      );
      const item = res.flow.items[n];
      const hs = want.horoscope;
      // The natal chart travels with the layers (ADR-0097): the astrolabe of the same ziweiFacts call, whatever the instant.
      expect(res.flow.natal, `natal at ${at}`).toEqual(want.astrolabe);
      for (const layer of ['decadal', 'yearly', 'monthly', 'daily', 'hourly'] as const) {
        const got = item?.[layer];
        const ref = hs?.[layer];
        if (!got || got.index === null || !ref) throw new Error(layer);
        expect(
          {
            index: got.index,
            name: got.name,
            stem: got.heavenlyStem,
            branch: got.earthlyBranch,
            palaces: got.palaceNames,
            mutagen: got.mutagen,
          },
          layer,
        ).toEqual({
          index: ref.index,
          name: ref.name,
          stem: ref.heavenlyStem,
          branch: ref.earthlyBranch,
          palaces: ref.palaceNames,
          mutagen: ref.mutagen,
        });
      }
    }
    expect(res.flow.slice_tables.roles).toHaveLength(12);
    expect(res.flow.options.as_of_tz).toBe((await owner()).tz);
  });

  it('八字: liu_nian and the 大运 equal baziFacts; a date-only birth works (noon, no hour pillar); as_of_tz reads the clock in that zone', async () => {
    const res = LearnFlow.parse(
      await c.ok(
        c.post(FLOW, {
          chart: 'bazi',
          birth,
          gender: 'female',
          at: instants,
          as_of_tz: 'America/New_York',
        }),
      ),
    );
    if (!('flow' in res) || res.chart !== 'bazi') throw new Error('flow');
    const o = await owner();
    for (const [n, at] of instants.entries()) {
      const want = baziFacts(
        { occurred_at: at, tz: o.tz, birth: person, gender: 'female' },
        { ...chartOptionsFor(s.ctx, 'bazi', o), as_of: at },
      );
      expect(res.flow.items[n]?.liu_nian).toMatchObject({
        year: want.liu_nian.year,
        ganzhi: want.liu_nian.ganzhi,
        age: want.liu_nian.age,
        da_yun_index: want.liu_nian.da_yun_index,
      });
    }
    expect(res.flow.options.as_of_tz).toBe('America/New_York');
    expect(res.flow.items[0]?.clock).toBe('2024-02-10T07:15:00');
    const dateOnly = await c.ok<{
      flow: { birth: { time_known: string }; pillars: { hour: unknown } };
    }>(
      c.post(FLOW, {
        chart: 'bazi',
        birth: { date: '1990-05-17', tz: 'Asia/Kuala_Lumpur' },
        gender: 'female',
        at: [instants[0]],
      }),
    );
    expect(dateOnly.flow.birth.time_known).toBe('none');
    expect(dateOnly.flow.pillars.hour).toBeNull();
  });

  it("the person's school and display options reach the flow (纳音 shown when the setting says so)", async () => {
    await c.ok(c.patch('/api/settings/charts', { bazi: { show_nayin: true } }));
    try {
      const res = await c.ok<{
        flow: { items: { liu_nian: { nayin?: string } }[]; pillars: { year: { nayin?: string } } };
      }>(c.post(FLOW, { chart: 'bazi', birth, gender: 'female', at: [instants[0]] }));
      expect(res.flow.pillars.year.nayin).toBeTruthy();
      expect(res.flow.items[0]?.liu_nian.nayin).toBeTruthy();
    } finally {
      await c.ok(c.patch('/api/settings/charts', { bazi: { show_nayin: null } }));
    }
  });

  it('typed refusals: 紫微 without a 时辰, no gender, a date the library cannot read', async () => {
    const noTime = await problem(
      c.post(FLOW, {
        chart: 'ziwei',
        birth: { date: '1990-05-17', tz: 'UTC' },
        gender: 'female',
        at: [],
      }),
    );
    expect(noTime.status).toBe(422);
    expect(codes(noTime)).toEqual(['BIRTH_TIME_UNKNOWN']);
    const noGender = await problem(c.post(FLOW, { chart: 'bazi', birth, at: [] }));
    expect(codes(noGender)).toEqual(['GENDER_REQUIRED']);
    const far = await problem(
      c.post(FLOW, { chart: 'bazi', birth, gender: 'male', at: ['0000-06-01T00:00:00+00:00'] }),
    );
    expect(codes(far)).toEqual(['DATE_OUT_OF_RANGE']);
  });

  it("the unit lists of 紫微 are the provider's own", async () => {
    const got = LearnFlow.parse(
      await c.ok(
        c.post(FLOW, { chart: 'ziwei', birth, gender: 'female', axis: { layer: 'decadal' } }),
      ),
    );
    if (!('axis' in got)) throw new Error('axis');
    const want = await ziweiAxis(
      { tz: (await owner()).tz, birth: person, gender: 'female' },
      { layer: 'decadal' },
      chartOptionsFor(s.ctx, 'ziwei', await owner()),
    );
    expect(got.axis).toEqual(JSON.parse(JSON.stringify(want)));
    const bad = await problem(
      c.post(FLOW, {
        chart: 'ziwei',
        birth,
        gender: 'female',
        axis: { layer: 'age', decadal: 40 },
      }),
    );
    expect(bad.status).toBe(422);
  });

  it('64 instants in 64 different years are served in turns of the event loop and equal one direct call', async () => {
    const at = Array.from(
      { length: 64 },
      (_, i) => `${1960 + i}-0${1 + (i % 9)}-1${i % 9}T1${i % 10}:30:00+08:00`,
    );
    const o = await owner();
    const { result, max, ms } = await loopLag(() =>
      c.post(FLOW, { chart: 'ziwei', birth, gender: 'female', at }),
    );
    expect(result.status).toBe(200);
    const direct = await ziweiFlow(
      { tz: o.tz, birth: person, gender: 'female' },
      at,
      chartOptionsFor(s.ctx, 'ziwei', o),
    );
    const got = (await result.json()) as { flow: unknown };
    expect(got.flow).toEqual(JSON.parse(JSON.stringify(direct)));
    report(
      `ziwei flow, 64 instants in 64 years: ${Math.round(ms)} ms, longest event-loop turn ${Math.round(max)} ms`,
    );
    expect(max).toBeLessThan(400); // one natal chart is the atom (about 40 to 80 ms); the unchunked call holds the loop for 500 ms
  }, 60_000);
});

// ---------------------------------------------------------------------------------------------------------------- determinism, cache, limiter, lag, log

describe('determinism and the cache', () => {
  const req = {
    from: '2025-06-01T03:00:00+00:00',
    span_s: 7200,
    series: ['bodies', 'houses'],
    place: LONDON,
  };

  it('the same request gives the same bytes: from the cache, from a second server, and written with another offset', async () => {
    const first = await (await win(req)).text();
    const again = await (await win(req)).text();
    expect(again).toBe(first);
    expect(await (await win({ ...req, from: '2025-06-01T04:00:00+01:00' })).text()).toBe(first);
    const other = await testServer({}, {});
    try {
      await other.client.setup();
      expect(await (await win(req, other.client)).text()).toBe(first);
    } finally {
      await other.close();
    }
  });

  it('a 紫微 flow, natal chart included, is the same bytes from the cache, and the strict response accepts it', async () => {
    const body = {
      chart: 'ziwei',
      birth: { date: '1990-05-17', time: '09:30', tz: 'Asia/Kuala_Lumpur' },
      gender: 'female',
      at: ['2024-02-10T20:15:00+08:00'],
    };
    const first = await c.post(FLOW, body);
    const text = await first.text();
    expect(LearnFlow.safeParse(JSON.parse(text)).success).toBe(true);
    expect(JSON.parse(text).flow.natal.palaces).toHaveLength(12);
    expect(await (await c.post(FLOW, body)).text()).toBe(text);
  });

  it('a repeat is answered from the LRU without asking the ephemeris again', async () => {
    let calls = 0;
    setEphemerisBackend({
      ...sw,
      body: (q) => {
        calls++;
        return sw.body(q);
      },
      houses: (q) => {
        calls++;
        return sw.houses(q);
      },
    });
    const fresh = { ...req, from: '2025-07-01T03:00:00+00:00' };
    const a = await (await win(fresh)).text();
    const asked = calls;
    expect(asked).toBeGreaterThan(30);
    const b = await (await win(fresh)).text();
    expect(calls).toBe(asked);
    expect(b).toBe(a);
    // a different backend version is a different key
    setEphemerisBackend({
      ...sw,
      version: 'other',
      body: (q) => {
        calls++;
        return sw.body(q);
      },
      houses: (q) => {
        calls++;
        return sw.houses(q);
      },
    });
    await (await win(fresh)).text();
    expect(calls).toBeGreaterThan(asked);
  });

  it('keeps at most 32 answers', async () => {
    for (let i = 0; i < 40; i++)
      await (
        await win({
          from: `2026-01-${String(1 + (i % 28)).padStart(2, '0')}T0${i % 10}:00:00+00:00`,
          span_s: 3600 + 60 * i,
          series: ['bodies'],
        })
      ).text();
    expect(learnCache(s.ctx).size).toBeLessThanOrEqual(32);
  });
});

describe('the per-session limiter', () => {
  afterEach(() => {
    s.ctx.learnLimit = new TokenBucket();
  });

  it('refuses with RATE_LIMITED and Retry-After once the session has used its share, and recovers as the clock moves', async () => {
    s.ctx.learnLimit = new TokenBucket({ capacity: 100, refillPerSec: 10, maxKeys: 10 });
    const year = (day: number) => ({
      from: `2025-01-${String(day).padStart(2, '0')}T00:00:00+00:00`,
      span_s: 300 * 86_400,
      series: ['bodies'],
    });
    expect((await win(year(1))).status).toBe(200); // about 70 of the 100 tokens
    const no = await problem(win(year(2)));
    expect(no.status).toBe(429);
    expect(no.body.code).toBe('RATE_LIMITED');
    expect(Number(no.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
    // a repeat is a cache hit: it costs one token, not its compute
    expect((await win(year(1))).status).toBe(200);
    s.advance(60_000);
    expect((await win(year(2))).status).toBe(200);
  });

  it('charges the 紫微 flow by its estimated compute', async () => {
    s.ctx.learnLimit = new TokenBucket({ capacity: 800, refillPerSec: 10, maxKeys: 10 });
    const birth = { date: '1990-05-17', time: '09:30', tz: 'UTC' };
    const at = Array.from({ length: 64 }, (_, i) => `${1960 + i}-06-01T00:00:00+00:00`);
    expect((await c.post(FLOW, { chart: 'ziwei', birth, gender: 'male', at })).status).toBe(200); // about 680
    const no = await problem(
      c.post(FLOW, {
        chart: 'ziwei',
        birth,
        gender: 'male',
        at: at.map((x) => x.replace('06-01', '07-01')),
      }),
    );
    expect(no.status).toBe(429);
  }, 60_000);
});

describe('the event loop', () => {
  it('the largest window the caps allow gives the loop a turn every 500 calls', async () => {
    const { result, max, ms } = await loopLag(() =>
      win({
        from: '2025-01-01T00:00:00+00:00',
        span_s: 365 * 86_400,
        axis: 'date',
        series: ['bodies', 'houses'],
        place: { lat: 67, lon: 20 },
        tz: 'UTC',
        options: { extra_bodies: ['chiron'] },
      }),
    );
    expect(result.status).toBe(200);
    const size = (await result.text()).length;
    report(
      `largest window (a year of bodies and daily houses at 67 N): ${Math.round(ms)} ms, longest event-loop turn ${Math.round(max)} ms, ${size} bytes`,
    );
    // sliced, the longest turn is a fraction of the whole (an unsliced call would hold the loop for all of it); the floor keeps a loaded machine from failing it
    expect(max).toBeLessThan(Math.max(60, ms * 0.7));
    const day = await loopLag(() =>
      win({
        from: '2025-02-01T00:00:00+00:00',
        span_s: 36 * 3600,
        series: ['bodies', 'houses'],
        place: { lat: 67, lon: 20 },
      }),
    );
    const daySize = (await day.result.text()).length;
    report(
      `36 hours of houses at 67 N (2,161 nodes) with the bodies: ${Math.round(day.ms)} ms, longest turn ${Math.round(day.max)} ms, ${daySize} bytes`,
    );
    expect(day.max).toBeLessThan(Math.max(60, day.ms * 0.7));
  });
});

describe('privacy: nothing typed is logged', () => {
  it('a window request and a flow request leave no coordinate, birth datum or place in the log', async () => {
    lines.length = 0;
    const LAT = 12.345678;
    const LON = 98.765432;
    await win({
      from: '2031-04-05T06:07:08+00:00',
      span_s: 7200,
      series: ['bodies', 'houses'],
      place: { lat: LAT, lon: LON },
    });
    await win({
      from: '2031-04-05T06:07:08+00:00',
      span_s: 7200,
      series: ['houses'],
      place: { lat: LAT, lon: LON },
      tz: 'Pacific/Chatham',
    });
    await c.ok(
      c.post(FLOW, {
        chart: 'ziwei',
        birth: {
          date: '1987-06-05',
          time: '07:43',
          tz: 'Asia/Tokyo',
          place: { lat: LAT, lon: LON },
        },
        gender: 'female',
        at: ['2030-01-02T03:04:05+09:00'],
      }),
    );
    await c.ok(
      c.post(FLOW, {
        chart: 'bazi',
        birth: {
          date: '1987-06-05',
          time: '07:43',
          tz: 'Asia/Tokyo',
          place: { lat: LAT, lon: LON },
        },
        gender: 'female',
        at: ['2030-01-02T03:04:05+09:00'],
      }),
    );
    // refusals carry the values too
    await c.post(FLOW, {
      chart: 'bazi',
      birth: { date: '1987-06-05', tz: 'Asia/Tokyo', place: { lat: LAT, lon: LON } },
      gender: 'robot',
      at: [],
    });
    await win({
      from: '2031-04-05T06:07:08+00:00',
      span_s: 9,
      series: ['houses'],
      place: { lat: LAT, lon: LON },
    });
    const log = lines.join('');
    expect(log).toContain('"path":"/api/learn/flow"');
    expect(log).toContain('"path":"/api/learn/sky-window"');
    for (const secret of [
      '12.345678',
      '98.765432',
      '1987-06-05',
      '07:43',
      '2031-04-05',
      '2030-01-02',
      'Pacific/Chatham',
      'Asia/Tokyo',
      '"lat"',
      '"birth"',
    ])
      expect(log, secret).not.toContain(secret);
    expect(tablesHolding('98.765432')).toEqual([]);
  });
});
