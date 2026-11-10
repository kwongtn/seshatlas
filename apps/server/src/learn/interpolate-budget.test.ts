// The error budget of the learners' window route (M8.5 L0, ADR-0089, plan section 12): sample a window with the real Swiss
// backend at the tier steps, interpolate it with the SAME core functions the browser uses, and compare with direct
// `backend.body` / `backend.houses` calls at 500 deterministic instants (and at the middle of every segment).
// Budget: 0.001 degrees for bodies, 0.002 for the Ascendant, MC, Vertex and the cusps. A segment the curve may not
// cross (`findBreaks`) is refused, never guessed, so it is not compared; each case also bounds how much may be refused,
// so a rule that refuses everything cannot pass. Set LEARN_BUDGET_REPORT=1 to print the measured errors.
import {
  type AngleSeries,
  type BackendBody,
  type EphemerisBackend,
  FAST_STEP_HOURS,
  findBreaks,
  HOUSE_CURVE_LIMIT,
  type HouseSystem,
  houseStepMinutes,
  julianDay,
  makeAngleSeries,
  msOfJulianDay,
  SLOW_STEP_HOURS,
  sampleAngleSeries,
  setEphemerisBackend,
  westernFacts,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { bodyBreaks, houseBreaks, sampleBody, sampleHouses } from './window.js';

const BODY_BUDGET = 0.001;
const ANGLE_BUDGET = 0.002;
/** Step tiers (ADR-0089), the constants the route serves: the fast bodies every 6 hours, the planets every day; houses by latitude band. */
const FAST_H = FAST_STEP_HOURS;
const SLOW_H = SLOW_STEP_HOURS;
const houseStepMin = houseStepMinutes;

let sw: EphemerisBackend;
beforeAll(async () => {
  sw = await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] });
});
const report: string[] = [];
afterAll(() => {
  if (process.env.LEARN_BUDGET_REPORT) console.info(`\n${report.join('\n')}`);
});

const jd = (iso: string) => julianDay(Date.parse(iso));
const diff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
/** 500 instants in [j0, j0 + span): the golden-ratio sequence, a fixed arithmetic rule (no random source). */
const instants = (j0: number, span: number, n = 500) =>
  Array.from({ length: n }, (_, i) => j0 + span * (((i + 0.5) * 0.6180339887498949) % 1));

interface Tally {
  worst: number;
  compared: number;
  refused: number;
  retroMismatch: number;
}

// ---------- bodies ----------
interface BodyNode {
  t: number;
  lon: number;
  speed: number;
  mode: string;
}
function bodyWindow(body: BackendBody, j0: number, days: number, stepH: number) {
  const step = stepH / 24;
  const t = Array.from(
    { length: Math.max(2, Math.ceil(days / step - 1e-9) + 1) },
    (_, k) => j0 + k * step,
  );
  // The sampler and the break rule are the route's own (window.ts): what is proved here is what is served.
  const got = sampleBody(sw, body, t, null);
  if (!got.ok) throw new Error(`${body} unavailable: ${got.reason}`);
  const nodes: BodyNode[] = t.map((x, k) => ({
    t: x,
    lon: got.lon[k] as number,
    speed: got.speed[k] as number,
    mode: got.mode[k] as string,
  }));
  const made = makeAngleSeries({
    t,
    lon: got.lon,
    speed: got.speed,
    // A change of data mode (Swiss files to Moshier at the edge of the files) is a break.
    breaks: bodyBreaks(got.lon, got.mode),
  });
  if (!made.ok) throw new Error(made.reason);
  return { nodes, series: made.series, step, end: nodes[nodes.length - 1]?.t as number };
}
function compareBody(body: BackendBody, series: AngleSeries, xs: readonly number[]): Tally {
  const tally: Tally = { worst: 0, compared: 0, refused: 0, retroMismatch: 0 };
  for (const x of xs) {
    const got = sampleAngleSeries(series, x);
    if (!got.ok) {
      tally.refused++;
      continue;
    }
    const want = sw.body({ body, jd: x, ayanamsa: null });
    if (!want.ok) throw new Error('direct call failed');
    tally.compared++;
    tally.worst = Math.max(tally.worst, diff(got.lon, want.lon));
    if (Math.abs(want.speed) > 0.002 && got.retrograde !== want.speed < 0) tally.retroMismatch++;
  }
  return tally;
}
function bodyCase(name: string, body: BackendBody, j0: number, days: number, stepH: number) {
  const w = bodyWindow(body, j0, days, stepH);
  const all = instants(j0, days);
  const mids = w.nodes.slice(0, -1).map((n) => n.t + w.step / 2);
  const a = compareBody(body, w.series, all);
  const b = compareBody(body, w.series, mids);
  const worst = Math.max(a.worst, b.worst);
  report.push(
    `${name.padEnd(40)} ${String(stepH).padStart(3)} h  nodes ${String(w.nodes.length).padStart(5)}  worst ${worst.toExponential(2)} deg  (budget ${BODY_BUDGET})  refused ${a.refused + b.refused}/${all.length + mids.length}`,
  );
  return { ...w, a, b, worst, all };
}
/** At node instants the answer is the node itself, to the last bit. */
function expectNodesExact(nodes: readonly BodyNode[], series: AngleSeries) {
  for (const n of nodes) {
    const r = sampleAngleSeries(series, n.t);
    expect(r.ok && r.lon).toBe(n.lon);
    expect(r.ok && r.speed).toBe(n.speed);
  }
}

