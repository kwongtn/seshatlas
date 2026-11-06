// Display helpers for bundle text. Two forms of pack text (documented in the README):
// `display` = the user's locale plus English in brackets when different (Draw table, extras);
// `primary` = English when the pack has it, else the user's locale (headings, one-line lists).
import type { OrientationModel } from '../domain/orientation-model.js';
import { resolveI18nDisplay } from '../i18n/i18n.js';
import type { I18N } from '../packs/types.js';

type Text = I18N | null | undefined;

// Pack names and the person's own wording are spliced into headings and lists: a newline followed by `#` must not
// start a heading of its own (finding M-annotations; the same rule as L5 for the method facts).
export function local(v: Text, chain: readonly string[], fallbackLocale?: string | null) {
  const s = v == null ? undefined : resolveI18nDisplay(v, chain, fallbackLocale ?? undefined);
  return s === undefined ? undefined : noHeadings(s);
}

export function primary(v: Text, chain: readonly string[], fallbackLocale?: string | null) {
  const s =
    v == null ? undefined : resolveI18nDisplay(v, ['en', ...chain], fallbackLocale ?? undefined);
  return s === undefined ? undefined : noHeadings(s);
}

export function display(v: Text, chain: readonly string[], fallbackLocale?: string | null) {
  const l = local(v, chain, fallbackLocale);
  const e = primary(v, chain, fallbackLocale);
  return l !== undefined && e !== undefined && l !== e ? `${l} (${e})` : (l ?? e);
}

/** Only the renderer starts a line with `#`, so inserted text cannot forge a fixed heading. */
export const noHeadings = (s: string) => s.replace(/^( {0,3})#/gm, '$1\\#');

/** Continuation lines of a list item, indented so the item stays one item. */
export const listItem = (s: string) => s.replace(/\r?\n/g, '\n  ');

/** A quoted block (the previous interpretation is someone else's text, headings and fences included). */
export const quote = (s: string) =>
  s
    .split(/\r?\n/)
    .map((l) => (l ? `> ${l}` : '>'))
    .join('\n');

/** A table cell: one line, pipes escaped. */
export const cell = (s: string) => s.replace(/\r?\n+/g, ' ').replace(/\|/g, '\\|');

/** The label an orientation model gives a key (binary/none labels, band labels), if any. */
export function orientationLabel(model: OrientationModel, key: string): I18N | undefined {
  if (model.type === 'banded') return model.bands?.find((b) => b.key === key)?.label;
  const labels = model.labels;
  return labels && Object.hasOwn(labels, key) ? labels[key] : undefined;
}

export function bandHint(model: OrientationModel, key: string): I18N | undefined {
  return model.type === 'banded' ? model.bands?.find((b) => b.key === key)?.hint : undefined;
}

const sameAsKey = (label: string, key: string) =>
  label.trim().toLowerCase().replace(/\s+/g, '_') === key;

/** `正位 (upright)`, `Tilted right (right_tilt)`, `upright`; `—` for models without orientation. */
export function orientationText(model: OrientationModel, key: string, chain: readonly string[]) {
  if (model.type === 'none') return '—';
  const label = local(orientationLabel(model, key), chain);
  return label && !sameAsKey(label, key) ? `${label} (${key})` : key;
}

/** The primary-language label of a key, for meaning lines ("Upright:", "Tilted right:"). */
export function orientationName(model: OrientationModel, key: string, chain: readonly string[]) {
  const label = primary(orientationLabel(model, key), chain);
  if (label) return label;
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ');
}

const range = (from: number, to: number) => `${from}–${to}°`;

/** `upright/reversed`, `banded (upright 345–15°, …)`, `continuous (degrees)`, `none`. */
export function orientationSummary(model: OrientationModel): string {
  if (model.type === 'binary') return 'upright/reversed';
  if (model.type === 'banded')
    return `banded (${(model.bands ?? []).map((b) => `${b.key} ${range(b.from, b.to)}`).join(', ')})`;
  if (model.type === 'continuous') return 'continuous (degrees)';
  return 'none';
}

export const shows = (m: OrientationModel) => m.type === 'banded' || m.type === 'continuous';

export const degrees = (d: number) => `${d}°`;
