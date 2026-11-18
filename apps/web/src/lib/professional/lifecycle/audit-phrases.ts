// The fixed phrases of the per-client audit timeline (docs/handoffs/m9-B3-status.md, "Exact shapes"). The server sends a `summary` KEY and
// an actor tag, never user text; this table turns each into a sentence in the interface language. A key the app does not know yet shows a
// generic line, so a newer server never puts raw text on screen.
import { type MessageKey, t } from '../../i18n/index.svelte.js';

const PHRASE: Record<string, MessageKey> = {
  'export.bundle': 'professionalReport.audit.export.bundle',
  'export.chart': 'professionalReport.audit.export.chart',
  'mcp.read': 'professionalReport.audit.mcp.read',
  'consent.granted': 'professionalReport.audit.consent.granted',
  'consent.refused': 'professionalReport.audit.consent.refused',
  'report.created': 'professionalReport.audit.report.created',
  'report.deleted': 'professionalReport.audit.report.deleted',
  'subject_export.created': 'professionalReport.audit.subject_export.created',
  'retention.due': 'professionalReport.audit.retention.due',
};

export const auditPhrase = (summary: string): string =>
  t(PHRASE[summary] ?? 'professionalReport.audit.other');

/** `user`, `system`, or `mcp:<client id>` (the id is never shown). */
export function auditActor(actor: string): string {
  if (actor === 'user') return t('professionalReport.audit.actor.user');
  if (actor === 'system') return t('professionalReport.audit.actor.system');
  if (actor.startsWith('mcp:')) return t('professionalReport.audit.actor.mcp');
  return t('professionalReport.audit.actor.other');
}