describe('bodies stay within 0.001 degrees at the tier steps', () => {
  it('Moon at 6 h nodes over 30 days, through a 0/360 crossing', () => {
    const c = bodyCase('Moon, 30 d, crosses 0/360', 'moon', jd('2025-03-01T00:00:00Z'), 30, FAST_H);
    expect(c.worst).toBeLessThanOrEqual(BODY_BUDGET);
    expect(c.a.refused + c.b.refused).toBe(0);
    // the window really crosses the wrap (some nodes just after 0, some just before 360)
    expect(c.nodes.some((n) => n.lon < 20) && c.nodes.some((n) => n.lon > 340)).toBe(true);
    expect(c.a.retroMismatch).toBe(0);
    expectNodesExact(c.nodes, c.series);
  });
  it('Moon near perigee (fastest), 6 h nodes', () => {
    // The Moon's speed peaks at 15.35 deg/day on 2025-12-04 (found by a scan; the nodes below show it).
    const c = bodyCase('Moon near perigee, 3 d', 'moon', jd('2025-12-03T00:00:00Z'), 3, FAST_H);
    expect(Math.max(...c.nodes.map((n) => n.speed))).toBeGreaterThan(15);
    expect(c.worst).toBeLessThanOrEqual(BODY_BUDGET);
    expectNodesExact(c.nodes, c.series);
  });
  it('Mercury through a station: the longitude is smooth, the speed changes sign, the flag follows it', () => {
    const c = bodyCase(
      'Mercury station (2025-03-15), 20 d',
      'mercury',
      jd('2025-03-05T00:00:00Z'),
      20,
      SLOW_H,
    );
    expect(c.nodes.some((n) => n.speed > 0.05) && c.nodes.some((n) => n.speed < -0.02)).toBe(true);
    expect(c.worst).toBeLessThanOrEqual(BODY_BUDGET);
    expect(c.a.retroMismatch + c.b.retroMismatch).toBe(0);
    expectNodesExact(c.nodes, c.series);
  });
  it('true node and mean node at 6 h nodes', () => {
    expect(
      bodyCase('true node, 30 d', 'true_node', jd('2025-03-01T00:00:00Z'), 30, FAST_H).worst,
    ).toBeLessThanOrEqual(BODY_BUDGET);
    expect(
      bodyCase('mean node, 30 d', 'mean_node', jd('2025-03-01T00:00:00Z'), 30, FAST_H).worst,
    ).toBeLessThanOrEqual(BODY_BUDGET);
  });
  it('True Lilith (the osculating apogee, the worst case among the fast bodies) at 6 h nodes', () => {
    const c = bodyCase('true Lilith, 30 d', 'true_lilith', jd('2025-03-01T00:00:00Z'), 30, FAST_H);
    expect(c.worst).toBeLessThanOrEqual(BODY_BUDGET);
    expectNodesExact(c.nodes, c.series);
    expect(
      bodyCase('mean Lilith, 30 d', 'mean_lilith', jd('2025-03-01T00:00:00Z'), 30, FAST_H).worst,
    ).toBeLessThanOrEqual(BODY_BUDGET);
  });
  it('the Sun through 0 Aries at 1 day nodes', () => {
    const c = bodyCase(
      'Sun 0 Aries (2025-03-20), 10 d',
      'sun',
      jd('2025-03-15T00:00:00Z'),
      10,
      SLOW_H,
    );
    expect(c.nodes.some((n) => n.lon > 355) && c.nodes.some((n) => n.lon < 5)).toBe(true);
    expect(c.worst).toBeLessThanOrEqual(BODY_BUDGET);
  });
  it('every planet at 1 day nodes over a year, including Jupiter and Uranus at a solar conjunction (light deflection)', () => {
    for (const body of [
      'mercury',
      'venus',
      'mars',
      'jupiter',
      'saturn',
      'uranus',
      'neptune',
      'pluto',
    ] as const) {
      const c = bodyCase(`${body}, 365 d`, body, jd('2025-01-01T00:00:00Z'), 365, SLOW_H);
      expect(c.worst, body).toBeLessThanOrEqual(BODY_BUDGET);
    }
  });
  it('the 1800 data-file edge: the mode change is a break, both sides stay inside the budget', () => {
    // sepl_18 / semo_18 start at JD 2378496.4998 (found by bisection): before it Swiss answers in Moshier mode.
    const j0 = jd('1799-12-30T00:00:00Z');
    const c = bodyCase('Moon across 1800-01-01, 4 d', 'moon', j0, 4, FAST_H);
    const modes = c.nodes.map((n) => n.mode);
    expect(new Set(modes)).toEqual(new Set(['moseph', 'swieph']));
    const edge = modes.findIndex((m, k) => k > 0 && m !== modes[k - 1]);
    expect(edge).toBeGreaterThan(0);
    const inside = (c.nodes[edge - 1]?.t as number) + c.step / 2;
    expect(sampleAngleSeries(c.series, inside)).toMatchObject({ ok: false, reason: 'break' });
    expect(c.worst).toBeLessThanOrEqual(BODY_BUDGET);
    // exactly one segment is refused, so only the samples inside it are
    const refused = c.all.filter((x) => !sampleAngleSeries(c.series, x).ok);
    expect(refused.length).toBeGreaterThan(0);
    for (const x of refused) {
      expect(x).toBeGreaterThan(c.nodes[edge - 1]?.t as number);
      expect(x).toBeLessThan(c.nodes[edge]?.t as number);
    }
  });
});

