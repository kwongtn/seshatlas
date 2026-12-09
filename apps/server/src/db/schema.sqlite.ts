// SQLite schema (SPEC §14.2) for M1 to M3. Column names are the wire names (ADR-0001). Timestamps are
// RFC 3339 strings with the offset as written; `*_ms` columns hold epoch milliseconds for ordering.
// Every user record keeps `user_id` (single user in v1) and soft-deletable ones `deleted_at`.
// The FTS5 tables live in hand-written migrations (drizzle/0001_fts.sql, 0003_entities_fts.sql), since
// Drizzle has no virtual tables.
import type {
  AnswersMap,
  Author,
  CasePacks,
  CaseRevisionSnapshot,
  CaseSelection,
  CaseSettings,
  CaseSummaryCache,
  ChartRef,
  ClientStored,
  ConsentChannel,
  ContextSnapshot,
  EntityBirth,
  EntityConsent,
  EntityProperty,
  Horizon,
  JsonObject,
  LoadedPack,
  Location,
  LunarDate,
  PackManifest,
  PersonalOverlayInput,
  PersonalPrompts,
  PromptRef,
  Querent,
  Reader,
  ReadingCore,
  ReportContent,
  SessionFields,
  SettingsInput,
  Spellings,
  Trailer,
} from '@seshatlas/core';
import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const bool = (name: string) => integer(name, { mode: 'boolean' });
const CONSENT_CHANNELS = [
  'in_person',
  'online',
  'email',
  'paper',
  'other',
] as const satisfies readonly ConsentChannel[];
const json = <T>(name: string) => text(name, { mode: 'json' }).$type<T>();

export const ROLES = ['admin', 'member'] as const;
export const ACCOUNT_STATUSES = ['active', 'disabled'] as const;

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    /** Argon2id PHC string; null after a mirror import until setup sets a passphrase. */
    passphrase_hash: text('passphrase_hash'),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    /** MU.1 (ADR-0116): the login name as written, lower case `a-z0-9._-`, 3-32. Null only until the boot step fills it. */
    username: text('username'),
    /** The folded form (`foldUsername`), unique: uniqueness is enforced in TypeScript-folded form, never with COLLATE. */
    username_key: text('username_key'),
    /** Read from the database on every request, never from the cookie. */
    role: text('role', { enum: ROLES }).notNull().default('member'),
    status: text('status', { enum: ACCOUNT_STATUSES }).notNull().default('active'),
    last_login_ms: integer('last_login_ms'),
    /** Attachment bytes this account may hold; null = the instance default (MU.5). */
    quota_bytes: integer('quota_bytes'),
  },
  (t) => [uniqueIndex('users_username_key').on(t.username_key)],
);

export const INSTANCE_ID = 'instance';

/** The instance's own settings (MU.1, ADR-0116): one row, id `instance`. The row may be absent: readers fall back to the defaults. */
export const instanceSettings = sqliteTable('instance_settings', {
  id: text('id').primaryKey(),
  backup_enabled: bool('backup_enabled').notNull().default(true),
  backup_time: text('backup_time').notNull().default('03:30'),
  backup_keep: integer('backup_keep').notNull().default(7),
  default_tz: text('default_tz').notNull(),
  default_locale: text('default_locale', { enum: ['en', 'zh-CN', 'zh-TW'] })
    .notNull()
    .default('en'),
  /** Null = no default quota (MU.5). */
  default_quota_bytes: integer('default_quota_bytes'),
  /** Null = follow the operator's `SESHATLAS_MCP_ENABLED` (MU.3). */
  mcp_available: bool('mcp_available'),
  updated_at: text('updated_at').notNull(),
});

/** Invitations (MU.2 writes them): only the SHA-256 of the token is stored. */
export const invites = sqliteTable(
  'invites',
  {
    id: text('id').primaryKey(),
    token_hash: text('token_hash').notNull().unique(),
    role: text('role', { enum: ROLES }).notNull(),
    created_by: text('created_by')
      .notNull()
      .references(() => users.id),
    created_at: text('created_at').notNull(),
    expires_ms: integer('expires_ms').notNull(),
    used_at: text('used_at'),
    used_by: text('used_by'),
    revoked_at: text('revoked_at'),
  },
  (t) => [index('invites_created_by').on(t.created_by)],
);

