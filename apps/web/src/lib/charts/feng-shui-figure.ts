// The pure parts of the two Feng Shui pictures (MM.D, wave 1): which plates a chart holds, the marks of each figure with the text of
// their row of the table twin, and the choices a picture knows. No DOM and no i18n module: the words are core's own tables and the
// names come from the payload, so a mark says what its row says (names and numbers only, P2).
import type { FengShuiPayload } from '@seshatlas/core';
import {
  type FengShuiOrientation,
  type FengShuiPlateChoice,
  type FengShuiPlateInput,
  fengShuiCellKeys,
  fengShuiSectorKeys,
  fengShuiSectorPath,
  type Scene,
  sectorBox,
  walkNodes,
} from '@seshatlas/core/chartviz';
import type { MarkSpec } from './figure.js';

export type { FengShuiOrientation, FengShuiPlateChoice };
export const FENG_SHUI_VIEW_ORIENTATIONS = [
  'south_up',
  'north_up',
] as const satisfies readonly FengShuiOrientation[];
/** The kind a figure is saved as: the compass is `fengshui-mansions`, the plate `fengshui-plate`. */
export type FengShuiFigure = 'fengshui-mansions' | 'fengshui-plate';

/**
 * The figures a chart cannot draw, for the dialog: the compass needs the Kua block (a property has none), the plate needs the flying
 * stars or the annual plate. The dialog greys them out with the reason instead of asking the server for a picture it must refuse.
 */
export const figuresMissing = (
  p: Pick<FengShuiPayload, 'kua' | 'flying_stars' | 'annual'> | null,
): FengShuiFigure[] => [
  ...(p?.kua.status === 'ok' ? [] : (['fengshui-mansions'] as const)),
  ...(p?.flying_stars.status === 'ok' || p?.annual.status === 'ok'
    ? []
    : (['fengshui-plate'] as const)),
];

/**
 * The plates a chart holds, in the order the switch offers them: the flying stars (a facing), the annual plate (a typed year or date)
 * and the monthly plate (a typed date). A plate that is not in the chart is not offered: the typed note says why.
 */
export function platesOf(input: FengShuiPlateInput | null): FengShuiPlateChoice[] {
  if (!input) return [];
  return [
    ...(input.natal ? (['natal'] as const) : []),
    ...(input.annual ? (['annual'] as const) : []),
    ...(input.annual?.month ? (['monthly'] as const) : []),
  ];
}

/** The plate to draw: the one chosen when the chart holds it, else the first it holds (null when it holds none). */
export const effectivePlate = (
  asked: FengShuiPlateChoice,
  available: readonly FengShuiPlateChoice[],
): FengShuiPlateChoice | null => (available.includes(asked) ? asked : (available[0] ?? null));

const textOf = (scene: Pick<Scene, 'layers'>) => {
  const nodes = new Map<string, { title?: string | undefined; label?: string | undefined }>();
  for (const n of walkNodes(scene.layers)) nodes.set(n.key, n);
  return (key: string): string | undefined => {
    const n = nodes.get(key);
    return n ? (n.title ?? n.label) : undefined;
  };
};

/**
 * The focusable marks of the compass: the eight sectors in the payload's order (N to NW). A sector's text is its row of the mansions
 * table, `N, Sheng Qi (生气)`. The centre (Kua number, trigram, group) is not a mark: an arrow key could not lead to it, and every one
 * of its words is in the Kua table and in the Beginner legend.
 */
export function mansionsMarks(
  scene: Pick<Scene, 'layers'>,
  orientation: FengShuiOrientation,
): MarkSpec[] {
  const text = textOf(scene);
  return fengShuiSectorKeys().flatMap((key): MarkSpec[] => {
    const direction = key.slice(key.lastIndexOf('.') + 1) as Parameters<typeof sectorBox>[0];
    const label = text(key);
    return label === undefined
      ? []
      : [
          {
            key,
            label,
            box: sectorBox(direction, orientation),
            shape: { kind: 'path', d: fengShuiSectorPath(direction, orientation) },
          },
        ];
  });
}

/** The nine cells of the plate in the pack's drawing order; a cell's text is its row of the table, `SE, base 8, mountain 4, water 5`. */
export function plateMarks(
  scene: Pick<Scene, 'layers'>,
  input: Pick<FengShuiPlateInput, 'palaces'>,
): MarkSpec[] {
  const text = textOf(scene);
  return fengShuiCellKeys(input).flatMap((key): MarkSpec[] => {
    const label = text(key);
    return label === undefined ? [] : [{ key, label }];
  });
}

/**
 * The notes a scene writes under its picture (the layer `background` is not drawn on the page, so a note would be lost): which end is at
 * the top, the year read, the period and the direction of the flights, the annual line. One entry for each note, its wrapped lines
 * joined; names and numbers only.
 */
export function notesOf(scene: Pick<Scene, 'layers'>): string[] {
  const out = new Map<string, string[]>();
  for (const layer of scene.layers)
    if (layer.name === 'background')
      for (const n of walkNodes([layer]))
        if (n.type === 'text') {
          const note = n.key.replace(/\.\d+$/, '');
          out.set(note, [...(out.get(note) ?? []), n.text]);
        }
  return [...out.values()].map((lines) => lines.join(' '));
}
