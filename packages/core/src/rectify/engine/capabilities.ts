// MRE engine/ (E2a): which answers are live, and which capabilities they (and the chosen techniques) need (contracts 3, 4.9, 7.4).
import {
  type AnswerEntry,
  type AnswerKey,
  type Capability,
  type DeriveInput,
  PREDICATE_REQUIRES,
  type Question,
  type QuestionId,
  type Technique,
} from '../types.js';

type Case = Pick<DeriveInput, 'answers' | 'settings' | 'pack'>;

/** `key#2` -> `key`: the question a (possibly repeated) answer belongs to. */
const questionOf = (key: string): string => {
  const i = key.indexOf('#');
  return i < 0 ? key : key.slice(0, i);
};

/**
 * Answered, not ignored. `skipped`, `unknown`, `declined` and `cleared` are inert (contracts 4.1); a `guess` stays live
 * because it may rank. Sorted by key (UTF-16 code units), so every consumer sees the same order.
 */
export function liveAnswers(
  a: Pick<DeriveInput, 'answers' | 'settings'>,
): [AnswerKey, AnswerEntry][] {
  const ignored = new Set(a.settings.ignored_answers);
  return Object.entries(a.answers)
    .filter(([key, e]) => e.state === 'answered' && e.value !== undefined && !ignored.has(key))
    .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
}

/** The live answers whose question is a hard predicate in the pack. An answer to a question the pack lacks is skipped. */
export function activeHardQuestions(
  a: Case,
): { key: AnswerKey; question: Question; entry: AnswerEntry }[] {
  const byId = new Map(a.pack.questions.map((q) => [q.id, q]));
  const out: { key: AnswerKey; question: Question; entry: AnswerEntry }[] = [];
  for (const [key, entry] of liveAnswers(a)) {
    const question = byId.get(questionOf(key));
    if (question && question.predicate.kind !== 'technique_rule')
      out.push({ key, question, entry });
  }
  return out;
}

/** One row per hard question with a live answer: what it needs, whatever the runner can do (the chooser filters). */
export function requiredCapabilities(
  a: Case,
): { question: QuestionId; requires: readonly Capability[] }[] {
  const seen = new Set<string>();
  const out: { question: QuestionId; requires: readonly Capability[] }[] = [];
  for (const { question } of activeHardQuestions(a)) {
    if (seen.has(question.id) || question.predicate.kind === 'technique_rule') continue;
    seen.add(question.id);
    out.push({ question: question.id, requires: PREDICATE_REQUIRES[question.predicate.kind] });
  }
  return out;
}

/**
 * What a technique uses on a runner that provides `provided`: its `requires`, or, when the runner lacks one of them and offers an
 * `accepts` alternative, the same list with the ephemeris swapped for that alternative (the first one offered, in the pack's order).
 */
function techniqueCapabilities(t: Technique, provided: ReadonlySet<Capability>): Capability[] {
  if (t.requires.every((c) => provided.has(c))) return t.requires;
  const alt = t.accepts?.find((x) => provided.has(x.capability));
  return alt
    ? [...t.requires.filter((c) => !c.startsWith('ephemeris.')), alt.capability]
    : t.requires;
}

/**
 * The capabilities a derive actually uses: what the live hard answers need (and, for the soft stage, the chosen techniques),
 * among those the runner provides. Sorted. It goes into `input_hash` instead of the runner kind (contracts 4.9).
 */
export function effectiveCapabilities(
  input: Pick<
    DeriveInput,
    'answers' | 'settings' | 'pack' | 'capabilities' | 'stage' | 'technique_ids'
  >,
): Capability[] {
  const provided = new Set(input.capabilities);
  const used = new Set<Capability>();
  for (const r of requiredCapabilities(input)) for (const c of r.requires) used.add(c);
  if (input.stage === 'soft') {
    const chosen = new Set(input.technique_ids ?? []);
    for (const t of input.pack.techniques)
      if (chosen.has(t.id)) for (const c of techniqueCapabilities(t, provided)) used.add(c);
  }
  return [...used].filter((c) => provided.has(c)).sort();
}
