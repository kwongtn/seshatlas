// JSON sidecar `seshatlas/bundle/v1` (SPEC §10.1): the bundle's sections as data, after redaction and
// trimming. `schemas/bundle.v1.json` is generated from this schema (ADR-0002); a test fails when stale.
import { z } from 'zod';
import { BundleHash } from '../domain/common.js';
import { BundleToggles, BundleVariant, RedactionProfile } from '../domain/export.js';
import { BUNDLE_SCHEMA_ID } from './constants.js';

const Str = z.string();
const Maybe = z.string().nullable();
const Count = z.int().min(0);

const EntitySidecar = z.strictObject({
  id: Str,
  /** As redacted: name, pseudonym or role word. */
  name: Str,
  type: Str,
  relationship: Maybe,
  summary: Maybe,
  birth: Maybe,
  stories: z.array(z.strictObject({ date: Str, text: Str })),
});

const ContextSidecar = z.strictObject({ provider_version: Str, text: Str });

const TarotFactsSidecar = z.strictObject({
  positions: Count,
  majors: Count,
  minors: Count,
  courts: Count,
  unknown: Count,
  majors_ratio: z.number().min(0).max(1),
  suits: z.array(z.strictObject({ suit: Str, count: Count })),
  elements: z.array(z.strictObject({ element: Str, count: Count })),
  missing_suits: z.array(Str),
  repeated_numbers: z.array(z.strictObject({ number: z.int(), count: Count, suits: z.array(Str) })),
  orientations: z.array(z.strictObject({ key: Str, count: Count })),
  extra_majors: z.array(z.strictObject({ role: Str, count: Count })),
});

/** Facts of any other adapter: its own fields beside the adapter id (documented in ADR-0037). */
const MethodFactsSidecar = z.looseObject({ adapter: Str });

export const BundleSidecar = z.strictObject({
  schema: z.literal(BUNDLE_SCHEMA_ID),
  renderer_version: Str,
  variant: BundleVariant,
  /** Null for the `history` variant. Ids are null when dates are coarsened (UUIDv7 holds a time). */
  reading: z
    .strictObject({
      id: Maybe,
      short_id: Maybe,
      kind: Str,
      method: Str,
      /** RFC 3339, or `YYYY-MM` when coarsened. */
      occurred_at: Str,
      tz: Str,
      location: z
        .strictObject({
          name: Str.optional(),
          lat: z.number().optional(),
          lon: z.number().optional(),
        })
        .nullable(),
      querent: z.strictObject({ type: z.enum(['self', 'entity', 'anonymous']), label: Maybe }),
      question: Str,
      question_category: Maybe,
      context_notes: Str,
      tags: z.array(Str),
      revision: z.int().min(1),
      deck_ref: Maybe,
      spread_ref: Maybe,
    })
    .nullable(),
  deck: z.strictObject({ ref: Str, name: Str, orientation: Str }).nullable(),
  spread: z
    .strictObject({
      ref: Str,
      name: Str,
      positions: z.array(z.strictObject({ key: Str, order: z.int(), label: Str, meaning: Maybe })),
    })
    .nullable(),
  /** Positions in table order, then extras by sequence. */
  placements: z.array(
    z.strictObject({
      placement_id: Maybe,
      role: Str,
      sequence: z.int(),
      position_key: Maybe,
      position_label: Maybe,
      card_ref: Str,
      card_name: Maybe,
      card_name_en: Maybe,
      canonical: Maybe,
      orientation_key: Str,
      orientation_label: Maybe,
      rotation_deg: z.number(),
      face_down: z.boolean(),
      deck_override: Maybe,
      clarifies: Maybe,
      note: Maybe,
    }),
  ),
  /** Keyed by placement `sequence`. */
  meanings: z.record(
    Str,
    z.strictObject({
      card_ref: Str,
      keywords: z.array(Str),
      text: Maybe,
      orientation_text: Maybe,
      orientation_text_key: Maybe,
      position_text: Maybe,
      hint: Maybe,
      notes: z.array(z.strictObject({ text: Str, layer: Str })),
      sources: z.array(z.strictObject({ field: Str, layer: Str, op: Str })),
    }),
  ),
  facts: z.union([TarotFactsSidecar, MethodFactsSidecar]).nullable(),
  querent: z
    .strictObject({
      type: z.enum(['self', 'entity', 'anonymous']),
      label: Maybe,
      entity: EntitySidecar.nullable(),
    })
    .nullable(),
  entities: z.array(EntitySidecar),
  history: z.array(
    z.strictObject({
      date: Str,
      question: Str,
      spread: Maybe,
      cards: z.array(z.strictObject({ name: Str, orientation_key: Str })),
      outcome: Maybe,
      outcome_text: Maybe,
      rating: z.int().min(1).max(5).nullable(),
    }),
  ),
  /** Keyed by provider id. */
  calendar: z.record(Str, ContextSidecar),
  charts: z.record(Str, ContextSidecar),
  attachments: z.array(z.strictObject({ name: Str, caption: Maybe })),
  previous: z
    .strictObject({ id: Str, date: Str, author: Str, body: Str, summary_only: z.boolean() })
    .nullable(),
  followup_question: Maybe,
  /** Block ids in render order (`prompt_ref.blocks`). */
  instructions: z.array(Str),
  template: z.strictObject({ id: Str, version: z.int().min(1) }),
  toggles: BundleToggles,
  redaction_profile: RedactionProfile,
  token_estimate: Count,
  token_budget: Count,
  trimmed: z.array(Str),
  warnings: z.array(Str),
  bundle_hash: BundleHash,
});
export type BundleSidecar = z.infer<typeof BundleSidecar>;

/** The text of `schemas/bundle.v1.json` (same layout as the Appendix A files). */
export function bundleJsonSchemaText(): string {
  const generated = z.toJSONSchema(BundleSidecar, { target: 'draft-2020-12' });
  const schema = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://seshatlas.local/schemas/bundle.v1.json',
    title: 'Bundle JSON sidecar (generated from Zod; do not edit)',
    ...Object.fromEntries(Object.entries(generated).filter(([k]) => k !== '$schema')),
  };
  return `${JSON.stringify(schema, null, 2)}\n`;
}
