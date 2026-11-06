// The v1 tool set (SPEC §11.3): names, descriptions, required scopes and input schemas, built from the
// contract's Zod types. The server (apps/server/src/mcp) implements each one; this file is the
// published surface. Nothing here draws, shuffles, picks or suggests a card, and nothing changes the
// status of an interpretation: architecture.test.ts checks every name and description (P1, P10).
import {
  BundleToggles,
  BundleVariant,
  CanonicalKey,
  CardRef,
  EntityChartsQuery,
  IanaTz,
  Id,
  Locale,
  type McpScope,
  MethodId,
  ModelId,
  PackId,
  PackIdOrRef,
  PlacementOrientationKey,
  PositionKey,
  ProviderId,
  TagName,
  TemplateId,
  Timestamp,
} from '@seshatlas/core';
import { z } from 'zod';

export interface ToolSpec {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  /** Every listed scope is required; none = any authenticated client. */
  readonly scopes: readonly McpScope[];
  readonly input: z.ZodObject;
  /** Writes to the journal (only `add_interpretation`, and only as `pending`). */
  readonly writes: boolean;
}

const empty = z.strictObject({});
const limit = (max: number, def: number) => z.int().min(1).max(max).default(def);

const exactlyOne = (o: { card_ref?: string | undefined; canonical?: string | undefined }) =>
  (o.card_ref === undefined) !== (o.canonical === undefined);

