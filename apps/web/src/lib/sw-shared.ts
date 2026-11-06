// Names shared by the app and the service worker.

/** Authenticated GET /api responses kept for offline reading. Cleared on logout. */
export const API_CACHE = 'seshatlas-api-v1';
/** Card images and thumbnails (immutable per pack version). */
export const IMAGE_CACHE = 'seshatlas-images-v1';
/** Message from the page: the session ended, forget API answers and images (in flight too). */
export const CLEAR_CACHES = 'clear-session-caches';
/** Readings older than this are not kept offline (SPEC §14.6). */
export const OFFLINE_DAYS = 90;
