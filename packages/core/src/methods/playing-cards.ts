// Playing-cards adapter (SPEC §7.6, §12.7): suit and colour counts, courts, jokers, and pairs, triples
// and quads by rank. Counts only.
import type { BundlePlacement } from '../bundle/input.js';
import {
  counter,
  countsText,
  factsNote,
  orientationCounts,
  orientationSentence,
  positionCards,
  resolvePlacements,
  validateCards,
} from './common.js';
import type { FactsInput, MethodAdapter } from './types.js';

export interface PlayingCardsFacts {
  /** Cards in `position` role. */
  positions: number;
  /** Suits of the non-joker cards, first appearance. */
  suits: { suit: string; count: number }[];
  colours: { colour: 'red' | 'black'; count: number }[];
  jokers: number;
  /** Jacks, queens and kings. */
  courts: number;
  /** Ranks laid more than once, first appearance; 2 pair, 3 triple, 4 quad, more is `set`. */
  repeated_ranks: {
    rank: string;
    count: number;
    kind: 'pair' | 'triple' | 'quad' | 'set';
    suits: string[];
  }[];
  unknown: number;
  orientations: { key: string; count: number }[];
}

const RED = new Set(['hearts', 'diamonds']);
const BLACK = new Set(['clubs', 'spades']);
const RANK_ALIAS: Readonly<Record<string, string>> = { ace: 'a', jack: 'j', queen: 'q', king: 'k' };
const COURTS = new Set(['j', 'q', 'k']);

/** Canonical key first (`playing:hearts:a`, `playing:joker:red`), then the deck's own fields. */
function classify(card: NonNullable<BundlePlacement['card']>) {
  const [method, suit, rank] = (card.canonical ?? '').split(':');
  if (method === 'playing' && suit === 'joker') return { joker: true, suit: null, rank: null };
  if (method === 'playing' && suit && rank) return { joker: false, suit, rank };
  const s = card.suit?.toLowerCase() ?? null;
  const r = card.rank?.toLowerCase() ?? null;
  return { joker: s === 'joker' || (!s && !r && /joker/i.test(card.key)), suit: s, rank: r };
}

export function playingCardsFacts(input: FactsInput): PlayingCardsFacts {
  const cards = positionCards(input.placements);
  const suits = counter();
  const ranks = new Map<string, string[]>();
  let [red, black, jokers, courts, unknown] = [0, 0, 0, 0, 0];
  for (const p of cards) {
    if (!p.card) {
      unknown++;
      continue;
    }
    const k = classify(p.card);
    if (k.joker) {
      jokers++;
      continue;
    }
    if (k.suit) {
      suits.add(k.suit);
      if (RED.has(k.suit)) red++;
      else if (BLACK.has(k.suit)) black++;
    }
    if (!k.rank) continue;
    const rank = RANK_ALIAS[k.rank] ?? k.rank;
    if (COURTS.has(rank)) courts++;
    ranks.set(rank, [...(ranks.get(rank) ?? []), k.suit ?? '?']);
  }
  return {
    positions: cards.length,
    suits: suits.rows().map(([suit, count]) => ({ suit, count })),
    colours: [
      ...(red ? [{ colour: 'red' as const, count: red }] : []),
      ...(black ? [{ colour: 'black' as const, count: black }] : []),
    ],
    jokers,
    courts,
    repeated_ranks: [...ranks]
      .filter(([, ss]) => ss.length > 1)
      .map(([rank, ss]) => ({
        rank,
        count: ss.length,
        kind:
          ss.length === 2
            ? ('pair' as const)
            : ss.length === 3
              ? ('triple' as const)
              : ss.length === 4
                ? ('quad' as const)
                : ('set' as const),
        suits: ss,
      })),
    unknown,
    orientations: orientationCounts(cards),
  };
}

export function renderPlayingCardsFacts(f: PlayingCardsFacts): string {
  const out = [
    `Suits: ${f.suits.length ? countsText(f.suits.map((r) => [r.suit, r.count])) : 'none'}; ${f.positions} cards.`,
  ];
  if (f.colours.length)
    out.push(`Colours: ${countsText(f.colours.map((r) => [r.colour, r.count]))}.`);
  if (f.courts) out.push(`Courts: ${f.courts}.`);
  if (f.jokers) out.push(`Jokers: ${f.jokers}.`);
  for (const r of f.repeated_ranks)
    out.push(`Rank ${r.rank.toUpperCase()} ${r.kind}: ${r.count} (${r.suits.join(', ')}).`);
  const o = orientationSentence(f.orientations);
  if (o) out.push(o);
  if (f.unknown) out.push(`Cards without deck data: ${f.unknown}.`);
  return `${out.join(' ')} ${factsNote()}`;
}

export const playingCards: MethodAdapter<PlayingCardsFacts> = {
  id: 'playing-cards',
  inputKind: 'cards',
  validate: (reading, ctx) => validateCards(reading, ctx, 'playing-cards'),
  derive: playingCardsFacts,
  deriveFacts: (reading, ctx) =>
    playingCardsFacts({
      placements: resolvePlacements(reading, ctx),
      spread: ctx.spread?.positions ?? [],
      cast: reading.cast,
      method: ctx.method ?? null,
    }),
  renderBundleSection: (_reading, facts) => renderPlayingCardsFacts(facts),
};