export const TOOLS = [
  {
    name: 'get_policy',
    title: 'Usage policy',
    description:
      'Returns the usage policy of this server and a short guide to its data model. Read it once at the start.',
    scopes: [],
    input: empty,
    writes: false,
  },
  {
    name: 'list_decks',
    title: 'List decks',
    description: "Lists the decks installed in the user's journal (id, version, name, card count).",
    scopes: ['packs:read'],
    input: empty,
    writes: false,
  },
  {
    name: 'get_deck',
    title: 'Get a deck',
    description:
      "Returns one deck with its orientation model and its cards (names, canonical keys). Meanings are not included; use get_card for a card's meaning.",
    scopes: ['packs:read'],
    input: z.strictObject({
      deck_id: PackIdOrRef.describe('Deck id (newest version) or pinned ref, e.g. rws-1909@1.0.0'),
    }),
    writes: false,
  },
  {
    name: 'get_card',
    title: 'Get a card meaning',
    description:
      "Returns the resolved meaning of one card: the deck's text, the user's overlays and personal notes, with the layer each part came from. Give card_ref or canonical, not both.",
    scopes: ['packs:read'],
    input: z
      .strictObject({
        card_ref: CardRef.optional().describe('<deck-id>/<card-key>, e.g. rws-1909/cups-03'),
        canonical: CanonicalKey.optional().describe(
          "Alternative to card_ref, e.g. tarot:cups:03; resolved against the user's default deck",
        ),
        orientation_key: PlacementOrientationKey.optional().describe(
          'upright, reversed or a band key; default upright',
        ),
        spread_id: PackId.optional(),
        position_key: PositionKey.optional(),
        locale: Locale.optional(),
        include_overlays: z.boolean().default(true),
      })
      .refine(exactlyOne, { message: 'Give exactly one of card_ref and canonical' }),
    writes: false,
  },
  {
    name: 'list_spreads',
    title: 'List spreads',
    description: 'Lists the installed spreads (id, name, number of positions).',
    scopes: ['packs:read'],
    input: empty,
    writes: false,
  },
  {
    name: 'get_spread',
    title: 'Get a spread',
    description: 'Returns one spread with its positions and what each position means.',
    scopes: ['packs:read'],
    input: z.strictObject({
      spread_id: PackIdOrRef,
      card_count: z.int().min(1).max(200).optional().describe('For line spreads: how many cards'),
    }),
    writes: false,
  },
  {
    name: 'search_readings',
    title: 'Search readings',
    description:
      'Full-text search and filters over the readings the user recorded. Returns compact summaries, newest first, with a cursor for the next page. Only accepted interpretations are searched.',
    scopes: ['readings:read'],
    input: z.strictObject({
      query: z
        .string()
        .max(200)
        .optional()
        .describe('Full-text query over question, notes, interpretations, tags, card names'),
      method: MethodId.optional(),
      deck_id: PackId.optional(),
      spread_id: PackId.optional(),
      canonical: z
        .array(CanonicalKey)
        .max(10)
        .optional()
        .describe('Readings containing all of these canonical cards'),
      querent_entity_id: Id.optional(),
      mentions_entity_id: Id.optional(),
      tags: z.array(TagName).max(10).optional(),
      from: Timestamp.optional(),
      to: Timestamp.optional(),
      has_followup: z.boolean().optional(),
      limit: limit(50, 10),
      cursor: z.string().max(512).optional(),
    }),
    writes: false,
  },
  {
    name: 'get_reading',
    title: 'Get a reading',
    description:
      "Returns one reading with its placements resolved (card names, orientation, position). Optionally includes the user's accepted interpretations, follow-ups, method facts and calendar snapshots.",
    scopes: ['readings:read'],
    input: z.strictObject({
      reading_id: Id,
      include: z
        .array(z.enum(['interpretations', 'followups', 'facts', 'snapshots']))
        .max(4)
        .optional(),
    }),
    writes: false,
  },
  {
    name: 'get_context_bundle',
    title: 'Get the context bundle',
    description:
      "Renders the context bundle of a reading: the question, the draw, the spread, the card meanings the user uses, related readings and calendar facts, as Markdown. The Draw section is the complete and authoritative record. Redacted by the user's policy. Keep bundle_hash to pass to add_interpretation.",
    scopes: ['readings:read'],
    input: z.strictObject({
      reading_id: Id,
      variant: BundleVariant.default('full'),
      template_id: TemplateId.optional(),
      toggles: BundleToggles.optional(),
      max_tokens: z.int().min(500).max(60_000).optional(),
      format: z.enum(['markdown', 'json', 'both']).default('markdown'),
      question: z
        .string()
        .trim()
        .min(1)
        .max(2000)
        .optional()
        .describe('variant continue: the new follow-up question'),
      interpretation_id: Id.optional().describe(
        'variant continue: the accepted interpretation to recap (default: the latest)',
      ),
    }),
    writes: false,
  },
  {
    name: 'list_entities',
    title: 'List entities',
    description:
      'Lists the people, projects, places and other entities the user recorded (name or pseudonym, type, aliases, short summary). Names may be pseudonymised.',
    scopes: ['entities:read'],
    input: z.strictObject({
      query: z.string().max(100).optional(),
      type: z
        .array(z.enum(['person', 'property', 'project', 'pet', 'event', 'organization', 'other']))
        .max(7)
        .optional(),
      limit: limit(50, 20),
      cursor: z.string().max(512).optional(),
    }),
    writes: false,
  },
  {
    name: 'get_entity',
    title: 'Get an entity',
    description:
      'Returns one entity: summary and relations. With the entities:read_sensitive scope it also returns birth data, stories and gender. Names may be pseudonymised; do not try to re-identify people.',
    scopes: ['entities:read'],
    input: z.strictObject({ entity_id: Id }),
    writes: false,
  },
  {
    name: 'get_astro_context',
    title: 'Get calendar and sky context',
    description:
      'Returns the lunar-calendar (农历) date, the moon phase and the Western sky (Sun to Pluto: sign, degree, retrograde; and the aspects between them) for an instant, computed deterministically. Houses and lunar nodes are not computed. No personal data.',
    scopes: ['context:read'],
    input: z.strictObject({
      datetime: Timestamp.describe('RFC 3339 with the offset of tz'),
      tz: IanaTz,
    }),
    writes: false,
  },
  {
    name: 'get_entity_chart',
    title: 'Get derived charts of an entity',
    description:
      "Returns the calculated charts of an entity from its birth data: the lunar-calendar and moon facts of the birth moment, the 紫微斗数 natal chart, the 八字 pillars, and the Western natal chart, each ending with a fixed 'calculation, not an interpretation' line. A chart the data cannot support is listed with a reason (for example birth_time_unknown, gender_missing), never guessed. as_of (a date, default today) sets the day the periods are read at; periods adds the 大限/流年/流月/流日 sections you name (八字 has decadal and yearly, Western adds the transits). Only for clients whose redaction profile keeps birth data; otherwise unavailable.",
    scopes: ['entities:read_sensitive', 'context:read'],
    input: z.strictObject({
      entity_id: Id,
      as_of: EntityChartsQuery.shape.as_of,
      periods: z
        .array(z.enum(['decadal', 'yearly', 'monthly', 'daily']))
        .max(4)
        .optional(),
    }),
    writes: false,
  },
  {
    name: 'get_statistics',
    title: 'Get statistics',
    description:
      "Returns the user's statistics for a filter: counts by card, orientation, suit and position, recurring cards, and how often interpretations were rated or followed up. Computed from accepted records only. Ratings and outcomes are the user's own judgement.",
    scopes: ['stats:read'],
    input: z.strictObject({
      method: MethodId.optional(),
      deck: PackId.optional(),
      canonical: z.array(CanonicalKey).max(10).optional(),
      querent: z.union([z.enum(['self', 'anonymous']), Id]).optional(),
      from: Timestamp.optional(),
      to: Timestamp.optional(),
      tags: z.array(TagName).max(10).optional(),
      granularity: z.enum(['month', 'iso_week']).default('month'),
    }),
    writes: false,
  },
  {
    name: 'list_open_predictions',
    title: 'List open predictions',
    description:
      'Lists predictions from accepted interpretations whose check-in is due or overdue, with the reading they belong to. These are the open loops the user wants to follow up.',
    scopes: ['readings:read'],
    input: z.strictObject({
      until: Timestamp.optional().describe(
        'Include check-ins due before this instant (default: in 7 days)',
      ),
      limit: limit(50, 20),
      cursor: z.string().max(512).optional(),
    }),
    writes: false,
  },
  {
    name: 'add_interpretation',
    title: 'Add an interpretation (pending)',
    description:
      'Stores an interpretation of a reading as PENDING. It is not part of the record, and creates no prediction or check-in, until the person accepts it in the Seshatlas app; you cannot accept it. End the text with the JSON trailer (seshatlas_trailer: 1). Do not describe it as final.',
    scopes: ['interpretations:write'],
    input: z.strictObject({
      reading_id: Id,
      body_markdown: z.string().min(1).max(100_000),
      author: z.strictObject({
        provider: ProviderId.describe('Lowercase provider id, e.g. anthropic, openai, google'),
        model: ModelId,
        name: z.string().trim().min(1).max(100).optional(),
      }),
      structured: z
        .record(z.string(), z.unknown())
        .optional()
        .describe(
          'Trailer object (seshatlas_trailer = 1). If omitted, the server extracts it from body_markdown.',
        ),
      bundle_hash: z
        .string()
        .max(80)
        .optional()
        .describe(
          'Hash from the get_context_bundle response this interpretation answers, for provenance',
        ),
      language: Locale.optional(),
    }),
    writes: true,
  },
] as const satisfies readonly ToolSpec[];

export type ToolName = (typeof TOOLS)[number]['name'];
export const TOOL_NAMES: readonly string[] = TOOLS.map((t) => t.name);

export function toolSpec(name: string): ToolSpec | undefined {
  return TOOLS.find((t) => t.name === name);
}
