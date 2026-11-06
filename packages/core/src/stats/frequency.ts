// Card frequency and the recurring-card heuristic (SPEC §5.14). A heuristic, labelled as such: it
// describes how often a card turned up in the person's own draws compared with a uniform draw.
import { binomialTwoSidedP } from './binomial.js';
import { byKey, ratio } from './select.js';
import type { StatsReading } from './types.js';

export const RECURRING_RULE = {
  /** A card seen once has not recurred (ADR-0016: SPEC's rule alone flags any single draw when n is tiny). */
  min_count: 2,
  /** `observed >= min_ratio * expected` … */
  min_ratio: 2,
  /** … and the two-sided exact binomial p-value is below `alpha`. */
  alpha: 0.05,
  test: 'binomial_two_sided_small_p_values',
} as const;

/**
 * `multiple_comparisons`: every card is tested, so about `alpha` of them can pass by chance alone
 * (always present). `small_sample`: fewer placements than cards in the deck.
 */
export type FrequencyCaveat = 'multiple_comparisons' | 'small_sample';

export interface CardFrequencyRow {
  /** Canonical key, or the card ref in a `card_ref` group. */
  key: string;
  /** Card refs seen under this key, sorted (for names in the UI). */
  card_refs: string[];
  count: number;
  /** `count / n`. */
  share: number;
  /** `n / deck_size`. */
  expected: number;
  /** `count / expected`. */
  ratio: number;
  p_value: number;
  recurring: boolean;
}

/**
 * Placements that share a key space and a deck size: canonical keys pool across decks of one method
 * with the same size (an RWS and a Thoth reading count together); cards without canonical keys
 * pool per deck. `n` is the group's placements and `p = 1 / deck_size`.
 */
export interface CardFrequencyGroup {
  key_space: 'canonical' | 'card_ref';
  method: string;
  deck_ids: string[];
  deck_size: number;
  n: number;
  p: number;
  expected: number;
  caveats: FrequencyCaveat[];
  /** Observed cards only, by count descending then key. */
  cards: CardFrequencyRow[];
}

export interface CardFrequency {
  heuristic: true;
  rule: typeof RECURRING_RULE;
  groups: CardFrequencyGroup[];
}

interface Acc {
  key_space: 'canonical' | 'card_ref';
  method: string;
  deck_size: number;
  decks: Set<string>;
  n: number;
  cards: Map<string, { count: number; refs: Set<string> }>;
}

export function cardFrequency(readings: readonly StatsReading[]): CardFrequency {
  const groups = new Map<string, Acc>();
  for (const r of readings)
    for (const p of r.placements) {
      const key_space = p.canonical ? 'canonical' : 'card_ref';
      const id = `${key_space}\0${key_space === 'canonical' ? r.method : p.deck_id}\0${p.deck_size}`;
      let g = groups.get(id);
      if (!g) {
        g = {
          key_space,
          method: r.method,
          deck_size: p.deck_size,
          decks: new Set(),
          n: 0,
          cards: new Map(),
        };
        groups.set(id, g);
      }
      g.decks.add(p.deck_id);
      g.n++;
      const key = p.canonical ?? p.card_ref;
      const c = g.cards.get(key) ?? { count: 0, refs: new Set<string>() };
      c.count++;
      c.refs.add(p.card_ref);
      g.cards.set(key, c);
    }
  return {
    heuristic: true,
    rule: RECURRING_RULE,
    groups: [...groups]
      .sort(([a], [b]) => byKey(a, b))
      .map(([, g]) => {
        const p = 1 / g.deck_size;
        const expected = g.n * p;
        const cards = [...g.cards]
          .map(([key, c]): CardFrequencyRow => {
            const p_value = binomialTwoSidedP(c.count, g.n, p);
            return {
              key,
              card_refs: [...c.refs].sort(byKey),
              count: c.count,
              share: ratio(c.count, g.n),
              expected,
              ratio: c.count / expected,
              p_value,
              recurring:
                c.count >= RECURRING_RULE.min_count &&
                c.count >= RECURRING_RULE.min_ratio * expected &&
                p_value < RECURRING_RULE.alpha,
            };
          })
          .sort((a, b) => b.count - a.count || byKey(a.key, b.key));
        const caveats: FrequencyCaveat[] = ['multiple_comparisons'];
        if (g.n < g.deck_size) caveats.push('small_sample');
        return {
          key_space: g.key_space,
          method: g.method,
          deck_ids: [...g.decks].sort(byKey),
          deck_size: g.deck_size,
          n: g.n,
          p,
          expected,
          caveats,
          cards,
        };
      }),
  };
}
