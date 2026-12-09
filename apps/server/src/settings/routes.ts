// Settings and the ICS feed secret (ADR-0007: token = HMAC(secret, feed id), never stored).
import {
  AppError,
  buildPath,
  CHART_SETTING_GROUPS,
  type ChartSettingsInput,
  type ChartSettingsView,
  encodeQuery,
  explicitChartKeys,
  resolveChartSettings,
  SettingsInput,
} from '@seshatlas/core';
import type { PackKindId } from '@seshatlas/core/chartviz';
import { count, eq } from 'drizzle-orm';
import { hmac, randomHex } from '../auth/crypto.js';
import { changedChoices, chartChoiceProblems, chartPackStatuses } from '../context/chart-packs.js';
import { styleParts, styleRow } from '../context/chart-style.js';
import type { AppContext } from '../context.js';
import { settings, users } from '../db/schema.js';
import { providerVersionOf, resolveDiagramKind } from '../diagrams/installed.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { isRetiredPackId } from '../rectify/pack.js';
import { reqNow, serverNow } from '../time.js';
import { BACKUP_FIELDS, instanceDoc, saveInstance } from './instance.js';
import { loadSettings, type SettingsDoc, settingsView } from './store.js';

export function icsToken(secret: Uint8Array, feedId: string): string {
  return hmac(secret, `ics:${feedId}`);
}

function icsUrl(req: Req, feedId: string | null): string | null {
  if (!feedId) return null;
  const path = buildPath('/api/feeds/checkins.ics');
  return `${req.origin}${path}${encodeQuery({ token: icsToken(req.app.secret, feedId) })}`;
}

/** True when exactly one account exists, whatever its status. */
const soleAccount = async (app: AppContext) =>
  ((await app.db.row(app.db.select({ n: count() }).from(users)))?.n ?? 0) === 1;

async function row(req: Req) {
  const r = await loadSettings(req.app, uid(req));
  if (!r) throw notFound('Settings');
  return r;
}

async function setFeed(req: Req, feedId: string | null) {
  const updated_at = await reqNow(req);
  await req.app.db.exec(
    req.app.db
      .update(settings)
      .set({ ics_feed_id: feedId, updated_at })
      .where(eq(settings.user_id, uid(req))),
  );
  return { url: icsUrl(req, feedId) };
}

/**
 * A newly chosen active method pack must be an installed, enabled pack of that adapter (ADR-0045), and not a retired built-in (ADR-0114).
 * Only a CHANGED choice is checked, so a saved `rectification-soft` that a client sends back unchanged still saves (and reads as the default).
 */
function checkActiveMethodPacks(
  req: Req,
  before: Record<string, string>,
  after: Record<string, string>,
) {
  const errors = Object.entries(after)
    .filter(([adapter, id]) => before[adapter] !== id)
    .filter(
      ([adapter, id]) =>
        isRetiredPackId(id) ||
        !req.app.packs
          .ofKind('method')
          .some((p) => p.enabled && p.pack_id === id && p.loaded.manifest.adapter === adapter),
    )
    .map(([adapter]) => ({
      code: 'METHOD_PACK_UNKNOWN',
      detail: 'No installed method pack with that id serves this method',
      pointer: `/body/method_packs/active/${adapter}`,
    }));
  if (errors.length) throw new AppError('VALIDATION_FAILED', { errors });
}

/**
 * A newly chosen active guide must be an installed, enabled guide pack of that scope (ADR-0079): the id of a deck or
 * of a guide of another scope is refused with its own finding.
 */
function checkActiveGuidePacks(
  req: Req,
  before: Record<string, string>,
  after: Record<string, string>,
) {
  const guides = req.app.packs.ofKind('guide').filter((p) => p.enabled);
  const errors = Object.entries(after)
    .filter(([scope, id]) => before[scope] !== id)
    .flatMap(([scope, id]) => {
      const named = guides.filter((p) => p.pack_id === id);
      const pointer = `/body/guide_packs/active/${scope}`;
      if (named.length === 0)
        return [
          { code: 'GUIDE_PACK_UNKNOWN', detail: 'No installed guide pack has that id', pointer },
        ];
      if (!named.some((p) => p.loaded.manifest.scope === scope))
        return [
          {
            code: 'GUIDE_PACK_SCOPE_MISMATCH',
            detail: 'That guide pack is about another scope',
            pointer,
          },
        ];
      return [];
    });
  if (errors.length) throw new AppError('VALIDATION_FAILED', { errors });
}

