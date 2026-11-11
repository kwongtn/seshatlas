// MRE engine/ (E2b): candidate windows from the feasible time of each variant (contracts 4.6 and brief E2b). A window is a maximal stretch
// over which the SET of variants that fit is constant; two variants that fit the same instants share one window.
import { utcToLocal, variantSegments } from '../civil/index.js';
import type { AnswerKey, IntervalSet, TimeWindow, TzSegment } from '../types.js';
import type { Combo } from './plan.js';

export interface RawWindow {
  start: number;
  end: number;
  /** Indexes into the combos, ascending (so sorted by `variantKey`). */
  members: number[];
}

/** The windows of the whole search, sorted by start (then end), without cutting at `max_listed_windows`. */
export function sweepWindows(spaces: readonly IntervalSet[]): RawWindow[] {
  const events: { t: number; i: number; on: boolean }[] = [];
  spaces.forEach((set, i) => {
    for (const x of set) events.push({ t: x.start, i, on: true }, { t: x.end, i, on: false });
  });
  events.sort((a, b) => a.t - b.t);
  const active = new Set<number>();
  const out: RawWindow[] = [];
  let open: { start: number; members: number[]; key: string } | null = null;
  for (let k = 0; k < events.length; ) {
    const t = (events[k] as (typeof events)[number]).t;
    for (; k < events.length && (events[k] as (typeof events)[number]).t === t; k++) {
      const e = events[k] as (typeof events)[number];
      if (e.on) active.add(e.i);
      else active.delete(e.i);
    }
    const members = [...active].sort((a, b) => a - b);
    const key = members.join(',');
    if (open && open.key === key) continue;
    if (open) out.push({ start: open.start, end: t, members: open.members });
    open = members.length ? { start: t, members, key } : null;
  }
  return out;
}

/** The clock of one (civil rule, place) at the two ends of a window, as `TimeWindow.local` holds it. */
export function localClocks(
  raw: RawWindow,
  combos: readonly Combo[],
  segmentsOf: (c: Combo) => readonly TzSegment[],
): TimeWindow['local'] {
  const seen = new Set<string>();
  const out: TimeWindow['local'] = [];
  for (const i of raw.members) {
    const c = combos[i] as Combo;
    const id = `${c.v.civil}|${c.v.place ?? '-'}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const segs = segmentsOf(c);
    const last = segs[segs.length - 1];
    // `local` has whole-second clocks: the start rounds down, the end up (but not past the zone data).
    const from = utcToLocal(Math.floor(raw.start / 1000) * 1000, segs);
    const to = utcToLocal(Math.min(Math.ceil(raw.end / 1000) * 1000, last?.to ?? raw.end), segs);
    out.push({
      civil: c.v.civil,
      place: c.v.place,
      from: from.local,
      to: to.local,
      offset_s: from.offset_s,
    });
  }
  return out;
}

export function toWindow(
  raw: RawWindow,
  combos: readonly Combo[],
  evaluated: readonly ReadonlySet<AnswerKey>[],
  segmentsOf: (c: Combo) => readonly TzSegment[],
): TimeWindow {
  const supported = new Set<AnswerKey>();
  for (const i of raw.members) for (const k of evaluated[i] ?? []) supported.add(k);
  return {
    id: `${raw.start}-${raw.end}`,
    start: raw.start,
    end: raw.end,
    variants: raw.members.map((i) => (combos[i] as Combo).v),
    local: localClocks(raw, combos, segmentsOf),
    supported_by: [...supported].sort(),
  };
}

/** A small cache of the offset segments one combo reads the clock by over the whole search (a manual or mean-time rule makes its own). */
export function segmentsReader(hull: {
  start: number;
  end: number;
}): (c: Combo) => readonly TzSegment[] {
  const cache = new Map<string, readonly TzSegment[]>();
  return (c) => {
    const key = `${c.v.civil}|${c.v.place ?? '-'}`;
    let hit = cache.get(key);
    if (!hit) {
      hit = variantSegments(c.civil, c.place, c.segments, hull);
      cache.set(key, hit);
    }
    return hit;
  };
}
