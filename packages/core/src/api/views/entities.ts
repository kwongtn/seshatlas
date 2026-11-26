// Entity responses (SPEC §5.9, §9, §10.5, M3). Every surface reads entities with `deleted_at IS NULL`
// except the entity's own page (trashed entities open by id so they can be restored or purged).
import { z } from 'zod';
import { Timestamp } from '../../domain/common.js';
import {
  EntityBirth,
  EntityConsent,
  EntityProperty,
  EntityType,
  Gender,
  PrivacyClass,
  Spellings,
} from '../../domain/entity.js';
import { ExportRecord, RedactionProfile } from '../../domain/export.js';
import { ClientView, ConsentChannel } from '../../domain/professional.js';
import { ContextSnapshot } from '../../domain/records.js';
import { count, flag, many } from '../../domain/wire.js';
import { Id } from '../../ids.js';
import { ChartState } from './context.js';
import { page, pageQueryShape, ReadingSummary } from './readings.js';

/**
 * `not_required`: not a client and no consent recorded (exports follow the destination profile);
 * `granted` / `refused`: the recorded `llm_export`; `missing`: a client without recorded consent,
 * so no bundle may include them (SPEC §9).
 */
export const ConsentStatus = z.enum(['not_required', 'granted', 'refused', 'missing']);
export type ConsentStatus = z.infer<typeof ConsentStatus>;

export const LunarDateView = z.object({
  year: z.int(),
  month: z.int().min(1).max(12),
  day: z.int().min(1).max(30),
  leap_month: z.boolean(),
});

export const EntityLinkView = z.object({
  entity_id: Id,
  relation: z.string(),
  note: z.string().nullable(),
});

export const EntityView = z.object({
  id: Id,
  type: EntityType,
  name: z.string(),
  aliases: z.array(z.string()),
  relationship: z.string().nullable(),
  summary: z.string(),
  pseudonym: z.string(),
  privacy_class: PrivacyClass,
  is_client: z.boolean(),
  /** The current consent; null until one is recorded. */
  consent: EntityConsent.nullable(),
  gender: Gender.nullable(),
  /** MM.3c.1: how the person writes the name for numerology and gematria (SPEC 5.9); null when none. Optional only so older fixtures still compile; the server always sends it. */
  spellings: Spellings.nullable().optional(),
  /** Solar instant (`calendar` says how it was entered). */
  birth: EntityBirth.nullable(),
  /** The 农历 date of `birth` (entered, or computed from the solar date); both calendars are stored. */
  birth_lunar: LunarDateView.nullable(),
  /** Facts of a `property` entity (SPEC 5.9); null when none. Optional only so older fixtures still compile; the server always sends it. */
  property: EntityProperty.nullable().optional(),
  /** Outgoing links, in the order saved. */
  links: z.array(EntityLinkView),
  /**
   * M9: the client fields, decrypted for the owner; null for an entity without any. Always sent with every key of
   * `ClientView` (the server builds a `ClientView`). Typed `partial` only so the web's create-body spread into an
   * `EntityView` fixture (apps/web `EntityForm.svelte.test.ts`) still compiles: tighten to `ClientView` once W1 touches that test.
   */
  client: ClientView.partial().nullable().optional(),
  created_at: Timestamp,
  updated_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});
export type EntityView = z.infer<typeof EntityView>;

/** `@` autocomplete: just enough to insert `@Name` and add the id to `mentions`. */
export const EntitySuggestion = z.object({
  id: Id,
  type: EntityType,
  name: z.string(),
  aliases: z.array(z.string()),
});
export type EntitySuggestion = z.infer<typeof EntitySuggestion>;

export const EntitySuggestQuery = z.strictObject({
  /** Prefix or substring of a name or alias; empty lists the most recently updated. */
  q: z.string().trim().max(100).optional(),
  limit: count(1, 20).default(8),
});

export const EntitySummary = z.object({
  id: Id,
  type: EntityType,
  name: z.string(),
  aliases: z.array(z.string()),
  relationship: z.string().nullable(),
  pseudonym: z.string(),
  is_client: z.boolean(),
  consent_status: ConsentStatus,
  story_count: z.int().min(0),
  /** Live readings where it is querent, reader or mentioned. */
  reading_count: z.int().min(0),
  created_at: Timestamp,
  updated_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});