// ---------- houses ----------
const SERIES = ['asc', 'mc', 'vertex', ...Array.from({ length: 12 }, (_, i) => `cusp${i + 1}`)];
interface HouseNode {
  t: number;
  used: HouseSystem;
  cols: number[];
}
const houseRow = (r: Extract<ReturnType<EphemerisBackend['houses']>, { ok: true }>) => [
  r.asc,
  r.mc,
  r.vertex,
  ...r.cusps,
];
function houseWindow(
  lat: number,
  lon: number,
  j0: number,
  days: number,
  stepMin: number,
  system: HouseSystem = 'placidus',
) {
  const step = stepMin / 1440;
  const t = Array.from(
    { length: Math.max(2, Math.ceil(days / step - 1e-9) + 1) },
    (_, k) => j0 + k * step,
  );
  const got = sampleHouses(
    sw,
    t.map((x) => ({ jd: x, lat, lon })),
    system,
    null,
  );
  if (!got.ok) throw new Error(`houses unavailable: ${got.reason}`);
  const nodes: HouseNode[] = t.map((x, k) => ({
    t: x,
    used: got.used[k] as HouseSystem,
    cols: got.cols.map((col) => col[k] as number),
  }));
  const series = SERIES.map((_, c) => {
    const made = makeAngleSeries({
      t,
      lon: got.cols[c] as number[],
      breaks: houseBreaks(got.cols[c] as number[], got.used, got.mode),
    });
    if (!made.ok) throw new Error(made.reason);
    return made.series;
  });
  return { nodes, series, step };
}
function compareHouses(
  w: ReturnType<typeof houseWindow>,
  lat: number,
  lon: number,
  xs: readonly number[],
  system: HouseSystem = 'placidus',
) {
  const tally: Tally & { byColumn: number[] } = {
    worst: 0,
    compared: 0,
    refused: 0,
    retroMismatch: 0,
    byColumn: SERIES.map(() => 0),
  };
  for (const x of xs) {
    const want = sw.houses({ jd: x, lat, lon, system, ayanamsa: null });
    if (!want.ok) throw new Error('direct call failed');
    const row = houseRow(want);
    w.series.forEach((s, c) => {
      const got = sampleAngleSeries(s, x);
      if (!got.ok) {
        tally.refused++;
        return;
      }
      tally.compared++;
      const e = diff(got.lon, row[c] as number);
      tally.byColumn[c] = Math.max(tally.byColumn[c] as number, e);
      tally.worst = Math.max(tally.worst, e);
    });
  }
  return tally;
}
/** At node instants every series answers with the node itself, to the last bit. */
function expectHouseNodesExact(w: ReturnType<typeof houseWindow>) {
  for (const n of w.nodes)
    w.series.forEach((s, c) => {
      const r = sampleAngleSeries(s, n.t);
      expect(r.ok && r.lon).toBe(n.cols[c]);
    });
}
function houseCase(
  name: string,
  lat: number,
  lon: number,
  j0: number,
  days: number,
  stepMin = houseStepMin(lat),
) {
  const w = houseWindow(lat, lon, j0, days, stepMin);
  const a = compareHouses(w, lat, lon, instants(j0, days));
  const mids = w.nodes.slice(0, -1).map((n) => n.t + w.step / 2);
  const b = compareHouses(w, lat, lon, mids);
  const worst = Math.max(a.worst, b.worst);
  const total = a.compared + a.refused + b.compared + b.refused;
  const refused = (a.refused + b.refused) / total;
  const breaks = w.series.reduce((m, s) => Math.max(m, s.brk.filter(Boolean).length), 0);
  report.push(
    `${name.padEnd(40)} ${String(stepMin).padStart(3)} min nodes ${String(w.nodes.length).padStart(5)}  worst ${worst.toExponential(2)} deg  (budget ${ANGLE_BUDGET})  refused ${(100 * refused).toFixed(1)}%  most breaks in a series ${breaks}`,
  );
  return { ...w, worst, refused, breaks, a, b };
}
const D0 = jd('2025-03-01T00:00:00Z');

