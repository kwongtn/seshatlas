// What an entity-transfer export would bring with the root entry (ET, ADR-0117): the readings that travel, and the other
// entries they and the root's links connect it to. `GET .../transfer/related` shows this to the person, who then decides
// per entry; the export recomputes it, so a choice can only name an entry this lists.
import type { TransferRelatedEntity, TransferRelatedWhy } from '@seshatlas/core';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { AppContext } from '../../context.js';
import { attachments, entities, entityLinks, interpretations, readings } from '../../db/schema.js';
import { foldName } from '../mentions.js';
import { type EntityRow, readingIdsOf } from '../store.js';

type ReadingRow = typeof readings.$inferSelect;

export interface RelatedSet {
  entities: TransferRelatedEntity[];
  /** The live readings that travel, oldest first. Empty without `include_readings`. Never a client session. */
  readings: ReadingRow[];
  /** Live client sessions (`kind: session`) of the entry that stay behind: they hold fees, booking references and what the client was told. */
  sessionsExcluded: number;
}

const WHY: readonly TransferRelatedWhy[] = ['link', 'querent', 'reader', 'mentioned'];

/**
 * Live readings of the account where the entry is querent, reader or mentioned, split into those that travel and the
 * number of client sessions left behind (a session is a professional record, never part of a transfer, ADR-0117).
 */
async function travelling(app: AppContext, userId: string, root: EntityRow) {
  const ids = await readingIdsOf(app.db, userId, root.id);
  const rows = ids.length
    ? await app.db.rows(
        app.db
          .select()
          .from(readings)
          .where(
            and(
              eq(readings.user_id, userId),
              inArray(readings.id, ids),
              isNull(readings.deleted_at),
            ),
          )
          .orderBy(asc(readings.occurred_ms), asc(readings.id)),
      )
    : [];
  return {
    rows: rows.filter((r) => r.kind !== 'session'),
    sessionsExcluded: rows.filter((r) => r.kind === 'session').length,
  };
}

export async function relatedOf(
  app: AppContext,
  userId: string,
  root: EntityRow,
  includeReadings: boolean,
): Promise<RelatedSet> {
  const db = app.db;
  const { rows, sessionsExcluded } = includeReadings
    ? await travelling(app, userId, root)
    : { rows: [], sessionsExcluded: 0 };
  const why = new Map<string, Set<TransferRelatedWhy>>();
  const note = (id: string, reason: TransferRelatedWhy) => {
    if (id === root.id) return;
    const set = why.get(id) ?? new Set();
    set.add(reason);
    why.set(id, set);
  };
  // scope: outgoing links of the entity the caller owns (ownEntity), and each target is filtered by user_id below
  for (const l of await db.rows(
    db.select().from(entityLinks).where(eq(entityLinks.entity_id, root.id)),
  ))
    note(l.target_id, 'link');
  for (const r of rows) {
    if (r.querent.type === 'entity') note(r.querent.id, 'querent');
    if (r.reader.type === 'entity') note(r.reader.id, 'reader');
    for (const m of r.mentions) note(m, 'mentioned');
  }
  // Only the account's own entries (a foreign or purged id is simply not listed), trashed ones included.
  const found = why.size
    ? await db.rows(
        db
          .select()
          .from(entities)
          .where(and(eq(entities.user_id, userId), inArray(entities.id, [...why.keys()]))),
      )
    : [];
  found.sort((a, b) => {
    const [x, y] = [foldName(a.name), foldName(b.name)];
    return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : 1;
  });
  return {
    readings: rows,
    sessionsExcluded,
    entities: found.map((e) => ({
      id: e.id,
      name: e.name,
      type: e.type,
      is_client: e.is_client,
      trashed: e.deleted_at !== null,
      pseudonym: e.pseudonym,
      why: WHY.filter((w) => why.get(e.id)?.has(w)),
    })),
  };
}

/** The live photos of the travelling readings and of their live interpretations (a photo has no readings of its own). */
export async function travellingAttachments(
  app: AppContext,
  userId: string,
  readingIds: readonly string[],
  interpretationIds: readonly string[],
) {
  const own = async (type: 'reading' | 'interpretation', ids: readonly string[]) =>
    ids.length
      ? await app.db.rows(
          app.db
            .select()
            .from(attachments)
            .where(
              and(
                eq(attachments.user_id, userId),
                eq(attachments.owner_type, type),
                inArray(attachments.owner_id, [...ids]),
                isNull(attachments.deleted_at),
              ),
            )
            .orderBy(asc(attachments.created_at), asc(attachments.id)),
        )
      : [];
  return [
    ...(await own('reading', readingIds)),
    ...(await own('interpretation', interpretationIds)),
  ];
}

/** The live interpretations of the travelling readings. */
export async function travellingInterpretations(app: AppContext, readingIds: readonly string[]) {
  if (!readingIds.length) return [];
  return await app.db.rows(
    app.db
      .select()
      .from(interpretations)
      .where(
        and(
          inArray(interpretations.reading_id, [...readingIds]),
          isNull(interpretations.deleted_at),
        ),
      )
      .orderBy(asc(interpretations.created_at), asc(interpretations.id)),
  );
}
