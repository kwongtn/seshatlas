// Context snapshots (SPEC §12.1–12.3): derived calendar and sky facts, never edited by hand (P3).
import { z } from 'zod';
import {
  BUILTIN_KINDS,
  type BuiltinKind,
  byKind,
  type PackKindId,
  VEDIC_DIVISIONS,
} from '../../chartviz/kinds.js';
import { VEDIC_ASHTAKAVARGA_TABLES } from '../../chartviz/vedic-ashtakavarga-strings.js';
import { ZIWEI_PERIODS } from '../../chartviz/ziwei.js';
import { checkOffset, IanaTz, JsonObject, ruleIssue, Timestamp } from '../../domain/common.js';
import { ExportRecord } from '../../domain/export.js';
import { ContextSnapshot } from '../../domain/records.js';
import { type ChartSettingGroup, ChartSettings, DiagramKindId } from '../../domain/settings.js';
import { Id } from '../../ids.js';

/** A reading's snapshots for the enabled providers (recomputed when a provider version or input changed). */
export const ReadingContext = z.object({
  /** `SESHATLAS_PROVIDERS`, in order. */
  providers: z.array(z.string()),
  snapshots: z.array(ContextSnapshot),
});
export type ReadingContext = z.infer<typeof ReadingContext>;

/** Wizard preview: the instant as the person entered it, with the reading's own zone. */
export const ContextPreviewQuery = z
  .strictObject({ datetime: Timestamp, tz: IanaTz })
  .superRefine((q, ctx) => checkOffset(ctx, q.datetime, q.tz, ['datetime']));

/** Nothing is stored: snapshots without ids. */
export const ContextPreview = z.object({
  providers: z.array(z.string()),
  snapshots: z.array(ContextSnapshot.omit({ id: true })),
});
export type ContextPreview = z.infer<typeof ContextPreview>;

// Entity charts (M6, SPEC §12.4-12.6, ADR-0047). These hold birth data: sensitive, never in a redacted export.

/** The providers that make an entity's charts; their snapshots follow `lunar` and `moon` in `derived_charts`. */
export const CHART_PROVIDER_IDS = [
  'ziwei',
  'bazi',
  'western-astrology',
  'mesoamerican',
  'hebrew',
  'human-design',
  'vedic',
  'feng-shui',
  'numerology',
  'gematria',
  'kp',
] as const;
export type ChartProviderId = (typeof CHART_PROVIDER_IDS)[number];
/** The three systems that are always on and have no switch; every later id is shown only while its switch is on (MM.3a). */
export const BUILTIN_CHART_IDS = [
  'ziwei',
  'bazi',
  'western-astrology',
] as const satisfies readonly ChartProviderId[];

type BuiltinChartId = (typeof BUILTIN_CHART_IDS)[number];
const isBuiltin = (id: ChartProviderId): id is BuiltinChartId =>
  (BUILTIN_CHART_IDS as readonly string[]).includes(id);
/** The `charts.<group>` that holds the `enabled` switch of each system that has one (SPEC §5.13, §12.8). A new id needs a row. */
const SWITCH_GROUP = {
  mesoamerican: 'mesoamerican',
  hebrew: 'hebrew',
  'human-design': 'human_design',
  vedic: 'vedic',
  'feng-shui': 'feng_shui',
  numerology: 'numerology',
  gematria: 'gematria',
  kp: 'kp',
} as const satisfies Record<Exclude<ChartProviderId, BuiltinChartId>, ChartSettingGroup>;
type SwitchGroup = (typeof SWITCH_GROUP)[keyof typeof SWITCH_GROUP];

/**
 * The chart ids that are on: the built-in three, then every system whose switch is `true`, in `CHART_PROVIDER_IDS`
 * order. Unset, null and false are off. Every reader of the chart list goes through this (computing, bundles,
 * exports, copies, MCP, the mirror, the tabs), so an off system is not computed, shown or sent anywhere.
 */
export function enabledChartIds(
  charts:
    | {
        readonly [G in SwitchGroup]?: { readonly enabled?: boolean | null | undefined } | undefined;
      }
    | undefined,
): ChartProviderId[] {
  return CHART_PROVIDER_IDS.filter(
    (id) => isBuiltin(id) || charts?.[SWITCH_GROUP[id]]?.enabled === true,
  );
}

