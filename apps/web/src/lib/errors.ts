// Turning AppError (problem+json) into the user's language, and field findings into per-field text.
import { diagramPackReason, isAppError } from '@seshatlas/core';
import { type MessageKey, t } from './i18n/index.svelte.js';

const KNOWN = new Set<string>([
  'NETWORK_ERROR',
  'UNAUTHENTICATED',
  'CSRF_FAILED',
  'NOT_FOUND',
  'RATE_LIMITED',
  'PAYLOAD_TOO_LARGE',
  'VALIDATION_FAILED',
  'READING_INVALID',
  'REVISION_CONFLICT',
  'RESPONSE_INVALID',
  'SERVICE_UNAVAILABLE',
  // The connection was lost at the instant of COMMIT (ADR-0155): the change may be saved. Its sentence says to look first.
  'OUTCOME_UNKNOWN',
  'INTERNAL',
  'CONSENT_REQUIRED',
  'INTERPRETATION_IMMUTABLE',
  'UNSUPPORTED_MEDIA_TYPE',
  'REFERENCE_INVALID',
  'PLACEHOLDER_NAME_TAKEN',
  'TRANSFER_INVALID',
  'TRANSFER_BLOCKED',
  'IMPORT_BUSY',
  'READING_NOT_DELETED',
  'ENTITY_NOT_DELETED',
  'ENTITY_IN_USE',
  'PSEUDONYM_TAKEN',
  'PURGE_CONFIRMATION_MISMATCH',
  'PACK_INVALID',
  'PACK_CONFLICT',
  'PACK_ALREADY_INSTALLED',
  'SETUP_ALREADY_DONE',
  'SETUP_CODE_INVALID',
  'JOB_RUNNING',
  'BACKUP_FAILED',
  'SESSION_CURRENT',
  'OAUTH_REQUEST_CLOSED',
  'INTERPRETATION_NOT_PENDING',
  'PERMISSION_REQUEST_CLOSED',
  'MCP_LOCKED_BY_OPERATOR',
  'COMPUTE_DISABLED',
  'COMPUTE_TOO_LARGE',
  'COMPUTE_BUSY',
  'ADOPT_REPLACES_DOCUMENTED',
  // MU accounts (ADR-0116). The last six are thrown by the People screen, the invitation page and the app consent page.
  'ADMIN_ONLY',
  'LAST_ADMIN',
  'USERNAME_INVALID',
  'USERNAME_TAKEN',
  'INVITE_INVALID',
  'MAX_USERS_REACHED',
  'STEP_UP_REQUIRED',
  'APP_FOREIGN_USER',
  'QUOTA_EXCEEDED',
  'DISK_LOW',
  'EXPORT_TOO_LARGE',
  // Codes that fell to the generic text before.
  'NOT_IMPLEMENTED',
  'NOT_A_CLIENT',
  'METHOD_NOT_ALLOWED',
  'BAD_REQUEST',
  'SETUP_REQUIRED',
  // Diagram packs (CP phase 3, ADR-0134).
  'DIAGRAM_PACK_UNKNOWN',
  'DIAGRAM_ACK_REQUIRED',
]);

export function errorCode(e: unknown): string | undefined {
  return isAppError(e) ? e.code : undefined;
}

/** A sentence for the person, never a stack trace. */
export function errorMessage(e: unknown): string {
  if (isAppError(e) && KNOWN.has(e.code)) {
    // A picture a pack cannot draw says why, in one sentence for each of the four reasons.
    const why = diagramPackReason(e);
    return t(`error.${e.code}${why ? `.${why}` : ''}` as MessageKey);
  }
  return t('error.generic');
}

/**
 * Field findings keyed by pointer without the request part: `/body/placements/2/card_ref` becomes
 * `placements/2/card_ref`. The server's `detail` is English; the form shows it under the field.
 */
export function fieldErrors(e: unknown): Map<string, string> {
  const out = new Map<string, string>();
  if (!isAppError(e)) return out;
  for (const d of e.errors) {
    if (!d.pointer) continue;
    const key = d.pointer.replace(/^\/(body|query|params)\//, '');
    if (!out.has(key)) out.set(key, d.detail);
  }
  return out;
}
