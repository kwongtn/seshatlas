// `GET /api/stats` (SPEC §5.14): the query, and `StatsResult` = the `StatsReport` of src/stats as Zod (a parity test
// pins the two). Descriptive only; the UI labels recurring cards as a heuristic.
import { z } from 'zod';
import { CanonicalKey, MethodId, PackId, TagName, Timestamp } from '../../domain/common.js';
import { FollowUpOutcome, PlacementRole } from '../../domain/enums.js';
import { filterRules } from '../../domain/filter.js';
import { many } from '../../domain/wire.js';
import { Id } from '../../ids.js';
import { MOON_OCTANTS } from '../../providers/moon.js';

export const StatsQuery = z
  .strictObject({
    method: MethodId.optional(),
    /** Deck id (no version). */
    deck: PackId.optional(),
    canonical: many(CanonicalKey).optional(),
    querent: z.union([z.enum(['self', 'anonymous']), Id]).optional(),
    /** `from` inclusive, `to` exclusive, on `occurred_at`. */
    from: Timestamp.optional(),
    to: Timestamp.optional(),
    tags: many(TagName).optional(),
    include_roles: many(PlacementRole, 5).optional(),
    granularity: z.enum(['month', 'iso_week']).default('month'),
  })
  .superRefine(filterRules);

const CountRow = z.object({ key: z.string(), count: z.int().min(0), share: z.number() });
const PeriodCount = z.object({ key: z.string(), count: z.int().min(0) });
const TrendRow = z.object({
  key: z.string().nullable(),
  total: z.int().min(0),
  by_period: z.array(PeriodCount),
});
const QualityGroup = z.object({
  key: z.string(),
  interpretations: z.int().min(0),
  rated: z.int().min(0),
  ratings: z.array(z.object({ rating: z.int(), count: z.int().min(0) })),
  followups: z.int().min(0),
  outcomes: z.array(z.object({ outcome: FollowUpOutcome, count: z.int().min(0) })),
});

export const StatsResult = z.object({
  filter: z.object({
    method: z.string().optional(),
    deck: z.string().optional(),
    canonical: z.array(z.string()).readonly().optional(),
    querent: z.string().optional(),
    date_range: z.object({ from: z.string().optional(), to: z.string().optional() }).optional(),
    tags: z.array(z.string()).readonly().optional(),
    include_roles: z.array(PlacementRole).readonly(),
  }),
  readings: z.int().min(0),
  placements: z.int().min(0),
  card_frequency: z.object({
    heuristic: z.literal(true),
    rule: z.object({
      min_count: z.literal(2),
      min_ratio: z.literal(2),
      alpha: z.literal(0.05),
      test: z.literal('binomial_two_sided_small_p_values'),
    }),
    groups: z.array(
      z.object({
        key_space: z.enum(['canonical', 'card_ref']),
        method: z.string(),
        deck_ids: z.array(z.string()),
        deck_size: z.int().min(0),
        n: z.int().min(0),
        p: z.number(),
        expected: z.number(),
        caveats: z.array(z.enum(['multiple_comparisons', 'small_sample'])),
        cards: z.array(
          z.object({
            key: z.string(),
            card_refs: z.array(z.string()),
            count: z.int().min(0),
            share: z.number(),
            expected: z.number(),
            ratio: z.number(),
            p_value: z.number(),
            recurring: z.boolean(),
          }),
        ),
      }),
    ),
  }),
  orientation: z.array(
    z.object({ deck_id: z.string(), n: z.int().min(0), orientations: z.array(CountRow) }),
  ),
  tarot_balance: z.object({
    n: z.int().min(0),
    majors: z.int().min(0),
    minors: z.int().min(0),
    courts: z.int().min(0),
    unknown: z.int().min(0),
    majors_ratio: z.number(),
    court_ratio: z.number(),
    suits: z.array(CountRow),
    elements: z.array(CountRow),
  }),
  time_series: z.object({
    readings: z.int().min(0),
    iso_week: z.array(PeriodCount),
    month: z.array(PeriodCount),
    lunar_month: z.array(
      z.object({
        key: z.string(),
        lunar_year: z.int(),
        month: z.int(),
        leap: z.boolean(),
        count: z.int().min(0),
      }),
    ),
    moon_phase: z.array(z.object({ phase: z.enum(MOON_OCTANTS), count: z.int().min(0) })),
    weekday: z.array(
      z.object({
        weekday: z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
        count: z.int().min(0),
      }),
    ),
  }),
  categories: z.object({
    granularity: z.enum(['month', 'iso_week']),
    readings: z.int().min(0),
    periods: z.array(z.string()),
    categories: z.array(TrendRow),
    tags: z.array(TrendRow),
  }),
  lenormand: z.object({
    grid_readings: z.int().min(0),
    adjacent_pairs: z.array(z.object({ a: z.string(), b: z.string(), count: z.int().min(0) })),
    houses: z.array(z.object({ key: z.string(), house: z.int(), count: z.int().min(0) })),
  }),
  interpretation_quality: z.object({
    accepted: z.int().min(0),
    by_author: z.array(QualityGroup),
    by_prompt: z.array(QualityGroup),
  }),
});
export type StatsResult = z.infer<typeof StatsResult>;
