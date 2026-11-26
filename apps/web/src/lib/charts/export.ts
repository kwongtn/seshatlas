// The picture export dialog's logic without the screen (ADR-0073). The SERVER decides what may leave (ADR-0071); this file only
// explains it before the request (which choices are greyed out and why) and turns a refusal into plain words with its fix.
// It uses the same core functions as the server (`chartsMayLeave`, `chartPlaceMayLeave`), so the explanation and the rule cannot
// drift, and it never decides for the server: a request is always sent and a 409 is always believed.
import {
  type ChartExportKind,
  chartPlaceMayLeave,
  chartsMayLeave,
  type EntityConsentState,
  isAppError,
  type Settings,
  strictestProfile,
} from '@seshatlas/core';
import type { MessageKey, Params } from '../i18n/index.svelte.js';
import { readStored, writeStored } from './figure.js';
import type { ChartProvider } from './language.js';

/** The pictures each chart tab can make; 八字 and Vedic have two. A chart with none (`[]`) has no picture and no save button. */
export const EXPORT_KINDS: Record<ChartProvider, readonly ChartExportKind[]> = {
  'western-astrology': ['western'],
  ziwei: ['ziwei'],
  bazi: ['bazi-pillars', 'bazi-sky'],
  mesoamerican: [], // tables only: no picture, no print view (copy as text stays)
  hebrew: [], // tables only, like the Mesoamerican calendars
  'human-design': [], // tables only: no picture, no print view (copy as text stays)
  vedic: ['vedic-north', 'vedic-south'], // the North and South Indian squares (MM.5f)
  'feng-shui': [], // tables only: no picture (no luopan), no print view (copy as text stays)
  numerology: [], // tables only: no picture, no print view (copy as text stays)
  gematria: [], // tables only: no picture, no print view (copy as text stays)
  kp: [], // tables only: no picture, no print view (copy as text stays)
};

/** Can this chart be saved as a picture (and printed)? */
export const hasPicture = (p: ChartProvider): boolean => EXPORT_KINDS[p].length > 0;

/** The picture the dialog opens on. Only called for a chart with a picture (the page does not mount the dialog for the others). */
export function firstKind(p: ChartProvider): ChartExportKind {
  const k = EXPORT_KINDS[p][0];
  if (k === undefined) throw new Error(`Chart provider "${p}" has no picture to save`);
  return k;
}

export const KIND_LABEL: Record<ChartExportKind, MessageKey> = {
  western: 'charts.export.kind.western',
  ziwei: 'charts.export.kind.ziwei',
  'bazi-pillars': 'charts.export.kind.bazi-pillars',
  'bazi-sky': 'charts.export.kind.bazi-sky',
  'vedic-north': 'charts.export.kind.vedic-north',
  'vedic-south': 'charts.export.kind.vedic-south',
};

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
  /** A character outside the drawn-text set (ADR-0074): the label, the label or the birth place line, or a chart data pack's name. */
  glyph?: 'label' | 'both' | 'pack';
}

/**
 * The plain reason for a problem the route answered, from its code and finding. Never the server's English `detail`, never an
 * echo of anything the client sent. An unknown problem is the generic one: nothing was made.
 */
export function reasonOf(
  error: unknown,
  gates: ExportGates,
  name: string,
  header: Header = 'minimal',
): Reason {
  if (!isAppError(error)) return { key: 'charts.export.err.other', fixes: [], refusal: false };
  const found = new Set(error.errors.map((e) => e.code));
  if (found.has('HEADER_WITHHELD'))
    return { key: 'charts.export.refused.header', fixes: ['privacy', 'defaults'], refusal: true };
  const missing = error.errors.find((e) => e.code === 'OUTLINE_MISSING_GLYPH');
  if (missing) {
    // The route points at `text_mode` when a chart data pack's own name is the cause; else the header's label or birth place line.
    const glyph =
      missing.pointer === '/body/text_mode' ? 'pack' : header === 'full' ? 'both' : 'label';
    return {
      key: 'charts.export.refused.glyph',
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
      key: 'charts.export.refused.place',
      fixes: ['place', 'privacy', 'defaults'],
      refusal: true,
    };
  if (found.has('CHART_SYSTEM_OFF'))
    return { key: 'charts.export.refused.off', fixes: [], refusal: true };
  if (found.has('CHART_NOT_COMPUTABLE'))
    return { key: 'charts.export.err.calc', fixes: [], refusal: true };
  if (found.has('EXPORT_TIMEOUT') || error.code === 'SERVICE_UNAVAILABLE')
    return { key: 'charts.export.err.slow', fixes: [], refusal: false };
  if (error.code === 'NETWORK_ERROR')
    return { key: 'charts.export.err.network', fixes: [], refusal: false };
  return { key: 'charts.export.err.other', fixes: [], refusal: false };
}
