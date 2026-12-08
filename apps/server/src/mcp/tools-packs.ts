// Pack tools: policy, decks, spreads, card meanings. Pack data holds no personal text except the
// owner's overlays and personal notes, which pass through the redactor.
import {
  AppError,
  type OrientationModel,
  orientationModelFor,
  parseCardRef,
  type ResolvedMeaning,
} from '@seshatlas/core';
import { POLICY_TEXT } from '@seshatlas/mcp';
import { personalNames } from '../annotations/names.js';
import { meaningFor } from '../packs/meaning.js';
import { packHandlers } from '../packs/routes.js';
import { settingsDoc } from '../settings/store.js';
import { type Ctx, notFound, ToolError } from './ctx.js';
import type { Outcome } from './disclose.js';
import type { Args } from './impl.js';
import { redactJson } from './visibility.js';

const out = (type: string, ids: string[], data: unknown): Outcome => ({
  text: JSON.stringify(data, null, 2),
  target: { type, ids },
});

const guard = async <T>(fn: () => T | Promise<T>): Promise<T> => {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AppError && e.code === 'NOT_FOUND') throw notFound('Pack item');
    if (e instanceof AppError && e.code === 'VALIDATION_FAILED')
      throw new ToolError('INVALID_ARGUMENT', e.errors[0]?.detail ?? 'Invalid argument.');
    throw e;
  }
};

export function getPolicy(): Outcome {
  return { text: POLICY_TEXT, target: { type: 'server', ids: [] } };
}

export async function listDecks(ctx: Ctx): Promise<Outcome> {
  const decks = (await packHandlers['GET /api/decks']({} as never, ctx.req)) as {
    id: string;
    version: string;
    name: string;
    card_count: number;
    system: string;
    orientation_type: string;
    locales: string[];
  }[];
  return out(
    'deck',
    decks.map((d) => d.id),
    decks.map((d) => ({
      id: d.id,
      ref: `${d.id}@${d.version}`,
      name: d.name,
      method: d.system,
      card_count: d.card_count,
      orientation_type: d.orientation_type,
      locales: d.locales,
    })),
  );
}

export async function getDeck(ctx: Ctx, a: Args<'get_deck'>): Promise<Outcome> {
  const d = (await guard(
    async () =>
      await packHandlers['GET /api/decks/:ref']({ params: { ref: a.deck_id } } as never, ctx.req),
  )) as {
    id: string;
    version: string;
    name: string;
    system: string;
    orientation_model: unknown;
    orientation_labels: Record<string, string>;
    suit_names: Record<string, string>;
    locales: string[];
    reading_conventions: unknown;
    cards: {
      key: string;
      card_ref: string;
      canonical: string | null;
      name: string;
      number: number | null;
      arcana: string | null;
      suit: string | null;
      rank: string | null;
      reversible: boolean;
    }[];
  };
  return out('deck', [d.id], {
    id: d.id,
    ref: `${d.id}@${d.version}`,
    name: d.name,
    method: d.system,
    orientation_model: d.orientation_model,
    orientation_labels: d.orientation_labels,
    suit_names: d.suit_names,
    locales: d.locales,
    reading_conventions: d.reading_conventions,
    cards: d.cards.map((c) => ({
      card_ref: c.card_ref,
      key: c.key,
      canonical: c.canonical,
      name: c.name,
      number: c.number,
      arcana: c.arcana,
      suit: c.suit,
      rank: c.rank,
      reversible: c.reversible,
    })),
  });
}

export async function listSpreads(ctx: Ctx): Promise<Outcome> {
  const spreads = (await packHandlers['GET /api/spreads']({} as never, ctx.req)) as {
    id: string;
    version: string;
    name: string;
    position_count: number;
    min_cards: number | null;
    max_cards: number | null;
    layout_type: string;
  }[];
  return out(
    'spread',
    spreads.map((s) => s.id),
    spreads.map((s) => ({
      id: s.id,
      ref: `${s.id}@${s.version}`,
      name: s.name,
      layout: s.layout_type,
      position_count: s.position_count,
      min_cards: s.min_cards,
      max_cards: s.max_cards,
    })),
  );
}

