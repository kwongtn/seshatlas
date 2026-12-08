// Entity page data (SPEC §9): record, consent, stories, readings, related entities, derived charts and
// what has left the system about it (SPEC §10.5: ExportRecords listing it, per-entity exports).
import {
  type EntityConsentState,
  type EntityDetail,
  type EntityDetailQuery,
  type EntityStoryView,
  type ExportRecord,
  ReadingListQuery,
} from '@seshatlas/core';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { personalNames } from '../annotations/names.js';
import { ensureEntitySnapshots } from '../context/charts.js';
import type { Exec } from '../db/exec.js';
import {
  auditEvents,
  consentRecords,
  consentTexts,
  entities,
  entityLinks,
  entityStories,
  exportRecords,
} from '../db/schema.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { listReadings } from '../readings/list.js';
import { readingSummaries } from '../readings/views.js';
import { localeChain } from '../settings/store.js';
import {
  aliasesOf,
  consentStatus,
  type EntityRow,
  entityView,
  exportAllowed,
  readingCounts,
  redactionFloor,
} from './store.js';

const EXPORTS_SHOWN = 200;

export function storyView(s: typeof entityStories.$inferSelect): EntityStoryView {
  return {
    id: s.id,
    entity_id: s.entity_id,
    date: s.date,
    text: s.text,
    tags: s.tags,
    created_at: s.created_at,
    updated_at: s.updated_at,
    deleted_at: s.deleted_at,
  };
}

export async function consentState(db: Exec, row: EntityRow): Promise<EntityConsentState> {
  const history = (
    await db.rows(
      db
        .select()
        .from(consentRecords)
        .where(eq(consentRecords.entity_id, row.id))
        .orderBy(desc(consentRecords.created_at), desc(consentRecords.id)),
    )
  ).map(({ entity_id: _e, ...c }) => c);
  const current =
    (
      await db.row(
        db
          .select({ version: consentTexts.version })
          .from(consentTexts)
          .where(eq(consentTexts.user_id, row.user_id))
          .orderBy(desc(consentTexts.version))
          .limit(1),
      )
    )?.version ?? null;
  const cited = history[0]?.text_version ?? null;
  return {
    status: consentStatus(row),
    export_allowed: exportAllowed(row),
    redaction_min: redactionFloor(row),
    history,
    current_text_version: current,
    // D8: a consent given for an older text still counts; the page only says so.
    text_changed: current !== null && cited !== null && cited < current,
  };
}

async function related(db: Exec, id: string): Promise<EntityDetail['related']> {
  const rows = await db.rows(
    db
      .select({
        source: entityLinks.entity_id,
        target: entityLinks.target_id,
        relation: entityLinks.relation,
        note: entityLinks.note,
      })
      .from(entityLinks)
      .where(sql`${entityLinks.entity_id} = ${id} OR ${entityLinks.target_id} = ${id}`)
      .orderBy(asc(entityLinks.position)),
  );
  const other = (r: (typeof rows)[number]) => (r.source === id ? r.target : r.source);
  const ids = [...new Set(rows.map(other))];
  // scope: ids are the link targets of an entity the caller owns
  const live = new Map(
    ids.length
      ? (
          await db.rows(
            db
              .select({ id: entities.id, type: entities.type, name: entities.name })
              .from(entities)
              .where(and(sql`${entities.id} IN ${ids}`, isNull(entities.deleted_at))),
          )
        ).map((e) => [e.id, e])
      : [],
  );
  const aliases = await aliasesOf(db, [...live.keys()]);
  return rows.flatMap((r) => {
    const e = live.get(other(r));
    if (!e) return [];
    return [
      {
        entity: { ...e, aliases: aliases.get(e.id) ?? [] },
        relation: r.relation,
        note: r.note,
        direction: r.source === id ? ('outgoing' as const) : ('incoming' as const),
      },
    ];
  });
}

async function leftSystem(
  db: Exec,
  userId: string,
  id: string,
): Promise<EntityDetail['left_system']> {
  const exports = (
    await db.rows(
      db
        .select()
        .from(exportRecords)
        .where(
          and(
            eq(exportRecords.user_id, userId),
            sql`EXISTS (SELECT 1 FROM json_each(${exportRecords.entity_ids}) j WHERE j.value = ${id})`,
          ),
        )
        .orderBy(desc(exportRecords.created_at), desc(exportRecords.id))
        .limit(EXPORTS_SHOWN),
    )
  ).map(({ user_id: _u, ...e }) => e as ExportRecord);
  const entity_exports = (
    await db.rows(
      db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.user_id, userId),
            inArray(auditEvents.action, ['entity.export', 'entity.transfer_export']),
            eq(auditEvents.target_type, 'entity'),
            eq(auditEvents.target_id, id),
          ),
        )
        .orderBy(desc(auditEvents.created_at), desc(auditEvents.id))
        .limit(EXPORTS_SHOWN),
    )
  ).map((a) => ({
    id: a.id,
    created_at: a.created_at,
    readings: Number(a.details.readings ?? 0),
    attachments: Number(a.details.attachments ?? 0),
    bytes: Number(a.details.bytes ?? 0),
    ...(a.action === 'entity.transfer_export' ? { kind: 'transfer' as const } : {}),
  }));
  return { exports, entity_exports };
}

export async function entityDetail(
  req: Req,
  row: EntityRow,
  query: z.output<typeof EntityDetailQuery>,
): Promise<EntityDetail> {
  const { app } = req;
  const userId = uid(req);
  const db = app.db;
  const { snapshots: derived_charts, states: chart_states } = await ensureEntitySnapshots(
    app,
    userId,
    row,
  );
  const list = await listReadings(
    app,
    userId,
    ReadingListQuery.parse({ entity_id: row.id, cursor: query.cursor, limit: query.limit }),
  );
  const summaries = await readingSummaries(
    app,
    list.items,
    await localeChain(app, userId),
    undefined,
    await personalNames(app, userId),
  );
  return {
    entity: await entityView(db, row, app.config.fieldKey),
    consent: await consentState(db, row),
    stories: (
      await db.rows(
        db
          .select()
          .from(entityStories)
          .where(and(eq(entityStories.entity_id, row.id), isNull(entityStories.deleted_at)))
          .orderBy(
            desc(entityStories.date),
            desc(entityStories.created_at),
            desc(entityStories.id),
          ),
      )
    ).map(storyView),
    readings: {
      items: summaries.map((s, i) => {
        const r = list.items[i];
        const roles = [
          ...(r?.querent.type === 'entity' && r.querent.id === row.id ? ['querent' as const] : []),
          ...(r?.reader.type === 'entity' && r.reader.id === row.id ? ['reader' as const] : []),
          ...(r?.mentions.includes(row.id) ? ['mentioned' as const] : []),
        ];
        return { ...s, entity_roles: roles };
      }),
      next_cursor: list.next_cursor,
    },
    reading_count: (await readingCounts(db, [row.id])).get(row.id) ?? 0,
    related: await related(db, row.id),
    derived_charts,
    chart_states,
    left_system: await leftSystem(db, userId, row.id),
  };
}