export type EntitySummary = z.infer<typeof EntitySummary>;
export const EntityPage = page(EntitySummary);

export const EntityListQuery = z.strictObject({
  /** Full text over name, aliases, summary and stories (live stories only). */
  q: z.string().trim().min(1).max(200).optional(),
  type: many(EntityType, 7).optional(),
  is_client: flag().optional(),
  /** `only` lists the trash (restore and purge). */
  deleted: z.enum(['exclude', 'only']).default('exclude'),
  ...pageQueryShape,
});

export const EntityStoryView = z.object({
  id: Id,
  entity_id: Id,
  date: z.iso.date(),
  text: z.string(),
  tags: z.array(z.string()),
  created_at: Timestamp,
  updated_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});
export type EntityStoryView = z.infer<typeof EntityStoryView>;

export const ConsentRecordView = z.object({
  id: Id,
  llm_export: z.boolean(),
  redaction_min: RedactionProfile.nullable(),
  recorded_at: Timestamp,
  note: z.string().nullable(),
  /** M9: the consent text version and hash the consent was given against, and how. Null for a consent recorded without them. */
  text_version: z.int().min(1).nullable().optional(),
  text_hash: z.string().nullable().optional(),
  channel: ConsentChannel.nullable().optional(),
  created_at: Timestamp,
});

/** What the consent gate makes of the entity right now, and every consent recorded (newest first). */
export const EntityConsentState = z.object({
  status: ConsentStatus,
  /** False: any bundle that includes the entity is refused with CONSENT_REQUIRED. */
  export_allowed: z.boolean(),
  /** The least redaction any bundle including the entity gets. */
  redaction_min: RedactionProfile,
  history: z.array(ConsentRecordView),
  /** M9: the newest consent text version (null while none is written). Always sent; optional so older fixtures parse. */
  current_text_version: z.int().min(1).nullable().optional(),
  /** M9: the current consent cites an older text version than `current_text_version` (D8: it still counts). */
  text_changed: z.boolean().optional(),
});
export type EntityConsentState = z.infer<typeof EntityConsentState>;

export const EntityReadingRole = z.enum(['querent', 'reader', 'mentioned']);
export const EntityReading = z.object({
  ...ReadingSummary.shape,
  entity_roles: z.array(EntityReadingRole),
});

export const RelatedEntity = z.object({
  entity: EntitySuggestion,
  relation: z.string(),
  note: z.string().nullable(),
  /** `outgoing`: this entity's link; `incoming`: another entity links here. */
  direction: z.enum(['outgoing', 'incoming']),
});

/** A per-entity export (zip) the person downloaded (AuditEvent `entity.export`, or `entity.transfer_export`: `kind: 'transfer'`). */
export const EntityExportEvent = z.object({
  id: Id,
  created_at: Timestamp,
  readings: z.int().min(0),
  attachments: z.int().min(0),
  bytes: z.int().min(0),
  /** Absent for the subject-access export; `transfer` for an export for another instance (ADR-0117). */
  kind: z.literal('transfer').optional(),
});

/** `GET /api/entities/:id`; `cursor`/`limit` page through its readings. */
export const EntityDetailQuery = z.strictObject(pageQueryShape);

export const EntityDetail = z.object({
  entity: EntityView,
  consent: EntityConsentState,
  /** Live stories, newest date first. */
  stories: z.array(EntityStoryView),
  /** Live readings where it is querent, reader or mentioned, newest first. */
  readings: page(EntityReading),
  reading_count: z.int().min(0),
  /** Live linked entities, both directions. */
  related: z.array(RelatedEntity),
  /**
   * lunar and moon snapshots of `birth`, then `ziwei`, `bazi` and `western-astrology` (read as of today in the owner's
   * zone) for the providers that can be computed (SPEC §9, §12.4-12.6, ADR-0047).
   */
  derived_charts: z.array(ContextSnapshot),
  /** One state per chart provider: computed, or the typed reason it is not (birth time unknown, gender missing, ...). */
  chart_states: z.array(ChartState),
  /** SPEC §10.5: what has left the system about this entity. */
  left_system: z.object({
    /** Bundles (clipboard, file) whose ExportRecord lists the entity, newest first. */
    exports: z.array(ExportRecord),
    entity_exports: z.array(EntityExportEvent),
  }),
});
export type EntityDetail = z.infer<typeof EntityDetail>;

