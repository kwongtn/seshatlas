// Guide pack responses for component tests (M8.1b). The server's merge (the chosen guide, then the built-in one) is simulated by
// writing each term's `from` by hand: the web only reads what the server already decided.
import type { GuideList, GuideScopeView, GuideSummary } from '@seshatlas/core';

type Term = GuideScopeView['terms'][string];

export const guide = (over: Partial<GuideSummary> = {}): GuideSummary => ({
  ref: 'tarot-terms@1.0.0',
  id: 'tarot-terms',
  version: '1.0.0',
  name: 'Tarot terms',
  name_i18n: { en: 'Tarot terms' },
  description: null,
  source: 'builtin',
  builtin: true,
  enabled: true,
  latest: true,
  license_spdx: 'CC0-1.0',
  scope: 'tarot',
  namespaces: ['tarot'],
  locales: ['en'],
  targets: [],
  has: { terms: ['en'], background: [] },
  counts: { terms: 3, entries: 0 },
  review: { draft: 2, reviewed: 1, unmarked: 0 },
  active: true,
  default: true,
  ...over,
});

export function guideList(items: GuideSummary[], active: Record<string, string> = {}): GuideList {
  const scopes = [...new Set(items.map((g) => g.scope))];
  return { items, active, scopes };
}

export const term = (name: string, short: string, over: Partial<Term> = {}): Term => ({
  term: name,
  short,
  aliases: [],
  see: [],
  sources: [],
  from: {
    guide: 'tarot-terms',
    version: '1.0.0',
    name: 'Tarot terms',
    builtin: true,
    locale: 'en',
  },
  ...over,
});

export const scopeView = (
  scope: string,
  terms: Record<string, Term>,
  locale_chain: string[] = ['en'],
  background: GuideScopeView['background'] = [],
): GuideScopeView => ({
  scope,
  locale_chain,
  guides: [],
  terms,
  background,
});

/** A background entry of the merged view (the server has already chosen the guide and the language). */
export const entry = (
  id: string,
  target: GuideScopeView['background'][number]['target'],
  over: Partial<GuideScopeView['background'][number]> = {},
): GuideScopeView['background'][number] => ({
  id,
  target,
  title: `Title of ${id}`,
  kind: 'history',
  certainty: 'documented',
  body: `Body of ${id}.`,
  sources: [{ cite: `Source of ${id}, p. 1` }],
  from: {
    guide: 'tarot-background',
    version: '1.0.0',
    name: 'Tarot history',
    builtin: true,
    locale: 'en',
  },
  ...over,
});

export const ARCANA = term(
  'Arcana',
  'The two groups of a tarot deck: the 22 major arcana and the 56 minor arcana.',
  {
    body: 'The plural of the Latin *arcanum*.\n\n- the **major arcana**\n- the **minor arcana**',
    aliases: ['arcanum'],
    see: ['tarot:major-arcana'],
    review: { status: 'draft', drafted_by: 'agent', date: '2026-11-08' },
    sources: [{ cite: 'Fixture source, p. 1', url: 'https://example.org/arcana' }],
  },
);
export const MAJOR = term('Major arcana', 'The 22 named and numbered cards, 0 to 21.', {
  see: ['tarot:arcana'],
  review: {
    status: 'reviewed',
    drafted_by: 'agent',
    checked_by: 'Fixture owner',
    date: '2026-11-08',
  },
});
