// POST /api/entities/:id/charts/export (ADR-0071, ADR-0074): one chart as a static SVG or PNG file. A file leaves the system, so it takes the
// consent gate of every bundle, the chart gate (the birth date and time) and the place gate (the birth place, N1) of every
// chart egress, IN THAT ORDER and failing closed, with the same functions as the chart copy (ADR-0050). Then it writes one
// ExportRecord (destination `file`) and one AuditEvent in one transaction; neither holds the picture, a name, a place or
// birth data. If the record cannot be written nothing is returned. `preview` runs the same gates and builds the same bytes
// but writes no record: the owner's own screen is not an export. Text is outlined by default (a file needs no fonts); a PNG is
// rasterised by sharp from the outlined SVG this process just built, never from anything a client sent.
import {
  AppError,
  type BaziPayload,
  type ChartExportChart,
  type ChartExportKind,
  type ChartExportRequest,
  type ChartRef,
  type ContextSnapshot,
  chartLanguageChoice,
  chartLanguageFor,
  chartPlaceMayLeave,
  chartsMayLeave,
  createRedactor,
  diagramPackUnknown,
  type ErrorCode,
  type FengShuiPayload,
  getProvider,
  type HebrewPayload,
  type HumanDesignPayload,
  type KpPayload,
  type MesoamericanPayload,
  type NumerologyPayload,
  newId,
  pseudonymOf,
  resolveProfile,
  type VedicPayload,
  type WesternPayload,
  type ZiweiPayload,
} from '@seshatlas/core';
import {
  type BuiltinRow,
  DiagramError,
  fengShuiFacingOf,
  hebrewYearOf,
  isPackKind,
  type Kind,
  kpSublordsOf,
  MAX_BYTES,
  MAX_NODES,
  mesoamericanCyclesOf,
  type PackKindResolver,
  type PackKindRow,
  type Palette,
  PLACE_LAYERS,
  packKindRow,
  resolveKind,
  type Scene,
  SceneError,
  sceneToSvg,
  type TextOutliner,
  vedicDivisionBoxes,
  vedicNakshatraOf,
  walkNodes,
} from '@seshatlas/core/chartviz';
import {
  createOutliner,
  type OutlineVariant,
  outlineMissing,
} from '@seshatlas/core/chartviz/outlines';
import sharp from 'sharp';
import { sha256Hex } from '../auth/crypto.js';
import { auditEvents, exportRecords } from '../db/schema.js';
import { type InstalledDiagram, resolveDiagramKind } from '../diagrams/installed.js';
import { type EntityRow, redactableEntities } from '../entities/store.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { nameOnlyEntities } from '../llm/bundle.js';
import { relevantNameOnly } from '../llm/relevant.js';
import { redactsUnlinkedNames, settingsDoc } from '../settings/store.js';
import { reqNow } from '../time.js';
import { chosenStyle } from './chart-style.js';
import { type CHART_IDS, type ChartEntry, chartsAsOf, noonOf, onIds, todayOf } from './charts.js';
import {
  ashtakavargaNeedsPlace,
  buildExportScene,
  type ExportDiagram,
  type ExportParts,
  sceneCarriesPlace,
  typedRefusalSentence,
} from './charts-export-scene.js';
import { storedSnapshots } from './snapshots.js';

type Body = ChartExportRequest;

/**
 * The limits of ADR-0071 (plan section 7). They are fields of one object so a test can lower them; nothing else changes them.
 * `busy` is the one-export-at-a-time slot of this process.
 */
export const exportLimits = {
  max_nodes: MAX_NODES,
  max_bytes: MAX_BYTES,
  /** A PNG of at most 4096 px a side is far below this; the number is a stop for a surprise, not a budget. */
  max_png_bytes: 16 * 1024 * 1024,
  budget_ms: 10_000,
  busy: false,
};

/**
 * The word of the file name for a picture (`seshatlas-<word>-<as_of>-<6 hex>.svg`), from its registry row. A pack kind has a row only
 * through `packs`, the resolver of the installed diagram packs (`pack-<kind>`); without one it is null.
 */
