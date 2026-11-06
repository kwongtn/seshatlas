// LLM loop responses (SPEC §10, M2): bundle rendering, exports, paste-back, follow-ups, open loops.
import { z } from 'zod';
import { BundleSidecar } from '../../bundle/sidecar.js';
import { BundleHash, Timestamp } from '../../domain/common.js';
import { ReadingKind } from '../../domain/enums.js';
import {
  bundleOptionsRules,
  bundleOptionsShape,
  ExportRecord,
  PromptRef,
  RedactionProfile,
} from '../../domain/export.js';
import { Author } from '../../domain/interpretation.js';
import { FollowUp, Prediction } from '../../domain/prediction.js';
import { Id } from '../../ids.js';
import { InterpretationView, page } from './readings.js';

/** The JSON sidecar (`seshatlas/bundle/v1`): the bundle module's own schema (schemas/bundle.v1.json). */
export const BundleJson = BundleSidecar;

/** A rendered bundle. Preview writes no ExportRecord; nothing has left the system yet. */
export const BundleRender = z.object({
  markdown: z.string(),
  json: BundleJson,
  bundle_hash: BundleHash,
  token_estimate: z.int().min(0),
  token_budget: z.int().min(0),
  /** What the budget trimmed, in trimming order (also stated in the bundle header). */
  trimmed: z.array(z.string()),
  /** Unresolved variables or blocks (`⟨missing: name⟩`), consent notes. */
  warnings: z.array(z.string()),
  /** The effective profile after max(destination default, request, consents). */
  redaction_profile: RedactionProfile,
  prompt_ref: PromptRef,
  /** Every `{{variable}}` the rendered prompt blocks used; `missing` ones show as `⟨missing: name⟩` (SPEC §10.3). */
  variables: z.array(
    z.object({
      name: z.string(),
      missing: z.boolean(),
      /** Why a chart variable (`ziwei.*`, `bazi.*`, `western.*`) is missing: a `ChartReason`, `no_querent_entity` or `redaction_profile` (ADR-0047). */
      reason: z.string().optional(),
    }),
  ),
});
export type BundleRender = z.infer<typeof BundleRender>;

/** `POST /api/readings/:id/exports`: render and record in one step (P7). */
export const ExportBody = z
  .strictObject({
    ...bundleOptionsShape,
    destination: z.enum(['clipboard', 'file']),
    /** `markdown_json`: the Markdown followed by the sidecar in a fenced `json` block. */
    format: z.enum(['markdown', 'markdown_json', 'json']).default('markdown'),
  })
  .superRefine(bundleOptionsRules);
export type ExportBody = z.input<typeof ExportBody>;

export const ExportResult = z.object({
  export_record: ExportRecord,
  /** Exactly the text to copy or save; `export_record.bytes` is its UTF-8 length. */
  content: z.string(),
  content_type: z.enum(['text/markdown', 'application/json']),
  filename: z.string(),
  bundle_hash: BundleHash,
});
export type ExportResult = z.infer<typeof ExportResult>;

/** Paste-back result: the interpretation and the predictions its trailer created (accepted only). */
export const CreatedInterpretation = z.object({
  interpretation: InterpretationView,
  predictions: z.array(Prediction),
});
export type CreatedInterpretation = z.infer<typeof CreatedInterpretation>;

/** A follow-up and the prediction whose status it set, if any. */
export const FollowUpResult = z.object({ followup: FollowUp, prediction: Prediction.nullable() });
export type FollowUpResult = z.infer<typeof FollowUpResult>;

export const OpenLoopItem = z.object({
  prediction: Prediction,
  reading: z.object({
    id: Id,
    kind: ReadingKind,
    occurred_at: Timestamp,
    tz: z.string(),
    question: z.string(),
  }),
  author: Author,
});
export type OpenLoopItem = z.infer<typeof OpenLoopItem>;
export const OpenLoopPage = page(OpenLoopItem);

export const MirrorExportResult = z.object({
  /** Relative to the data dir. */
  path: z.string(),
  exported_at: Timestamp,
  counts: z.object({
    readings: z.int().min(0),
    entities: z.int().min(0),
    packs: z.int().min(0),
    attachments: z.int().min(0),
    tombstones: z.int().min(0),
  }),
});
export type MirrorExportResult = z.infer<typeof MirrorExportResult>;