/** Why a chart is not there: `ChartError.code` in lower case, with the two renamed for the person ("birth_missing", "gender_missing"). */
export const ChartReason = z.enum([
  'birth_missing',
  'birth_time_unknown',
  'gender_missing',
  'gender_unsupported',
  'longitude_missing',
  'date_out_of_range',
  'orb_invalid',
  // ADR-0054: options, packs and the ephemeris. None of them guesses; each is a fixed fact the page can explain.
  // `latitude_missing`: the birth has no place with coordinates. Houses carry it in `ChartState.houses.reason` (the planets still compute).
  'latitude_missing',
  'school_unknown',
  'option_invalid',
  'ephemeris_unavailable',
  'chart_data_invalid',
  // hebrew (SPEC §12.10): polar day or night has no sunset; the chart says so and never uses the midnight date instead.
  'sunset_unavailable',
  // western-timing (SPEC §12.11): no target was typed; no crossing in the searched span.
  'target_required',
  'return_not_found',
  // feng-shui (SPEC §12.14): a property with no facing; a facing with neither a typed period nor a birth to read it from.
  'facing_missing',
  'period_missing',
  // numerology and gematria (SPEC §12.15, §12.16): no spelling typed on the entry (gematria), or one that holds a character the table has no value for.
  'spelling_missing',
  'spelling_unsupported',
]);
export type ChartReason = z.infer<typeof ChartReason>;

/** The western houses of a chart that was computed (ADR-0051, 0054): in use, or why there are none. Never guessed. */
export const HousesState = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('ok'),
    /** The system asked for. */
    system: z.string(),
    /** The system used (Porphyry instead of Placidus or Koch inside the polar circle). */
    used: z.string(),
    fallback: z.literal('polar_latitude').nullable(),
  }),
  z.object({
    status: z.literal('unavailable'),
    reason: z.enum([
      'latitude_missing',
      'longitude_missing',
      'ephemeris_not_loaded',
      'unsupported',
      'needs_data_files',
      'out_of_range',
      'error',
    ]),
  }),
]);
export type HousesState = z.infer<typeof HousesState>;

/** A fact about a chart that is computed; shown calmly, not as an error. */
export const ChartNote = z.discriminatedUnion('code', [
  z.object({ code: z.literal('polar_latitude_fallback'), requested: z.string(), used: z.string() }),
  z.object({ code: z.literal('ephemeris_degraded'), reason: z.string() }),
  z.object({ code: z.literal('bodies_unavailable'), ids: z.array(z.string()), reason: z.string() }),
  /** The pack the person chose is gone: this chart was made with the pack named in `in_use` (null: the built-in data). */
  z.object({
    code: z.literal('pack_fallback'),
    reason: z.enum(['not_installed', 'disabled']),
    wanted: z.string(),
    in_use: z.string().nullable(),
  }),
]);
export type ChartNote = z.infer<typeof ChartNote>;

/** What the entity page shows for one chart provider: computed, or the typed reason it cannot be (never a guess). */
export const ChartState = z.object({
  provider_id: z.enum(CHART_PROVIDER_IDS),
  status: z.enum(['ok', 'not_computable']),
  /** `ChartError.code` of the core (`GENDER_REQUIRED`, ...). Null when ok. */
  code: z.string().nullable(),
  reason: ChartReason.nullable(),
  /** A fixed English sentence without user text. */
  message: z.string().nullable(),
  /** `time_known: approximate`: computed, the hour-dependent parts may be wrong. */
  approximate_time: z.boolean(),
  /** western-astrology only, when computed. */
  houses: HousesState.nullable().optional(),
  /** Facts about this chart (polar fallback, degraded ephemeris, unavailable bodies, a pack that stands in). Absent = none. */
  notes: z.array(ChartNote).optional(),
});
export type ChartState = z.infer<typeof ChartState>;

/**
 * Which chart-data pack serves an adapter (ADR-0045 selection, ADR-0054): the person's choice, what is really in use
 * and why they differ. `in_use` is `id@version`, or null when no pack is installed and the code's built-in data is used.
 */