export function fileKindOf(kind: ChartExportKind): string;
export function fileKindOf(kind: Kind, packs?: PackKindResolver): string | null;
export function fileKindOf(kind: Kind, packs?: PackKindResolver): string | null {
  return resolveKind(kind, packs)?.filePrefix ?? null;
}
/**
 * The providers whose payloads a picture is drawn from (the chart gate and the place gate then read them). A pack kind has a row only
 * through `packs` (`[pack.provider]`); without one it is null.
 */
export function providersOf(kind: ChartExportKind): readonly (typeof CHART_IDS)[number][];
export function providersOf(
  kind: Kind,
  packs?: PackKindResolver,
): readonly (typeof CHART_IDS)[number][] | null;
export function providersOf(
  kind: Kind,
  packs?: PackKindResolver,
): readonly (typeof CHART_IDS)[number][] | null {
  return resolveKind(kind, packs)?.providers ?? null;
}

/**
 * The picture a request names: its registry row and, for a pack kind, the installed pack that draws it. A pack that is not installed,
 * is disabled, no longer parses or no longer fits its provider's payload is a typed 422 with one reason, never another picture
 * (SPEC 12.18). The pack is judged once, here, so the gates, the scene and the record all read the same one.
 */
function pictureOf(
  app: Req['app'],
  kind: ChartExportChart,
): { row: BuiltinRow | PackKindRow; diagram?: InstalledDiagram } {
  if (!isPackKind(kind)) return { row: resolveKind(kind) as BuiltinRow };
  const found = resolveDiagramKind(app, kind, (id) => getProvider(id)?.version);
  if (!found.ok) throw diagramPackUnknown(found.reason);
  const row = packKindRow(found.found.id, found.found.pack);
  if (!row) throw diagramPackUnknown('invalid'); // a kind id over 64 characters: the loader refuses such a pack, so not reachable
  return { row, diagram: found.found };
}

