// What is wrong with a session field, in the person's language: the same words for the local check of the write schema and for the
// server's findings (`VALIDATION_FAILED`, pointer `/body/session/<field>`). Other fields keep the schema's or the server's own text.
import { type MessageKey, t } from '../i18n/index.svelte.js';

const FIELD_TEXT = {
  'session/duration_min': 'professionalSession.duration.error',
  'session/fee': 'professionalSession.fee.error',
  'session/currency': 'professionalSession.currency.error',
} as const satisfies Record<string, MessageKey>;

/** The finding for a request key such as `session/fee`; undefined when there is no words of ours for it. */
export function sessionIssueText(key: string): string | undefined {
  const text = FIELD_TEXT[key as keyof typeof FIELD_TEXT];
  return text ? t(text) : undefined;
}
