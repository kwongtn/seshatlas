import sharp from 'sharp';

// Output geometry. Every face is cropped to the thin black frame printed around the picture and then
// scaled to one size, so the cards sit side by side without ragged paper margins. The printed frame
// has the same proportions on every card; the size in pixels differs a little from scan to scan.
export const OUT_WIDTH = 346;
export const OUT_HEIGHT = 600;

const INK = 100; // greyscale value below which a pixel counts as printed ink
const BAND = 3; // thickness in pixels of the frame line we try to cover
const WIDTHS = Array.from({ length: 13 }, (_, i) => 735 + i * 5); // candidate frame widths in pixels
const ANGLES = [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9]; // degrees of rotation to try
const FIT_TOLERANCE = 0.025; // how far the fitted frame may differ from the deck's median size
const FIT_POS = 15; // pixels the fitted frame may move from the first match
const MIN_SCORE = 0.4; // the frame outline must be at least this inky for a match to be trusted

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Frame {
  box: Box;
  /** Clockwise rotation, in degrees, applied to level the printed frame before cropping. */
  skew: number;
  /** Ink on the outline of the box minus ink just outside it, as a share of the outline; 1 is perfect. */
  score: number;
}

interface Ink {
  w: number;
  h: number;
  rows: Int32Array; // rows[y * (w + 1) + x] = ink pixels in row y left of x
  cols: Int32Array; // cols[x * (h + 1) + y] = ink pixels in column x above y
}

async function inkOf(source: Uint8Array | Buffer, angle: number): Promise<Ink> {
  const { data, info } = await sharp(source)
    .rotate(-angle, { background: '#ffffff' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const rows = new Int32Array(h * (w + 1));
  const cols = new Int32Array(w * (h + 1));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ink = (data[y * w + x] as number) < INK ? 1 : 0;
      rows[y * (w + 1) + x + 1] = (rows[y * (w + 1) + x] as number) + ink;
      cols[x * (h + 1) + y + 1] = (cols[x * (h + 1) + y] as number) + ink;
    }
  }
  return { w, h, rows, cols };
}

const rowInk = (g: Ink, y: number, x0: number, x1: number): number =>
  y < 0 || y >= g.h
    ? 0
    : (g.rows[y * (g.w + 1) + x1] as number) - (g.rows[y * (g.w + 1) + x0] as number);
const colInk = (g: Ink, x: number, y0: number, y1: number): number =>
  x < 0 || x >= g.w
    ? 0
    : (g.cols[x * (g.h + 1) + y1] as number) - (g.cols[x * (g.h + 1) + y0] as number);

/** Ink on the outline band just inside the rectangle, minus ink on the band just outside it. */
function outlineScore(g: Ink, l: number, t: number, w: number, h: number): number {
  let inner = 0;
  let outer = 0;
  for (let k = 0; k < BAND; k++) {
    inner += rowInk(g, t + k, l, l + w) + rowInk(g, t + h - 1 - k, l, l + w);
    inner += colInk(g, l + k, t, t + h) + colInk(g, l + w - 1 - k, t, t + h);
    outer += rowInk(g, t - 1 - k, l, l + w) + rowInk(g, t + h + k, l, l + w);
    outer += colInk(g, l - 1 - k, t, t + h) + colInk(g, l + w + k, t, t + h);
  }
  return (inner - 0.7 * outer) / (BAND * 2 * (w + h));
}

/**
 * Pass 1: find the printed frame by template matching. For each candidate tilt and frame width (the height
 * follows from the card's proportions) slide a rectangle over the scan and keep the position whose outline
 * lies on the most ink. Using the whole outline at once is far more robust than looking for each edge on
 * its own, where dark picture areas and the caption box are easily mistaken for it.
 */
async function coarseFrame(source: Uint8Array): Promise<Frame> {
  let best: Frame = { score: -Infinity, skew: 0, box: { left: 0, top: 0, width: 0, height: 0 } };
  for (const angle of ANGLES) {
    const g = await inkOf(source, angle);
    for (const w of WIDTHS) {
      const h = Math.round((w * OUT_HEIGHT) / OUT_WIDTH);
      for (let t = 0; t + h <= g.h; t++) {
        for (let l = 0; l + w <= g.w; l++) {
          const score = outlineScore(g, l, t, w, h);
          if (score > best.score)
            best = { score, skew: angle, box: { left: l, top: t, width: w, height: h } };
        }
      }
    }
  }
  return best;
}

const median = (values: number[]): number =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] as number;

/**
 * Pass 2: scans differ a little in scale and stretch, so refit width and height freely, but only within
 * FIT_TOLERANCE of the deck's median frame. Without that limit a dark outline inside the picture (the
 * staves of the Nine of Wands) can pass for the frame.
 */
