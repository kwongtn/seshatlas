// "In exports" (ADR-0024): how a person who is not a client appears in text that leaves. It is stored
// as the `redaction_min` of the entity's consent record, so the effective profile stays
// max(destination default, the export's own choice, every entity's minimum) and the history is kept.
import type { EntityConsent, RedactionProfile } from '@seshatlas/core';
import { call } from '../api/client.svelte.js';

/** What an entity currently asks for; nothing recorded means the real name. */
export const exportsFloor = (e: { consent: EntityConsent | null }): RedactionProfile =>
  e.consent?.redaction_min ?? 'none';

export const EXPORT_CHOICES = ['none', 'pseudonymize', 'strip'] as const;

/** Records the choice as a new consent record that keeps the person's answer on `llm_export`. */
export function recordExportsChoice(
  id: string,
  current: { consent: EntityConsent | null },
  choice: RedactionProfile,
) {
  return call('POST /api/entities/:id/consent', {
    params: { id },
    body: { llm_export: current.consent?.llm_export ?? true, redaction_min: choice },
  });
}
