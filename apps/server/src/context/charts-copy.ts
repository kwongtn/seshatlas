// POST /api/entities/:id/charts/copy (ADR-0050): a birth chart as Markdown for the clipboard. A copy is an
// export (P7, SPEC §10.5), so it takes the consent gate of every bundle and the chart gate of every chart
// egress (`chartsMayLeave`), and writes an ExportRecord (destination `clipboard`, `chart_ref`) and an
// AuditEvent in the same transaction as it answers. Neither holds the text: ids, a hash and a byte count.
// Displaying a chart (GET .../charts) is not an export and records nothing.
import {
  AppError,
  chartPlaceMayLeave,
  chartsMayLeave,
  type EntityChartCopy,
  type EntityChartCopyBody,
  type ExportRecord,
  newId,
  resolveProfile,
} from '@seshatlas/core';
import { sha256Hex } from '../auth/crypto.js';
import { auditEvents, exportRecords } from '../db/schema.js';
import { type EntityRow, redactableEntities } from '../entities/store.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { settingsDoc } from '../settings/store.js';
import { reqNow } from '../time.js';
import { chartSource, chartsAsOf, noonOf, onIds, todayOf } from './charts.js';
import { storedSnapshots } from './snapshots.js';

export async function copyEntityChart(
  req: Req,
  row: EntityRow,
  body: EntityChartCopyBody,
): Promise<EntityChartCopy> {
  const { app } = req;
  const userId = uid(req);
  const s = await settingsDoc(app, userId);
  const entity = (await redactableEntities(app.db, [row.id], false)).get(row.id);
  if (!entity) throw new AppError('NOT_FOUND');
  const resolution = resolveProfile(s.redaction_defaults.clipboard, null, [entity]);
  if (!resolution.ok)
    throw new AppError('CONSENT_REQUIRED', {
      detail: resolution.message,
      errors: [{ code: 'CONSENT_REQUIRED', detail: row.id }],
    });
  const { profile } = resolution;
  const o = s.redaction_options;
  if (!chartsMayLeave(profile, o, profile !== 'none' && o.coarsen_dates === 'month'))
    throw new AppError('CONSENT_REQUIRED', {
      detail:
        'Charts do not leave under this redaction profile, because they carry the birth date and time.',
      errors: [{ code: 'CHARTS_WITHHELD', detail: row.id }],
    });

  const src = await chartSource(app, userId);
  const as_of = body.as_of ?? (await todayOf(app, src.tz));
  const stored = await storedSnapshots(app, app.db, { type: 'entity', id: row.id }, onIds(src));
  const entries = await chartsAsOf(
    app,
    src,
    row,
    { at: noonOf(as_of, src.tz), tz: src.tz },
    { stored, withholdPlace: !chartPlaceMayLeave(profile, o) },
  );
  const entry = entries.find((e) => e.state.provider_id === body.provider_id);
  const content = entry?.snapshot?.rendered_text?.[body.language];
  if (!content)
    throw new AppError('VALIDATION_FAILED', {
      errors: [
        {
          code: 'CHART_NOT_COMPUTABLE',
          detail: entry?.state.message ?? 'This chart cannot be calculated.',
          pointer: '/body/provider_id',
        },
      ],
    });

  const now = await reqNow(req);
  const record = {
    id: newId(),
    user_id: userId,
    reading_id: null,
    reading_revision: null,
    entity_ids: [row.id],
    variant: 'minimal' as const,
    redaction_profile: profile,
    destination: 'clipboard',
    bundle_hash: `sha256:${sha256Hex(content)}`,
    bytes: Buffer.byteLength(content, 'utf8'),
    prompt_ref: null,
    chart_ref: {
      kind: 'entity_chart' as const,
      providers: [body.provider_id],
      as_of,
      language: body.language,
    },
    created_at: now,
  };
  await app.db.tx(async (tx) => {
    // scope: record is built above with user_id: userId
    await tx.exec(tx.insert(exportRecords).values(record));
    await tx.exec(
      tx.insert(auditEvents).values({
        id: newId(),
        user_id: userId,
        actor: 'user',
        action: 'entity.chart_copy',
        target_type: 'entity',
        target_id: row.id,
        details: {
          export_record_id: record.id,
          providers: record.chart_ref.providers,
          as_of,
          language: body.language,
          redaction_profile: profile,
          bundle_hash: record.bundle_hash,
          bytes: record.bytes,
        },
        created_at: now,
      }),
    );
  });
  const { user_id: _u, ...view } = record;
  return { export_record: view as ExportRecord, content };
}
