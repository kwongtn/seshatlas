// Suit / element balance for tarot (SPEC §5.14), over placements of `tarot` readings.
import { ratio, tally } from './select.js';
import type { CountRow, StatsCard, StatsPlacement, StatsReading } from './types.js';

export const TAROT_SUIT_ELEMENTS: Readonly<Record<string, string>> = {
  wands: 'fire',
  cups: 'water',
  swords: 'air',
  pentacles: 'earth',
};
const COURTS = new Set(['page', 'knight', 'queen', 'king']);

export interface TarotBalance {
  /** Tarot placements considered. */
  n: number;
  majors: number;
  minors: number;
  courts: number;
  /** Placements without canonical key or deck data to classify them. */
  unknown: number;
  /** `majors / (majors + minors)`. */
  majors_ratio: number;
  /** `courts / (majors + minors)`. */
  court_ratio: number;
  /** Minor arcana by suit; the four RWS suits always listed. Shares of `minors`. */
  suits: CountRow[];
  /** Minor arcana by element (card correspondence, else the suit's default). Shares of `minors`. */
  elements: CountRow[];
}

type Kind = { arcana: 'major' } | { arcana: 'minor'; suit: string | null; rank: string | null };

/** Canonical key first (it survives renamed suits and courts), then the deck's own fields. */
function classify(p: StatsPlacement): Kind | null {
  const [method, a, b] = (p.canonical ?? '').split(':');
  if (method === 'tarot' && a === 'major') return { arcana: 'major' };
  if (method === 'tarot' && a && b) return { arcana: 'minor', suit: a, rank: b };
  const c: StatsCard | null = p.card;
  const lower = (s: string | null | undefined) => s?.toLowerCase() ?? null;
  if (lower(c?.arcana) === 'major') return { arcana: 'major' };
  if (lower(c?.arcana) === 'minor')
    return { arcana: 'minor', suit: lower(c?.suit), rank: lower(c?.rank) };
  return null;
}

export function tarotBalance(readings: readonly StatsReading[]): TarotBalance {
  let n = 0;
  let majors = 0;
  let courts = 0;
  const suits: string[] = [];
  const elements: string[] = [];
  let minors = 0;
  for (const r of readings) {
    if (r.method !== 'tarot') continue;
    for (const p of r.placements) {
      n++;
      const k = classify(p);
      if (k?.arcana === 'major') majors++;
      if (k?.arcana !== 'minor') continue;
      minors++;
      if (k.rank && COURTS.has(k.rank)) courts++;
      if (k.suit) suits.push(k.suit);
      const element =
        p.card?.element?.toLowerCase() ?? (k.suit ? TAROT_SUIT_ELEMENTS[k.suit] : undefined);
      if (element) elements.push(element);
    }
  }
  const classified = majors + minors;
  const share = (rows: ReturnType<typeof tally>) =>
    rows.map((r) => ({ ...r, share: ratio(r.count, minors) }));
  return {
    n,
    majors,
    minors,
    courts,
    unknown: n - classified,
    majors_ratio: ratio(majors, classified),
    court_ratio: ratio(courts, classified),
    suits: share(tally(suits, Object.keys(TAROT_SUIT_ELEMENTS))),
    elements: share(tally(elements, Object.values(TAROT_SUIT_ELEMENTS))),
  };
}
