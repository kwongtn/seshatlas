// Reports (M9 slice B2, docs/handoffs/m9-contracts.md sections 3 and 5): a frozen snapshot of a session, printed by the
// browser. Everything in a report is the person's own text or a pack's name: the app composes nothing (P1, P2, D13), and
// an interpretation reaches a report only when it is accepted and not deleted (P10).
import {
  AppError,
  newId,
  parseCardRef,
  REPORT_TEMPLATE_VERSION,
  ReportContent,
  type ReportView,
} from '@seshatlas/core';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { entities, reports } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import { notFound, uid } from '../http/util.js';
import { recordAudit } from '../oauth/audit.js';
import { imagesInReport } from '../packs/views.js';
import { ownReading } from '../readings/routes.js';
import { loadReading } from '../readings/store.js';
import { readingDetail } from '../readings/views.js';
import { localeChain, settingsDoc } from '../settings/store.js';
import { reqNow } from '../time.js';

type ReportRow = typeof reports.$inferSelect;

const view = (r: ReportRow): ReportView => ({
  id: r.id,
  reading_id: r.reading_id,
  entity_id: r.entity_id,
  template_version: r.template_version,
  title: r.title,
  content: r.content,
  created_at: r.created_at,
});

/** The caller's report; the same 404 for a foreign and an unknown id. */
async function ownReport(app: AppContext, userId: string, id: string): Promise<ReportRow> {
  // scope: by id; the owner is compared on the next line
  const row = await app.db.row(app.db.select().from(reports).where(eq(reports.id, id)));
  if (!row || row.user_id !== userId || row.deleted_at !== null) throw notFound('Report');
  return row;
}

const invalid = (code: string, detail: string, pointer: string) =>
  new AppError('VALIDATION_FAILED', { errors: [{ code, detail, pointer }] });

