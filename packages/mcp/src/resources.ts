// MCP resources (SPEC §11.4): URI templates the server advertises so clients can complete them.
import { wellFormed } from '@seshatlas/core';

export const RESOURCE_TEMPLATES = [
  {
    name: 'deck',
    kind: 'decks',
    uriTemplate: 'seshatlas://decks/{deck_id}',
    title: 'Deck',
    description:
      'A deck manifest with the meanings resolved for the client locale (application/json).',
    mimeType: 'application/json',
    scope: 'packs:read',
  },
  {
    name: 'spread',
    kind: 'spreads',
    uriTemplate: 'seshatlas://spreads/{spread_id}',
    title: 'Spread',
    description: 'A spread with its positions (application/json).',
    mimeType: 'application/json',
    scope: 'packs:read',
  },
  {
    name: 'reading',
    kind: 'readings',
    uriTemplate: 'seshatlas://readings/{reading_id}',
    title: 'Reading (full bundle)',
    description: 'The full context bundle of a reading as Markdown.',
    mimeType: 'text/markdown',
    scope: 'readings:read',
  },
  {
    name: 'entity',
    kind: 'entities',
    uriTemplate: 'seshatlas://entities/{entity_id}',
    title: 'Entity (redacted summary)',
    description: 'A redacted entity summary (application/json).',
    mimeType: 'application/json',
    scope: 'entities:read',
  },
] as const;

export type ResourceKind = 'decks' | 'spreads' | 'readings' | 'entities';

/** `seshatlas://<kind>/<id>`; the id is percent-decoded, cleaned (a `%00` is a NUL only once decoded, ADR-0156) and bounded. Null for anything else. */
export function parseResourceUri(uri: string): { kind: ResourceKind; id: string } | null {
  const m = /^seshatlas:\/\/(decks|spreads|readings|entities)\/([^/?#]{1,300})$/.exec(uri);
  if (!m) return null;
  try {
    return { kind: m[1] as ResourceKind, id: wellFormed(decodeURIComponent(m[2] as string)) };
  } catch {
    return null;
  }
}