describe('Asc, MC, Vertex and cusps stay within 0.002 degrees at the tier steps (Catmull-Rom, breaks refused)', () => {
  it('London 51.5 N at 4 min: nothing refused', () => {
    const c = houseCase('London 51.5 N, 1 d', 51.5, -0.1, D0, 1);
    expect(c.worst).toBeLessThanOrEqual(ANGLE_BUDGET);
    expect(c.refused).toBe(0);
  });
  it('Reykjavik 64.1 N at 2 min', () => {
    const c = houseCase('Reykjavik 64.1 N, 1 d', 64.1466, -21.9426, D0, 1);
    expect(c.nodes[0]?.used).toBe('placidus');
    expectHouseNodesExact(c);
    expect(c.worst).toBeLessThanOrEqual(ANGLE_BUDGET);
    expect(c.refused).toBeLessThan(0.03);
  });
  it('Reykjavik at the plan step of 4 min is NOT enough without refusal (why the tier is finer there)', () => {
    const w = houseWindow(64.1466, -21.9426, D0, 1, 4);
    // the same window with the curvature rule switched off: the Ascendant alone misses the budget
    const lons = w.nodes.map((n) => n.cols[0] as number);
    const raw = makeAngleSeries({ t: w.nodes.map((n) => n.t), lon: lons });
    if (!raw.ok) throw new Error('series');
    let worst = 0;
    for (const x of instants(D0, 1)) {
      const got = sampleAngleSeries(raw.series, x);
      const want = sw.houses({
        jd: x,
        lat: 64.1466,
        lon: -21.9426,
        system: 'placidus',
        ayanamsa: null,
      });
      if (got.ok && want.ok) worst = Math.max(worst, diff(got.lon, want.asc));
    }
    expect(worst).toBeGreaterThan(ANGLE_BUDGET);
  });
  it('a southern-hemisphere place (Wellington 41.3 S)', () => {
    const c = houseCase('Wellington 41.3 S, 1 d', -41.29, 174.78, D0, 1);
    expect(c.worst).toBeLessThanOrEqual(ANGLE_BUDGET);
    expect(c.refused).toBe(0);
  });
  it('near the equator (Kuala Lumpur 3.1 N): the Vertex flips and is refused, the rest is not', () => {
    const c = houseCase('Kuala Lumpur 3.1 N, 1 d', 3.139, 101.687, D0, 1);
    expect(c.worst).toBeLessThanOrEqual(ANGLE_BUDGET);
    // series 2 is the Vertex: it carries the breaks; the Ascendant and the MC carry none
    expect(c.series[2]?.brk.some(Boolean)).toBe(true);
    expect(c.series[0]?.brk.some(Boolean)).toBe(false);
    expect(c.series[1]?.brk.some(Boolean)).toBe(false);
    expect(c.refused).toBeLessThan(0.1);
  });
  it('a 67 N polar-fallback window: Porphyry throughout, the Ascendant jumps, the jump is a break, the rest holds', () => {
    const c = houseCase('67 N (Porphyry), 1 d', 67, 20, D0, 1);
    expect(new Set(c.nodes.map((n) => n.used))).toEqual(new Set(['porphyry']));
    expect(c.breaks).toBeGreaterThan(0);
    expectHouseNodesExact(c);
    // the Ascendant really jumps: two neighbouring nodes more than 90 degrees apart
    const asc = c.nodes.map((n) => n.cols[0] as number);
    expect(asc.some((v, k) => k > 0 && diff(v, asc[k - 1] as number) > 90)).toBe(true);
    expect(c.worst).toBeLessThanOrEqual(ANGLE_BUDGET);
    expect(c.refused).toBeGreaterThan(0);
    expect(c.refused).toBeLessThan(0.1);
  });
  it('every system the plan lists agrees at London (the curve rule is not Placidus-specific)', () => {
    for (const system of [
      'koch',
      'whole-sign',
      'equal',
      'porphyry',
      'regiomontanus',
      'campanus',
      'topocentric',
    ] as const) {
      const w = houseWindow(51.5, -0.1, D0, 1, 4, system);
      const t = compareHouses(w, 51.5, -0.1, instants(D0, 1), system);
      // Whole Sign cusps are step functions (a jump at each sign change): those segments are refused, nothing else is wrong.
      expect(t.worst, system).toBeLessThanOrEqual(ANGLE_BUDGET);
      expect(t.compared, system).toBeGreaterThan(t.refused);
    }
  });
  it('the longitude slider needs no window of its own: a longitude change is a time shift of the same window', () => {
    // ARMC = sidereal time at Greenwich + longitude, so houses(jd, lat, lon0 + d) = houses(jd + d / 360.98564736629, lat, lon0).
    const lat = 51.5;
    const lon0 = 0;
    const w = houseWindow(lat, lon0, D0, 1.5, 4);
    let worst = 0;
    let n = 0;
    for (const x of instants(D0 + 0.1, 1)) {
      for (const d of [-60, -15, 7.3, 33.3, 120]) {
        const want = sw.houses({ jd: x, lat, lon: lon0 + d, system: 'placidus', ayanamsa: null });
        if (!want.ok) throw new Error('direct');
        const row = houseRow(want);
        w.series.forEach((s, c) => {
          const got = sampleAngleSeries(s, x + d / 360.98564736629);
          if (!got.ok) return;
          worst = Math.max(worst, diff(got.lon, row[c] as number));
          n++;
        });
      }
    }
    report.push(
      `longitude by time shift, London, d in -60..120 deg   worst ${worst.toExponential(2)} deg  compared ${n}`,
    );
    expect(n).toBeGreaterThan(5000);
    expect(worst).toBeLessThanOrEqual(ANGLE_BUDGET);
  });
});

