// The personal annotation layer (ADR-0043): the person's own wording, note and review flag on any piece of pack
// content, kept in the database next to the packs, never in them (P9). `GET/PUT /api/annotations`.
import { z } from 'zod';
import { oneLineName } from '../../annotations/names.js';
import { CardKey, Locale, PackId, PositionKey, Timestamp } from '../../domain/common.js';
import { Id } from '../../ids.js';

export const ANNOTATION_KINDS = [
  'card',
  'deck',
  'spread',
  'position',
  'hexagram',
  'trigram',
  'method',
] as const;
export const AnnotationKind = z.enum(ANNOTATION_KINDS);
export type AnnotationKind = z.infer<typeof AnnotationKind>;

export const ReviewState = z.enum(['none', 'needs_review', 'approved']);
export type ReviewState = z.infer<typeof ReviewState>;

/** `ref` of a whole pack (deck, spread, method). */
export const PACK_REF = '-';

export const ANNOTATION_LIMITS = { name: 200, note: 4000, review_note: 500 } as const;

const REF_BY_KIND: Record<AnnotationKind, z.ZodType<string>> = {
  card: CardKey,
  position: PositionKey,
  hexagram: z.string().regex(/^(?:[1-9]|[1-5]\d|6[0-4])$/, 'A King Wen number from 1 to 64'),
  trigram: z.string().regex(/^[a-z][a-z0-9-]{0,30}$/, 'Invalid trigram key'),
  deck: z.literal(PACK_REF),
  spread: z.literal(PACK_REF),
  method: z.literal(PACK_REF),
};

/** Whether `ref` is a valid reference for `kind` (`-` for the pack itself). */
export const validRef = (kind: AnnotationKind, ref: string) =>
  REF_BY_KIND[kind].safeParse(ref).success;

const text = (max: number) => z.string().max(max);
const clean = (s: string | null | undefined) =>
  s === undefined || s === null || s.trim() === '' ? null : s;

/** The target and the content, as written. Blank text is stored as absent. */
const fields = {
  kind: AnnotationKind,
  pack_id: PackId,
  ref: z.string().min(1).max(64),
  /** The language the wording is for; null = every language. */
  locale: Locale.nullable().default(null),
  name: text(ANNOTATION_LIMITS.name).nullable().default(null),
  note: text(ANNOTATION_LIMITS.note).nullable().default(null),
  review: ReviewState.default('none'),
  review_note: text(ANNOTATION_LIMITS.review_note).nullable().default(null),
};

/** `PUT /api/annotations`: create or replace the annotation of one (kind, pack, ref, locale). */
export const AnnotationInput = z
  .strictObject(fields)
  .superRefine((a, ctx) => {
    if (!validRef(a.kind, a.ref))
      ctx.addIssue({ code: 'custom', path: ['ref'], message: `Invalid ref for ${a.kind}` });
  })
  .transform((a) => ({
    ...a,
    name: a.name === null ? null : oneLineName(a.name) || null,
    note: clean(a.note),
    review_note: clean(a.review_note),
  }));
export type AnnotationInput = z.input<typeof AnnotationInput>;
export type AnnotationData = z.output<typeof AnnotationInput>;

export const AnnotationView = z.object({
  id: Id,
  kind: AnnotationKind,
  pack_id: PackId,
  ref: z.string(),
  locale: Locale.nullable(),
  name: z.string().nullable(),
  note: z.string().nullable(),
  review: ReviewState,
  review_note: z.string().nullable(),
  /** The pack's own name for the target, for lists; null when the pack is not installed. */
  label: z.string().nullable(),
  created_at: Timestamp,
  updated_at: Timestamp,
  /** Set while the annotation is deleted (it can be restored). */
  deleted_at: Timestamp.nullable(),
});
export type AnnotationView = z.infer<typeof AnnotationView>;

/** `GET /api/annotations`: the person's live annotations, filtered. */
export const AnnotationQuery = z.strictObject({
  pack_id: PackId.optional(),
  kind: AnnotationKind.optional(),
  ref: z.string().min(1).max(64).optional(),
  locale: Locale.optional(),
  review: ReviewState.optional(),
});
export type AnnotationQuery = z.infer<typeof AnnotationQuery>;

export const AnnotationList = z.object({ items: z.array(AnnotationView) });
export type AnnotationList = z.infer<typeof AnnotationList>;

export const AnnotationDeleted = z.object({ id: Id, deleted_at: Timestamp });
export type AnnotationDeleted = z.infer<typeof AnnotationDeleted>;

/** The stored row without the owner: what the mirror keeps (hostile files are held to the same limits as the API). */
export const AnnotationRecord = z
  .object({
    id: Id,
    kind: AnnotationKind,
    pack_id: PackId,
    ref: z.string().min(1).max(64),
    locale: Locale.nullable(),
    name: text(ANNOTATION_LIMITS.name).nullable(),
    note: text(ANNOTATION_LIMITS.note).nullable(),
    review: ReviewState,
    review_note: text(ANNOTATION_LIMITS.review_note).nullable(),
    created_at: Timestamp,
    updated_at: Timestamp,
    deleted_at: Timestamp.nullable(),
  })
  .superRefine((a, ctx) => {
    if (!validRef(a.kind, a.ref))
      ctx.addIssue({ code: 'custom', path: ['ref'], message: `Invalid ref for ${a.kind}` });
  })
  .transform((a) => ({ ...a, name: a.name === null ? null : oneLineName(a.name) || null }));
export type AnnotationRecord = z.infer<typeof AnnotationRecord>;