/** The names of the systems that have a switch, as the sentence of `CHART_SYSTEM_OFF` says them. */
const SYSTEM_NAME = {
  vedic: 'Vedic chart',
  mesoamerican: 'Mesoamerican chart',
  'feng-shui': 'Feng Shui chart',
  numerology: 'Numerology chart',
  hebrew: 'Hebrew chart',
  kp: 'KP chart',
  'human-design': 'Human Design chart',
} as const;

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
  const entity = (await redactableEntities(app.db, [row.id], false)).get(row.id);
  if (!entity) throw new AppError('NOT_FOUND');

  // Gate 1: the entity may leave (consent, a client's floor).
  const s = await settingsDoc(app, userId);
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

  // A system that is switched off has no picture: said before anything is computed (the dialog is not mounted for it, so only a
  // direct request gets here). The built-in charts have no switch. The sentence is fixed: the system's name and nothing of the person.
  const { row: picture, diagram } = pictureOf(app, body.chart);
  const providers = [...picture.providers];
  const off = providers.find((id) => !onIds(s).includes(id));
  if (off)
    throw refuse(
      'VALIDATION_FAILED',
      'CHART_SYSTEM_OFF',
      `The ${SYSTEM_NAME[off as keyof typeof SYSTEM_NAME] ?? 'chart'} is switched off in Settings.`,
      '/body/chart',
    );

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
  // A raster that outlives the budget keeps the slot until it is done (see below), so a slow request cannot pile up work.
  let release = true;
  try {
    const started = performance.now();
    // The language: the request's, else the chart language setting, whose `auto` is the interface language (ADR-0058).
    const language = body.language ?? chartLanguageFor(chartLanguageChoice(s.charts), s.ui_locale);
    const source = body.language ? { ...s, charts: { ...s.charts, language: body.language } } : s;
    const as_of = body.as_of ?? await todayOf(app, s.tz);
    // The active style of this picture family (ADR-0075); one that is gone falls back to the default and says so in a header.
    const look = chosenStyle(app, s.chart_styles, picture.family, language);
    const stored = (await storedSnapshots(
      app,
      app.db,
      { type: 'entity', id: row.id },
      onIds(source),
    )).filter((x) => !staleForPicture(body.chart, x));
    const entries = await within(
      chartsAsOf(
        app,
        source,
        row,
        { at: noonOf(as_of, s.tz), tz: s.tz },
        { stored, withholdPlace: !placeOk },
      ),
      started,
    );
    checkClock(started);
    const snapshot = diagram
      ? entries.find((e) => e.state.provider_id === diagram.pack.provider)?.snapshot
      : undefined;
    const parts = partsOf(entries, body.chart, snapshot?.payload);

    const redactor = createRedactor(profile, [entity], o);
    const birth = body.header === 'full' ? redactor.birth(entity.birth) : null;
    // A file never carries a name: the label is the pseudonym, under every profile that lets a chart leave.
    const label =
      body.header === 'minimal' || profile === 'strip' ? undefined : pseudonymOf(entity);
    const born = birth ? [birth.date, birth.time].filter(Boolean).join(' ') : undefined;
    // The place name is free text and may hold the person's name, a phone number, an email or the name of someone else in the diary
    // ("Alexa's flat", "Lin Mei's house"): it takes the same text redaction as in a bundle, strangers included while a profile
    // applies and the option is on (ADR-0031), on one line, never raw (O1).
    let place: string | undefined;
    if (birth?.place) {
      const strangers =
        profile !== 'none' && redactsUnlinkedNames(s)
          ? relevantNameOnly(await nameOnlyEntities(app, userId, new Set([row.id])), birth.place)
          : [];
      const names = strangers.length
        ? createRedactor(profile, [entity, ...strangers], o)
        : redactor;
      place = names.text(birth.place).replace(/\s*\r?\n\s*/g, ' ');
    }
    // Outlined text (the default; always for PNG). The picture's own words are in the closed set of characters; the label and
    // the birth place are free text, so they must fit it too, or the export is refused with the reason: never dropped,
    // never drawn in another font.
    const png = body.format === 'png';
    const outlines = png || body.text_mode !== 'live';
    const variant: OutlineVariant = language === 'zh-TW' ? 'tc' : 'sc';
    if (outlines && [label, born, place].some((t) => t && outlineMissing(t, variant).length))
      throw refuse(
        'VALIDATION_FAILED',
        'OUTLINE_MISSING_GLYPH',
        'The label or the birth place has a character the outlined text cannot draw. Choose the minimal header, or an SVG file with live text.',
        '/body/header',
      );
    const drawing: ExportDiagram | undefined = diagram && {
      id: diagram.id,
      version: diagram.version,
      pack: diagram.pack,
      providerVersion: snapshot?.provider_version,
    };
    // A diagram pack that reads the place and was asked for without it (or for a person with none) must have a branch for its absence;
    // when it has none the picture is refused for the place, never drawn with a guess.
    const noPlace = !!diagram?.pack.readsPlace && (!placeOk || !entity.birth?.location);
    const input = {
      kind: body.chart,
      ...(drawing ? { diagram: drawing } : {}),
      language,
      options: body.options,
      as_of,
      ...(label ? { label } : {}),
      ...(born ? { born } : {}),
      ...(place ? { place } : {}),
      ...(entity.birth?.time_known === 'approximate' ? { approximate: true } : {}),
      style: look.style,
    };
    let scene: Scene | null;
    try {
      scene = buildExportScene(input, parts);
    } catch (error) {
      throw diagram ? sceneRefused(app.log, error, noPlace) : error;
    }
    if (!scene) {
      // A division of the squares (V-3) is judged first: one the payload does not hold is its own refusal, whatever the place says, and a
      // division's North needs the division's Ascendant (the birth chart's rule, read from the block too).
      const square = body.chart === 'vedic-north' || body.chart === 'vedic-south';
      const division = square ? body.options.division : undefined;
      const picked =
        parts.vedic && division && division !== 'd1'
          ? vedicDivisionBoxes(parts.vedic, division)
          : null;
      if (picked?.status === 'unavailable')
        throw refuse(
          'VALIDATION_FAILED',
          'CHART_DIVISION_NOT_HELD',
          DIVISION_NOT_HELD[picked.reason],
          '/body/options/division',
        );
      // The North chart is drawn from the Ascendant: the chart exists, but the place it needs is missing or may not leave.
      if (
        body.chart === 'vedic-north' &&
        parts.vedic &&
        (picked ? !picked.boxes.north : parts.vedic.lagna?.status !== 'ok')
      )
        throw refuse(
          'VALIDATION_FAILED',
          'CHART_NEEDS_PLACE',
          'The North Indian chart is drawn from the Ascendant, which needs the birth place: add it, or the place may not leave under this redaction setting',
          '/body/chart',
        );
      // The Ashtakavarga is wholly drawn from the Ascendant's counts: the same answer, with its own fixed sentence.
      if (body.chart === 'vedic-ashtakavarga' && parts.vedic && ashtakavargaNeedsPlace(parts.vedic))
        throw refuse(
          'VALIDATION_FAILED',
          'CHART_NEEDS_PLACE',
          'The Ashtakavarga points are counted from the Ascendant, which needs the birth place: add it, or the place may not leave under this redaction setting',
          '/body/chart',
        );
      throw refuse(
        'VALIDATION_FAILED',
        'CHART_NOT_COMPUTABLE',
        notComputable(entries, providers, typedRefusalSentence(body.chart, language, parts)),
        '/body/chart',
      );
    }
    // Fail closed: a picture made without the place carries nothing of it, whatever the builder did, in every family. A pack chooses its
    // own node keys, so the key scan of the built-in pictures does not carry over (its payload was built without the place, and its
    // `reads` could not reach one); what a pack can still draw is a place layer, and that is a template with no branch for the absence.
    if (diagram) {
      if (
        !placeOk &&
        scene.layers.some((l) => (PLACE_LAYERS as readonly string[]).includes(l.name))
      )
        throw needsPlace();
    } else if (!placeOk && sceneCarriesPlace(scene)) {
      app.log.error({ route: 'charts.export' }, 'a place-free picture carried the birth place');
      throw new AppError('INTERNAL');
    }
    const nodes = [...walkNodes(scene.layers)].length + scene.layers.length;
    if (nodes > exportLimits.max_nodes) throw tooMany();
    // A transparent PNG leaves out the paper rectangle (the node with the role `background`).
    const drawn = png && body.background === 'transparent' ? withoutBackground(scene) : scene;
    const svg = serialise(
      app.log,
      drawn,
      body.theme,
      outlines ? createOutliner(variant) : undefined,
      look.style.palette ?? undefined,
    );
    let bytes = Buffer.from(svg, 'utf8');
    if (bytes.byteLength > exportLimits.max_bytes) throw tooLarge(exportLimits.max_bytes);
    checkClock(started);
    if (png) {
      const work = rasterise(svg, scene, body.png_size ?? 2400);
      try {
        bytes = await within(work, started);
      } catch (error) {
        release = false;
        work
          .catch(() => undefined)
          .finally(() => {
            exportLimits.busy = false;
          });
        throw error instanceof AppError ? error : rasterRefused(app.log, error);
      }
      if (bytes.byteLength > exportLimits.max_png_bytes) throw tooLarge(exportLimits.max_png_bytes);
      checkClock(started);
    }

    const preview = body.preview === true;
    const id = newId();
    const ext = png ? 'png' : 'svg';
    let name = `seshatlas-${picture.filePrefix}-${as_of}-preview.${ext}`;
    if (!preview) {
      name = `seshatlas-${picture.filePrefix}-${as_of}-${id.replaceAll('-', '').slice(-6)}.${ext}`;
      await record(req, {
        id,
        entityId: row.id,
        profile,
        bytes,
        chart: {
          kind: 'entity_chart',
          providers,
          as_of,
          language,
          format: ext,
          view: body.chart,
          ...(diagram
            ? { pack: { id: diagram.id, version: diagram.version, hash: diagram.hash } }
            : {}),
          style: look.ref ?? 'default',
          text_mode: outlines ? 'outlined' : 'live',
          theme: body.theme,
          header: body.header,
        },
      });
    }
    return new Response(bytes, {
      headers: {
        'content-type': png ? 'image/png' : 'image/svg+xml; charset=utf-8',
        'content-disposition': `attachment; filename="${name}"`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        // The style the picture was drawn in; when the one the person chose is gone, why the default was used instead.
        'x-chart-style': look.ref ?? 'default',
        ...(look.fallback
          ? { 'x-chart-style-fallback': `${look.fallback.reason}:${look.fallback.wanted}` }
          : {}),
      },
    });
  } finally {
    if (release) exportLimits.busy = false;
  }
}

