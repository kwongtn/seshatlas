// The composer's unsaved template edits and the limits of the personal prompt pack. Imports nothing from
// `domain/export` so that file can use the draft in `BundleOptions` without an import cycle.
import { z } from 'zod';
import { BlockId } from '../domain/common.js';

export const PersonalLimits = Object.freeze({
  blocks: 300,
  templates: 300,
  template_blocks: 100,
  variables: 50,
  body_chars: 20_000,
  doc_bytes: 1_000_000,
});

/** Variable names a template can define itself: one plain word, as the template engine reads a path. */
export const VariableName = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_-]*$/)
  .max(64);

export const TemplateDraft = z.strictObject({
  blocks: z.array(BlockId).min(1).max(PersonalLimits.template_blocks),
  order_mode: z.enum(['category', 'manual']).default('category'),
  variables: z.record(VariableName, z.string().max(2000)).default({}),
});
export type TemplateDraft = z.infer<typeof TemplateDraft>;
