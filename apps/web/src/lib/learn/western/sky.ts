// The sky the lab draws from: windows served by `POST /api/learn/sky-window` (ADR-0094), interpolated with the core `learn` functions
// (ADR-0089), served as an `EphemerisBackend` so that `westernFacts` assembles the payload of a frame unchanged (no change to the M7
// builders, ADR-0089 row A4). Pure: no network, no clock, no DOM. The numbers are the server's; this only reads them between nodes.
import {
  type AngleSeries,
  type EphemerisBackend,
  type HouseSystem,
  julianDay,
  makeAngleSeries,
  type ProviderInput,
  type ProviderOptions,
  SKY_HOUSE_SERIES,
  type SkyWindow,
  type SkyWindowRequest,
  sampleAngleSeries,
  setEphemerisBackend,
  type UnavailableReason,
  type WesternPayload,
  westernFacts,
} from '@seshatlas/core';
import { isoUtc } from './zone.js';

/** Degrees the sidereal time advances per day: a change of longitude is a time shift of the houses (ADR-0094). */
export const SIDEREAL_DEG_PER_DAY = 360.98564736629;
/** A date axis holds the angles at whole local days; a sample this close (seconds) to such a node is that node. */
const SNAP_TOLERANCE_S = 30;

/** Why a sample was refused: not between two nodes of any window, or inside a segment that must not be crossed. */
export type Miss = 'out_of_window' | 'break';

export type BodySample =
  | { ok: true; lon: number; speed: number }
  | { ok: false; miss?: Miss; reason?: UnavailableReason };

export interface HouseValues {
  used: HouseSystem;
  asc: number;
  mc: number;
  vertex: number;
  cusps: number[];
}
export type HousesSample =
  | ({ ok: true } & HouseValues)
  | { ok: false; miss?: Miss; reason?: UnavailableReason };

type Failed = { ok: false; miss?: Miss; reason?: UnavailableReason };
const missed: Failed = { ok: false, miss: 'out_of_window' };

/** The segment [t[k], t[k+1]] holding x, and the node nearest to it (t increases). */
function locate(t: readonly number[], x: number): { k: number; nearest: number } {
  let lo = 0;
  let hi = t.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((t[mid] as number) <= x) lo = mid;
    else hi = mid;
  }
  return { k: lo, nearest: x - (t[lo] as number) <= (t[hi] as number) - x ? lo : hi };
}

/** One answered window: the request that made it, and its series ready to be read between the nodes. */
export class WindowSky {
  readonly req: SkyWindowRequest;
  readonly w: SkyWindow;
  /** The request's `from`: the first node, or the one instant (epoch ms, and Julian day UT). */
  readonly fromMs: number;
  readonly fromJd: number;
  readonly place: { lat: number; lon: number } | undefined;
  /** First and last node of the bodies and of the houses on a time or date axis, Julian days. */
  readonly span: { from: number; to: number } | null;
  private readonly bodies = new Map<string, AngleSeries>();
  private readonly points = new Map<string, { lon: number; speed: number }>();
  private readonly gone = new Map<string, UnavailableReason>();
  private readonly houseSeries = new Map<string, AngleSeries>();
  private readonly housePoint = new Map<string, number>();
  private readonly houseT: readonly number[];
  private readonly used: readonly { from: number; system: HouseSystem }[];
  private readonly housesGone: UnavailableReason | undefined;
  private readonly snap: boolean;

