// Step-up (MU.2, T5): the admin types their own passphrase again for the changes that matter (an administrator invitation, a
// role change, removing an account). Throttled like every other passphrase check: by address and by account.
import { AppError } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { verifyPassphrase } from '../auth/passphrase.js';
import type { Exec } from '../db/exec.js';
import { sessions, users } from '../db/schema.js';
import { rateLimited } from '../http/dispatch.js';
import type { Req, SessionRef } from '../http/request.js';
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

/**
 * Dispatch's admin check again, as the first statement of the transaction that follows a step-up: the caller may have been demoted,
 * disabled or reset during the argon2 wait. The answers are dispatch's (ADMIN_ONLY, UNAUTHENTICATED).
 */
export async function assertStillAdmin(db: Exec, session: SessionRef | null): Promise<void> {
  const me =
    session &&
    // scope: the caller's own session, by its own token hash
    (await db.row(
      db
        .select({ role: users.role, status: users.status })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.user_id))
        .where(eq(sessions.token_hash, session.tokenHash)),
    ));
  if (me?.status !== 'active') throw new AppError('UNAUTHENTICATED');
  if (me.role !== 'admin') throw new AppError('ADMIN_ONLY');
}
