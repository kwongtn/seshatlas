// Band tiling (SPEC §6.3): bands must cover [0, 360) exactly once. Exact arithmetic on the
// values as written; no rounding, so 14.999 next to 15 is a real gap.
import type { OrientationBand } from '../packs/types.js';

export interface BandGap {
  from: number;
  to: number;
}

export interface BandOverlap {
  from: number;
  to: number;
  keys: [string, string];
}

export interface BandTiling {
  gaps: BandGap[];
  overlaps: BandOverlap[];
}

interface Segment {
  from: number;
  to: number;
  key: string;
}

/** A band as one or two non-wrapping segments of [0, 360); empty for `from === to`. */
export function bandSegments(band: Pick<OrientationBand, 'key' | 'from' | 'to'>): Segment[] {
  const { key, from, to } = band;
  if (from === to) return [];
  if (from < to) return [{ from, to, key }];
  return [{ from, to: 360, key }, ...(to > 0 ? [{ from: 0, to, key }] : [])];
}

/** Gaps and overlaps of a set of bands over [0, 360); both empty means the bands tile exactly. */
export function analyzeBands(
  bands: readonly Pick<OrientationBand, 'key' | 'from' | 'to'>[],
): BandTiling {
  const segments = bands.flatMap(bandSegments).sort((a, b) => a.from - b.from || a.to - b.to);
  const gaps: BandGap[] = [];
  const overlaps: BandOverlap[] = [];
  let cursor = 0;
  let last: Segment | undefined;
  for (const s of segments) {
    if (s.from > cursor) gaps.push({ from: cursor, to: s.from });
    else if (s.from < cursor && last) {
      overlaps.push({ from: s.from, to: Math.min(cursor, s.to), keys: [last.key, s.key] });
    }
    if (s.to > cursor) {
      cursor = s.to;
      last = s;
    }
  }
  if (cursor < 360) gaps.push({ from: cursor, to: 360 });
  return { gaps: mergeWrap(gaps), overlaps };
}

// A gap [x, 360) followed by a gap [0, y) is one gap that wraps through 0.
function mergeWrap(gaps: BandGap[]): BandGap[] {
  const first = gaps[0];
  const lastGap = gaps[gaps.length - 1];
  if (gaps.length > 1 && first?.from === 0 && lastGap?.to === 360) {
    return [{ from: lastGap.from, to: first.to }, ...gaps.slice(1, -1)];
  }
  return gaps;
}