  constructor(req: SkyWindowRequest, w: SkyWindow, fromMs: number) {
    this.req = req;
    this.w = w;
    this.fromMs = fromMs;
    this.fromJd = julianDay(fromMs);
    this.place = req.place;
    let from = Number.POSITIVE_INFINITY;
    let to = Number.NEGATIVE_INFINITY;
    for (const u of w.bodies?.unavailable ?? []) this.gone.set(u.body, u.reason);
    for (const block of w.bodies?.blocks ?? []) {
      from = Math.min(from, block.t[0] as number);
      to = Math.max(to, block.t[block.t.length - 1] as number);
      for (const [name, s] of Object.entries(block.series)) {
        if (w.exact) {
          this.points.set(name, { lon: s.lon[0] as number, speed: s.speed[0] as number });
          continue;
        }
        const made = makeAngleSeries({
          t: block.t,
          lon: s.lon,
          speed: s.speed,
          breaks: block.t.map((_, k) => s.breaks.includes(k)),
        });
        if (made.ok) this.bodies.set(name, made.series);
      }
    }
    const h = w.houses;
    this.houseT = h?.status === 'ok' ? h.t : [];
    this.used = h?.status === 'ok' ? h.used : [];
    this.snap = h?.status === 'ok' && h.snap;
    this.housesGone = h?.status === 'unavailable' ? h.reason : undefined;
    if (h?.status === 'ok') {
      if (w.axis !== 'latitude') {
        from = Math.min(from, h.t[0] as number);
        to = Math.max(to, h.t[h.t.length - 1] as number);
      }
      for (const name of SKY_HOUSE_SERIES) {
        const s = h.series[name];
        if (!s) continue;
        if (w.exact) this.housePoint.set(name, s.lon[0] as number);
        else {
          const made = makeAngleSeries({
            t: h.t,
            lon: s.lon,
            breaks: h.t.map((_, k) => s.breaks.includes(k)),
          });
          if (made.ok) this.houseSeries.set(name, made.series);
        }
      }
    }
    this.span = Number.isFinite(from) ? { from, to } : null;
  }

  /** Is this the answer for exactly this instant, place and house system? (The settle request is: the numbers on screen are then the server's own.) */
  isFor(jd: number, place: { lat: number; lon: number } | undefined, system: HouseSystem): boolean {
    const p = this.place;
    return (
      this.exact &&
      Math.abs(this.fromJd - jd) < 1e-9 &&
      this.req.options?.house_system === system &&
      (place
        ? p !== undefined &&
          Math.abs(p.lat - place.lat) < 1e-9 &&
          Math.abs(p.lon - place.lon) < 1e-9
        : p === undefined)
    );
  }

  get axis(): 'time' | 'date' | 'latitude' {
    return this.w.axis;
  }
  get exact(): boolean {
    return this.w.exact;
  }

  body(name: string, jd: number): BodySample {
    const gone = this.gone.get(name);
    if (gone) return { ok: false, reason: gone };
    if (this.exact) {
      const p = this.points.get(name);
      return p && Math.abs(this.fromJd - jd) < 1e-9 ? { ok: true, ...p } : missed;
    }
    const s = this.bodies.get(name);
    if (!s) return missed;
    const r = sampleAngleSeries(s, jd);
    if (r.ok) return { ok: true, lon: r.lon, speed: r.speed };
    return { ok: false, miss: r.reason === 'break' ? 'break' : 'out_of_window' };
  }

  private pack(v: readonly number[], node: number): HousesSample {
    const run = [...this.used].reverse().find((u) => u.from <= node);
    return {
      ok: true,
      used: run?.system ?? (this.req.options?.house_system as HouseSystem),
      asc: v[0] as number,
      mc: v[1] as number,
      vertex: v[2] as number,
      cusps: v.slice(3),
    };
  }

  /** All fifteen series at one abscissa (a Julian day, or a latitude), `node` being the node the `used` runs are read at. */
  private read(x: number, node: number): HousesSample {
    const v: number[] = [];
    for (const name of SKY_HOUSE_SERIES) {
      const s = this.houseSeries.get(name);
      if (!s) return missed;
      const r = sampleAngleSeries(s, x);
      if (!r.ok) return { ok: false, miss: r.reason === 'break' ? 'break' : 'out_of_window' };
      v.push(r.lon);
    }
    return this.pack(v, node);
  }

