// MRE Adopt and its undo (docs/handoffs/mre-contracts.md sections 3 and 6, plan 6.9, ADR-0108). The person's birth data is written only here, from
// a cookie session with a body the person confirmed (P10): a time inside the window, never `exact`, graded C, with the previous birth kept in an
// `adopt` revision of the case. The server cannot check the window against a derive (derived data is never stored), only against the body.
// Audit and logs hold counts and booleans only: no time, place, tz, name or source text.
import {
  type AdoptBody,
  type AdoptResult,
  type AdoptUndoResult,
  AppError,
  adoptSource,
  type BirthInput,
  EntityBirth,
  epochMs,
  isDocumentedBirth,
  type ProblemDetail,
  shortId,
  toOffsetTimestamp,
  wallClock,
} from '@seshatlas/core';
import { and, desc, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { clearChartCache, ensureEntitySnapshots } from '../context/charts.js';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { rectificationCaseRevisions, rectificationCases } from '../db/schema.js';
import { lunarDateOf } from '../entities/birth.js';
import { entityRow, patchEntity } from '../entities/store.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { audit } from '../jobs/audit.js';
import { reqNow, reqTz } from '../time.js';
import { caseRow, caseView, ownCase, writeRevision } from './store.js';

const cases = rectificationCases;

const finding = (code: string, detail: string, pointer?: string): ProblemDetail => ({
  code,
  detail,
  ...(pointer ? { pointer } : {}),
});

/** The person the case is about: it must exist, be the caller's and not be in the trash. */
async function personOf(tx: Exec, userId: string, entityId: string | null) {
  if (!entityId)
    throw new AppError('VALIDATION_FAILED', {
      errors: [finding('NO_ENTITY', 'This case is not linked to a person')],
    });
  const row = await entityRow(tx, entityId);
  if (!row || row.user_id !== userId || row.deleted_at !== null)
    throw new AppError('REFERENCE_INVALID', {
      errors: [finding('ENTITY_UNKNOWN', 'Not a person of this account', '/entity_id')],
    });
  return row;
}

/** A stored birth as the input that stores it again (both calendars survive the round trip). */
function inputOf(b: EntityBirth): BirthInput {
  const common = {
    tz: b.tz,
    ...(b.location ? { location: b.location } : {}),
    time_known: b.time_known,
    ...(b.source ? { source: b.source } : {}),
    ...(b.reliability ? { reliability: b.reliability } : {}),
  };
  return b.calendar === 'lunar'
    ? {
        ...common,
        calendar: 'lunar',
        lunar: lunarDateOf(b),
        time: wallClock(b.datetime, b.tz).slice(11, 16),
      }
    : { ...common, calendar: 'solar', datetime: b.datetime };
}

/** Charts kept in memory hold the old birth data (ADR-0047); the route for a birth edit does the same two calls. */
async function refreshCharts(app: AppContext, id: string) {
  clearChartCache();
  const row = await entityRow(app.db, id);
  if (row) await ensureEntitySnapshots(app, row.user_id, row);
}

/** The case after the write (the transaction is over, so this is the committed row). */
async function committed(app: AppContext, id: string) {
  const row = await caseRow(app.db, id);
  if (!row) throw notFound('Case');
  return caseView(app, row);
}

async function adopt(req: Req, caseId: string, body: AdoptBody): Promise<AdoptResult> {
  const { app } = req;
  const userId = uid(req);
  const out = await app.db.tx(async (tx) => {
    const cur = await caseRow(tx, caseId);
    if (!cur || cur.user_id !== userId || cur.deleted_at !== null) throw notFound('Case');
    const person = await personOf(tx, userId, cur.entity_id);
    const previous = person.birth ?? null;

    const { start, end } = body.window;
    const at = epochMs(body.birth_time);
    if (!(start <= at && at < end))
      throw new AppError('VALIDATION_FAILED', {
        errors: [
          finding(
            'BIRTH_TIME_OUTSIDE_WINDOW',
            'The birth time must lie inside the window',
            '/birth_time',
          ),
        ],
      });

    const documented = isDocumentedBirth(previous);
    if (documented) {
      if (body.confirm_replace === undefined) throw new AppError('ADOPT_REPLACES_DOCUMENTED');
      if (body.confirm_replace.trim().toLowerCase() !== shortId(person.id))
        throw new AppError('VALIDATION_FAILED', {
          errors: [
            finding('CONFIRM_MISMATCH', 'The confirmation does not match', '/confirm_replace'),
          ],
        });
    }

    const place = cur.settings.places.find((p) => p.id === body.place_id);
    if ((body.write_tz || body.write_location) && !place)
      throw new AppError('REFERENCE_INVALID', {
        errors: [finding('PLACE_UNKNOWN', 'Not a place of this case', '/place_id')],
      });
    const tz = body.write_tz && place ? place.tz : (previous?.tz ?? (await reqTz(req)));
    const location =
      body.write_location && place
        ? { ...(place.name ? { name: place.name } : {}), lat: place.lat, lon: place.lon }
        : previous?.location;
    const birth: BirthInput = {
      calendar: 'solar',
      datetime: toOffsetTimestamp(at, tz),
      tz,
      ...(location ? { location } : {}),
      time_known: 'approximate',
      source: adoptSource({
        caseId: cur.id,
        window: body.window,
        date: (await reqNow(req)).slice(0, 10),
      }),
      reliability: 'C',
    };

    const restore_revision = await writeRevision(app, tx, cur, 'adopt', {
      previous_birth: previous,
    });
    await patchEntity(app, person, { birth });
    // scope: by id of the case read inside this transaction and checked for the caller
    await tx.exec(
      tx
        .update(cases)
        .set({ status: 'adopted', updated_at: await reqNow(req), updated_ms: app.clock() })
        .where(eq(cases.id, cur.id)),
    );
    await audit(app, {
      userId,
      actor: 'user',
      action: 'rectify.adopt',
      target_type: 'rectification_case',
      target_id: cur.id,
      details: {
        window_ms: end - start,
        wrote_tz: body.write_tz,
        wrote_location: body.write_location,
        replaced_documented: documented,
      },
    });
    return { entity_id: person.id, restore_revision };
  });
  await refreshCharts(app, out.entity_id);
  const fresh = await entityRow(app.db, out.entity_id);
  const stored = EntityBirth.safeParse(fresh?.birth);
  if (!stored.success) throw new AppError('INTERNAL');
  return {
    case: await committed(app, caseId),
    entity_id: out.entity_id,
    birth: stored.data,
    restore_revision: out.restore_revision,
  };
}

async function undo(req: Req, caseId: string): Promise<z.output<typeof AdoptUndoResult>> {
  const { app } = req;
  const userId = uid(req);
  const out = await app.db.tx(async (tx) => {
    const cur = await caseRow(tx, caseId);
    if (!cur || cur.user_id !== userId || cur.deleted_at !== null) throw notFound('Case');
    const rev =
      cur.status === 'adopted'
        ? await tx.row(
            tx
              .select()
              .from(rectificationCaseRevisions)
              .where(
                and(
                  eq(rectificationCaseRevisions.case_id, cur.id),
                  eq(rectificationCaseRevisions.reason, 'adopt'),
                ),
              )
              .orderBy(desc(rectificationCaseRevisions.revision)),
          )
        : undefined;
    const previous = rev?.snapshot.previous_birth;
    const parsed = previous ? EntityBirth.safeParse(previous) : null;
    // previous_birth undefined: not written by Adopt. null: the person had no birth data before.
    if (previous === undefined || (parsed && !parsed.success))
      throw new AppError('VALIDATION_FAILED', {
        errors: [finding('NOTHING_TO_UNDO', 'There is no adoption to undo')],
      });
    const person = await personOf(tx, userId, cur.entity_id);
    await patchEntity(app, person, { birth: parsed?.success ? inputOf(parsed.data) : null });
    // scope: by id of the case read inside this transaction and checked for the caller
    await tx.exec(
      tx
        .update(cases)
        .set({ status: 'open', updated_at: await reqNow(req), updated_ms: app.clock() })
        .where(eq(cases.id, cur.id)),
    );
    await audit(app, {
      userId,
      actor: 'user',
      action: 'rectify.adopt.undo',
      target_type: 'rectification_case',
      target_id: cur.id,
      details: { had_previous_birth: previous !== null },
    });
    return person.id;
  });
  await refreshCharts(app, out);
  const row = await entityRow(app.db, out);
  const parsed = row?.birth ? EntityBirth.safeParse(row.birth) : null;
  return {
    case: await committed(app, caseId),
    entity_id: out,
    birth: parsed?.success ? parsed.data : null,
  };
}

export const adoptHandlers = {
  'POST /api/rectify/cases/:id/adopt': async ({ params, body }, req) => {
    const row = await ownCase(req, params.id, { live: true });
    return adopt(req, row.id, body);
  },

  'POST /api/rectify/cases/:id/adopt/undo': async ({ params }, req) => {
    const row = await ownCase(req, params.id, { live: true });
    return undo(req, row.id);
  },
} satisfies Partial<Handlers>;
