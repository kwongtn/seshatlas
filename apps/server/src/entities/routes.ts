// Entities (SPEC §5.9, §9, M3): CRUD, stories, links, consent, derived charts, export and purge. Every
// write is the person's own request (P10); no handler logs names or text.
import { AppError, newId, type RecordConsent } from '@seshatlas/core';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { clearChartCache, ensureEntitySnapshots } from '../context/charts.js';
import { copyEntityChart } from '../context/charts-copy.js';
import { exportEntityChart } from '../context/charts-export.js';
import { entityCharts } from '../context/charts-route.js';
import {
  consentRecords,
  consentTexts,
  entities,
  entityLinks,
  entityStories,
} from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { settingsDoc } from '../settings/store.js';
import { reqNow } from '../time.js';
import { exportEntity } from './export.js';
import { listEntities, suggestEntities } from './list.js';
import { consentState, entityDetail, storyView } from './page.js';
import { previewPurge, purgeEntity } from './purge.js';
import {
  createEntity,
  type EntityRow,
  entityRow,
  entityView,
  missingEntities,
  ownEntity,
  patchEntity,
  reindexEntity,
  reindexReadingsOf,
} from './store.js';

const liveRow = async (req: Req, id: string) => await ownEntity(req, id, true);

async function reloaded(req: Req, id: string) {
  const row = await entityRow(req.app.db, id);
  if (!row) throw new AppError('INTERNAL');
  return row;
}

async function refreshCharts(req: Req, id: string, force = false) {
  return ensureEntitySnapshots(req.app, uid(req), await reloaded(req, id), force);
}

async function setDeleted(req: Req, id: string, deleted: boolean) {
  await ownEntity(req, id);
  const now = await reqNow(req);
  const deleted_at = deleted ? now : null;
  await req.app.db.tx(async (tx) => {
    // scope: by id after ownEntity(req, id)
    const hit = await tx.exec(
      tx.update(entities).set({ deleted_at, updated_at: now }).where(eq(entities.id, id)),
    );
    // A purge that committed since ownEntity read the row leaves nothing to trash or restore: 404, as in serial order (H-H4a-14).
    if (hit.changes !== 1) throw notFound('Entity');
    // A trashed entity's names leave reading search; a restored one's come back.
    await reindexReadingsOf(req.app, tx, uid(req), id);
  });
  return { id, deleted_at };
}

/** A story of a live entity of the caller; `trashed` to reach soft-deleted ones (restore). */
async function ownStory(req: Req, id: string, state: 'live' | 'trashed' = 'live') {
  const s = await req.app.db.row(
    req.app.db.select().from(entityStories).where(eq(entityStories.id, id)),
  );
  if (!s || (state === 'live') !== (s.deleted_at === null)) throw notFound('Story');
  try {
    await liveRow(req, s.entity_id);
  } catch (e) {
    // the same 404 for another account's story as for an unknown one (MU.0b)
    if (e instanceof AppError && e.code === 'NOT_FOUND') throw notFound('Story');
    throw e;
  }
  return s;
}

async function setStoryDeleted(req: Req, id: string, deleted: boolean) {
  const s = await ownStory(req, id, deleted ? 'live' : 'trashed');
  const now = await reqNow(req);
  const deleted_at = deleted ? now : null;
  await req.app.db.tx(async (tx) => {
    // The state ownStory saw is part of the claim: a second trash or restore, or a purge of the person, matches no row (H-H4a-14).
    const hit = await tx.exec(
      tx
        .update(entityStories)
        .set({ deleted_at, updated_at: now })
        .where(
          and(
            eq(entityStories.id, id),
            deleted ? isNull(entityStories.deleted_at) : isNotNull(entityStories.deleted_at),
          ),
        ),
    );
    if (hit.changes !== 1) throw notFound('Story');
    await reindexEntity(tx, s.entity_id);
  });
  return { id, deleted_at };
}

const CITE_POINTER = { pointer: '/body/text_version' };

/**
 * The consent text version a consent cites (D7). With `professional.enabled`, a client's consent to LLM export must name
 * an existing version and a channel; a version that is named must exist in any case, so a record never holds a hash that
 * resolves to nothing.
 */
