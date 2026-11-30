// The pure parts of the Hebrew year picture (MM.D, wave 2): the marks (the months of the ring in the order of the calendar, then the 49 days
// of the count when the date is in it), where an arrow key leads, and nothing else: the words are core's own table and the names come from
// the payload, so a mark says what its row says (names and numbers only, P2).
import {
  type HebrewYearInput,
  hebrewMonthBox,
  hebrewMonthPath,
  type Scene,
  walkNodes,
} from '@seshatlas/core/chartviz';
import type { Direction, MarkSpec } from './figure.js';

const monthKey = (n: number) => `hebrew.month.${n}`;
const omerKey = (n: number) => `hebrew.omer.${n}`;
export const HEBREW_STATE_KEY = 'hebrew.state';

const textOf = (scene: Pick<Scene, 'layers'>) => {
  const nodes = new Map<string, string>();
  for (const n of walkNodes(scene.layers)) if (n.type === 'g' && n.label) nodes.set(n.key, n.label);
  return (key: string) => nodes.get(key);
};

/**
 * The focusable marks: the months in the order of the year (a month's box and exact shape are its ring segment) and, only when the date is
 * a day of the count, the 49 cells of the grid in the order of the count. The typed state is the one mark of its frame.
 */
export function hebrewMarks(scene: Pick<Scene, 'layers'>, input: HebrewYearInput): MarkSpec[] {
  const text = textOf(scene);
  if (input.kind === 'state') {
    const label = text(HEBREW_STATE_KEY);
    return label === undefined ? [] : [{ key: HEBREW_STATE_KEY, label }];
  }
  const n = input.months.length;
  const marks: MarkSpec[] = [];
  for (let i = 0; i < n; i++) {
    const label = text(monthKey(i + 1));
    if (label !== undefined)
      marks.push({
        key: monthKey(i + 1),
        label,
        box: hebrewMonthBox(i, n),
        shape: { kind: 'path', d: hebrewMonthPath(i, n) },
      });
  }
  if (input.omer)
    for (let k = 1; k <= 49; k++) {
      const label = text(omerKey(k));
      if (label !== undefined) marks.push({ key: omerKey(k), label });
    }
  return marks;
}

/**
 * Where an arrow key leads. The ring: Right and Down go to the next month, Left and Up to the one before; Down from the last month leads
 * into the count (day 1) and Up from the first row of the count back to the last month. The grid: the arrows move by the cell, a key at
 * an edge stays. Home is the first month and End the last cell shown.
 */
export function hebrewNavigate(input: HebrewYearInput) {
  const months = input.kind === 'year' ? input.months.length : 0;
  const counted = input.kind === 'year' && input.omer !== null;
  return (active: string, d: Direction): string => {
    if (d === 'Home') return input.kind === 'year' ? monthKey(1) : HEBREW_STATE_KEY;
    if (d === 'End')
      return input.kind !== 'year' ? HEBREW_STATE_KEY : counted ? omerKey(49) : monthKey(months);
    const m = /^hebrew\.month\.(\d+)$/.exec(active);
    if (m) {
      const n = Number(m[1]);
      if (d === 'Left' || d === 'Up') return n > 1 ? monthKey(n - 1) : active;
      if (n < months) return monthKey(n + 1);
      return d === 'Down' && counted ? omerKey(1) : active;
    }
    const o = /^hebrew\.omer\.(\d+)$/.exec(active);
    if (o) {
      const k = Number(o[1]);
      if (d === 'Left') return k % 7 !== 1 ? omerKey(k - 1) : active;
      if (d === 'Right') return k % 7 !== 0 ? omerKey(k + 1) : active;
      if (d === 'Down') return k + 7 <= 49 ? omerKey(k + 7) : active;
      return k > 7 ? omerKey(k - 7) : monthKey(months);
    }
    return active;
  };
}
