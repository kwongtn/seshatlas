// The one entity write path and its read helpers (SPEC §5.9, §9). Every write comes from the person's
// own request (P10). Names, aliases and stories are personal data: they never go into logs, audit
// details or error messages (only ids and counts do).
import {
  AppError,
  type ClientStored,
  type ClientView,
  type ClientWrite,
  type ConsentStatus,
  type CreateEntity,
  type EntityView,
  entityFloor,
  mayExport,
  newId,
  type PatchEntity,
  type ProviderInput,
  type RedactableEntity,
  spellingsOrNull,
  spellingTerms,
} from '@seshatlas/core';
import { and, asc, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { decryptField, encryptField, FieldDecryptError } from '../auth/field-crypto.js';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { jsonAt } from '../db/fragments.js';
import {
  entities,
  entityAliases,
  entityLinks,
  entityStories,
  pseudonymCounters,
  readingMentions,
  readings,
} from '../db/schema.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { reindexReading } from '../readings/store.js';
import { userNow } from '../time.js';
import { storedBirth } from './birth.js';
import { foldName, type MentionTarget } from './mentions.js';

export type EntityRow = typeof entities.$inferSelect;
type CreateBody = z.output<typeof CreateEntity>;
type PatchBody = z.output<typeof PatchEntity>;

export async function entityRow(db: Exec, id: string): Promise<EntityRow | undefined> {
  // scope: by-id helper; every caller compares row.user_id (ownEntity, visibleEntity, personOf) or took the id from a row that was compared (patchEntity)
  return await db.row(db.select().from(entities).where(eq(entities.id, id)));
}

/** The caller's entity (trashed ones too unless `live`); NOT_FOUND otherwise. `db` is the transaction when the check belongs to one. */
export async function ownEntity(
  req: Req,
  id: string,
  live = false,
  db: Exec = req.app.db,
): Promise<EntityRow> {
  const row = await entityRow(db, id);
  if (!row || row.user_id !== uid(req) || (live && row.deleted_at !== null))
    throw notFound('Entity');
  return row;
}

export async function aliasesOf(db: Exec, ids: readonly string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  if (!ids.length) return out;
  for (const a of await db.rows(
    db
      .select()
      .from(entityAliases)
      .where(inArray(entityAliases.entity_id, [...ids]))
      .orderBy(asc(entityAliases.entity_id), asc(entityAliases.position)),
  ))
    out.get(a.entity_id)?.push(a.alias);
  return out;
}

export function consentStatus(row: Pick<EntityRow, 'is_client' | 'consent'>): ConsentStatus {
  if (row.consent) return row.consent.llm_export ? 'granted' : 'refused';
  return row.is_client ? 'missing' : 'not_required';
}

/**
 * Consent gate inputs in the redaction layer's terms (null consent means none recorded). A client is
 * never exported below `pseudonymize` (SPEC §13): the consent route refuses `none` for one, so only an
 * entry whose own "In exports" choice was `none` before it became a client can hold it (ADR-0024).
 */
export const gateOf = (row: Pick<EntityRow, 'is_client' | 'consent'>) => ({
  is_client: row.is_client,
  consent:
    row.consent && row.is_client && row.consent.redaction_min === 'none'
      ? { ...row.consent, redaction_min: 'pseudonymize' as const }
      : (row.consent ?? undefined),
});
export const exportAllowed = (row: Pick<EntityRow, 'is_client' | 'consent'>) =>
  mayExport(gateOf(row));
export const redactionFloor = (row: Pick<EntityRow, 'is_client' | 'consent'>) =>
  entityFloor(gateOf(row));

/**
 * The client fields for their owner (D4): `contact` decrypted, or `null` with `contact_locked` when there is no key or
 * the stored value cannot be opened with it. Reading never fails and never says why.
 */
export function clientView(row: Pick<EntityRow, 'client'>, key: Buffer | null): ClientView | null {
  const c = row.client;
  if (!c) return null;
  let contact: string | null = null;
  let locked = false;
  if (c.contact !== null) {
    try {
      if (!key) throw new FieldDecryptError('no key');
      contact = decryptField(key, c.contact);
    } catch (e) {
      if (!(e instanceof FieldDecryptError)) throw e;
      locked = true;
    }
  }
  return {
    contact,
    contact_locked: locked,
    preferred_language: c.preferred_language,
    intake_notes: c.intake_notes,
    referral_source: c.referral_source,
    purge_after_months: c.purge_after_months,
  };
}

const NO_CLIENT: ClientStored = {
  contact: null,
  preferred_language: null,
  intake_notes: null,
  referral_source: null,
  purge_after_months: null,
};

/**
 * What `entities.client` becomes (undefined: unchanged). Key by key: a key that is sent replaces, `null` clears, an
 * absent key keeps the stored value (so a form that shows a locked contact as empty never wipes the ciphertext). A
 * contact is stored encrypted or not at all (FIELD_KEY_REQUIRED). `isClient`/`dropsFlag` are the entity's flag after
 * the write and whether this write turns it off.
 */
function nextClient(
  prev: ClientStored | null,
  write: ClientWrite | null | undefined,
  isClient: boolean,
  dropsFlag: boolean,
  key: Buffer | null,
): ClientStored | null | undefined {
  if (write && !isClient) throw new AppError('CLIENT_REQUIRED');
  if (dropsFlag && prev && write !== null) throw new AppError('CLIENT_DATA_PRESENT');
  if (write === undefined || write === null) return write;
  const base = prev ?? NO_CLIENT;
  const sent = <K extends keyof ClientStored>(k: K): ClientStored[K] =>
    write[k] === undefined ? base[k] : (write[k] as ClientStored[K]);
  let contact = base.contact;
  if (write.contact === null) contact = null;
  else if (write.contact !== undefined) {
    if (!key) throw new AppError('FIELD_KEY_REQUIRED');
    contact = encryptField(key, write.contact);
  }
  return {
    contact,
    preferred_language: sent('preferred_language'),
    intake_notes: sent('intake_notes'),
    referral_source: sent('referral_source'),
    purge_after_months: sent('purge_after_months'),
  };
}

export async function entityView(
  db: Exec,
  row: EntityRow,
  key: Buffer | null,
): Promise<EntityView> {
  const links = await db.rows(
    db
      .select()
      .from(entityLinks)
      .where(eq(entityLinks.entity_id, row.id))
      .orderBy(asc(entityLinks.position)),
  );
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    aliases: (await aliasesOf(db, [row.id])).get(row.id) ?? [],
    relationship: row.relationship,
    summary: row.summary,
    pseudonym: row.pseudonym,
    privacy_class: row.privacy_class,
    is_client: row.is_client,
    consent: row.consent,
    gender: row.gender,
    spellings: row.spellings,
    birth: row.birth,
    birth_lunar: row.birth_lunar,
    property: row.property,
    links: links.map((l) => ({ entity_id: l.target_id, relation: l.relation, note: l.note })),
    client: clientView(row, key),
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
}

const STORY_LIMIT = 10;

/**
 * Entities as the redaction layer and the bundle take them (deleted ones included: a trashed entity's
 * name still has to be redacted and its consent still applies). Stories: the 10 most recent live ones.
 */
export async function redactableEntities(
  db: Exec,
  ids: readonly string[],
  withStories: boolean,
): Promise<Map<string, RedactableEntity & { deleted: boolean }>> {
  const out = new Map<string, RedactableEntity & { deleted: boolean }>();
  if (!ids.length) return out;
  // scope: ids come from the caller's own readings, entities and bundles
  const rows = await db.rows(
    db
      .select()
      .from(entities)
      .where(inArray(entities.id, [...ids])),
  );
  const aliases = await aliasesOf(
    db,
    rows.map((r) => r.id),
  );
  for (const r of rows) {
    const stories = withStories
      ? (
          await db.rows(
            db
              .select()
              .from(entityStories)
              .where(and(eq(entityStories.entity_id, r.id), isNull(entityStories.deleted_at)))
              .orderBy(
                desc(entityStories.date),
                desc(entityStories.created_at),
                desc(entityStories.id),
              )
              .limit(STORY_LIMIT),
          )
        ).map((s) => ({ id: s.id, date: s.date, text: s.text, tags: s.tags }))
      : [];
    out.set(r.id, {
      id: r.id,
      type: r.type,
      name: r.name,
      aliases: aliases.get(r.id) ?? [],
      relationship: r.relationship,
      pseudonym: r.pseudonym,
      is_client: r.is_client,
      consent: gateOf(r).consent,
      summary: r.summary,
      stories,
      // Name terms for the redactor only: no bundle view and no MCP read lists this field (MM.3c.1).
      spellings: r.spellings,
      birth: r.birth,
      deleted: r.deleted_at !== null,
    });
  }
  return out;
}

/** Live entities' names and aliases, for `@` matching. */
export async function mentionTargets(db: Exec, userId: string): Promise<MentionTarget[]> {
  const rows = await db.rows(
    db
      .select({ id: entities.id, name: entities.name })
      .from(entities)
      .where(and(eq(entities.user_id, userId), isNull(entities.deleted_at))),
  );
  const aliases = await aliasesOf(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({ ...r, aliases: aliases.get(r.id) ?? [] }));
}

/** Rewrites the entity's FTS row (live stories only). */
export async function reindexEntity(db: Exec, id: string): Promise<void> {
  const row = await entityRow(db, id);
  if (!row) return;
  await db.rawExec(sql`DELETE FROM entities_fts WHERE rowid = ${row.seq}`);
  const stories = (
    await db.rows(
      db
        .select({ text: entityStories.text, tags: entityStories.tags })
        .from(entityStories)
        .where(and(eq(entityStories.entity_id, id), isNull(entityStories.deleted_at)))
        .orderBy(asc(entityStories.date), asc(entityStories.id)),
    )
  )
    .map((s) => [s.text, ...s.tags].join('\n'))
    .join('\n\n');
  const aliases = ((await aliasesOf(db, [id])).get(id) ?? []).join('\n');
  await db.rawExec(
    sql`INSERT INTO entities_fts(rowid, name, aliases, summary, stories)
        VALUES (${row.seq}, ${row.name}, ${aliases}, ${row.summary}, ${stories})`,
  );
}

/** Every reading of the account (trashed ones too) where its entity is querent, reader or mentioned. */
export async function readingIdsOf(db: Exec, userId: string, entityId: string): Promise<string[]> {
  // The account's own readings, by an equality on this table: PostgreSQL casts every reader it reads to jsonb, and one
  // account's odd label must not fail another's pages (a semi-join on the entity's owner did not hold the cast back).
  return (
    await db.rawRows<{ id: string }>(
      sql`SELECT r.id AS id FROM readings r WHERE r.user_id = ${userId} AND (r.querent_key = ${entityId}
          OR ${jsonAt(sql`r.reader`, 'id')} = ${entityId}
          OR EXISTS (SELECT 1 FROM reading_mentions m WHERE m.reading_id = r.id AND m.entity_id = ${entityId}))`,
    )
  ).map((r) => r.id);
}

/** Readings whose FTS `entities` column shows this entity's names. */
export async function reindexReadingsOf(
  app: AppContext,
  db: Exec,
  userId: string,
  entityId: string,
): Promise<void> {
  for (const id of await readingIdsOf(db, userId, entityId)) await reindexReading(app, db, id);
}

const TYPE_WORD: Readonly<Record<EntityRow['type'], string>> = {
  person: 'Person',
  property: 'Property',
  project: 'Project',
  pet: 'Pet',
  event: 'Event',
  organization: 'Organization',
  other: 'Entity',
};

/** 0 -> A, 25 -> Z, 26 -> AA. */
function letters(n: number): string {
  let s = '';
  for (let k = n + 1; k > 0; k = Math.floor((k - 1) / 26))
    s = String.fromCharCode(65 + ((k - 1) % 26)) + s;
  return s;
}

/** Next free "Person A/B/…" for the type; the counter never goes back, so purged ones are not reused. */
export async function allocatePseudonym(
  db: Exec,
  userId: string,
  type: EntityRow['type'],
): Promise<string> {
  const at =
    (
      await db.row(
        db
          .select({ next: pseudonymCounters.next })
          .from(pseudonymCounters)
          .where(and(eq(pseudonymCounters.user_id, userId), eq(pseudonymCounters.type, type))),
      )
    )?.next ?? 0;
  let n = at;
  let label = `${TYPE_WORD[type]} ${letters(n)}`;
  while (await pseudonymTaken(db, userId, label, null))
    label = `${TYPE_WORD[type]} ${letters(++n)}`;
  await db.exec(
    db
      .insert(pseudonymCounters)
      .values({ user_id: userId, type, next: n + 1 })
      .onConflictDoUpdate({
        target: [pseudonymCounters.user_id, pseudonymCounters.type],
        set: { next: n + 1 },
      }),
  );
  return label;
}

async function pseudonymTaken(
  db: Exec,
  userId: string,
  label: string,
  self: string | null,
): Promise<boolean> {
  const key = foldName(label);
  return !!(await db.row(
    db
      .select({ id: entities.id })
      .from(entities)
      .where(
        and(
          eq(entities.user_id, userId),
          eq(entities.pseudonym_key, key),
          ...(self ? [ne(entities.id, self)] : []),
        ),
      ),
  ));
}

/**
 * A chosen pseudonym must be unique and must not be anyone's name or alias: redaction would then
 * "replace" a name with itself (or with another person's name).
 */
async function checkPseudonym(
  db: Exec,
  userId: string,
  label: string,
  self: string | null,
  own: string[],
  others = true,
) {
  if (await pseudonymTaken(db, userId, label, self)) throw new AppError('PSEUDONYM_TAKEN');
  const key = foldName(label);
  const spelled = others
    ? (
        await db.rows(
          db
            .select({ id: entities.id, spellings: entities.spellings })
            .from(entities)
            .where(and(eq(entities.user_id, userId), isNull(entities.deleted_at))),
        )
      )
        .filter((r) => r.id !== self)
        .flatMap((r) => spellingTerms(r.spellings))
    : [];
  const names = [
    ...own,
    ...spelled,
    ...(others ? await mentionTargets(db, userId) : [])
      .filter((t) => t.id !== self)
      .flatMap((t) => [t.name, ...t.aliases]),
  ];
  if (names.some((n) => foldName(n) === key))
    throw new AppError('VALIDATION_FAILED', {
      errors: [
        {
          code: 'PSEUDONYM_IS_NAME',
          detail: 'A pseudonym cannot be a name or alias',
          pointer: '/body/pseudonym',
        },
      ],
    });
}

async function writeAliases(db: Exec, id: string, aliases: readonly string[]) {
  await db.exec(db.delete(entityAliases).where(eq(entityAliases.entity_id, id)));
  if (aliases.length)
    await db.exec(
      db
        .insert(entityAliases)
        .values(aliases.map((alias, position) => ({ entity_id: id, alias, position }))),
    );
}

/** The provider input of an entity's derived charts: the birth instant when its time is known. */
export function chartInput(row: Pick<EntityRow, 'birth'>): ProviderInput | null {
  const b = row.birth;
  if (!b || (b.time_known !== 'exact' && b.time_known !== 'approximate')) return null;
  return { occurred_at: b.datetime, tz: b.tz, location: b.location ?? null };
}

/** `property` facts belong to type `property` (PROPERTY_NOT_ALLOWED), whichever write sets the type or the facts. */
function checkProperty(type: EntityRow['type'], property: EntityRow['property']): void {
  if (property && type !== 'property') throw new AppError('PROPERTY_NOT_ALLOWED');
}

export async function createEntity(
  app: AppContext,
  userId: string,
  body: CreateBody,
): Promise<string> {
  const id = newId();
  const now = await userNow(app, userId);
  checkProperty(body.type, body.property);
  const birth = body.birth ? storedBirth(body.birth) : null;
  const client = nextClient(null, body.client, body.is_client, false, app.config.fieldKey) ?? null;
  await app.db.tx(async (tx) => {
    if (body.pseudonym)
      await checkPseudonym(tx, userId, body.pseudonym, null, [
        body.name,
        ...body.aliases,
        ...spellingTerms(body.spellings),
      ]);
    const pseudonym = body.pseudonym ?? (await allocatePseudonym(tx, userId, body.type));
    await tx.exec(
      tx.insert(entities).values({
        id,
        user_id: userId,
        type: body.type,
        name: body.name,
        name_key: foldName(body.name),
        relationship: body.relationship,
        summary: body.summary,
        pseudonym,
        pseudonym_key: foldName(pseudonym),
        privacy_class: body.privacy_class,
        is_client: body.is_client,
        consent: null,
        gender: body.gender,
        spellings: spellingsOrNull(body.spellings),
        birth: birth?.birth ?? null,
        birth_lunar: birth?.lunar ?? null,
        property: body.property,
        client,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      }),
    );
    await writeAliases(tx, id, body.aliases);
    await reindexEntity(tx, id);
  });
  return id;
}

/** `seen` is the row as the caller read it: only its id and owner are used, every decision is taken from the row read in the transaction. */
export async function patchEntity(
  app: AppContext,
  seen: EntityRow,
  body: PatchBody,
): Promise<void> {
  const now = await userNow(app, seen.user_id);
  await app.db.tx(async (tx) => {
    // Another request may have changed or trashed the entity since the caller read it (H-H4a-02): decide from the row as it is now.
    const row = await entityRow(tx, seen.id);
    if (!row || row.deleted_at !== null) throw notFound('Entity');
    // The facts after this write: a patch that leaves property alone still has to fit a new type.
    checkProperty(
      body.type ?? row.type,
      body.property === undefined ? row.property : body.property,
    );
    // Pure and synchronous, so it may run here: the errors come in the old order (property, birth, client).
    const birth = body.birth === undefined ? undefined : body.birth && storedBirth(body.birth);
    const client = nextClient(
      row.client,
      body.client,
      body.is_client ?? row.is_client,
      body.is_client === false,
      app.config.fieldKey,
    );
    const aliases = body.aliases ?? (await aliasesOf(tx, [row.id])).get(row.id) ?? [];
    const name = body.name ?? row.name;
    const own = [
      name,
      ...aliases,
      ...spellingTerms(body.spellings === undefined ? row.spellings : body.spellings),
    ];
    if (body.pseudonym !== undefined)
      await checkPseudonym(tx, row.user_id, body.pseudonym, row.id, own);
    else if (body.name !== undefined || body.aliases !== undefined || body.spellings !== undefined)
      await checkPseudonym(tx, row.user_id, row.pseudonym, row.id, own, false);
    // scope: by id of the caller's entity (row.user_id is used just above)
    await tx.exec(
      tx
        .update(entities)
        .set({
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.name !== undefined ? { name: body.name, name_key: foldName(body.name) } : {}),
          ...(body.relationship !== undefined ? { relationship: body.relationship } : {}),
          ...(body.summary !== undefined ? { summary: body.summary } : {}),
          ...(body.pseudonym !== undefined
            ? { pseudonym: body.pseudonym, pseudonym_key: foldName(body.pseudonym) }
            : {}),
          ...(body.privacy_class !== undefined ? { privacy_class: body.privacy_class } : {}),
          ...(body.is_client !== undefined ? { is_client: body.is_client } : {}),
          ...(client !== undefined ? { client } : {}),
          ...(body.gender !== undefined ? { gender: body.gender } : {}),
          ...(body.spellings !== undefined ? { spellings: spellingsOrNull(body.spellings) } : {}),
          ...(birth !== undefined
            ? { birth: birth?.birth ?? null, birth_lunar: birth?.lunar ?? null }
            : {}),
          ...(body.property !== undefined ? { property: body.property } : {}),
          updated_at: now,
        })
        .where(eq(entities.id, row.id)),
    );
    if (body.aliases !== undefined) await writeAliases(tx, row.id, body.aliases);
    await reindexEntity(tx, row.id);
    if (body.name !== undefined || body.aliases !== undefined)
      await reindexReadingsOf(app, tx, row.user_id, row.id);
  });
}