/** A newly chosen chart style must be an installed, enabled chart-style pack that can be read (ADR-0075). */
function checkChartStyles(
  req: Req,
  before: Record<string, string | undefined>,
  after: Record<string, string | undefined>,
) {
  const errors = Object.entries(after)
    .filter(([family, id]) => id !== undefined && before[family] !== id)
    .filter(([, id]) => {
      const row = styleRow(req.app, id as string);
      return !row || !styleParts(row.loaded);
    })
    .map(([family]) => ({
      code: 'CHART_STYLE_UNKNOWN',
      detail: 'No installed chart style with that id',
      pointer: `/body/chart_styles/${family}`,
    }));
  if (errors.length) throw new AppError('VALIDATION_FAILED', { errors });
}

/**
 * A newly chosen diagram kind must be one an installed, enabled, valid diagram pack draws (CP-3, ADR-0134). A kind that was already chosen
 * stays whatever happened to its pack: removing or disabling a pack never breaks the stored choice, the picture falls back with a note.
 */
function checkChartDiagrams(req: Req, before: readonly string[], after: readonly PackKindId[]) {
  const errors = after.flatMap((kind, i) => {
    if (before.includes(kind)) return [];
    const r = resolveDiagramKind(req.app, kind, providerVersionOf);
    return r.ok
      ? []
      : [
          {
            code: 'DIAGRAM_PACK_UNKNOWN',
            detail: r.reason,
            pointer: `/body/chart_diagrams/kinds/${i}`,
          },
        ];
  });
  if (errors.length) throw new AppError('VALIDATION_FAILED', { errors });
}

/** The resolved chart group, the keys the person set, and the chart-data pack in use per chart. */
function chartsView(
  app: AppContext,
  charts: ChartSettingsInput | undefined,
  active: Record<string, string> | undefined,
): ChartSettingsView {
  return {
    ...resolveChartSettings(charts),
    explicit: explicitChartKeys(charts),
    packs: chartPackStatuses(app, charts, active),
  };
}

const drop = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined)) as T;

/** PATCH semantics: key by key, `null` clears a key, orbs merge key by key, `[]` extra bodies clear the list. */
function mergeCharts(
  old: ChartSettingsInput | undefined,
  body: ChartSettingsInput,
): ChartSettingsInput {
  const out: Record<string, unknown> = {};
  // The chart language (ADR-0058) sits beside the groups; null clears it. Sending it ends the old `ziwei.language` too.
  const language = body.language === undefined ? old?.language : body.language;
  if (language) out.language = language;
  for (const group of CHART_SETTING_GROUPS) {
    const merged = drop({ ...old?.[group], ...body[group] }) as Record<string, unknown>;
    if (group === 'ziwei' && body.language !== undefined) delete merged.language;
    if (group === 'western') {
      const orbs = drop({ ...old?.western?.orbs, ...body.western?.orbs });
      if (Object.keys(orbs).length) merged.orbs = orbs;
      else delete merged.orbs;
      if (Array.isArray(merged.extra_bodies) && merged.extra_bodies.length === 0)
        delete merged.extra_bodies;
    }
    if (Object.keys(merged).length) out[group] = merged;
  }
  return out as ChartSettingsInput;
}

/**
 * PUT replaces the document, but a top-level group the client left out keeps its stored value (N12: a partial document
 * must not lose the chart settings or the active packs). A group that is sent, even `{}`, replaces it.
 */
function keepAbsentGroups(sent: unknown, body: SettingsDoc, stored: SettingsDoc): SettingsDoc {
  const given = (sent ?? {}) as Record<string, unknown>;
  const out: Record<string, unknown> = { ...body };
  for (const k of Object.keys(SettingsInput.shape))
    if (!(k in given) && k in stored) out[k] = (stored as Record<string, unknown>)[k];
  return out as SettingsDoc;
}

