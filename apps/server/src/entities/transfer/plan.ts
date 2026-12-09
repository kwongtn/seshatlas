// Entity transfer import (ET.2, ADR-0117 sections 4.2 to 4.7): the plan. `plan` reads the account and the zip, applies the
// person's decisions (or the defaults), and answers what an import would do. It writes NOTHING: no row, no file, no
// counter, no audit line. The commit runs it again on the same bytes and then writes exactly what it decided, after
// `planHolds` has checked, on the commit's own transaction, that what the plan read of the account is still so.
// Nothing here puts a name, a text or a placeholder name in an issue, a log or an error: ids and counts only.
import { isDeepStrictEqual } from 'node:util';
import {
  type ClientStored,
  type EntityBirth,
  type EntityConsent,
  type EntityProperty,
  newId,
  type Spellings,
  type TransferImportAction,
  type TransferImportCandidate,
  type TransferImportDiff,
  type TransferImportEntity,
  type TransferImportIssue,
  type TransferImportOptions,
  type TransferImportReport,
} from '@seshatlas/core';
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import { assertQuota } from '../../attachments/files.js';
import { decryptField } from '../../auth/field-crypto.js';
import type { AppContext } from '../../context.js';
import type { Exec } from '../../db/exec.js';
import {
  attachments,
  auditEvents,
  consentRecords,
  consentTexts,
  entities,
  entityLinks,
  entityStories,
  followups,
  interpretations,
  placements,
  predictions,
  readings,
  tombstones,
} from '../../db/schema.js';
import type { ParsedReading } from '../../mirror/import.js';
import { settingsDoc } from '../../settings/store.js';
import { foldName } from '../mentions.js';
import { aliasesOf, type EntityRow, entityRow } from '../store.js';
import { remapSubtree, type SubtreeIds, subtreeIds } from './ids.js';
import {
  type LinkState,
  MAX_ALIASES,
  type MergeResult,
  type MergeState,
  mergeInto,
  type StoryState,
} from './merge.js';
import type { TransferEntity, TransferFile, TransferZip } from './zip-read.js';

type Issue = TransferImportIssue;
/** The options as the route parsed them: defaults applied. */
export type ParsedOptions = z.output<typeof TransferImportOptions>;
type ParsedDecision = ParsedOptions['decisions'][string];

const issue = (
  code: Issue['code'],
  severity: Issue['severity'],
  params?: Record<string, string | number>,
): Issue => ({ code, severity, ...(params ? { params } : {}) });

const CHUNK = 400;
function chunks<T>(xs: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += CHUNK) out.push(xs.slice(i, i + CHUNK));
  return out;
}

export interface PlannedCreate {
  aliases: string[];
  relationship: string | null;
  summary: string;
  gender: 'female' | 'male' | 'other' | null;
  spellings: Spellings | null;
  birth: EntityBirth | null;
  property: EntityProperty | null;
  privacy_class: 'private' | 'client' | 'public_figure';
  is_client: boolean;
  client: ClientStored | null;
  links: LinkState[];
  stories: (StoryState & { entity_id: string })[];
  consents: TransferEntity['consents'];
  /** The current consent: a refusal of the file is kept, a grant is reset to null ("not recorded"). */
  consent: EntityConsent | null;
}

export interface PlannedEntity {
  incoming: TransferEntity;
  action: TransferImportAction;
  /** create: the new row's id; merge: the target's id; skip or refused: null. */
  finalId: string | null;
  name: string;
  create?: PlannedCreate;
  merge?: { target: EntityRow; result: MergeResult };
}

export interface PlanWork {
  entities: PlannedEntity[];
  /** The readings that come in: entity references and (where another account holds an id) every id are already final. */
  readings: ParsedReading[];
  /** The photo files those readings use. */
  files: Map<string, TransferFile>;
  /** The final id of the exported root, null when it was skipped. */
  rootId: string | null;
  attachmentRows: number;
  attachmentBytes: number;
  /** SHA-256 of the uploaded zip: the audit line keeps it, and a second import of the same file is recognised by it. */
  zipSha256: string;
  /** Every merge target as the plan first read it, by id: the row and the working state each merge result was computed from. */
  baselines: Map<string, { row: EntityRow; state: MergeState }>;
  /** The folded pseudonyms of this account (trashed entries too) that the plan knew. */
  pseudonymKeys: ReadonlySet<string>;
}