function partsOf(entries: ChartEntry[], kind: ChartExportChart, diagram?: unknown): ExportParts {
  const payload = <T>(id: string) =>
    entries.find((e) => e.state.provider_id === id)?.snapshot?.payload as T | undefined;
  // A diagram pack reads the one payload of its provider through its own pointers; nothing else is handed to it.
  if (isPackKind(kind)) return { diagram };
  return {
    ...(kind === 'ziwei' ? { ziwei: payload<ZiweiPayload>('ziwei') } : {}),
    ...(kind === 'bazi-pillars' || kind === 'bazi-sky'
      ? { bazi: payload<BaziPayload>('bazi') }
      : {}),
    ...(kind === 'western' || kind === 'western-counts' || kind === 'bazi-sky'
      ? { western: payload<WesternPayload>('western-astrology') }
      : {}),
    ...(kind === 'vedic-north' ||
    kind === 'vedic-south' ||
    kind === 'vedic-dasha' ||
    kind === 'vedic-nakshatra' ||
    kind === 'vedic-ashtakavarga'
      ? { vedic: payload<VedicPayload>('vedic') }
      : {}),
    ...(kind === 'kp-sublords' ? { kp: payload<KpPayload>('kp') } : {}),
    ...(kind === 'numerology-pinnacles'
      ? { numerology: payload<NumerologyPayload>('numerology') }
      : {}),
    ...(kind === 'hebrew-year' ? { hebrew: payload<HebrewPayload>('hebrew') } : {}),
    ...(kind === 'human-design-centres'
      ? { humanDesign: payload<HumanDesignPayload>('human-design') }
      : {}),
    ...(kind === 'mesoamerican-birth' || kind === 'mesoamerican-cycles'
      ? { mesoamerican: payload<MesoamericanPayload>('mesoamerican') }
      : {}),
    ...(kind === 'fengshui-mansions' || kind === 'fengshui-plate' || kind === 'fengshui-facing'
      ? { fengShui: payload<FengShuiPayload>('feng-shui') }
      : {}),
  };
}

