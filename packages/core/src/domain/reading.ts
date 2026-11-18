// Reading, Placement and Revision (SPEC §5.3, §5.4, §5.13, §8.3).
// Three forms: `Reading` (stored record as the API returns it), `CreateReading`/`PatchReading` (strict
// writes), `ReadingFile` (mirror front matter, ./reading-file.ts).
import { z } from 'zod';
import { Id } from '../ids.js';
import {
  CardRef,
  checkOffset,
  Degrees,
  IanaTz,
  JsonObject,
  Location,
  Markdown,
  MethodId,
  PackRef,
  PositionKey,
  parseCardRef,
  parsePackRef,
  ruleIssue,
  TagList,
  Timestamp,
} from './common.js';
import { PlacementRole, Privacy, ReadingKind, ReadingStatus } from './enums.js';
import { SessionFields } from './professional.js';
import { ContextSnapshot } from './records.js';

const Self = z.strictObject({ type: z.literal('self') });
const EntityPerson = z.strictObject({ type: z.literal('entity'), id: Id });
const Anonymous = z.strictObject({
  type: z.literal('anonymous'),
  label: z.string().trim().min(1).max(100),
});
export const Querent = z.discriminatedUnion('type', [Self, EntityPerson, Anonymous]);
/**
 * `anonymous` is written only by an entity purge (ADR-0024): the reader was a person who has since
 * been purged. Appendix A's reader has no such case, so the mirror front matter is looser than the
 * normative schema for that one value; `self` would falsely name the owner as the reader.
 */
export const Reader = z.discriminatedUnion('type', [Self, EntityPerson, Anonymous]);
export type Querent = z.infer<typeof Querent>;
export type Reader = z.infer<typeof Reader>;

/** What a clarifier points at: a position key, or the id of another placement in the same reading. */
export const Clarifies = z.union([Id, PositionKey]);

interface PlacementLike {
  id?: string | undefined;
  role: PlacementRole;
  position_key?: string | null | undefined;
  clarifies?: string | null | undefined;
  card_ref: string;
  deck_override?: string | null | undefined;
  sequence: number;
}

/** §5.4: `position` requires `position_key`; `clarifier` requires `clarifies`. */
export function placementRules(p: PlacementLike, ctx: z.RefinementCtx): void {
  if (p.role === 'position' && !p.position_key)
    ruleIssue(ctx, 'POSITION_KEY_REQUIRED', 'A position card needs position_key', ['position_key']);
  if (p.role === 'clarifier' && !p.clarifies)
    ruleIssue(ctx, 'CLARIFIES_REQUIRED', 'A clarifier needs clarifies', ['clarifies']);
}

interface ReadingLike {
  kind: string;
  session?: unknown;
  question?: string | undefined;
  occurred_at: string;
  tz: string;
  deck_ref?: string | null | undefined;
  placements: readonly PlacementLike[];
}

/**
 * Reading-level rules (§5.3, §5.4): question empty only for daily draws; offset agrees with tz; every
 * card comes from `deck_override ?? deck_ref`; sequences and placement ids unique; a clarifier that
 * names a placement id names another placement of this reading. Rules needing pack data (position
 * exists, `allow_stack`, rotation 0 for `none` decks) run on the server through the method adapter.
 */
export function readingRules(r: ReadingLike, ctx: z.RefinementCtx): void {
  if (r.kind !== 'daily_draw' && !r.question?.trim())
    ruleIssue(ctx, 'QUESTION_REQUIRED', 'Only a daily draw may have an empty question', [
      'question',
    ]);
  checkOffset(ctx, r.occurred_at, r.tz, ['occurred_at']);
  // M9: `session` goes with `kind: session` and with nothing else. Whether the querent is a client needs the database.
  const hasSession = r.session !== undefined && r.session !== null;
  if (r.kind === 'session' && !hasSession)
    ruleIssue(ctx, 'SESSION_FIELDS_REQUIRED', 'A session needs its session fields', ['session']);
  if (r.kind !== 'session' && hasSession)
    ruleIssue(ctx, 'SESSION_ONLY', 'session fields belong to kind session', ['session']);
  const ids = new Set(r.placements.flatMap((p) => (p.id ? [p.id.toLowerCase()] : [])));
  const seenIds = new Set<string>();
  const seenSeq = new Set<number>();
  r.placements.forEach((p, i) => {
    const at = (field: string) => ['placements', i, field];
    const deck = p.deck_override ?? r.deck_ref;
    const comparable = CardRef.safeParse(p.card_ref).success && PackRef.safeParse(deck).success;
    if (!deck)
      ruleIssue(
        ctx,
        'DECK_REQUIRED',
        'A card needs the reading deck_ref or a deck_override',
        at('card_ref'),
      );
    else if (comparable && parseCardRef(p.card_ref).deck_id !== parsePackRef(deck).id)
      ruleIssue(
        ctx,
        'CARD_NOT_IN_DECK',
        `${p.card_ref} is not from ${deck}; set deck_override for a card from another deck`,
        at('card_ref'),
      );
    if (seenSeq.has(p.sequence))
      ruleIssue(ctx, 'SEQUENCE_DUPLICATE', `Sequence ${p.sequence} is used twice`, at('sequence'));
    seenSeq.add(p.sequence);
    const id = p.id?.toLowerCase();
    if (id && seenIds.has(id))
      ruleIssue(ctx, 'PLACEMENT_ID_DUPLICATE', 'Placement id used twice', at('id'));
    if (id) seenIds.add(id);
    const target = p.clarifies?.toLowerCase();
    if (target && Id.safeParse(target).success && (target === id || !ids.has(target)))
      ruleIssue(
        ctx,
        'CLARIFIES_UNKNOWN',
        'clarifies names no other placement of this reading',
        at('clarifies'),
      );
  });
}

