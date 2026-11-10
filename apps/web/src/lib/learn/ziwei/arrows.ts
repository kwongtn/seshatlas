// The 四化 arrows of a layer (plan 5.2, 7): from the layer's 命宫 palace to the palace holding each of the four stars, in the fixed order
// 禄 -> 权 -> 科 -> 忌, numbered 1 to 4. Geometry only, from the M7 grid's own constants; the data (which star flies where) comes from
// the flow. A lab-local overlay (ADR-0096 A7 is not adopted): it is drawn over the existing picture, not inside the builder.
// The look carries every distinction without colour: the number, the label, the dash and the weight (the same table the M7 飞化 lines use).
import {
  TONE_PALETTE,
  ZIWEI_CELL_H,
  ZIWEI_CELL_W,
  ZIWEI_PALACE_CELL,
} from '@seshatlas/core/chartviz';
import type { Landing } from './payload.js';

/** The width and dash of each kind (the M7 飞化 table): 禄 plain, 权 long dashes, 科 dots, 忌 heavy. */
export const ARROW_STYLE = {
  lu: { width: 2, dash: undefined },
  quan: { width: 2, dash: [9, 4] },
  ke: { width: 2, dash: [2, 4] },
  ji: { width: 3.5, dash: undefined },
} as const;

/** One arrow's draw-on takes this long; the four go one after the other (about a second). */
export const ARROW_MS = 250;
export const ARROW_COUNT = 4;

const r2 = (x: number) => Math.round(x * 100) / 100 + 0;

/** The middle of a palace's cell in the picture's units. */
export function palaceCentre(index: number): { x: number; y: number } {
  const [row, col] = ZIWEI_PALACE_CELL[index] ?? [1, 1];
  return {
    x: (col - 1) * ZIWEI_CELL_W + ZIWEI_CELL_W / 2,
    y: (row - 1) * ZIWEI_CELL_H + ZIWEI_CELL_H / 2,
  };
}

export interface ArrowShape {
  /** 1 to 4:禄 权 科 忌. */
  n: number;
  kind: Landing['kind'];
  /** The palace the arrow starts from (the layer's 命宫) and the one it lands in (natal palace indexes). */
  origin: number;
  to: number;
  /** The star lands in the layer's own 命宫 palace (自化): a ring, not a line. */
  self: boolean;
  line?: { x1: number; y1: number; x2: number; y2: number };
  /** The head: three points `x,y x,y x,y`, tip last. */
  head?: string;
  ring?: { cx: number; cy: number; r: number };
  /** The number badge. */
  badge: { x: number; y: number };
  /** The text label next to the end of the arrow. */
  label: { x: number; y: number; anchor: 'start' | 'middle' | 'end' };
  width: number;
  dash: readonly number[] | undefined;
}

const HEAD = { length: 13, half: 5 };
const BADGE_R = 9;

