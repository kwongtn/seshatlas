// `DELETE /api/me` (MU.5b, docs/handoffs/mu-contracts.md 3.14): a person deletes their own account, at once. It names no id, so it can
// only end the account of the session that sends it; the passphrase and the typed username are both needed, the last active
// administrator cannot (LAST_ADMIN), and the session ends with it.
import { AppError, foldUsername } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { endSession } from '../auth/session.js';
import { users } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { purgeAccount } from '../people/purge.js';
import { stepUp } from '../people/step-up.js';

export const accountHandlers = {
  'DELETE /api/me': async ({ body }, req) => {
    const { app } = req;
    const id = uid(req);
    const mine = await app.db.row(
      app.db.select({ key: users.username_key }).from(users).where(eq(users.id, id)),
    );
    if (!mine?.key || foldUsername(body.confirm) !== mine.key)
      throw new AppError('PURGE_CONFIRMATION_MISMATCH');
    await stepUp(req, body.passphrase); // throttled like every passphrase check
    await purgeAccount(app, id); // refuses LAST_ADMIN inside its transaction
    await endSession(req); // the rows are gone; this clears the cookie
    req.c.header('clear-site-data', '"cache"'); // photos may sit in the browser's cache (as a logout)
    return { id };
  },
} satisfies Partial<Handlers>;