/** Stored placement, ordered by `sequence`. `orientation_key` is derived by the server (P3). */
export const Placement = z.object({
  id: Id,
  role: PlacementRole,
  position_key: z.string().nullable(),
  clarifies: z.string().nullable(),
  card_ref: CardRef,
  deck_override: PackRef.nullable(),
  rotation_deg: Degrees,
  orientation_key: z.string(),
  sequence: z.int().min(1),
  face_down: z.boolean(),
  note: z.string().nullable(),
});
export type Placement = z.infer<typeof Placement>;

/**
 * A placement as the person enters it. No `orientation_key` (derived). `id` is omitted for a new
 * placement and sent back unchanged to keep an existing one (so clarifier links survive edits).
 */
export const PlacementInput = z
  .strictObject({
    id: Id.optional(),
    role: PlacementRole,
    position_key: PositionKey.nullable().default(null),
    clarifies: Clarifies.nullable().default(null),
    card_ref: CardRef,
    deck_override: PackRef.nullable().default(null),
    rotation_deg: Degrees.default(0),
    sequence: z.int().min(1).max(999),
    face_down: z.boolean().default(false),
    note: z.string().trim().max(2000).nullable().default(null),
  })
  .superRefine(placementRules);
export type PlacementInput = z.input<typeof PlacementInput>;

export const Reading = z.object({
  id: Id,
  kind: ReadingKind,
  status: ReadingStatus,
  method: MethodId,
  occurred_at: Timestamp,
  tz: z.string(),
  location: Location.nullable(),
  querent: Querent,
  reader: Reader,
  question: z.string(),
  question_category: z.string().nullable(),
  context_notes: z.string(),
  deck_ref: PackRef.nullable(),
  spread_ref: PackRef.nullable(),
  placements: z.array(Placement),
  cast: JsonObject.nullable(),
  /**
   * The method pack (`id@version`) that displayed the cast when it was saved (ADR-0045); null for readings
   * without one (card methods, or saved before packs were recorded). Always sent; optional so older copies parse.
   */
  method_pack: PackRef.nullable().optional(),
  mentions: z.array(Id),
  tags: z.array(z.string()),
  attachments: z.array(Id),
  context_snapshots: z.array(ContextSnapshot),
  privacy: Privacy,
  session: SessionFields.nullable(),
  revision: z.int().min(1),
  created_at: Timestamp,
  updated_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});
export type Reading = z.infer<typeof Reading>;

const draftFields = {
  kind: z.enum(['reading', 'daily_draw', 'session']), // `session` is professional (M9)
  status: ReadingStatus,
  method: MethodId,
  occurred_at: Timestamp,
  tz: IanaTz,
  location: Location.nullable(),
  querent: Querent,
  reader: Reader,
  question: z.string().trim().max(2000),
  question_category: z.string().trim().min(1).max(64).nullable(),
  context_notes: Markdown,
  deck_ref: PackRef.nullable(),
  spread_ref: PackRef.nullable(),
  placements: z.array(PlacementInput).max(200),
  cast: JsonObject.nullable(),
  /** Create: the pack whose names the form showed; null lets the server record the active pack. Patch: omitted keeps it. */
  method_pack: PackRef.nullable(),
  mentions: z.array(Id).max(100),
  tags: TagList,
  privacy: Privacy,
  /** Required with `kind: session`, refused otherwise (SESSION_FIELDS_REQUIRED, SESSION_ONLY). */
  session: SessionFields.nullable(),
};

