// The People list (MU.2, P7): metadata only. A reading, an entity, a tag, an app or an audit line of another account is never
// read here; the attachment bytes are the one size an administrator needs (disk, quota).
import type { PeopleList, Person } from '@seshatlas/core';
import { and, asc, eq, gt, sum } from 'drizzle-orm';
import { openInvites } from '../auth/invites.js';
import { SESSION_IDLE_MS } from '../auth/session.js';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { attachments, sessions, users } from '../db/schema.js';
import type { Req } from '../http/request.js';
import { instanceDoc } from '../settings/instance.js';
import { settingsDoc } from '../settings/store.js';

type Account = typeof users.$inferSelect;

export async function personView(app: AppContext, u: Account, callerId: string): Promise<Person> {
  const now = app.clock();
  const sessionRows = await app.db.rows(
    app.db
      .select({ at: sessions.token_hash })
      .from(sessions)
      .where(
        and(
          eq(sessions.user_id, u.id),
          gt(sessions.expires_ms, now),
          gt(sessions.last_seen_ms, now - SESSION_IDLE_MS),
        ),
      ),
  );
  const bytes =
    (
      await app.db.row(
        app.db
          .select({ n: sum(attachments.bytes) })
          .from(attachments)
          .where(eq(attachments.user_id, u.id)),
      )
    )?.n ?? 0;
  return {
    id: u.id,
    username: u.username,
    display_name: (await settingsDoc(app, u.id)).name,
    role: u.role,
    status: u.status,
    created_at: u.created_at,
    last_login_ms: u.last_login_ms,
    sessions: sessionRows.length,
    attachment_bytes: Number(bytes),
    quota_bytes: u.quota_bytes ?? (await instanceDoc(app)).default_quota_bytes,
    you: u.id === callerId,
  };
}

export const accountById = async (db: Exec, id: string): Promise<Account | undefined> =>
  await db.row(db.select().from(users).where(eq(users.id, id)));

export async function peopleList(req: Req, callerId: string): Promise<PeopleList> {
  const { app } = req;
  const rows = await app.db.rows(
    app.db.select().from(users).orderBy(asc(users.created_at), asc(users.id)),
  );
  return {
    items: await Promise.all(rows.map((u) => personView(app, u, callerId))),
    max_users: app.config.maxUsers,
    open_invites: (await openInvites(app.db, app.clock())).length,
  };
}
