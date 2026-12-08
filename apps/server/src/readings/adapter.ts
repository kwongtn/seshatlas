// The card-method adapter (SPEC §5.4, docs/handoffs/contract.md "Readings"): the checks Zod cannot do
// because they need the pinned packs, and the derived fields (orientation_key, canonical). P1: this
// only checks what the person named; it never proposes a card.
import {
  AppError,
  deriveCardOrientation,
  expandSpread,
  getAdapter,
  Id,
  type LoadedDeck,
  orientationModelFor,
  type ProblemDetail,
  parseCardRef,
  type ReadingDraft,
  validateReading,
} from '@seshatlas/core';
import type { AppContext } from '../context.js';
import type { Installed } from '../packs/registry.js';
import { adapterContext } from './method-context.js';

export interface DerivedPlacement {
  orientation_key: string;
  canonical: string | null;
}

/**
 * Validates a reading draft against its deck(s) and spread; returns the derived fields per placement
 * (same order). Throws READING_INVALID with one finding per problem (pointer `/body/...`).
 */
export /*@m11*/async function checkReading(app: AppContext, draft: ReadingDraft): Promise<DerivedPlacement[]> {
  const errors: ProblemDetail[] = [];
  const at = (path: (string | number)[]) => `/body/${path.join('/')}`;
  const fail = (code: string, detail: string, path: (string | number)[]) =>
    errors.push({ code, detail, pointer: at(path) });

  const decks = new Map<string, Installed<LoadedDeck> | undefined>();
  const deckFor = (ref: string) => {
    if (!decks.has(ref)) decks.set(ref, app.packs.resolve('deck', ref));
    return decks.get(ref);
  };
  if (draft.deck_ref) {
    const d = deckFor(draft.deck_ref);
    if (!d) fail('DECK_NOT_INSTALLED', `${draft.deck_ref} is not installed`, ['deck_ref']);
    else if (![d.loaded.manifest.system, d.loaded.manifest.canonical_system].includes(draft.method))
      fail('METHOD_MISMATCH', `${draft.deck_ref} is a ${d.loaded.manifest.system} deck`, [
        'method',
      ]);
  }

  let positions: Map<string, { allow_stack: boolean }> | undefined;
  if (draft.spread_ref) {
    const s = app.packs.resolve('spread', draft.spread_ref);
    if (!s) fail('SPREAD_NOT_INSTALLED', `${draft.spread_ref} is not installed`, ['spread_ref']);
    else positions = new Map(expandSpread(s.loaded.manifest).map((p) => [p.key, p]));
  }

  const taken = new Map<string, number>();
  const derived = draft.placements.map((p, i): DerivedPlacement => {
    const deckRef = p.deck_override ?? draft.deck_ref;
    const d = deckRef ? deckFor(deckRef) : undefined;
    if (p.deck_override && !d)
      fail('DECK_NOT_INSTALLED', `${p.deck_override} is not installed`, [
        'placements',
        i,
        'deck_override',
      ]);
    const { card_key } = parseCardRef(p.card_ref);
    const card = d?.loaded.manifest.cards.find((c) => c.key === card_key);
    if (d && !card)
      fail('CARD_UNKNOWN', `${p.card_ref} is not a card of ${deckRef}`, [
        'placements',
        i,
        'card_ref',
      ]);

    if (p.role === 'position' && p.position_key) {
      const pos = positions?.get(p.position_key);
      if (!draft.spread_ref)
        fail('POSITION_UNKNOWN', 'A position card needs a spread', [
          'placements',
          i,
          'position_key',
        ]);
      else if (positions && !pos)
        fail('POSITION_UNKNOWN', `${p.position_key} is not a position of ${draft.spread_ref}`, [
          'placements',
          i,
          'position_key',
        ]);
      else if (pos && !pos.allow_stack && taken.has(p.position_key))
        fail('POSITION_TAKEN', `${p.position_key} already holds a card`, [
          'placements',
          i,
          'position_key',
        ]);
      taken.set(p.position_key, i);
    }
    if (
      p.clarifies &&
      !Id.safeParse(p.clarifies).success &&
      positions &&
      !positions.has(p.clarifies)
    )
      fail('CLARIFIES_UNKNOWN', `${p.clarifies} is not a position of ${draft.spread_ref}`, [
        'placements',
        i,
        'clarifies',
      ]);

    if (!d || !card) return { orientation_key: 'upright', canonical: null };
    const model = orientationModelFor(d.loaded.manifest, card);
    if (model.type === 'none' && p.rotation_deg !== 0)
      fail('ROTATION_INVALID', 'This card has no orientation; rotation must be 0', [
        'placements',
        i,
        'rotation_deg',
      ]);
    if (model.type === 'binary' && p.rotation_deg !== 0 && p.rotation_deg !== 180)
      fail('ROTATION_INVALID', 'Upright (0) or reversed (180) only', [
        'placements',
        i,
        'rotation_deg',
      ]);
    try {
      return {
        orientation_key: deriveCardOrientation(d.loaded.manifest, card, p.rotation_deg).key,
        canonical: card.canonical ?? null,
      };
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      fail('ROTATION_INVALID', e.message, ['placements', i, 'rotation_deg']);
      return { orientation_key: 'upright', canonical: null };
    }
  });
  // The method adapter (ADR-0037) adds what only it knows: casts, Lenormand/rune/playing-card rules,
  // spread card counts. A finding at a pointer the checks above already reported is not repeated.
  if (getAdapter(draft.method))
    for (const i of validateReading(draft, await adapterContext(app, draft)).issues) {
      const pointer = `/body${i.pointer}`;
      if (i.severity === 'error' && !errors.some((e) => e.pointer === pointer))
        errors.push({ code: i.code, detail: i.message, pointer });
    }
  if (errors.length) throw new AppError('READING_INVALID', { errors });
  return derived;
}

/** Derived fields for a stored placement against its pinned deck (P3 re-derivation, mirror import). */
export function derivePlacement(
  app: AppContext,
  deckRef: string | null,
  cardRef: string,
  rotation: number,
): DerivedPlacement | undefined {
  const d = deckRef ? app.packs.resolve('deck', deckRef) : undefined;
  const card = d?.loaded.manifest.cards.find((c) => c.key === parseCardRef(cardRef).card_key);
  if (!d || !card) return undefined;
  try {
    return {
      orientation_key: deriveCardOrientation(d.loaded.manifest, card, rotation).key,
      canonical: card.canonical ?? null,
    };
  } catch {
    return undefined;
  }
}
