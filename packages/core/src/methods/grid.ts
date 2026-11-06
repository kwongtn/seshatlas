// Grid geometry shared by the Lenormand adapter and the Lenormand statistics (SPEC §5.14, §12.7).
// Cells are 1-based {row, col}; "left" is a smaller column, "above" a smaller row.
import type { SpreadCell } from './types.js';

export interface GridCell {
  row: number;
  col: number;
}

/** Chebyshev distance: king moves, diagonals count as one step. */
export const chebyshev = (a: GridCell, b: GridCell) =>
  Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));

/** Manhattan distance: orthogonal steps only. */
export const manhattan = (a: GridCell, b: GridCell) =>
  Math.abs(a.row - b.row) + Math.abs(a.col - b.col);

/** Left/right or above/below neighbours. */
export const isAdjacent = (a: GridCell, b: GridCell) => manhattan(a, b) === 1;

/** Touching at a corner. */
export const isDiagonal = (a: GridCell, b: GridCell) =>
  Math.abs(a.row - b.row) === 1 && Math.abs(a.col - b.col) === 1;

/** A knight's move: two steps one way, one the other. */
export const isKnight = (a: GridCell, b: GridCell) => {
  const [dr, dc] = [Math.abs(a.row - b.row), Math.abs(a.col - b.col)];
  return (dr === 1 && dc === 2) || (dr === 2 && dc === 1);
};

/** Top-left first, so a pair is always listed the same way round. */
export const byCell = (a: GridCell, b: GridCell) => a.row - b.row || a.col - b.col;

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

/**
 * Where each position of a spread sits: its grid `row`/`col`, else (a line such as `lenormand-line` or
 * `three-card`, every position at the same `y`) row 1 and column = rank by `x`, else nothing.
 */
export function layoutCells(positions: readonly SpreadCell[]): Map<string, GridCell> {
  const out = new Map<string, GridCell>();
  for (const p of positions)
    if (isInt(p.row) && isInt(p.col)) out.set(p.key, { row: p.row, col: p.col });
  if (out.size || !positions.length) return out;
  const y = positions[0]?.y;
  if (typeof y !== 'number' || !positions.every((p) => p.y === y)) return out;
  [...positions]
    .sort((a, b) => (a.x ?? a.order) - (b.x ?? b.order) || a.order - b.order)
    .forEach((p, i) => {
      out.set(p.key, { row: 1, col: i + 1 });
    });
  return out;
}
