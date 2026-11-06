// The pure parts of the interaction of the 八字 pictures (ADR-0070): the keys of the marks, the text of a mark (the row of
// the table twin) and where an arrow key leads. No DOM; SceneFigure (figure.ts) supplies the rest of the behaviour.
import type { Direction } from './figure.js';

export const POSITIONS = ['year', 'month', 'day', 'hour'] as const;
export type Position = (typeof POSITIONS)[number];
export const pillarKey = (k: Position) => `bazi.pillar.${k}`;
export const cycleKey = (i: number) => `bazi.dayun.${i}`;
export const bodyKey = (id: string) => `bazi.sky.body.${id}`;

// shortcut: the luck strip is two rows of five and shows at most ten cycles in core (`chartviz/bazi.ts`); mirrored here, not read
// from the scene. Change both together, or let core attach the row and column to a cycle.
export const CYCLES_PER_ROW = 5;
export const CYCLES_SHOWN = 10;

/** A row of the table twin as the phone blocks write it: a title, what stands beside it, and labelled values. */
export type RowCard = {
  title: string;
  side?: string | undefined;
  rows: readonly (readonly [label: string, value: string, plain?: boolean])[];
};

/** The text of a mark: the row of the table twin, e.g. `年柱 · year 庚辰: 十神 ...; 藏干 ...`. */
export const rowText = (c: RowCard): string =>
  `${c.title}${c.side ? ` ${c.side}` : ''}${c.rows.length ? `: ${c.rows.map(([k, v]) => `${k} ${v}`).join('; ')}` : ''}`;

/** Left, Right, Home and End along one row of marks (the ends stay); null for any other direction. */
export function alongRow(row: readonly string[], active: string, d: Direction): string | null {
  const i = row.indexOf(active);
  if (i < 0) return null;
  if (d === 'Left') return row[Math.max(0, i - 1)] ?? active;
  if (d === 'Right') return row[Math.min(row.length - 1, i + 1)] ?? active;
  if (d === 'Home') return row[0] ?? active;
  if (d === 'End') return row[row.length - 1] ?? active;
  return null;
}

/**
 * The pillars picture: Left and Right go along the pillars in the order they are drawn (so a right-to-left chart follows what
 * the eye sees) or along the 大运 strip, Home and End to the first and last of that row; Down from a pillar goes to the cycle of
 * the first row under it, Up from the first row of cycles to the pillar above it, and the strip's two rows lie one above the
 * other. `centre` is the horizontal middle of a mark in scene units. Anywhere else a key stays where it is.
 */
export function pillarsNavigate(
  pillars: readonly string[],
  cycles: readonly string[],
  centre: (key: string) => number,
) {
  const nearest = (keys: readonly string[], x: number) =>
    keys.reduce(
      (best, k) => (Math.abs(centre(k) - x) < Math.abs(centre(best) - x) ? k : best),
      keys[0] as string,
    );
  return (active: string, d: Direction): string => {
    const onPillars = pillars.includes(active);
    const row = onPillars ? pillars : cycles;
    const along = alongRow(row, active, d);
    if (along !== null) return along;
    if (!onPillars && !cycles.includes(active)) return active;
    const i = cycles.indexOf(active);
    if (d === 'Down')
      return onPillars
        ? cycles.length
          ? nearest(cycles.slice(0, CYCLES_PER_ROW), centre(active))
          : active
        : (cycles[i + CYCLES_PER_ROW] ?? active);
    if (d === 'Up' && !onPillars)
      return i >= CYCLES_PER_ROW
        ? (cycles[i - CYCLES_PER_ROW] as string)
        : nearest(pillars, centre(active));
    return active;
  };
}

/** The sky ring: marks follow the longitude, Left and Right go to the previous and the next, Up and Down stay. */
export const skyNavigate =
  (order: readonly string[]) =>
  (active: string, d: Direction): string =>
    alongRow(order, active, d) ?? active;
