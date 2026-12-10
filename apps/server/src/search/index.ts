// The search index, as the write paths see it (ADR-0140 decision 12, ADR-0150): one call per reading or entity with its
// fields, built by the caller (readings/store.ts `reindexReading`, entities/store.ts `reindexEntity`: P10 and the live
// names are theirs), stored by search/fts.ts the way the backend needs (FTS5 on SQLite, readings_search and
// entities_search on PostgreSQL). These rows hold no user id: a query reaches one account's rows only through the
// callers' join on readings or entities with their user filter (P7 is the callers' job).
import { asc } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { entities, readings } from '../db/schema.js';
import { reindexEntity } from '../entities/store.js';
import { reindexReading } from '../readings/store.js';
import { dropOrphans, writeIndex } from './fts.js';

export { dropEntityIndex, dropReadingIndex } from './fts.js';

/** The six searchable fields of a reading, each as it is shown (lines joined with `\n`). */
export type ReadingFields = {
  question: string;
  context_notes: string;
  tags: string;
  cards: string;
  interpretations: string;
  entities: string;
};

/** The four searchable fields of an entity. */
export type EntityFields = { name: string; aliases: string; summary: string; stories: string };

/** Replaces the search row of the reading `seq` (readings.seq). */
export async function indexReading(db: Exec, seq: number, f: ReadingFields): Promise<void> {
  await writeIndex(db, 'readings', seq, [
    f.question,
    f.context_notes,
    f.tags,
    f.cards,
    f.interpretations,
    f.entities,
  ]);
}

/** Replaces the search row of the entity `seq` (entities.seq). */
export async function indexEntity(db: Exec, seq: number, f: EntityFields): Promise<void> {
  await writeIndex(db, 'entities', seq, [f.name, f.aliases, f.summary, f.stories]);
}

const BATCH = 250;

/**
 * Re-indexes every reading and entity of every account from the data, then drops the search rows whose reading or entity
 * is gone. For a database the dump tool filled (search rows are derived and never copied) and after a Node upgrade that
 * changes the Unicode version (the fold follows the engine, ADR-0140 decision 1). One transaction per 250 rows, so a
 * large journal does not hold one transaction open; a row written meanwhile is indexed by its own write path.
 */
export async function rebuildSearch(
  app: AppContext,
): Promise<{ readings: number; entities: number }> {
  const db = app.db;
  // scope: every account's readings, on purpose: the index of the whole database is rebuilt
  const rs = await db.rows(
    db.select({ id: readings.id }).from(readings).orderBy(asc(readings.seq)),
  );
  // scope: every account's entities, on purpose: the index of the whole database is rebuilt
  const es = await db.rows(
    db.select({ id: entities.id }).from(entities).orderBy(asc(entities.seq)),
  );
  for (let i = 0; i < rs.length; i += BATCH)
    await db.tx(async (tx) => {
      for (const { id } of rs.slice(i, i + BATCH)) await reindexReading(app, tx, id);
    });
  for (let i = 0; i < es.length; i += BATCH)
    await db.tx(async (tx) => {
      for (const { id } of es.slice(i, i + BATCH)) await reindexEntity(tx, id);
    });
  await db.tx(async (tx) => dropOrphans(tx));
  return { readings: rs.length, entities: es.length };
}
