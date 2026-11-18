// Offline support on the page side (ADR-0012): forgetting what the service worker cached for this
// session, and warming that cache with the last 90 days of readings so they open without a network.
import { toOffsetTimestamp } from '@seshatlas/core';
import { call } from './api/client.svelte.js';
import {
  bindUser,
  boundUser,
  clearPersonal,
  lastUser,
  readJson,
  removePrefix,
  writeJson,
} from './storage.js';
import { API_CACHE, CLEAR_CACHES, IMAGE_CACHE, OFFLINE_DAYS } from './sw-shared.js';

/**
 * Forgets what this session left on the device: the service worker's copies of API answers (readings, photo thumbnails) and
 * card images, the warm-up stamp and recent cards. An explicit logout (`drafts`) also forgets every personal key of every
 * account, drafts and remembered choices included; an expired session keeps the drafts so an unsaved entry survives logging
 * back in. The theme stays (a preference, not data).
 */
export async function clearOfflineData(options: { drafts?: boolean } = {}): Promise<void> {
  if (options.drafts) clearPersonal();
  else {
    removePrefix('offline:');
    removePrefix('recent:');
  }
  // The worker also drops answers still in flight, which would otherwise re-create the cache.
  const worker = tellWorker();
  try {
    if ('caches' in globalThis)
      await Promise.all([caches.delete(API_CACHE), caches.delete(IMAGE_CACHE)]);
  } catch {
    // Cache Storage unavailable (private mode); nothing was stored
  }
  await worker;
}

/** Posts CLEAR_CACHES and resolves when the worker says both caches are gone (or after a moment: a stuck worker must not block a sign-in). */
function tellWorker(): Promise<void> {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return Promise.resolve();
  return new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(done, 2000);
    port1.onmessage = () => {
      clearTimeout(timer);
      done();
    };
    worker.postMessage(CLEAR_CACHES, [port2]);
  });
}

let entered: Promise<void> = Promise.resolve();

/**
 * Called with every session the server describes, before the screens see it (`session.adopt`). When another account signed
 * in here last, everything it left on the device goes first, and this waits for the worker's caches too, so the first request
 * of the new person is never answered with the previous person's copy. Then the account is recorded (and, on a device that
 * only ever had one person, keys from before MU.3 move under that person).
 */
export function enterAccount(id: string | undefined): Promise<void> {
  if (!id) return Promise.resolve();
  if (id === boundUser()) return entered;
  const previous = lastUser();
  bindUser(id);
  entered =
    previous !== undefined && previous !== id
      ? clearOfflineData({ drafts: true })
      : Promise.resolve();
  return entered;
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
