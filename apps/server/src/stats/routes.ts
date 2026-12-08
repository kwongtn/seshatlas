// `GET /api/stats` (SPEC §5.14, docs/handoffs/stats-core.md §2): the server gathers one StatsReading per
// live reading, core computes. P10: accepted, non-deleted interpretations only; follow-ups only when
// live and, if tied to a prediction, when that prediction and its interpretation are visible too.
import {
  computeStats,
  expandSpread,
  type LoadedDeck,
  type LoadedSpread,
  parseCardRef,
  type StatsFilter,
  type StatsQuery,
  type StatsReading,
} from '@seshatlas/core';
import { type SQL, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { AppContext } from '../context.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { meaningFor } from '../packs/meaning.js';
import type { Installed } from '../packs/registry.js';
import { filterConditions } from '../readings/list.js';

type Query = z.output<typeof StatsQuery>;
type StatsCard = NonNullable<StatsReading['placements'][number]['card']>;

interface ReadingRow {
  id: string;
  method: string;
  deck_ref: string | null;
  deck_id: string | null;
  spread_ref: string | null;
  querent_key: string;
  occurred_at: string;
  tz: string;
  question_category: string | null;
}

const json = <T>(s: string | null): T | null => (s === null ? null : (JSON.parse(s) as T));

/** Every live reading matching the filter, as core's statistics take it. */
export /*@m11*/async function statsReadings(
  app: AppContext,
  userId: string,
  q: Query,
  /** Extra WHERE conditions on `r` = readings (MCP: readings naming entities the client may not see). */
  extra: SQL[] = [],
): Promise<StatsReading[]> {
  // A looser SQL pre-filter is fine: core applies the filter again (`selectReadings`).
  const where = sql.join(
    [
      ...filterConditions(userId, {
        method: q.method,
        deck_id: q.deck,
        querent: q.querent,
        from: q.from,
        to: q.to,
        tags: q.tags,
        canonical: q.canonical,
      }),
      ...extra,
    ],
    sql` AND `,
  );
  // scope: where is filterConditions(userId, ...) built above
  const ids = sql`SELECT r.id FROM readings r WHERE ${where}`;
  // scope: where is filterConditions(userId, ...) built above
  const rows = await app.db.rawRows<ReadingRow>(
    sql`SELECT r.id, r.method, r.deck_ref, r.deck_id, r.spread_ref, r.querent_key, r.occurred_at, r.tz,
          r.question_category FROM readings r WHERE ${where}`,
  );
  const tags = new Map<string, string[]>();
  for (const t of await app.db.rawRows<{ reading_id: string; name: string }>(
    sql`SELECT reading_id, name FROM reading_tags WHERE reading_id IN (${ids}) ORDER BY position`,
  ))
    (tags.get(t.reading_id) ?? tags.set(t.reading_id, []).get(t.reading_id))?.push(t.name);
  const placements = new Map<string, StatsReading['placements'][number][]>();
  const deckOf = cached((ref: string) => app.packs.resolve('deck', ref));
  // the memo holds the promise: one statsCard read per key
  const cardOf = cached(async (key: string) => {
    const [ref = '', cardKey = ''] = key.split('\0');
    const deck = deckOf(ref);
    const card = deck?.loaded.manifest.cards.find((c) => c.key === cardKey);
    return deck && card ? await statsCard(app, userId, deck, card.key, card) : null;
  });
  const cellsOf = cached((key: string) => gridCells(app, key));
  const byReading = new Map(rows.map((r) => [r.id, r]));
  for (const p of await app.db.rawRows<{
    reading_id: string;
    role: StatsReading['placements'][number]['role'];
    card_ref: string;
    deck_override: string | null;
    orientation_key: string;
    canonical: string | null;
    position_key: string | null;
  }>(
    sql`SELECT reading_id, role, card_ref, deck_override, orientation_key, canonical, position_key
        FROM placements WHERE reading_id IN (${ids}) ORDER BY reading_id, sequence`,
  )) {
    const r = byReading.get(p.reading_id);
    if (!r) continue;
    const deckRef = p.deck_override ?? r.deck_ref ?? '';
    const deck = deckOf(deckRef);
    const list = placements.get(p.reading_id) ?? [];
    placements.set(p.reading_id, list);
    const cell =
      p.role === 'position' && p.position_key && r.spread_ref
        ? cellsOf(r.spread_ref)?.get(p.position_key)
        : undefined;
    list.push({
      role: p.role,
      card_ref: p.card_ref,
      deck_id: deck?.pack_id ?? parseCardRef(p.card_ref).deck_id,
      deck_size: deck?.loaded.manifest.cards.length ?? 0,
      canonical: p.canonical,
      orientation_key: p.orientation_key,
      card: await cardOf(`${deckRef}\0${parseCardRef(p.card_ref).card_key}`),
      ...(cell ?? {}),
    });
  }
  const interps = new Map<string, StatsReading['interpretations'][number][]>();
  for (const i of await app.db.rawRows<{
    id: string;
    reading_id: string;
    author: string;
    prompt_ref: string | null;
    rating: number | null;
  }>(
    sql`SELECT id, reading_id, author, prompt_ref, rating FROM interpretations
        WHERE status = 'accepted' AND deleted_at IS NULL AND reading_id IN (${ids})
        ORDER BY created_at, id`,
  )) {
    const a = json<{ type: 'human' } | { type: 'llm'; provider: string; model: string }>(i.author);
    const pr = json<{ template_id: string; template_version: number }>(i.prompt_ref);
    const list = interps.get(i.reading_id) ?? [];
    interps.set(i.reading_id, list);
    list.push({
      id: i.id,
      status: 'accepted',
      author:
        a?.type === 'llm'
          ? { type: 'llm', provider: a.provider, model: a.model }
          : { type: 'human' },
      prompt_ref: pr
        ? { template_id: pr.template_id, template_version: pr.template_version }
        : null,
      rating: i.rating,
    });
  }
  const followups = new Map<string, StatsReading['followups'][number][]>();
  for (const f of await app.db.rawRows<{
    reading_id: string;
    prediction_id: string | null;
    interpretation_id: string | null;
    outcome: StatsReading['followups'][number]['outcome'];
  }>(
    sql`SELECT f.reading_id, f.prediction_id, i.id AS interpretation_id, f.outcome FROM followups f
        LEFT JOIN predictions p ON p.id = f.prediction_id AND p.deleted_at IS NULL
        LEFT JOIN interpretations i ON i.id = p.interpretation_id
          AND i.status = 'accepted' AND i.deleted_at IS NULL
        WHERE f.deleted_at IS NULL AND f.reading_id IN (${ids})
        ORDER BY f.recorded_ms, f.id`,
  )) {
    // A follow-up of a hidden prediction is not a whole-reading follow-up: leave it out.
    if (f.prediction_id !== null && f.interpretation_id === null) continue;
    const list = followups.get(f.reading_id) ?? [];
    followups.set(f.reading_id, list);
    list.push({ interpretation_id: f.interpretation_id, outcome: f.outcome });
  }
  return rows.map((r) => ({
    id: r.id,
    method: r.method,
    deck_id: r.deck_id,
    querent: r.querent_key,
    occurred_at: r.occurred_at,
    tz: r.tz,
    question_category: r.question_category,
    tags: tags.get(r.id) ?? [],
    placements: placements.get(r.id) ?? [],
    interpretations: interps.get(r.id) ?? [],
    followups: followups.get(r.id) ?? [],
  }));
}

function cached<T>(f: (key: string) => T): (key: string) => T {
  const m = new Map<string, T>();
  return (key) => {
    if (!m.has(key)) m.set(key, f(key));
    return m.get(key) as T;
  };
}

/** Deck data plus the resolved `correspondences.element` (base meanings, overlays, personal). */
/*@m11*/async function statsCard(
  app: AppContext,
  userId: string,
  deck: Installed<LoadedDeck>,
  cardKey: string,
  card: LoadedDeck['manifest']['cards'][number],
): Promise<StatsCard> {
  const resolved = await meaningFor(app, userId, deck, {
    cardKey,
    orientationKey: 'upright',
    localeChain: [],
  });
  const element = resolved.correspondences?.element;
  return {
    arcana: card.arcana ?? null,
    suit: card.suit ?? null,
    rank: card.rank ?? null,
    element: typeof element === 'string' ? element : null,
  };
}

/** Row, column and house per position of a grid spread (Lenormand); undefined for other layouts. */
function gridCells(app: AppContext, spreadRef: string) {
  const spread: Installed<LoadedSpread> | undefined = app.packs.resolve('spread', spreadRef);
  const m = spread?.loaded.manifest;
  if (m?.layout.type !== 'grid') return undefined;
  return new Map(
    expandSpread(m).map((p) => [
      p.key,
      { row: p.row ?? null, col: p.col ?? null, house: p.house ?? null },
    ]),
  );
}

export const statsHandlers = {
  'GET /api/stats': /*@m11*/async ({ query }, req) => {
    const filter: StatsFilter = {
      method: query.method,
      deck: query.deck,
      canonical: query.canonical,
      querent: query.querent,
      date_range: query.from || query.to ? { from: query.from, to: query.to } : undefined,
      tags: query.tags,
      include_roles: query.include_roles,
    };
    const defined = Object.fromEntries(
      Object.entries(filter).filter(([, v]) => v !== undefined),
    ) as StatsFilter;
    return computeStats(await statsReadings(req.app, uid(req), query), defined, {
      granularity: query.granularity,
    });
  },
} satisfies Partial<Handlers>;
