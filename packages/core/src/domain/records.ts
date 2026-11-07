// Supporting records (SPEC §5.13). ExportRecord lives in ./export.ts with the bundle options.
import { z } from 'zod';
import { Id } from '../ids.js';
import { JsonObject, Location, PackId, Semver, Sha256Hex, TagName, Timestamp } from './common.js';

export const Attachment = z.object({
  id: Id,
  owner_type: z.enum(['reading', 'entity', 'interpretation']),
  owner_id: Id,
  kind: z.enum(['photo', 'bundle', 'report', 'other']),
  /** Of the stored (re-encoded) file, never the uploaded one. */
  mime: z.string(),
  bytes: z.int().min(0),
  sha256: Sha256Hex,
  width: z.int().min(1).nullable(),
  height: z.int().min(1).nullable(),
  caption: z.string().nullable(),
  /** GPS is always stripped; false only when the person opted to keep other metadata. */
  exif_stripped: z.boolean(),
  created_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});
export type Attachment = z.infer<typeof Attachment>;

export const Tag = z.object({
  name: TagName,
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .nullable(),
  description: z.string().nullable(),
});
export type Tag = z.infer<typeof Tag>;

export const ContextSnapshot = z.object({
  id: Id,
  provider_id: z.string(),
  provider_version: z.string(),
  input_hash: z.string(),
  as_of: Timestamp,
  location: Location.nullable(),
  payload: JsonObject,
  /** `{ <locale>: text }` */
  rendered_text: z.record(z.string(), z.string()),
  created_at: Timestamp,
});
export type ContextSnapshot = z.infer<typeof ContextSnapshot>;

export const AuditActor = z.union([
  z.enum(['user', 'system']),
  z.templateLiteral(['mcp:', z.string().min(1)]),
]);

export const AuditEvent = z.object({
  id: Id,
  actor: AuditActor,
  /** Dotted verb, e.g. `reading.purge`, `export.create`, `pack.import`, `session.login`. */
  action: z.string().regex(/^[a-z_]+(\.[a-z_]+)+$/),
  target_type: z.string(),
  target_id: z.string().nullable(),
  details: JsonObject,
  created_at: Timestamp,
});
export type AuditEvent = z.infer<typeof AuditEvent>;

/** Same union as the engine's `PACK_KINDS` (../packs/types.ts); the public name lives here. */
export const PackKind = z.enum(['deck', 'overlay', 'spread', 'method', 'prompts', 'guide']);
export type PackKind = z.infer<typeof PackKind>;

export const PackInstall = z.object({
  pack_id: PackId,
  version: Semver,
  kind: PackKind,
  source: z.enum(['builtin', 'import', 'user']),
  installed_at: Timestamp,
  enabled: z.boolean(),
  checksum: z.string(),
});
export type PackInstall = z.infer<typeof PackInstall>;
