// The readout of the lab: the facts of a frame as rows, and the differences between two frames. Pure. Numbers and ids only; the words
// (sign names, "applying", "tight") are the catalog's. Nothing here says what a position means (P2).
import {
  DEFAULT_WESTERN_DATA,
  type WesternAspect,
  type WesternPayload,
  type ZodiacSign,
} from '@seshatlas/core';
import { arc, type Dms, dms } from './format.js';
import type { Frame } from './sky.js';
import { SIDEREAL_DEG_PER_DAY } from './sky.js';

export type Band = 'tight' | 'medium' | 'wide';
export type Motion = 'applying' | 'separating' | 'exact' | 'unknown';

export interface BodyRow {
  id: string;
  /** A body, or an angle (Ascendant, Midheaven ...). */
  angle: boolean;
  /** The unrounded longitude when the frame has it, else the payload's (rounded to 0.01 degrees). */
  lon: number;
  dms: Dms;
  house: number | undefined;
  /** Degrees per day; absent for an angle. */
  speed: number | undefined;
  retrograde: boolean;
}

export interface AspectRow {
  key: string;
  a: string;
  b: string;
  aspect: string;
  orb: number;
  /** The widest orb this pair is allowed (the preset's), so the tightness is a ratio and not a colour. */
  limit: number;
  band: Band;
  motion: Motion;
}

export interface Readout {
  bodies: BodyRow[];
  aspects: AspectRow[];
}

export const aspectKey = (a: { a: string; aspect: string; b: string }): string =>
  `${a.a}.${a.aspect}.${a.b}`;

/** The widest orb allowed for a pair: the preset's orb for the aspect, or the sum of the two half-orbs of a moiety preset. */
export function orbLimit(p: WesternPayload, s: WesternAspect): number {
  const fixed = p.options.orbs[s.aspect];
  if (fixed !== undefined) return fixed;
  const m = p.options.body_orbs;
  if (!m) return Number.POSITIVE_INFINITY;
  const half = (id: string) => (m[id] ?? m.default ?? 5) / 2;
  return half(s.a) + half(s.b);
}

export const bandOf = (orb: number, limit: number): Band => {
  const r = limit > 0 && Number.isFinite(limit) ? orb / limit : 0;
  return r <= 1 / 3 ? 'tight' : r <= 2 / 3 ? 'medium' : 'wide';
};

/** The angle of an aspect id (0 to 180). */
const angleOf = (id: string): number | undefined =>
  DEFAULT_WESTERN_DATA.aspects.find((x) => x.id === id)?.angle;

/**
 * Is the aspect getting tighter (applying) or wider (separating)? From the signed distance to the exact angle and the relative
 * speed of the two points. shortcut: an angle (Ascendant, Midheaven) moves about 360 degrees a day forward, against at most 15 for a
 * body, so only its sign matters here; upgrade if a case needs the angle's own rate.
 */
export function motionOf(
  s: WesternAspect,
  at: (id: string) => { lon: number; speed: number | undefined } | undefined,
): Motion {
  const a = at(s.a);
  const b = at(s.b);
  const angle = angleOf(s.aspect);
  if (!a || !b || angle === undefined) return 'unknown';
  const speed = (p: { speed: number | undefined }) => p.speed ?? SIDEREAL_DEG_PER_DAY;
  const delta = arc(a.lon, b.lon);
  const target = angle === 0 ? 0 : delta >= 0 ? angle : -angle;
  const e = arc(target, delta);
  const rate = speed(b) - speed(a);
  if (Math.abs(e) < 1e-9) return 'exact';
  if (Math.abs(rate) < 1e-9) return 'unknown';
  return e * rate < 0 ? 'applying' : 'separating';
}