export async function getSpread(ctx: Ctx, a: Args<'get_spread'>): Promise<Outcome> {
  const s = (await guard(
    async () =>
      await packHandlers['GET /api/spreads/:ref'](
        {
          params: { ref: a.spread_id },
          query: { cards: a.card_count },
        } as never,
        ctx.req,
      ),
  )) as {
    id: string;
    version: string;
    name: string;
    positions: {
      key: string;
      order: number;
      label: string;
      meaning: string | null;
      optional: boolean;
      group: string | null;
      row: number | null;
      col: number | null;
    }[];
  };
  return out('spread', [s.id], {
    id: s.id,
    ref: `${s.id}@${s.version}`,
    name: s.name,
    positions: s.positions.map((p) => ({
      key: p.key,
      order: p.order,
      label: p.label,
      meaning: p.meaning,
      optional: p.optional,
      group: p.group,
      row: p.row,
      col: p.col,
    })),
  });
}

function orientationKeys(model: OrientationModel): string[] {
  if (model.type === 'binary') return ['upright', 'reversed'];
  if (model.type === 'banded') return (model.bands ?? []).map((b) => b.key);
  return ['upright'];
}

export async function getCard(ctx: Ctx, a: Args<'get_card'>): Promise<Outcome> {
  const { app } = ctx;
  let deckRef: string;
  let cardKey: string;
  if (a.card_ref) {
    const parsed = parseCardRef(a.card_ref);
    deckRef = parsed.deck_id;
    cardKey = parsed.card_key;
  } else {
    const defaultDeck = (await settingsDoc(app, ctx.userId)).default_deck_id;
    // Installed and in use only: a disabled deck or an older version must neither answer nor hide the live one.
    const decks = app.packs.ofKind('deck').filter((d) => d.enabled && app.packs.isLatest(d));
    const lookup = (list: typeof decks) =>
      list
        .map((d) => ({ d, c: d.loaded.manifest.cards.find((c) => c.canonical === a.canonical) }))
        .find((x) => x.c);
    // The default deck first; a key of another system (lenormand:28, rune:elder:fehu) falls back to every deck.
    const found = lookup(decks.filter((d) => d.pack_id === defaultDeck)) ?? lookup(decks);
    if (!found?.c) throw notFound('Card');
    deckRef = found.d.pack_id;
    cardKey = found.c.key;
  }
  const deck = app.packs.resolve('deck', deckRef);
  const card = deck?.loaded.manifest.cards.find((c) => c.key === cardKey);
  if (!deck || !card) throw notFound('Card');
  const chain = a.locale ? [a.locale, ...ctx.chain] : ctx.chain;
  const keys = a.orientation_key
    ? [a.orientation_key]
    : orientationKeys(orientationModelFor(deck.loaded.manifest, card) as OrientationModel);
  const red = await ctx.redactor(ctx.p.redaction);
  const text = red.text;
  const redactMeaning = (m: ResolvedMeaning) => ({
    ...m,
    correspondences: redactJson(red, m.correspondences),
    keywords: m.keywords.map(text),
    ...(m.text !== undefined ? { text: text(m.text) } : {}),
    ...(m.orientation_text !== undefined ? { orientation_text: text(m.orientation_text) } : {}),
    ...(m.position_text !== undefined ? { position_text: text(m.position_text) } : {}),
    notes: m.notes.map((n) => ({ ...n, text: text(n.text) })),
  });
  const meanings = Object.fromEntries(
    await Promise.all(
      keys.map(
        async (k) =>
          [
            k,
            redactMeaning(
              await meaningFor(app, ctx.userId, deck, {
                cardKey,
                orientationKey: k,
                localeChain: chain,
                spread:
                  a.spread_id && a.position_key
                    ? { id: a.spread_id, position_key: a.position_key }
                    : undefined,
                includeOverlays: a.include_overlays,
              }),
            ),
          ] as const,
      ),
    ),
  );
  return out('card', [`${deck.pack_id}/${cardKey}`], {
    card_ref: `${deck.pack_id}/${cardKey}`,
    canonical: card.canonical ?? null,
    // Pack text with the owner's own wording on top; their notes are not part of the answer (ADR-0043).
    name:
      (await personalNames(app, ctx.userId)).apply(
        'card',
        deck.pack_id,
        cardKey,
        card.name,
        chain,
        deck.loaded.manifest.default_locale ?? undefined,
      ) ?? card.name,
    meanings,
  });
}
