// Offline support on the page side (ADR-0012): forgetting what the service worker cached for this
// session, and warming that cache with the last 90 days of readings so they open without a network.
import { toOffsetTimestamp } from '@seshatlas/core';
import { call } from './api/client.svelte.js';
import { readJson, removeKey, removePrefix, writeJson } from './storage.js';
import { API_CACHE, CLEAR_CACHES, IMAGE_CACHE, OFFLINE_DAYS } from './sw-shared.js';

/**
 * Forgets everything this session left on the device: the service worker's copies of API answers
 * (readings, photo thumbnails) and card images, the warm-up stamp and recent cards. Drafts go too on
 * an explicit logout; an expired session keeps them so an unsaved entry survives logging back in.
 * The theme stays (a preference, not data).
 */
export async function clearOfflineData(options: { drafts?: boolean } = {}): Promise<void> {
  if (options.drafts) removePrefix('draft:');
  removeKey('offline:warmed');
  removePrefix('recent:');
  // The worker also drops answers still in flight, which would otherwise re-create the cache.
  navigator.serviceWorker?.controller?.postMessage(CLEAR_CACHES);
  try {
    if ('caches' in globalThis)
      await Promise.all([caches.delete(API_CACHE), caches.delete(IMAGE_CACHE)]);
  } catch {
    // Cache Storage unavailable (private mode); nothing was stored
  }
}

const WARM_EVERY_MS = 6 * 60 * 60 * 1000;
const MAX_READINGS = 300;

/**
 * Fetches recent readings so the service worker keeps a copy. Runs at most every six hours, only
 * when a service worker controls the page and the network is up; failures are ignored (best effort).
 */
let warming: Promise<number> | null = null;
export function warmOfflineCache(options: WarmOptions): Promise<number> {
  // One run at a time: the stamp is written at the end, so it cannot keep a second run out.
  warming ??= warm(options).finally(() => {
    warming = null;
  });
  return warming;
}

interface WarmOptions {
  tz: string;
  now?: number;
  force?: boolean;
}

async function warm(options: WarmOptions): Promise<number> {
  if (typeof navigator === 'undefined' || !navigator.onLine || !navigator.serviceWorker?.controller)
    return 0;
  const now = options.now ?? Date.now();
  const last = readJson<number>('offline:warmed') ?? 0;
  if (!options.force && now - last < WARM_EVERY_MS) return 0;
  const from = toOffsetTimestamp(now - OFFLINE_DAYS * 24 * 60 * 60 * 1000, options.tz);
  const ids: string[] = [];
  let cursor: string | undefined;
  try {
    do {
      const page = await call('GET /api/readings', {
        query: { from, limit: 100, ...(cursor ? { cursor } : {}) },
      });
      ids.push(...page.items.map((r) => r.id));
      cursor = page.next_cursor ?? undefined;
    } while (cursor && ids.length < MAX_READINGS);
  } catch {
    return 0;
  }
  // A few at a time, so warming never competes with what the person is doing.
  let done = 0;
  const queue = [...ids.slice(0, MAX_READINGS)];
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      try {
        await call('GET /api/readings/:id', { params: { id } });
        done++;
      } catch {
        // skip it
      }
    }
  };
  await Promise.all([worker(), worker()]);
  // Stamped only when every reading went through a controlling worker, so a partial or
  // uncontrolled run is tried again on the next load instead of six hours later (E2E-010).
  if (done === Math.min(ids.length, MAX_READINGS) && navigator.serviceWorker?.controller)
    writeJson('offline:warmed', now);
  return done;
}
