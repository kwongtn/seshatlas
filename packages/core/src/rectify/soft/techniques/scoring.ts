// MRE soft/techniques: the events a soft stage scores and how counts add up (brief SO1, ADR-0110).
// A soft rule returns a count, never a probability and never a time range (types.ts: `SoftEvaluation` is not a `HardEvaluation`).
import { liveAnswers } from '../../engine/capabilities.js';
import type { AnswerKey, DeriveInput, EventCategory, SoftScore } from '../../types.js';
import { type EventPrecision, eventWhen } from './tables.js';

/** A live event answer, ready to score: the category and the span of dates it covers. */
export interface SoftEvent {
  readonly key: AnswerKey;
  readonly category: EventCategory;
  readonly precision: EventPrecision;
  /** Inclusive ISO dates. */
  readonly from: string;
  readonly to: string;
}

/**
 * The events every selected technique reads, sorted by key: live answers (answered, not ignored) of value kind `event` to a soft
 * question of the pack. A `guess` is left out (contracts 5: soft evidence "ignores a guess"). The note is never read.
 */
export function softEvents(a: Pick<DeriveInput, 'answers' | 'settings' | 'pack'>): SoftEvent[] {
  const soft = new Set(
    a.pack.questions.filter((q) => q.predicate.kind === 'technique_rule').map((q) => q.id),
  );
  const out: SoftEvent[] = [];
  for (const [key, entry] of liveAnswers(a)) {
    const v = entry.value;
    if (v?.kind !== 'event' || entry.confidence === 'guess') continue;
    if (!soft.has(key.split('#')[0] ?? key)) continue;
    const when = eventWhen(v.date, entry.precision);
    if (when) out.push({ key, category: v.category, ...when });
  }
  return out;
}

export const NO_SCORE: SoftScore = Object.freeze({ held: 0, tried: 0 });

/** Counts add; there is no weighting and no average. */
export const sumSoftScores = (xs: readonly SoftScore[]): SoftScore =>
  xs.reduce((s, x) => ({ held: s.held + x.held, tried: s.tried + x.tried }), NO_SCORE);
