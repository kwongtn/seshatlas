// AuditEvent writer for OAuth and MCP actions (SPEC §5.13). Details hold metadata only: never reading
// text, names, tokens, codes or secrets.
import { type JsonObject, newId } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { auditEvents } from '../db/schema.js';
import { userNow } from '../time.js';

export interface AuditInput {
  userId: string | null;
  actor: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: JsonObject;
}

export /*@m11*/async function recordAudit(app: AppContext, db: Exec, e: AuditInput): Promise<string> {
  const id = newId();
  await db.exec(db.insert(auditEvents)
    .values({
      id,
      user_id: e.userId,
      actor: e.actor,
      action: e.action,
      target_type: e.targetType,
      target_id: e.targetId ?? null,
      details: e.details ?? {},
      created_at: await userNow(app, e.userId),
    }));
  return id;
}
