// Offline support (SPEC §14.6, ADR-0012). The app shell is precached; authenticated GET /api JSON is
// network-first with a copy in one Cache Storage cache (never a shared HTTP cache) so recent readings
// open offline; card images are cache-first (immutable per pack version). When the session ends (the
// page says so on logout, or the server answers 401 or a session that is not logged in) every copy is
// deleted, and answers still in flight are not stored.
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { resolve } from '$app/paths';
import { self } from '$app/service-worker';
import { API_CACHE, CLEAR_CACHES, IMAGE_CACHE } from '../lib/sw-shared.js';

const SHELL = `seshatlas-shell-${version}`;
const ROOT: string = resolve('/');
// Manifest paths are relative to the base path (no leading slash).
const shellFiles: string[] = [
  ROOT,
  ...[...immutable, ...assets].map((f) => `${ROOT}${f.path.replace(/^\//, '')}`),
];
const shellSet = new Set<string>(shellFiles);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      await cache.addAll(shellFiles);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('seshatlas-shell-') && key !== SHELL) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

const isImage = (p: string) => /^\/api\/decks\/[^/]+\/(cards\/[^/]+\/image|back-image)$/.test(p);
const isApi = (p: string) =>
  p.startsWith('/api/') && !p.startsWith('/api/feeds/') && !/^\/api\/attachments\/[^/]+$/.test(p);

// Bumped whenever the session ends; a response fetched under an older session is not stored.
let session = 0;

async function forget(): Promise<void> {
  session++;
  await Promise.all([caches.delete(API_CACHE), caches.delete(IMAGE_CACHE)]);
}

/** Stores a copy unless the session ended meanwhile (`caches.open` would re-create a deleted cache). */
function keep(cacheName: string, request: Request, response: Response, since: number): void {
  if (since !== session) return;
  const copy = response.clone();
  void caches.open(cacheName).then((c) => c.put(request, copy));
}

async function loggedOut(request: Request, response: Response): Promise<boolean> {
  if (response.status === 401) return true;
  if (new URL(request.url).pathname !== '/api/session' || !response.ok) return false;
  const body = (await response
    .clone()
    .json()
    .catch(() => ({}))) as { state?: string };
  return body.state !== 'logged_in';
}

async function networkFirst(request: Request, cacheName: string): Promise<Response> {
  const since = session;
  try {
    // Ask the server every time: the browser's own cache keeps photos for a year (the server sends
    // them immutable), and after logout only the server's 401 keeps them from showing again.
    const response = await fetch(request, { cache: 'no-cache' });
    if (await loggedOut(request, response)) await forget();
    else if (response.ok && response.type === 'basic') keep(cacheName, request, response, since);
    return response;
  } catch {
    // Offline and not kept: a plain network error for the page (a rejected respondWith is reported
    // as an uncaught error by WebKit).
    return (await caches.match(request, { cacheName })) ?? Response.error();
  }
}

async function cacheFirst(request: Request, cacheName: string): Promise<Response> {
  const since = session;
  const hit = await caches.match(request, { cacheName });
  if (hit) return hit;
  const response = await fetch(request).catch(() => Response.error());
  // Only pinned refs (`id@version`) are immutable; bare ids follow the newest version.
  if (response.ok && decodeURIComponent(new URL(request.url).pathname).includes('@'))
    keep(cacheName, request, response, since);
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  // A request the page marks `no-store` is left alone: no copy of its answer is kept (the learners' section reads a stored birth this way).
  if (request.cache === 'no-store') return;

  if (shellSet.has(path) && path !== ROOT) {
    event.respondWith(
      caches.match(path, { cacheName: SHELL }).then((hit) => hit ?? fetch(request)),
    );
  } else if (request.mode === 'navigate') {
    // The SPA shell for every route; offline, the cached one.
    event.respondWith(
      fetch(request).catch(
        async () => (await caches.match(ROOT, { cacheName: SHELL })) ?? Response.error(),
      ),
    );
  } else if (isImage(path)) {
    event.respondWith(cacheFirst(request, IMAGE_CACHE));
  } else if (isApi(path)) {
    event.respondWith(networkFirst(request, API_CACHE));
  } else if (path.startsWith('/api/attachments/')) {
    // Full-size photos are never kept offline, and never shown from the browser cache unchecked.
    event.respondWith(fetch(request, { cache: 'no-cache' }));
  }
});

self.addEventListener('message', (event) => {
  if (event.data === CLEAR_CACHES) event.waitUntil(forget());
});
