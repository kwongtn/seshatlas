// How a spread position is named to a person or a screen reader. Listed positions keep their label
// ("Past"); Grand Tableau cells are houses ("House 12, Birds": the Lenormand card of that number
// names the house); other generated cells say where they are. Display only.
import type { DeckDetail, PositionView } from '@seshatlas/core';
import { t } from '../i18n/index.svelte.js';

type Named = Pick<PositionView, 'key' | 'order' | 'label'> &
  Partial<Pick<PositionView, 'row' | 'col' | 'house' | 'generated'>>;

/** The name of house `n` in this deck: the Lenormand card with that number; undefined elsewhere. */
export function houseNamer(deck: Pick<DeckDetail, 'system' | 'cards'> | null | undefined) {
  if (deck?.system !== 'lenormand') return undefined;
  const names = new Map(deck.cards.flatMap((c) => (c.number === null ? [] : [[c.number, c.name]])));
  return (n: number) => names.get(n);
}

/** "Past", "House 12, Birds", "Row 2, column 3", "Card 4". */
export function positionName(p: Named, houseName?: (n: number) => string | undefined): string {
  if (p.house != null) {
    const name = houseName?.(p.house);
    return name
      ? t('layout.house', { house: p.house, name })
      : t('layout.houseOnly', { house: p.house });
  }
  if (p.label !== p.key) return p.label;
  const line = /^line-(\d+)$/.exec(p.key);
  if (line) return t('layout.lineCard', { n: Number(line[1]) });
  if (p.row != null && p.col != null) return t('layout.cell', { row: p.row, col: p.col });
  return p.label;
}

/** Like `positionName`, with the order in front ("1. Past"); houses already carry their number. */
export function positionWhere(p: Named, houseName?: (n: number) => string | undefined): string {
  const name = positionName(p, houseName);
  return p.house != null ? name : t('layout.position', { order: p.order, label: name });
}
