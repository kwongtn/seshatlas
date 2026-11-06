// Geometry and small tables for the natal chart wheel (ChartWheel.svelte). Pure functions, no DOM.
// Angles are maths angles in degrees (0 = 3 o'clock, counter-clockwise); y is flipped when a point is made.

export const SIZE = 400;
export const CX = SIZE / 2;
export const CY = SIZE / 2;
/** Radii of the wheel, outside in: sign ring, tick, labels (their outer end), house numbers, aspect circle. */
export const R = {
  signOut: 196,
  signIn: 164,
  tick: 159,
  label: 154,
  houseNo: 94,
  inner: 80,
} as const;

/** Degrees into [0, 360). Exact for a value already in range. */
export function norm360(x: number): number {
  const r = x % 360;
  return r < 0 ? r + 360 : r;
}

/** The wheel angle of an ecliptic longitude: house 1 cusp at 9 o'clock, longitude counter-clockwise. */
export const wheelAngle = (lon: number, cusp1: number): number => norm360(180 + lon - cusp1);

const round2 = (x: number) => Math.round(x * 100) / 100;

export function polar(angle: number, r: number): { x: number; y: number } {
  const a = (angle * Math.PI) / 180;
  return { x: round2(CX + r * Math.cos(a)), y: round2(CY - r * Math.sin(a)) };
}

/** An annular sector from angle a0 to a1 (counter-clockwise on screen) between two radii. */
export function sectorPath(a0: number, a1: number, rOut: number, rIn: number): string {
  const p = (a: number, r: number) => {
    const { x, y } = polar(a, r);
    return `${x} ${y}`;
  };
  const large = norm360(a1 - a0) > 180 ? 1 : 0;
  return `M${p(a0, rOut)} A${rOut} ${rOut} 0 ${large} 0 ${p(a1, rOut)} L${p(a1, rIn)} A${rIn} ${rIn} 0 ${large} 1 ${p(a0, rIn)} Z`;
}

/** Where a radial label goes: text lies along the spoke, upright on both halves of the wheel. */
export function radialLabel(angle: number): { rotate: number; anchor: 'start' | 'end' } {
  const a = norm360(angle);
  const left = Math.cos((a * Math.PI) / 180) < -1e-9;
  // `+ 0` turns -0 into 0.
  return left
    ? { rotate: round2(180 - a) + 0, anchor: 'start' }
    : { rotate: round2(-a) + 0, anchor: 'end' };
}

type Cluster = { idx: number[]; u: number[] };

/**
 * Display angles for markers at `lons` (degrees), same order, no two closer than `minGap` degrees.
 * Neighbours that would touch form a cluster, spread evenly around the mean of its true longitudes; the circle
 * is cut at its widest gap so 359 and 1 are neighbours. A marker alone keeps its longitude.
 */
export function layoutBodies(lons: readonly number[], minGap: number): number[] {
  const n = lons.length;
  const lon = lons.map(norm360);
  if (n < 2) return lon;
  const order = lon
    .map((_, i) => i)
    .sort((a, b) => (lon[a] as number) - (lon[b] as number) || a - b);
  const at = (k: number) => lon[order[k % n] as number] as number;
  if (n * minGap >= 360) {
    // No room to keep the gap: share the circle evenly, starting at the first marker.
    const out = new Array<number>(n);
    order.forEach((i, k) => {
      out[i] = norm360(at(0) + (k * 360) / n);
    });
    return out;
  }
  let widest = 0;
  for (let k = 1; k < n; k++)
    if (norm360(at(k + 1) - at(k)) > norm360(at(widest + 1) - at(widest))) widest = k;
  const start = at(widest + 1);
  const clusters: Cluster[] = Array.from({ length: n }, (_, k) => ({
    idx: [order[(widest + 1 + k) % n] as number],
    u: [norm360(at(widest + 1 + k) - start)],
  }));
  const mean = (c: Cluster) => c.u.reduce((s, x) => s + x, 0) / c.u.length;
  const lo = (c: Cluster) => mean(c) - ((c.u.length - 1) * minGap) / 2;
  const hi = (c: Cluster) => mean(c) + ((c.u.length - 1) * minGap) / 2;
  const EPS = 1e-9;
  for (let again = true; again && clusters.length > 1; ) {
    again = false;
    for (let k = 0; k < clusters.length - 1; k++) {
      const a = clusters[k] as Cluster;
      const b = clusters[k + 1] as Cluster;
      if (lo(b) - hi(a) < minGap - EPS) {
        a.idx.push(...b.idx);
        a.u.push(...b.u);
        clusters.splice(k + 1, 1);
        again = true;
        break;
      }
    }
    const first = clusters[0] as Cluster;
    const last = clusters[clusters.length - 1] as Cluster;
    if (!again && clusters.length > 1 && lo(first) + 360 - hi(last) < minGap - EPS) {
      last.idx.push(...first.idx); // across the cut: the first cluster continues after the last
      last.u.push(...first.u.map((x) => x + 360));
      clusters.shift();
      again = true;
    }
  }
  const out = new Array<number>(n);
  for (const c of clusters) {
    const k = c.idx.length;
    c.idx.forEach((i, j) => {
      out[i] =
        k === 1
          ? (lon[i] as number)
          : norm360(start + mean(c) - ((k - 1) * minGap) / 2 + j * minGap);
    });
  }
  return out;
}

/** Text-presentation selector: stops phones from drawing the zodiac and planet signs as colour emoji. */
const T = '︎';
export const SIGN_GLYPHS = [
  '♈',
  '♉',
  '♊',
  '♋',
  '♌',
  '♍',
  '♎',
  '♏',
  '♐',
  '♑',
  '♒',
  '♓',
].map((g) => g + T);
export const BODY_GLYPHS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries({
    sun: '☉',
    moon: '☽',
    mercury: '☿',
    venus: '♀',
    mars: '♂',
    jupiter: '♃',
    saturn: '♄',
    uranus: '♅',
    neptune: '♆',
    pluto: '♇',
    north_node: '☊',
    south_node: '☋',
    lilith: '⚸',
    chiron: '⚷',
    ceres: '⚳',
    pallas: '⚴',
    juno: '⚵',
    vesta: '⚶',
  }).map(([id, g]) => [id, g + T]),
);

/** 2-3 characters of a body's name for the wheel: initials of several words, else the name cut to 3 (4 stays whole). */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length > 1)
    return words
      .map((w) => Array.from(w)[0] ?? '')
      .join('')
      .toUpperCase()
      .slice(0, 3);
  const chars = Array.from(words[0] ?? '');
  return (chars.length <= 4 ? chars : chars.slice(0, 3)).join('');
}

export const MAJOR_ASPECTS = ['conjunction', 'sextile', 'square', 'trine', 'opposition'] as const;
export type AspectKind = (typeof MAJOR_ASPECTS)[number] | 'minor';

/** The line style of an aspect id; every id outside the five major ones is drawn as a minor aspect. */
export const aspectKind = (id: string): AspectKind =>
  (MAJOR_ASPECTS as readonly string[]).includes(id) ? (id as AspectKind) : 'minor';