/** The arrows of a layer whose 命宫 is palace `origin`. A star the chart lacks has no arrow (the table says so). */
export function arrowShapes(origin: number, landings: readonly Landing[]): ArrowShape[] {
  const from = palaceCentre(origin);
  const out: ArrowShape[] = [];
  landings.forEach((l, k) => {
    if (l.palace === null) return;
    const style = ARROW_STYLE[l.kind];
    const n = k + 1;
    const common = { n, kind: l.kind, origin, to: l.palace, width: style.width, dash: style.dash };
    if (l.self) {
      const r = 18 + k * 5;
      out.push({
        ...common,
        self: true,
        ring: { cx: r2(from.x), cy: r2(from.y), r },
        badge: { x: r2(from.x - r), y: r2(from.y) },
        label: { x: r2(from.x), y: r2(from.y - r - 6), anchor: 'middle' },
      });
      return;
    }
    const target = palaceCentre(l.palace);
    // Four arrows to the same palace must not lie on top of each other: each end is shifted by its number.
    const tip = { x: target.x + (k - 1.5) * 14, y: target.y + (k - 1.5) * 9 };
    const dx = tip.x - from.x;
    const dy = tip.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const base = { x: tip.x - ux * HEAD.length, y: tip.y - uy * HEAD.length };
    // The badges sit at different distances along the lines so that four arrows from one palace keep their numbers apart.
    const t = 0.28 + 0.1 * k;
    out.push({
      ...common,
      self: false,
      line: { x1: r2(from.x), y1: r2(from.y), x2: r2(base.x), y2: r2(base.y) },
      head: [
        `${r2(tip.x)},${r2(tip.y)}`,
        `${r2(base.x - uy * HEAD.half)},${r2(base.y + ux * HEAD.half)}`,
        `${r2(base.x + uy * HEAD.half)},${r2(base.y - ux * HEAD.half)}`,
      ].join(' '),
      badge: { x: r2(from.x + dx * t), y: r2(from.y + dy * t) },
      label: {
        x: r2(tip.x + ux * 4),
        y: r2(tip.y + uy * 4 + (uy >= 0 ? 12 : -4)),
        anchor: ux >= 0.3 ? 'start' : ux <= -0.3 ? 'end' : 'middle',
      },
    });
  });
  return out;
}

export { BADGE_R };

/**
 * How much of each arrow is drawn `elapsedMs` after the layer changed: arrow 1 grows over the first quarter second, then 2, 3 and 4,
 * so they appear in the order 禄 权 科 忌. Reduced motion: all four whole at once, numbered (no animation at all). Pure.
 */
export function arrowProgress(elapsedMs: number, reduced: boolean): number[] {
  return Array.from({ length: ARROW_COUNT }, (_, k) =>
    reduced ? 1 : Math.min(1, Math.max(0, (elapsedMs - k * ARROW_MS) / ARROW_MS)),
  );
}

/** The time at which the last arrow is whole. */
export const ARROW_TOTAL_MS = ARROW_MS * ARROW_COUNT;

/**
 * The arrows as an SVG fragment (all four whole, literal colours of the light theme): what the golden files hold and what the overlay
 * draws at rest, so a test can hold the two to the same geometry. Not used by the page.
 */
export function arrowsSvg(
  shapes: readonly ArrowShape[],
  label: (kind: ArrowShape['kind']) => string,
): string {
  const out: string[] = ['<g data-layer="learn-arrows" aria-hidden="true">'];
  for (const s of shapes) {
    const c = TONE_PALETTE[`mutagen.${s.kind}`].light;
    const dash = s.dash ? ` stroke-dasharray="${s.dash.join(' ')}"` : '';
    out.push(`<g data-arrow="${s.n}" data-kind="${s.kind}">`);
    if (s.ring)
      out.push(
        `<circle cx="${s.ring.cx}" cy="${s.ring.cy}" r="${s.ring.r}" fill="none" stroke="${c}" stroke-width="${s.width}"${dash}/>`,
      );
    if (s.line)
      out.push(
        `<line x1="${s.line.x1}" y1="${s.line.y1}" x2="${s.line.x2}" y2="${s.line.y2}" stroke="${c}" stroke-width="${s.width}"${dash}/>`,
      );
    if (s.head) out.push(`<polygon points="${s.head}" fill="${c}" stroke="${c}"/>`);
    out.push(
      `<circle cx="${s.badge.x}" cy="${s.badge.y}" r="${BADGE_R}" fill="#ffffff" stroke="${c}" stroke-width="1.5"/>`,
      `<text x="${s.badge.x}" y="${r2(s.badge.y + 4.2)}" text-anchor="middle" font-size="12" font-weight="700">${s.n}</text>`,
      `<text x="${s.label.x}" y="${s.label.y}" text-anchor="${s.label.anchor}" font-size="13" font-weight="700">${s.n} ${label(s.kind)}</text>`,
      '</g>',
    );
  }
  out.push('</g>');
  return out.join('\n');
}
