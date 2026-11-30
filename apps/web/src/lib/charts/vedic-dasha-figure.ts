// The pure parts of the Vedic dasha picture (MM.D, wave 2): which periods the keyboard visits and where an arrow key leads. No DOM and no
// i18n module: a mark says what its period says (`Level 1, Venus`), the words are core's own table.
import { type Scene, vedicDashaMarks, vedicDashaNavigate } from '@seshatlas/core/chartviz';
import type { MarkSpec } from './figure.js';

// shortcut: the keyboard visits the first-level periods only. Vimshottari at three levels draws 819 cells and a second-level one can be
// 1.5 px wide, too narrow for a focus ring; every period of every level is still read in the tab's own tables and by the pointer's tooltip.
// Upgrade: add level 2 with an exact hit shape for each narrow cell.
export const DASHA_KEYBOARD_LEVEL = 1;

/** The focusable marks of a dasha scene, level 1 left to right, and the arrow keys over exactly those. */
export function dashaMarks(scene: Pick<Scene, 'layers'>) {
  const marks = vedicDashaMarks(scene).filter((m) => m.level <= DASHA_KEYBOARD_LEVEL);
  const specs: MarkSpec[] = marks.map((m) => ({ key: m.key, label: m.label }));
  return { specs, navigate: vedicDashaNavigate(marks) };
}