/** The OIDC seam (ADR-0116): created empty, nothing reads or writes it yet. */
export const identities = sqliteTable(
  'identities',
  {
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    subject: text('subject').notNull(),
  },
  (t) => [uniqueIndex('identities_provider_subject').on(t.provider, t.subject)],
);

export const settings = sqliteTable('settings', {
  user_id: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  data: json<SettingsInput>('data').notNull(),
  /**
   * This account's own MCP switch (ADR-0029, MU.4). A column of its own, not a key of `data`: `PUT /api/settings` replaces
   * the whole document, and a stale tab saving its profile must not flip a security switch. Written only by
   * `PUT /api/me/mcp` (and, on a one-account instance, `PUT /api/mcp/enabled`). Off by default; it counts while the
   * instance switch is on, and the operator's `SESHATLAS_MCP_ENABLED` overrides both.
   */
  mcp_enabled: bool('mcp_enabled').notNull().default(false),
  /**
   * Random id of the ICS feed; null while the feed is off. The token is HMAC(secret, id) and is never
   * stored, so a copy of the database alone cannot read the feed (ADR-0007).
   */
  ics_feed_id: text('ics_feed_id'),
  updated_at: text('updated_at').notNull(),
});

export const sessions = sqliteTable(
  'sessions',
  {
    /** SHA-256 hex of the cookie token; the token itself is never stored. */
    token_hash: text('token_hash').primaryKey(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    created_ms: integer('created_ms').notNull(),
    last_seen_ms: integer('last_seen_ms').notNull(),
    expires_ms: integer('expires_ms').notNull(),
    user_agent: text('user_agent'),
    /** The network the session started from, coarsened (IPv4 /24, IPv6 /48); never a full address. */
    ip_coarse: text('ip_coarse'),
  },
  (t) => [index('sessions_user').on(t.user_id)],
);

export const packs = sqliteTable(
  'packs',
  {
    pack_id: text('pack_id').notNull(),
    version: text('version').notNull(),
    kind: text('kind', {
      enum: ['deck', 'overlay', 'spread', 'method', 'prompts', 'guide'],
    }).notNull(),
    source: text('source', { enum: ['builtin', 'import', 'user'] }).notNull(),
    installed_at: text('installed_at').notNull(),
    enabled: bool('enabled').notNull().default(true),
    checksum: text('checksum').notNull(),
    manifest: json<PackManifest>('manifest').notNull(),
    /** The engine's LoadedPack (manifest, meanings, image paths); derived from the files on disk. */
    loaded: json<LoadedPack>('loaded').notNull(),
    /** Install directory relative to the data dir: `packs/<kind>/<id>@<version>`. */
    dir: text('dir').notNull(),
  },
  (t) => [primaryKey({ columns: [t.pack_id, t.version] }), index('packs_kind').on(t.kind)],
);

export const packOverlays = sqliteTable(
  'pack_overlays',
  {
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deck_id: text('deck_id').notNull(),
    doc: json<PersonalOverlayInput>('doc').notNull(),
    updated_at: text('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.deck_id] })],
);

/**
 * The personal annotation layer (ADR-0043): own wording (`name`), a note and a review flag on any piece of pack content.
 * One live row per (user, kind, pack, ref, locale); a null locale means every language. Soft delete.
 */
export const userAnnotations = sqliteTable(
  'user_annotations',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    pack_id: text('pack_id').notNull(),
    ref: text('ref').notNull(),
    locale: text('locale'),
    name: text('name'),
    note: text('note'),
    review: text('review').notNull().default('none'),
    review_note: text('review_note'),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [
    uniqueIndex('user_annotations_target').on(t.user_id, t.kind, t.pack_id, t.ref, t.locale),
    // NULLs are distinct in a unique index, so "every language" gets its own.
    uniqueIndex('user_annotations_any_locale')
      .on(t.user_id, t.kind, t.pack_id, t.ref)
      .where(sql`${t.locale} IS NULL`),
    index('user_annotations_pack').on(t.user_id, t.pack_id),
  ],
);

/** The personal prompt pack `user-prompts` (ADR-0041): the person's blocks and template versions, one document per user. */
export const userPrompts = sqliteTable('user_prompts', {
  user_id: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  doc: json<PersonalPrompts>('doc').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const readings = sqliteTable(
  'readings',
  {
    /** Stable integer key for the FTS index (VACUUM keeps INTEGER PRIMARY KEY values). */
    seq: integer('seq').primaryKey({ autoIncrement: true }),
    id: text('id').notNull().unique(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id),
    kind: text('kind', { enum: ['reading', 'daily_draw', 'session'] }).notNull(),
    status: text('status', { enum: ['complete', 'incomplete'] }).notNull(),
    method: text('method').notNull(),
    occurred_at: text('occurred_at').notNull(),
    occurred_ms: integer('occurred_ms').notNull(),
    tz: text('tz').notNull(),
    location: json<Location>('location'),
    querent: json<Querent>('querent').notNull(),
    /** `self`, `anonymous` or the entity id, for filtering. */
    querent_key: text('querent_key').notNull(),
    reader: json<Reader>('reader').notNull(),
    question: text('question').notNull(),
    question_category: text('question_category'),
    context_notes: text('context_notes').notNull(),
    deck_ref: text('deck_ref'),
    deck_id: text('deck_id'),
    spread_ref: text('spread_ref'),
    spread_id: text('spread_id'),
    cast: json<JsonObject>('cast'),
    /** `id@version` of the method pack that displayed the cast at save (ADR-0045). */
    method_pack: text('method_pack'),
    mentions: json<string[]>('mentions').notNull(),
    privacy: text('privacy', { enum: ['private', 'client', 'shareable'] }).notNull(),
    /** M9: the fields of a session (`kind = 'session'`); null for every other kind. */
    session: json<SessionFields>('session'),
    revision: integer('revision').notNull(),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [
    index('readings_timeline').on(t.user_id, t.occurred_ms, t.id),
    index('readings_deck').on(t.deck_id),
    index('readings_spread').on(t.spread_id),
    index('readings_deleted').on(t.deleted_at),
  ],
);

export const placements = sqliteTable(
  'placements',
  {
    id: text('id').primaryKey(),
    reading_id: text('reading_id')
      .notNull()
      .references(() => readings.id, { onDelete: 'cascade' }),
    role: text('role', {
      enum: ['position', 'jumper', 'clarifier', 'significator', 'extra'],
    }).notNull(),
    position_key: text('position_key'),
    clarifies: text('clarifies'),
    card_ref: text('card_ref').notNull(),
    deck_override: text('deck_override'),
    rotation_deg: real('rotation_deg').notNull(),
    /** Derived from rotation_deg and the pinned deck (P3); recomputable. */
    orientation_key: text('orientation_key').notNull(),
    /** Derived cache of the card's canonical key in its pinned deck, for filters and stats. */
    canonical: text('canonical'),
    sequence: integer('sequence').notNull(),
    face_down: bool('face_down').notNull(),
    note: text('note'),
  },
  (t) => [
    index('placements_reading').on(t.reading_id, t.sequence),
    index('placements_card').on(t.card_ref),
    index('placements_canonical').on(t.canonical),
  ],
);

export const revisions = sqliteTable(
  'revisions',
  {
    id: text('id').primaryKey(),
    reading_id: text('reading_id')
      .notNull()
      .references(() => readings.id, { onDelete: 'cascade' }),
    revision: integer('revision').notNull(),
    snapshot: json<ReadingCore>('snapshot').notNull(),
    reason: text('reason'),
    created_at: text('created_at').notNull(),
  },
  (t) => [uniqueIndex('revisions_reading').on(t.reading_id, t.revision)],
);

export const tags = sqliteTable(
  'tags',
  {
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color'),
    description: text('description'),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.name] })],
);

export const readingTags = sqliteTable(
  'reading_tags',
  {
    reading_id: text('reading_id')
      .notNull()
      .references(() => readings.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Order as entered. */
    position: integer('position').notNull(),
  },
  (t) => [primaryKey({ columns: [t.reading_id, t.name] }), index('reading_tags_name').on(t.name)],
);

export const exportRecords = sqliteTable(
  'export_records',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id),
    reading_id: text('reading_id').references(() => readings.id, { onDelete: 'cascade' }),
    reading_revision: integer('reading_revision'),
    entity_ids: json<string[]>('entity_ids').notNull(),
    variant: text('variant', { enum: ['full', 'minimal', 'continue', 'history'] }).notNull(),
    redaction_profile: text('redaction_profile', {
      enum: ['none', 'pseudonymize', 'strip'],
    }).notNull(),
    destination: text('destination').notNull(),
    bundle_hash: text('bundle_hash').notNull(),
    bytes: integer('bytes').notNull(),
    prompt_ref: json<PromptRef>('prompt_ref'),
    /** A copied birth chart: what and as of when, never the text (ADR-0050). */
    chart_ref: json<ChartRef>('chart_ref'),
    created_at: text('created_at').notNull(),
  },
  (t) => [index('export_records_reading').on(t.reading_id, t.created_at)],
);

export const interpretations = sqliteTable(
  'interpretations',
  {
    id: text('id').primaryKey(),
    reading_id: text('reading_id')
      .notNull()
      .references(() => readings.id, { onDelete: 'cascade' }),
    reading_revision: integer('reading_revision').notNull(),
    author: json<Author>('author').notNull(),
    author_type: text('author_type', { enum: ['human', 'llm'] }).notNull(),
    provider: text('provider'),
    channel: text('channel', { enum: ['manual', 'paste', 'mcp'] }).notNull(),
    /** P10: only `accepted` is read by any surface. */
    status: text('status', { enum: ['pending', 'accepted', 'rejected'] }).notNull(),
    status_changed_at: text('status_changed_at'),
    body_markdown: text('body_markdown').notNull(),
    structured: json<Trailer>('structured'),
    trailer_error: text('trailer_error'),
    prompt_ref: json<PromptRef>('prompt_ref'),
    export_record_id: text('export_record_id').references(() => exportRecords.id, {
      onDelete: 'set null',
    }),
    language: text('language').notNull(),
    rating: integer('rating'),
    /** Cards the trailer names that are not in the draw, computed when an MCP item is queued (M4). */
    invented_cards: json<string[]>('invented_cards'),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [
    index('interpretations_reading').on(t.reading_id, t.created_at),
    index('interpretations_status').on(t.status, t.channel),
  ],
);

export const predictions = sqliteTable(
  'predictions',
  {
    id: text('id').primaryKey(),
    interpretation_id: text('interpretation_id')
      .notNull()
      .references(() => interpretations.id, { onDelete: 'cascade' }),
    reading_id: text('reading_id')
      .notNull()
      .references(() => readings.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    horizon: json<Horizon>('horizon').notNull(),
    confidence: real('confidence'),
    check_in_at: text('check_in_at'),
    check_in_ms: integer('check_in_ms'),
    status: text('status', {
      enum: ['open', 'confirmed', 'partly', 'missed', 'unclear', 'withdrawn'],
    }).notNull(),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [
    index('predictions_interpretation').on(t.interpretation_id),
    index('predictions_reading').on(t.reading_id),
    index('predictions_check_in').on(t.status, t.check_in_ms),
  ],
);

export const followups = sqliteTable(
  'followups',
  {
    id: text('id').primaryKey(),
    reading_id: text('reading_id')
      .notNull()
      .references(() => readings.id, { onDelete: 'cascade' }),
    prediction_id: text('prediction_id').references(() => predictions.id, {
      onDelete: 'set null',
    }),
    recorded_at: text('recorded_at').notNull(),
    recorded_ms: integer('recorded_ms').notNull(),
    outcome: text('outcome', { enum: ['happened', 'partly', 'did_not', 'unclear'] }).notNull(),
    text: text('text').notNull(),
    rating: integer('rating'),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [
    index('followups_reading').on(t.reading_id, t.recorded_ms),
    index('followups_prediction').on(t.prediction_id),
  ],
);

export const attachments = sqliteTable(
  'attachments',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id),
    owner_type: text('owner_type', { enum: ['reading', 'entity', 'interpretation'] }).notNull(),
    owner_id: text('owner_id').notNull(),
    kind: text('kind', { enum: ['photo', 'bundle', 'report', 'other'] }).notNull(),
    mime: text('mime').notNull(),
    bytes: integer('bytes').notNull(),
    sha256: text('sha256').notNull(),
    /** File extension of the stored (re-encoded) file. */
    ext: text('ext').notNull(),
    width: integer('width'),
    height: integer('height'),
    caption: text('caption'),
    exif_stripped: bool('exif_stripped').notNull(),
    created_at: text('created_at').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [
    index('attachments_owner').on(t.owner_type, t.owner_id),
    index('attachments_sha').on(t.sha256),
  ],
);

export const auditEvents = sqliteTable(
  'audit_events',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    actor: text('actor').notNull(),
    action: text('action').notNull(),
    target_type: text('target_type').notNull(),
    target_id: text('target_id'),
    details: json<JsonObject>('details').notNull(),
    created_at: text('created_at').notNull(),
  },
  (t) => [index('audit_events_target').on(t.target_type, t.target_id)],
);

/** Purged records, for the mirror (`index.yaml` tombstones) and future sync (SPEC §8.3). */
export const tombstones = sqliteTable(
  'tombstones',
  {
    id: text('id').primaryKey(),
    record_type: text('record_type').notNull(),
    record_id: text('record_id').notNull(),
    purged_at: text('purged_at').notNull(),
    /** Whose record was purged (MU.1; null on rows written before it and until MU.5 fills it). No FK: a purged user's rows stay. */
    user_id: text('user_id'),
  },
  (t) => [index('tombstones_record').on(t.record_type, t.record_id)],
);

// ---- M3: entities, mentions, consent, context snapshots ----

export const entities = sqliteTable(
  'entities',
  {
    /** Stable integer key for the FTS index (as readings.seq). */
    seq: integer('seq').primaryKey({ autoIncrement: true }),
    id: text('id').notNull().unique(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id),
    type: text('type', {
      enum: ['person', 'property', 'project', 'pet', 'event', 'organization', 'other'],
    }).notNull(),
    name: text('name').notNull(),
    /** NFKC, lower case: list order and keyset cursor. */
    name_key: text('name_key').notNull(),
    relationship: text('relationship'),
    summary: text('summary').notNull(),
    pseudonym: text('pseudonym').notNull(),
    /** NFKC, lower case: unique per user. */
    pseudonym_key: text('pseudonym_key').notNull(),
    privacy_class: text('privacy_class', {
      enum: ['private', 'client', 'public_figure'],
    }).notNull(),
    is_client: bool('is_client').notNull(),
    /** The current consent (the latest consent_records row); null until one is recorded. */
    consent: json<EntityConsent>('consent'),
    gender: text('gender', { enum: ['female', 'male', 'other'] }),
    /** MM.3c.1: `{ latin?, hebrew? }`, how the person writes the name for numerology and gematria (SPEC 5.9); null for none. Never in a bundle, a search index or a log. */
    spellings: json<Spellings>('spellings'),
    /** Solar instant as entered or converted (`calendar` says which). */
    birth: json<EntityBirth>('birth'),
    /** The 农历 date of `birth` (entered, or derived from the solar date). */
    birth_lunar: json<LunarDate>('birth_lunar'),
    /** MM.7.1: `{ facing_degrees?, period? }`, only on type `property` (SPEC 5.9); numbers only, null for none. */
    property: json<EntityProperty>('property'),
    /** M9 client fields (SPEC §13); `contact` is stored as `enc:v1:` ciphertext. Null for a non-client. */
    client: json<ClientStored>('client'),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [
    uniqueIndex('entities_pseudonym').on(t.user_id, t.pseudonym_key),
    index('entities_name').on(t.user_id, t.name_key, t.id),
    index('entities_deleted').on(t.deleted_at),
  ],
);

export const entityAliases = sqliteTable(
  'entity_aliases',
  {
    entity_id: text('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    alias: text('alias').notNull(),
    position: integer('position').notNull(),
  },
  (t) => [primaryKey({ columns: [t.entity_id, t.alias] })],
);

export const entityStories = sqliteTable(
  'entity_stories',
  {
    id: text('id').primaryKey(),
    entity_id: text('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    text: text('text').notNull(),
    tags: json<string[]>('tags').notNull(),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [index('entity_stories_entity').on(t.entity_id, t.date)],
);

export const entityLinks = sqliteTable(
  'entity_links',
  {
    entity_id: text('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    target_id: text('target_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    relation: text('relation').notNull(),
    note: text('note'),
    position: integer('position').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.entity_id, t.target_id, t.relation] }),
    index('entity_links_target').on(t.target_id),
  ],
);

/** Every consent the person recorded, oldest first; the latest is `entities.consent`. */
export const consentRecords = sqliteTable(
  'consent_records',
  {
    id: text('id').primaryKey(),
    entity_id: text('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    llm_export: bool('llm_export').notNull(),
    redaction_min: text('redaction_min', { enum: ['none', 'pseudonymize', 'strip'] }),
    recorded_at: text('recorded_at').notNull(),
    note: text('note'),
    /** M9: the consent text (`consent_texts.version` and its hash) this consent was given against, and how. Null before M9. */
    text_version: integer('text_version'),
    text_hash: text('text_hash'),
    channel: text('channel', { enum: CONSENT_CHANNELS }),
    created_at: text('created_at').notNull(),
  },
  (t) => [index('consent_records_entity').on(t.entity_id, t.created_at)],
);

/** Next automatic pseudonym number per type; never decreases, so a purged pseudonym is not reused. */
export const pseudonymCounters = sqliteTable(
  'pseudonym_counters',
  {
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    next: integer('next').notNull(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.type] })],
);

/** Index of `readings.mentions` (the ordered list stays on the reading). */
export const readingMentions = sqliteTable(
  'reading_mentions',
  {
    reading_id: text('reading_id')
      .notNull()
      .references(() => readings.id, { onDelete: 'cascade' }),
    entity_id: text('entity_id')
      .notNull()
      .references(() => entities.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.reading_id, t.entity_id] }),
    index('reading_mentions_entity').on(t.entity_id),
  ],
);

/** Derived provider output (SPEC §5.13, P3): one row per owner and provider, recomputable. */
export const contextSnapshots = sqliteTable(
  'context_snapshots',
  {
    id: text('id').primaryKey(),
    owner_type: text('owner_type', { enum: ['reading', 'entity'] }).notNull(),
    owner_id: text('owner_id').notNull(),
    provider_id: text('provider_id').notNull(),
    provider_version: text('provider_version').notNull(),
    input_hash: text('input_hash').notNull(),
    as_of: text('as_of').notNull(),
    location: json<Location>('location'),
    payload: json<JsonObject>('payload').notNull(),
    rendered_text: json<ContextSnapshot['rendered_text']>('rendered_text').notNull(),
    created_at: text('created_at').notNull(),
  },
  (t) => [uniqueIndex('context_snapshots_owner').on(t.owner_type, t.owner_id, t.provider_id)],
);

// ---- M4: OAuth authorization server and MCP clients (ADR-0020, ADR-0021) ----
// Secrets, codes and tokens are random 256-bit values stored only as SHA-256 (hex); nothing here is
// reversible. A `local` client is a personal access token for the stdio bridge.

export const oauthClients = sqliteTable(
  'oauth_clients',
  {
    /** The public `client_id`. */
    id: text('id').primaryKey(),
    /** Set when the owner approves; dynamic registration is anonymous. */
    user_id: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['oauth', 'local'] }).notNull(),
    /** `pending` clients can reach the consent screen but get no tokens; they expire (`expires_ms`). */
    status: text('status', { enum: ['pending', 'approved', 'revoked'] }).notNull(),
    /** Untrusted when `kind = 'oauth'`: capped, control characters removed, only ever shown as text. */
    name: text('name').notNull(),
    redirect_uris: json<string[]>('redirect_uris').notNull(),
    auth_method: text('auth_method', {
      enum: ['none', 'client_secret_basic', 'client_secret_post'],
    }).notNull(),
    /** SHA-256 hex of the client secret (confidential clients). */
    secret_hash: text('secret_hash'),
    client_uri: text('client_uri'),
    /**
     * The network the registration came from, coarsened (IPv4 /24, IPv6 /48; same as `sessions.ip_coarse`), set once when the
     * app registers. Never a full address. A hint for the owner, not proof of who the app is. Null for apps registered
     * before this existed and for local tokens (ADR-0035).
     */
    registered_from: text('registered_from'),
    /**
     * Ceiling of scopes the owner granted; tokens carry a snapshot and are capped by this live value. Widening it
     * (`setClientScopes`) also widens the live tokens, so the token an app holds works on its next call (ADR-0030).
     */
    scopes: json<string[]>('scopes').notNull(),
    /** Every scope the app has asked for (authorization requests, refused calls), whatever the answer was. */
    requested_scopes: json<string[]>('requested_scopes').notNull().default(sql`'[]'`),
    redaction_profile: text('redaction_profile', {
      enum: ['none', 'pseudonymize', 'strip'],
    }).notNull(),
    can_see_clients: bool('can_see_clients').notNull(),
    rate_limit_per_min: integer('rate_limit_per_min').notNull(),
    created_at: text('created_at').notNull(),
    created_ms: integer('created_ms').notNull(),
    /** Never-approved clients are deleted after this; null once approved. */
    expires_ms: integer('expires_ms'),
    approved_at: text('approved_at'),
    revoked_at: text('revoked_at'),
    last_used_at: text('last_used_at'),
    last_used_ms: integer('last_used_ms'),
  },
  (t) => [index('oauth_clients_status').on(t.status, t.created_ms)],
);

/** An authorization request waiting for the owner's decision on the consent screen. */
export const oauthRequests = sqliteTable(
  'oauth_requests',
  {
    id: text('id').primaryKey(),
    client_id: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    redirect_uri: text('redirect_uri').notNull(),
    state: text('state'),
    scopes: json<string[]>('scopes').notNull(),
    /** The app sent no `scope`: `scopes` are the server's minimal defaults, not something it asked for. */
    scope_defaulted: bool('scope_defaulted').notNull().default(false),
    code_challenge: text('code_challenge').notNull(),
    resource: text('resource').notNull(),
    created_ms: integer('created_ms').notNull(),
    expires_ms: integer('expires_ms').notNull(),
    status: text('status', { enum: ['open', 'approved', 'denied'] }).notNull(),
    /**
     * The account that opened the request in a browser (MU.4): null until then, set by the first session to open it, and the
     * only account that can read or decide it. Short-lived rows, so there is no backfill. A plain column, no foreign key (the column
     * could not be dropped again by a previous build's undo); the removal of an account deletes its rows (MU.5).
     */
    user_id: text('user_id'),
  },
  (t) => [index('oauth_requests_user').on(t.user_id)],
);

/** One consent: the family of codes and tokens it produced. Revoking the grant kills all of them. */
export const oauthGrants = sqliteTable(
  'oauth_grants',
  {
    id: text('id').primaryKey(),
    client_id: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    scopes: json<string[]>('scopes').notNull(),
    resource: text('resource').notNull(),
    created_ms: integer('created_ms').notNull(),
    revoked_ms: integer('revoked_ms'),
  },
  (t) => [index('oauth_grants_client').on(t.client_id)],
);

export const oauthCodes = sqliteTable('oauth_codes', {
  /** SHA-256 hex of the authorization code. */
  code_hash: text('code_hash').primaryKey(),
  grant_id: text('grant_id')
    .notNull()
    .references(() => oauthGrants.id, { onDelete: 'cascade' }),
  client_id: text('client_id')
    .notNull()
    .references(() => oauthClients.id, { onDelete: 'cascade' }),
  redirect_uri: text('redirect_uri').notNull(),
  code_challenge: text('code_challenge').notNull(),
  resource: text('resource').notNull(),
  scopes: json<string[]>('scopes').notNull(),
  expires_ms: integer('expires_ms').notNull(),
  used_ms: integer('used_ms'),
});

/**
 * An approved app was refused for lack of scopes and the owner may grant them (ADR-0030). One row per app and
 * set of missing scopes (`scopes_key`), so the table is bounded by the tool catalogue and a per-app cap.
 * Holds ids, scope names and a tool name of this server: never client-chosen text.
 */
export const permissionRequests = sqliteTable(
  'permission_requests',
  {
    id: text('id').primaryKey(),
    client_id: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    /** The missing scopes, sorted. */
    scopes: json<string[]>('scopes').notNull(),
    /** `scopes` joined by a space: the deduplication key. */
    scopes_key: text('scopes_key').notNull(),
    /** The last tool, `resource:<name>` or `prompt:<id>` refused. */
    tool: text('tool').notNull(),
    status: text('status', { enum: ['pending', 'granted', 'denied'] }).notNull(),
    count: integer('count').notNull(),
    first_seen_ms: integer('first_seen_ms').notNull(),
    last_seen_ms: integer('last_seen_ms').notNull(),
    /** `last_seen_ms` plus seven days; expired rows are deleted. */
    expires_ms: integer('expires_ms').notNull(),
    /** Denied with "do not ask again": refusals up to this time queue nothing. */
    muted_until_ms: integer('muted_until_ms'),
    decided_ms: integer('decided_ms'),
  },
  (t) => [
    uniqueIndex('permission_requests_client_scopes').on(t.client_id, t.scopes_key),
    index('permission_requests_status').on(t.status, t.last_seen_ms),
  ],
);

/** What an app did with each scope: the overview's "last used" and "call count". */
export const clientScopeUsage = sqliteTable(
  'client_scope_usage',
  {
    client_id: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull(),
    call_count: integer('call_count').notNull(),
    last_used_ms: integer('last_used_ms').notNull(),
  },
  (t) => [primaryKey({ columns: [t.client_id, t.scope] })],
);

export const oauthTokens = sqliteTable(
  'oauth_tokens',
  {
    /** SHA-256 hex of the token. */
    token_hash: text('token_hash').primaryKey(),
    kind: text('kind', { enum: ['access', 'refresh', 'pat'] }).notNull(),
    /** Null for a personal access token. */
    grant_id: text('grant_id').references(() => oauthGrants.id, { onDelete: 'cascade' }),
    client_id: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    scopes: json<string[]>('scopes').notNull(),
    /** The audience (RFC 8707) an OAuth token is bound to; null for a personal access token. */
    resource: text('resource'),
    created_ms: integer('created_ms').notNull(),
    expires_ms: integer('expires_ms').notNull(),
    /** Refresh tokens: set when rotated; presenting a used one again revokes the grant. */
    used_ms: integer('used_ms'),
    revoked_ms: integer('revoked_ms'),
  },
  (t) => [index('oauth_tokens_client').on(t.client_id), index('oauth_tokens_grant').on(t.grant_id)],
);

// ---- MRE: reverse-engineer cases (docs/handoffs/mre-contracts.md section 5; migration 0012) ----

export const rectificationCases = sqliteTable(
  'rectification_cases',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id),
    /** Set null when the person is purged; the case is detached and its notes scrubbed (D4). */
    entity_id: text('entity_id').references(() => entities.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    answers: json<AnswersMap>('answers').notNull(),
    settings: json<CaseSettings>('settings').notNull(),
    engine_version: text('engine_version').notNull(),
    packs: json<CasePacks>('packs').notNull(),
    selection: json<CaseSelection>('selection'),
    notes: text('notes').notNull(),
    status: text('status', { enum: ['open', 'adopted', 'archived'] }).notNull(),
    summary: json<CaseSummaryCache>('summary'),
    input_hash: text('input_hash'),
    /** The newest revision number written for this case (0 = none). */
    revision: integer('revision').notNull(),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull(),
    /** Epoch ms of updated_at: the list order (RFC 3339 text with offsets does not sort by instant). */
    updated_ms: integer('updated_ms').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [
    index('rectification_cases_user').on(t.user_id, t.updated_ms, t.id),
    index('rectification_cases_entity').on(t.entity_id),
    index('rectification_cases_deleted').on(t.deleted_at),
  ],
);

export const rectificationCaseRevisions = sqliteTable(
  'rectification_case_revisions',
  {
    id: text('id').primaryKey(),
    case_id: text('case_id')
      .notNull()
      .references(() => rectificationCases.id, { onDelete: 'cascade' }),
    revision: integer('revision').notNull(),
    snapshot: json<CaseRevisionSnapshot>('snapshot').notNull(),
    reason: text('reason', { enum: ['leave', 'manual', 'upgrade', 'adopt', 'before_restore'] }),
    created_at: text('created_at').notNull(),
  },
  (t) => [uniqueIndex('rectification_case_revisions_case').on(t.case_id, t.revision)],
);

// ---- M9 Professional (docs/handoffs/m9-contracts.md section 2; migration 0013) ----

/** The practitioner's consent texts: policy, immutable. A new version is a new row; none is updated or deleted. */
export const consentTexts = sqliteTable(
  'consent_texts',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id),
    version: integer('version').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    /** SHA-256 hex of `body`. */
    text_hash: text('text_hash').notNull(),
    created_at: text('created_at').notNull(),
  },
  (t) => [uniqueIndex('consent_texts_user_version').on(t.user_id, t.version)],
);

/** A frozen report of a session (D3). `content` is the snapshot; a purge of the client deletes the rows (D10). */
export const reports = sqliteTable(
  'reports',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id),
    reading_id: text('reading_id')
      .notNull()
      .references(() => readings.id, { onDelete: 'cascade' }),
    /** The client the report is for. Plain text, no foreign key, so a purge can still find the rows. */
    entity_id: text('entity_id').notNull(),
    template_version: integer('template_version').notNull(),
    title: text('title').notNull(),
    content: json<ReportContent>('content').notNull(),
    created_at: text('created_at').notNull(),
    deleted_at: text('deleted_at'),
  },
  (t) => [
    index('reports_reading').on(t.user_id, t.reading_id),
    index('reports_entity').on(t.user_id, t.entity_id),
  ],
);
