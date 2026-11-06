// Lenormand adapter (SPEC §7.3, §12.7). Facts over the laid layout: who touches whom, where the
// significator sits, which house each card is in. Nothing here says what any of it means.
import { display } from '../bundle/text.js';
import type { I18N } from '../packs/types.js';
import { factsNote, positionCards, resolvePlacements, validateCards } from './common.js';
import {
  byCell,
  chebyshev,
  type GridCell,
  isAdjacent,
  isDiagonal,
  isKnight,
  layoutCells,
  manhattan,
} from './grid.js';
import type { FactPlacement, FactsInput, MethodAdapter, SpreadCell } from './types.js';

/** Two positions, the top-left one first. */
export type Pair = [string, string];

export interface LenormandCard {
  position: string;
  card_ref: string;
  /** The card's number in the deck (1 to 36), when the deck has one. */
  number: number | null;
  name: I18N | null;
  default_locale: string | null;
  row: number | null;
  col: number | null;
  /** House of the position (spread data: grand tableau house n is position n). */
  house: number | null;
}

export interface LenormandFacts {
  /** Extent of the spread's grid or line; null when the spread has no cells. */
  grid: { rows: number; cols: number } | null;
  /** Position cards in table order. */
  cards: LenormandCard[];
  /** Null when the person designated none: nothing is ever picked for them. */
  significator: {
    card_ref: string;
    name: I18N | null;
    default_locale: string | null;
    /** Where that card lies in the layout; null when it is not among the position cards. */
    position: string | null;
  } | null;
  /** Left/right and above/below neighbours; the upper or left card first. */
  adjacent: Pair[];
  /** Neighbours that touch at a corner; the upper card first. */
  diagonal: Pair[];
  /** A knight's move apart (two steps one way, one the other). */
  knight: Pair[];
  /**
   * Cards on opposite sides of the centre, equally far, in a straight line (row, column or
   * diagonal). The centre is the significator's cell when it is in the layout, else the grid centre.
   */
  mirror: {
    centre: { row: number; col: number; source: 'significator' | 'grid_centre' };
    /** The position at the centre when it is a whole cell that exists. */
    centre_position: string | null;
    pairs: Pair[];
  } | null;
  houses: { position: string; house: number; card_ref: string; number: number | null }[];
  /** Cards laid in the house of their own number (card n in house n). */
  own_house: string[];
  /** Of every other position card from the significator; empty without a significator in the layout. */
  distances: { position: string; chebyshev: number; manhattan: number }[];
}

const nameOf = (p: FactPlacement) => p.card?.name ?? null;
const localeOf = (p: FactPlacement) => p.card?.default_locale ?? null;

/** Pairs of cards satisfying `rel`, listed in table order, the top-left card first. */
function pairs(
  cells: readonly { position: string; cell: GridCell }[],
  rel: (a: GridCell, b: GridCell) => boolean,
) {
  const out: Pair[] = [];
  for (let i = 0; i < cells.length; i++)
    for (let j = i + 1; j < cells.length; j++) {
      const [p, q] = [cells[i], cells[j]];
      if (!p || !q || !rel(p.cell, q.cell)) continue;
      out.push(byCell(p.cell, q.cell) <= 0 ? [p.position, q.position] : [q.position, p.position]);
    }
  return out;
}

export function lenormandFacts(input: FactsInput): LenormandFacts {
  const placed = positionCards(input.placements).filter((p) => p.position_key);
  const cellOf = layoutCells(input.spread);
  const spreadAt = new Map<string, SpreadCell>(input.spread.map((p) => [p.key, p]));
  const cards: LenormandCard[] = placed.map((p) => {
    const key = p.position_key as string;
    const cell = cellOf.get(key);
    return {
      position: key,
      card_ref: p.card_ref,
      number: p.card?.number ?? null,
      name: nameOf(p),
      default_locale: localeOf(p),
      row: cell?.row ?? null,
      col: cell?.col ?? null,
      house: spreadAt.get(key)?.house ?? null,
    };
  });
  const gridCards = cards.flatMap((c) =>
    c.row !== null && c.col !== null
      ? [{ position: c.position, cell: { row: c.row, col: c.col } }]
      : [],
  );
  const extent = [...cellOf.values()];
  const grid = extent.length
    ? { rows: Math.max(...extent.map((c) => c.row)), cols: Math.max(...extent.map((c) => c.col)) }
    : null;

  // Several significator placements: the lowest sequence wins; none is ever chosen for the person.
  const sig = input.placements
    .filter((p) => p.role === 'significator')
    .sort((a, b) => a.sequence - b.sequence)[0];
  const sigCard = sig ? cards.find((c) => c.card_ref === sig.card_ref) : undefined;
  const sigCell =
    sigCard?.row != null && sigCard.col != null ? { row: sigCard.row, col: sigCard.col } : null;

  let mirror: LenormandFacts['mirror'] = null;
  if (grid) {
    // Doubled coordinates keep a centre between two cells (an even number of rows) exact.
    const centre = sigCell
      ? { row: sigCell.row, col: sigCell.col, source: 'significator' as const }
      : { row: (grid.rows + 1) / 2, col: (grid.cols + 1) / 2, source: 'grid_centre' as const };
    const [r2, c2] = [centre.row * 2, centre.col * 2];
    const mirrored = (a: GridCell, b: GridCell) => {
      if (a.row + b.row !== r2 || a.col + b.col !== c2 || (a.row === b.row && a.col === b.col))
        return false;
      const [dr, dc] = [Math.abs(a.row * 2 - r2), Math.abs(a.col * 2 - c2)];
      return dr === 0 || dc === 0 || dr === dc;
    };
    mirror = {
      centre,
      centre_position:
        [...cellOf].find(([, c]) => c.row === centre.row && c.col === centre.col)?.[0] ?? null,
      pairs: pairs(gridCards, mirrored),
    };
  }
  const sigPosition = sigCard && sigCell ? sigCard.position : null;
  return {
    grid,
    cards,
    significator: sig
      ? {
          card_ref: sig.card_ref,
          name: nameOf(sig),
          default_locale: localeOf(sig),
          position: sigPosition,
        }
      : null,
    adjacent: pairs(gridCards, isAdjacent),
    diagonal: pairs(gridCards, isDiagonal),
    knight: pairs(gridCards, isKnight),
    mirror,
    houses: cards.flatMap((c) =>
      c.house === null
        ? []
        : [{ position: c.position, house: c.house, card_ref: c.card_ref, number: c.number }],
    ),
    own_house: cards.filter((c) => c.house !== null && c.number === c.house).map((c) => c.position),
    distances:
      sigPosition && sigCell
        ? gridCards
            .filter((c) => c.position !== sigPosition)
            .map((c) => ({
              position: c.position,
              chebyshev: chebyshev(sigCell, c.cell),
              manhattan: manhattan(sigCell, c.cell),
            }))
        : [],
  };
}