/**
 * A snapshot stored before rounds R-5a2 (the 27 nakshatra names of the Vedic labels), R-3b3 (the months and the sefirot of the Hebrew
 * labels), R-5c2 (the KP table and its names), R-7.2 (the 24 mountain names of Feng Shui) or R-3a5 (the day signs and the Haab months of
 * the Mesoamerican labels) still has the provider's version and the hash of its input, so it is "current" and would be kept; the picture of the ring or
 * the year needs those names, and never draws a part without one. It is not kept for that picture: the chart is computed again for the
 * file (nothing is stored). The provider versions were not raised by those rounds, so version and hash cannot tell.
 */
function staleForPicture(kind: ChartExportChart, snapshot: ContextSnapshot): boolean {
  if (kind === 'vedic-nakshatra' && snapshot.provider_id === 'vedic')
    return vedicNakshatraOf(snapshot.payload as VedicPayload)?.status === 'names_missing';
  if (kind === 'hebrew-year' && snapshot.provider_id === 'hebrew') {
    const year = hebrewYearOf(snapshot.payload as HebrewPayload);
    return year?.kind === 'state' && year.reason === 'not_stored';
  }
  if (kind === 'kp-sublords' && snapshot.provider_id === 'kp') {
    const kp = kpSublordsOf(snapshot.payload as KpPayload);
    return kp?.status === 'table_missing' || kp?.status === 'names_missing';
  }
  if (kind === 'fengshui-facing' && snapshot.provider_id === 'feng-shui') {
    const ring = fengShuiFacingOf(snapshot.payload as FengShuiPayload);
    return ring?.kind === 'state' && ring.reason === 'not_stored';
  }
  if (kind === 'mesoamerican-cycles' && snapshot.provider_id === 'mesoamerican')
    return mesoamericanCyclesOf(snapshot.payload as MesoamericanPayload)?.kind === 'state';
  return false;
}

