// Which items of one pack the person flagged "needs review", loaded in one request so a page can show a
// badge per item. A failed request just means no badges: the flags are a hint, the panel tells the truth.
import { type AnnotationKind, preferredLocale } from '@seshatlas/core';
import { call } from '../api/client.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';

export interface Flags {
  isFlagged(kind: AnnotationKind, ref: string): boolean;
}

export const NO_FLAGS: Flags = { isFlagged: () => false };

export async function loadFlags(packId: string, signal?: AbortSignal): Promise<Flags> {
  try {
    const { items } = await call('GET /api/annotations', {
      query: { pack_id: packId, review: 'needs_review' },
      ...(signal ? { signal } : {}),
    });
    const flagged = new Set(items.map((a) => `${a.kind}:${a.ref}`));
    return { isFlagged: (kind, ref) => flagged.has(`${kind}:${ref}`) };
  } catch {
    return NO_FLAGS;
  }
}

/** The language the person reads pack content in (card language, else interface language; ADR-0020). */
export const contentLocale = (): string =>
  settings.current ? preferredLocale(settings.current) : i18n.locale;
