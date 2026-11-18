// The server's refusals when a report is made, as plain sentences in the interface language. A code with no sentence of its own falls back
// to the shared one (`errorMessage`). The server's English `detail` is never shown.
import { isAppError } from '@seshatlas/core';
import { errorMessage } from '../../errors.js';
import { type MessageKey, t } from '../../i18n/index.svelte.js';

const BY_CODE: Record<string, MessageKey> = {
  REPORT_NOTHING_SELECTED: 'professionalReport.error.nothingSelected',
  INTERPRETATION_NOT_ACCEPTED: 'professionalReport.error.notAccepted',
  REPORT_NOT_SESSION: 'professionalReport.error.notSession',
  SESSION_CLIENT_REQUIRED: 'professionalReport.error.clientRequired',
};

export function reportErrorMessage(e: unknown): string {
  if (isAppError(e)) {
    const key = BY_CODE[e.code];
    if (key) return t(key);
    // A disclaimer removed in Settings after this page was opened: a finding of the validation error, not a code of its own.
    if (e.code === 'VALIDATION_FAILED' && e.errors.some((f) => f.code === 'DISCLAIMER_UNKNOWN'))
      return t('professionalReport.error.disclaimerUnknown');
  }
  return errorMessage(e);
}
