// The one reading write path (docs/IMPLEMENTATION.md §5.3): entity references and `@` mentions ->
// adapter check -> derive orientation -> context snapshots computed -> reading, placements, tags,
// mentions, Revision, snapshots and FTS row in one transaction.
import { isDeepStrictEqual } from 'node:util';
import {
  AppError,
  appErrorFromZod,
  coreChanged,
  epochMs,
  mergeReadingPatch,
  NO_NAMES,
  newId,
  type PatchReading,
  type PersonalNames,
  type Reading,
  type ReadingCore,
  type ReadingDraft,
} from '@seshatlas/core';
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { personalNames } from '../annotations/names.js';
import {
  freshSnapshots,
  providerOptions,
  storedSnapshots,
  writeSnapshots,
} from '../context/snapshots.js';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import {
  attachments,
  contextSnapshots,
  entities,
  entityAliases,
  interpretations,
  placements,
  readingMentions,
  readings,
  readingTags,
  revisions,
  tags,
} from '../db/schema.js';
import { parseMentions } from '../entities/mentions.js';
import { mentionTargets, missingEntities } from '../entities/store.js';
import { notFound } from '../http/util.js';
import { serverNow, userNow } from '../time.js';
import { checkReading, type DerivedPlacement, derivePlacement } from './adapter.js';
import { castSearchText, methodPackToStore } from './method-context.js';

export type ReadingRow = typeof readings.$inferSelect;

const querentKey = (q: Reading['querent']) => (q.type === 'entity' ? q.id : q.type);
const packId = (ref: string | null) => (ref ? ref.slice(0, ref.lastIndexOf('@')) : null);

export async function readingRow(db: Exec, id: string): Promise<ReadingRow | undefined> {
  // scope: by-id helper; every caller compares row.user_id (ownReading, liveReading, queue, bundle)
  return await db.row(db.select().from(readings).where(eq(readings.id, id)));
}

/** The stored reading as the API returns it; lists skip the snapshots (they never show them). */
export async function toReading(db: Exec, row: ReadingRow, withSnapshots = true): Promise<Reading> {
  const ps = await db.rows(
    db
      .select()
      .from(placements)
      .where(eq(placements.reading_id, row.id))
      .orderBy(asc(placements.sequence)),
  );
  const ts = await db.rows(
    db
      .select({ name: readingTags.name })
      .from(readingTags)
      .where(eq(readingTags.reading_id, row.id))
      .orderBy(asc(readingTags.position)),
  );
  // scope: photos of a reading the caller already loaded
  const atts = await db.rows(
    db
      .select({ id: attachments.id })
      .from(attachments)
      .where(
        and(
          eq(attachments.owner_type, 'reading'),
          eq(attachments.owner_id, row.id),
          isNull(attachments.deleted_at),
        ),
      )
      .orderBy(asc(attachments.created_at), asc(attachments.id)),
  );
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    method: row.method,
    occurred_at: row.occurred_at,
    tz: row.tz,
    location: row.location,
    querent: row.querent,
    reader: row.reader,
    question: row.question,
    question_category: row.question_category,
    context_notes: row.context_notes,
    deck_ref: row.deck_ref,
    spread_ref: row.spread_ref,
    placements: ps.map((p) => ({
      id: p.id,
      role: p.role,
      position_key: p.position_key,
      clarifies: p.clarifies,
      card_ref: p.card_ref,
      deck_override: p.deck_override,
      rotation_deg: p.rotation_deg,
      orientation_key: p.orientation_key,
      sequence: p.sequence,
      face_down: p.face_down,
      note: p.note,
    })),
    cast: row.cast,
    method_pack: row.method_pack,
    mentions: row.mentions,
    tags: ts.map((t) => t.name),
    attachments: atts.map((a) => a.id),
    // Rows of the providers enabled when they were last computed ('lunar' < 'moon', the default order).
    context_snapshots: withSnapshots
      ? (
          await db.rows(
            db
              .select()
              .from(contextSnapshots)
              .where(
                and(
                  eq(contextSnapshots.owner_type, 'reading'),
                  eq(contextSnapshots.owner_id, row.id),
                ),
              )
              .orderBy(asc(contextSnapshots.provider_id)),
          )
        ).map(({ owner_type: _t, owner_id: _o, ...snap }) => snap)
      : [],
    privacy: row.privacy,
    session: row.session,
    revision: row.revision,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
}