  houses(jd: number, lat: number, lon: number, system: HouseSystem): HousesSample {
    if (this.housesGone) return { ok: false, reason: this.housesGone };
    const p = this.place;
    if (!p || this.houseT.length === 0 || this.req.options?.house_system !== system) return missed;
    if (this.exact) {
      if (
        Math.abs(this.fromJd - jd) > 1e-9 ||
        Math.abs(p.lat - lat) > 1e-9 ||
        Math.abs(p.lon - lon) > 1e-9
      )
        return missed;
      return this.pack(
        SKY_HOUSE_SERIES.map((n) => this.housePoint.get(n) as number),
        0,
      );
    }
    const t = this.houseT;
    if (this.axis === 'latitude') {
      // One instant and one longitude; the latitude is the axis (60 S to 60 N).
      if (Math.abs(this.fromJd - jd) > 1e-9 || Math.abs(p.lon - lon) > 1e-9) return missed;
      if (lat < (t[0] as number) || lat > (t[t.length - 1] as number)) return missed;
      return this.read(lat, locate(t, lat).k);
    }
    if (Math.abs(p.lat - lat) > 1e-9) return missed;
    const shifted = jd + (lon - p.lon) / SIDEREAL_DEG_PER_DAY;
    if (this.snap) {
      // A date axis: the angles turn 361 degrees a day, so they are read only AT a node (a whole local day).
      const { nearest } = locate(t, shifted);
      return Math.abs((t[nearest] as number) - shifted) * 86_400 <= SNAP_TOLERANCE_S
        ? this.read(t[nearest] as number, nearest)
        : missed;
    }
    if (shifted < (t[0] as number) || shifted > (t[t.length - 1] as number)) return missed;
    return this.read(shifted, locate(t, shifted).k);
  }
}

/** The windows a frame may read, in order of preference; the first that answers wins. Records what was read, for the readout. */
export class SkyReader {
  /** Backend body name -> unrounded longitude and speed of the last sample. */
  readonly bodies = new Map<string, { lon: number; speed: number }>();
  readonly angles: { asc?: number; mc?: number; vertex?: number } = {};
  /** Backend body name (or `houses`) -> why it could not be read. */
  readonly misses = new Map<string, Miss>();
  readonly reasons = new Map<string, UnavailableReason>();

  constructor(private readonly sources: readonly WindowSky[]) {}

  private best(key: string, results: readonly Failed[]): Failed {
    this.misses.delete(key);
    this.reasons.delete(key);
    const typed = results.find((r) => r.reason);
    const broken = results.find((r) => r.miss === 'break');
    const pick = typed ?? broken ?? (results[0] as Failed);
    if (pick.reason) this.reasons.set(key, pick.reason);
    else this.misses.set(key, pick.miss ?? 'out_of_window');
    return pick;
  }

  body(name: string, jd: number): BodySample {
    const failed: Failed[] = [];
    for (const s of this.sources) {
      const r = s.body(name, jd);
      if (r.ok) {
        this.bodies.set(name, { lon: r.lon, speed: r.speed });
        this.misses.delete(name);
        this.reasons.delete(name);
        return r;
      }
      failed.push(r);
    }
    return this.best(name, failed.length ? failed : [missed]);
  }

  houses(jd: number, lat: number, lon: number, system: HouseSystem): HousesSample {
    const failed: Failed[] = [];
    for (const s of this.sources) {
      const r = s.houses(jd, lat, lon, system);
      if (r.ok) {
        this.angles.asc = r.asc;
        this.angles.mc = r.mc;
        this.angles.vertex = r.vertex;
        this.misses.delete('houses');
        this.reasons.delete('houses');
        return r;
      }
      failed.push(r);
    }
    return this.best('houses', failed.length ? failed : [missed]);
  }

  /** Does any window have a node at or around `jd` for the bodies? (A prefetch asks before drawing.) */
  get incomplete(): boolean {
    return [...this.misses.values()].includes('out_of_window');
  }
}

