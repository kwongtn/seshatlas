// POST /api/entities/:id/charts/export (ADR-0071): one chart as a static SVG file. A file leaves the system, so it takes the
// consent gate of every bundle, the chart gate (the birth date and time) and the place gate (the birth place, N1) of every
// chart egress, IN THAT ORDER and failing closed, with the same functions as the chart copy (ADR-0050). Then it writes one
// ExportRecord (destination `file`) and one AuditEvent in one transaction; neither holds the picture, a name, a place or
// birth data. If the record cannot be written nothing is returned. `preview` runs the same gates and builds the same bytes
// but writes no record: the owner's own screen is not an export.
import {
  AppError,
  type BaziPayload,
  type ChartExportKind,
  type ChartExportRequest,
  type ChartRef,
  chartLanguageChoice,
  chartLanguageFor,
  chartPlaceMayLeave,
  chartsMayLeave,
  createRedactor,
  type ErrorCode,
  newId,
  pseudonymOf,
  resolveProfile,
  type WesternPayload,
  type ZiweiPayload,
} from '@seshatlas/core';
import { MAX_BYTES, MAX_NODES, SceneError, sceneToSvg, walkNodes } from '@seshatlas/core/chartviz';
import { sha256Hex } from '../auth/crypto.js';
import { auditEvents, exportRecords } from '../db/schema.js';
import { type EntityRow, redactableEntities } from '../entities/store.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { settingsDoc } from '../settings/store.js';
import { serverNow } from '../time.js';
import { CHART_IDS, type ChartEntry, chartsAsOf, noonOf, todayOf } from './charts.js';
import { buildExportScene, type ExportParts, sceneCarriesPlace } from './charts-export-scene.js';
import { storedSnapshots } from './snapshots.js';

type Body = ChartExportRequest;

/**
 * The limits of ADR-0071 (plan section 7). They are fields of one object so a test can lower them; nothing else changes them.
 * `busy` is the one-export-at-a-time slot of this process.
 */
export const exportLimits = {
  max_nodes: MAX_NODES,
  max_bytes: MAX_BYTES,
  budget_ms: 10_000,
  busy: false,
};

const FILE_KIND: Record<ChartExportKind, string> = {
  western: 'western-wheel',
  ziwei: 'ziwei-chart',
  'bazi-pillars': 'bazi-pillars',
  'bazi-sky': 'bazi-sky',
};
/** The providers whose payloads a picture is drawn from. */
const PROVIDERS: Record<ChartExportKind, readonly (typeof CHART_IDS)[number][]> = {
  western: ['western-astrology'],
  ziwei: ['ziwei'],
  'bazi-pillars': ['bazi'],
  'bazi-sky': ['bazi', 'western-astrology'],
};

/** A refusal with a finding the dialog can act on. Nothing the client sent is echoed. */
const refuse = (code: ErrorCode, finding: string, detail: string, pointer?: string) =>
  new AppError(code, {
    detail,
    errors: [{ code: finding, detail, ...(pointer ? { pointer } : {}) }],
  });

const timedOut = () =>
  refuse(
    'SERVICE_UNAVAILABLE',
    'EXPORT_TIMEOUT',
    `The picture took longer than the ${exportLimits.budget_ms / 1000} second limit. Nothing was exported.`,
  );

/** The limits are checked against the clock between steps, and the one step that waits (the calculation) is raced. */
async function within<T>(work: Promise<T>, started: number): Promise<T> {
  work.catch(() => undefined); // if the clock wins, the late result is dropped quietly
  let timer: NodeJS.Timeout | undefined;
  const clock = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(timedOut()),
      Math.max(0, exportLimits.budget_ms - (performance.now() - started)),
    );
  });
  try {
    return await Promise.race([work, clock]);
  } finally {
    clearTimeout(timer);
  }
}
const checkClock = (started: number) => {
  if (performance.now() - started > exportLimits.budget_ms) throw timedOut();
};

