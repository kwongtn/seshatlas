// MRE contradiction finder (plan 5 "Contradictions", contract section 3, brief E4). When the answers leave nothing, name the
// smallest group of answers whose removal brings a result back, instead of showing an empty list. Pure: it only asks the
// `feasible` callback (derive builds it); it imports nothing from engine/ and reads no clock.
import type { AnswerKey, Conflict, RunHooks } from '../types.js';

export const CONFLICT_LIMITS = {
  /** Callback calls in all, the first check and the cause checks included. */
  max_calls: 5000,
  /** Largest number of answers removed together. */
  max_set: 4,
  /** `checkpoint()` is awaited at least this often, counted in callback calls. */
  checkpoint_every: 100,
  /** `Conflict.answers` holds at most six keys (types.ts). */
  answers_per_conflict: 6,
  /** Most conflicts listed when a group is too big for one. */
  max_listed: 20,
} as const;

/** `widen` asks the callback to also try the other civil-time rules, or every school preset. */
export type FeasibleFn = (
  keys: readonly AnswerKey[],
  widen?: 'civil_time_rule' | 'school',
) => Promise<boolean>;

export interface FindConflictsArgs {
  /** The active answer keys (answered, not ignored). Order does not matter: the result is by key. */
  answers: readonly AnswerKey[];
  feasible: FeasibleFn;
  maxSet?: number;
}

/**
 * Leave-one-out by size: try removing 1 answer, then 2, ... up to `maxSet`, and stop at the first size where some removal
 * makes the rest feasible. The answers of every such smallest removal are the ones that conflict, so they are named together
 * (a pair that contradicts is one conflict of two answers, each of which can be ignored). If they do not fit in one conflict
 * each removal is listed on its own. Nothing is found within the bounds: an empty list (the caller shows "no answer set found").
 */
export async function findConflicts(a: FindConflictsArgs, hooks?: RunHooks): Promise<Conflict[]> {
  const keys = [...new Set(a.answers)].sort();
  let calls = 0;
  const ask = async (
    kept: readonly AnswerKey[],
    widen?: 'civil_time_rule' | 'school',
  ): Promise<boolean> => {
    calls += 1;
    if (calls % CONFLICT_LIMITS.checkpoint_every === 0) await hooks?.checkpoint();
    return a.feasible(kept, widen);
  };
  if (keys.length === 0 || (await ask(keys))) return [];

  const searchEnd = CONFLICT_LIMITS.max_calls - 2; // two calls stay free for the cause checks
  const maxSet = Math.min(
    a.maxSet ?? CONFLICT_LIMITS.max_set,
    keys.length,
    CONFLICT_LIMITS.answers_per_conflict,
  );
  const removals: AnswerKey[][] = [];
  for (let k = 1; k <= maxSet && removals.length === 0 && calls < searchEnd; k++) {
    const at = Array.from({ length: k }, (_, i) => i); // k indexes into keys, ascending: the next combination is by index
    for (;;) {
      const drop = new Set(at);
      if (await ask(keys.filter((_, i) => !drop.has(i))))
        removals.push(at.map((i) => keys[i] as AnswerKey));
      let i = k - 1;
      while (i >= 0 && at[i] === keys.length - k + i) i -= 1;
      if (i < 0 || calls >= searchEnd) break;
      at[i] = (at[i] as number) + 1;
      for (let j = i + 1; j < k; j++) at[j] = (at[j - 1] as number) + 1;
    }
  }
  if (removals.length === 0) return [];

  const likely: Conflict['likely_causes'] = ['memory'];
  if (await ask(keys, 'civil_time_rule')) likely.push('civil_time_rule');
  if (await ask(keys, 'school')) likely.push('school');
  const all = [...new Set(removals.flat())].sort();
  const groups =
    all.length <= CONFLICT_LIMITS.answers_per_conflict
      ? [all]
      : removals.slice(0, CONFLICT_LIMITS.max_listed);
  return groups.map((answers) => ({ answers, likely_causes: [...likely] }));
}
