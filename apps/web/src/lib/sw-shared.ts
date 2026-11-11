// Names shared by the app and the service worker.

/** Authenticated GET /api responses kept for offline reading. Cleared on logout. */
export const API_CACHE = 'seshatlas-api-v1';
/** Card images and thumbnails (immutable per pack version). */
export const IMAGE_CACHE = 'seshatlas-images-v1';
/** Message from the page: the session ended, forget API answers and images (in flight too). */
export const CLEAR_CACHES = 'clear-session-caches';
/**
 * Authenticated GET /api paths whose answers the service worker may keep. Not the feeds, not full-size attachments, and not the Reverse
 * engineer section (`/api/rectify/`): its cases hold life events and birth data, so a copy is never kept in the browser (MRE D-OFFLINE).
 */
export const isCachedApi = (p: string): boolean =>
  p.startsWith('/api/') &&
  !p.startsWith('/api/feeds/') &&
  !p.startsWith('/api/rectify/') &&
  !/^\/api\/attachments\/[^/]+$/.test(p);
/** Readings older than this are not kept offline (SPEC §14.6). */
export const OFFLINE_DAYS = 90;
