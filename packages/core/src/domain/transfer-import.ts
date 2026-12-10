// Entity transfer, the import half (ET.2, ADR-0117): `POST /api/entity-transfer/import`. The options the person sends, the
// plan the server answers with (a dry run writes nothing) and the codes of every finding. The zip itself and the export
// request are in `transfer.ts`. Nothing here holds a name: an issue carries a code and numbers, and the web writes the words.
import { z } from 'zod';
import { Id } from '../ids.js';
import { wellFormedDeep } from '../search/well-formed.js';
import { EntityType } from './entity.js';
import { PlaceholderName, TransferRole } from './transfer.js';

/** What the person decides for one incoming entry. A missing decision gets the default of the contract (section 4.2). */
export const ImportDecision = z.discriminatedUnion('action', [
  /** A new entry; the incoming id is kept when nothing holds it, else a new one. `name` renames it. */
  z.strictObject({ action: z.literal('create'), name: PlaceholderName.optional() }),
  /** A new entry with a fresh id. */
  z.strictObject({ action: z.literal('create_new_id'), name: PlaceholderName.optional() }),
  /** Fold the incoming entry into one of THIS account's entries; `prefer` only decides what to keep when both have a value. */
  z.strictObject({
    action: z.literal('merge'),
    into: Id,
    prefer: z.enum(['mine', 'theirs']).default('mine'),
  }),
  z.strictObject({ action: z.literal('skip') }),
]);
export type ImportDecision = z.input<typeof ImportDecision>;

export const TransferImportOptions = z.strictObject({
  /** Per incoming entity id (the ids in the zip). */
  decisions: z.record(Id, ImportDecision).default({}),
  /** `skip` brings the entries only, no readings and no photos. */
  readings: z.enum(['import', 'skip']).default('import'),
});
export type TransferImportOptions = z.input<typeof TransferImportOptions>;

/** The stable machine codes of everything the plan can say; the web renders the sentence. */
export const TRANSFER_ISSUE_CODES = [
  'ID_EXISTS_HERE',
  'NAME_MATCH_OTHER',
  'NAME_IS_PSEUDONYM',
  'TYPE_MISMATCH',
  'TARGET_TRASHED',
  'TARGET_UNKNOWN',
  'DECISION_UNKNOWN',
  'PURGED_HERE',
  'PLACEHOLDER_STUB',
  'CONSENT_RESET',
  'CLIENT_NOT_MERGED',
  'CLIENT_NOT_IMPORTED',
  'CONTACT_NOT_IMPORTED',
  'ALIASES_TRUNCATED',
  'LINKS_DROPPED',
  'MENTIONS_DROPPED',
  'PACK_MISSING',
  'QUOTA_EXCEEDED',
  /** This account already imported this very file (`params.at`: when). A warning: importing it again is allowed. */
  'ALREADY_IMPORTED',
  /** Texts an agent wrote arrive `pending` whatever the file says (P10); `params.count` of them, `params.changed` of which were not pending in the file. */
  'AGENT_TEXT_PENDING',
  /** The file's entry had refused LLM export: that refusal is kept as the current consent. */
  'CONSENT_REFUSAL_KEPT',
  /** `params.count` photos could not be decoded and were left out; their readings came in. */
  'PHOTO_SKIPPED',
  /** `params.count` session readings (a practitioner's client sessions) were left out: they never travel. */
  'SESSIONS_NOT_IMPORTED',
] as const;
export const TransferIssueCode = z.enum(TRANSFER_ISSUE_CODES);
export type TransferIssueCode = z.infer<typeof TransferIssueCode>;

/** `blocking` stops the import (422 TRANSFER_BLOCKED) until the person changes a decision. */
export const TransferIssueSeverity = z.enum(['info', 'warning', 'blocking']);
export type TransferIssueSeverity = z.infer<typeof TransferIssueSeverity>;

export const TransferImportIssue = z.strictObject({
  code: TransferIssueCode,
  severity: TransferIssueSeverity,
  /** Counts only (`{ count: 2 }`), never a name or a text. */
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});
export type TransferImportIssue = z.infer<typeof TransferImportIssue>;

export const TransferImportAction = z.enum(['create', 'create_new_id', 'merge', 'skip']);
export type TransferImportAction = z.infer<typeof TransferImportAction>;