export const ChartPackStatus = z.object({
  adapter: z.enum(CHART_PROVIDER_IDS),
  wanted: z.string().nullable(),
  in_use: z.string().nullable(),
  fallback: z
    .object({ reason: z.enum(['not_installed', 'disabled']), wanted: z.string() })
    .nullable(),
  /** The school (ziwei, bazi) or orb preset (western-astrology): what was asked and what the pack provides. `unknown`: the pack lacks the id. */
  choice: z
    .object({
      kind: z.enum(['school', 'preset']),
      wanted: z.string().nullable(),
      in_use: z.string().nullable(),
      status: z.enum(['ok', 'unknown']),
    })
    .nullable(),
});
export type ChartPackStatus = z.infer<typeof ChartPackStatus>;

/** `GET`/`PATCH /api/settings/charts`: the resolved group, the keys the person set, and the pack in use per chart. */
export const ChartSettingsView = ChartSettings.extend({
  explicit: z.array(z.string()),
  packs: z.array(ChartPackStatus),
});
export type ChartSettingsView = z.infer<typeof ChartSettingsView>;

/** `GET /api/entities/:id/charts`; `as_of` is a date (the horoscope is read at noon of it in the owner's zone). */
export const EntityChartsQuery = z.strictObject({
  as_of: z.iso
    .date()
    .refine((d) => d >= '1900-01-01' && d <= '2100-12-31', {
      message: 'as_of must be between 1900-01-01 and 2100-12-31',
      params: { code: 'AS_OF_OUT_OF_RANGE' },
    })
    .optional(),
});

export const EntityChart = ChartState.extend({
  provider_version: z.string().nullable(),
  input_hash: z.string().nullable(),
  /** The calculation (JSON). Null when not computable. */
  payload: JsonObject.nullable(),
  /** Markdown per locale (`zh-CN`, `zh-TW`, `en`), each ending with the fixed footer. Null when not computable. */
  rendered_text: z.record(z.string(), z.string()).nullable(),
});
export type EntityChart = z.infer<typeof EntityChart>;

export const EntityCharts = z.object({
  entity_id: Id,
  /** The date used (the query's, else today in the owner's zone). */
  as_of: z.iso.date(),
  /** The instant it was read at: noon of that date in `tz`. */
  as_of_at: Timestamp,
  tz: z.string(),
  charts: z.array(EntityChart),
  /** The chart-data pack in use per chart (and why it differs from the one chosen). */
  packs: z.array(ChartPackStatus).optional(),
});
export type EntityCharts = z.infer<typeof EntityCharts>;

/** The techniques of the Western timing view (SPEC §12.11) and the bodies a planetary return takes. */
export const TIMING_TECHNIQUES = [
  'solar-return',
  'lunar-return',
  'planetary-return',
  'secondary-progression',
  'solar-arc',
  'profection',
] as const;
export const TIMING_BODIES = [
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
] as const;

/**
 * `GET /api/entities/:id/charts/timing` (SPEC §12.11): one technique for a target the person typed, a year (`2026`) or a
 * date (`2026-06-15`). There is no default: a missing or empty `target` is the typed state `target_required`, not a 400.
 * `lat` and `lon` (decimal degrees) name a place other than the birth place; both or neither. `pass` is the number of a
 * listed crossing of a planetary return (1 = the first of the year). Nothing is saved.
 */
export const EntityTimingQuery = z
  .strictObject({
    technique: z.enum(TIMING_TECHNIQUES),
    target: z.string().max(10).optional(),
    body: z.enum(TIMING_BODIES).optional(),
    pass: z.coerce.number().int().min(1).max(12).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
  })
  .refine((q) => (q.lat === undefined) === (q.lon === undefined), {
    message: 'lat and lon are given together or not at all',
    path: ['lat'],
  });
export type EntityTimingQuery = z.input<typeof EntityTimingQuery>;

/** The view: computed (payload and Markdown per locale), or the typed reason it cannot be. Never stored, never exported. */
export const EntityTiming = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('ok'),
    entity_id: Id,
    technique: z.enum(TIMING_TECHNIQUES),
    provider_id: z.literal('western-timing'),
    provider_version: z.string(),
    /** `time_known: approximate`: computed, the hour-dependent parts may be wrong. */
    approximate_time: z.boolean(),
    payload: JsonObject,
    /** Markdown per locale (`zh-CN`, `zh-TW`, `en`), each ending with the fixed footer. */
    rendered_text: z.record(z.string(), z.string()),
  }),
  z.object({
    status: z.literal('not_computable'),
    entity_id: Id,
    technique: z.enum(TIMING_TECHNIQUES),
    /** `ChartError.code` of the core (`TARGET_REQUIRED`, ...). */
    code: z.string(),
    reason: ChartReason,
    /** A fixed English sentence without user text. */
    message: z.string(),
  }),
]);
export type EntityTiming = z.infer<typeof EntityTiming>;

