// Names shared by the app and the service worker.

/** Authenticated GET /api responses kept for offline reading. Cleared on logout. */
export const API_CACHE = 'seshatlas-api-v1';
/** Card images and thumbnails (immutable per pack version). */
export const IMAGE_CACHE = 'seshatlas-images-v1';
/** Message from the page: the session ended, forget API answers and images (in flight too). */
export const CLEAR_CACHES = 'clear-session-caches';

/**
 * The worker's side of CLEAR_CACHES: forget, then answer on the message port the page sent, so a sign-in can wait until the
 * previous person's copies are gone (MU.3). `event.waitUntil` keeps the worker alive until both are done.
 */
export function onClearMessage(
  event: {
    data: unknown;
    ports: readonly { postMessage(m: unknown): void }[];
    waitUntil(p: Promise<unknown>): void;
  },
  forget: () => Promise<void>,
): void {
  if (event.data !== CLEAR_CACHES) return;
  event.waitUntil(forget().finally(() => event.ports[0]?.postMessage('cleared')));
}
/**
 * M9 Professional: what is made for, or says who a client is, is never kept in the browser (security review G4): reports (the
 * client's name and the text of the session), the retention list, the per-client audit, the subject-access zip and the consent
 * texts, and the list a transfer export offers (ET.1: it names who is connected to a person, clients flagged). The person page and the reading page still follow the diary rule (they hold the contact and the session fields).
 */
const PROFESSIONAL_UNCACHED =
  /^\/api\/(reports\/|clients\/|consent-texts$|readings\/[^/]+\/reports$|entities\/[^/]+\/(audit|subject-export|transfer\/related)$)/;
/**
 * MU (ADR-0116): what carries instance data or concerns other accounts is never kept in the browser: the instance settings, the
 * backup list, the storage block (M11: the database's host and name), the people list with its invitations, the person's own export and account routes (`/api/me/...`) and the MCP status (it carries the person's own switch).
 */
const ACCOUNT_UNCACHED =
  /^\/api\/(instance-settings|instance|backups|people|me|mcp\/status|settings\/storage)(\/|$)/;
/**
 * A person's own glyph sets (the Mesoamerican tab's day-sign pictures, `/api/glyph-sets`, `/api/glyph-sets/:set/:key`) are files
 * the person put in the data folder: private, so neither the list nor a picture is kept in the browser. (The built-in set is a static
 * file of the web build, `/glyphs/...`, and is kept with the other static assets.)
 */
const GLYPH_SETS_UNCACHED = /^\/api\/glyph-sets(\/|$)/;
/**
 * The Western timing view (MM.4a, SPEC §12.11) is computed when asked and never kept: not in the browser's cache either.
 */
const TIMING_UNCACHED = /^\/api\/entities\/[^/]+\/charts\/timing$/;
/**
 * Authenticated GET /api paths whose answers the service worker may keep. Not the feeds, not full-size attachments, and not the Reverse
 * engineer section (`/api/rectify/`): its cases hold life events and birth data, so a copy is never kept in the browser (MRE D-OFFLINE).
 */
export const isCachedApi = (p: string): boolean =>
  p.startsWith('/api/') &&
  !p.startsWith('/api/feeds/') &&
  !p.startsWith('/api/rectify/') &&
  !/^\/api\/attachments\/[^/]+$/.test(p) &&
  !PROFESSIONAL_UNCACHED.test(p) &&
  !ACCOUNT_UNCACHED.test(p) &&
  !GLYPH_SETS_UNCACHED.test(p) &&
  !TIMING_UNCACHED.test(p);
/** Readings older than this are not kept offline (SPEC §14.6). */
export const OFFLINE_DAYS = 90;
