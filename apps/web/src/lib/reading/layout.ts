// Spread geometry for drawing (SPEC §6.5, packs handoff): free layouts give each card's centre as
// fractions of the layout and a width as a fraction of the layout width; grid layouts give rows and
// columns; anything else is laid out in rows. Card height = width * 600 / 346 (the card ratio).
import type { PositionView, SpreadDetail } from '@seshatlas/core';

export const CARD_RATIO = 600 / 346;
export const DEFAULT_CARD_WIDTH = 0.12;
/** Drawing width in SVG user units; height follows the layout's aspect. */
export const VIEW_W = 1000;

export interface Slot {
  key: string;
  order: number;
  label: string;
  position: PositionView;
  /** Centre and size in SVG units. */
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotation: number;
}

export interface Geometry {
  width: number;
  height: number;
  slots: Slot[];
}

const PAD = 0.04;

export function layoutGeometry(spread: Pick<SpreadDetail, 'layout' | 'positions'>): Geometry {
  const positions = [...spread.positions].sort((a, b) => a.order - b.order);
  const free =
    spread.layout.type === 'free' && positions.every((p) => p.x !== null && p.y !== null);
  if (free) {
    const aspect = spread.layout.aspect ?? 1;
    const width = VIEW_W;
    const height = VIEW_W / aspect;
    return {
      width,
      height,
      slots: positions.map((p) => {
        const w = (p.w ?? DEFAULT_CARD_WIDTH) * width;
        return {
          key: p.key,
          order: p.order,
          label: p.label,
          position: p,
          cx: (p.x as number) * width,
          cy: (p.y as number) * height,
          w,
          h: w * CARD_RATIO,
          rotation: p.rotation,
        };
      }),
    };
  }

  const gridded = positions.every((p) => p.row !== null && p.col !== null);
  const cols = gridded
    ? Math.max(spread.layout.cols ?? 0, ...positions.map((p) => p.col as number))
    : Math.min(positions.length, 7) || 1;
  const rows = gridded
    ? Math.max(spread.layout.rows ?? 0, ...positions.map((p) => p.row as number))
    : Math.ceil(positions.length / cols) || 1;
  const cell = VIEW_W / cols;
  const w = cell * (1 - 2 * PAD - 0.08);
  const h = w * CARD_RATIO;
  const rowH = h + cell * 0.2;
  return {
    width: VIEW_W,
    height: rows * rowH,
    slots: positions.map((p, i) => {
      const col = gridded ? (p.col as number) : (i % cols) + 1;
      const row = gridded ? (p.row as number) : Math.floor(i / cols) + 1;
      return {
        key: p.key,
        order: p.order,
        label: p.label,
        position: p,
        cx: (col - 0.5) * cell,
        cy: (row - 0.5) * rowH,
        w,
        h,
        rotation: p.rotation,
      };
    }),
  };
}

/** Breaks a card name into at most `max` lines of roughly `perLine` characters (SVG has no wrapping). */
export function wrapName(name: string, perLine: number, max = 3): string[] {
  const words = name.split(/\s+/).filter(Boolean);
  // CJK names have no spaces: break by characters.
  if (words.length <= 1 && name.length > perLine) {
    const out: string[] = [];
    for (let i = 0; i < name.length && out.length < max; i += perLine)
      out.push(name.slice(i, i + perLine));
    return out;
  }
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line && `${line} ${word}`.length > perLine) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > max)
    return [
      ...lines.slice(0, max - 1),
      `${lines
        .slice(max - 1)
        .join(' ')
        .slice(0, perLine - 1)}…`,
    ];
  return lines;
}
