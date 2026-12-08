// Audit lines about an account (MU.2). Details hold ids and codes only: never a name, a username or a token. An action of an
// administrator on a member is written twice, to the audit of each of them, so the member can see who did what to the account.
import { newId } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/open.js';
import { auditEvents } from '../db/schema.js';
import { userNow } from '../time.js';

type Details = Record<string, string | number | boolean | null>;

export /*@m11*/async function writeAudit(
  db: Exec,
  app: AppContext,
  e: {
    userId: string;
    action: string;
    targetType?: string;
    targetId: string;
    details: Details;
  },
): Promise<void> {
  await db.exec(db.insert(auditEvents)
    .values({
      id: newId(),
      user_id: e.userId,
      actor: 'user',
      action: e.action,
      target_type: e.targetType ?? 'user',
      target_id: e.targetId,
      details: e.details,
      created_at: await userNow(app, e.userId),
    }));
}

/** An administrator's action on an account: one line in the member's audit and one in the administrator's own. */
export /*@m11*/async function auditAdminAction(
  db: Exec,
  app: AppContext,
  e: { adminId: string; accountId: string; action: string; details?: Details },
): Promise<void> {
  const details = { by: e.adminId, account: e.accountId, ...e.details };
  for (const userId of new Set([e.accountId, e.adminId]))
    await writeAudit(db, app, { userId, action: e.action, targetId: e.accountId, details });
}
