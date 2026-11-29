// The chart style the person chose for a picture family (ADR-0075), as the scene builders take it. The choice is the settings field
// `chart_styles`; the pack's canonical parts come from `GET /api/methods/<id>/data` (one request per pack and page load) and are
// resolved for the chart language. Until they arrive, or when the pack is gone or unreadable, or when it is the default style,
// nothing is returned and the pictures look as they always did. A pack that was reinstalled stays as first read until the page is
// loaded again (shortcut: the method data cache has no invalidation; fine for a setting changed from another page).
import {
  type ChartStyle,
  type ChartStyleParts,
  type Palette,
  resolveChartStyle,
  type Theme,
  TONES,
  toneProp,
} from '@seshatlas/core/chartviz';
import { loadMethodData } from '../methods/api.js';
import { settings } from '../settings.svelte.js';

export type StyleFamily = 'western' | 'ziwei' | 'bazi' | 'vedic' | 'cycles';
export const DEFAULT_STYLE_ID = 'chart-style-default';

type Loaded = { ref: string; parts: ChartStyleParts } | 'failed';
const loaded = $state<Record<string, Loaded>>({});
const asked = new Set<string>();
const resolved = new Map<string, ChartStyle>();

/** Starts reading a pack once. The result lands in reactive state after the request, never during a derivation. */
function ensure(id: string): void {
  if (asked.has(id)) return;
  asked.add(id);
  loadMethodData(id).then(
    (view) => {
      loaded[id] = { ref: view.ref, parts: view.data as ChartStyleParts };
    },
    () => {
      loaded[id] = 'failed';
      asked.delete(id);
    },
  );
}

/** A pack's style for a chart language; the same object for the same pack and language, so a derivation does not churn. */
export function styleOfParts(parts: ChartStyleParts, ref: string, lang: string): ChartStyle {
  const key = `${ref}|${lang}`;
  let hit = resolved.get(key);
  if (!hit) {
    hit = resolveChartStyle(parts, ref, lang);
    resolved.set(key, hit);
  }
  return hit;
}

/** The style chosen for `family` in the chart language, or undefined: the built-in look. */
export function chartStyle(family: StyleFamily, lang: string): ChartStyle | undefined {
  const id = settings.current?.chart_styles?.[family];
  if (!id || id === DEFAULT_STYLE_ID) return undefined;
  ensure(id);
  const hit = loaded[id];
  return hit && hit !== 'failed' ? styleOfParts(hit.parts, hit.ref, lang) : undefined;
}

/**
 * Sets a style's colours on an element as custom properties (`--t-ink` ...), from script: CSSOM is allowed by the CSP, an inline
 * `style` attribute is not. Each is `light-dark(light, dark)` so the theme still follows, or one theme's colour when `theme` is given.
 * Returns what takes them off again.
 */
export function setPalette(
  el: HTMLElement | SVGElement,
  palette: Palette,
  theme?: Theme,
): () => void {
  const set = TONES.map((tone): [string, string] => [
    toneProp(tone),
    theme ? palette[tone][theme] : `light-dark(${palette[tone].light}, ${palette[tone].dark})`,
  ]);
  for (const [k, v] of set) el.style.setProperty(k, v);
  return () => {
    for (const [k] of set) el.style.removeProperty(k);
  };
}