/** Ids that do not name a live entity of the user (deleted ones count as missing). */
export async function missingEntities(
  db: Exec,
  userId: string,
  ids: readonly string[],
): Promise<string[]> {
  if (!ids.length) return [];
  const live = new Set(
    (
      await db.rows(
        db
          .select({ id: entities.id })
          .from(entities)
          .where(
            and(
              eq(entities.user_id, userId),
              inArray(entities.id, [...ids]),
              isNull(entities.deleted_at),
            ),
          ),
      )
    ).map((r) => r.id),
  );
  return ids.filter((id) => !live.has(id));
}

/** Reading counts per entity of the account (live readings where it is querent, reader or mentioned); `ids` are all the account's. */
export async function readingCounts(
  db: Exec,
  userId: string,
  ids: readonly string[],
): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const list = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
  const readerId = jsonAt(sql`r.reader`, 'id');
  // The account's own readings on every arm, by an equality (see readingIdsOf): the cast of `r.reader` never reaches another account's rows.
  return new Map(
    (
      await db.rawRows<{ id: string; n: number }>(
        sql`SELECT entity_id AS id, count(DISTINCT reading_id) AS n FROM (
              SELECT r.querent_key AS entity_id, r.id AS reading_id FROM readings r
                WHERE r.user_id = ${userId} AND r.deleted_at IS NULL AND r.querent_key IN (${list})
              UNION ALL SELECT ${readerId}, r.id FROM readings r
                WHERE r.user_id = ${userId} AND r.deleted_at IS NULL AND ${readerId} IN (${list})
              UNION ALL SELECT m.entity_id, m.reading_id FROM ${readingMentions} m
                JOIN ${readings} r ON r.id = m.reading_id
                WHERE r.user_id = ${userId} AND r.deleted_at IS NULL AND m.entity_id IN (${list})
            ) GROUP BY entity_id`,
      )
    ).map((r) => [r.id, r.n]),
  );
}
