// How a card is drawn on screen for its stored rotation: binary decks flip, banded and continuous
// decks tilt by the recorded degrees, `none` decks never turn. Display only; the record keeps degrees.
import type { OrientationModel } from '@seshatlas/core';

export function visualRotation(
  model: OrientationModel | null | undefined,
  rotationDeg: number,
): number {
  if (!model || model.type === 'none') return 0;
  if (model.type === 'binary') return rotationDeg >= 90 && rotationDeg < 270 ? 180 : 0;
  return rotationDeg;
}
