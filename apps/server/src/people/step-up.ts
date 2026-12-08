// Step-up (MU.2, T5): the admin types their own passphrase again for the changes that matter (an administrator invitation, a
// role change, removing an account). Throttled like every other passphrase check: by address and by account.
import { AppError } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { verifyPassphrase } from '../auth/passphrase.js';
import { users } from '../db/schema.js';
import { rateLimited } from '../http/dispatch.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';

/** STEP_UP_REQUIRED when no passphrase came with the request, AUTH_FAILED when it is wrong. */
export async function stepUp(req: Req, passphrase: string | undefined): Promise<void> {
  if (!passphrase) throw new AppError('STEP_UP_REQUIRED');
  const { app } = req;
  const userId = uid(req);
  const keys = [req.ip, `acct:${userId}`];
  const wait = app.throttle.attempt(keys, app.clock(), false);
  if (wait > 0) throw rateLimited(wait);
  const stored = (
    await app.db.row(
      app.db.select({ hash: users.passphrase_hash }).from(users).where(eq(users.id, userId)),
    )
  )?.hash;
  if (!stored || !(await verifyPassphrase(stored, passphrase))) throw new AppError('AUTH_FAILED');
  app.throttle.succeed(keys, false);
}