export interface Plan {
  report: TransferImportReport;
  work: PlanWork;
}

interface Held {
  mine: boolean;
  other: boolean;
}

/**
 * Who holds any id of a reading's subtree: this account, or another. Asks every account on purpose (an id is global), and the
 * answer decides only whether the subtree comes in under new ids; the report never says which it was.
 */
async function holders(db: Exec, userId: string, s: SubtreeIds): Promise<Held> {
  const users = new Set<string>();
  const parents = new Set<string>();
  // scope: asks whether the id is held by ANY account, which decides remapping; the answer is never shown
  for (const r of await db.rows(
    db.select({ u: readings.user_id }).from(readings).where(inArray(readings.id, s.readings)),
  ))
    users.add(r.u);
  if (s.attachments.length)
    // scope: as above, by id of the file's own photos
    for (const a of await db.rows(
      db
        .select({ u: attachments.user_id })
        .from(attachments)
        .where(inArray(attachments.id, s.attachments)),
    ))
      users.add(a.u);
  for (const [table, ids] of [
    [placements, s.placements],
    [interpretations, s.interpretations],
    [predictions, s.predictions],
    [followups, s.followups],
  ] as const)
    if (ids.length)
      for (const row of await db.rows(
        db
          .select({ r: table.reading_id })
          .from(table)
          .where(inArray(table.id, [...ids])),
      ))
        parents.add(row.r);
  if (parents.size)
    // scope: the owners of the readings that hold one of these child ids
    for (const r of await db.rows(
      db
        .select({ u: readings.user_id })
        .from(readings)
        .where(inArray(readings.id, [...parents])),
    ))
      users.add(r.u);
  return { mine: users.has(userId), other: [...users].some((u) => u !== userId) };
}

async function heldIds(
  db: Exec,
  table: typeof entityStories | typeof consentRecords,
  ids: readonly string[],
): Promise<Set<string>> {
  const out = new Set<string>();
  for (const part of chunks(ids))
    for (const r of await db.rows(
      db.select({ id: table.id }).from(table).where(inArray(table.id, part)),
    ))
      out.add(r.id);
  return out;
}

async function stateOf(db: Exec, row: EntityRow): Promise<MergeState> {
  // Ordered (date, then the time-sortable id) so the state read at plan time and at commit compares the same on every backend;
  // on SQLite this is the order the entity_stories_entity index already gives.
  const stories = await db.rows(
    db
      .select()
      .from(entityStories)
      .where(eq(entityStories.entity_id, row.id))
      .orderBy(entityStories.date, entityStories.id),
  );
  const links = await db.rows(
    db
      .select()
      .from(entityLinks)
      .where(eq(entityLinks.entity_id, row.id))
      .orderBy(entityLinks.position),
  );
  return {
    id: row.id,
    name: row.name,
    relationship: row.relationship,
    summary: row.summary,
    gender: row.gender,
    spellings: row.spellings,
    birth: row.birth,
    property: row.property,
    privacy_class: row.privacy_class,
    is_client: row.is_client,
    aliases: (await aliasesOf(db, [row.id])).get(row.id) ?? [],
    stories: stories.map((s) => ({
      id: s.id,
      date: s.date,
      text: s.text,
      tags: s.tags,
      created_at: s.created_at,
      updated_at: s.updated_at,
      deleted_at: s.deleted_at,
    })),
    links: links.map((l) => ({ target_id: l.target_id, relation: l.relation, note: l.note })),
  };
}

const EMPTY_COUNTS = { stories_added: 0, aliases_added: 0, links_added: 0, links_dropped: 0 };

/**
 * Whether this account is still as the plan read it, for what the commit writes from the plan: every merge target (its row and its
 * working state, which the patch, the alias list, the story edits and the link positions were computed from) is exactly as it was
 * (a target trashed or removed meanwhile is a difference too), and no name or alias to be written is the pseudonym of an entry
 * that appeared since. `tx` is the commit's transaction and this runs before its first write: a plan that no longer holds is
 * refused, never written back over a newer value.
 */
