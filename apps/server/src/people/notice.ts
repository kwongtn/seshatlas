// The notice that an administrator reset this account's passphrase (MU.2): shown with the session until the person dismisses it.
// It lives in the audit: the newest `account.reset` line is the notice, and a `account.reset_dismissed` line that names it ends it.
// (Not by comparing times: a test clock stands still and two lines can share a stamp.)
import { and, desc, eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/open.js';
import { auditEvents } from '../db/schema.js';
import { writeAudit } from './audit.js';

function pendingReset(db: Exec, userId: string): { id: string; created_at: string } | undefined {
  const last = await db.row(db
    .select({ id: auditEvents.id, created_at: auditEvents.created_at })
    .from(auditEvents)
    .where(and(eq(auditEvents.user_id, userId), eq(auditEvents.action, 'account.reset')))
    .orderBy(desc(auditEvents.created_at), desc(auditEvents.id))
    .limit(1));
  if (!last) return undefined;
  const seen = await db.row(db
    .select({ id: auditEvents.id })
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.user_id, userId),
        eq(auditEvents.action, 'account.reset_dismissed'),
        eq(auditEvents.target_id, last.id),
      ),
    )
    .limit(1));
  return seen ? undefined : last;
}

/** The notice for the session info, or undefined. */
export function resetNotice(db: Exec, userId: string): { at: string } | undefined {
  const p = pendingReset(db, userId);
  return p ? { at: p.created_at } : undefined;
}

/** Ends the notice (idempotent). */
export function dismissResetNotice(app: AppContext, userId: string): void {
  const p = pendingReset(app.db, userId);
  if (p)
    writeAudit(app.db, app, {
      userId,
      action: 'account.reset_dismissed',
      targetType: 'audit_event',
      targetId: p.id,
      details: {},
    });
}