export async function loadReading(db: Exec, id: string): Promise<Reading | undefined> {
  const row = await readingRow(db, id);
  return row ? await toReading(db, row) : undefined;
}

export function coreOf(r: Pick<Reading, keyof ReadingCore>): ReadingCore {
  return {
    occurred_at: r.occurred_at,
    tz: r.tz,
    location: r.location,
    querent: r.querent,
    question: r.question,
    deck_ref: r.deck_ref,
    spread_ref: r.spread_ref,
    placements: r.placements,
    cast: r.cast,
  };
}

/** Card names in every locale, for the FTS `cards` column and invented-card checks. */
export function cardNames(
  app: AppContext,
  deckRef: string | null,
  cardRef: string,
  own: PersonalNames = NO_NAMES,
): string[] {
  const deck = deckRef ? app.packs.resolve('deck', deckRef) : undefined;
  const key = cardRef.slice(cardRef.lastIndexOf('/') + 1);
  const card = deck?.loaded.manifest.cards.find((c) => c.key === key);
  if (!card) return [cardRef];
  const names = typeof card.name === 'string' ? [card.name] : Object.values(card.name);
  const mine = own.all('card', deck?.pack_id ?? '', key);
  return [...new Set([...mine, ...names, cardRef, ...(card.canonical ? [card.canonical] : [])])];
}

/** Entity ids a reading refers to: querent, reader, mentions (in that order, once each). */
export function entityRefs(r: Pick<Reading, 'querent' | 'reader' | 'mentions'>): string[] {
  const ids = [
    ...(r.querent.type === 'entity' ? [r.querent.id] : []),
    ...(r.reader.type === 'entity' ? [r.reader.id] : []),
    ...r.mentions,
  ];
  return [...new Set(ids)];
}

