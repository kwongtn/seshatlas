// Diagram pack responses (CP phase 3, ADR-0134 items 6 and 7): what the pack list, the import review and the audit event of an
// import carry. A diagram pack is a method pack with `adapter: chart-diagram`; nothing here holds a payload, a drawing or a template.
// The pack's own strings (name, credits) are shown as the pack gives them; `diagramImportReview` (chartviz/diagram-pack/review.ts) builds
// the review from the files, `diagramAck` the audit detail.
import { z } from 'zod';
import {
  CREDIT_USE,
  CREDIT_WHAT,
  DIAGRAM_DENSITIES,
  DIAGRAM_LIMITS,
  DIAGRAM_PROVIDERS,
  DIAGRAM_RESPONSIBILITY_KEY,
} from '../../chartviz/diagram-pack/types.js';
import { BundleHash, Locale, PackId, PackIdOrRef, Semver, Timestamp } from '../../domain/common.js';
import { DiagramKindId } from '../../domain/settings.js';
import { AppError, type ProblemDetail } from '../../errors.js';
import { DEFAULT_PACK_LIMITS } from '../../packs/files.js';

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
  /**
   * Whether the zip is a diagram pack at all (a method pack with `adapter: chart-diagram`). It is only a choice of screen for the import
   * dialog: `false` means the ordinary import flow applies (a deck, a spread, a zip that does not read), and the `problems` then say why the
   * zip is not a diagram pack for a person to read. The server's own gate on the import does not depend on it.
   */
  diagram: z.boolean(),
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

// ---- the routes (CP phase 3, ADR-0134 items 6 and 7; routes-diagrams.ts) --------------------------------------------------------------

/** `GET /api/chart-diagrams`: every installed, enabled, newest-version `chart-diagram` pack. */
export const DiagramPackList = z.strictObject({ items: z.array(DiagramPackSummary) });
export type DiagramPackList = z.infer<typeof DiagramPackList>;

/** `POST /api/chart-diagrams/validate`: the zip of a diagram pack. */
export const DiagramValidateBody = z.strictObject({ file: z.file().min(1) });

/** `GET /api/chart-diagrams/:ref`: a pack id (its newest installed version) or an `id@version`, as `GET /api/methods/:ref/data` takes it. */
export const DiagramRefParams = z.strictObject({ ref: PackIdOrRef });

/**
 * What the file view of one pack holds at most: the pack's own files are `diagram.yaml`, `art.yaml` and up to `DIAGRAM_LIMITS.samples`
 * samples, each at most the pack reader's text cap (`DEFAULT_PACK_LIMITS.maxTextFileBytes`, 4 MiB; the loader's own caps are far
 * below it: 256 KiB of art, 256 KiB of JSON a sample). The three example packs are under 100 KB in all.
 */
export const DIAGRAM_FILES_LIMITS = {
  files: 2 + DIAGRAM_LIMITS.samples,
  bytesPerFile: DEFAULT_PACK_LIMITS.maxTextFileBytes,
} as const;

/**
 * `GET /api/chart-diagrams/:ref`: what the browser needs to draw the pack's picture from a chart payload with the same engine the server
 * uses. `files` holds the TEXT of the pack's own `data:` files, keyed as the method pack writes them: `./diagram.yaml`, `./art.yaml`
 * (when the pack has art) and `./samples/<name>.json`. Parse them with `diagramFilesFromText`, then `parseChartDiagram(files, { packId })`.
 * `ATTRIBUTION.md` and a guide are not in it: the credits are in `summary`, and `summary.has_guide` says whether a guide pack serves the
 * pack's terms (a guide pack is its own pack; the format has no guide pointer). `hash` is the pack checksum (`packChecksum`, the form
 * of `ChartRef.pack.hash`), so the page can show which pack drew the picture.
 */
export const DiagramPackFiles = z
  .strictObject({
    summary: DiagramPackSummary,
    hash: BundleHash,
    files: z.record(z.string().max(200), z.string().max(DIAGRAM_FILES_LIMITS.bytesPerFile)),
  })
  .refine((v) => Object.keys(v.files).length <= DIAGRAM_FILES_LIMITS.files, {
    message: `A diagram pack has at most ${DIAGRAM_FILES_LIMITS.files} files`,
    path: ['files'],
  });
export type DiagramPackFiles = z.infer<typeof DiagramPackFiles>;

// ---- the refusals -------------------------------------------------------------------------------------------------------------------

/** Why a diagram pack cannot draw a picture asked for: `DIAGRAM_PACK_UNKNOWN`'s `detail`, and nothing else. */
export const DIAGRAM_PACK_REASONS = [
  'not_installed',
  'disabled',
  'invalid',
  'incompatible',
] as const;
export type DiagramPackReason = (typeof DIAGRAM_PACK_REASONS)[number];

/** The 422 for a pack kind whose pack cannot draw it. Never a fallback to another picture. The one finding points at `/body/chart`. */
export function diagramPackUnknown(reason: DiagramPackReason): AppError {
  const errors: ProblemDetail[] = [
    { code: 'DIAGRAM_PACK_UNKNOWN', detail: reason, pointer: '/body/chart' },
  ];
  return new AppError('DIAGRAM_PACK_UNKNOWN', { detail: reason, errors });
}

/** The reason of a `DIAGRAM_PACK_UNKNOWN` problem (the web reads it), or null for any other error or an unknown word. */
export function diagramPackReason(error: {
  code: string;
  detail?: string | undefined;
}): DiagramPackReason | null {
  return error.code === 'DIAGRAM_PACK_UNKNOWN' &&
    (DIAGRAM_PACK_REASONS as readonly (string | undefined)[]).includes(error.detail)
    ? (error.detail as DiagramPackReason)
    : null;
}
