// Life events and the soft switch (MRE.6 B2, contracts 16 item 4). Pure: no store, no clock, no request.
// A life event is an answer to a soft question of the pack whose value is an event with a date. Events only re-order windows (rank-only);
// the store turns the soft ranking on by itself the first time one exists (`autoSoft`), and never again once the person has touched it.
import {
  type AnswerInput,
  type CaseSettings,
  defaultTechniqueIds,
  type QuestionPack,
} from '@seshatlas/core';
import { SOFT_TECHNIQUES_MAX } from '../soft/soft.js';

/** `Answers` of the case as the server or the screens hold them: the entry fields used here are `state` and `value`. */
type Answers = Readonly<Record<string, Pick<AnswerInput, 'state' | 'value'>>>;

/**
 * The keys of the dated life events: answered (not skipped, unknown, declined or cleared), not ignored, of value kind `event` with a
 * date, to a question of the pack whose strength is `soft`. Sorted. An answer to a question the pack lacks is not counted.
 */
export function datedEvents(
  answers: Answers,
  pack: Pick<QuestionPack, 'questions'>,
  ignored: readonly string[] = [],
): string[] {
  const soft = new Set(pack.questions.filter((q) => q.strength === 'soft').map((q) => q.id));
  const skip = new Set(ignored);
  return Object.entries(answers)
    .filter(
      ([key, a]) =>
        a.state === 'answered' &&
        a.value?.kind === 'event' &&
        Boolean(a.value.date) &&
        soft.has(key.split('#')[0] ?? key) &&
        !skip.has(key),
    )
    .map(([key]) => key)
    .sort();
}

/**
 * The techniques switched on with the ranking: the ones the pack marks `enabled_default`, else every technique of the pack up to the cap.
 * A technique no runner here can run stays in the list; the run store names it with its reason and never drops it silently.
 */
export function autoTechniqueIds(pack: Pick<QuestionPack, 'techniques'>): string[] {
  const marked = defaultTechniqueIds(pack);
  return (marked.length > 0 ? marked : pack.techniques.map((x) => x.id)).slice(
    0,
    SOFT_TECHNIQUES_MAX,
  );
}

/**
 * The soft setting to save when the first dated event exists and the person has not touched the switch (off, no technique recorded),
 * else null. Off with techniques kept is the person's own "off": it stays off. Removing the last event changes nothing.
 */
export function autoSoft(
  answers: Answers,
  settings: CaseSettings,
  pack: QuestionPack | null,
): CaseSettings['soft'] | null {
  const { soft } = settings;
  if (!pack || soft.enabled || soft.techniques.length > 0) return null;
  if (datedEvents(answers, pack, settings.ignored_answers).length === 0) return null;
  const techniques = autoTechniqueIds(pack);
  // A pack without techniques has nothing to rank with; the switch stays as it is.
  return techniques.length > 0 ? { enabled: true, techniques } : null;
}
