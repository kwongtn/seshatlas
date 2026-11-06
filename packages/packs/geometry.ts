// Spread geometry checks. Verification tooling for the built-in spreads, not part of the runtime API:
// the web app lays spreads out itself. The question answered here is "does every position of every
// free-layout spread sit on the table without overlapping, inside the layout?".
//
// Conventions (SPEC 6.5): a layout is `aspect` wide per unit of height; a position's x, y are the card
// centre as fractions of the layout width and height; `w` is the card width as a fraction of the
// layout width (default 0.12); `rotation` is visual only, in degrees.

export const DEFAULT_CARD_WIDTH = 0.12;
/** Height over width of the built-in card images (346 x 600). Other decks differ a little. */
export const CARD_RATIO = 600 / 346;
/** Empty space required between neighbouring cards, as a fraction of the layout. */
export const MIN_GAP = 0.004;

export interface GeoPosition {
  key: string;
  order: number;
  x?: number;
  y?: number;
  w?: number;
  rotation?: number;
}
export interface GeoSpread {
  id: string;
  layout: { type: string; aspect?: number };
  positions: readonly GeoPosition[];
}

export interface Rect {
  key: string;
  order: number;
  /** Centre and half extents of the rotated card's bounding box, in layout fractions. */
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  rotation: number;
}

// shortcut: the bounding box of a rotated card stands in for the card. Exact for 0 and 90 degrees, which
// is all the SPEC uses; conservative (may report a false overlap) for other angles. Upgrade to a
// separating-axis test if a spread ever rotates a card by an oblique angle.
export function rectsFor(spread: GeoSpread, cardRatio = CARD_RATIO): Rect[] {
  if (spread.layout.type !== 'free') return [];
  const aspect = spread.layout.aspect ?? 1;
  return spread.positions.map((p) => {
    if (p.x === undefined || p.y === undefined) {
      throw new Error(`${spread.id}: free-layout position ${p.key} has no x/y`);
    }
    const rotation = p.rotation ?? 0;
    const width = p.w ?? DEFAULT_CARD_WIDTH; // fraction of layout width
    const height = width * cardRatio; // same units (layout width)
    const rad = (rotation * Math.PI) / 180;
    const bw = Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad));
    const bh = Math.abs(width * Math.sin(rad)) + Math.abs(height * Math.cos(rad));
    // convert the vertical extent from layout widths to layout heights
    return {
      key: p.key,
      order: p.order,
      cx: p.x,
      cy: p.y,
      hw: bw / 2,
      hh: (bh / 2) * aspect,
      rotation,
    };
  });
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
const quarterTurns = (deg: number): number => ((Math.round(deg / 90) % 4) + 4) % 4;

/** A card laid across another at the same centre, one turned a quarter: the one intended overlap. */
function isCrossingPair(a: Rect, b: Rect): boolean {
  return (
    near(a.cx, b.cx) &&
    near(a.cy, b.cy) &&
    (quarterTurns(a.rotation) + quarterTurns(b.rotation)) % 2 === 1
  );
}

export interface GeometryReport {
  overlaps: [string, string][];
  tooClose: [string, string][];
  outOfBounds: string[];
}

export function checkSpread(spread: GeoSpread, cardRatio = CARD_RATIO): GeometryReport {
  const rects = rectsFor(spread, cardRatio);
  const report: GeometryReport = { overlaps: [], tooClose: [], outOfBounds: [] };
  for (const r of rects) {
    const out =
      r.cx - r.hw < -1e-9 ||
      r.cx + r.hw > 1 + 1e-9 ||
      r.cy - r.hh < -1e-9 ||
      r.cy + r.hh > 1 + 1e-9;
    if (out) report.outOfBounds.push(r.key);
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i] as Rect;
      const b = rects[j] as Rect;
      if (isCrossingPair(a, b)) continue;
      const gapX = Math.abs(a.cx - b.cx) - (a.hw + b.hw);
      const gapY = Math.abs(a.cy - b.cy) - (a.hh + b.hh);
      const gap = Math.max(gapX, gapY); // negative on both axes means the boxes overlap
      if (gap < 0) report.overlaps.push([a.key, b.key]);
      else if (gap < MIN_GAP) report.tooClose.push([a.key, b.key]);
    }
  }
  return report;
}

/** SVG of the layout, one rectangle per position, for a quick look and for diffs in review. */
export function toSvg(spread: GeoSpread, cardRatio = CARD_RATIO, width = 800): string {
  const aspect = spread.layout.aspect ?? 1;
  const height = width / aspect;
  const rects = rectsFor(spread, cardRatio);
  const body = rects
    .map((r) => {
      const w = r.hw * 2 * width;
      const h = r.hh * 2 * height;
      const x = (r.cx - r.hw) * width;
      const y = (r.cy - r.hh) * height;
      return (
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ` +
        `rx="4" fill="#e9dfc7" fill-opacity="0.75" stroke="#3b3326"/>` +
        `<text x="${(r.cx * width).toFixed(1)}" y="${(r.cy * height).toFixed(1)}" font-size="${(Math.min(w, h) * 0.3).toFixed(0)}" ` +
        `text-anchor="middle" dominant-baseline="central" font-family="sans-serif">${r.order}</text>`
      );
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height.toFixed(1)}" width="${width}" height="${height.toFixed(1)}"><rect width="${width}" height="${height.toFixed(1)}" fill="#faf6ea" stroke="#999"/>${body}</svg>\n`;
}
