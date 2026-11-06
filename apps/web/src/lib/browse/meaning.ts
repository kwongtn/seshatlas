// Where each field of a resolved meaning came from (SPEC §5.7 layer provenance), in the person's words.
import type { ResolvedMeaningView } from '@seshatlas/core';
import { t } from '../i18n/index.svelte.js';

export type MeaningField = ResolvedMeaningView['sources'][number]['field'];
type Layer = ResolvedMeaningView['sources'][number]['layer'];

export function layerLabel(layer: Layer): string {
  switch (layer.kind) {
    case 'deck':
      return t('browse.layer.deck');
    case 'base':
      return t('browse.layer.base', { locale: layer.locale ?? 'none' });
    case 'overlay':
      return t('browse.layer.overlay', { id: layer.id });
    default:
      return t('browse.layer.personal');
  }
}

/** The layers that set or changed `field`, in application order, each once. */
export function fieldLayers(meaning: ResolvedMeaningView, field: MeaningField): Layer[] {
  const seen = new Set<string>();
  const out: Layer[] = [];
  for (const s of meaning.sources) {
    const id = `${s.layer.kind}:${s.layer.id}`;
    if (s.field !== field || seen.has(id)) continue;
    seen.add(id);
    out.push(s.layer);
  }
  return out;
}

/**
 * True when the person reads Chinese first but the meaning text came from another language's base
 * layer (the built-in zh-CN meanings are empty on purpose; packs handoff).
 */
export function untranslated(meaning: ResolvedMeaningView, chain: readonly string[]): boolean {
  const first = chain[0]?.toLowerCase() ?? '';
  if (!first.startsWith('zh')) return false;
  return meaning.sources.some(
    (s) =>
      (s.field === 'text' || s.field === 'keywords' || s.field === 'orientation_text') &&
      s.layer.kind === 'base' &&
      !!s.layer.locale &&
      !s.layer.locale.toLowerCase().startsWith('zh'),
  );
}
