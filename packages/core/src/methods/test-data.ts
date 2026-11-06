// Small inline fixtures for the adapter tests (not the real packs). Test support only.
import type { DeckManifest, Lenient, SpreadManifest } from '../packs/types.js';
import { adapterSpread } from './common.js';
import type { AdapterContext, MethodData, ReadingLike } from './types.js';

type Deck = Lenient<DeckManifest>;
type Card = Deck['cards'][number];

export function makeDeck(
  id: string,
  system: string,
  cards: Card[],
  orientation: Deck['orientation_model'] = { type: 'none' },
): Deck {
  return {
    schema: 'seshatlas/deck/v1',
    id,
    version: '1.0.0',
    name: { en: id },
    license: { spdx: 'CC0-1.0' },
    system,
    locales: ['en', 'zh-CN'],
    default_locale: 'en',
    structure: { type: 'freeform' },
    orientation_model: orientation,
    cards,
  };
}

export const NAMES = [
  ['Rider', '骑士'],
  ['Clover', '三叶草'],
  ['Ship', '船'],
  ['House', '房屋'],
  ['Tree', '树'],
  ['Clouds', '云'],
  ['Snake', '蛇'],
  ['Coffin', '棺材'],
  ['Bouquet', '花束'],
] as const;

/** Nine Lenormand cards, numbered 1 to 9 (enough for a 3x3 box). */
export const lenormandDeck = makeDeck(
  'len9',
  'lenormand',
  NAMES.map(([en, zh], i) => ({
    key: String(i + 1).padStart(2, '0'),
    canonical: `lenormand:${String(i + 1).padStart(2, '0')}`,
    number: i + 1,
    name: { en, 'zh-CN': zh },
  })),
);

export const lenormandRef = (n: number) => `len9/${String(n).padStart(2, '0')}`;

export function gridSpread(
  cols: number,
  rows: number,
  over: Partial<Lenient<SpreadManifest>> = {},
) {
  return adapterSpread({
    schema: 'seshatlas/spread/v1',
    id: `grid-${cols}x${rows}`,
    version: '1.0.0',
    name: { en: 'grid' },
    license: { spdx: 'CC0-1.0' },
    systems: ['lenormand'],
    layout: { type: 'grid', cols, rows, naming: 'r{row}c{col}' },
    allow_extra_cards: true,
    houses: { source: 'card_numbers' },
    positions: [],
    ...over,
  } as Lenient<SpreadManifest>);
}

export const placement = (
  card_ref: string,
  position_key: string | null,
  sequence: number,
  over: Partial<ReadingLike['placements'][number]> = {},
): ReadingLike['placements'][number] => ({
  role: 'position',
  position_key,
  card_ref,
  sequence,
  ...over,
});

export function makeReading(
  method: string,
  placements: ReadingLike['placements'],
  over: Partial<ReadingLike> = {},
): ReadingLike {
  return { method, deck_ref: null, spread_ref: null, cast: null, placements, ...over };
}

export const makeCtx = (decks: Deck[], over: Partial<AdapterContext> = {}): AdapterContext => ({
  decks: Object.fromEntries(decks.map((d) => [d.id, d])),
  ...over,
});

// ---- I Ching tables, built from the King Wen matrix (rows lower trigram, columns upper trigram) ----

const TRIGRAMS = [
  ['qian', [1, 1, 1], '乾', 'Heaven', '☰'],
  ['dui', [1, 1, 0], '兑', 'Lake', '☱'],
  ['li', [1, 0, 1], '离', 'Fire', '☲'],
  ['zhen', [1, 0, 0], '震', 'Thunder', '☳'],
  ['xun', [0, 1, 1], '巽', 'Wind', '☴'],
  ['kan', [0, 1, 0], '坎', 'Water', '☵'],
  ['gen', [0, 0, 1], '艮', 'Mountain', '☶'],
  ['kun', [0, 0, 0], '坤', 'Earth', '☷'],
] as const;

// Order of both axes: qian zhen kan gen kun xun li dui.
const AXIS = ['qian', 'zhen', 'kan', 'gen', 'kun', 'xun', 'li', 'dui'];
const KING_WEN = [
  [1, 34, 5, 26, 11, 9, 14, 43],
  [25, 51, 3, 27, 24, 42, 21, 17],
  [6, 40, 29, 4, 7, 59, 64, 47],
  [33, 62, 39, 52, 15, 53, 56, 31],
  [12, 16, 8, 23, 2, 20, 35, 45],
  [44, 32, 48, 18, 46, 57, 50, 28],
  [13, 55, 63, 22, 36, 37, 30, 49],
  [10, 54, 60, 41, 19, 61, 38, 58],
];
const trigramBits = (key: string) => [...(TRIGRAMS.find((t) => t[0] === key)?.[1] ?? [])];

/** Names for the hexagrams the golden tests print; every other row has none. */
const HEX_NAMES: Record<number, { zh: string; en: string }> = {
  1: { zh: '乾', en: 'The Creative (Heaven)' },
  2: { zh: '坤', en: 'The Receptive (Earth)' },
  44: { zh: '姤', en: 'Coming to Meet' },
};

export function ichingData(extra: Record<number, Record<string, unknown>> = {}): MethodData {
  const hexagrams = AXIS.flatMap((lower, r) =>
    AXIS.map((upper, c) => {
      const number = KING_WEN[r]?.[c] as number;
      const name = HEX_NAMES[number];
      return {
        number,
        canonical: `iching:hex:${String(number).padStart(2, '0')}`,
        ...(name && { name }),
        lines: [...trigramBits(lower), ...trigramBits(upper)],
        trigrams: { lower, upper },
        ...extra[number],
      };
    }),
  ).sort((a, b) => a.number - b.number);
  return {
    hexagrams,
    trigrams: TRIGRAMS.map(([key, lines, zh, en, symbol]) => ({
      key,
      name: { zh, en },
      symbol,
      lines,
    })),
  };
}
