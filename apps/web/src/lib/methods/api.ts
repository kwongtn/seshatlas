// Method packs over the API (M5): the list of installed methods and a method's data tables (the
// hexagram and trigram tables `describeCast` needs). The service worker keeps both for offline use.
import type { MethodDataView, MethodSummary } from '@seshatlas/core';
import { call } from '../api/client.svelte.js';

/** Installed, enabled methods; an empty list when the request fails (callers hide what needs them). */
export async function loadMethods(signal?: AbortSignal): Promise<MethodSummary[]> {
  try {
    return (await call('GET /api/methods', signal ? { signal } : {})).items;
  } catch {
    return [];
  }
}

/** The ref (`id@version`) of the pack new readings of an adapter use: `active`, else the built-in's place, else the adapter id. */
export function activeMethodRef(methods: readonly MethodSummary[], adapter: string): string {
  const mine = methods.filter((m) => m.adapter === adapter);
  return (mine.find((m) => m.active) ?? mine.find((m) => m.default))?.ref ?? adapter;
}

const cache = new Map<string, Promise<MethodDataView>>();

/** One method's merged data tables. One request per ref (or id) and page load, so another pack's tables are never reused; a failed one is retried next time. */
export function loadMethodData(id: string): Promise<MethodDataView> {
  let p = cache.get(id);
  if (!p) {
    p = call('GET /api/methods/:ref/data', { params: { ref: id } });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}

/** Tests: forget what was loaded. */
export function resetMethodCache(): void {
  cache.clear();
}
