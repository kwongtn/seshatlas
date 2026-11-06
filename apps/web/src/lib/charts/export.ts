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
import type { ChartProvider } from './language.js';

/** The pictures each chart tab can make; 八字 has two. */
export const EXPORT_KINDS: Record<ChartProvider, readonly ChartExportKind[]> = {
  'western-astrology': ['western'],
  ziwei: ['ziwei'],
  bazi: ['bazi-pillars', 'bazi-sky'],
};

export const KIND_LABEL: Record<ChartExportKind, MessageKey> = {
  western: 'charts.export.kind.western',
  ziwei: 'charts.export.kind.ziwei',
  'bazi-pillars': 'charts.export.kind.bazi-pillars',
  'bazi-sky': 'charts.export.kind.bazi-sky',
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
export type Fix = 'consent' | 'exports' | 'privacy' | 'defaults';

export interface Reason {
  key: MessageKey;
  params?: Params;
  fixes: readonly Fix[];
  /** A refusal of the rules (changing a choice or a setting is the answer); else a failure that may pass (try again). */
  refusal: boolean;
}

/**
 * The plain reason for a problem the route answered, from its code and finding. Never the server's English `detail`, never an
 * echo of anything the client sent. An unknown problem is the generic one: nothing was made.
 */
export function reasonOf(error: unknown, gates: ExportGates, name: string): Reason {
  if (!isAppError(error)) return { key: 'charts.export.err.other', fixes: [], refusal: false };
  const found = new Set(error.errors.map((e) => e.code));
  if (found.has('HEADER_WITHHELD'))
    return { key: 'charts.export.refused.header', fixes: ['privacy', 'defaults'], refusal: true };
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
  if (found.has('CHART_NOT_COMPUTABLE'))
    return { key: 'charts.export.err.calc', fixes: [], refusal: true };
  if (found.has('EXPORT_TIMEOUT') || error.code === 'SERVICE_UNAVAILABLE')
    return { key: 'charts.export.err.slow', fixes: [], refusal: false };
  if (error.code === 'NETWORK_ERROR')
    return { key: 'charts.export.err.network', fixes: [], refusal: false };
  return { key: 'charts.export.err.other', fixes: [], refusal: false };
}
