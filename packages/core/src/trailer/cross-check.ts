// `invented_card` check (SPEC §10.2 rule 3): trailer card references that match no card of the draw.
// The practical defence against hallucinated cards, so matching forgives formatting, not identity.
import type { Trailer } from '../domain/trailer.js';

/** One card of the draw as the server knows it. */
export interface DrawnCard {
  card_ref: string;
  canonical?: string | null | undefined;
  /** Display names in every locale the deck has (English included when it exists). */
  names: readonly string[];
}

export interface InventedCardWarning {
  code: 'invented_card';
  /** The reference as the model wrote it. */
  reference: string;
  field: 'cards_referenced' | 'card_notes';
}

export interface CardCrossCheck {
  /** Unique references that match no drawn card, in trailer order (`InterpretationView.invented_cards`). */
  invented_cards: string[];
  warnings: InventedCardWarning[];
}

const DIGIT_WORDS = [
  '',
  'ace',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];
const ORIENTATION_WORDS =
  /\b(?:upright|reversed|reversal|inverted|rx)\b|(?:正位|逆位|正置|逆置|正立|倒立)|[（(]\s*[正逆r]\s*[)）]/giu;
const BRACKETS = /[（(]([^()（）]*)[)）]|[[［]([^[\]［］]*)[\]］]/gu;

/**
 * Canonical comparison form: NFKC, lowercase, orientation words and punctuation dropped, digits 1 to
 * 10 as English words ("8 of cups" = "eight of cups"), a leading "the" and a leading Roman numeral
 * ("XVIII The Moon") dropped, whitespace collapsed. Chinese names are compared character for
 * character after the same cleaning.
 */
export function normalizeCardName(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(ORIENTATION_WORDS, ' ')
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\b(10|[1-9])\b/g, (d) => DIGIT_WORDS[Number(d)] ?? d)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:[ivxl]+ )(?!of\b)(?=\S)/, '')
    .replace(/^the /, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The reference itself plus each bracketed part and the text outside the brackets. */
function variants(ref: string): string[] {
  const parts = [ref, ref.replace(BRACKETS, ' ')];
  for (const m of ref.matchAll(BRACKETS)) parts.push(m[1] ?? m[2] ?? '');
  return parts.map(normalizeCardName).filter(Boolean);
}

function keysOf(card: DrawnCard): string[] {
  const key = card.card_ref.slice(card.card_ref.lastIndexOf('/') + 1);
  const raw = [card.card_ref, key, card.canonical ?? ''].map((s) => s.toLowerCase());
  return [...raw, ...card.names.map(normalizeCardName)].filter(Boolean);
}

/**
 * Matches a reference by card ref (`rws-1909/cups-03`), card key (`cups-03`), canonical key
 * (`tarot:cups:03`) or any localised name, after `normalizeCardName`. A reference written as
 * `星币八 (Eight of Pentacles)` matches if any bracketed or unbracketed part does. Empty references
 * are ignored. Checks `cards_referenced` and `card_notes[].card`.
 */
export function crossCheckCards(
  trailer: Pick<Trailer, 'cards_referenced' | 'card_notes'>,
  draw: readonly DrawnCard[],
): CardCrossCheck {
  const known = new Set(draw.flatMap(keysOf));
  const refs = [
    ...(trailer.cards_referenced ?? []).map((r) => ({ r, field: 'cards_referenced' as const })),
    ...(trailer.card_notes ?? []).map((n) => ({ r: n.card, field: 'card_notes' as const })),
  ];
  const warnings: InventedCardWarning[] = [];
  for (const { r, field } of refs) {
    const raw = r.trim().toLowerCase();
    const forms = variants(r);
    if (!forms.length || known.has(raw) || forms.some((f) => known.has(f))) continue;
    warnings.push({ code: 'invented_card', reference: r, field });
  }
  return { invented_cards: [...new Set(warnings.map((w) => w.reference))], warnings };
}