export const settingsHandlers = {
  'GET /api/settings': async (_i, req) => {
    const r = await row(req);
    return await settingsView(req.app, r, icsUrl(req, r.ics_feed_id));
  },

  'PUT /api/settings': async ({ body: sent }, req) => {
    // One transaction from the read to the write: the document is built from what is stored (a group the client left out
    // is filled from it), so a copy read before another save committed would erase that save. Everything between is
    // synchronous or a database statement.
    const { r, body, updated_at } = await req.app.db.tx(async (tx) => {
      const r = await row(req);
      // `backup_*` are the instance's (MU.1): the stored copy may be stale, so compare with the instance's values. A field
      // the body leaves out keeps the instance value; a changed one is an admin's to change.
      const inst = await instanceDoc(req.app);
      const stored = {
        ...(r.data as SettingsDoc),
        ...Object.fromEntries(BACKUP_FIELDS.map((k) => [k, inst[k]])),
      } as SettingsDoc;
      const body = keepAbsentGroups(req.rawBody, sent, stored);
      const changed = BACKUP_FIELDS.filter((k) => body[k] !== inst[k]);
      if (changed.length && req.session?.role !== 'admin') throw new AppError('ADMIN_ONLY');
      checkActiveMethodPacks(
        req,
        r.data.method_packs?.active ?? {},
        body.method_packs?.active ?? {},
      );
      checkActiveGuidePacks(req, r.data.guide_packs?.active ?? {}, body.guide_packs?.active ?? {});
      checkChartStyles(req, r.data.chart_styles ?? {}, body.chart_styles ?? {});
      checkChartDiagrams(req, r.data.chart_diagrams?.kinds ?? [], body.chart_diagrams?.kinds ?? []);
      // A school, preset or body that the pack in use does not declare; only what this save changes is checked.
      const problems = chartChoiceProblems(
        req.app,
        changedChoices(
          r.data.charts,
          body.charts,
          r.data.method_packs?.active,
          body.method_packs?.active,
        ),
        body.method_packs?.active,
        '/body/charts',
      );
      if (problems.length) throw new AppError('VALIDATION_FAILED', { errors: problems });
      const updated_at = await serverNow(req.app, body.tz);
      await tx.exec(
        tx
          .update(settings)
          .set({ data: body, updated_at })
          .where(eq(settings.user_id, uid(req))),
      );
      // A one-person instance keeps one zone: the sole account's zone is also what the nightly slot and server stamps use.
      const patch = {
        ...Object.fromEntries(changed.map((k) => [k, body[k]])),
        ...(body.tz !== r.data.tz && (await soleAccount(req.app)) ? { default_tz: body.tz } : {}),
      };
      if (Object.keys(patch).length) await saveInstance(req.app, patch);
      return { r, body, updated_at };
    });
    return await settingsView(
      req.app,
      { ...r, data: body, updated_at },
      icsUrl(req, r.ics_feed_id),
    );
  },

  'GET /api/settings/charts': async (_i, req) => {
    const d = (await row(req)).data;
    return chartsView(req.app, d.charts, d.method_packs?.active);
  },

  // Only the keys sent change (ADR-0047, 0054); null clears one. A school, preset or body that the chart-data pack in
  // use does not declare is a 422 with a fixed sentence. A changed option changes the providers' cache keys, so the
  // stored charts are recomputed the next time they are read; nothing is deleted here.
  'PATCH /api/settings/charts': async ({ body }, req) => {
    // One transaction from the read to the write: `{ ...r.data, charts }` is the whole document, so a copy read before
    // another save committed would erase that save.
    const { charts, active } = await req.app.db.tx(async (tx) => {
      const r = await row(req);
      const active = r.data.method_packs?.active;
      const problems = chartChoiceProblems(req.app, body, active, '/body');
      if (problems.length) throw new AppError('VALIDATION_FAILED', { errors: problems });
      const charts = mergeCharts(r.data.charts, body);
      const updated_at = await serverNow(req.app, r.data.tz);
      await tx.exec(
        tx
          .update(settings)
          .set({ data: { ...r.data, charts }, updated_at })
          .where(eq(settings.user_id, uid(req))),
      );
      return { charts, active };
    });
    return chartsView(req.app, charts, active);
  },

  'POST /api/settings/ics-feed': async (_i, req) => {
    await row(req);
    return await setFeed(req, randomHex(16));
  },

  'DELETE /api/settings/ics-feed': async (_i, req) => {
    await row(req);
    return await setFeed(req, null);
  },
} satisfies Partial<Handlers>;