/** The window-backed backend (ADR-0089: about 40 lines, set around the `westernFacts` call and taken off again). */
export function windowBackend(reader: SkyReader): EphemerisBackend {
  return {
    id: 'window',
    version: '1',
    data: 'window',
    body: ({ body, jd }) => {
      const r = reader.body(body, jd);
      return r.ok
        ? { ok: true, lon: r.lon, lat: 0, speed: r.speed, mode: 'window' }
        : { ok: false, reason: r.reason ?? 'out_of_range' };
    },
    houses: ({ jd, lat, lon, system }) => {
      const r = reader.houses(jd, lat, lon, system);
      return r.ok
        ? {
            ok: true,
            used: r.used,
            asc: r.asc,
            mc: r.mc,
            vertex: r.vertex,
            cusps: r.cusps,
            mode: 'window',
          }
        : { ok: false, reason: r.reason ?? 'out_of_range' };
    },
    // shortcut: a sidereal window already holds sidereal longitudes and does not send the shift, so it reads 0 here; the lab prints no
    // shift. Upgrade if the response ever carries the ayanamsa.
    ayanamsa: () => 0,
  };
}

export interface AssembleArgs {
  /** The birth instant of the chart, epoch ms. */
  ms: number;
  /** The instant the transit ring is read at (default: the birth instant). */
  asOfMs?: number;
  tz: string;
  /** Absent: a chart with no place, which has no houses. */
  place?: { lat: number; lon: number } | undefined;
  opts: ProviderOptions;
}

export interface Frame {
  payload: WesternPayload;
  /** Payload body id -> unrounded longitude and speed (degrees, degrees per day), bodies and angles. */
  exact: Map<string, { lon: number; speed: number | undefined }>;
  /** Payload body id (or `houses`) -> why a sample was refused. */
  misses: Map<string, Miss>;
  /** True when every sample was read from some window (a refusal for a break or a typed reason still counts as read). */
  complete: boolean;
}

export const backendName = (id: string, opts: ProviderOptions): string => {
  if (id === 'north_node' || id === 'south_node') return `${opts.node ?? 'true'}_node`;
  if (id === 'lilith') return `${opts.lilith === 'mean' ? 'mean' : 'true'}_lilith`;
  return id;
};

/** One frame: the Western payload for an instant, read from the windows. Throws what `westernFacts` throws. */
export function assemble(sources: readonly WindowSky[], a: AssembleArgs): Frame {
  const reader = new SkyReader(sources);
  const iso = isoUtc(a.ms);
  const input: ProviderInput = {
    occurred_at: isoUtc(a.asOfMs ?? a.ms),
    tz: a.tz,
    birth: {
      datetime: iso,
      tz: a.tz,
      time_known: 'exact',
      ...(a.place ? { location: { lat: a.place.lat, lon: a.place.lon } } : {}),
    },
  };
  setEphemerisBackend(windowBackend(reader));
  let payload: WesternPayload;
  try {
    payload = westernFacts(input, a.opts);
  } finally {
    setEphemerisBackend(null);
  }
  const exact = new Map<string, { lon: number; speed: number | undefined }>();
  const natal = payload.natal?.status === 'ok' ? payload.natal : null;
  for (const b of natal?.bodies ?? []) {
    const r = reader.bodies.get(backendName(b.body, a.opts));
    if (r)
      exact.set(b.body, {
        lon: b.body === 'south_node' ? (r.lon + 180) % 360 : r.lon,
        speed: r.speed,
      });
  }
  const { asc, mc, vertex } = reader.angles;
  if (natal?.houses.status === 'ok') {
    if (asc !== undefined) {
      exact.set('asc', { lon: asc, speed: undefined });
      exact.set('dsc', { lon: (asc + 180) % 360, speed: undefined });
    }
    if (mc !== undefined) {
      exact.set('mc', { lon: mc, speed: undefined });
      exact.set('ic', { lon: (mc + 180) % 360, speed: undefined });
    }
    if (vertex !== undefined) exact.set('vertex', { lon: vertex, speed: undefined });
  }
  const misses = new Map<string, Miss>();
  for (const [name, miss] of reader.misses) misses.set(name, miss);
  return { payload, exact, misses, complete: !reader.incomplete };
}