/** Up to this many cards every pair is listed; a bigger layout lists the significator's only. */
const LIST_ALL_UP_TO = 12;

export function renderLenormandFacts(f: LenormandFacts, chain: readonly string[] = ['en']): string {
  const byPos = new Map(f.cards.map((c) => [c.position, c]));
  const nm = (position: string) => {
    const c = byPos.get(position);
    return `${(c && display(c.name, chain, c.default_locale)) ?? c?.card_ref ?? position} [${position}]`;
  };
  const sigPos = f.significator?.position ?? null;
  const all = f.cards.length <= LIST_ALL_UP_TO;
  const group = (label: string, ps: Pair[], sep: string) => {
    const shown = all ? ps : sigPos ? ps.filter((p) => p.includes(sigPos)) : [];
    const text = shown.map(([a, b]) => `${nm(a)} ${sep} ${nm(b)}`).join('; ');
    if (all) return `- ${label}: ${text || 'none'}.`;
    const rest = shown.length
      ? `; with the significator: ${text}`
      : sigPos
        ? '; none with the significator'
        : ' (not listed)';
    return `- ${label}: ${ps.length} in all${rest}.`;
  };
  const rowOf = (position: string) => byPos.get(position)?.row;
  const horizontal = f.adjacent.filter(([a, b]) => rowOf(a) === rowOf(b));
  const vertical = f.adjacent.filter(([a, b]) => rowOf(a) !== rowOf(b));
  const out = [
    `- Layout: ${f.grid ? `${f.grid.cols}×${f.grid.rows} grid` : 'no grid (adjacency is not computed)'}; ${f.cards.length} cards.`,
    f.significator
      ? `- Significator: ${
          sigPos
            ? nm(sigPos)
            : `${display(f.significator.name, chain, f.significator.default_locale) ?? f.significator.card_ref} (not in the layout)`
        }.`
      : '- Significator: none designated.',
  ];
  if (f.grid) {
    out.push(
      group('Side by side (left – right)', horizontal, '–'),
      group('Above and below', vertical, 'above'),
      group('Diagonal neighbours', f.diagonal, '–'),
      group("Knight's move (L-shape)", f.knight, '–'),
    );
    if (f.mirror) {
      const c = f.mirror.centre;
      const centre =
        c.source === 'significator' && sigPos
          ? `the significator ${nm(sigPos)}`
          : `the grid centre${f.mirror.centre_position ? ` (${f.mirror.centre_position})` : ''}`;
      out.push(group(`Mirrored around ${centre}`, f.mirror.pairs, '↔'));
    }
  }
  if (f.houses.length) {
    out.push(
      `- Houses (house: card): ${f.houses.map((h) => `${h.house}: ${nm(h.position)}`).join('; ')}.`,
    );
    out.push(
      `- Cards in the house of their own number: ${f.own_house.map(nm).join('; ') || 'none'}.`,
    );
  }
  if (f.distances.length)
    out.push(
      `- Distance from the significator (Chebyshev / Manhattan): ${f.distances
        .map((d) => `${nm(d.position)} ${d.chebyshev}/${d.manhattan}`)
        .join('; ')}.`,
    );
  return `${out.join('\n')}\n\n${factsNote()}`;
}

export const lenormand: MethodAdapter<LenormandFacts> = {
  id: 'lenormand',
  inputKind: 'cards',
  validate: (reading, ctx) => validateCards(reading, ctx, 'lenormand', { markSignificator: true }),
  derive: lenormandFacts,
  deriveFacts: (reading, ctx) =>
    lenormandFacts({
      placements: resolvePlacements(reading, ctx),
      spread: ctx.spread?.positions ?? [],
      cast: reading.cast,
      method: ctx.method ?? null,
    }),
  renderBundleSection: (_reading, facts, opts) => renderLenormandFacts(facts, opts.locale_chain),
  stats: { areAdjacent: isAdjacent },
};
