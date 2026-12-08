// Reading detail and list rows (api/views/readings.ts). P10: interpretations and everything hanging
// off them are read with `status = 'accepted' AND deleted_at IS NULL`, always through these helpers.
import {
  type AttachmentView,
  buildPath,
  crossCheckCards,
  type FollowUp,
  type InterpretationView,
  NO_NAMES,
  orientationModelFor,
  type PersonalNames,
  type Prediction,
  parseCardRef,
  type Reading,
  type ReadingDetail,
  type ReadingSummary,
} from '@seshatlas/core';
import { and, asc, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { personalNames } from '../annotations/names.js';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import {
  attachments,
  entities,
  followups,
  interpretations,
  predictions,
  revisions,
} from '../db/schema.js';
import {
  cardView,
  lineCardCount,
  orientationLabel,
  packLabel,
  spreadDetail,
} from '../packs/views.js';
import type { SnippetView } from '../search/fts.js';
import { readingMethodPack, readingMethodView } from './method-context.js';

type AttachmentRow = typeof attachments.$inferSelect;
type InterpretationRow = typeof interpretations.$inferSelect;

export function attachmentView(a: AttachmentRow): AttachmentView {
  return {
    id: a.id,
    owner_type: a.owner_type,
    owner_id: a.owner_id,
    kind: a.kind,
    mime: a.mime,
    bytes: a.bytes,
    sha256: a.sha256,
    width: a.width,
    height: a.height,
    caption: a.caption,
    exif_stripped: a.exif_stripped,
    created_at: a.created_at,
    deleted_at: a.deleted_at,
    url: buildPath('/api/attachments/:id', { id: a.id }),
    thumb_url: buildPath('/api/attachments/:id/thumb', { id: a.id }),
  };
}

/** Names of the live entities among `ids` (a trashed entity's name is not shown anywhere). */
export async function liveEntityNames(
  db: Exec,
  ids: readonly string[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  // scope: names of entity ids of readings the caller already loaded
  return new Map(
    (
      await db.rows(
        db
          .select({ id: entities.id, name: entities.name })
          .from(entities)
          .where(and(inArray(entities.id, [...new Set(ids)]), isNull(entities.deleted_at))),
      )
    ).map((e) => [e.id, e.name]),
  );
}

const querentId = (r: Reading) => (r.querent.type === 'entity' ? [r.querent.id] : []);

/** P10 filter for every read of interpretations. */
export const acceptedInterpretation = and(
  eq(interpretations.status, 'accepted'),
  isNull(interpretations.deleted_at),
);

/** `cards_referenced` / `card_notes` entries that name no drawn card in any locale (SPEC §10.2 rule 3). */
export function inventedCards(
  app: AppContext,
  reading: Reading,
  structured: Parameters<typeof crossCheckCards>[0] | null,
): string[] {
  if (!structured) return [];
  const drawn = reading.placements.map((p) => {
    const deck = app.packs.resolve('deck', p.deck_override ?? reading.deck_ref ?? '');
    const card = deck?.loaded.manifest.cards.find(
      (c) => c.key === parseCardRef(p.card_ref).card_key,
    );
    return {
      card_ref: p.card_ref,
      canonical: card?.canonical ?? null,
      names: card ? (typeof card.name === 'string' ? [card.name] : Object.values(card.name)) : [],
    };
  });
  return crossCheckCards(structured, drawn).invented_cards;
}

export function interpretationView(
  app: AppContext,
  reading: Reading,
  i: InterpretationRow,
): InterpretationView {
  return {
    id: i.id,
    reading_id: i.reading_id,
    reading_revision: i.reading_revision,
    author: i.author,
    channel: i.channel,
    status: i.status,
    status_changed_at: i.status_changed_at,
    body_markdown: i.body_markdown,
    structured: i.structured,
    trailer_error: i.trailer_error,
    prompt_ref: i.prompt_ref,
    language: i.language,
    rating: i.rating,
    created_at: i.created_at,
    updated_at: i.updated_at,
    deleted_at: i.deleted_at,
    invented_cards: inventedCards(app, reading, i.structured),
  };
}

export function predictionView(p: typeof predictions.$inferSelect): Prediction {
  return {
    id: p.id,
    interpretation_id: p.interpretation_id,
    reading_id: p.reading_id,
    text: p.text,
    horizon: p.horizon,
    confidence: p.confidence,
    check_in_at: p.check_in_at,
    status: p.status,
    created_at: p.created_at,
    updated_at: p.updated_at,
    deleted_at: p.deleted_at,
  };
}

export function followupView(f: typeof followups.$inferSelect): FollowUp {
  return {
    id: f.id,
    reading_id: f.reading_id,
    prediction_id: f.prediction_id,
    recorded_at: f.recorded_at,
    outcome: f.outcome,
    text: f.text,
    rating: f.rating,
    created_at: f.created_at,
    updated_at: f.updated_at,
    deleted_at: f.deleted_at,
  };
}

export async function acceptedInterpretations(
  db: Exec,
  readingId: string,
): Promise<InterpretationRow[]> {
  return await db.rows(
    db
      .select()
      .from(interpretations)
      .where(and(eq(interpretations.reading_id, readingId), acceptedInterpretation))
      .orderBy(asc(interpretations.created_at), asc(interpretations.id)),
  );
}

/** Predictions of accepted, non-deleted interpretations (P10). */
export async function visiblePredictions(db: Exec, interpretationIds: string[]) {
  if (!interpretationIds.length) return [];
  return await db.rows(
    db
      .select()
      .from(predictions)
      .where(
        and(
          inArray(predictions.interpretation_id, interpretationIds),
          isNull(predictions.deleted_at),
        ),
      )
      .orderBy(asc(predictions.created_at), asc(predictions.id)),
  );
}

export async function readingDetail(
  app: AppContext,
  reading: Reading,
  chain: readonly string[],
  userId: string,
): Promise<ReadingDetail> {
  const db = app.db;
  const names = await personalNames(app, userId);
  const spreadRow = reading.spread_ref
    ? app.packs.resolve('spread', reading.spread_ref)
    : undefined;
  const spread = spreadRow
    ? spreadDetail(
        spreadRow,
        app.packs,
        chain,
        lineCardCount(spreadRow.loaded.manifest, reading.placements).cardCount,
        names,
      )
    : null;
  const positions = new Map((spread?.positions ?? []).map((p) => [p.key, p]));
  const placementViews = reading.placements.map((p) => {
    const deckRef = p.deck_override ?? reading.deck_ref ?? '';
    const deck = app.packs.resolve('deck', deckRef);
    const card = deck?.loaded.manifest.cards.find(
      (c) => c.key === parseCardRef(p.card_ref).card_key,
    );
    const dl = deck?.loaded.manifest.default_locale;
    return {
      ...p,
      deck_ref: deckRef,
      card: deck && card ? cardView(deck, card, chain, names) : null,
      orientation_label:
        deck && card
          ? orientationLabel(
              orientationModelFor(deck.loaded.manifest, card),
              p.orientation_key,
              chain,
              dl,
            )
          : null,
      position:
        p.role === 'position' && p.position_key ? (positions.get(p.position_key) ?? null) : null,
    };
  });
  // scope: photos of a reading the caller already loaded
  const atts = await db.rows(
    db
      .select()
      .from(attachments)
      .where(
        and(
          eq(attachments.owner_type, 'reading'),
          eq(attachments.owner_id, reading.id),
          isNull(attachments.deleted_at),
        ),
      )
      .orderBy(asc(attachments.created_at), asc(attachments.id)),
  );
  const interps = await acceptedInterpretations(db, reading.id);
  const preds = await visiblePredictions(
    db,
    interps.map((i) => i.id),
  );
  const fus = await db.rows(
    db
      .select()
      .from(followups)
      .where(and(eq(followups.reading_id, reading.id), isNull(followups.deleted_at)))
      .orderBy(asc(followups.recorded_ms), asc(followups.id)),
  );
  const revisionCount =
    (
      await db.row(
        db.select({ n: count() }).from(revisions).where(eq(revisions.reading_id, reading.id)),
      )
    )?.n ?? 1;
  return {
    reading,
    querent_name: (await liveEntityNames(db, querentId(reading))).values().next().value ?? null,
    deck: packLabel(app.packs, reading.deck_ref, chain, names),
    spread,
    placements: placementViews,
    attachments: atts.map(attachmentView),
    interpretations: interps.map((i) => interpretationView(app, reading, i)),
    predictions: preds.map(predictionView),
    followups: fus.map(followupView),
    revision_count: Math.max(1, revisionCount),
    ...(await readingMethodView(app, reading, userId)),
    method_pack: await readingMethodPack(app, userId, reading, chain),
  };
}

/** List rows for many readings at once (one query per related table, not per reading). */
export async function readingSummaries(
  app: AppContext,
  list: Reading[],
  chain: readonly string[],
  snippets: ReadonlyMap<string, SnippetView> = new Map(),
  names: PersonalNames = NO_NAMES,
): Promise<ReadingSummary[]> {
  if (!list.length) return [];
  const db = app.db;
  const ids = list.map((r) => r.id);
  // scope: photos of readings in the caller's own list
  const photoRows = await db.rows(
    db
      .select({
        owner: attachments.owner_id,
        id: attachments.id,
        n: sql<number>`count(*) over (partition by ${attachments.owner_id})`,
      })
      .from(attachments)
      .where(
        and(
          eq(attachments.owner_type, 'reading'),
          inArray(attachments.owner_id, ids),
          isNull(attachments.deleted_at),
        ),
      )
      .orderBy(asc(attachments.created_at), asc(attachments.id)),
  );
  const photos = new Map<string, { first: string; n: number }>();
  for (const p of photoRows) if (!photos.has(p.owner)) photos.set(p.owner, { first: p.id, n: p.n });
  const interpCounts = new Map(
    (
      await db.rows(
        db
          .select({ id: interpretations.reading_id, n: count() })
          .from(interpretations)
          .where(and(inArray(interpretations.reading_id, ids), acceptedInterpretation))
          .groupBy(interpretations.reading_id),
      )
    ).map((r) => [r.id, r.n]),
  );
  const openCounts = new Map(
    (
      await db.rows(
        db
          .select({ id: predictions.reading_id, n: count() })
          .from(predictions)
          .innerJoin(interpretations, eq(interpretations.id, predictions.interpretation_id))
          .where(
            and(
              inArray(predictions.reading_id, ids),
              eq(predictions.status, 'open'),
              isNull(predictions.deleted_at),
              acceptedInterpretation,
            ),
          )
          .groupBy(predictions.reading_id),
      )
    ).map((r) => [r.id, r.n]),
  );
  const outcomes = new Map<string, ReadingSummary['latest_outcome']>();
  for (const f of await db.rows(
    db
      .select({ id: followups.reading_id, outcome: followups.outcome })
      .from(followups)
      .where(and(inArray(followups.reading_id, ids), isNull(followups.deleted_at)))
      .orderBy(desc(followups.recorded_ms), desc(followups.id)),
  ))
    if (!outcomes.has(f.id)) outcomes.set(f.id, f.outcome);
  const querentNames = await liveEntityNames(db, list.flatMap(querentId));

  return list.map((r) => {
    const photo = photos.get(r.id);
    return {
      id: r.id,
      kind: r.kind,
      status: r.status,
      method: r.method,
      occurred_at: r.occurred_at,
      tz: r.tz,
      question: r.question,
      question_category: r.question_category,
      privacy: r.privacy,
      revision: r.revision,
      querent: r.querent,
      querent_name: r.querent.type === 'entity' ? (querentNames.get(r.querent.id) ?? null) : null,
      deck: packLabel(app.packs, r.deck_ref, chain, names),
      spread: packLabel(app.packs, r.spread_ref, chain, names),
      cards: r.placements.map((p) => {
        const deckRef = p.deck_override ?? r.deck_ref ?? '';
        const deck = app.packs.resolve('deck', deckRef);
        const card = deck?.loaded.manifest.cards.find(
          (c) => c.key === parseCardRef(p.card_ref).card_key,
        );
        const view = deck && card ? cardView(deck, card, chain, names) : undefined;
        return {
          placement_id: p.id,
          role: p.role,
          position_key: p.position_key,
          card_ref: p.card_ref,
          name: view?.name ?? p.card_ref,
          orientation_key: p.orientation_key,
          orientation_label:
            deck && card
              ? orientationLabel(
                  orientationModelFor(deck.loaded.manifest, card),
                  p.orientation_key,
                  chain,
                )
              : null,
          thumb_url: view?.thumb_url ?? null,
        };
      }),
      cast: r.cast,
      tags: r.tags,
      photo_count: photo?.n ?? 0,
      thumb_url: photo ? buildPath('/api/attachments/:id/thumb', { id: photo.first }) : null,
      interpretation_count: interpCounts.get(r.id) ?? 0,
      open_prediction_count: openCounts.get(r.id) ?? 0,
      latest_outcome: outcomes.get(r.id) ?? null,
      snippet: snippets.get(r.id) ?? null,
      created_at: r.created_at,
      updated_at: r.updated_at,
      deleted_at: r.deleted_at,
    };
  });
}
