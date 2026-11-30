// The pure parts of the Western elements and modalities grid (MM.D, wave 3): the twelve cells as marks, the arrow keys over the four by
// three grid, and the rows of the table twin. No DOM and no i18n module: the words are core's own table, so a mark says what its row says
// (names and numbers only, P2). No total of any kind: not of a row, a column or the whole grid.
import {
  type Scene,
  WESTERN_ELEMENTS,
  WESTERN_MODALITIES,
  type WesternCountsInput,
  type WesternCountsStrings,
  walkNodes,
  westernCountsRows,
} from '@seshatlas/core/chartviz';
import type { Direction, MarkSpec } from './figure.js';

/** The twelve cells in reading order: a row for each element (fire, earth, air, water), a column for each modality (cardinal, fixed, mutable). */
export const COUNTS_CELL_KEYS: readonly string[] = WESTERN_ELEMENTS.flatMap((e) =>
  WESTERN_MODALITIES.map((m) => `western.counts.cell.${e}.${m}`),
);
const COLUMNS = WESTERN_MODALITIES.length;

/** The focusable marks: the twelve cells, each with the text of its row (`Fire, Cardinal: 3`). A cell has a frame rectangle, so it needs no box. */
export function countsMarks(scene: Pick<Scene, 'layers'>): MarkSpec[] {
  const text = new Map<string, string>();
  for (const n of walkNodes(scene.layers))
    if (n.type === 'g') text.set(n.key, n.title ?? n.label ?? n.key);
  return COUNTS_CELL_KEYS.flatMap((key) => {
    const label = text.get(key);
    return label === undefined ? [] : [{ key, label }];
  });
}

/**
 * Where an arrow key leads on the grid: Left and Right along a row (the modalities), Up and Down along a column (the elements); a key at
 * an edge stays (no wrap); Home is the first cell and End the last. A key that is not a cell stays where it is.
 */
export function countsNavigate(active: string, d: Direction): string {
  const at = COUNTS_CELL_KEYS.indexOf(active);
  if (at < 0) return active;
  if (d === 'Home') return COUNTS_CELL_KEYS[0] as string;
  if (d === 'End') return COUNTS_CELL_KEYS[COUNTS_CELL_KEYS.length - 1] as string;
  const col = at % COLUMNS;
  const to =
    d === 'Left'
      ? col > 0
        ? at - 1
        : at
      : d === 'Right'
        ? col < COLUMNS - 1
          ? at + 1
          : at
        : d === 'Up'
          ? at - COLUMNS
          : at + COLUMNS;
  return COUNTS_CELL_KEYS[to] ?? active;
}

/** The table twin: the head is the elements column name and the three modality names; a row for each element with one count in each cell. */
export type CountsTable = { head: string[]; rows: string[][] };

export function countsTable(
  input: WesternCountsInput,
  words: Pick<WesternCountsStrings, 'elementsAxis' | 'elements' | 'modalities'>,
): CountsTable | null {
  if (input.status !== 'ok') return null;
  return {
    head: [words.elementsAxis, ...WESTERN_MODALITIES.map((m) => words.modalities[m])],
    rows: westernCountsRows(input).map((r) => [
      words.elements[r.element],
      ...r.cells.map((c) => String(c.count)),
    ]),
  };
}
