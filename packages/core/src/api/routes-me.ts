// The person's own routes that are not part of another area (MU.5a, docs/handoffs/mu-contracts.md sections 3.14 and 4).
// Spread into `routes` (routes.ts). A cookie session route: a bearer token (MCP or OAuth) never reaches it.
import { z } from 'zod';

const Binary = z.instanceof(Blob);

export const meRoutes = {
  'GET /api/me/export': {
    summary:
      'Download my data: the plain-file mirror of this account (journal, entities, cases, settings, audit log) with its photos and thumbnails, as a zip. Built in memory, never written to disk, `cache-control: no-store`. Over 512 MiB of photos it answers 413 `EXPORT_TOO_LARGE`; a second request while one runs answers 429. Recorded as `account.export` with counts only.',
    auth: 'session',
    csrf: false,
    response: Binary,
    responseType: 'binary',
    errors: ['EXPORT_TOO_LARGE'],
  },
} as const;
