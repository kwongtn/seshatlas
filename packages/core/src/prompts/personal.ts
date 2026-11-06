// The person's own prompt pack `user-prompts` (SPEC §6.7, §10.3, ADR-0041): blocks and template versions the
// person wrote, kept in the database (one document per user) and shown beside the installed prompt packs.
// Pure schemas, ids and the draft shape; the server stores and serves them.
import { z } from 'zod';
import { BlockId, Locale, TemplateId, Timestamp } from '../domain/common.js';
import { BundleToggles, BundleVariant } from '../domain/export.js';
import { PersonalLimits, TemplateDraft } from './draft.js';

export const PERSONAL_PROMPTS_PACK_ID = 'user-prompts';
export const PERSONAL_PROMPTS_PACK_VERSION = '1.0.0';
export const PERSONAL_PROMPTS_PACK_REF = `${PERSONAL_PROMPTS_PACK_ID}@${PERSONAL_PROMPTS_PACK_VERSION}`;

const PromptCategory = z.enum(['persona', 'method', 'context', 'question', 'output', 'guardrail']);
const text = (max: number) => z.string().min(1).max(max);
const i18n = (max: number) =>
  z.record(Locale, text(max)).refine((o) => Object.keys(o).length > 0, 'Needs some text');

export const PersonalBlockInput = z.strictObject({
  category: PromptCategory,
  title: i18n(200),
  body: i18n(PersonalLimits.body_chars),
  methods: z
    .array(z.string().regex(/^[a-z][a-z0-9-]*$/))
    .max(20)
    .optional(),
});
export type PersonalBlockInput = z.infer<typeof PersonalBlockInput>;

export const PersonalTemplateInput = z.strictObject({
  name: i18n(200),
  description: i18n(1000).optional(),
  ...TemplateDraft.shape,
  defaults: z
    .strictObject({ toggles: BundleToggles.optional(), variant: BundleVariant.optional() })
    .optional(),
});
export type PersonalTemplateInput = z.infer<typeof PersonalTemplateInput>;

const stamps = { created_at: Timestamp, updated_at: Timestamp, deleted_at: Timestamp.nullable() };
export const PersonalBlock = z.strictObject({
  id: BlockId,
  ...PersonalBlockInput.shape,
  ...stamps,
});
export type PersonalBlock = z.infer<typeof PersonalBlock>;
/** One saved version; editing a template adds the next version and keeps the earlier ones (exports name them). */
export const PersonalTemplate = z.strictObject({
  id: TemplateId,
  version: z.int().min(1),
  ...PersonalTemplateInput.shape,
  ...stamps,
});
export type PersonalTemplate = z.infer<typeof PersonalTemplate>;

/** The stored document, the API view of it and the mirror's `personal_prompts`. */
export const PersonalPrompts = z.strictObject({
  blocks: z.array(PersonalBlock).max(PersonalLimits.blocks),
  templates: z.array(PersonalTemplate).max(PersonalLimits.templates),
});
export type PersonalPrompts = z.infer<typeof PersonalPrompts>;

export const PersonalKind = z.enum(['blocks', 'templates']);
export type PersonalKind = z.infer<typeof PersonalKind>;
/** Trash state of one block, or of every version of one template. */
export const PersonalDeleteState = z.strictObject({
  id: z.string(),
  deleted_at: Timestamp.nullable(),
});
export type PersonalDeleteState = z.infer<typeof PersonalDeleteState>;