/** Names and aliases of the live entities among `ids` (search finds a reading by them). */
async function liveEntityNames(db: Exec, ids: readonly string[]): Promise<string[]> {
  if (!ids.length) return [];
  // scope: names of entity ids of a reading the caller already loaded
  const rows = await db.rows(
    db
      .select({ id: entities.id, name: entities.name })
      .from(entities)
      .where(and(inArray(entities.id, [...ids]), isNull(entities.deleted_at))),
  );
  const aliases = await db.rows(
    db
      .select({ id: entityAliases.entity_id, alias: entityAliases.alias })
      .from(entityAliases)
      .where(
        inArray(
          entityAliases.entity_id,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(asc(entityAliases.position)),
  );
  return ids.flatMap((id) => {
    const r = rows.find((x) => x.id === id);
    return r ? [r.name, ...aliases.filter((a) => a.id === id).map((a) => a.alias)] : [];
  });
}

/**
 * Rewrites the reading's FTS row. P10: only accepted, non-deleted interpretation bodies. One transaction (a savepoint
 * under a caller's): the DELETE and the INSERT of two reindexes of one reading must not interleave (one rowid).
 */
export async function reindexReading(app: AppContext, db: Exec, readingId: string): Promise<void> {
  await db.tx(async (tx) => reindexReadingRow(app, tx, readingId));
}

async function reindexReadingRow(app: AppContext, db: Exec, readingId: string): Promise<void> {
  const row = await readingRow(db, readingId);
  if (!row) return;
  await db.rawExec(sql`DELETE FROM readings_fts WHERE rowid = ${row.seq}`);
  const r = await toReading(db, row, false);
  const names = (await liveEntityNames(db, entityRefs(r))).join('\n');
  const own = await personalNames(app, row.user_id);
  const cards = [
    ...r.placements.flatMap((p) => cardNames(app, p.deck_override ?? r.deck_ref, p.card_ref, own)),
    await castSearchText(app, row.user_id, r),
  ]
    .filter(Boolean)
    .join('\n');
  const bodies = (
    await db.rows(
      db
        .select({ body: interpretations.body_markdown })
        .from(interpretations)
        .where(
          and(
            eq(interpretations.reading_id, readingId),
            eq(interpretations.status, 'accepted'),
            isNull(interpretations.deleted_at),
          ),
        )
        .orderBy(asc(interpretations.created_at)),
    )
  )
    .map((i) => i.body)
    .join('\n\n');
  await db.rawExec(
    sql`INSERT INTO readings_fts(rowid, question, context_notes, tags, cards, interpretations, entities)
        VALUES (${row.seq}, ${r.question}, ${r.context_notes}, ${r.tags.join('\n')}, ${cards}, ${bodies}, ${names})`,
  );
}

type StoredPlacement = ReadingDraft['placements'][number] & { id: string } & DerivedPlacement;

interface WriteBase {
  id: string;
  user_id: string;
  revision: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

async function writeRows(
  db: Exec,
  base: WriteBase,
  draft: ReadingDraft,
  ps: StoredPlacement[],
): Promise<void> {
  const values = {
    ...base,
    kind: draft.kind,
    status: draft.status,
    method: draft.method,
    occurred_at: draft.occurred_at,
    occurred_ms: epochMs(draft.occurred_at),
    tz: draft.tz,
    location: draft.location,
    querent: draft.querent,
    querent_key: querentKey(draft.querent),
    reader: draft.reader,
    question: draft.question,
    question_category: draft.question_category,
    context_notes: draft.context_notes,
    deck_ref: draft.deck_ref,
    deck_id: packId(draft.deck_ref),
    spread_ref: draft.spread_ref,
    spread_id: packId(draft.spread_ref),
    cast: draft.cast,
    method_pack: draft.method_pack,
    mentions: draft.mentions,
    privacy: draft.privacy,
    session: draft.session,
  };
  // scope: values spreads WriteBase, which carries user_id (createReading, patchReading pass the caller's)
  await db.exec(
    db.insert(readings).values(values).onConflictDoUpdate({ target: readings.id, set: values }),
  );
  await db.exec(db.delete(placements).where(eq(placements.reading_id, base.id)));
  if (ps.length)
    await db.exec(
      db.insert(placements).values(
        ps.map((p) => ({
          id: p.id,
          reading_id: base.id,
          role: p.role,
          position_key: p.position_key,
          clarifies: p.clarifies,
          card_ref: p.card_ref,
          deck_override: p.deck_override,
          rotation_deg: p.rotation_deg,
          orientation_key: p.orientation_key,
          canonical: p.canonical,
          sequence: p.sequence,
          face_down: p.face_down,
          note: p.note,
        })),
      ),
    );
  await db.exec(db.delete(readingMentions).where(eq(readingMentions.reading_id, base.id)));
  if (draft.mentions.length)
    await db.exec(
      db.insert(readingMentions).values(
        draft.mentions.map((entity_id, position) => ({
          reading_id: base.id,
          entity_id,
          position,
        })),
      ),
    );
  await db.exec(db.delete(readingTags).where(eq(readingTags.reading_id, base.id)));
  if (draft.tags.length) {
    await db.exec(
      db
        .insert(tags)
        .values(
          draft.tags.map((name) => ({
            user_id: base.user_id,
            name,
            color: null,
            description: null,
          })),
        )
        .onConflictDoNothing(),
    );
    await db.exec(
      db
        .insert(readingTags)
        .values(draft.tags.map((name, position) => ({ reading_id: base.id, name, position }))),
    );
  }
}

async function insertRevision(
  db: Exec,
  readingId: string,
  revision: number,
  core: ReadingCore,
  reason: string | null,
  at: string,
) {
  await db.exec(
    db.insert(revisions).values({
      id: newId(),
      reading_id: readingId,
      revision,
      snapshot: core,
      reason,
      created_at: at,
    }),
  );
}

const bySequence = <T extends { sequence: number }>(ps: T[]) =>
  [...ps].sort((a, b) => a.sequence - b.sequence);

function storedPlacements(
  draft: ReadingDraft,
  ids: string[],
  derived: DerivedPlacement[],
): StoredPlacement[] {
  return bySequence(
    draft.placements.map((p, i) => ({
      ...p,
      id: ids[i] ?? newId(),
      orientation_key: derived[i]?.orientation_key ?? 'upright',
      canonical: derived[i]?.canonical ?? null,
    })),
  );
}

function placementPublic(p: StoredPlacement): Reading['placements'][number] {
  const { canonical: _derived, ...rest } = p;
  return rest;
}

async function assertFreshIds(
  db: Exec,
  ids: string[],
  pointer: (i: number) => string,
): Promise<void> {
  if (!ids.length) return;
  const clash = await db.rows(
    db.select({ id: placements.id }).from(placements).where(inArray(placements.id, ids)),
  );
  if (clash.length)
    throw new AppError('REFERENCE_INVALID', {
      errors: clash.map((c) => ({
        code: 'PLACEMENT_ID_TAKEN',
        detail: 'Placement id already used',
        pointer: pointer(ids.indexOf(c.id)),
      })),
    });
}

const MENTIONS_MAX = 100;

/**
 * Checks the entity references and returns the stored mentions: the given ones plus every `@Name`
 * in the text (SPEC §9). A new reference must name a live entity of the user; one the reading already
 * had may point at a trashed entity (trashing an entity does not lock its readings).
 */
async function referencedMentions(
  app: AppContext,
  userId: string,
  draft: ReadingDraft,
  current?: Reading,
): Promise<string[]> {
  const had = new Set(current ? entityRefs(current) : []);
  const refs: [string, string][] = [
    ...(draft.querent.type === 'entity' ? [[draft.querent.id, '/body/querent/id']] : []),
    ...(draft.reader.type === 'entity' ? [[draft.reader.id, '/body/reader/id']] : []),
    ...draft.mentions.map((id, i): [string, string] => [id, `/body/mentions/${i}`]),
  ] as [string, string][];
  const fresh = refs.filter(([id]) => !had.has(id));
  const missing = new Set(
    await missingEntities(
      app.db,
      userId,
      fresh.map(([id]) => id),
    ),
  );
  if (missing.size)
    throw new AppError('REFERENCE_INVALID', {
      errors: fresh
        .filter(([id]) => missing.has(id))
        .map(([, pointer]) => ({
          code: 'ENTITY_UNKNOWN',
          detail: 'No such entity, or it is in the trash',
          pointer,
        })),
    });
  const texts = [draft.question, draft.context_notes, ...draft.placements.map((p) => p.note ?? '')];
  const parsed = parseMentions(texts, await mentionTargets(app.db, userId));
  const mentions = [...new Set([...draft.mentions, ...parsed])];
  if (mentions.length > MENTIONS_MAX)
    throw new AppError('VALIDATION_FAILED', {
      errors: [
        {
          code: 'MENTIONS_TOO_MANY',
          detail: `At most ${MENTIONS_MAX} mentions`,
          pointer: '/body/mentions',
        },
      ],
    });
  return mentions;
}

/**
 * M9 D9: a session needs a client (an entity with `is_client`) as its querent. Checked on create, and on a patch
 * only when the kind becomes `session` or the querent changes: a purged client leaves an anonymous querent behind,
 * and that session stays editable. Runs after `referencedMentions`, so an unknown entity answers REFERENCE_INVALID.
 */
async function assertSessionClient(
  app: AppContext,
  userId: string,
  draft: ReadingDraft,
  current?: Reading,
): Promise<void> {
  if (draft.kind !== 'session') return;
  if (current?.kind === 'session' && querentKey(current.querent) === querentKey(draft.querent))
    return;
  const q = draft.querent;
  const isClient =
    q.type === 'entity' &&
    (await app.db.row(
      app.db
        .select({ id: entities.id })
        .from(entities)
        .where(
          and(eq(entities.id, q.id), eq(entities.user_id, userId), eq(entities.is_client, true)),
        ),
    )) !== undefined;
  if (!isClient)
    throw new AppError('SESSION_CLIENT_REQUIRED', {
      errors: [
        {
          code: 'SESSION_CLIENT_REQUIRED',
          detail: 'The querent of a session must be a client',
          pointer: '/body/querent',
        },
      ],
    });
}

const providerInput = (d: Pick<ReadingDraft, 'occurred_at' | 'tz' | 'location'>) => ({
  occurred_at: d.occurred_at,
  tz: d.tz,
  location: d.location,
});

export async function createReading(
  app: AppContext,
  userId: string,
  input: ReadingDraft,
): Promise<string> {
  const draft = {
    ...input,
    mentions: await referencedMentions(app, userId, input),
    method_pack: await methodPackToStore(app, userId, input),
  };
  await assertSessionClient(app, userId, draft);
  const derived = await checkReading(app, draft);
  const id = newId();
  const { snapshots } = await freshSnapshots(
    app,
    providerInput(draft),
    await providerOptions(app, userId),
    [],
    false,
    undefined,
    await userNow(app, userId),
  );
  const now = await serverNow(app, draft.tz);
  const given = draft.placements.flatMap((p) => (p.id ? [p.id] : []));
  return await app.db.tx(async (tx) => {
    await assertFreshIds(
      tx,
      given,
      (i) => `/body/placements/${draft.placements.findIndex((p) => p.id === given[i])}/id`,
    );
    const ps = storedPlacements(
      draft,
      draft.placements.map((p) => p.id ?? newId()),
      derived,
    );
    await writeRows(
      tx,
      { id, user_id: userId, revision: 1, created_at: now, updated_at: now, deleted_at: null },
      draft,
      ps,
    );
    await insertRevision(
      tx,
      id,
      1,
      coreOf({ ...draft, placements: ps.map(placementPublic) }),
      null,
      now,
    );
    await writeSnapshots(tx, { type: 'reading', id }, snapshots);
    await reindexReading(app, tx, id);
    return id;
  });
}

/**
 * Thrown by `patchReading` when the stored reading is not the one the patch was merged on, though its revision is the same (a
 * second patch of other fields, a photo, new snapshots): the patch is not wrong, its starting point is stale. The route reloads
 * and merges again, so both edits survive as they would have run one after the other (H-H4b-02). Not an API error.
 */
export class ReadingChanged extends Error {
  constructor() {
    super('The reading changed while the patch was prepared');
    this.name = 'ReadingChanged';
  }
}

export async function patchReading(
  app: AppContext,
  current: Reading,
  userId: string,
  patch: z.output<typeof PatchReading>,
): Promise<void> {
  if (patch.expected_revision !== current.revision)
    throw new AppError('REVISION_CONFLICT', {
      detail: `The reading is at revision ${current.revision}`,
    });
  const merged = mergeReadingPatch(current, patch);
  if (!merged.success) throw appErrorFromZod(merged.error, 'body');
  const draft = {
    ...merged.data,
    mentions: await referencedMentions(app, userId, merged.data, current),
    method_pack: await methodPackToStore(app, userId, merged.data, current),
  };
  await assertSessionClient(app, userId, draft, current);
  const known = new Set(current.placements.map((p) => p.id));
  const unknown = draft.placements.flatMap((p, i) => (p.id && !known.has(p.id) ? [i] : []));
  if (unknown.length)
    throw new AppError('REFERENCE_INVALID', {
      errors: unknown.map((i) => ({
        code: 'PLACEMENT_UNKNOWN',
        detail: 'Not a placement of this reading; omit the id for a new card',
        pointer: `/body/placements/${i}/id`,
      })),
    });
  const derived = await checkReading(app, draft);
  const ps = storedPlacements(
    draft,
    draft.placements.map((p) => p.id ?? newId()),
    derived,
  );
  const after = coreOf({ ...draft, placements: ps.map(placementPublic) });
  const changed = coreChanged(coreOf(current), after);
  const owner = { type: 'reading', id: current.id } as const;
  const context = await freshSnapshots(
    app,
    providerInput(draft),
    await providerOptions(app, userId),
    await storedSnapshots(app, app.db, owner),
    false,
    undefined,
    await userNow(app, userId),
  );
  const now = await serverNow(app, draft.tz);
  await app.db.tx(async (tx) => {
    // Re-check inside the transaction against what the patch was merged on (H-H4b-02): the whole stored reading, not its
    // revision alone, because a patch of non-core fields leaves the revision where it was and writeRows rewrites every field.
    const stored = await loadReading(tx, current.id);
    // Trashed or purged since the route looked: the answer a patch of a trashed reading gives.
    if (!stored || stored.deleted_at !== null) throw notFound('Reading');
    if (stored.revision !== current.revision) throw new AppError('REVISION_CONFLICT');
    if (!isDeepStrictEqual(stored, current)) throw new ReadingChanged();
    const revision = changed ? current.revision + 1 : current.revision;
    await writeRows(
      tx,
      {
        id: current.id,
        user_id: userId,
        revision,
        created_at: current.created_at,
        updated_at: now,
        deleted_at: null,
      },
      draft,
      ps,
    );
    if (changed) await insertRevision(tx, current.id, revision, after, patch.reason ?? null, now);
    if (context.changed) await writeSnapshots(tx, owner, context.snapshots);
    await reindexReading(app, tx, current.id);
  });
}

/**
 * Recomputes `orientation_key` and `canonical` of every placement drawn from `deckRef` (after the pack
 * was replaced). Derived caches only: no Revision (P3). Returns the number of placements changed.
 */
export async function rederivePlacements(app: AppContext, deckRef: string): Promise<number> {
  const touched = new Set<string>();
  await app.db.tx(async (tx) => {
    // The rows are read here, in the transaction that writes what is derived from them (H-H4b-11): a patch of a reading that
    // landed after an earlier read would otherwise get the keys of its old cards.
    // scope: global derived-cache refresh after a deck replace: every user's placements, by design
    const rows = await tx.rawRows<{
      id: string;
      reading_id: string;
      card_ref: string;
      rotation_deg: number;
      orientation_key: string;
      canonical: string | null;
    }>(
      sql`SELECT p.id, p.reading_id, p.card_ref, p.rotation_deg, p.orientation_key, p.canonical
          FROM placements p JOIN readings r ON r.id = p.reading_id
          WHERE coalesce(p.deck_override, r.deck_ref) = ${deckRef}`,
    );
    for (const p of rows) {
      const d = derivePlacement(app, deckRef, p.card_ref, p.rotation_deg);
      if (!d || (d.orientation_key === p.orientation_key && d.canonical === p.canonical)) continue;
      await tx.exec(tx.update(placements).set(d).where(eq(placements.id, p.id)));
      touched.add(p.reading_id);
    }
    for (const id of touched) await reindexReading(app, tx, id);
  });
  if (touched.size)
    app.log.info({ deck: deckRef, readings: touched.size }, 'orientation keys re-derived');
  return touched.size;
}

/**
 * Rewrites the search text of every cast reading of `method` (after a method pack was installed or replaced):
 * the names in it come from the pack that serves the reading, which may just have changed (ADR-0045).
 * Derived cache only: no Revision. Returns how many readings were rewritten.
 */
export async function reindexMethodReadings(app: AppContext, method: string): Promise<number> {
  // scope: global derived-cache refresh after a method pack install: every user's readings, by design
  const ids = await app.db.rows(
    app.db
      .select({ id: readings.id })
      .from(readings)
      .where(and(eq(readings.method, method), isNotNull(readings.cast))),
  );
  // About 1.3 ms a reading: 13 s for 10,000 on the one thread, so work in slices and let other requests in between.
  for (let i = 0; i < ids.length; i += 250) {
    await app.db.tx(async (tx) => {
      for (const { id } of ids.slice(i, i + 250)) await reindexReading(app, tx, id);
    });
    await new Promise((resolve) => setImmediate(resolve));
  }
  return ids.length;
}
