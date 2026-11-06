// The "no fonts" check of chart PNGs (ADR-0074), shared by the route test and scripts/docker-chart-png-smoke.mjs: take the LIVE-text
// SVG of a picture (it says where every word goes: x, y, size, anchor, text), then count, in the PNG made from the outlined
// twin, how much of each word's box is inked. A PNG made without a font would have empty boxes. Test helper only; never bundled.
import sharp from 'sharp';

export type TextBox = { text: string; x: number; y: number; w: number; h: number };

const CJK = /[⺀-鿿豈-﫿＀-￯]/;
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** The viewBox size of an SVG of ours: `viewBox="0 0 W H"`. */
export function viewSize(svg: string): { width: number; height: number } {
  const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!m) throw new Error('no viewBox');
  return { width: Number(m[1]), height: Number(m[2]) };
}

/** The boxes of the unrotated, readable-size `<text>` elements of a live-text SVG (a halo or a stroke makes no difference). */
export function textBoxes(liveSvg: string): TextBox[] {
  const boxes: TextBox[] = [];
  for (const m of liveSvg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
    const tag = m[1] ?? '';
    const text = (m[2] ?? '').replace(/&(?:amp|lt|gt|quot|#39);/g, '_');
    const size = Number(attr(tag, 'font-size'));
    if (attr(tag, 'transform') || !(size >= 8) || ![...text].some((c) => c !== ' ' && c !== '_'))
      continue;
    const x = Number(attr(tag, 'x'));
    const y = Number(attr(tag, 'y')) + Number(attr(tag, 'dy') ?? 0);
    // A deliberately small box (half a Latin letter, the middle band of the line) so the test never reads a neighbour's ink.
    const w = [...text].reduce((a, c) => a + (CJK.test(c) ? size : size * 0.45), 0);
    const anchor = attr(tag, 'text-anchor');
    const left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
    boxes.push({ text, x: left, y: y - 0.7 * size, w, h: 0.55 * size });
  }
  return boxes;
}

/** For each box, the share (0 to 1) of its pixels in `png` that are not the corner (paper) colour, or are opaque when the paper is clear. */
export async function inkShares(
  png: Buffer,
  view: { width: number; height: number },
  boxes: readonly TextBox[],
): Promise<number[]> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const k = info.width / view.width;
  const at = (px: number, py: number) => (py * info.width + px) * 4;
  // The paper is read a few pixels in (the very corner pixel can be a little transparent where the edge is not on a pixel).
  const p0 = at(4, 4);
  const [pr = 0, pg = 0, pb = 0, pa = 0] = data.subarray(p0, p0 + 4);
  const clear = pa < 128;
  const inked = (i: number) =>
    clear
      ? (data[i + 3] ?? 0) > 128
      : Math.abs((data[i] ?? 0) - pr) +
          Math.abs((data[i + 1] ?? 0) - pg) +
          Math.abs((data[i + 2] ?? 0) - pb) >
        60;
  return boxes.map((b) => {
    const x0 = Math.max(0, Math.floor(b.x * k));
    const x1 = Math.min(info.width, Math.ceil((b.x + b.w) * k));
    const y0 = Math.max(0, Math.floor(b.y * k));
    const y1 = Math.min(info.height, Math.ceil((b.y + b.h) * k));
    let n = 0;
    let total = 0;
    for (let py = y0; py < y1; py++)
      for (let px = x0; px < x1; px++) {
        total++;
        if (inked(at(px, py))) n++;
      }
    return total === 0 ? 0 : n / total;
  });
}
