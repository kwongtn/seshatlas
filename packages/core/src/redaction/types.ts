// Inputs and results of the redaction layer (SPEC §5.9, §10.5). Entities arrive in M3; this is the
// minimal shape redaction and bundles read, and the domain `Entity` record satisfies it.
import type { RedactionProfile } from '../domain/export.js';

export type RedactableEntityType =
  | 'person'
  | 'property'
  | 'project'
  | 'pet'
  | 'event'
  | 'organization'
  | 'other';

export interface RedactableStory {
  id?: string | undefined;
  /** `YYYY-MM-DD`. */
  date: string;
  text: string;
  tags?: readonly string[] | undefined;
}

export interface RedactableBirth {
  /** RFC 3339 as the person wrote it; the written offset's wall clock is what is shown. */
  datetime: string;
  tz: string;
  location?:
    | { name?: string | undefined; lat?: number | undefined; lon?: number | undefined }
    | undefined;
  time_known: 'exact' | 'approximate' | 'date_only' | 'unknown';
  calendar?: 'solar' | 'lunar' | undefined;
}

export interface RedactableEntity {
  id: string;
  type: RedactableEntityType;
  name: string;
  aliases?: readonly string[] | undefined;
  /** MM.3c.1: how the person writes the name for numerology and gematria; name terms for redaction, never in a bundle or an MCP read. */
  spellings?: { latin?: string | undefined; hebrew?: string | undefined } | null | undefined;
  /** To the owner ("colleague", "my condo"); the role word under `strip`. */
  relationship?: string | null | undefined;
  /** Stable alias ("Person A"); a fallback is derived from the id when absent. */
  pseudonym?: string | undefined;
  is_client?: boolean | undefined;
  consent?: { llm_export: boolean; redaction_min?: RedactionProfile | undefined } | undefined;
  summary?: string | undefined;
  stories?: readonly RedactableStory[] | undefined;
  birth?: RedactableBirth | null | undefined;
}

/** SPEC §10.5 options of `pseudonymize` (and, where they apply, `strip`). Defaults: all off. */
export interface RedactionOptions {
  keep_birth_data?: boolean | undefined;
  keep_locations?: boolean | undefined;
  /** `month`: reading, story and history dates are shown as `YYYY-MM`. */
  coarsen_dates?: 'month' | null | undefined;
}

/** A consent gate refusal: some entity in the bundle may not leave the system. Not an exception. */
export interface ConsentRefusal {
  ok: false;
  code: 'CONSENT_REQUIRED';
  /** Entities whose consent blocks the export, sorted. */
  entity_ids: string[];
  message: string;
}

export type ProfileResolution = { ok: true; profile: RedactionProfile } | ConsentRefusal;

/** Birth data after redaction; `null` fields were removed. */
export interface RedactedBirth {
  /** `YYYY-MM-DD`, or `YYYY-MM` when coarsened. */
  date: string;
  /** `HH:mm` when the time is known and kept. */
  time: string | null;
  time_known: RedactableBirth['time_known'] | null;
  calendar: 'solar' | 'lunar' | null;
  tz: string | null;
  place: string | null;
}
