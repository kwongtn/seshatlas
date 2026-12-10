// The picture export dialog's logic without the screen (ADR-0073). The SERVER decides what may leave (ADR-0071); this file only
// explains it before the request (which choices are greyed out and why) and turns a refusal into plain words with its fix.
// It uses the same core functions as the server (`chartsMayLeave`, `chartPlaceMayLeave`), so the explanation and the rule cannot
// drift, and it never decides for the server: a request is always sent and a 409 is always believed.
import {
  CHART_PROVIDER_IDS,
  type ChartExportBody,
  type ChartExportKind,
  chartPlaceMayLeave,
  chartsMayLeave,
  type DiagramPackReason,
  diagramPackReason,
  type EntityConsentState,
  isAppError,
  type Settings,
  strictestProfile,
} from '@seshatlas/core';
import {
  type Density,
  isPackKind,
  KIND_ROWS,
  kindRow,
  type PackKindId,
} from '@seshatlas/core/chartviz';
import type { MessageKey, Params } from '../i18n/index.svelte.js';
import { readStored, writeStored } from './figure.js';
import type { ChartProvider } from './language.js';

/**
 * The pictures each chart tab can make, from the registry rows (`@seshatlas/core/chartviz` `KIND_ROWS`, in row order: 八字 and
 * Vedic have two). A chart with none (`[]`) has no picture and no save button; its tab shows tables only (copy as text stays).
 */
const kindsOfTab = Object.fromEntries(
  CHART_PROVIDER_IDS.map((p) => [p, KIND_ROWS.filter((r) => r.tab === p).map((r) => r.id)]),
) as Record<ChartProvider, ChartExportKind[]>;
export const EXPORT_KINDS: Record<ChartProvider, readonly ChartExportKind[]> = kindsOfTab;

/** Can this chart be saved as a picture (and printed)? */
export const hasPicture = (p: ChartProvider): boolean => EXPORT_KINDS[p].length > 0;

/** The picture the dialog opens on. Only called for a chart with a picture (the page does not mount the dialog for the others). */
export function firstKind(p: ChartProvider): ChartExportKind {
  const k = EXPORT_KINDS[p][0];
  if (k === undefined) throw new Error(`Chart provider "${p}" has no picture to save`);
  return k;
}

/** The catalog key of each picture's name, from its row; the type fails to compile for a key the catalogs do not have. */
type Rows = (typeof KIND_ROWS)[number];
const labels = Object.fromEntries(KIND_ROWS.map((r) => [r.id, r.labelKey])) as {
  [R in Rows as R['id']]: R['labelKey'];
};
export const KIND_LABEL: Record<ChartExportKind, MessageKey> = labels;

/**
 * A diagram pack's picture handed to the dialog (CP phase 3): what the page shows now, which the request sends (`chart` is the kind id,
 * `options` the detail and the pack's own words), and the credit line the saved file carries and the dialog shows (it cannot be switched off).
 */
export interface PackExport {
  kind: PackKindId;
  label: string;
  density: Density;
  /** Every option the pack declares, with the word the page shows now. */
  options: Readonly<Record<string, string>>;
  creditLine: string;
  readsPlace: boolean;
}

/** The `options` of the export request for a pack's picture: the detail, and the pack's words when it declares any. */
export const packOptions = (p: PackExport): NonNullable<ChartExportBody['options']> => ({
  density: p.density,
  ...(Object.keys(p.options).length > 0 ? { pack: { ...p.options } } : {}),
});

/** The one sentence of each reason a pack cannot draw its picture (`DIAGRAM_PACK_UNKNOWN`'s `detail`). */
export const PACK_REASON_KEY = {
  not_installed: 'error.DIAGRAM_PACK_UNKNOWN.not_installed',
  disabled: 'error.DIAGRAM_PACK_UNKNOWN.disabled',
  invalid: 'error.DIAGRAM_PACK_UNKNOWN.invalid',
  incompatible: 'error.DIAGRAM_PACK_UNKNOWN.incompatible',
} as const satisfies Record<DiagramPackReason, MessageKey>;

export type Header = 'minimal' | 'label' | 'full';
export type Theme = 'light' | 'dark' | 'print';

export const HEADER_LABEL: Record<Header, MessageKey> = {
  minimal: 'charts.export.header.minimal',
  label: 'charts.export.header.label',
  full: 'charts.export.header.full',
};
export const THEME_LABEL: Record<Theme, MessageKey> = {
  light: 'charts.export.theme.light',
  dark: 'charts.export.theme.dark',
  print: 'charts.export.theme.print',
};

