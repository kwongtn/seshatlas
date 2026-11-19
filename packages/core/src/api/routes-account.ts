// The person's own account removal (MU.5b, docs/handoffs/mu-contracts.md sections 3.14 and 4). Spread into `routes` (routes.ts).
// A cookie session route; it names no id, so it can only ever end the account of the session that sends it.
import { z } from 'zod';
import { Id } from '../ids.js';
import { RemovePerson } from './views/people.js';

export const accountRoutes = {
  'DELETE /api/me': {
    summary:
      'Delete my account and everything it holds, at once and for good: readings, people, photos, reports, connected apps, sessions. Needs my passphrase and my username typed again. The last active administrator cannot delete themself (LAST_ADMIN). Backups keep a copy until they rotate; a photo another account also holds stays for that account. Ends the session.',
    auth: 'session',
    csrf: true,
    body: RemovePerson,
    response: z.object({ id: Id }),
    errors: ['AUTH_FAILED', 'LAST_ADMIN', 'PURGE_CONFIRMATION_MISMATCH', 'RATE_LIMITED'],
  },
} as const;