/**
 * What replaces the person where they are the querent or reader (ADR-0024). `placeholder`: the first 8
 * hex characters of a SHA-256 over the entity id and a per-install secret, so one person stays one
 * participant across readings (pseudonymisation). `anonymous`: the label "anonymous", unlinkable.
 */
export const PurgeReplacement = z.enum(['placeholder', 'anonymous']);
export type PurgeReplacement = z.infer<typeof PurgeReplacement>;

/** Optional rewrite of the person's own text; both rewrite history and cannot be undone. */
export const PurgeScrub = z.strictObject({
  /** `@Name` and `@Alias` become `@<replacement>`. */
  mentions: z.boolean(),
  /** Plain occurrences of the name and aliases too (Latin: whole words, any case; CJK: substrings). */
  plain_names: z.boolean(),
});
export type PurgeScrub = z.infer<typeof PurgeScrub>;

/** Typed confirmation: `shortId(entity.id)`. Both choices are required: nothing is decided by default. */
export const EntityPurgeBody = z.strictObject({
  confirm: z.string().max(100),
  replace_with: PurgeReplacement,
  scrub: PurgeScrub,
});
export type EntityPurgeBody = z.infer<typeof EntityPurgeBody>;

/** `POST /api/entities/:id/purge-preview`: the same counts the purge would produce; nothing is written. */
export const EntityPurgePreviewBody = z.strictObject({ scrub: PurgeScrub });

const PurgeChanges = z.object({
  /** Readings whose querent, reader, mention list or text changes. */
  readings: z.int().min(0),
  /** Readings where the entity is the querent / the reader (they get the replacement). */
  as_querent: z.int().min(0),
  as_reader: z.int().min(0),
  /** Readings whose `mentions` list drops it. */
  mentioned_in: z.int().min(0),
  revisions: z.int().min(0),
  interpretations: z.int().min(0),
  predictions: z.int().min(0),
  followups: z.int().min(0),
  /** Other entities whose summary, relationship, stories, link notes or client intake text change. */
  other_entities: z.int().min(0),
  /** Stories of other entities that change. */
  stories: z.int().min(0),
  /** Attachment captions of readings and interpretations. */
  captions: z.int().min(0),
  /** Terms left alone because another entry uses the same name or alias. */
  skipped_terms: z.int().min(0),
  /** M9: frozen reports of other clients whose text changes. Absent when none: read it as 0. */
  reports: z.int().min(0).optional(),
});

/** What goes with the entity itself. */
const PurgeRemoved = z.object({
  stories: z.int().min(0),
  links: z.int().min(0),
  consent_records: z.int().min(0),
  snapshots: z.int().min(0),
  attachments: z.int().min(0),
  /** MRE cases kept but no longer linked to the person (live and trashed). Absent from older servers: read it as 0. */
  cases_detached: z.int().min(0).optional(),
  /** M9: reports of the client, deleted with it. Absent from older servers: read it as 0. */
  reports: z.int().min(0).optional(),
});

export const EntityPurgePreview = z.object({
  id: Id,
  /** The 8 hex characters `placeholder` would use. */
  placeholder: z.string(),
  changes: PurgeChanges,
  removed: PurgeRemoved,
});
export type EntityPurgePreview = z.infer<typeof EntityPurgePreview>;

export const EntityPurgeResult = z.object({
  id: Id,
  replaced_with: z.string(),
  purged: z.object({
    stories: z.int().min(0),
    links: z.int().min(0),
    consent_records: z.int().min(0),
    snapshots: z.int().min(0),
    /** Readings whose `mentions` no longer list it (same as `changes.mentioned_in`). */
    readings_unlinked: z.int().min(0),
    attachments: z.int().min(0),
    /** M9: reports of the client that went with it. Absent from older servers: read it as 0. */
    reports: z.int().min(0).optional(),
  }),
  changed: PurgeChanges,
});
export type EntityPurgeResult = z.infer<typeof EntityPurgeResult>;

export const DerivedCharts = z.object({
  derived_charts: z.array(ContextSnapshot),
  chart_states: z.array(ChartState),
});
