// Global search, tags, card pages and the calendar heatmap (SPEC §8.4, §8.5).
import {
  type CardHit,
  type CardPage,
  type DeckCard,
  epochMs,
  foldForSearch,
  type LoadedDeck,
  orientationKeys,
  orientationModelFor,
  type PersonalNames,
  parseCardRef,
  type ReadingListQuery,
} from '@seshatlas/core';
import { and, count, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { personalNames } from '../annotations/names.js';
import type { AppContext } from '../context.js';
import { readings, readingTags, tags } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { meaningFor } from '../packs/meaning.js';
import { type Installed, refOf } from '../packs/registry.js';
import { cardView, orientationLabel, packLabel } from '../packs/views.js';
import { listReadings } from '../readings/list.js';
import { readingSummaries } from '../readings/views.js';
import { localeChain, settingsDoc } from '../settings/store.js';

type ListQuery = z.output<typeof ReadingListQuery>;
type CardHitView = z.infer<typeof CardHit>;

// The fold of full-text search (ADR-0140), for the text typed and the names it is compared with: case, accents and width do not
// matter, no server locale enters (`toLocaleLowerCase` did), and U+0000 goes (PostgreSQL text cannot hold one, 22021 on a bound needle).
const fold = foldForSearch;

function listQuery(q: Partial<ListQuery>): ListQuery {
  return { sort: 'occurred_desc', deleted: 'exclude', limit: 30, ...q };
}

export async function tagCounts(app: AppContext, userId: string, contains?: string) {
  const live = and(eq(readings.user_id, userId), isNull(readings.deleted_at));
  // The names are compared folded on both sides (café is found by cafe), which SQL cannot do on either backend: the account's
  // tag names are matched here and the count runs for those names only.
  // shortcut: the matching names are bound as a list, so one account with tens of thousands of matching tags would meet the
  // driver's parameter limit; upgrade by counting every tag and filtering the rows here.
  let names: string[] | undefined;
  if (contains) {
    const needle = fold(contains);
    if (!needle) return []; // text that folds to nothing (a lone combining mark, a zero-width space) names no tag; '' is in every name
    names = (
      await app.db.rows(
        app.db.select({ name: tags.name }).from(tags).where(eq(tags.user_id, userId)),
      )
    )
      .map((t) => t.name)
      .filter((n) => fold(n).includes(needle));
    if (!names.length) return [];
  }
  return await app.db.rows(
    app.db
      .select({
        name: tags.name,
        color: tags.color,
        description: tags.description,
        count: count(readings.id),
      })
      .from(tags)
      .innerJoin(readingTags, eq(readingTags.name, tags.name))
      .innerJoin(readings, and(eq(readings.id, readingTags.reading_id), live))
      .where(and(eq(tags.user_id, userId), names ? inArray(tags.name, names) : undefined))
      // (user_id, name) is the key: color and description follow from it, which PostgreSQL asks the GROUP BY to show
      .groupBy(tags.user_id, tags.name)
      .orderBy(sql`count(${readings.id}) DESC`, tags.name),
  );
}

/** Newest version of each deck only, so one card is not listed once per installed version. */
function latestDecks(app: AppContext): Installed<LoadedDeck>[] {
  return app.packs.ofKind('deck').filter((d) => d.enabled && app.packs.isLatest(d));
}

function cardHits(
  app: AppContext,
  q: string,
  chain: readonly string[],
  limit: number,
  own: PersonalNames,
): CardHitView[] {
  const needle = fold(q.trim());
  if (!needle) return []; // as for the tags: nothing to look for is no card, not every card
  const out: CardHitView[] = [];
  for (const deck of latestDecks(app)) {
    for (const card of deck.loaded.manifest.cards) {
      const packNames = typeof card.name === 'string' ? [card.name] : Object.values(card.name);
      const hay = [
        ...packNames,
        ...own.all('card', deck.pack_id, card.key),
        card.key,
        card.canonical ?? '',
      ].map(fold);
      if (!hay.some((h) => h.includes(needle))) continue;
      const view = cardView(deck, card, chain, own);
      out.push({
        card_ref: view.card_ref,
        canonical: view.canonical,
        name: view.name,
        deck: packLabel(app.packs, refOf(deck), chain, own) ?? {
          ref: refOf(deck),
          name: deck.pack_id,
          installed: true,
        },
        thumb_url: view.thumb_url,
      });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

async function findCard(req: Req, cardParam: string, deckParam: string | undefined) {
  const { app } = req;
  const isRef = cardParam.includes('/');
  const matches = (c: DeckCard) =>
    isRef ? c.key === parseCardRef(cardParam).card_key : c.canonical === cardParam;
  const candidates: Installed<LoadedDeck>[] = [];
  if (deckParam) {
    const d = app.packs.resolve('deck', deckParam);
    if (!d) throw notFound('Deck');
    candidates.push(d);
  } else if (isRef) {
    const d = app.packs.resolve('deck', parseCardRef(cardParam).deck_id);
    if (d) candidates.push(d);
  } else {
    const preferred = (await settingsDoc(app, uid(req))).default_deck_id;
    const p = preferred ? app.packs.resolve('deck', preferred) : undefined;
    if (p) candidates.push(p);
    candidates.push(...latestDecks(app));
  }
  for (const deck of candidates) {
    const card = deck.loaded.manifest.cards.find(matches);
    if (card) return { deck, card };
  }
  throw notFound('Card');
}

export const searchHandlers = {
  'GET /api/search': async ({ query }, req) => {
    const { app } = req;
    const userId = uid(req);
    const chain = await localeChain(app, userId);
    const names = await personalNames(app, userId);
    const res = await listReadings(
      app,
      userId,
      listQuery({ q: query.q, sort: 'relevance', limit: query.limit }),
    );
    return {
      readings: {
        items: await readingSummaries(app, res.items, chain, res.snippets, names),
        next_cursor: res.next_cursor,
      },
      cards: cardHits(app, query.q, chain, 10, names),
      tags: (await tagCounts(app, userId, query.q)).slice(0, 10),
    };
  },

  'GET /api/tags': async (_i, req) => await tagCounts(req.app, uid(req)),

  'GET /api/cards/:card': async ({ params, query }, req) => {
    const { app } = req;
    const userId = uid(req);
    const chain = await localeChain(app, userId);
    const { deck, card } = await findCard(req, params.card, query.deck);
    const names = await personalNames(app, userId);
    const view = cardView(deck, card, chain, names);
    const model = orientationModelFor(deck.loaded.manifest, card);
    const byCard = card.canonical
      ? sql`p.canonical = ${card.canonical}`
      : sql`p.card_ref = ${view.card_ref}`;
    const counted = await app.db.rawRows<{ key: string; n: number }>(
      sql`SELECT p.orientation_key AS key, count(*) AS n FROM placements p
          JOIN readings r ON r.id = p.reading_id
          WHERE r.user_id = ${userId} AND r.deleted_at IS NULL AND ${byCard}
          GROUP BY p.orientation_key`,
    );
    const counts = new Map(counted.map((c) => [c.key, c.n]));
    const keys = [...new Set([...orientationKeys(model), ...counts.keys()])];
    const filter = card.canonical ? { canonical: [card.canonical] } : { card_ref: [view.card_ref] };
    const page = await listReadings(
      app,
      userId,
      listQuery({ ...filter, cursor: query.cursor, limit: query.limit }),
    );
    const total =
      (
        await app.db.rawRow<{ n: number }>(
          sql`SELECT count(DISTINCT r.id) AS n FROM readings r JOIN placements p ON p.reading_id = r.id
            WHERE r.user_id = ${userId} AND r.deleted_at IS NULL AND ${byCard}`,
        )
      )?.n ?? 0;
    const out: CardPage = {
      card: view,
      deck: packLabel(app.packs, refOf(deck), chain, names) ?? {
        ref: refOf(deck),
        name: deck.pack_id,
        installed: true,
      },
      meaning: await meaningFor(app, userId, deck, {
        cardKey: card.key,
        orientationKey: query.orientation ?? 'upright',
        localeChain: chain,
      }),
      orientations: keys.map((key) => ({
        key,
        label: orientationLabel(model, key, chain, deck.loaded.manifest.default_locale),
        count: counts.get(key) ?? 0,
      })),
      readings: {
        items: await readingSummaries(app, page.items, chain, undefined, names),
        next_cursor: page.next_cursor,
      },
      total,
    };
    return out;
  },

  'GET /api/calendar': async ({ query }, req) => {
    const userId = uid(req);
    const kinds = query.kind;
    // occurred_at carries the offset of its own tz (enforced on write), so its date part is the local day.
    const from = epochMs(`${query.from}T00:00:00Z`) - 86_400_000;
    const to = epochMs(`${query.to}T23:59:59Z`) + 86_400_000;
    const rows = await req.app.db.rawRows<{ date: string; n: number }>(
      sql`SELECT substr(occurred_at, 1, 10) AS date, count(*) AS n FROM readings
          WHERE user_id = ${userId} AND deleted_at IS NULL
            AND occurred_ms BETWEEN ${from} AND ${to}
            AND substr(occurred_at, 1, 10) BETWEEN ${query.from} AND ${query.to}
            ${kinds?.length ? sql`AND kind IN ${kinds}` : sql``}
          GROUP BY date ORDER BY date`,
    );
    return { days: rows.map((r) => ({ date: r.date, count: r.n })) };
  },
} satisfies Partial<Handlers>;
