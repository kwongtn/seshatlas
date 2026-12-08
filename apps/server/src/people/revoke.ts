// Ending an account's access (MU.2): every session, every connected app's token and grant, and its calendar link. A disable and a passphrase reset
// both call it; it works on the tables directly, so it needs nothing from the OAuth code (MU.4 reuses it).
import { and, eq, isNull } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { oauthGrants, oauthTokens, sessions, settings } from '../db/schema.js';

export interface Revoked {
  sessions: number;
  tokens: number;
  grants: number;
}

/** Deletes the sessions of `userId` and revokes its OAuth and personal tokens and its grants, in the caller's transaction. */
export async function revokeAccess(app: AppContext, db: Exec, userId: string): Promise<Revoked> {
  const now = app.clock();
  // The calendar link is a secret in a URL, so it ends with the rest; the person makes a new one in Settings (MU.6b).
  await db.exec(db.update(settings).set({ ics_feed_id: null }).where(eq(settings.user_id, userId)));
  return {
    sessions: (await db.exec(db.delete(sessions).where(eq(sessions.user_id, userId)))).changes,
    tokens: (
      await db.exec(
        db
          .update(oauthTokens)
          .set({ revoked_ms: now })
          .where(and(eq(oauthTokens.user_id, userId), isNull(oauthTokens.revoked_ms))),
      )
    ).changes,
    grants: (
      await db.exec(
        db
          .update(oauthGrants)
          .set({ revoked_ms: now })
          .where(and(eq(oauthGrants.user_id, userId), isNull(oauthGrants.revoked_ms))),
      )
    ).changes,
  };
}