describe('a latitude axis: the house system actually used changes at the polar circle, and that is a break', () => {
  it('Placidus becomes Porphyry between 66.4 and 66.8 degrees; no segment is interpolated across it', () => {
    const j = D0 + 0.37;
    const lats = Array.from({ length: 41 }, (_, k) => 64 + k * 0.1); // 64.0 .. 68.0 by 0.1
    const rows = lats.map((lat) => {
      const r = sw.houses({ jd: j, lat, lon: 20, system: 'placidus', ayanamsa: null });
      if (!r.ok) throw new Error('houses');
      return r;
    });
    const used = rows.map((r) => r.used);
    const edge = used.indexOf('porphyry');
    expect(edge).toBeGreaterThan(0);
    expect(lats[edge]).toBeGreaterThan(66.4);
    expect(lats[edge]).toBeLessThan(66.8);
    const cusp = rows.map((r) => r.cusps[1] as number);
    const made = makeAngleSeries({
      t: lats,
      lon: cusp,
      breaks: findBreaks(cusp, { tags: [used] }),
    });
    if (!made.ok) throw new Error(made.reason);
    const between = ((lats[edge - 1] as number) + (lats[edge] as number)) / 2;
    expect(sampleAngleSeries(made.series, between)).toMatchObject({ ok: false, reason: 'break' });
    expect(sampleAngleSeries(made.series, 64.55).ok).toBe(true);
    expect(sampleAngleSeries(made.series, 67.55).ok).toBe(true);
  });
  it('the latitude slider can be served from a window along latitude: 0.5 degree nodes, 60 S to 60 N, inside the budget', () => {
    let worst = 0;
    let refused = 0;
    let total = 0;
    for (const j of [D0 + 0.2, D0 + 0.55, D0 + 0.9]) {
      const lats = Array.from({ length: 241 }, (_, k) => -60 + k * 0.5);
      const rows = lats.map((lat) => {
        const r = sw.houses({ jd: j, lat, lon: 20, system: 'placidus', ayanamsa: null });
        if (!r.ok) throw new Error('houses');
        return houseRow(r);
      });
      const series = SERIES.map((_, c) => {
        const lons = rows.map((r) => r[c] as number);
        const made = makeAngleSeries({
          t: lats,
          lon: lons,
          breaks: findBreaks(lons, { maxCurve: HOUSE_CURVE_LIMIT }),
        });
        if (!made.ok) throw new Error(made.reason);
        return made.series;
      });
      for (const lat of instants(-60, 120, 200)) {
        const want = sw.houses({ jd: j, lat, lon: 20, system: 'placidus', ayanamsa: null });
        if (!want.ok) throw new Error('houses');
        const row = houseRow(want);
        series.forEach((s, c) => {
          total++;
          const got = sampleAngleSeries(s, lat);
          if (!got.ok) refused++;
          else worst = Math.max(worst, diff(got.lon, row[c] as number));
        });
      }
    }
    report.push(
      `latitude axis -60..60 by 0.5 deg, 3 instants            worst ${worst.toExponential(2)} deg  (budget ${ANGLE_BUDGET})  refused ${((100 * refused) / total).toFixed(2)}%`,
    );
    expect(worst).toBeLessThanOrEqual(ANGLE_BUDGET);
    expect(refused / total).toBeLessThan(0.02);
  });
});

