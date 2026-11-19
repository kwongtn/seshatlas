// Words for audit events. The server stores metadata only (tool name, result code, ids, counts); this
// turns it into a sentence and shows nothing else, so a field added later never reaches the screen unreviewed.
import type { AuditEventView } from '@seshatlas/core';
import { session } from '../api/client.svelte.js';
import { t } from '../i18n/index.svelte.js';
import { appNames } from './apps.svelte.js';
import { nameOr } from './text.js';

/** The actions the apps and the consent screen write; the filter offers these. */
export const AUDIT_ACTIONS = [
  'mcp.tool_call',
  'oauth.client_registered',
  'oauth.client_approved',
  'oauth.authorized',
  'oauth.denied',
  'oauth.token_issued',
  'oauth.token_revoked',
  'oauth.code_reuse',
  'oauth.refresh_reuse',
  'mcp.client_updated',
  'mcp.client_revoked',
  'mcp.client_deleted',
  'mcp.local_token_created',
  'interpretation.accepted',
  'interpretation.rejected',
  // MU: accounts, invitations and the M9 records (the notice a person sees after a reset, who did what to the account, reports).
  'account.created',
  'account.reset',
  'account.reset_issued',
  'account.role_changed',
  'account.quota_changed',
  'account.disabled',
  'account.enabled',
  'account.purged',
  'account.export',
  'invite.created',
  'invite.revoked',
  'invite.accepted',
  'consent_text.create',
  'report.create',
  'report.delete',
  'retention.due',
  'retention.failed',
] as const;

/** An app by id: its name, "a deleted app" once it is gone, an ellipsis while the list loads. */
export function appLabel(id: string | null): string {
  if (!id) return t('mcp.appName.unknown');
  const name = appNames.get(id);
  if (name === undefined) return '…';
  return name === null ? t('mcp.appName.deleted') : nameOr(name, t('mcp.appName.unknown'));
}

export function actorLabel(actor: string): string {
  if (actor === 'user') return t('mcp.audit.actorName.user');
  if (actor === 'system') return t('mcp.audit.actorName.system');
  const m = /^(?:mcp|oauth):(.+)$/.exec(actor);
  return m?.[1] ? appLabel(m[1]) : t('mcp.audit.actorName.other', { actor });
}

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

export interface AuditLine {
  sentence: string;
  /** Tool-call result code (`ok`, `FORBIDDEN`, ...), when there is one. */
  result: string | undefined;
  /** Further ids a call touched, beyond the first. */
  moreIds: number;
  /** `3 predictions` style notes, already in words. */
  notes: string[];
}

export function describe(e: AuditEventView): AuditLine {
  const d = e.details;
  const fields = strings(d.fields);
  const ids = strings(d.ids);
  const preds = typeof d.predictions === 'number' ? d.predictions : 0;
  // An action on an account is written to the audit of the account and of the administrator: whose sentence this is.
  const me = session.user?.id;
  const scope =
    d.by === 'operator'
      ? 'operator'
      : d.account !== undefined && d.account !== me
        ? 'other'
        : d.by === me
          ? 'you'
          : 'mine';
  const role = (v: unknown) => (str(v) ? t('mcp.audit.role', { role: str(v) ?? '' }) : '');
  const count = typeof d.count === 'number' ? d.count : 0;
  return {
    sentence: t('mcp.audit.sentence', {
      action: e.action,
      actor: actorLabel(e.actor),
      tool: str(d.tool) ?? '?',
      target: e.target_type === 'oauth_client' ? appLabel(e.target_id) : '',
      fields: fields.length
        ? t('mcp.audit.fields', {
            fields: fields.map((f) => t('mcp.audit.field', { field: f })).join(', '),
          })
        : '',
      edited: d.edited === true ? t('mcp.audit.edited') : '',
      scope,
      roleWord: role(d.role),
      fromWord: role(d.from),
      toWord: role(d.to),
      version: typeof d.version === 'number' ? d.version : '',
      due: count > 0 ? t('mcp.audit.due', { count }) : '',
    }),
    result: e.action === 'mcp.tool_call' ? str(d.result) : undefined,
    moreIds: ids.length > 1 ? ids.length - 1 : 0,
    notes: preds > 0 ? [t('mcp.audit.predictions', { count: preds })] : [],
  };
}