export async function planHolds(tx: Exec, userId: string, work: PlanWork): Promise<boolean> {
  for (const [id, base] of work.baselines) {
    // by id: the row the plan read among this account's entries is compared whole, its user_id included
    const row = await entityRow(tx, id);
    if (
      !row ||
      !isDeepStrictEqual(row, base.row) ||
      !isDeepStrictEqual(await stateOf(tx, row), base.state)
    )
      return false;
  }
  const appeared = new Set<string>();
  for (const r of await tx.rows(
    tx.select({ key: entities.pseudonym_key }).from(entities).where(eq(entities.user_id, userId)),
  ))
    if (!work.pseudonymKeys.has(r.key)) appeared.add(r.key);
  if (appeared.size === 0) return true;
  const written = work.entities.flatMap((p) =>
    p.create
      ? [p.name, ...p.create.aliases]
      : p.merge
        ? [p.merge.result.next.name, ...p.merge.result.next.aliases]
        : [],
  );
  return !written.some((n) => appeared.has(foldName(n)));
}

export async function plan(
  app: AppContext,
  userId: string,
  zip: TransferZip,
  options: ParsedOptions,
  dryRun: boolean,
  zipSha256: string,
): Promise<Plan> {
  const db = app.db;
  const incoming = zip.entities;
  const zipIds = new Set(incoming.map((e) => e.id));
  const topIssues: Issue[] = [];

  // ---- this account, read once ----
  // scope: every entry of the caller's own account, trashed ones too (their pseudonyms are taken as well)
  const own = await db.rows(db.select().from(entities).where(eq(entities.user_id, userId)));
  const pseudonymKeys = new Set(own.map((r) => r.pseudonym_key));
  const live = own.filter((r) => r.deleted_at === null);
  const liveAliases = await aliasesOf(
    db,
    live.map((r) => r.id),
  );
  const ownById = new Map(own.map((r) => [r.id, r]));
  const purgedHere = new Set<string>();
  for (const part of chunks([...zipIds, ...zip.readings.map((r) => r.front.id)]))
    for (const t of await db.rows(
      db
        .select({ id: tombstones.record_id, type: tombstones.record_type })
        .from(tombstones)
        .where(and(eq(tombstones.user_id, userId), inArray(tombstones.record_id, part))),
    ))
      purgedHere.add(`${t.type}:${t.id}`);
  const professional = (await settingsDoc(app, userId)).professional?.enabled === true;
  const citable = new Set(
    (
      await db.rows(
        db
          .select({ v: consentTexts.version, h: consentTexts.text_hash })
          .from(consentTexts)
          .where(eq(consentTexts.user_id, userId)),
      )
    ).map((t) => `${t.v}:${t.h}`),
  );

  // This account's own record of an earlier import of the very same file (a hash, never a name). Only this account's rows are read.
  const before = (
    await db.rows(
      db
        .select({ at: auditEvents.created_at, details: auditEvents.details })
        .from(auditEvents)
        .where(
          and(eq(auditEvents.user_id, userId), eq(auditEvents.action, 'entity.transfer_import')),
        )
        .orderBy(desc(auditEvents.created_at), desc(auditEvents.id)),
    )
  ).find((r) => r.details.sha256 === zipSha256);
  if (before) topIssues.push(issue('ALREADY_IMPORTED', 'warning', { at: before.at }));

  for (const key of Object.keys(options.decisions))
    if (!zipIds.has(key)) topIssues.push(issue('DECISION_UNKNOWN', 'blocking'));

  // ---- candidates: this account's live entries that share a name or alias ----
  const keysOf = (name: string, aliases: readonly string[]) =>
    [name, ...aliases].map(foldName).filter((k) => [...k].length >= 2);
  const byKey = new Map<string, EntityRow[]>();
  for (const r of live)
    for (const k of keysOf(r.name, liveAliases.get(r.id) ?? [])) {
      const list = byKey.get(k) ?? [];
      if (!list.includes(r)) list.push(r);
      byKey.set(k, list);
    }
  const candidatesOf = (e: TransferEntity): TransferImportCandidate[] => {
    const found = new Map<string, EntityRow>();
    for (const k of keysOf(e.name, e.aliases))
      for (const r of byKey.get(k) ?? []) if (r.id !== e.id) found.set(r.id, r);
    return [...found.values()].slice(0, 10).map((r) => ({ id: r.id, name: r.name, type: r.type }));
  };

  // ---- decisions: what each incoming entry becomes ----
  interface Decided {
    e: TransferEntity;
    action: TransferImportAction;
    name: string;
    prefer?: 'mine' | 'theirs';
    target?: EntityRow;
    keepId: boolean;
    issues: Issue[];
  }
  const decided: Decided[] = await Promise.all(
    incoming.map(async (e): Promise<Decided> => {
      const issues: Issue[] = [];
      if (e.role === 'placeholder') issues.push(issue('PLACEHOLDER_STUB', 'info'));
      const row = await entityRow(db, e.id);
      const mine = row !== undefined && row.user_id === userId;
      const purged = purgedHere.has(`entity:${e.id}`);
      const given = options.decisions[e.id];
      let d: ParsedDecision;
      if (given) d = given;
      else if (mine) {
        d = { action: 'merge', into: e.id, prefer: 'mine' };
        issues.push(issue('ID_EXISTS_HERE', 'info'));
      } else d = { action: 'create' };
      if (d.action === 'skip') return { e, action: 'skip', name: e.name, keepId: false, issues };
      if (d.action === 'merge') {
        // a foreign id and an unknown one are the same answer
        const target = ownById.get(d.into);
        if (!target) issues.push(issue('TARGET_UNKNOWN', 'blocking'));
        else if (target.deleted_at !== null) issues.push(issue('TARGET_TRASHED', 'blocking'));
        else if (target.type !== e.type) issues.push(issue('TYPE_MISMATCH', 'blocking'));
        const ok = target && target.deleted_at === null && target.type === e.type;
        return {
          e,
          action: 'merge',
          name: e.name,
          prefer: d.prefer,
          ...(ok ? { target } : {}),
          keepId: false,
          issues,
        };
      }
      if (purged) issues.push(issue('PURGED_HERE', 'warning'));
      const name = d.name ?? e.name;
      // The incoming id is kept only when nothing holds it (not this account, not another, not a purge here) and the person
      // did not ask for a new one. A held id gets a new one silently: the report cannot tell the cases apart.
      const keepId = d.action === 'create' && row === undefined && !purged;
      return {
        e,
        action: purged && d.action === 'create' ? 'create_new_id' : d.action,
        name,
        keepId,
        issues,
      };
    }),
  );

  // The entry each incoming id ends as, for links, readings and mentions. Null: skipped or refused.
  const finalOf = new Map<string, string | null>();
  for (const d of decided) {
    const id =
      d.action === 'merge'
        ? (d.target?.id ?? null)
        : d.action === 'skip'
          ? null
          : d.keepId
            ? d.e.id
            : newId();
    finalOf.set(d.e.id, id);
  }

  const mapLinks = (e: TransferEntity, self: string): { links: LinkState[]; dropped: number } => {
    const out: LinkState[] = [];
    const seen = new Set<string>();
    let dropped = 0;
    for (const l of e.links) {
      const target = finalOf.get(l.entity_id) ?? null;
      const key = `${target}\0${l.relation}`;
      if (!target || target === self || seen.has(key)) {
        dropped++;
        continue;
      }
      seen.add(key);
      out.push({ target_id: target, relation: l.relation, note: l.note });
    }
    return { links: out, dropped };
  };

  // ---- one pass over the entries: creates and merges ----
  const states = new Map<string, MergeState>();
  const baselines = new Map<string, { row: EntityRow; state: MergeState }>();
  const storyHeld = await heldIds(
    db,
    entityStories,
    incoming.flatMap((e) => e.stories.map((s) => s.id)),
  );
  const consentHeld = await heldIds(
    db,
    consentRecords,
    incoming.flatMap((e) => e.consents.map((c) => c.id)),
  );
  const planned: PlannedEntity[] = [];
  const reportEntities: TransferImportEntity[] = [];

  for (const d of decided) {
    const { e, issues } = d;
    const finalId = finalOf.get(e.id) ?? null;
    let counts = EMPTY_COUNTS;
    let diffs: TransferImportDiff[] = [];
    const out: PlannedEntity = { incoming: e, action: d.action, finalId, name: d.name };

    if (d.action === 'merge' && d.target) {
      const target = d.target;
      let state = states.get(target.id);
      if (!state) {
        state = await stateOf(db, target);
        baselines.set(target.id, { row: target, state });
      }
      const mapped = mapLinks(e, target.id);
      const result = mergeInto(state, {
        incoming: e,
        prefer: d.prefer ?? 'mine',
        links: mapped.links,
        linksDropped: mapped.dropped,
        pseudonymKeys,
        newId,
      });
      states.set(target.id, result.next);
      out.merge = { target, result };
      counts = result.counts;
      diffs = result.diffs;
      issues.push(...result.issues);
    } else if (d.action === 'create' || d.action === 'create_new_id') {
      const id = finalId as string;
      const mapped = mapLinks(e, id);
      // aliases: no duplicates, never a pseudonym of this account, at most 50
      const aliases: string[] = [];
      const seen = new Set([foldName(d.name)]);
      let truncated = e.invalidAliases;
      let pseudonymDrops = 0;
      for (const a of e.aliases) {
        const key = foldName(a);
        if (seen.has(key)) continue;
        if (pseudonymKeys.has(key)) {
          pseudonymDrops++;
          continue;
        }
        if (aliases.length >= MAX_ALIASES) {
          truncated++;
          continue;
        }
        seen.add(key);
        aliases.push(a);
      }
      if (pseudonymKeys.has(foldName(d.name))) issues.push(issue('NAME_IS_PSEUDONYM', 'blocking'));
      if (pseudonymDrops > 0)
        issues.push(issue('NAME_IS_PSEUDONYM', 'warning', { count: pseudonymDrops }));
      if (truncated > 0) issues.push(issue('ALIASES_TRUNCATED', 'warning', { count: truncated }));
      if (mapped.dropped > 0)
        issues.push(issue('LINKS_DROPPED', 'warning', { count: mapped.dropped }));
      if (candidatesOf(e).length > 0) issues.push(issue('NAME_MATCH_OTHER', 'info'));

      // clients exist here only while Professional is on, and a contact only while this instance's key opens it
      let is_client = e.is_client;
      let client = e.client;
      let privacy_class = e.privacy_class;
      if (is_client && !professional) {
        is_client = false;
        client = null;
        privacy_class = 'private';
        issues.push(issue('CLIENT_NOT_IMPORTED', 'warning'));
      } else if (client?.contact != null) {
        const key = app.config.fieldKey;
        let opens = false;
        if (key)
          try {
            decryptField(key, client.contact);
            opens = true;
          } catch {
            opens = false;
          }
        if (!opens) {
          client = { ...client, contact: null };
          issues.push(issue('CONTACT_NOT_IMPORTED', 'warning'));
        }
      }
      // A refusal of LLM export is kept as the current consent: "not recorded" would let an entry that refused be exported. Only a
      // grant is reset (what was agreed with the other instance's owner is not agreed with this one).
      const refusal = e.consent && !e.consent.llm_export ? e.consent : null;
      if (refusal) issues.push(issue('CONSENT_REFUSAL_KEPT', 'info'));
      else if (e.consent?.llm_export)
        issues.push(issue('CONSENT_RESET', 'warning', { records: e.consents.length }));

      out.create = {
        aliases,
        relationship: e.relationship,
        summary: e.summary,
        gender: e.gender,
        spellings: e.spellings,
        birth: e.birth,
        property: e.property,
        privacy_class,
        is_client,
        client,
        links: mapped.links,
        stories: e.stories.map((s) => ({
          id: storyHeld.has(s.id) ? newId() : s.id,
          entity_id: id,
          date: s.date,
          text: s.text,
          tags: s.tags ?? [],
          created_at: s.created_at,
          updated_at: s.updated_at,
          deleted_at: null,
        })),
        consent: refusal,
        consents: e.consents.map((c) => {
          const cited =
            c.text_version !== null &&
            c.text_hash !== null &&
            citable.has(`${c.text_version}:${c.text_hash}`);
          return {
            ...c,
            id: consentHeld.has(c.id) ? newId() : c.id,
            entity_id: id,
            // a citation this account cannot resolve is dropped; the value, the note and the date stay
            text_version: cited ? c.text_version : null,
            text_hash: cited ? c.text_hash : null,
          };
        }),
      };
      counts = {
        stories_added: e.stories.length,
        aliases_added: aliases.length,
        links_added: mapped.links.length,
        links_dropped: mapped.dropped,
      };
    }
    planned.push(out);
    reportEntities.push({
      id: e.id,
      role: e.role,
      name: d.name,
      type: e.type,
      action: d.action,
      ...(out.merge
        ? { merge_into: { id: out.merge.target.id, name: out.merge.target.name } }
        : {}),
      ...(d.action === 'merge' ? { prefer: d.prefer ?? 'mine' } : {}),
      candidates: candidatesOf(e),
      diffs,
      counts,
      issues,
    });
  }

  // ---- readings ----
  const inZip = zip.readings.length;
  let toImport = 0;
  let alreadyHere = 0;
  let unresolved = 0;
  let mentionsDropped = 0;
  let packMissing = 0;
  let sessions = 0;
  let agentTexts = 0;
  let agentChanged = 0;
  let photosSkipped = 0;
  const kept: ParsedReading[] = [];
  if (options.readings === 'import')
    for (const r of zip.readings) {
      // A practitioner's client sessions never travel: the file should not hold one, and one that does is left out.
      if (r.front.kind === 'session') {
        sessions++;
        continue;
      }
      const held = await holders(db, userId, subtreeIds(r));
      if (held.mine || purgedHere.has(`reading:${r.front.id}`)) {
        alreadyHere++;
        continue;
      }
      const f = r.front;
      const resolve = (id: string) => finalOf.get(id) ?? null;
      const querent = f.querent.type === 'entity' ? resolve(f.querent.id) : undefined;
      const reader = f.reader?.type === 'entity' ? resolve(f.reader.id) : undefined;
      if (querent === null || reader === null) {
        unresolved++;
        continue;
      }
      const mapped = (f.mentions ?? []).map(resolve);
      mentionsDropped += mapped.filter((m) => m === null).length;
      const mentions = [...new Set(mapped.filter((m): m is string => m !== null))];
      const base = held.other ? remapSubtree(r) : r;
      const front = {
        ...base.front,
        querent: querent ? { type: 'entity' as const, id: querent } : base.front.querent,
        ...(reader ? { reader: { type: 'entity' as const, id: reader } } : {}),
        mentions,
      };
      const refs = [
        front.deck_ref,
        front.spread_ref,
        front.method_pack,
        ...front.placements.map((p) => p.deck_override),
      ].filter((x): x is string => typeof x === 'string');
      if (refs.some((ref) => !app.packs.byRef(ref))) packMissing++;
      // P10: a text an agent wrote is pending until the person accepts it, whatever the file says it was (status, channel, anything).
      const interpretations = base.interpretations.map((i) => {
        if (i.author.type === 'human') return i;
        agentTexts++;
        if (i.status === 'pending') return i;
        agentChanged++;
        return { ...i, status: 'pending' as const, status_changed_at: null };
      });
      photosSkipped += zip.skipped.get(r.front.id) ?? 0;
      kept.push({ ...base, front, interpretations });
      toImport++;
    }

  const files = new Map<string, TransferFile>();
  let attachmentRows = 0;
  let attachmentBytes = 0;
  for (const r of kept)
    for (const a of r.attachments) {
      attachmentRows++;
      attachmentBytes += a.bytes;
      const key = `${a.sha256}.${a.ext}`;
      const file = zip.files.get(key);
      if (file) files.set(key, file);
    }

  if (sessions > 0) topIssues.push(issue('SESSIONS_NOT_IMPORTED', 'warning', { count: sessions }));
  if (agentTexts > 0)
    topIssues.push(
      issue('AGENT_TEXT_PENDING', 'warning', { count: agentTexts, changed: agentChanged }),
    );
  if (photosSkipped > 0)
    topIssues.push(issue('PHOTO_SKIPPED', 'warning', { count: photosSkipped }));
  if (mentionsDropped > 0)
    topIssues.push(issue('MENTIONS_DROPPED', 'warning', { count: mentionsDropped }));
  if (packMissing > 0) topIssues.push(issue('PACK_MISSING', 'warning', { count: packMissing }));
  if (attachmentBytes > 0)
    try {
      await assertQuota(app, userId, attachmentBytes);
    } catch (e) {
      if ((e as { code?: string }).code !== 'QUOTA_EXCEEDED') throw e;
      topIssues.push(issue('QUOTA_EXCEEDED', 'blocking'));
    }

  const blocking =
    topIssues.some((i) => i.severity === 'blocking') ||
    reportEntities.some((e) => e.issues.some((i) => i.severity === 'blocking'));
  return {
    report: {
      dry_run: dryRun,
      blocking,
      entities: reportEntities,
      readings: { in_zip: inZip, to_import: toImport, already_here: alreadyHere, unresolved },
      attachments: { count: attachmentRows, bytes: attachmentBytes },
      issues: topIssues,
    },
    work: {
      entities: planned,
      readings: kept,
      files,
      rootId: finalOf.get(zip.manifest.root) ?? null,
      attachmentRows,
      attachmentBytes,
      zipSha256,
      baselines,
      pseudonymKeys,
    },
  };
}
