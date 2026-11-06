// What a typeset card face (no image) shows, per kind of deck: a corner mark, a large glyph, the name
// and a foot line. Suits are always a symbol plus a word, never colour alone. Display only; the
// record keeps the card key.
import type { CardView } from '@seshatlas/core';
import { t } from '../i18n/index.svelte.js';

export type FaceKind = 'tarot' | 'lenormand' | 'playing' | 'rune' | 'plain';

export interface FaceText {
  kind: FaceKind;
  /** Top corner: Lenormand house number, playing-card rank, tarot numeral. */
  corner: string;
  /** Large centre mark: a rune, a suit symbol or a joker star. */
  glyph: string;
  name: string;
  /** Foot: Lenormand inset ("9♥"), the suit's name. */
  foot: string;
}

const SUIT_SYMBOL = { hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' } as const;
const SUIT_WORD = {
  hearts: 'face.suit.hearts',
  diamonds: 'face.suit.diamonds',
  clubs: 'face.suit.clubs',
  spades: 'face.suit.spades',
} as const;
type PlayingSuit = keyof typeof SUIT_SYMBOL;
export const isPlayingSuit = (suit: string | null | undefined): suit is PlayingSuit =>
  !!suit && Object.hasOwn(SUIT_SYMBOL, suit);
export const suitSymbol = (suit: PlayingSuit) => SUIT_SYMBOL[suit];
export const suitWord = (suit: PlayingSuit) => t(SUIT_WORD[suit]);

const rankMark = (rank: string) => rank.replace(/^0/, '').toUpperCase();

/** "hearts-9" -> "9♥"; null when it is not a playing-card reference. */
export function insetMark(inset: unknown): string | null {
  if (typeof inset !== 'string') return null;
  const dash = inset.lastIndexOf('-');
  const suit = inset.slice(0, dash);
  return dash > 0 && isPlayingSuit(suit)
    ? `${rankMark(inset.slice(dash + 1))}${SUIT_SYMBOL[suit]}`
    : null;
}

const ROMAN: [number, string][] = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];
function roman(n: number): string {
  if (n === 0) return '0';
  let out = '';
  let left = n;
  for (const [v, s] of ROMAN)
    while (left >= v) {
      out += s;
      left -= v;
    }
  return out;
}

export function faceText(card: CardView | null | undefined, fallbackName = ''): FaceText {
  const name = card?.name ?? fallbackName;
  if (!card) return { kind: 'plain', corner: '', glyph: '', name, foot: '' };
  const glyph = card.correspondences.glyph;
  if (typeof glyph === 'string' && glyph)
    return { kind: 'rune', corner: '', glyph, name, foot: '' };
  const inset = insetMark(card.correspondences.inset);
  if (inset && card.number !== null)
    return { kind: 'lenormand', corner: String(card.number), glyph: '', name, foot: inset };
  if (isPlayingSuit(card.suit) && card.rank && !card.arcana)
    return {
      kind: 'playing',
      corner: rankMark(card.rank),
      glyph: suitSymbol(card.suit),
      name,
      foot: suitWord(card.suit),
    };
  if (card.key.startsWith('joker'))
    return { kind: 'playing', corner: '', glyph: '★', name, foot: '' };
  if (!card.arcana && !card.suit && card.number !== null)
    return { kind: 'plain', corner: String(card.number), glyph: '', name, foot: '' };
  return {
    kind: 'tarot',
    corner:
      card.arcana === 'major' && card.number !== null
        ? roman(card.number)
        : (card.rank?.replace(/^0/, '') ?? ''),
    glyph: '',
    name,
    foot: card.suit ?? '',
  };
}

/** The second line of a result row for decks without an image: "1 · 9♥", "ᚠ f". Empty for the rest. */
export function cardHint(card: CardView): string {
  const f = faceText(card);
  if (f.kind === 'lenormand') return `${f.corner} · ${f.foot}`;
  if (f.kind === 'rune') {
    const sound = card.correspondences.sound;
    return typeof sound === 'string' ? `${f.glyph} ${sound}` : f.glyph;
  }
  return '';
}
