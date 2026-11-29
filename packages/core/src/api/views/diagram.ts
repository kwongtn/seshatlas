// Diagram pack responses (CP phase 3, ADR-0134 items 6 and 7): what the pack list, the import review and the audit event of an
// import carry. A diagram pack is a method pack with `adapter: chart-diagram`; nothing here holds a payload, a drawing or a template.
// The pack's own strings (name, credits) are shown as the pack gives them; `diagramImportReview` (chartviz/diagram-pack/review.ts) builds
// the review from the files, `diagramAck` the audit detail.
import { z } from 'zod';
import {
  CREDIT_USE,
  CREDIT_WHAT,
  DIAGRAM_DENSITIES,
  DIAGRAM_PROVIDERS,
  DIAGRAM_RESPONSIBILITY_KEY,
} from '../../chartviz/diagram-pack/types.js';
import { BundleHash, Locale, PackId, Semver, Timestamp } from '../../domain/common.js';
import { DiagramKindId } from '../../domain/settings.js';

/** A name as the pack gives it: one line, or locale -> line. */
export const DiagramText = z.union([z.string(), z.record(Locale, z.string())]);
export type DiagramText = z.infer<typeof DiagramText>;

/** One credit of a pack, every field the import review shows (what, licence, author, source, attribution, use). */
export const DiagramCreditView = z.strictObject({
  what: z.enum(CREDIT_WHAT),
  licence: z.string().max(200),
  author: z.string().max(120),
  source: z.string().max(300).exactOptional(),
  attribution: z.string().max(200),
  use: z.enum(CREDIT_USE),
});
export type DiagramCreditView = z.infer<typeof DiagramCreditView>;

/** A declared option of a pack: a word out of `values`, with a `default` (what the export dialog offers). */
export const DiagramOptionView = z.strictObject({
  name: z.string().max(20),
  values: z.array(z.string().max(20)).max(8),
  default: z.string().max(20),
});
export type DiagramOptionView = z.infer<typeof DiagramOptionView>;

/** A picture a pack draws: its kind id, its name as the pack gives it, the options and densities the export dialog offers. */
export const DiagramKindView = z.strictObject({
  kind: DiagramKindId,
  label: DiagramText,
  options: z.array(DiagramOptionView).max(4),
  densities: z.array(z.enum(DIAGRAM_DENSITIES)),
});
export type DiagramKindView = z.infer<typeof DiagramKindView>;

/**
 * An installed diagram pack, or a pack under review (`installed_at` null, `enabled` false). `use` is `personal` when any credit is
 * (the mirror would skip such a pack, and the picker says so), `shareable` its opposite.
 */
export const DiagramPackSummary = z.strictObject({
  id: PackId,
  version: Semver,
  name: DiagramText,
  provider: z.enum(DIAGRAM_PROVIDERS),
  kinds: z.array(DiagramKindView).max(8),
  credits: z.array(DiagramCreditView).max(16),
  shareable: z.boolean(),
  use: z.enum(CREDIT_USE),
  reads_place: z.boolean(),
  installed_at: Timestamp.nullable(),
  enabled: z.boolean(),
  /** An imported guide pack serves this pack's terms (the (i) buttons). */
  has_guide: z.boolean(),
});
export type DiagramPackSummary = z.infer<typeof DiagramPackSummary>;

/** A finding that refuses the pack: the loader's stable class and its plain sentence (no payload content in it). */
export const DiagramProblem = z.strictObject({
  code: z.literal('SCHEMA'),
  file: z.string().max(300),
  message: z.string().max(600),
});
export type DiagramProblem = z.infer<typeof DiagramProblem>;

/** The three families of the P2 lint (guides/p2-words.ts). */
export const DIAGRAM_P2_CATEGORIES = ['second-person', 'predictive', 'value'] as const;

/** A warning of the P2 lint over the pack's strings: where it is (file and pointer), the family and the word found; never the string. */
export const DiagramWarning = z.strictObject({
  code: z.literal('DIAGRAM_P2_LINT'),
  file: z.string().max(300),
  /** RFC 6901 pointer into the file, e.g. `/nodes/3/text`. */
  pointer: z.string().max(300),
  category: z.enum(DIAGRAM_P2_CATEGORIES),
  word: z.string().max(80),
  text: z.string().max(300),
});
export type DiagramWarning = z.infer<typeof DiagramWarning>;

/**
 * What the import dialog shows before anything is stored. A refused pack has `problems`, no `summary` and nothing else of the pack.
 * `needs_ack` is always true: the importer ticks "the importer is responsible for having the right to use and store it"
 * (`responsibility` is the key of that sentence) before the server imports; the acknowledgement is stored as `DiagramAck`.
 */
export const DiagramImportReview = z.strictObject({
  ok: z.boolean(),
  id: z.string().max(100),
  problems: z.array(DiagramProblem).max(200),
  warnings: z.array(DiagramWarning).max(100),
  summary: DiagramPackSummary.nullable(),
  responsibility: z.literal(DIAGRAM_RESPONSIBILITY_KEY),
  needs_ack: z.literal(true),
});
export type DiagramImportReview = z.infer<typeof DiagramImportReview>;

/**
 * The detail of the audit event of an import: which pack (id, version, hash), what the credits said about licence and use, and that
 * the importer acknowledged. Nothing else, and no pack text.
 */
export const DiagramAck = z.strictObject({
  id: PackId,
  version: Semver,
  hash: BundleHash,
  credits: z
    .array(
      z.strictObject({
        what: z.enum(CREDIT_WHAT),
        licence: z.string().max(200),
        use: z.enum(CREDIT_USE),
      }),
    )
    .max(16),
  acknowledged: z.literal(true),
});
export type DiagramAck = z.infer<typeof DiagramAck>;
