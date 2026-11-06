// Type-ahead over a deck: every locale's names, canonical keys, card keys, numbers (arabic and
// roman) and short codes ("3c" Three of Cups, "qs" Queen of Swords, "18" The Moon; Lenormand "12" or its
// playing-card inset "9h"; runes by glyph or letter). Results only
// ever answer what the person typed; an empty query matches nothing.
import type { CardView } from '@seshatlas/core';

export interface IndexedCard {
  card: CardView;
  order: number;
  /** Lowercased, accent-free names in every locale. */
  names: string[];
  /** Word tokens from names, keys and canonical keys. */
  tokens: string[];
  /** Exact-match codes: numbers, roman numerals, rank+suit shorthands. */
  codes: Set<string>;
}

export function normalize(s: string): string {
  return s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’'`]/g, '').trim();
}

const ROMAN: [number, string][] = [
  [10, 'x'],
  [9, 'ix'],
  [5, 'v'],
  [4, 'iv'],
  [1, 'i'],
];
function roman(n: number): string {
  let out = '';
  let left = n;
  for (const [v, s] of ROMAN) {
    while (left >= v) {
      out += s;
      left -= v;
    }
  }
  return out;
}

const COURT: Record<string, string[]> = {
  page: ['p', 'pg'],
  knight: ['n', 'kn'],
  queen: ['q'],
  king: ['k'],
};

/** Rank shorthands of a playing-card rank ("a" -> a, ace, 1; "q" -> q; "10" -> 10). */
function rankCodes(rank: string): string[] {
  const n = Number.parseInt(rank, 10);
  if (Number.isFinite(n)) return [String(n), ...(n === 1 ? ['a', 'ace'] : [])];
  return rank === 'a' ? ['a', 'ace', '1'] : (COURT[rank] ?? [rank[0] as string]);
}

function addRankSuit(codes: Set<string>, rank: string, suit: string) {
  const s = suit[0] as string;
  for (const r of rankCodes(rank.toLowerCase())) {
    codes.add(`${r}${s}`);
    codes.add(`${r} ${s}`);
  }
}

function codesFor(card: CardView): Set<string> {
  const codes = new Set<string>();
  const number = card.number;
  if (number !== null && (card.arcana === 'major' || (!card.arcana && !card.suit))) {
    // Tarot majors and numbered decks (Lenormand houses 1..36, runes in futhark order).
    codes.add(String(number));
    codes.add(String(number).padStart(2, '0'));
    if (card.arcana === 'major' && number > 0) codes.add(roman(number));
  }
  if (card.suit && card.rank) addRankSuit(codes, card.rank, card.suit);
  // Lenormand cards name the playing card in their corner ("9h" for the Rider, "kd" for the Scythe).
  const inset = card.correspondences.inset;
  if (typeof inset === 'string') {
    const dash = inset.lastIndexOf('-');
    if (dash > 0) addRankSuit(codes, inset.slice(dash + 1), inset.slice(0, dash));
  }
  // Runes: the glyph, and the sound's letter ("f" for Fehu).
  for (const k of ['glyph', 'sound'] as const) {
    const v = card.correspondences[k];
    if (typeof v === 'string' && v) {
      codes.add(v.toLowerCase());
      codes.add(normalize(v));
    }
  }
  // Jokers: "jr" and "jb" (the red and the black).
  if (card.key.startsWith('joker-')) codes.add(`j${card.key.slice('joker-'.length)[0]}`);
  return codes;
}

export function indexDeck(cards: readonly CardView[]): IndexedCard[] {
  return cards.map((card, order) => {
    const names = [...new Set([card.name, ...Object.values(card.name_i18n)].map(normalize))];
    const tokens = new Set<string>();
    for (const name of names) for (const w of name.split(/[\s,.:/()-]+/)) if (w) tokens.add(w);
    for (const part of [card.key, card.canonical ?? ''].join(' ').split(/[\s:/-]+/)) {
      if (!part) continue;
      tokens.add(part);
      const n = Number.parseInt(part, 10);
      if (/^\d+$/.test(part) && Number.isFinite(n)) tokens.add(String(n));
    }
    return { card, order, names, tokens: [...tokens], codes: codesFor(card) };
  });
}

/** "7♥" is typed as "7h": the four suit symbols stand for their letters. */
const withSuitLetters = (q: string) =>
  q.replace(/[♥♡]/g, 'h').replace(/[♦♢]/g, 'd').replace(/[♣♧]/g, 'c').replace(/[♠♤]/g, 's');

/** 0 when the card does not match; higher is a better match. */
export function scoreCard(entry: IndexedCard, rawQuery: string): number {
  const q = withSuitLetters(normalize(rawQuery));
  if (!q) return 0;
  if (entry.codes.has(q)) return 100;
  if (entry.card.canonical === q || entry.card.key === q) return 95;
  let best = 0;
  for (const name of entry.names) {
    if (name === q) return 90;
    if (name.startsWith(q)) best = Math.max(best, 80);
    else if (name.includes(q)) best = Math.max(best, /[\p{Script=Han}]/u.test(q) ? 70 : 40);
  }
  // Every query word must start some token ("3 cups", "queen sw", "hang").
  const words = q.split(/\s+/);
  if (words.every((w) => entry.tokens.some((tok) => tok.startsWith(w)))) {
    const exact = words.filter((w) => entry.tokens.includes(w)).length;
    best = Math.max(best, 55 + exact * 5);
  }
  return best;
}

export function searchDeck(index: readonly IndexedCard[], query: string, limit = 12): CardView[] {
  return index
    .map((e) => ({ e, s: scoreCard(e, query) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.e.order - b.e.order)
    .slice(0, limit)
    .map((r) => r.e.card);
}

export interface CardGroup {
  id: string;
  label: string;
  cards: CardView[];
}

/** Major arcana, then each suit in deck order (`suit_names` labels), then anything else. */
export function groupCards(
  cards: readonly CardView[],
  suitNames: Record<string, string>,
  labels: { major: string; other: string; aett?: (key: string) => string },
): CardGroup[] {
  const groups = new Map<string, CardGroup>();
  for (const card of cards) {
    const aett = card.correspondences.aett;
    const id =
      card.arcana === 'major'
        ? 'major'
        : (card.suit ?? (typeof aett === 'string' && labels.aett ? `aett:${aett}` : 'other'));
    let g = groups.get(id);
    if (!g) {
      g = {
        id,
        label:
          id === 'major'
            ? labels.major
            : id === 'other'
              ? labels.other
              : id.startsWith('aett:')
                ? (labels.aett?.(id.slice(5)) ?? id)
                : (suitNames[id] ?? id),
        cards: [],
      };
      groups.set(id, g);
    }
    g.cards.push(card);
  }
  return [...groups.values()];
}