export function buildReadout(frame: Frame): Readout {
  const n = frame.payload.natal?.status === 'ok' ? frame.payload.natal : null;
  if (!n) return { bodies: [], aspects: [] };
  const rows = (list: readonly (typeof n.bodies)[number][], angle: boolean): BodyRow[] =>
    list.map((p) => {
      const x = frame.exact.get(p.body);
      const lon = x?.lon ?? p.longitude;
      return {
        id: p.body,
        angle,
        lon,
        dms: dms(lon),
        house: p.house,
        speed: angle ? undefined : (x?.speed ?? p.speed),
        retrograde: p.retrograde,
      };
    });
  const bodies = [...rows(n.angles, true), ...rows(n.bodies, false)];
  const at = (id: string) => {
    const r = bodies.find((b) => b.id === id);
    return r ? { lon: r.lon, speed: r.speed } : undefined;
  };
  const aspects = n.aspects.map((s): AspectRow => {
    const limit = orbLimit(frame.payload, s);
    return {
      key: aspectKey(s),
      a: s.a,
      b: s.b,
      aspect: s.aspect,
      orb: s.orb,
      limit,
      band: bandOf(s.orb, limit),
      motion: motionOf(s, at),
    };
  });
  return { bodies, aspects };
}

export interface Changes {
  formed: AspectRow[];
  lost: AspectRow[];
  signs: { body: string; from: ZodiacSign; to: ZodiacSign }[];
  houses: { body: string; from: number; to: number }[];
  /** The Ascendant's sign and degree, when it exists (the announcement leads with it). */
  asc: Dms | undefined;
}

/** What differs between two readouts: aspects formed and lost (by key), bodies that changed sign or house. Counts and names only. */
export function changesBetween(prev: Readout | undefined, next: Readout): Changes {
  const asc = next.bodies.find((b) => b.id === 'asc')?.dms;
  if (!prev) return { formed: [], lost: [], signs: [], houses: [], asc };
  const before = new Map(prev.aspects.map((x) => [x.key, x]));
  const after = new Map(next.aspects.map((x) => [x.key, x]));
  const old = new Map(prev.bodies.map((b) => [b.id, b]));
  const signs: Changes['signs'] = [];
  const houses: Changes['houses'] = [];
  for (const b of next.bodies) {
    const o = old.get(b.id);
    if (!o) continue;
    if (o.dms.sign !== b.dms.sign) signs.push({ body: b.id, from: o.dms.sign, to: b.dms.sign });
    if (o.house !== undefined && b.house !== undefined && o.house !== b.house)
      houses.push({ body: b.id, from: o.house, to: b.house });
  }
  return {
    formed: next.aspects.filter((x) => !before.has(x.key)),
    lost: prev.aspects.filter((x) => !after.has(x.key)),
    signs,
    houses,
    asc,
  };
}

/** The text of every cell that can be highlighted, by a stable key; two maps compared give the cells that changed. */
export function cellTexts(r: Readout): Map<string, string> {
  const m = new Map<string, string>();
  for (const b of r.bodies) {
    m.set(`body.${b.id}.place`, `${b.dms.sign} ${b.dms.degrees} ${b.dms.minutes}`);
    m.set(`body.${b.id}.house`, String(b.house ?? ''));
    m.set(`body.${b.id}.speed`, b.speed === undefined ? '' : `${Math.round(b.speed * 1000)}`);
  }
  for (const x of r.aspects) {
    m.set(`aspect.${x.key}.orb`, x.orb.toFixed(2));
    m.set(`aspect.${x.key}.motion`, `${x.band} ${x.motion}`);
  }
  return m;
}

/** The keys of the cells whose text differs from the previous map (a cell that is new counts as changed). */
export function changedCells(
  prev: ReadonlyMap<string, string>,
  next: ReadonlyMap<string, string>,
): Set<string> {
  const out = new Set<string>();
  for (const [k, v] of next) if (prev.get(k) !== v) out.add(k);
  return out;
}

/**
 * Local sidereal time as an angle, degrees [0, 360): the right ascension of the Midheaven (RAMC). Greenwich mean sidereal time by the
 * IAU 1982 formula from the Julian day (UT), plus the longitude east. The geometry behind "why the Ascendant moves": the houses turn with it.
 */
export function ramc(jd: number, lon: number): number {
  const d = jd - 2_451_545;
  const t = d / 36_525;
  const gmst =
    280.460_618_37 + 360.985_647_366_29 * d + 0.000_387_933 * t * t - (t * t * t) / 38_710_000;
  return (((gmst + lon) % 360) + 360) % 360;
}

/** Hours, minutes and seconds of an angle of sidereal time (15 degrees an hour). */
export function siderealClock(angle: number): { hours: number; minutes: number; seconds: number } {
  const total = Math.round((angle / 15) * 3600) % 86_400;
  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}