/** `POST /api/readings`. The server assigns ids, derives orientation keys and sets revision 1. */
export const CreateReading = z
  .strictObject({
    ...draftFields,
    status: draftFields.status.default('complete'),
    location: draftFields.location.default(null),
    querent: draftFields.querent.default({ type: 'self' }),
    reader: draftFields.reader.default({ type: 'self' }),
    question: draftFields.question.default(''),
    question_category: draftFields.question_category.default(null),
    context_notes: draftFields.context_notes.default(''),
    deck_ref: draftFields.deck_ref.default(null),
    spread_ref: draftFields.spread_ref.default(null),
    placements: draftFields.placements.default([]),
    cast: draftFields.cast.default(null),
    method_pack: draftFields.method_pack.default(null),
    mentions: draftFields.mentions.default([]),
    tags: draftFields.tags.default([]),
    privacy: draftFields.privacy.default('private'),
    session: draftFields.session.default(null),
  })
  .superRefine(readingRules);
export type CreateReading = z.input<typeof CreateReading>;
/** A validated reading as written: the output of CreateReading or of mergeReadingPatch. */
export type ReadingDraft = z.output<typeof CreateReading>;

/**
 * `PATCH /api/readings/:id`. Each given field replaces the stored one (`placements` and `tags` as whole
 * lists). `expected_revision` guards against lost updates (REVISION_CONFLICT). A change to a core field
 * creates a Revision with the optional `reason`.
 */
export const PatchReading = z
  .strictObject(draftFields)
  .partial()
  .extend({
    expected_revision: z.int().min(1),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .refine((p) => Object.keys(p).some((k) => k in draftFields), {
    message: 'Nothing to change',
    params: { code: 'PATCH_EMPTY' },
  });
export type PatchReading = z.input<typeof PatchReading>;

/** Core fields (§5.3): a change to any of them increments `revision` and writes a Revision. */
export const READING_CORE_FIELDS = [
  'occurred_at',
  'tz',
  'location',
  'querent',
  'question',
  'deck_ref',
  'spread_ref',
  'placements',
  'cast',
] as const;

export const ReadingCore = Reading.pick({
  occurred_at: true,
  tz: true,
  location: true,
  querent: true,
  question: true,
  deck_ref: true,
  spread_ref: true,
  placements: true,
  cast: true,
});
export type ReadingCore = z.infer<typeof ReadingCore>;

/**
 * Immutable snapshot of the core fields at `revision`. Every revision has one, including revision 1
 * written at creation, so "interpreted against revision N" can always show N (ADR-0003).
 */
export const Revision = z.object({
  id: Id,
  reading_id: Id,
  revision: z.int().min(1),
  snapshot: ReadingCore,
  reason: z.string().nullable(),
  created_at: Timestamp,
});
export type Revision = z.infer<typeof Revision>;

/** The editable form of a stored reading, e.g. to prefill the edit wizard. */
export function readingToDraft(r: Reading): Omit<CreateReading, 'kind'> & { kind: ReadingKind } {
  return {
    kind: r.kind,
    status: r.status,
    method: r.method,
    occurred_at: r.occurred_at,
    tz: r.tz,
    location: r.location,
    querent: r.querent,
    reader: r.reader,
    question: r.question,
    question_category: r.question_category,
    context_notes: r.context_notes,
    deck_ref: r.deck_ref,
    spread_ref: r.spread_ref,
    placements: r.placements.map(({ orientation_key: _derived, ...p }) => p),
    cast: r.cast,
    method_pack: r.method_pack ?? null,
    mentions: r.mentions,
    tags: r.tags,
    privacy: r.privacy,
    session: r.session,
  };
}

/** Applies a validated patch to the stored reading and re-runs every write rule on the result. */
export function mergeReadingPatch(current: Reading, patch: z.output<typeof PatchReading>) {
  const { expected_revision: _expected, reason: _reason, ...changes } = patch;
  return CreateReading.safeParse({ ...readingToDraft(current), ...changes });
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`)
      .join(',')}}`;
  return JSON.stringify(value);
}

type CoreLike = { [K in (typeof READING_CORE_FIELDS)[number]]: unknown } & {
  placements: readonly object[];
};

/** True when a write changes a core field. Offsets count (P3 keeps them as entered); derived keys do not. */
export function coreChanged(before: CoreLike, after: CoreLike): boolean {
  const view = (r: CoreLike) =>
    READING_CORE_FIELDS.map((k) =>
      k === 'placements'
        ? stable(r.placements.map((p) => ({ ...p, orientation_key: undefined })))
        : stable(r[k]),
    ).join('|');
  return view(before) !== view(after);
}