// ---------- the whole pipeline ----------
describe('a window served as a backend feeds the western provider unchanged (no change to the M7 builders)', () => {
  it('westernFacts through a window agrees with westernFacts through Swiss at 25 instants (payload longitudes are rounded to 0.01)', () => {
    const ids: BackendBody[] = [
      'sun',
      'moon',
      'mercury',
      'venus',
      'mars',
      'jupiter',
      'saturn',
      'uranus',
      'neptune',
      'pluto',
      'true_node',
      'true_lilith',
      'chiron',
    ];
    const FAST = new Set<BackendBody>(['moon', 'true_node', 'true_lilith']);
    const j0 = jd('2025-03-01T08:00:00Z');
    const bodies = new Map(
      ids.map((id) => [
        id,
        bodyWindow(id, j0 - 2 / 24, 1.5, FAST.has(id) ? FAST_H : SLOW_H).series,
      ]),
    );
    const lat = 51.5;
    const lon = -0.1;
    const houses = houseWindow(lat, lon, j0 - 2 / 24, 1.5, 4).series;
    const windowBackend: EphemerisBackend = {
      id: 'window',
      version: '1',
      data: 'window',
      body: ({ body, jd: x }) => {
        const s = bodies.get(body);
        const r = s && sampleAngleSeries(s, x);
        return r?.ok
          ? { ok: true, lon: r.lon, lat: 0, speed: r.speed, mode: 'window' }
          : { ok: false, reason: 'out_of_range' };
      },
      houses: ({ jd: x }) => {
        const v = houses.map((s) => sampleAngleSeries(s, x));
        if (v.some((r) => !r.ok)) return { ok: false, reason: 'error' };
        const L = v.map((r) => (r.ok ? r.lon : 0));
        return {
          ok: true,
          used: 'placidus',
          asc: L[0] as number,
          mc: L[1] as number,
          vertex: L[2] as number,
          cusps: L.slice(3),
          mode: 'window',
        };
      },
      ayanamsa: () => null,
    };
    const opts = { lilith: 'true', extra_bodies: ['chiron'] } as const;
    // Every longitude of a payload with the budget that applies to it, and its sign (bodies, angles and cusps).
    const flat = (p: ReturnType<typeof westernFacts>) => {
      const n = p.natal;
      if (n?.status !== 'ok' || n.houses.status !== 'ok')
        throw new Error('no natal chart with houses');
      return [
        ...n.bodies.map((b) => ({
          name: b.body,
          lon: b.longitude,
          sign: b.sign,
          budget: BODY_BUDGET,
        })),
        ...n.angles.map((b) => ({
          name: b.body,
          lon: b.longitude,
          sign: b.sign,
          budget: ANGLE_BUDGET,
        })),
        ...n.houses.cusps.map((c) => ({
          name: `cusp${c.house}`,
          lon: c.longitude,
          sign: c.sign,
          budget: ANGLE_BUDGET,
        })),
      ];
    };
    let worst = 0;
    let checked = 0;
    let equal = 0;
    for (const x of instants(j0, 1, 25)) {
      const input = {
        occurred_at: '2025-03-01T08:00:00Z',
        tz: 'UTC',
        birth: {
          datetime: new Date(msOfJulianDay(x)).toISOString(),
          tz: 'UTC',
          time_known: 'exact' as const,
          location: { lat, lon },
        },
      };
      setEphemerisBackend(sw);
      const want = flat(westernFacts(input, opts));
      setEphemerisBackend(windowBackend);
      const gotPayload = westernFacts(input, opts);
      setEphemerisBackend(null);
      expect(gotPayload.library.name).toBe('window'); // the window really was the source
      const got = flat(gotPayload);
      expect(got.map((g) => g.name)).toEqual(want.map((w) => w.name));
      want.forEach((w, i) => {
        const g = got[i] as (typeof got)[number];
        const e = diff(w.lon, g.lon);
        worst = Math.max(worst, e);
        // The payload rounds a longitude to 0.01 degrees, so this proves the wiring; the budget itself is proved above.
        expect(e, w.name).toBeLessThanOrEqual(0.0101);
        if (e === 0) equal++;
        // the sign agrees unless the point sits within a hair of a sign edge
        if (w.sign !== g.sign)
          expect(Math.min(w.lon % 30, 30 - (w.lon % 30)), w.name).toBeLessThan(2e-3);
        checked++;
      });
    }
    report.push(
      `westernFacts via window backend, London, 25 instants   worst ${worst.toExponential(2)} deg  values compared ${checked}`,
    );
    expect(checked).toBeGreaterThan(25 * 20);
    expect(equal / checked).toBeGreaterThan(0.97); // the same rounded number almost everywhere
  });
});