export type Format = 'svg' | 'png';
export type Background = 'paper' | 'transparent';
/** Pixels on the long side of a PNG (ADR-0074). */
export const PNG_SIZES = [1200, 2400, 4096] as const;
export type PngSize = (typeof PNG_SIZES)[number];

/** How the file is made, apart from what it shows: remembered per viewer on this device. */
export interface FileChoice {
  format: Format;
  /** SVG only: editable text instead of text drawn as shapes. */
  editable: boolean;
  /** PNG only. */
  size: PngSize;
  background: Background;
}
export const DEFAULT_FILE_CHOICE: FileChoice = {
  format: 'svg',
  editable: false,
  size: 2400,
  background: 'paper',
};
const FILE_CHOICE_KEY = 'seshatlas.charts.export.file';

/** The viewer's last file choices; storage can be blocked or hold junk, then the defaults (each field is checked on its own). */
export function readFileChoice(): FileChoice {
  try {
    const v: Partial<Record<keyof FileChoice, unknown>> = JSON.parse(
      readStored(FILE_CHOICE_KEY) ?? 'null',
    );
    const d = DEFAULT_FILE_CHOICE;
    return {
      format: v?.format === 'png' || v?.format === 'svg' ? v.format : d.format,
      editable: v?.editable === true,
      size: PNG_SIZES.find((n) => n === v?.size) ?? d.size,
      background:
        v?.background === 'transparent' || v?.background === 'paper' ? v.background : d.background,
    };
  } catch {
    return DEFAULT_FILE_CHOICE;
  }
}
export const writeFileChoice = (c: FileChoice) => writeStored(FILE_CHOICE_KEY, JSON.stringify(c));

/**
 * The request fields of the file choices. The server's own defaults are left to the server: `text_mode` is sent only for editable
 * text (never for a PNG, which refuses it), and the PNG options only with a PNG (an SVG refuses them).
 */
export const fileFields = (c: FileChoice) =>
  c.format === 'png'
    ? ({ format: 'png', png_size: c.size, background: c.background } as const)
    : c.editable
      ? ({ format: 'svg', text_mode: 'live' } as const)
      : ({ format: 'svg' } as const);

/** Why a chart stays home, for the words: a stripped export, month-only dates, or the birth data being kept off. */
export type WhyHome = 'strip' | 'coarse' | 'birth';

export interface ExportGates {
  /** The redaction profile a file gets: the stricter of the file default and this person's own floor. */
  profile: 'none' | 'pseudonymize' | 'strip';
  /** A chart (it pins the birth date and time) may leave; else `why`. */
  charts: boolean;
  why: WhyHome | null;
  /** The birth place may leave: houses and angles, and the full header. */
  place: boolean;
}

/** The gates as the server will read them. Without settings (not loaded yet) nothing is claimed: the server is asked anyway. */
export function exportGates(
  consent: Pick<EntityConsentState, 'redaction_min'>,
  settings: Pick<Settings, 'redaction_defaults' | 'redaction_options'> | null | undefined,
): ExportGates {
  if (!settings) return { profile: 'none', charts: true, why: null, place: true };
  const o = settings.redaction_options;
  const profile = strictestProfile(settings.redaction_defaults.file, consent.redaction_min);
  const coarse = profile !== 'none' && o.coarsen_dates === 'month';
  const charts = chartsMayLeave(profile, o, coarse);
  const why: WhyHome | null = charts
    ? null
    : profile === 'strip'
      ? 'strip'
      : o.keep_birth_data
        ? 'coarse'
        : 'birth';
  return { profile, charts, why, place: chartPlaceMayLeave(profile, o) };
}

/** A link that fixes a refusal; the screen turns the id into an address. */
export type Fix = 'consent' | 'exports' | 'privacy' | 'defaults' | 'place';

export interface Reason {
  key: MessageKey;
  params?: Params;
  fixes: readonly Fix[];
  /** A refusal of the rules (changing a choice or a setting is the answer); else a failure that may pass (try again). */
  refusal: boolean;
  /** The save may have happened (a lost COMMIT acknowledgement): the screen never adds that nothing was saved, and a refusal offers no retry. */
  unsure?: boolean;
  /** A character outside the drawn-text set (ADR-0074): the label, the label or the birth place line, or a chart data pack's name. */
  glyph?: 'label' | 'both' | 'pack';
}

/** The sentence of a switched-off system, by the tab of the picture that was asked for (the Vedic one is the long-standing default). */
const OFF_KEY: Partial<Record<ChartProvider, MessageKey>> = {
  mesoamerican: 'charts.mm.pic.off',
  'feng-shui': 'charts.fs.pic.off',
  kp: 'charts.kp.pic.off',
};