async function fitFrame(
  source: Uint8Array,
  coarse: Frame,
  prior: { w: number; h: number },
): Promise<Frame> {
  const g = await inkOf(source, coarse.skew);
  const { left, top } = coarse.box;
  let best: Frame = { ...coarse, score: -Infinity };
  const wMin = Math.round(prior.w * (1 - FIT_TOLERANCE));
  const wMax = Math.round(prior.w * (1 + FIT_TOLERANCE));
  const hMin = Math.round(prior.h * (1 - FIT_TOLERANCE));
  const hMax = Math.round(prior.h * (1 + FIT_TOLERANCE));
  for (let h = hMin; h <= hMax; h++) {
    for (let w = wMin; w <= wMax; w++) {
      for (let t = Math.max(0, top - FIT_POS); t <= top + FIT_POS && t + h <= g.h; t++) {
        for (let l = Math.max(0, left - FIT_POS); l <= left + FIT_POS && l + w <= g.w; l++) {
          const score = outlineScore(g, l, t, w, h);
          if (score > best.score)
            best = { score, skew: coarse.skew, box: { left: l, top: t, width: w, height: h } };
        }
      }
    }
  }
  return best;
}

/** Find the printed frame of every scan (see coarseFrame and fitFrame). */
export async function detectFrames(sources: Map<string, Uint8Array>): Promise<Map<string, Frame>> {
  const coarse = new Map<string, Frame>();
  for (const [key, source] of sources) coarse.set(key, await coarseFrame(source));
  const boxes = [...coarse.values()].map((f) => f.box);
  const prior = { w: median(boxes.map((b) => b.width)), h: median(boxes.map((b) => b.height)) };
  const frames = new Map<string, Frame>();
  for (const [key, source] of sources)
    frames.set(key, await fitFrame(source, coarse.get(key) as Frame, prior));
  return frames;
}

export interface Normalised {
  bytes: Uint8Array;
  frame: Frame;
}

export async function normaliseFace(source: Uint8Array, frame: Frame): Promise<Normalised> {
  const { orientation } = await sharp(source).metadata();
  if (orientation !== undefined && orientation !== 1)
    throw new Error('scan carries an EXIF orientation');
  const out = await sharp(source)
    .rotate(-frame.skew, { background: '#ffffff' })
    .extract(frame.box)
    .resize({ width: OUT_WIDTH, height: OUT_HEIGHT, fit: 'fill', kernel: 'lanczos3' })
    .webp({ quality: 80, effort: 6, smartSubsample: true })
    .toBuffer();
  return { bytes: new Uint8Array(out), frame };
}

/** Fail loudly if the frame of any card was not found with confidence. */
export function checkFrames(frames: Map<string, Frame>): void {
  for (const [key, f] of frames) {
    if (f.score < MIN_SCORE) {
      throw new Error(
        `frame of ${key} not found with confidence (score ${f.score.toFixed(3)} < ${MIN_SCORE})`,
      );
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Card back: original, purely geometric, drawn from trigonometry only (no randomness, no published
// card-back artwork). A field of overlapping circles on a hexagonal lattice, a double frame, and a
// central eight-pointed star made from two squares.
// ---------------------------------------------------------------------------------------------

const f = (n: number): string => n.toFixed(2);

export function backSvg(width: number, height: number): string {
  const ink = '#1d2740';
  const line = '#d9c9a3';
  const accent = '#b5835a';
  const m = 14; // outer margin
  const cx = width / 2;
  const cy = height / 2;
  const r = 34; // lattice circle radius
  const dx = r * Math.sqrt(3);
  const dy = r * 1.5;
  const circles: string[] = [];
  for (let row = -1; row * dy < height + r; row++) {
    for (let col = -1; col * dx < width + r; col++) {
      const x = col * dx + (row % 2 === 0 ? 0 : dx / 2);
      const y = row * dy;
      circles.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`);
    }
  }
  const square = (side: number, turn: number): string => {
    const pts: string[] = [];
    for (let i = 0; i < 4; i++) {
      const a = ((turn + i * 90) * Math.PI) / 180;
      const d = side / Math.SQRT2;
      pts.push(`${f(cx + d * Math.cos(a))},${f(cy + d * Math.sin(a))}`);
    }
    return `<polygon points="${pts.join(' ')}"/>`;
  };
  const rings = [40, 54, 66]
    .map((rad) => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${rad}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="${width}" height="${height}" fill="${ink}"/>
<clipPath id="inner"><rect x="${m + 10}" y="${m + 10}" width="${width - 2 * (m + 10)}" height="${height - 2 * (m + 10)}"/></clipPath>
<g clip-path="url(#inner)" fill="none" stroke="${line}" stroke-opacity="0.32" stroke-width="1">${circles.join('')}</g>
<rect x="${m}" y="${m}" width="${width - 2 * m}" height="${height - 2 * m}" fill="none" stroke="${line}" stroke-width="3"/>
<rect x="${m + 7}" y="${m + 7}" width="${width - 2 * (m + 7)}" height="${height - 2 * (m + 7)}" fill="none" stroke="${accent}" stroke-width="1.5"/>
<circle cx="${f(cx)}" cy="${f(cy)}" r="70" fill="${ink}" stroke="${accent}" stroke-width="2"/>
<g fill="none" stroke="${line}" stroke-width="2">${rings}</g>
<g fill="none" stroke="${line}" stroke-width="2.5" stroke-linejoin="miter">${square(86, 45)}${square(86, 0)}</g>
<circle cx="${f(cx)}" cy="${f(cy)}" r="9" fill="${accent}"/>
</svg>`;
}

export async function renderBack(width: number, height: number): Promise<Uint8Array> {
  const out = await sharp(Buffer.from(backSvg(width, height)), { density: 72 })
    .resize(width, height)
    .webp({ quality: 85, effort: 6 })
    .toBuffer();
  return new Uint8Array(out);
}
