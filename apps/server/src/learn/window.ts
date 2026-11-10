// Nodes of a learners' window (M8.5 L1, ADR-0089, ADR-0094): the calls to the ephemeris backend, the break rules, and the packing
// of a series for the wire. Everything here is synchronous and pure given the backend; the route slices its loop (the event loop gets
// a turn every `LEARN_LIMITS.slice_calls` calls) and the error-budget test calls the same functions, so what is proved is what is served.
// Nothing here draws, shuffles or interprets (P1, P2).
import {
  type Ayanamsa,
  type BackendBody,
  type EphemerisBackend,
  findBreaks,
  HOUSE_CURVE_LIMIT,
  type HouseSystem,
  julianDay,
  SKY_HOUSE_SERIES,
  type SkyBodySeries,
  type SkyHouses,
  type SkyReason,
  toOffsetTimestamp,
  tzOffsetMinutes,
  unwrapAngles,
  zonedTimestamp,
} from '@seshatlas/core';

export const yieldLoop = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Longitudes for the wire: 1e-6 degrees is 5e-7 of error, 2000 times inside the budget (ADR-0089). */
export const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

/** Run-length form of a tag series: `{from, value}` at every change. */
export function runs<T>(tags: readonly T[]): { from: number; value: T }[] {
  const out: { from: number; value: T }[] = [];
  tags.forEach((v, k) => {
    if (k === 0 || v !== tags[k - 1]) out.push({ from: k, value: v });
  });
  return out;
}

const indexes = (flags: readonly boolean[]) => flags.flatMap((f, k) => (f && k > 0 ? [k] : []));

// ---------- bodies ----------

export type BodyNodes =
  | { ok: true; lon: number[]; speed: number[]; mode: string[] }
  | { ok: false; reason: SkyReason };

/** One body at each Julian day of `t`. A body the backend cannot give at ANY node is unavailable for the whole window. */
export function sampleBody(
  backend: EphemerisBackend,
  body: BackendBody,
  t: readonly number[],
  ayanamsa: Ayanamsa | null,
): BodyNodes {
  const lon: number[] = [];
  const speed: number[] = [];
  const mode: string[] = [];
  for (const jd of t) {
    const r = backend.body({ body, jd, ayanamsa });
    if (!r.ok) return { ok: false, reason: r.reason };
    lon.push(r.lon);
    speed.push(r.speed);
    mode.push(r.mode);
  }
  return { ok: true, lon, speed, mode };
}

/** Where a body's curve is not continuous: a change of the data mode (Swiss files to the built-in theory at the edge of the files). */
export const bodyBreaks = (lon: readonly number[], mode: readonly string[]): boolean[] =>
  findBreaks(lon, { tags: [mode] });

export function packBody(n: Extract<BodyNodes, { ok: true }>, exact: boolean): SkyBodySeries {
  return {
    lon: exact ? n.lon : unwrapAngles(n.lon).map(round6),
    speed: exact ? n.speed : n.speed.map(round6),
    breaks: indexes(bodyBreaks(n.lon, n.mode)),
    modes: runs(n.mode).map((r) => ({ from: r.from, mode: r.value })),
  };
}

// ---------- houses ----------

/** Where a node is asked: a Julian day at a place (the time axes move `jd`, the latitude axis moves `lat`). */
export interface HouseQuery {
  jd: number;
  lat: number;
  lon: number;
}

export type HouseNodes =
  | { ok: true; cols: number[][]; used: HouseSystem[]; mode: string[] }
  | { ok: false; reason: SkyReason };

/** Asc, MC, Vertex and the 12 cusps (`SKY_HOUSE_SERIES` order) at each query. */
export function sampleHouses(
  backend: EphemerisBackend,
  qs: readonly HouseQuery[],
  system: HouseSystem,
  ayanamsa: Ayanamsa | null,
): HouseNodes {
  const cols = SKY_HOUSE_SERIES.map((): number[] => []);
  const used: HouseSystem[] = [];
  const mode: string[] = [];
  for (const q of qs) {
    const r = backend.houses({ ...q, system, ayanamsa });
    if (!r.ok) return { ok: false, reason: r.reason };
    [r.asc, r.mc, r.vertex, ...r.cusps].forEach((v, c) => {
      cols[c]?.push(v);
    });
    used.push(r.used);
    mode.push(r.mode);
  }
  return { ok: true, cols, used, mode };
}

/**
 * Where a house series on a UNIFORM grid is not interpolated: the system actually used or the data mode changed, or the curve bends faster
 * than `HOUSE_CURVE_LIMIT` allows (an Ascendant that jumps inside the polar circle, a Vertex that flips near the equator).
 */
export const houseBreaks = (
  lon: readonly number[],
  used: readonly string[],
  mode: readonly string[],
): boolean[] => findBreaks(lon, { tags: [used, mode], maxCurve: HOUSE_CURVE_LIMIT });

/** The `houses` block. `uniform: false` (whole days of a date axis) sends no breaks: those nodes are never interpolated (`snap`). */
export function packHouses(
  t: readonly number[],
  n: Extract<HouseNodes, { ok: true }>,
  o: { exact: boolean; snap: boolean },
): Extract<SkyHouses, { status: 'ok' }> {
  const series: Record<string, { lon: number[]; breaks: number[] }> = {};
  SKY_HOUSE_SERIES.forEach((name, c) => {
    const col = n.cols[c] as number[];
    series[name] = {
      lon: o.exact ? col : unwrapAngles(col).map(round6),
      breaks: o.snap || o.exact ? [] : indexes(houseBreaks(col, n.used, n.mode)),
    };
  });
  return {
    status: 'ok',
    t: [...t],
    snap: o.snap,
    series,
    used: runs(n.used).map((r) => ({ from: r.from, system: r.value })),
  };
}

// ---------- time ----------

const DAY_MS = 86_400_000;

/**
 * The zone's UTC offset over [fromMs, toMs] as a list of changes, found by a daily scan and a bisection to the second, so the browser
 * can write local labels without a tz database. shortcut: two changes within one day are seen as one (no zone does that).
 */
export function zoneOffsets(
  tz: string,
  fromMs: number,
  toMs: number,
): { from_jd: number; utc_offset_s: number }[] {
  let last = tzOffsetMinutes(tz, fromMs);
  const out = [{ from_jd: julianDay(fromMs), utc_offset_s: last * 60 }];
  for (let a = fromMs; a < toMs; a += DAY_MS) {
    const b = Math.min(a + DAY_MS, toMs);
    const at = tzOffsetMinutes(tz, b);
    if (at === last) continue;
    let lo = a;
    let hi = b;
    while (hi - lo > 1000) {
      const mid = lo + Math.floor((hi - lo) / 2000) * 1000;
      if (tzOffsetMinutes(tz, mid) === last) lo = mid;
      else hi = mid;
    }
    out.push({ from_jd: julianDay(hi), utc_offset_s: at * 60 });
    last = at;
  }
  return out;
}

/** The instants of `count` consecutive local days at the local clock reading of `fromMs` in `tz` (a gap moves forward, a repeat takes the earlier). */
export function localDays(tz: string, fromMs: number, count: number): number[] {
  const wall = toOffsetTimestamp(fromMs, tz);
  const clock = wall.slice(10, 19);
  const day = new Date(`${wall.slice(0, 10)}T00:00:00Z`);
  const out: number[] = [];
  for (let k = 0; k < count; k++) {
    const d = new Date(day.getTime() + k * DAY_MS).toISOString().slice(0, 10);
    out.push(Date.parse(zonedTimestamp(`${d}${clock}`, tz)));
  }
  return out;
}
