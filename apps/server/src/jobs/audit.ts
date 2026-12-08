// One small writer for the audit log entries of the operations code (backups, jobs, sessions). Details
// never hold names, text or addresses: counts, sizes, file names and error codes only.
import { newId } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import { auditEvents } from '../db/schema.js';
import { userNow } from '../time.js';

export /*@m11*/async function audit(
  app: AppContext,
  e: {
    userId: string | null;
    actor: 'user' | 'system';
    action: string;
    target_type: string;
    target_id?: string | null;
    details: Record<string, string | number | boolean | null>;
  },
): Promise<void> {
  await app.db.exec(app.db
    .insert(auditEvents)
    .values({
      id: newId(),
      user_id: e.userId,
      actor: e.actor,
      action: e.action,
      target_type: e.target_type,
      target_id: e.target_id ?? null,
      details: e.details,
      created_at: await userNow(app, e.userId),
    }));
}