/** `POST /api/entities/:id/charts/copy`: one chart as Markdown for the clipboard (language fixed, no `auto`). */
export const EntityChartCopyBody = z.strictObject({
  provider_id: z.enum(CHART_PROVIDER_IDS),
  language: z.enum(['zh-CN', 'zh-TW', 'en']),
  as_of: EntityChartsQuery.shape.as_of,
});
export type EntityChartCopyBody = z.input<typeof EntityChartCopyBody>;

/** The Markdown to put on the clipboard, and the ExportRecord written in the same transaction (never holds the text). */
export const EntityChartCopy = z.object({
  export_record: ExportRecord,
  content: z.string(),
});
export type EntityChartCopy = z.infer<typeof EntityChartCopy>;

// A chart as a picture file (M7.5, ADR-0071). Everything in the body is a bounded choice: no free text, no style, no string that
// lands in the file (the server owns every word). `png` is accepted by the schema so the answer can be a typed "not yet".

/**
 * The built-in pictures an entity can export: the rows of the registry (`chartviz/kinds.ts`), in row order. The request names one of
 * them or the kind of a diagram pack (`pack:<id>/<name>`, CP phase 3; the server looks the pack up and answers `DIAGRAM_PACK_UNKNOWN`
 * when it cannot draw it). `ChartExportKind` stays the built-in kinds; the request's `chart` is `ChartExportChart`.
 */
export const CHART_EXPORT_KINDS: readonly BuiltinKind[] = BUILTIN_KINDS;
export type ChartExportKind = BuiltinKind;
export type ChartExportChart = BuiltinKind | PackKindId;

const layerToggle = z.boolean().optional();
/** An option name or value of a diagram pack: a lower-case word. */
const PACK_OPTION_WORD = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/);
export const ChartExportOptions = z.strictObject({
  density: z.enum(['glyphs', 'labelled', 'full']).optional(),
  /** Western: which layers are drawn, over the defaults (the aspect grid and the transit ring change the size of the picture). */
  layers: z
    .strictObject({
      signs: layerToggle,
      houses: layerToggle,
      angles: layerToggle,
      'aspects-major': layerToggle,
      'aspects-minor': layerToggle,
      degrees: layerToggle,
      retrograde: layerToggle,
      'aspect-grid': layerToggle,
      transit: layerToggle,
    })
    .optional(),
  /** 紫微: the period whose roles and 四化 the palaces show. */
  period: z.enum(ZIWEI_PERIODS).optional(),
  layout: z.enum(['horizontal', 'vertical']).optional(),
  /** 紫微: the 神煞 rows. */
  gods: z.boolean().optional(),
  /** 紫微: draw the 飞化 lines of this palace (0 is 寅, 11 is 丑). */
  fly_from: z.int().min(0).max(11).optional(),
  /** 八字 pillars: year first or hour first. */
  order: z.enum(['ltr', 'rtl']).optional(),
  /** Feng Shui: which end of the compass is at the top; South by default (MM.D, owner answer 7). */
  orientation: z.enum(['south_up', 'north_up']).optional(),
  /** Feng Shui plate: the flying stars of the property (natal, the default), or the annual or the monthly plate of a typed date. */
  plate: z.enum(['natal', 'annual', 'monthly']).optional(),
  /** Vedic squares: the division drawn (`d1`, the birth chart, by default; the others need the `vargas` block, MM.D V-3). */
  division: z.enum(VEDIC_DIVISIONS).optional(),
  /** Vedic Ashtakavarga: the table drawn, a graha's, the Ascendant's or the seven added (`sav`, the default; MM.D wave 3). */
  table: z.enum(VEDIC_ASHTAKAVARGA_TABLES).optional(),
  /**
   * A diagram pack's own options (CP phase 3): the pack's declared option names and the words chosen, at most 4. Core shapes the request;
   * the server checks the names and values against the pack, which refuses what it does not declare. Only a pack kind accepts it.
   */
  pack: z
    .record(PACK_OPTION_WORD, PACK_OPTION_WORD)
    .refine((o) => Object.keys(o).length <= 4, {
      message: 'At most 4 options',
    })
    .optional(),
});

