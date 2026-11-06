// Interpretation (SPEC §5.10, §8.6, P2, P10). The app never writes interpretation text; it stores what
// a person wrote or pasted. Only `accepted` interpretations are read by any surface.
import { z } from 'zod';
import { Id } from '../ids.js';
import { Locale, Markdown, Rating, Timestamp } from './common.js';
import { InterpretationChannel, InterpretationStatus } from './enums.js';
import { PromptRef } from './export.js';
import { Trailer } from './trailer.js';

/** Lowercase provider id as the person picks it (`anthropic`, `openai`, `google`, `local`). */
export const ProviderId = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/, 'Invalid provider id');
/** Model id as the provider names it (`claude-fable-5-1`, `llama3.1:8b`, `org/model`). */
export const ModelId = z.string().regex(/^[A-Za-z0-9][\w.:/@+-]{0,127}$/, 'Invalid model id');

export const Author = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('human'), name: z.string().min(1).max(100) }),
  z.strictObject({
    type: z.literal('llm'),
    name: z.string().min(1).max(100),
    provider: ProviderId,
    model: ModelId,
    /** The MCP client that delivered it (M4); null for pasted text. */
    client_id: z.string().min(1).max(200).nullable(),
  }),
]);
export type Author = z.infer<typeof Author>;

export const Interpretation = z.object({
  id: Id,
  reading_id: Id,
  /** The reading revision this answers; older than the reading's revision means "stale" in the UI. */
  reading_revision: z.int().min(1),
  author: Author,
  channel: InterpretationChannel,
  status: InterpretationStatus,
  status_changed_at: Timestamp.nullable(),
  /** As written or received, with the trailer removed into `structured`. */
  body_markdown: z.string(),
  structured: Trailer.nullable(),
  /** Why a trailer that was found did not validate (SPEC §10.2 rule 2); the text is saved anyway. */
  trailer_error: z.string().nullable(),
  prompt_ref: PromptRef.nullable(),
  /** BCP 47; `und` when undetermined. */
  language: z.string(),
  rating: Rating.nullable(),
  created_at: Timestamp,
  updated_at: Timestamp,
  deleted_at: Timestamp.nullable(),
});
export type Interpretation = z.infer<typeof Interpretation>;

const Body = Markdown.refine((s) => s.trim().length > 0, {
  message: 'The text is empty',
  params: { code: 'BODY_REQUIRED' },
});

/**
 * `POST /api/readings/:id/interpretations`. `manual`: the person's own text (author = the user).
 * `paste`: the full text as pasted, trailer included; the server extracts the trailer and, when
 * `export_record_id` is given, copies that export's revision and prompt provenance. `mcp` is not a
 * REST channel.
 */
export const CreateInterpretation = z.discriminatedUnion('channel', [
  z.strictObject({
    channel: z.literal('manual'),
    body_markdown: Body,
    language: Locale.optional(),
  }),
  z.strictObject({
    channel: z.literal('paste'),
    body_markdown: Body,
    author: z.strictObject({
      provider: ProviderId,
      model: ModelId,
      /** Display name; defaults to the model id. */
      name: z.string().trim().min(1).max(100).optional(),
    }),
    language: Locale.optional(),
    export_record_id: Id.nullable().optional(),
  }),
]);
export type CreateInterpretation = z.input<typeof CreateInterpretation>;

/** `PATCH /api/interpretations/:id`. `body_markdown` only for `manual` (else INTERPRETATION_IMMUTABLE). */
export const PatchInterpretation = z
  .strictObject({
    rating: Rating.nullable().optional(),
    language: Locale.optional(),
    body_markdown: Body.optional(),
  })
  .refine((p) => Object.keys(p).length > 0, {
    message: 'Nothing to change',
    params: { code: 'PATCH_EMPTY' },
  });
export type PatchInterpretation = z.input<typeof PatchInterpretation>;

/**
 * P10: a person typing or pasting is the human act, so `manual` and `paste` start `accepted`; text an
 * agent delivers (`mcp`) waits as `pending` until the person accepts it. Not configurable; a new
 * channel fails to compile here until someone decides.
 */
export function initialInterpretationStatus(
  channel: InterpretationChannel,
): Extract<InterpretationStatus, 'accepted' | 'pending'> {
  switch (channel) {
    case 'manual':
    case 'paste':
      return 'accepted';
    case 'mcp':
      return 'pending';
  }
}
