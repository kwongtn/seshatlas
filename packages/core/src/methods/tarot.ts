// Tarot adapter: the facts code stays in bundle/facts.ts (its output is pinned by the bundle snapshots);
// this wraps it in the adapter contract.
import { renderTarotFacts, type TarotFacts, tarotFacts } from '../bundle/facts.js';
import { resolvePlacements, validateCards } from './common.js';
import type { MethodAdapter } from './types.js';

export const tarot: MethodAdapter<TarotFacts> = {
  id: 'tarot',
  inputKind: 'cards',
  validate: (reading, ctx) => validateCards(reading, ctx, 'tarot'),
  derive: (input) => tarotFacts(input.placements),
  deriveFacts: (reading, ctx) => tarotFacts(resolvePlacements(reading, ctx)),
  renderBundleSection: (_reading, facts) => renderTarotFacts(facts),
};
