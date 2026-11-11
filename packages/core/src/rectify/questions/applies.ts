// MRE questions/ (E3): when a question applies to a case, and which questions the person has already dealt with.
import { liveAnswers } from '../engine/capabilities.js';
import { effectiveRange } from '../engine/range.js';
import type { AnswersMap, CaseSettings, Question } from '../types.js';

/** `key#2` -> `key`: the question a (possibly repeated) answer belongs to. */
export const questionOf = (key: string): string => {
  const i = key.indexOf('#');
  return i < 0 ? key : key.slice(0, i);
};

type CaseView = { settings: CaseSettings; answers: AnswersMap };

/** A range exists: the case range, or a date answer that bounds the search. A range outside the span counts as known (derive refuses it before this). */
export function rangeKnown(c: CaseView): boolean {
  try {
    return effectiveRange(c.settings, c.answers) !== null;
  } catch {
    return true;
  }
}

/**
 * The closed `applies_when` object of a question (types.ts `AppliesWhen`): `place` known = at least one place, `range` known =
 * an effective range, `gender` known = not `unknown`, `answered` / `unanswered` = a live answer (answered, not ignored) exists
 * or not for each listed question.
 */
export function appliesNow(q: Question, ctx: CaseView): boolean {
  const w = q.applies_when;
  if (!w) return true;
  if (w.place === 'known' && ctx.settings.places.length === 0) return false;
  if (w.gender === 'known' && ctx.settings.gender === 'unknown') return false;
  if (w.range === 'known' && !rangeKnown(ctx)) return false;
  if (w.answered || w.unanswered) {
    const live = new Set(liveAnswers(ctx).map(([key]) => questionOf(key)));
    if (w.answered?.some((id) => !live.has(id))) return false;
    if (w.unanswered?.some((id) => live.has(id))) return false;
  }
  return true;
}

/**
 * How many answers each question has, whatever their state, except `cleared` (the person took it back, so it may be asked
 * again). A skipped question counts: Skip means "do not ask me this".
 */
export function answerCounts(answers: AnswersMap): Map<string, number> {
  const counts = new Map<string, number>();
  for (const [key, entry] of Object.entries(answers)) {
    if (entry.state === 'cleared') continue;
    const id = questionOf(key);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}