export async function exportEntityChart(req: Req, row: EntityRow, body: Body): Promise<Response> {
  const { app } = req;
  const userId = uid(req);
  const entity = redactableEntities(app.db, [row.id], false).get(row.id);
  if (!entity) throw new AppError('NOT_FOUND');
  if (body.format !== 'svg')
    throw refuse(
      'VALIDATION_FAILED',
      'FORMAT_NOT_AVAILABLE',
      'Only SVG files can be made for now.',
      '/body/format',
    );

  // Gate 1: the entity may leave (consent, a client's floor).
  const s = settingsDoc(app, userId);
  const resolution = resolveProfile(s.redaction_defaults.file, null, [entity]);
  if (!resolution.ok)
    throw new AppError('CONSENT_REQUIRED', {
      detail: resolution.message,
      errors: [{ code: 'CONSENT_REQUIRED', detail: row.id }],
    });
  const { profile } = resolution;
  const o = s.redaction_options;
  // Gate 2: a chart carries the birth date and time (the planets, 紫微 and 八字 alike).
  if (!chartsMayLeave(profile, o, profile !== 'none' && o.coarsen_dates === 'month'))
    throw new AppError('CONSENT_REQUIRED', {
      detail:
        'Charts do not leave under this redaction profile, because they carry the birth date and time.',
      errors: [{ code: 'CHARTS_WITHHELD', detail: row.id }],
    });
  // Gate 3: the birth place. Without it the Western chart is made without houses and angles (below); a header that would
  // write the place is refused here, never quietly downgraded to a shorter one.
  const placeOk = chartPlaceMayLeave(profile, o);
  if (body.header === 'full' && !placeOk)
    throw new AppError('CONSENT_REQUIRED', {
      detail:
        'The full header writes the birth place, and the birth place may not leave under this redaction setting. Choose the label header or the minimal one.',
      errors: [{ code: 'HEADER_WITHHELD', detail: row.id, pointer: '/body/header' }],
    });

  // One export at a time per process, and a budget; a refusal here has written nothing.
  if (exportLimits.busy)
    throw Object.assign(
      refuse(
        'RATE_LIMITED',
        'EXPORT_BUSY',
        'Another chart file is being made. Wait a moment and try again.',
      ),
      { retryAfterS: 1 },
    );
  exportLimits.busy = true;
  try {
    const started = performance.now();
    const src = s;
    // The language: the request's, else the chart language setting, whose `auto` is the interface language (ADR-0058).
    const language =
      body.language ?? chartLanguageFor(chartLanguageChoice(src.charts), src.ui_locale);
    const source = body.language
      ? { ...src, charts: { ...src.charts, language: body.language } }
      : src;
    const as_of = body.as_of ?? todayOf(app, src.tz);
    const stored = storedSnapshots(app, app.db, { type: 'entity', id: row.id }, CHART_IDS);
    const entries = await within(
      chartsAsOf(
        app,
        source,
        row,
        { at: noonOf(as_of, src.tz), tz: src.tz },
        { stored, withholdPlace: !placeOk },
      ),
      started,
    );
    checkClock(started);
    const parts = partsOf(entries, body.chart);

    const redactor = createRedactor(profile, [entity], o);
    const birth = body.header === 'full' ? redactor.birth(entity.birth) : null;
    const scene = buildExportScene(
      {
        kind: body.chart,
        language,
        options: body.options,
        as_of,
        // A file never carries a name: the label is the pseudonym, under every profile that lets a chart leave.
        ...(body.header === 'minimal' || profile === 'strip' ? {} : { label: pseudonymOf(entity) }),
        ...(birth ? { born: [birth.date, birth.time].filter(Boolean).join(' ') } : {}),
        ...(birth?.place ? { place: birth.place } : {}),
      },
      parts,
    );
    if (!scene)
      throw refuse(
        'VALIDATION_FAILED',
        'CHART_NOT_COMPUTABLE',
        notComputable(entries, body.chart),
        '/body/chart',
      );
    // Fail closed: a picture made without the place carries nothing of it, whatever the builder did.
    if (!placeOk && sceneCarriesPlace(scene)) {
      app.log.error({ route: 'charts.export' }, 'a place-free picture carried the birth place');
      throw new AppError('INTERNAL');
    }
    const nodes = [...walkNodes(scene.layers)].length + scene.layers.length;
    if (nodes > exportLimits.max_nodes) throw tooMany();
    const svg = serialise(app.log, scene, body.theme);
    const bytes = Buffer.from(svg, 'utf8');
    if (bytes.byteLength > exportLimits.max_bytes) throw tooLarge();
    checkClock(started);

    const preview = body.preview === true;
    const id = newId();
    let name = `seshatlas-${FILE_KIND[body.chart]}-${as_of}-preview.svg`;
    if (!preview) {
      name = `seshatlas-${FILE_KIND[body.chart]}-${as_of}-${id.replaceAll('-', '').slice(-6)}.svg`;
      record(req, {
        id,
        entityId: row.id,
        profile,
        bytes,
        chart: {
          kind: 'entity_chart',
          providers: [...PROVIDERS[body.chart]],
          as_of,
          language,
          format: 'svg',
          view: body.chart,
          style: 'default',
          text_mode: 'live',
          theme: body.theme,
          header: body.header,
        },
      });
    }
    return new Response(bytes, {
      headers: {
        'content-type': 'image/svg+xml; charset=utf-8',
        'content-disposition': `attachment; filename="${name}"`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  } finally {
    exportLimits.busy = false;
  }
}

function partsOf(entries: ChartEntry[], kind: ChartExportKind): ExportParts {
  const payload = <T>(id: string) =>
    entries.find((e) => e.state.provider_id === id)?.snapshot?.payload as T | undefined;
  return {
    ...(kind === 'ziwei' ? { ziwei: payload<ZiweiPayload>('ziwei') } : {}),
    ...(kind === 'bazi-pillars' || kind === 'bazi-sky'
      ? { bazi: payload<BaziPayload>('bazi') }
      : {}),
    ...(kind === 'western' || kind === 'bazi-sky'
      ? { western: payload<WesternPayload>('western-astrology') }
      : {}),
  };
}

/** The provider's own sentence for the first chart that could not be calculated (the copy route does the same). */
function notComputable(entries: ChartEntry[], kind: ChartExportKind): string {
  const need: readonly string[] = PROVIDERS[kind];
  const failed = entries.find((e) => need.includes(e.state.provider_id) && !e.snapshot);
  return failed?.state.message ?? 'This chart cannot be calculated.';
}

const tooMany = () =>
  refuse(
    'VALIDATION_FAILED',
    'EXPORT_TOO_MANY_NODES',
    `The picture has more than ${exportLimits.max_nodes} parts. Choose less detail or fewer layers.`,
    '/body/options',
  );
const tooLarge = () =>
  refuse(
    'VALIDATION_FAILED',
    'EXPORT_TOO_LARGE',
    `The picture is larger than ${exportLimits.max_bytes / (1024 * 1024)} MB. Choose less detail or fewer layers.`,
    '/body/options',
  );

function serialise(
  log: Req['app']['log'],
  scene: Parameters<typeof sceneToSvg>[0],
  theme: Body['theme'],
) {
  try {
    return sceneToSvg(scene, { mode: 'file', theme });
  } catch (error) {
    if (!(error instanceof SceneError)) throw error;
    if (error.code === 'too_many_nodes') throw tooMany();
    if (error.code === 'too_large') throw tooLarge();
    // A text or number the closed serialiser would not print (a pack label with a control character): the code only.
    log.error({ route: 'charts.export', code: error.code }, 'the picture was refused');
    throw refuse(
      'VALIDATION_FAILED',
      'EXPORT_SCENE_REFUSED',
      'This chart has text the picture cannot carry safely, so nothing was exported.',
    );
  }
}

/** One transaction: the record and the audit entry. Neither holds the picture, a name, a place or birth data. */
function record(
  req: Req,
  r: {
    id: string;
    entityId: string;
    profile: 'none' | 'pseudonymize' | 'strip';
    bytes: Buffer;
    chart: ChartRef;
  },
) {
  const now = serverNow(req.app);
  const userId = uid(req);
  const bundle_hash = `sha256:${sha256Hex(r.bytes)}`;
  req.app.db.transaction((tx) => {
    tx.insert(exportRecords)
      .values({
        id: r.id,
        user_id: userId,
        reading_id: null,
        reading_revision: null,
        entity_ids: [r.entityId],
        variant: 'minimal',
        redaction_profile: r.profile,
        destination: 'file',
        bundle_hash,
        bytes: r.bytes.byteLength,
        prompt_ref: null,
        chart_ref: r.chart,
        created_at: now,
      })
      .run();
    tx.insert(auditEvents)
      .values({
        id: newId(),
        user_id: userId,
        actor: 'user',
        action: 'entity.chart_export',
        target_type: 'entity',
        target_id: r.entityId,
        details: {
          export_record_id: r.id,
          providers: r.chart.providers,
          view: r.chart.view ?? null,
          format: r.chart.format ?? null,
          as_of: r.chart.as_of,
          language: r.chart.language,
          theme: r.chart.theme ?? null,
          header: r.chart.header ?? null,
          redaction_profile: r.profile,
          bundle_hash,
          bytes: r.bytes.byteLength,
        },
        created_at: now,
      })
      .run();
  });
}
