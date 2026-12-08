// Meaning resolution inputs: the deck, its installed overlays and the personal overlay (SPEC §5.7).
import {
  type LoadedDeck,
  type OverlayManifest,
  type PersonalOverlayInput,
  type ResolvedMeaning,
  resolveMeaning,
  withDeckLocale,
} from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { packOverlays } from '../db/schema.js';
import type { Installed } from './registry.js';

export const PERSONAL_OVERLAY_ID = 'personal';

/** The personal overlay document as an overlay manifest (always applied last by the engine). */
export function personalManifest(deckId: string, doc: PersonalOverlayInput): OverlayManifest {
  return {
    schema: 'seshatlas/overlay/v1',
    id: PERSONAL_OVERLAY_ID,
    version: '1.0.0',
    name: { en: 'Personal overlay' },
    license: { spdx: 'UNLICENSED' },
    private: true,
    overlay_for: deckId,
    locale: doc.locale,
    cards: doc.cards as NonNullable<OverlayManifest['cards']>,
    position_meanings: doc.position_meanings,
  };
}

export /*@m11*/async function personalOverlayRow(app: AppContext, userId: string, deckId: string) {
  return await app.db.row(app.db
    .select()
    .from(packOverlays)
    .where(and(eq(packOverlays.user_id, userId), eq(packOverlays.deck_id, deckId))));
}

export interface MeaningRequest {
  cardKey: string;
  orientationKey: string;
  localeChain: readonly string[];
  spread?: { id: string; position_key: string } | undefined;
  /** `false`: the deck's own text only (MCP `get_card` with `include_overlays: false`). */
  includeOverlays?: boolean | undefined;
}

export /*@m11*/async function meaningFor(
  app: AppContext,
  userId: string,
  deck: Installed<LoadedDeck>,
  r: MeaningRequest,
): Promise<ResolvedMeaning> {
  const withOverlays = r.includeOverlays !== false;
  const personal = withOverlays ? await personalOverlayRow(app, userId, deck.pack_id) : undefined;
  return resolveMeaning({
    deck: deck.loaded.manifest,
    meanings: deck.loaded.meanings,
    overlays: withOverlays
      ? app.packs
          .overlaysFor(deck.pack_id)
          .map((o) => ({ overlay: o.loaded.manifest, date: o.installed_at.slice(0, 10) }))
      : [],
    ...(personal
      ? {
          personal: {
            overlay: personalManifest(deck.pack_id, personal.doc),
            date: personal.updated_at.slice(0, 10),
          },
        }
      : {}),
    cardKey: r.cardKey,
    orientationKey: r.orientationKey,
    localeChain: withDeckLocale(r.localeChain, deck.loaded.manifest.locales),
    ...(r.spread ? { spread: r.spread } : {}),
  });
}