/** The options each picture has, from its registry row; an option for another picture is refused, so the header never claims one that was not used. */
export const CHART_EXPORT_OPTION_KEYS = byKind<
  readonly (keyof z.input<typeof ChartExportOptions>)[]
>((r) => r.options);

/** The options a diagram pack's picture accepts: `density` and the pack's own words (`options.pack`). */
export const CHART_EXPORT_PACK_OPTION_KEYS = [
  'density',
  'pack',
] as const satisfies readonly (keyof z.input<typeof ChartExportOptions>)[];

export const ChartExportBody = z
  .strictObject({
    chart: z.union([z.enum(CHART_EXPORT_KINDS), DiagramKindId]),
    /** `png` is always drawn from the outlined SVG, so it needs no fonts (ADR-0074). */
    format: z.enum(['svg', 'png']),
    theme: z.enum(['light', 'dark', 'print']),
    /** `minimal`: chart type, options, as-of date. `label`: adds the redacted label. `full`: adds the birth date, time and place where they may leave. */
    header: z.enum(['minimal', 'label', 'full']),
    as_of: EntityChartsQuery.shape.as_of,
    /** Default: the chart language setting (ADR-0058). */
    language: z.enum(['zh-CN', 'zh-TW', 'en']).optional(),
    options: ChartExportOptions.default({}),
    /** The same bytes through the same gates, and no record: the owner's own screen is not an export. */
    preview: z.boolean().optional(),
    /**
     * SVG text: `outlines` (the default, applied by the server, so a client that sends nothing gets it) draws every letter as
     * path data, so the file needs no fonts and looks the same everywhere; `live` keeps `<text>` with a font stack (selectable,
     * may be re-set in another font). PNG is always outlines.
     */
    text_mode: z.enum(['outlines', 'live']).optional(),
    /** PNG only: pixels on the long side (default 2400). */
    png_size: z.union([z.literal(1200), z.literal(2400), z.literal(4096)]).optional(),
    /** PNG only: `paper` (default) keeps the theme's paper colour; `transparent` leaves it out. */
    background: z.enum(['transparent', 'paper']).optional(),
  })
  .superRefine((b, ctx) => {
    if (b.format !== 'png') {
      for (const key of ['png_size', 'background'] as const)
        if (b[key] !== undefined)
          ruleIssue(ctx, 'PNG_OPTION_NOT_FOR_SVG', 'This option is for PNG files only.', [key]);
    } else if (b.text_mode === 'live')
      ruleIssue(ctx, 'TEXT_MODE_NOT_FOR_PNG', 'A PNG is always drawn with outlined text.', [
        'text_mode',
      ]);
    const allowed: readonly string[] = Object.hasOwn(CHART_EXPORT_OPTION_KEYS, b.chart)
      ? CHART_EXPORT_OPTION_KEYS[b.chart as BuiltinKind]
      : CHART_EXPORT_PACK_OPTION_KEYS;
    for (const key of Object.keys(b.options))
      if (!allowed.includes(key))
        ruleIssue(ctx, 'CHART_OPTION_NOT_FOR_CHART', 'This option does not belong to this chart.', [
          'options',
          key,
        ]);
  });
export type ChartExportBody = z.input<typeof ChartExportBody>;

/** `GET /api/chart-styles/preview` (ADR-0075): a made-up sample chart of a family drawn in an installed style. */
export const ChartStylePreviewQuery = z.strictObject({
  family: z.enum(['western', 'ziwei', 'bazi', 'vedic', 'cycles']),
  /** A chart-style pack id (its newest version) or an `id@version`. */
  style: z.string().min(1).max(100),
  theme: z.enum(['light', 'dark']),
  /** Default: the chart language setting. */
  language: z.enum(['zh-CN', 'zh-TW', 'en']).optional(),
});
export type ChartStylePreviewQuery = z.infer<typeof ChartStylePreviewQuery>;
/** The body after validation: `options` is always there. */
export type ChartExportRequest = z.output<typeof ChartExportBody>;
