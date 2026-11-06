// Oracle adapter (SPEC §7.4, §12.7): counts by `correspondences.theme` and `.element` when the deck
// has them. Decks are arbitrary, so nothing else is assumed.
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

export interface OracleFacts {
  /** Cards in `position` role. */
  positions: number;
  themes: { theme: string; count: number }[];
  elements: { element: string; count: number }[];
  /** Position cards without deck data. */
  unknown: number;
  orientations: { key: string; count: number }[];
}

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().toLowerCase() : null);

export function oracleFacts(input: FactsInput): OracleFacts {
  const cards = positionCards(input.placements);
  const [themes, elements] = [counter(), counter()];
  for (const p of cards) {
    const theme = text(p.card?.correspondences?.theme);
    const element = text(p.card?.correspondences?.element);
    if (theme) themes.add(theme);
    if (element) elements.add(element);
  }
  return {
    positions: cards.length,
    themes: themes.rows().map(([theme, count]) => ({ theme, count })),
    elements: elements.rows().map(([element, count]) => ({ element, count })),
    unknown: cards.filter((p) => !p.card).length,
    orientations: orientationCounts(cards),
  };
}

export function renderOracleFacts(f: OracleFacts): string {
  const out = [`Cards: ${f.positions}.`];
  if (f.themes.length) out.push(`Themes: ${countsText(f.themes.map((r) => [r.theme, r.count]))}.`);
  if (f.elements.length)
    out.push(`Elements: ${countsText(f.elements.map((r) => [r.element, r.count]))}.`);
  if (!f.themes.length && !f.elements.length) out.push('The deck gives no theme or element.');
  const o = orientationSentence(f.orientations);
  if (o) out.push(o);
  if (f.unknown) out.push(`Cards without deck data: ${f.unknown}.`);
  return `${out.join(' ')} ${factsNote()}`;
}

export const oracle: MethodAdapter<OracleFacts> = {
  id: 'oracle',
  inputKind: 'cards',
  validate: (reading, ctx) => validateCards(reading, ctx, 'oracle'),
  derive: oracleFacts,
  deriveFacts: (reading, ctx) =>
    oracleFacts({
      placements: resolvePlacements(reading, ctx),
      spread: ctx.spread?.positions ?? [],
      cast: reading.cast,
      method: ctx.method ?? null,
    }),
  renderBundleSection: (_reading, facts) => renderOracleFacts(facts),
};
