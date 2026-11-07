// Guide packs in the web (ADR-0081). The text of an (i) and the Glossary come from the server's merged view of a SCOPE: per term id,
// the person's chosen guide answers first and the built-in guide second, in the best language of the interface chain. The server walks
// that chain; nothing here merges.
//
// Nothing is requested until something asks by name: a mounted <Hint> of a person whose Beginner mode is on (`ensure`), the Glossary
// page, or the chooser in Settings > Packs. So with the mode off the app makes no guide request anywhere but the Glossary page.
// Two kinds of request, both GET, both kept for the session: the list (which namespace belongs to which scope) once, then one view per
// scope and language, the first time a term of that scope is wanted. Every answer carries an ETag and `Cache-Control: no-cache`, so the
// browser itself revalidates (a bodiless 304 when nothing changed). A choice or an import calls `invalidate`: what is on screen stays
// until the fresh answer replaces it, and the next `ensure` asks again.
import type { GuideList, GuideScopeView } from '@seshatlas/core';
import { untrack } from 'svelte';
import { call } from '../api/client.svelte.js';
import type { CatalogLocale } from '../i18n/catalogs.js';
import { loadArea } from '../i18n/index.svelte.js';

export type MergedTerm = GuideScopeView['terms'][string];

/**
 * The `lang` of a guide text, or undefined when it is in the interface language (WCAG 3.1.2). A Simplified text converted for a
 * Traditional reader is Traditional (the API still says `zh-CN`); a text in another language than the interface says which.
 */
export function textLang(from: MergedTerm['from'], locale: CatalogLocale): string | undefined {
  return from.converted ? 'zh-Hant' : from.locale !== locale ? from.locale : undefined;
}

let list = $state.raw<GuideList | undefined>();
let views = $state.raw<Record<string, GuideScopeView>>({});
/** The `guides` catalog area (the words of the popover's guide line) has arrived. */
let words = $state(false);
/** Bumped by `invalidate`, so effects that call `ensure` ask again. */
let stamp = $state(0);

let generation = 0;
const fresh = new Set<string>();
const inflight = new Map<string, Promise<void>>();

const viewKey = (scope: string, locale: string) => `${scope}\n${locale}`;

/** Runs `fetcher` once per key until the next `invalidate`; concurrent callers share one request, a failure is not remembered. */
function once(key: string, fetcher: () => Promise<void>): Promise<void> {
  if (fresh.has(key)) return Promise.resolve();
  const running = inflight.get(key);
  if (running) return running;
  const mine = generation;
  const p = fetcher()
    .then(() => {
      if (mine === generation) fresh.add(key);
    })
    .finally(() => {
      if (inflight.get(key) === p) inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}

/** The scope that owns a term id's namespace: the built-in guide's scope when several list it (ADR-0079 decision 1). */
function scopeOfTerm(id: string): string | undefined {
  const namespace = id.slice(0, id.indexOf(':'));
  const owners = (list?.items ?? []).filter((g) => g.enabled && g.namespaces.includes(namespace));
  return (owners.find((g) => g.builtin) ?? owners[0])?.scope;
}

export const guides = {
  /** The installed guides, once loaded. */
  get list(): GuideList | undefined {
    return list;
  },
  /** Changes whenever the cache was invalidated: read it in an effect that calls `ensure`. */
  get stamp(): number {
    return stamp;
  },
  /** The words of the guide line have arrived: a resolved term can be drawn. */
  get ready(): boolean {
    return words;
  },
  /** The merged view of a scope as loaded (it may be one `invalidate` old), or undefined. */
  view(scope: string, locale: CatalogLocale): GuideScopeView | undefined {
    return views[viewKey(scope, locale)];
  },
  /** The merged term for an id, from what has been loaded; undefined when its scope is not loaded or no guide has it. */
  term(id: string, locale: CatalogLocale): MergedTerm | undefined {
    const scope = scopeOfTerm(id);
    return scope ? views[viewKey(scope, locale)]?.terms[id] : undefined;
  },
  loadList(): Promise<void> {
    return once('list', async () => {
      list = await call('GET /api/guides');
    });
  },
  loadScope(scope: string, locale: CatalogLocale): Promise<void> {
    return once(viewKey(scope, locale), async () => {
      const [view] = await Promise.all([
        call('GET /api/guides/scopes/:scope', { params: { scope }, query: { locale } }),
        loadArea('guides').then(() => {
          words = true;
        }),
      ]);
      views = { ...views, [viewKey(scope, locale)]: view };
    });
  },
  /** What a <Hint> needs before it can draw a term: the list, then the view of the term's scope. Rejects on a failed request. */
  async ensure(id: string, locale: CatalogLocale): Promise<void> {
    await guides.loadList();
    const scope = scopeOfTerm(id);
    if (scope) await guides.loadScope(scope, locale);
  },
  /** A choice or an import changed what the server answers: ask again next time, and keep what is drawn meanwhile. */
  invalidate(): void {
    generation++;
    fresh.clear();
    inflight.clear();
    stamp = untrack(() => stamp) + 1; // callable from an effect (the Glossary's load) without making it depend on its own write
  },
  /** Forget everything (tests, and a fresh session). */
  reset(): void {
    guides.invalidate();
    list = undefined;
    views = {};
    words = false;
  },
};
