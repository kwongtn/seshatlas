// Runes adapter (SPEC §7.5, §12.7): aett distribution (`correspondences.aett`), runes that cannot be
// reversed (the per-card `reversible: false` override leaves them without an orientation model), and
// how many lie face down.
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

export interface RunesFacts {
  /** Cards in `position` role. */
  positions: number;
  /** `none` for a card without an aett (the blank rune). */
  aetts: { aett: string; count: number }[];
  /** Card refs of position cards whose effective model has no orientation. */
  non_reversible: string[];
  orientations: { key: string; count: number }[];
  face_down: number;
  unknown: number;
}

export function runesFacts(input: FactsInput): RunesFacts {
  const cards = positionCards(input.placements);
  const aetts = counter();
  for (const p of cards) {
    if (!p.card) continue;
    const aett = p.card.correspondences?.aett;
    aetts.add(typeof aett === 'string' && aett.trim() ? aett.trim().toLowerCase() : 'none');
  }
  return {
    positions: cards.length,
    aetts: aetts.rows().map(([aett, count]) => ({ aett, count })),
    non_reversible: cards
      .filter((p) => p.card && p.orientation_model.type === 'none')
      .map((p) => p.card_ref),
    orientations: orientationCounts(cards),
    face_down: cards.filter((p) => p.face_down).length,
    unknown: cards.filter((p) => !p.card).length,
  };
}

export function renderRunesFacts(f: RunesFacts): string {
  const out = [
    `Runes: ${f.positions}.`,
    `Aetts: ${f.aetts.length ? countsText(f.aetts.map((r) => [r.aett, r.count])) : 'none'}.`,
  ];
  const o = orientationSentence(f.orientations);
  if (o) out.push(o);
  if (f.non_reversible.length)
    out.push(`Cannot be reversed: ${f.non_reversible.length} of ${f.positions}.`);
  if (f.face_down) out.push(`Face down: ${f.face_down}.`);
  if (f.unknown) out.push(`Cards without deck data: ${f.unknown}.`);
  return `${out.join(' ')} ${factsNote()}`;
}

export const runes: MethodAdapter<RunesFacts> = {
  id: 'runes',
  inputKind: 'cards',
  validate: (reading, ctx) => validateCards(reading, ctx, 'runes'),
  derive: runesFacts,
  deriveFacts: (reading, ctx) =>
    runesFacts({
      placements: resolvePlacements(reading, ctx),
      spread: ctx.spread?.positions ?? [],
      cast: reading.cast,
      method: ctx.method ?? null,
    }),
  renderBundleSection: (_reading, facts) => renderRunesFacts(facts),
};