/**
 * The provider's own sentence for the first chart that could not be calculated (the copy route does the same). A chart that WAS
 * calculated but whose payload holds a typed state says the builder's own sentence (`typed`); the stock one is for the rest.
 */
function notComputable(
  entries: ChartEntry[],
  need: readonly string[],
  typed: string | null,
): string {
  const failed = entries.find((e) => need.includes(e.state.provider_id) && !e.snapshot);
  return failed?.state.message ?? typed ?? 'This chart cannot be calculated.';
}

/** Why a division of the Vedic squares cannot be drawn: fixed sentences, one for each reason, with nothing of the request or the person in them. */
const DIVISION_NOT_HELD = {
  block_off:
    'The divisional charts are switched off in Settings: switch them on, or draw the birth chart (D1)',
  not_in_pack:
    'The chart-data pack in use has no divisional-chart table: choose a pack that has one, or draw the birth chart (D1)',
  not_held:
    'The set of divisions in use does not hold this division: choose another set in Settings, or another division',
  unreadable:
    'This division cannot be read from the chart as it is stored: calculate the chart again',
} as const;

/** The picture of a diagram pack needs a birth place that is missing or may not leave, and the pack has no branch for its absence. */
const needsPlace = () =>
  refuse(
    'VALIDATION_FAILED',
    'CHART_NEEDS_PLACE',
    'This diagram is drawn from the birth place: add it, or the place may not leave under this redaction setting. Choose another picture.',
    '/body/chart',
  );

/** An option of a diagram pack that it does not declare, or a value it does not have (the evaluator says which). Nothing the client sent is echoed. */
const packOptionRefused = () =>
  refuse(
    'VALIDATION_FAILED',
    'CHART_OPTION_NOT_FOR_CHART',
    'This option, or this value of it, is not one the diagram pack declares.',
    '/body/options/pack',
  );

/**
 * What a diagram pack's evaluator or the scene can refuse, as a typed answer that holds nothing of the payload: a payload of another
 * version of the provider is `incompatible` (never another picture); a pack that reads the place and cannot draw without it needs it;
 * the rest says only that the picture could not be drawn, with the code in the log and never in the answer.
 */
function sceneRefused(log: Req['app']['log'], error: unknown, noPlace: boolean): unknown {
  if (!(error instanceof DiagramError || error instanceof SceneError)) return error;
  if (error.code === 'too_many_nodes') return tooMany();
  if (error instanceof DiagramError) {
    if (error.code === 'incompatible') return diagramPackUnknown('incompatible');
    if (error.code === 'bad_option') return packOptionRefused();
    if (noPlace) return needsPlace();
  }
  log.error(
    { route: 'charts.export', code: error.code },
    'the diagram pack could not draw the picture',
  );
  return refuse(
    'VALIDATION_FAILED',
    'EXPORT_SCENE_REFUSED',
    'This diagram pack could not draw this chart, so nothing was exported.',
    '/body/chart',
  );
}

const tooMany = () =>
  refuse(
    'VALIDATION_FAILED',
    'EXPORT_TOO_MANY_NODES',
    `The picture has more than ${exportLimits.max_nodes} parts. Choose less detail or fewer layers.`,
    '/body/options',
  );
const tooLarge = (limit: number) =>
  refuse(
    'VALIDATION_FAILED',
    'EXPORT_TOO_LARGE',
    `The picture is larger than ${limit / (1024 * 1024)} MB. Choose less detail or fewer layers.`,
    '/body/options',
  );

