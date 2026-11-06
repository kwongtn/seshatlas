// Tarot method facts (SPEC §10.1 item 7, §12.7): deterministic counts over the recorded draw. Facts,
// not readings: nothing here weighs or interprets them.
import type { BundlePlacement } from './input.js';

export interface TarotFacts {
  /** Cards in `position` role (the counts below cover these). */
  positions: number;
  majors: number;
  minors: number;
  courts: number;
  /** Position cards without deck data (key missing). */
  unknown: number;
  /** `majors / positions`, 0 for an empty draw. */
  majors_ratio: number;
  /** Minor suits in order of first appearance in the draw. */
  suits: { suit: string; count: number }[];
  /** Minor-arcana elements (card `correspondences.element`, else the suit's), first appearance. */
  elements: { element: string; count: number }[];
  /** Of wands, cups, swords, pentacles. */
  missing_suits: string[];
  /** Number ranks (1 to 10) laid more than once across suits. */
  repeated_numbers: { number: number; count: number; suits: string[] }[];
  /** Orientation keys of position cards whose model has orientations, first appearance. */
  orientations: { key: string; count: number }[];
  /** Major arcana among the extras, per role (`+1 jumper`). */
  extra_majors: { role: string; count: number }[];
}

/** What the facts read of a placement (a bundle placement and a resolved one both fit). */
export type TarotPlacement = Pick<BundlePlacement, 'role' | 'orientation_key' | 'card'> & {
  orientation_model: Pick<BundlePlacement['orientation_model'], 'type'>;
};

export const TAROT_SUITS = ['wands', 'cups', 'swords', 'pentacles'] as const;
const SUIT_ELEMENT: Readonly<Record<string, string>> = {
  wands: 'fire',
  cups: 'water',
  swords: 'air',
  pentacles: 'earth',
};
const COURTS = new Set(['page', 'knight', 'queen', 'king']);

interface Kind {
  arcana: 'major' | 'minor' | null;
  suit: string | null;
  rank: string | null;
}

/** Canonical key first (it survives renamed suits and courts), then the deck's own fields. */
function classify(card: NonNullable<BundlePlacement['card']>): Kind {
  const [method, a, b] = (card.canonical ?? '').split(':');
  if (method === 'tarot' && a === 'major') return { arcana: 'major', suit: null, rank: b ?? null };
  if (method === 'tarot' && a && b) return { arcana: 'minor', suit: a, rank: b };
  const arcana = card.arcana === 'major' || card.arcana === 'minor' ? card.arcana : null;
  return { arcana, suit: card.suit?.toLowerCase() ?? null, rank: card.rank?.toLowerCase() ?? null };
}

/** Counts in first-appearance order (Map keeps insertion order). */
function counter() {
  const m = new Map<string, number>();
  return { add: (k: string) => m.set(k, (m.get(k) ?? 0) + 1), rows: () => [...m] };
}

/** `placements` in table order (positions by spread order); extras may be included. */
export function tarotFacts(placements: readonly TarotPlacement[]): TarotFacts {
  const suits = counter();
  const elements = counter();
  const orientations = counter();
  const extras = counter();
  const numbers = new Map<number, string[]>();
  let positions = 0;
  let majors = 0;
  let minors = 0;
  let courts = 0;
  let unknown = 0;
  for (const p of placements) {
    const k = p.card ? classify(p.card) : null;
    if (p.role !== 'position') {
      if (k?.arcana === 'major') extras.add(p.role);
      continue;
    }
    positions++;
    const type = p.orientation_model.type;
    if (type === 'binary' || type === 'banded') orientations.add(p.orientation_key);
    if (!k || !p.card) unknown++;
    else if (k.arcana === 'major') majors++;
    if (k?.arcana !== 'minor') continue;
    minors++;
    if (k.rank && COURTS.has(k.rank)) courts++;
    if (!k.suit) continue;
    suits.add(k.suit);
    const element = p.card?.correspondences?.element;
    const el = typeof element === 'string' ? element.toLowerCase() : SUIT_ELEMENT[k.suit];
    if (el) elements.add(el);
    const n = k.rank === 'ace' ? 1 : Number(k.rank);
    if (Number.isInteger(n) && n >= 1 && n <= 10)
      numbers.set(n, [...(numbers.get(n) ?? []), k.suit]);
  }
  const suitRows = suits.rows().map(([suit, count]) => ({ suit, count }));
  return {
    positions,
    majors,
    minors,
    courts,
    unknown,
    majors_ratio: positions ? majors / positions : 0,
    suits: suitRows,
    elements: elements.rows().map(([element, count]) => ({ element, count })),
    missing_suits: TAROT_SUITS.filter((s) => !suitRows.some((r) => r.suit === s)),
    repeated_numbers: [...numbers]
      .filter(([, ss]) => ss.length > 1)
      .sort(([a], [b]) => a - b)
      .map(([number, ss]) => ({ number, count: ss.length, suits: ss })),
    orientations: orientations.rows().map(([key, count]) => ({ key, count })),
    extra_majors: extras.rows().map(([role, count]) => ({ role, count })),
  };
}

const counts = (rows: readonly [string, number][]) => rows.map(([k, n]) => `${k} ${n}`).join(', ');

/** Missing suits are worth stating only once the draw has more position cards than there are suits. */
const MISSING_SUITS_FROM = 5;

/** One paragraph in the Appendix B form. */
export function renderTarotFacts(f: TarotFacts): string {
  const extras = f.extra_majors.length
    ? ` (${f.extra_majors.map((r) => `+${r.count} ${r.role}`).join(', ')})`
    : '';
  const suits = f.suits.length ? counts(f.suits.map((r) => [r.suit, r.count])) : 'none';
  const out = [`Suits: ${suits}; majors ${f.majors} of ${f.positions}${extras}.`];
  if (f.elements.length)
    out.push(`Elements: ${counts(f.elements.map((r) => [r.element, r.count]))}.`);
  const oriented = f.orientations.reduce((n, r) => n + r.count, 0);
  if (oriented && f.orientations.every((r) => r.key === 'upright' || r.key === 'reversed'))
    out.push(
      `Reversed: ${f.orientations.find((r) => r.key === 'reversed')?.count ?? 0} of ${oriented}.`,
    );
  else if (oriented)
    out.push(`Orientations: ${counts(f.orientations.map((r) => [r.key, r.count]))}.`);
  if (f.courts) out.push(`Courts: ${f.courts}.`);
  if (f.positions >= MISSING_SUITS_FROM && f.missing_suits.length)
    out.push(`Missing suits: ${f.missing_suits.join(', ')}.`);
  for (const r of f.repeated_numbers)
    out.push(`Number ${r.number} repeated: ${r.count} (${r.suits.join(', ')}).`);
  if (f.unknown) out.push(`Cards without deck data: ${f.unknown}.`);
  return out.join(' ');
}