async function citedText(req: Req, row: EntityRow, body: RecordConsent) {
  const required =
    (await settingsDoc(req.app, uid(req))).professional?.enabled === true &&
    row.is_client &&
    body.llm_export;
  const missing = (detail: string) =>
    new AppError('CONSENT_TEXT_REQUIRED', {
      errors: [{ code: 'CONSENT_TEXT_REQUIRED', detail, ...CITE_POINTER }],
    });
  if (required && (body.text_version === undefined || body.channel === undefined))
    throw missing('Name the consent text version and how the consent was given.');
  if (body.text_version === undefined) return undefined;
  const text = await req.app.db.row(
    req.app.db
      .select({ version: consentTexts.version, text_hash: consentTexts.text_hash })
      .from(consentTexts)
      .where(and(eq(consentTexts.user_id, uid(req)), eq(consentTexts.version, body.text_version))),
  );
  if (!text) throw missing('No such consent text version.');
  return text;
}

export const entityHandlers = {
  'GET /api/entities': async ({ query }, req) => await listEntities(req.app, uid(req), query),

  'GET /api/entity-suggestions': async ({ query }, req) =>
    await suggestEntities(req.app, uid(req), query),

  'POST /api/entities': async ({ body }, req) => {
    const id = await createEntity(req.app, uid(req), body);
    await refreshCharts(req, id);
    return await entityView(req.app.db, await reloaded(req, id), req.app.config.fieldKey);
  },

  'GET /api/entities/:id': async ({ params, query }, req) =>
    entityDetail(req, await ownEntity(req, params.id), query),

  'PATCH /api/entities/:id': async ({ params, body }, req) => {
    await patchEntity(req.app, await liveRow(req, params.id), body);
    if (
      body.birth !== undefined ||
      body.gender !== undefined ||
      body.property !== undefined ||
      body.spellings !== undefined
    ) {
      // The in-memory charts of the old birth data are of no use now, and erasing a birth should erase them.
      clearChartCache();
      await refreshCharts(req, params.id);
    }
    return await entityView(req.app.db, await reloaded(req, params.id), req.app.config.fieldKey);
  },

  'DELETE /api/entities/:id': async ({ params }, req) => await setDeleted(req, params.id, true),
  'POST /api/entities/:id/restore': async ({ params }, req) =>
    await setDeleted(req, params.id, false),
  'POST /api/entities/:id/purge': ({ params, body }, req) => purgeEntity(req, params.id, body),
  'POST /api/entities/:id/purge-preview': async ({ params, body }, req) =>
    await previewPurge(req, params.id, body.scrub),
  'GET /api/entities/:id/export': ({ params }, req) => exportEntity(req, params.id),

  'POST /api/entities/:id/stories': async ({ params, body }, req) => {
    const now = await reqNow(req);
    const row = {
      id: newId(),
      entity_id: params.id,
      date: body.date,
      text: body.text,
      tags: body.tags,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
    await req.app.db.tx(async (tx) => {
      // The check and the insert are one transaction: a purge between them would turn this 404 into a foreign key error (H-H4a-12).
      await ownEntity(req, params.id, true, tx);
      await tx.exec(tx.insert(entityStories).values(row));
      await reindexEntity(tx, params.id);
    });
    return storyView(row);
  },

  'PATCH /api/stories/:id': async ({ params, body }, req) => {
    const s = await ownStory(req, params.id);
    const now = await reqNow(req);
    const next = await req.app.db.tx(async (tx) => {
      // Only the keys sent are written, and only to a story that is still live: two edits of different keys both stay (H-H4a-03).
      const [row] = await tx.rows(
        tx
          .update(entityStories)
          .set({
            ...(body.date !== undefined ? { date: body.date } : {}),
            ...(body.text !== undefined ? { text: body.text } : {}),
            ...(body.tags !== undefined ? { tags: body.tags } : {}),
            updated_at: now,
          })
          .where(and(eq(entityStories.id, s.id), isNull(entityStories.deleted_at)))
          .returning(),
      );
      if (!row) throw notFound('Story');
      await reindexEntity(tx, s.entity_id);
      return row;
    });
    return storyView(next);
  },

  'DELETE /api/stories/:id': async ({ params }, req) => await setStoryDeleted(req, params.id, true),
  'POST /api/stories/:id/restore': async ({ params }, req) =>
    await setStoryDeleted(req, params.id, false),

  'PUT /api/entities/:id/links': async ({ params, body }, req) => {
    const seen = new Set<string>();
    const links = body.links.filter((l) => {
      const k = `${l.entity_id}\0${l.relation}`;
      return !seen.has(k) && seen.add(k);
    });
    const now = await reqNow(req);
    // The person, the targets and the writes are one transaction: a purge between a check and the insert would turn the
    // 404 or the 422 into a foreign key 500 (H-H4a-11).
    const row = await req.app.db.tx(async (tx) => {
      const row = await ownEntity(req, params.id, true, tx);
      const missing = new Set(
        await missingEntities(
          tx,
          uid(req),
          links.map((l) => l.entity_id),
        ),
      );
      const bad = body.links.flatMap((l, i) =>
        l.entity_id === row.id
          ? [{ code: 'LINK_SELF', detail: 'An entity cannot link to itself', i }]
          : missing.has(l.entity_id)
            ? [{ code: 'ENTITY_UNKNOWN', detail: 'No such entity, or it is in the trash', i }]
            : [],
      );
      if (bad.length)
        throw new AppError('REFERENCE_INVALID', {
          errors: bad.map(({ code, detail, i }) => ({
            code,
            detail,
            pointer: `/body/links/${i}/entity_id`,
          })),
        });
      await tx.exec(tx.delete(entityLinks).where(eq(entityLinks.entity_id, row.id)));
      if (links.length)
        await tx.exec(
          tx.insert(entityLinks).values(
            links.map((l, position) => ({
              entity_id: row.id,
              target_id: l.entity_id,
              relation: l.relation,
              note: l.note ?? null,
              position,
            })),
          ),
        );
      // scope: by id of the row ownEntity returned
      await tx.exec(tx.update(entities).set({ updated_at: now }).where(eq(entities.id, row.id)));
      return row;
    });
    return await entityView(req.app.db, await reloaded(req, row.id), req.app.config.fieldKey);
  },

  'POST /api/entities/:id/consent': async ({ params, body }, req) => {
    // One transaction from the person to the history row (H-H4a-13): a purge in between is a 404 and not a foreign key 500, and
    // the stamps are taken after the gate, so `entities.consent` (what the gate reads) is always the newest history row.
    const row = await req.app.db.tx(async (tx) => {
      const row = await ownEntity(req, params.id, true, tx);
      // SPEC §13: a client's floor is pseudonymize; the bundle gate enforces it, so never store less.
      if (row.is_client && body.redaction_min === 'none')
        throw new AppError('VALIDATION_FAILED', {
          errors: [
            {
              code: 'REDACTION_MIN_TOO_LOW',
              pointer: '/body/redaction_min',
              detail: 'A client needs at least the pseudonymize profile.',
            },
          ],
        });
      const text = await citedText(req, row, body);
      const now = await reqNow(req);
      const recorded_at = body.recorded_at ?? now;
      // The gate reads `entities.consent` (EntityConsent has no text fields): the text and channel live on the record.
      const consent = {
        llm_export: body.llm_export,
        ...(body.redaction_min ? { redaction_min: body.redaction_min } : {}),
        recorded_at,
        ...(body.note ? { note: body.note } : {}),
      };
      await tx.exec(
        tx.insert(consentRecords).values({
          id: newId(),
          entity_id: row.id,
          llm_export: body.llm_export,
          redaction_min: body.redaction_min ?? null,
          recorded_at,
          note: body.note ?? null,
          text_version: text?.version ?? null,
          text_hash: text?.text_hash ?? null,
          channel: body.channel ?? null,
          created_at: now,
        }),
      );
      // scope: by id of the row ownEntity returned
      await tx.exec(
        tx.update(entities).set({ consent, updated_at: now }).where(eq(entities.id, row.id)),
      );
      return row;
    });
    return await consentState(req.app.db, await reloaded(req, row.id));
  },

  'POST /api/entities/:id/charts/recompute': async ({ params }, req) => {
    await liveRow(req, params.id);
    const { snapshots, states } = await refreshCharts(req, params.id, true);
    return { derived_charts: snapshots, chart_states: states };
  },

  'GET /api/entities/:id/charts': async ({ params, query }, req) =>
    entityCharts(req, await ownEntity(req, params.id), query),

  'POST /api/entities/:id/charts/copy': async ({ params, body }, req) =>
    copyEntityChart(req, await liveRow(req, params.id), body),

  'POST /api/entities/:id/charts/export': async ({ params, body }, req) =>
    exportEntityChart(req, await liveRow(req, params.id), body),
} satisfies Partial<Handlers>;
