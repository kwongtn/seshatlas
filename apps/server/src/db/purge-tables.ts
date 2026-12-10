// The tables a purge leaves an old copy of the purged text in, per kind of purge (ADR-0157, M11.5). On PostgreSQL a DELETE or an UPDATE
// leaves the old row version in the table's file until the table is rewritten (docs/handoffs/m11-pg19-facts.md section 5), so a purge
// rewrites every table it deleted from or updated, its TOAST table and its indexes included: `rewriteAfterPurge` (db/purge-rewrite.ts) takes
// one of these lists. Each list is derived from the statements of its purge and the foreign-key cascades under them; the test beside this
// file (purge-tables.test.ts) fails when a table is missing, and says what to do.
//
// Table names are written here and nowhere else: a name that did not come from these lists is never put into a statement.
// Inserts are not listed (a tombstone and an audit row carry ids and counts, never text); the search tables are, because their rows are
// deleted and re-written.

export const PURGE_KINDS = ['reading', 'entity', 'person', 'case'] as const;
export type PurgeKind = (typeof PURGE_KINDS)[number];

/**
 * The order is the order of the rewrites: the copies of the most text first (the search tables hold the whole text of a reading, folded,
 * with a trigram index), so a rewrite that is cut short has done the most. Do not sort it.
 */
export const PURGE_TABLES = {
  /**
   * `POST /api/readings/:id/purge` (readings/purge.ts `purgeReading`, `deleteReadingRows`): the search row, the photos the reading owns, its
   * snapshots, the tag names no other reading uses, the reading, and what its foreign keys take with it.
   */
  reading: [
    'readings_search', // dropReadingIndex
    'readings', // DELETE
    'interpretations', // cascade from readings
    'predictions', // cascade from interpretations and readings
    'followups', // cascade
    'revisions', // cascade (every saved version of the reading)
    'placements', // cascade (the card notes)
    'reading_tags', // cascade
    'tags', // DELETE FROM tags: the names only this reading used (sweepTags)
    'reading_mentions', // cascade
    'reports', // cascade (frozen session reports)
    'export_records', // cascade
    'attachments', // DELETE: photos of the reading and of its interpretations (owner_type, no foreign key)
    'context_snapshots', // deleteSnapshots (owner_type 'reading', no foreign key)
  ],
  /**
   * `POST /api/entities/:id/purge` (entities/purge.ts `purgeEntity`): the scrub UPDATEs the person's name out of the account's other rows
   * (every one of them leaves the old row version behind), the entity row and its cascades are deleted, and the readings and entries
   * whose text changed are indexed again (a delete and an insert in the search tables).
   */
  entity: [
    'entities_search', // dropEntityIndex, reindexEntity
    'readings_search', // reindexReading of every reading the scrub changed
    'entities', // DELETE, and UPDATE of the other entries' summary, relationship and client text
    'entity_aliases', // cascade
    'entity_stories', // cascade, and UPDATE of the other entries' stories
    'entity_links', // cascade (both directions), and UPDATE of the notes of the other links
    'consent_records', // cascade
    'readings', // UPDATE: querent, reader, mentions, question, notes, cast, session
    'revisions', // UPDATE: every saved version
    'placements', // UPDATE: the card notes
    'interpretations', // UPDATE: body and trailer
    'predictions', // UPDATE
    'followups', // UPDATE
    'reports', // UPDATE of the other clients' frozen reports, DELETE of this client's
    'export_records', // UPDATE: the id leaves entity_ids
    'attachments', // DELETE of the entity's photos, UPDATE of the captions
    'context_snapshots', // deleteSnapshots (owner_type 'entity', no foreign key)
    'reading_mentions', // DELETE
    'rectification_cases', // applyCasePurge: detached and scrubbed (UPDATE)
    'rectification_case_revisions', // applyCasePurge: saved versions scrubbed (UPDATE)
  ],
  /**
   * `DELETE /api/people/:id`, `DELETE /api/me` and `seshatctl users delete` (people/purge.ts `purgeAccount`): the account's whole database.
   * Every table that holds a row of the account, so every table but the two instance-wide ones (`NOT_REWRITTEN`).
   */
  person: [
    'readings_search',
    'entities_search',
    'readings',
    'interpretations',
    'predictions',
    'followups',
    'revisions',
    'placements',
    'reading_tags',
    'reading_mentions',
    'reports',
    'export_records',
    'attachments',
    'context_snapshots',
    'entities',
    'entity_aliases',
    'entity_stories',
    'entity_links',
    'consent_records',
    'rectification_cases',
    'rectification_case_revisions',
    'tags',
    'consent_texts',
    'tombstones', // DELETE of the account's tombstones
    'audit_events', // DELETE of the account's audit rows
    'invites',
    'pseudonym_counters', // cascade from users
    'user_annotations', // cascade
    'pack_overlays', // cascade
    'user_prompts', // cascade
    'settings', // cascade
    'identities', // cascade
    'sessions', // cascade
    'oauth_requests',
    'oauth_clients',
    'oauth_grants',
    'oauth_tokens',
    'oauth_codes',
    'permission_requests',
    'client_scope_usage',
    'users',
  ],
  /** `POST /api/rectify/cases/:id/purge` (rectify/case-trash.ts): the saved versions and the case. */
  case: ['rectification_cases', 'rectification_case_revisions'],
} as const satisfies Record<PurgeKind, readonly string[]>;

export type PurgeTable = (typeof PURGE_TABLES)[PurgeKind][number];

/** The tables no purge deletes from or updates: not one person's data. A table that is neither here nor in a list fails purge-tables.test.ts. */
export const NOT_REWRITTEN = {
  packs: 'installed method packs: shared by the whole instance, nothing of a person',
  instance_settings: 'the instance-wide switches and defaults: one row, nothing of a person',
} as const satisfies Record<string, string>;

/** Every table a purge may rewrite, for the check that a name given to `rewriteAfterPurge` is one of them. */
export const PURGE_TABLE_NAMES: ReadonlySet<string> = new Set(Object.values(PURGE_TABLES).flat());
