// What leaves through MCP is on the record (P7, SPEC §10.5, §11.1): content-bearing responses write an
// ExportRecord (destination `mcp:<client_id>`), every call writes an AuditEvent (actor
// `mcp:<client_id>`). Neither holds content: ids, the tool name, the profile, a hash and a byte count.
import {
  type BundleVariant,
  type JsonObject,
  newId,
  type PromptRef,
  type RedactionProfile,
} from '@seshatlas/core';
import { sha256Hex } from '../auth/crypto.js';
import { exportRecords } from '../db/schema.js';
import { recordAudit } from '../oauth/audit.js';
import { userNow } from '../time.js';
import type { Ctx } from './ctx.js';

export interface Disclosure {
  reading_id: string | null;
  reading_revision?: number | null;
  entity_ids: string[];
  /** A bundle's variant; any other tool response is recorded as `minimal` with no `prompt_ref`. */
  variant?: BundleVariant;
  profile: RedactionProfile;
  /** The bundle's own hash; otherwise the SHA-256 of the exact response text. */
  bundle_hash?: string;
  prompt_ref?: PromptRef | null;
}

export interface Outcome {
  /** Exactly what the model receives. */
  text: string;
  target: { type: string; ids: string[] };
  disclosed?: Disclosure;
  details?: JsonObject;
}

const bytesOf = (s: string) => Buffer.byteLength(s, 'utf8');

/** Writes the ExportRecord of a disclosure; returns its id. */
export /*@m11*/async function recordDisclosure(ctx: Ctx, d: Disclosure, text: string): Promise<string> {
  const id = newId();
  await ctx.app.db.exec(ctx.app.db
    .insert(exportRecords)
    .values({
      id,
      user_id: ctx.userId,
      reading_id: d.reading_id,
      reading_revision: d.reading_revision ?? null,
      entity_ids: d.entity_ids,
      variant: d.variant ?? 'minimal',
      redaction_profile: d.profile,
      destination: `mcp:${ctx.p.clientId}`,
      bundle_hash: d.bundle_hash ?? `sha256:${sha256Hex(text)}`,
      bytes: bytesOf(text),
      prompt_ref: d.prompt_ref ?? null,
      created_at: await userNow(ctx.app, ctx.userId),
    }));
  return id;
}

export interface CallRecord {
  tool: string;
  result:
    | 'ok'
    | 'NOT_FOUND'
    | 'CONSENT_REQUIRED'
    | 'INVALID_ARGUMENT'
    | 'UNAVAILABLE'
    | 'FORBIDDEN'
    | 'INTERNAL';
  target?: { type: string; ids: string[] };
  exportRecordId?: string | null;
  extra?: JsonObject;
}

export /*@m11*/async function recordCall(ctx: Ctx, c: CallRecord): Promise<void> {
  const ids = (c.target?.ids ?? []).slice(0, 50);
  await recordAudit(ctx.app, ctx.app.db, {
    userId: ctx.userId,
    actor: `mcp:${ctx.p.clientId}`,
    action: 'mcp.tool_call',
    targetType: c.target?.type ?? 'server',
    targetId: ids[0] ?? null,
    details: {
      tool: c.tool,
      result: c.result,
      ...(ids.length > 1 ? { ids } : {}),
      ...(c.exportRecordId ? { export_record_id: c.exportRecordId } : {}),
      ...(c.extra ?? {}),
    },
  });
}
