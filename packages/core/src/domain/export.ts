// Bundle options, prompt provenance and ExportRecord (SPEC §5.10, §5.13, §10.1, §10.5).
import { z } from 'zod';
import { Id } from '../ids.js';
import { TemplateDraft } from '../prompts/draft.js';
import { BlockId, BundleHash, PackRef, ruleIssue, TemplateId, Timestamp } from './common.js';
import { ReadingFilter } from './filter.js';

export const RedactionProfile = z.enum(['none', 'pseudonymize', 'strip']);
export type RedactionProfile = z.infer<typeof RedactionProfile>;
export const BundleVariant = z.enum(['full', 'minimal', 'continue', 'history']);
export type BundleVariant = z.infer<typeof BundleVariant>;

/** Section toggles (SPEC §10.1, §11.3 `get_context_bundle`). Omitted toggles take the template default. */
export const BundleToggles = z.strictObject({
  deck_meanings: z.boolean().optional(),
  spread_meanings: z.boolean().optional(),
  orientation_hints: z.boolean().optional(),
  querent: z.boolean().optional(),
  entities: z.boolean().optional(),
  history: z.int().min(0).max(20).optional(),
  astro: z.boolean().optional(),
  charts: z.boolean().optional(),
});
export type BundleToggles = z.infer<typeof BundleToggles>;

export const bundleOptionsShape = {
  variant: BundleVariant.default('full'),
  /** Default: settings `bundle_defaults.template_id`, then the method's default template. */
  template_id: TemplateId.optional(),
  /** Default: the newest installed version of the template. */
  template_version: z.int().min(1).optional(),
  /** The composer's unsaved edits to the template's blocks, order and variables (SPEC §10.3); `prompt_ref.blocks` records what ran. */
  template_draft: TemplateDraft.optional(),
  toggles: BundleToggles.default({}),
  /** Default: settings `bundle_defaults.max_tokens`. */
  max_tokens: z.int().min(500).max(60_000).optional(),
  /** A floor: the effective profile is the strictest of this, the destination default and consents. */
  redaction_profile: RedactionProfile.optional(),
  /** `continue`: the new follow-up question. */
  question: z.string().trim().min(1).max(2000).optional(),
  /** `continue`: the accepted interpretation to recap (default: the latest). */
  interpretation_id: Id.optional(),
  /** `history`: which readings (default: same querent, tags or entities). */
  history_filter: ReadingFilter.optional(),
};

export function bundleOptionsRules(
  o: { variant: BundleVariant; question?: string | undefined },
  ctx: z.RefinementCtx,
) {
  if (o.variant === 'continue' && !o.question)
    ruleIssue(ctx, 'QUESTION_REQUIRED', 'The continue variant needs a follow-up question', [
      'question',
    ]);
}

/** What the person chose when rendering a bundle (`bundle-preview` body). */
export const BundleOptions = z.strictObject(bundleOptionsShape).superRefine(bundleOptionsRules);
export type BundleOptions = z.input<typeof BundleOptions>;

/** Provenance of a rendered bundle (SPEC §5.10 `prompt_ref`). Toggles are the effective, resolved set. */
export const PromptRef = z.strictObject({
  template_id: TemplateId,
  template_version: z.int().min(1),
  blocks: z.array(BlockId),
  toggles: BundleToggles,
  redaction_profile: RedactionProfile,
  bundle_hash: BundleHash,
  bundle_variant: BundleVariant,
});
export type PromptRef = z.infer<typeof PromptRef>;

export const ExportDestination = z.union([
  z.enum(['clipboard', 'file']),
  z.templateLiteral(['mcp:', z.string().min(1)]),
]);
export type ExportDestination = z.infer<typeof ExportDestination>;

/**
 * A copy of an entity's birth chart as Markdown (ADR-0050) or a picture of it as a file (ADR-0071): what left, never its
 * text or drawing. The `bundle_hash` of the record is the SHA-256 of the copied Markdown or of the file's bytes.
 */
export const ChartRef = z.strictObject({
  kind: z.literal('entity_chart'),
  providers: z.array(z.string()),
  as_of: z.iso.date(),
  language: z.enum(['zh-CN', 'zh-TW', 'en']),
  // A picture that left as a file (ADR-0071). All optional, so a record of a copy (ADR-0050) stays valid. Never the picture.
  format: z.enum(['svg', 'png']).optional(),
  /**
   * The chart kind drawn: the Western wheel, the 紫微 palaces, the 八字 pillars or the 八字 sky ring, and (MM.5f) the North or South
   * Indian square picture of the Vedic chart. A record is stored JSON: an OLDER build cannot read a record that names a kind it
   * does not have (the enum refuses it), so after a downgrade the records of the two Vedic kinds fail to parse; the owner approved
   * widening this list (docs/handoffs/mm-5f-status.md question 4, ADR of MM.5f).
   */
  view: z
    .enum(['western', 'ziwei', 'bazi-pillars', 'bazi-sky', 'vedic-north', 'vedic-south'])
    .optional(),
  /**
   * The chart style pack the picture was drawn in (M7.7): `<id>@<version>`, or `default` when no style pack was installed. It is any
   * pack ref the installer accepts (`kwongtn/my-look@1.0.0-RC1+b5`): a narrower pattern here made one export with such a pack break
   * every read of the record, and the record cannot be removed (O2).
   */
  style: z.union([z.literal('default'), PackRef]).optional(),
  /** `live` text or `outlined` (M7.6). */
  text_mode: z.enum(['live', 'outlined']).optional(),
  theme: z.enum(['light', 'dark', 'print']).optional(),
  header: z.enum(['minimal', 'label', 'full']).optional(),
});
export type ChartRef = z.infer<typeof ChartRef>;

/**
 * Every bundle that leaves the system (P7). Adds `reading_revision` and `prompt_ref` to SPEC §5.13 so
 * a pasted answer inherits its provenance by naming the export it answers (ADR-0003).
 */
export const ExportRecord = z.object({
  id: Id,
  reading_id: Id.nullable(),
  reading_revision: z.int().min(1).nullable(),
  entity_ids: z.array(Id),
  variant: BundleVariant,
  redaction_profile: RedactionProfile,
  destination: ExportDestination,
  bundle_hash: BundleHash,
  bytes: z.int().min(0),
  prompt_ref: PromptRef.nullable(),
  /** Set for a copied birth chart (no reading, no prompt); absent or null for a bundle. */
  chart_ref: ChartRef.nullable().optional(),
  created_at: Timestamp,
});
export type ExportRecord = z.infer<typeof ExportRecord>;
