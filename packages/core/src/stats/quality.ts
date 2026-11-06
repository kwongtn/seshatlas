// Interpretation quality (SPEC §5.14): the person's own ratings and follow-up outcomes, grouped by who
// wrote the interpretation and by the prompt template that produced its bundle. Accepted only (P10).
import { FollowUpOutcome } from '../domain/enums.js';
import { byKey } from './select.js';
import type { StatsInterpretation, StatsReading } from './types.js';

export interface QualityGroup {
  /** `human`, `<provider>/<model>`, `<template_id>@<version>` or `none` (no prompt_ref). */
  key: string;
  /** Sample size: accepted interpretations in the group. */
  interpretations: number;
  /** Of those, how many carry a rating. */
  rated: number;
  /** Ratings 1–5, all listed. */
  ratings: { rating: number; count: number }[];
  /** Follow-ups counted for the group (see `interpretationQuality`). */
  followups: number;
  outcomes: { outcome: FollowUpOutcome; count: number }[];
}

export interface InterpretationQuality {
  /** Accepted interpretations of the selected readings. */
  accepted: number;
  by_author: QualityGroup[];
  by_prompt: QualityGroup[];
}

const authorKey = (i: StatsInterpretation) =>
  i.author.type === 'llm' ? `${i.author.provider}/${i.author.model}` : 'human';
const promptKey = (i: StatsInterpretation) =>
  i.prompt_ref ? `${i.prompt_ref.template_id}@${i.prompt_ref.template_version}` : 'none';

interface Acc {
  interpretations: number;
  ratings: number[];
  outcomes: Map<FollowUpOutcome, number>;
}

function group(
  items: { i: StatsInterpretation; outcomes: FollowUpOutcome[] }[],
  keyOf: (i: StatsInterpretation) => string,
): QualityGroup[] {
  const m = new Map<string, Acc>();
  for (const { i, outcomes } of items) {
    const key = keyOf(i);
    const g = m.get(key) ?? { interpretations: 0, ratings: [0, 0, 0, 0, 0], outcomes: new Map() };
    g.interpretations++;
    if (i.rating !== null && i.rating >= 1 && i.rating <= 5)
      g.ratings[i.rating - 1] = (g.ratings[i.rating - 1] ?? 0) + 1;
    for (const o of outcomes) g.outcomes.set(o, (g.outcomes.get(o) ?? 0) + 1);
    m.set(key, g);
  }
  return [...m]
    .map(([key, g]) => ({
      key,
      interpretations: g.interpretations,
      rated: g.ratings.reduce((a, b) => a + b, 0),
      ratings: g.ratings.map((count, idx) => ({ rating: idx + 1, count })),
      followups: [...g.outcomes.values()].reduce((a, b) => a + b, 0),
      outcomes: FollowUpOutcome.options.map((outcome) => ({
        outcome,
        count: g.outcomes.get(outcome) ?? 0,
      })),
    }))
    .sort((a, b) => b.interpretations - a.interpretations || byKey(a.key, b.key));
}

/**
 * A follow-up tied to a prediction counts for the interpretation that made the prediction; a
 * whole-reading follow-up counts once for each accepted interpretation of that reading (each of them
 * answered the reading whose outcome it records).
 */
export function interpretationQuality(readings: readonly StatsReading[]): InterpretationQuality {
  const items = readings.flatMap((r) => {
    const accepted = r.interpretations.filter((i) => i.status === 'accepted');
    return accepted.map((i) => ({
      i,
      outcomes: r.followups
        .filter((f) => f.interpretation_id === null || f.interpretation_id === i.id)
        .map((f) => f.outcome),
    }));
  });
  return {
    accepted: items.length,
    by_author: group(items, authorKey),
    by_prompt: group(items, promptKey),
  };
}