/** The scene without its paper rectangle (the node with the role `background`), for a transparent PNG. */
const withoutBackground = (scene: Scene): Scene => ({
  ...scene,
  layers: scene.layers
    .map((l) => ({ ...l, nodes: l.nodes.filter((n) => n.role !== 'background') }))
    .filter((l) => l.nodes.length > 0),
});

/**
 * The PNG of an SVG that our own serialiser made in this process (never a client's file: librsvg can follow references in a
 * hostile one). The root gets its pixel size, so the long side is exactly `size`; the text is outlined, so no fonts are needed.
 * sRGB, no metadata (sharp writes none), and a cap on the pixels the decoder may produce.
 */
function rasterise(svg: string, scene: Pick<Scene, 'width' | 'height'>, size: number) {
  const k = size / Math.max(scene.width, scene.height);
  const w = Math.max(1, Math.round(scene.width * k));
  const h = Math.max(1, Math.round(scene.height * k));
  return sharp(Buffer.from(svg.replace('<svg ', `<svg width="${w}" height="${h}" `), 'utf8'), {
    density: 72,
    limitInputPixels: PNG_MAX_SIDE * PNG_MAX_SIDE,
  })
    .toColourspace('srgb')
    .png()
    .toBuffer();
}
/** The longest side a PNG may have (ADR-0074); the request allows 1200, 2400 and 4096. */
const PNG_MAX_SIDE = 4096;

/** A decoder refusal: the library's text is logged by the type only, never returned. */
function rasterRefused(log: Req['app']['log'], error: unknown): AppError {
  log.error(
    { route: 'charts.export', err: error instanceof Error ? error.name : 'unknown' },
    'the PNG failed',
  );
  return refuse(
    'VALIDATION_FAILED',
    'EXPORT_SCENE_REFUSED',
    'This picture could not be turned into a PNG, so nothing was exported.',
  );
}

function serialise(
  log: Req['app']['log'],
  scene: Parameters<typeof sceneToSvg>[0],
  theme: Body['theme'],
  outliner?: TextOutliner,
  palette?: Palette,
) {
  try {
    return sceneToSvg(
      scene,
      outliner
        ? { mode: 'file', theme, textMode: 'outlines', outliner, ...(palette ? { palette } : {}) }
        : { mode: 'file', theme, textMode: 'live', ...(palette ? { palette } : {}) },
    );
  } catch (error) {
    if (!(error instanceof SceneError)) throw error;
    if (error.code === 'too_many_nodes') throw tooMany();
    if (error.code === 'too_large') throw tooLarge(exportLimits.max_bytes);
    // A pack's own name with a character outside the closed set: the picture is refused, with the way out.
    if (error.code === 'OUTLINE_MISSING_GLYPH')
      throw refuse(
        'VALIDATION_FAILED',
        'OUTLINE_MISSING_GLYPH',
        'This chart has a character the outlined text cannot draw (a name from a chart data pack, perhaps). Choose an SVG file with live text.',
        '/body/text_mode',
      );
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
/*@m11*/async function record(
  req: Req,
  r: {
    id: string;
    entityId: string;
    profile: 'none' | 'pseudonymize' | 'strip';
    bytes: Buffer;
    chart: ChartRef;
  },
) {
  const now = await reqNow(req);
  const userId = uid(req);
  const bundle_hash = `sha256:${sha256Hex(r.bytes)}`;
  await req.app.db.tx(async (tx) => {
    await tx.exec(tx.insert(exportRecords)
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
      }));
    await tx.exec(tx.insert(auditEvents)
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
          ...(r.chart.pack ? { pack: r.chart.pack } : {}),
          format: r.chart.format ?? null,
          text_mode: r.chart.text_mode ?? null,
          as_of: r.chart.as_of,
          language: r.chart.language,
          theme: r.chart.theme ?? null,
          header: r.chart.header ?? null,
          redaction_profile: r.profile,
          bundle_hash,
          bytes: r.bytes.byteLength,
        },
        created_at: now,
      }));
  });
}