export const reportHandlers = {
  // M9: scoped by uid
  'POST /api/readings/:id/reports': async ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    // One transaction from the first read to the insert (H-H3-10): a purge only rewrites text, so a report built from rows read
    // before the purge and inserted after it keeps the purged name, or is an orphan of a purged client. The body awaits statements
    // and pure work only; `ownReading`, `readingDetail`, `settingsDoc` and `reqNow` read through the root handle and join it.
    return await app.db.tx(async (tx) => {
      const row = await ownReading(req, params.id, true);
      if (row.kind !== 'session') throw new AppError('REPORT_NOT_SESSION');
      const reading = await loadReading(tx, row.id);
      const session = reading?.session;
      if (!reading || !session) throw new AppError('REPORT_NOT_SESSION');

      // The client's name goes in the report as it is: the report is for them (not redacted).
      const q = reading.querent;
      const client =
        q.type === 'entity'
          ? await tx.row(
              tx
                .select({ id: entities.id, name: entities.name })
                .from(entities)
                .where(
                  and(
                    eq(entities.id, q.id),
                    eq(entities.user_id, userId),
                    eq(entities.is_client, true),
                    isNull(entities.deleted_at),
                  ),
                ),
            )
          : undefined;
      if (!client)
        throw new AppError('SESSION_CLIENT_REQUIRED', {
          detail: 'The client of this session is missing, in the trash or not marked as a client',
        });

      const detail = await readingDetail(app, reading, await localeChain(app, userId), userId);
      // P10: `detail.interpretations` holds accepted, non-deleted interpretations of this reading and nothing else.
      const accepted = new Map(detail.interpretations.map((i) => [i.id, i]));
      const notAccepted = body.interpretation_ids.flatMap((id, i) => (accepted.has(id) ? [] : [i]));
      if (notAccepted.length)
        throw new AppError('INTERPRETATION_NOT_ACCEPTED', {
          errors: notAccepted.map((i) => ({
            code: 'INTERPRETATION_NOT_ACCEPTED',
            detail: 'Not an accepted interpretation of this reading',
            pointer: `/body/interpretation_ids/${i}`,
          })),
        });
      const picked = [...new Set(body.interpretation_ids)].flatMap((id) => accepted.get(id) ?? []);
      if (!session.client_visible_summary && !picked.length)
        throw new AppError('REPORT_NOTHING_SELECTED');

      const professional = (await settingsDoc(app, userId)).professional;
      const known = new Map((professional?.disclaimers ?? []).map((d) => [d.id, d]));
      const unknown = body.disclaimer_ids.findIndex((id) => !known.has(id));
      if (unknown >= 0)
        throw invalid(
          'DISCLAIMER_UNKNOWN',
          'No such disclaimer in the settings',
          `/body/disclaimer_ids/${unknown}`,
        );

      const positions = detail.placements.map((p) => {
        const deck = app.packs.resolve('deck', p.deck_ref);
        return {
          key: p.position_key ?? p.role,
          label: p.position?.label ?? null,
          card_key: parseCardRef(p.card_ref).card_key,
          orientation: p.orientation_key,
          // Named in the interface or card language, then the deck's own (AGENT-RULES decision 4).
          card_name: p.card?.name ?? p.card_ref,
          image_ref: deck && imagesInReport(deck) ? (p.card?.image_url ?? null) : null,
        };
      });
      const now = await reqNow(req);
      const content = ReportContent.parse({
        title: `${client.name} · ${reading.occurred_at.slice(0, 10)}`,
        created_at: now,
        practitioner_name: professional?.practitioner_name ?? null,
        client: { name: client.name },
        session: {
          occurred_at: reading.occurred_at,
          tz: reading.tz,
          duration_min: session.duration_min,
          mode: session.mode,
          // No fee in the session, or not asked for: no `fee` key.
          ...(body.include_fee && session.fee !== null
            ? { fee: { amount: session.fee, currency: session.currency } }
            : {}),
        },
        // Null only for a session with no spread and no cards. Cards without a spread: `id` and `name` are ''.
        spread:
          detail.spread || positions.length
            ? {
                id: reading.spread_ref?.slice(0, reading.spread_ref.lastIndexOf('@')) ?? '',
                name: detail.spread?.name ?? '',
                positions,
              }
            : null,
        summary: session.client_visible_summary,
        interpretations: picked.map((i) => ({
          id: i.id,
          body: i.body_markdown,
          position_key: null,
        })),
        ...(body.include_followups
          ? { followups: detail.followups.flatMap((f) => (f.text ? [{ text: f.text }] : [])) }
          : {}),
        disclaimers: [...new Set(body.disclaimer_ids)]
          .flatMap((id) => known.get(id) ?? [])
          .map(({ id, title, body: text }) => ({ id, title, body: text })),
      });
      const id = newId();
      await tx.exec(
        tx.insert(reports).values({
          id,
          user_id: userId,
          reading_id: reading.id,
          entity_id: client.id,
          template_version: REPORT_TEMPLATE_VERSION,
          title: content.title,
          content,
          created_at: now,
          deleted_at: null,
        }),
      );
      // Counts and ids only, never text. `entity_ids` is what the client's audit timeline reads (section 8).
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'report.create',
        targetType: 'report',
        targetId: id,
        details: {
          entity_ids: [client.id],
          reading_id: reading.id,
          interpretations: content.interpretations.length,
          followups: content.followups?.length ?? 0,
          disclaimers: content.disclaimers.length,
          fee: content.session.fee !== undefined,
        },
      });
      return view(await ownReport(app, userId, id));
    });
  },

  // M9: scoped by uid
  'GET /api/readings/:id/reports': async ({ params }, req) => {
    await ownReading(req, params.id);
    const items = await req.app.db.rows(
      req.app.db
        .select()
        .from(reports)
        .where(
          and(
            eq(reports.user_id, uid(req)),
            eq(reports.reading_id, params.id),
            isNull(reports.deleted_at),
          ),
        )
        .orderBy(desc(reports.created_at), desc(reports.id)),
    );
    return { items: items.map(view) };
  },

  // M9: scoped by uid
  'GET /api/reports/:id': async ({ params }, req) =>
    view(await ownReport(req.app, uid(req), params.id)),

  // M9: scoped by uid
  'DELETE /api/reports/:id': async ({ params }, req) => {
    const userId = uid(req);
    const row = await ownReport(req.app, userId, params.id);
    await req.app.db.tx(async (tx) => {
      // The claim: a request that read the row before a concurrent delete took it finds nothing here, and answers 404 as the second request of a serial pair does.
      const taken = await tx.exec(
        tx
          .delete(reports)
          .where(
            and(eq(reports.id, row.id), eq(reports.user_id, userId), isNull(reports.deleted_at)),
          ),
      );
      if (taken.changes !== 1) throw notFound('Report');
      await recordAudit(req.app, tx, {
        userId,
        actor: 'user',
        action: 'report.delete',
        targetType: 'report',
        targetId: row.id,
        details: { entity_ids: [row.entity_id], reading_id: row.reading_id },
      });
    });
    return { id: row.id };
  },
} satisfies Partial<Handlers>;
