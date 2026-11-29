// Maya bar-and-dot numerals 0 to 19 as scene geometry (MM.D slice D-1, docs/handoffs/mm-diagrams-status.md 3.1): a bar is a rect (5), a
// dot is a circle (1), zero is a shell path. No font, no glyph key, no new node type: the Unicode block U+1D2E0 is not in the outlined
// set. The rule is a fact (Wikipedia "Maya numerals"), the drawing here is our own and plain. The numeral is centred on (cx, cy), the
// dots in one row above the bars, as the Maya wrote them upward.
import type { GroupNode, SceneNode } from './scene.js';
import { circle, type Extra, group, round2 } from './western-parts.js';

/** Sizes in scene units: the widest numeral (a bar) is `barW`, the tallest (three bars and four dots) is `maxH`. */
export const MAYA_NUMERAL = {
  barW: 38,
  barH: 8,
  barGap: 3,
  dotR: 4,
  dotPitch: 9.5,
  /** From the bottom of the dots to the top of the first bar. */
  rowGap: 3,
  /** The shell: half width and half height. */
  shellRx: 17,
  shellRy: 9,
  /** A box that holds any numeral: the tallest is 3 bars and a row of dots, 41 units. */
  maxH: 41,
} as const;

/** The bars and dots of a value 0 to 19, or null for anything else (a numeral is never rounded, clamped or guessed). */
export function mayaNumeralParts(value: number): { bars: number; dots: number } | null {
  if (!Number.isInteger(value) || value < 0 || value > 19) return null;
  return { bars: Math.floor(value / 5), dots: value % 5 };
}

/** The height of the numeral of `value` (the shell for 0), or null outside 0 to 19. */
export function mayaNumeralHeight(value: number): number | null {
  const p = mayaNumeralParts(value);
  if (!p) return null;
  const m = MAYA_NUMERAL;
  if (value === 0) return 2 * m.shellRy;
  return (
    (p.dots ? 2 * m.dotR : 0) +
    (p.dots && p.bars ? m.rowGap : 0) +
    p.bars * m.barH +
    Math.max(0, p.bars - 1) * m.barGap
  );
}

/**
 * The numeral of `value` as a group of rects, circles and (for zero) paths, centred on (cx, cy); null outside 0 to 19. The children's keys
 * are `<key>.bar.<j>` (bottom first), `<key>.dot.<i>` (left first) and `<key>.shell`. `extra` is the group's (a role, a term, a label).
 */
export function mayaNumeral(
  key: string,
  value: number,
  cx: number,
  cy: number,
  extra: Extra = {},
): GroupNode | null {
  const p = mayaNumeralParts(value);
  const h = mayaNumeralHeight(value);
  if (!p || h === null) return null;
  const m = MAYA_NUMERAL;
  const children: SceneNode[] = [];
  if (value === 0) {
    const x0 = cx - m.shellRx;
    const x1 = cx + m.shellRx;
    const r2 = (n: number) => round2(n);
    children.push(
      {
        type: 'path',
        key: `${key}.shell`,
        d: `M${r2(x0)} ${r2(cy)}A${m.shellRx} ${m.shellRy} 0 1 1 ${r2(x1)} ${r2(cy)}A${m.shellRx} ${m.shellRy} 0 1 1 ${r2(x0)} ${r2(cy)}Z`,
        tone: 'ink',
        fill: 'face',
        width: 1.5,
        cap: 'round',
      },
      {
        type: 'path',
        key: `${key}.shell.fold`,
        d: [-8, 0, 8]
          .map(
            (dx) =>
              `M${r2(cx + dx)} ${r2(cy - 5)}Q${r2(cx + dx + 4)} ${r2(cy)} ${r2(cx + dx)} ${r2(cy + 5)}`,
          )
          .join(''),
        tone: 'ink',
        width: 1.25,
        cap: 'round',
      },
    );
  } else {
    let y = cy - h / 2;
    if (p.dots) {
      const dy = y + m.dotR;
      for (let i = 0; i < p.dots; i++)
        children.push({
          ...circle(
            `${key}.dot.${i + 1}`,
            { x: round2(cx + (i - (p.dots - 1) / 2) * m.dotPitch), y: round2(dy) },
            m.dotR,
            'ink',
            1,
          ),
          fill: 'ink',
        });
      y += 2 * m.dotR + (p.bars ? m.rowGap : 0);
    }
    // The bars from the bottom: the first bar is the lowest.
    for (let j = 0; j < p.bars; j++)
      children.push({
        type: 'rect',
        key: `${key}.bar.${p.bars - j}`,
        x: round2(cx - m.barW / 2),
        y: round2(y + j * (m.barH + m.barGap)),
        w: m.barW,
        h: m.barH,
        tone: 'ink',
        fill: 'ink',
        width: 1,
      });
  }
  return {
    ...group(key, children, { role: 'number', label: String(value), ...extra }),
    data: { value },
  };
}