/** An entry of this account that has the same name or alias (folded) as the incoming one: a place to merge into. */
export const TransferImportCandidate = z.strictObject({
  id: Id,
  name: z.string(),
  type: EntityType,
});
export type TransferImportCandidate = z.infer<typeof TransferImportCandidate>;

export const TRANSFER_DIFF_FIELDS = [
  'name',
  'relationship',
  'summary',
  'gender',
  'spellings',
  'birth',
  'property',
  'privacy_class',
] as const;

/** A scalar the two sides disagree about; each value is cut to 200 characters. Never a client note or a contact. */
export const TransferImportDiff = z.strictObject({
  field: z.enum(TRANSFER_DIFF_FIELDS),
  mine: z.string().nullable(),
  theirs: z.string().nullable(),
});
export type TransferImportDiff = z.infer<typeof TransferImportDiff>;

export const TransferImportEntity = z.strictObject({
  /** The id in the zip. The report never says whether it is kept. */
  id: Id,
  role: TransferRole,
  /** What the entry will be called (the rename of the decision, else the incoming name). */
  name: z.string(),
  type: EntityType,
  action: TransferImportAction,
  merge_into: z.strictObject({ id: Id, name: z.string() }).optional(),
  prefer: z.enum(['mine', 'theirs']).optional(),
  candidates: z.array(TransferImportCandidate),
  diffs: z.array(TransferImportDiff),
  counts: z.strictObject({
    stories_added: z.int().min(0),
    aliases_added: z.int().min(0),
    links_added: z.int().min(0),
    links_dropped: z.int().min(0),
  }),
  issues: z.array(TransferImportIssue),
});
export type TransferImportEntity = z.infer<typeof TransferImportEntity>;

/** Present only on the answer of a commit (`dry_run: "false"`). */
export const TransferImportCommitted = z.strictObject({
  /** The entry the exported root became (or was merged into): where the person goes next. Null when the root was skipped. */
  root_id: Id.nullable(),
  entities_created: z.int().min(0),
  entities_merged: z.int().min(0),
  readings_imported: z.int().min(0),
  attachments_added: z.int().min(0),
});
export type TransferImportCommitted = z.infer<typeof TransferImportCommitted>;

export const TransferImportReport = z.strictObject({
  dry_run: z.boolean(),
  /** True when any issue is blocking: a commit would be refused. */
  blocking: z.boolean(),
  entities: z.array(TransferImportEntity),
  readings: z.strictObject({
    in_zip: z.int().min(0),
    to_import: z.int().min(0),
    already_here: z.int().min(0),
    unresolved: z.int().min(0),
  }),
  /** The photos of the readings that would be imported. */
  attachments: z.strictObject({ count: z.int().min(0), bytes: z.int().min(0) }),
  issues: z.array(TransferImportIssue),
  committed: TransferImportCommitted.optional(),
});
export type TransferImportReport = z.infer<typeof TransferImportReport>;

/** Largest `options` text the route reads. */
export const TRANSFER_OPTIONS_MAX_CHARS = 256 * 1024;

/** `options` is JSON text in a multipart field; it is parsed with the schema (strict) so a bad one is a 422 like any other. */
const OptionsText = z
  .string()
  .max(TRANSFER_OPTIONS_MAX_CHARS)
  .optional()
  .transform((text, ctx) => {
    let raw: unknown = {};
    if (text !== undefined && text.trim() !== '')
      try {
        // the input rule (ADR-0156): an escape spells a NUL or a surrogate half only once parsed, and a name is stored
        raw = wellFormedDeep(JSON.parse(text));
      } catch {
        ctx.addIssue({ code: 'custom', message: 'options is not valid JSON' });
        return z.NEVER;
      }
    const r = TransferImportOptions.safeParse(raw);
    if (r.success) return r.data;
    for (const i of r.error.issues)
      ctx.addIssue({ code: 'custom', message: i.message, path: ['options', ...i.path] });
    return z.NEVER;
  });

/** `POST /api/entity-transfer/import`: multipart. `dry_run` defaults to "true"; writing needs an explicit "false". */
export const TransferImportBody = z.strictObject({
  file: z.file().min(1),
  options: OptionsText,
  dry_run: z.enum(['true', 'false']).default('true'),
});
export type TransferImportBody = z.input<typeof TransferImportBody>;