/**
 * The plain reason for a problem the route answered, from its code and finding. Never the server's English `detail`, never an
 * echo of anything the client sent. An unknown problem is the generic one: nothing was made. `kind` is the picture that was asked for
 * (only the sentence of a switched-off system depends on it).
 */
export function reasonOf(
  error: unknown,
  gates: ExportGates,
  name: string,
  header: Header = 'minimal',
  kind?: ChartExportBody['chart'],
): Reason {
  if (!isAppError(error)) return { key: 'charts.export.err.other', fixes: [], refusal: false };
  const found = new Set(error.errors.map((e) => e.code));
  const pack = kind !== undefined && isPackKind(kind);
  // A pack that cannot draw the picture asked for is said with its one reason; another picture is never offered in its place.
  if (error.code === 'DIAGRAM_PACK_UNKNOWN') {
    const why = diagramPackReason(error);
    return {
      key: why ? PACK_REASON_KEY[why] : 'error.DIAGRAM_PACK_UNKNOWN',
      fixes: [],
      refusal: true,
    };
  }
  if (found.has('HEADER_WITHHELD'))
    return { key: 'charts.export.refused.header', fixes: ['privacy', 'defaults'], refusal: true };
  const missing = error.errors.find((e) => e.code === 'OUTLINE_MISSING_GLYPH');
  if (missing) {
    // The route points at `text_mode` when a chart data pack's own name is the cause; else the header's label or birth place line.
    const glyph =
      missing.pointer === '/body/text_mode' ? 'pack' : header === 'full' ? 'both' : 'label';
    return {
      key: pack && glyph === 'pack' ? 'charts.dp.err.glyph' : 'charts.export.refused.glyph',
      params: { cause: glyph },
      fixes: [],
      refusal: true,
      glyph,
    };
  }
  if (found.has('CHARTS_WITHHELD'))
    return {
      key: 'charts.export.refused.birth',
      params: { why: gates.why ?? 'birth', name },
      fixes: ['exports', 'privacy', 'defaults'],
      refusal: true,
    };
  if (error.code === 'CONSENT_REQUIRED')
    return {
      key: 'charts.export.refused.consent',
      params: { name },
      fixes: ['consent'],
      refusal: true,
    };
  if (found.has('EXPORT_TOO_MANY_NODES') || found.has('EXPORT_TOO_LARGE'))
    return { key: 'charts.export.err.tooBig', fixes: [], refusal: true };
  if (found.has('EXPORT_SCENE_REFUSED'))
    return { key: 'charts.export.err.scene', fixes: [], refusal: true };
  // The North Indian chart is drawn from the Ascendant: no place recorded, or the place may not leave (the South chart needs neither).
  if (found.has('CHART_NEEDS_PLACE'))
    return {
      key: pack
        ? 'charts.dp.err.place'
        : kind === 'vedic-ashtakavarga'
          ? 'charts.export.refused.placeAv'
          : 'charts.export.refused.place',
      fixes: ['place', 'privacy', 'defaults'],
      refusal: true,
    };
  // A division of the Vedic squares that the chart does not hold (the block is off, the pack has no table, the set lacks it): said, never drawn as the birth chart.
  if (found.has('CHART_DIVISION_NOT_HELD'))
    return { key: 'charts.export.refused.division', fixes: [], refusal: true };
  if (found.has('CHART_SYSTEM_OFF')) {
    if (pack) return { key: 'charts.dp.err.off', fixes: [], refusal: true };
    const tab = kind ? kindRow(kind)?.tab : undefined;
    return {
      key: (tab && OFF_KEY[tab]) || 'charts.export.refused.off',
      fixes: [],
      refusal: true,
    };
  }
  if (found.has('CHART_NOT_COMPUTABLE'))
    return { key: 'charts.export.err.calc', fixes: [], refusal: true };
  // The record of the file may exist (ADR-0155): its own sentence says to look first; never "try again", never "nothing was saved".
  if (error.code === 'OUTCOME_UNKNOWN')
    return { key: 'error.OUTCOME_UNKNOWN', fixes: [], refusal: true, unsure: true };
  if (found.has('EXPORT_TIMEOUT') || error.code === 'SERVICE_UNAVAILABLE')
    return { key: 'charts.export.err.slow', fixes: [], refusal: false };
  if (error.code === 'NETWORK_ERROR')
    return { key: 'charts.export.err.network', fixes: [], refusal: false };
  return { key: 'charts.export.err.other', fixes: [], refusal: false };
}
