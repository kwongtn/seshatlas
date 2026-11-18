// Reading storage / mirror form (SPEC Appendix A.7, §14.3): the YAML front matter of a mirror file.
// Same shape as schemas/reading.v1.json plus the §5.3/§5.4 cross-field rules, so an imported mirror
// file meets every rule a reading written through the API meets. A parity test pins the difference.
import { z } from 'zod';
import { Id } from '../ids.js';
import {
  CardRef,
  Degrees,
  IanaTz,
  JsonObject,
  Location,
  MethodId,
  PackRef,
  PlacementOrientationKey,
  PositionKey,
  Timestamp,
} from './common.js';
import { PlacementRole, Privacy, ReadingKind, ReadingStatus } from './enums.js';
import { SessionFields } from './professional.js';
import { placementRules, Querent, Reader, type Reading, readingRules } from './reading.js';

export const ReadingFilePlacement = z
  .strictObject({
    id: Id,
    role: PlacementRole,
    position_key: PositionKey.nullable().optional(),
    clarifies: z.string().nullable().optional(),
    card_ref: CardRef,
    deck_override: PackRef.nullable().optional(),
    rotation_deg: Degrees,
    orientation_key: PlacementOrientationKey.optional(),
    sequence: z.int().min(1),
    face_down: z.boolean().optional(),
    note: z.string().nullable().optional(),
  })
  .superRefine(placementRules);

export const ReadingFile = z
  .strictObject({
    schema: z.literal('seshatlas/reading/v1'),
    id: Id,
    kind: ReadingKind,
    method: MethodId,
    status: ReadingStatus.optional(),
    occurred_at: Timestamp,
    tz: IanaTz,
    location: Location.optional(),
    querent: Querent,
    reader: Reader.optional(),
    question: z.string().optional(),
    question_category: z.string().optional(),
    context_notes: z.string().optional(),
    deck_ref: PackRef.nullable().optional(),
    spread_ref: PackRef.nullable().optional(),
    placements: z.array(ReadingFilePlacement),
    cast: JsonObject.nullable().optional(),
    /** SPEC Appendix A.7 (ADR-0045): written only for a cast saved with a method pack. */
    method_pack: PackRef.nullable().optional(),
    mentions: z.array(Id).optional(),
    tags: z.array(z.string()).optional(),
    /** `sha256:<hex>` of each attachment file under `attachments/` in the mirror. */
    attachments: z.array(z.string()).optional(),
    privacy: Privacy.optional(),
    session: SessionFields.nullable().optional(),
    revision: z.int().min(1),
    created_at: Timestamp.optional(),
    updated_at: Timestamp.optional(),
  })
  .superRefine(readingRules);
export type ReadingFile = z.infer<typeof ReadingFile>;

/**
 * The mirror front matter for a stored reading, keys in schema order (byte-stable YAML). Nulls the
 * schema does not allow are omitted; placements carry `position_key` always and other optional fields
 * only when set (as in Appendix C). `deleted_at` and `context_snapshots` are not mirrored: snapshots
 * are recomputable (P3) and the mirror's tombstones cover deletion.
 */
export function toReadingFile(
  reading: Reading,
  attachmentSha256: (id: string) => string,
): ReadingFile {
  const r = reading;
  return {
    schema: 'seshatlas/reading/v1',
    id: r.id,
    kind: r.kind,
    method: r.method,
    status: r.status,
    occurred_at: r.occurred_at,
    tz: r.tz,
    ...(r.location ? { location: r.location } : {}),
    querent: r.querent,
    reader: r.reader,
    question: r.question,
    ...(r.question_category !== null ? { question_category: r.question_category } : {}),
    context_notes: r.context_notes,
    deck_ref: r.deck_ref,
    spread_ref: r.spread_ref,
    placements: [...r.placements]
      .sort((a, b) => a.sequence - b.sequence)
      .map((p) => ({
        id: p.id,
        role: p.role,
        position_key: p.position_key,
        ...(p.clarifies !== null ? { clarifies: p.clarifies } : {}),
        card_ref: p.card_ref,
        ...(p.deck_override !== null ? { deck_override: p.deck_override } : {}),
        rotation_deg: p.rotation_deg,
        orientation_key: p.orientation_key,
        sequence: p.sequence,
        ...(p.face_down ? { face_down: true } : {}),
        ...(p.note !== null ? { note: p.note } : {}),
      })),
    cast: r.cast,
    ...(r.method_pack ? { method_pack: r.method_pack } : {}),
    mentions: r.mentions,
    tags: r.tags,
    attachments: r.attachments.map((id) => `sha256:${attachmentSha256(id)}`),
    privacy: r.privacy,
    ...(r.session !== null ? { session: r.session } : {}),
    revision: r.revision,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}
