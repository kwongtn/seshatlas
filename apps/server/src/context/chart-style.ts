// Which chart style serves a picture family (ADR-0075, ADR-0045 selection): the person's choice in `chart_styles`
// (human only: the settings route checks the id, MCP has no write path, installing a pack never sets it). A style that is
// gone, disabled or no longer valid falls back to the default style with a typed reason, never silently, exactly like
// `pack_fallback` does for a chart-data pack. Pure reads of the registry; a pack's files are parsed once per loaded object.
import type { ChartExportKind, LoadedMethod } from '@seshatlas/core';
import {
  type ChartStyle,
  type ChartStyleParts,
  DEFAULT_CHART_STYLE,
  type Kind,
  type PackKindResolver,
  parseChartStyle,
  resolveChartStyle,
  resolveKind,
} from '@seshatlas/core/chartviz';
import type { AppContext } from '../context.js';
import { type Installed, refOf } from '../packs/registry.js';

export const STYLE_FAMILIES = ['western', 'ziwei', 'bazi', 'vedic', 'cycles'] as const;
export type StyleFamily = (typeof STYLE_FAMILIES)[number];
/** The built-in pack that is the look pictures have always had; what a missing choice falls back to. */
export const DEFAULT_STYLE_ID = 'chart-style-default';
/**
 * The style family that colours a picture (its registry row, `chartviz/kinds.ts`). A pack kind has a row only through `packs`, the
 * resolver of the installed diagram packs (its `family`, one of `STYLE_FAMILIES`); without one it is null.
 */
export function familyOf(kind: ChartExportKind): StyleFamily;
export function familyOf(kind: Kind, packs?: PackKindResolver): StyleFamily | null;
export function familyOf(kind: Kind, packs?: PackKindResolver): StyleFamily | null {
  return resolveKind(kind, packs)?.family ?? null;
}

export type StyleFallback = { reason: 'not_installed' | 'disabled' | 'invalid'; wanted: string };

export interface ChosenStyle {
  /** What the builders take; `DEFAULT_CHART_STYLE` when not even the built-in default pack is installed. */
  style: ChartStyle;
  /** `<id>@<version>` of the pack in use, null for the code's own default. */
  ref: string | null;
  /** What the person chose, if anything. */
  wanted: string | null;
  fallback: StyleFallback | null;
}

const parsed = new WeakMap<object, ChartStyleParts | null>();

/** The canonical parts of a loaded chart-style pack (null: they do not parse; the loader normally prevents that). */
export function styleParts(loaded: LoadedMethod): ChartStyleParts | null {
  if (parsed.has(loaded)) return parsed.get(loaded) ?? null;
  const r = parseChartStyle(loaded.data);
  const parts = r.problems.length ? null : r.parts;
  parsed.set(loaded, parts);
  return parts;
}

/** An installed, enabled, valid chart-style pack by id (newest version) or `id@version`. */
export function styleRow(app: AppContext, idOrRef: string): Installed<LoadedMethod> | undefined {
  const row = app.packs.resolve('method', idOrRef);
  return row?.loaded.manifest.adapter === 'chart-style' ? row : undefined;
}

export function resolveRow(row: Installed<LoadedMethod>, locale: string): ChartStyle | null {
  const parts = styleParts(row.loaded);
  return parts && resolveChartStyle(parts, refOf(row), locale);
}

export function chosenStyle(
  app: AppContext,
  chosen: { readonly [F in StyleFamily]?: string | undefined } | undefined,
  family: StyleFamily,
  locale: string,
): ChosenStyle {
  const wanted = chosen?.[family] ?? null;
  const want = wanted ? styleRow(app, wanted) : undefined;
  const wantStyle = want ? resolveRow(want, locale) : null;
  if (want && wantStyle) return { style: wantStyle, ref: refOf(want), wanted, fallback: null };
  const fallback: StyleFallback | null = wanted
    ? {
        reason: want
          ? 'invalid'
          : app.packs.ofKind('method').some((r) => r.pack_id === wanted && !r.enabled)
            ? 'disabled'
            : 'not_installed',
        wanted,
      }
    : null;
  const base = styleRow(app, DEFAULT_STYLE_ID);
  const style = base ? resolveRow(base, locale) : null;
  return style && base
    ? { style, ref: refOf(base), wanted, fallback }
    : { style: DEFAULT_CHART_STYLE, ref: null, wanted, fallback };
}
