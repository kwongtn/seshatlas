// Entity transfer (ET, ADR-0117): moving one "People and things" entry, with the readings it appears in, from one
// instance (or account) to another. This file holds the pieces both ends share: the zip manifest, its limits, and the
// export request and answers. The import options and report live in `transfer-import.ts`.
// A transfer zip holds: transfer.yaml, entities/<id>.md, readings/<id>.md, attachments/<xx>/<sha256>.<ext>.
import { z } from 'zod';
import { Id } from '../ids.js';
import { Timestamp } from './common.js';
import { EntityType } from './entity.js';

export const TRANSFER_SCHEMA = 'seshatlas/entity-transfer/v1';

/** What a reader of a transfer zip enforces before it unpacks anything. */
export const TRANSFER_LIMITS = {
  files: 3000,
  entities: 500,
  readings: 2000,
  /** Per Markdown or YAML file, uncompressed. */
  text_bytes: 1024 * 1024,
  /** All Markdown and YAML files together, uncompressed (a transfer holds text, not an archive of anything). */
  text_total_bytes: 16 * 1024 * 1024,
  /** Per attachment file. */
  attachment_bytes: 16 * 1024 * 1024,
  /** All files together, uncompressed. */
  total_bytes: 128 * 1024 * 1024,
  /** The uploaded zip itself: the server holds it in memory several times over while it reads it (the shipped container has 1 GiB). */
  upload_bytes: 64 * 1024 * 1024,
  /** Largest allowed uncompressed / compressed ratio for a file over 1 MiB. */
  ratio: 100,
} as const;

/** `root` is the exported entry; `bring` was brought along whole; `placeholder` is a stub the owner named at export. */
export const TransferRole = z.enum(['root', 'bring', 'placeholder']);
export type TransferRole = z.infer<typeof TransferRole>;

export const TransferManifest = z.strictObject({
  schema: z.literal(TRANSFER_SCHEMA),
  exported_at: Timestamp,
  root: Id,
  /** Every entities/<id>.md in the zip, once. The root is listed with role `root`. */
  entities: z
    .array(z.strictObject({ id: Id, role: TransferRole }))
    .min(1)
    .max(TRANSFER_LIMITS.entities),
  /** Every readings/<id>.md in the zip, once. Live readings only. */
  readings: z.array(Id).max(TRANSFER_LIMITS.readings),
});
export type TransferManifest = z.infer<typeof TransferManifest>;

/** A placeholder's name as the owner writes it: trimmed, NFC, no control characters, at most 200 characters. */
export const PlaceholderName = z
  .string()
  .trim()
  .normalize('NFC')
  .min(1)
  .max(200)
  .regex(/^[^\p{Cc}]+$/u, 'No control characters');

export const TransferRelatedWhy = z.enum(['link', 'querent', 'reader', 'mentioned']);
export type TransferRelatedWhy = z.infer<typeof TransferRelatedWhy>;

/** An entry connected to the one being exported: a link target, or someone in one of its readings. */
export const TransferRelatedEntity = z.strictObject({
  id: Id,
  name: z.string(),
  type: EntityType,
  is_client: z.boolean(),
  trashed: z.boolean(),
  /** What the placeholder is called when the owner sends no choice: the entry's own pseudonym, never its name. */
  pseudonym: z.string(),
  why: z.array(TransferRelatedWhy).min(1),
});
export type TransferRelatedEntity = z.infer<typeof TransferRelatedEntity>;

/** `GET /api/entities/:id/transfer/related`: what the export would bring in, so the owner can choose. */
export const TransferRelated = z.strictObject({
  entities: z.array(TransferRelatedEntity),
  readings: z.int().min(0),
  attachments: z.int().min(0),
  /** Client sessions (`kind: session`) in which the entry appears: never carried in a transfer (ADR-0117). */
  sessions_excluded: z.int().min(0).default(0),
});
export type TransferRelated = z.infer<typeof TransferRelated>;

export const TransferChoice = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('bring') }),
  z.strictObject({ mode: z.literal('placeholder'), name: PlaceholderName }),
]);
export type TransferChoice = z.infer<typeof TransferChoice>;

/**
 * `POST /api/entities/:id/transfer/export`. A related entry with no choice becomes a placeholder named with its
 * pseudonym: nothing real leaves unless the owner says so.
 */
export const TransferExportRequest = z.strictObject({
  include_readings: z.boolean().default(true),
  related: z.record(Id, TransferChoice).default({}),
});
export type TransferExportRequest = z.input<typeof TransferExportRequest>;
