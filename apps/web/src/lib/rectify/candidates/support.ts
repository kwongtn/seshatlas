// What the Candidates list does with the soft counts (MRE.6 B3): lay them on the hard windows, order the list by support, name the
// window with the highest support against its shifted copies, and word each rule of each dated event for one window. Pure. Every
// number is a count the engine made (`TimeWindow.support`, SO5): no probability, no sum across windows, and no window is added,
// dropped or changed (P1, contracts 11.4). The order is a view; the set of windows is the hard stage's.
import {
  type AnswersMap,
  type CaseSettings,
  chosenTechniques,
  type QuestionPack,
  type RuleRef,
  resolveI18n,
  ruleCounts,
  rulesForEvent,
  type SoftScore,
  softEvents,
  type TimeWindow,
} from '@seshatlas/core';
import { controlTally, rankWindows, type ScoredWindow } from '../soft/soft.js';
import { answerLabel } from './candidates.js';

export type Sort = 'support' | 'time';

/** The hard windows, each with the counts of the soft result for the same id (else the counts it already carries). Same list, same order. */
export function withSupport(
  hard: readonly TimeWindow[],
  soft: readonly TimeWindow[] | undefined,
): TimeWindow[] {
  const by = new Map((soft ?? []).flatMap((w) => (w.support ? [[w.id, w.support] as const] : [])));
  return hard.map((w) => {
    const support = by.get(w.id) ?? w.support;
    return support ? { ...w, support } : w;
  });
}

/**
 * The list in the chosen order. `time` is the engine's order. `support` puts the highest share held of tried first (a window with
 * nothing tried after those that tried something, ties by start then id, SO6's `rankWindows`), then any window with no count. The same
 * windows both ways.
 */
export function sortWindows(ws: readonly TimeWindow[], sort: Sort): TimeWindow[] {
  return sort === 'time' ? [...ws] : [...rankWindows(ws), ...ws.filter((w) => !w.support)];
}

/** Same share held of tried (cross-multiplied, no division). */
const sameShare = (a: SoftScore, b: SoftScore) => a.held * b.tried === b.held * a.tried;
const lower = (a: SoftScore, b: SoftScore) => a.held * b.tried < b.held * a.tried;

export interface Standing {
  /** `best`: one share is above the others; `same`: every window that tried something held the same share. */
  kind: 'best' | 'same';
  /** The first window (by the list order) with the highest share. */
  best: ScoredWindow;
  /** Ids of the windows that carry the "Highest support" badge: those tied for the top, none when every window ties. */
  badge: ReadonlySet<string>;
  /** Other windows with the same share as the best. */
  tiedOthers: number;
  /** Windows that tried at least one rule. */
  counted: number;
  /** The smallest and the largest share among the best window's shifted copies that tried something. */
  control: { low: SoftScore; high: SoftScore } | null;
  /** Of those copies, how many held the same rules at least as often as the best window; null when none could be counted. */
  tally: { asOften: number; counted: number } | null;
}

/** Null when no window tried a rule: there is no support to name. */
export function standing(ws: readonly TimeWindow[]): Standing | null {
  const scored = rankWindows(ws).filter((w) => w.support.tried > 0);
  const best = scored[0];
  if (!best) return null;
  const top = scored.filter((w) => sameShare(w.support, best.support));
  const copies = best.support.control.filter((c) => c.tried > 0);
  const [first, ...rest] = copies;
  const same = scored.length >= 2 && top.length === scored.length;
  return {
    kind: same ? 'same' : 'best',
    best,
    badge: new Set(same ? [] : top.map((w) => w.id)),
    tiedOthers: top.length - 1,
    counted: scored.length,
    control: first
      ? {
          low: rest.reduce<SoftScore>((m, c) => (lower(c, m) ? c : m), first),
          high: rest.reduce<SoftScore>((m, c) => (lower(m, c) ? c : m), first),
        }
      : null,
    tally: controlTally(best.support),
  };
}

// ---- the rules of one window

export interface RuleItem {
  technique: string;
  rule: string;
  source: string;
  /** A rule that names a gender is tried only under a variant of that gender (ADR-0110, item 3). */
  gender: 'female' | 'male' | null;
}
export interface RuleGroup {
  key: string;
  label: string;
  /** The date as it was entered (`2015`, `2015-06`, `2015-06-14`). */
  date: string;
  items: RuleItem[];
}

/** The dated events the soft stage reads: live (answered, not ignored), not a guess. Empty when the pack has no soft question. */
export const datedEvents = (a: {
  answers: AnswersMap;
  settings: CaseSettings;
  pack: QuestionPack | null;
}) => (a.pack ? softEvents({ ...a, pack: a.pack }) : []);

/**
 * Per dated event, the rules of the ticked techniques that list its category, with the pack's names and sources (rule source, else the
 * technique's). An event no ticked technique has a rule for is left out: nothing was tried for it.
 */
export function ruleGroups(a: {
  answers: AnswersMap;
  settings: CaseSettings;
  pack: QuestionPack | null;
  chain: readonly string[];
}): RuleGroup[] {
  const { pack, chain } = a;
  if (!pack) return [];
  const techniques = chosenTechniques(pack, a.settings.soft.techniques);
  // The pack's own order, as the Life events step lists the kinds (the sort is stable: entries of one kind keep their numbers' order).
  const rank = (key: string) => pack.questions.findIndex((q) => q.id === key.split('#')[0]);
  return [...datedEvents(a)]
    .sort((x, y) => rank(x.key) - rank(y.key))
    .flatMap((ev) => {
      const value = a.answers[ev.key]?.value;
      const items = techniques.flatMap((t) =>
        rulesForEvent(t, ev.category).map(
          (r): RuleItem => ({
            technique: resolveI18n(t.name, chain) ?? t.id,
            rule: resolveI18n(r.label, chain) ?? r.id,
            source: r.source ?? t.source,
            gender: r.significators.includes('gender:male')
              ? 'male'
              : r.significators.includes('gender:female')
                ? 'female'
                : null,
          }),
        ),
      );
      return items.length === 0
        ? []
        : [
            {
              key: ev.key,
              label: answerLabel(pack, ev.key, chain),
              date: value?.kind === 'event' ? value.date : ev.from,
              items,
            },
          ];
    });
}

/** The groups as one window tries them: a rule that names a gender only where a variant of the window has it; an empty group is dropped. */
export const applicable = (
  groups: readonly RuleGroup[],
  variants: TimeWindow['variants'],
): RuleGroup[] =>
  groups
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (i) => i.gender === null || variants.some((v) => v.gender === i.gender),
      ),
    }))
    .filter((g) => g.items.length > 0);

/**
 * What a window's counts say about each listed rule. The result holds one count per window, not one per rule, so a rule's outcome is
 * known only where the count leaves no choice: when every listed rule was tried (the count of `tried` is what the list predicts) and
 * none held, or all held. Anything else is `counted`: in the total, outcome per rule not in the result. `none` = nothing was tried.
 */
export function ruleState(
  variants: TimeWindow['variants'],
  { held, tried }: SoftScore,
  groups: readonly RuleGroup[],
): 'held' | 'not_held' | 'counted' | 'none' {
  if (tried === 0) return 'none';
  const expected = variants.reduce(
    (n, v) =>
      n +
      groups.reduce(
        (m, g) => m + g.items.filter((i) => i.gender === null || i.gender === v.gender).length,
        0,
      ),
    0,
  );
  if (tried !== expected) return 'counted';
  return held === 0 ? 'not_held' : held === tried ? 'held' : 'counted';
}

// ---- the exact lines: which rule held in this window (the result's rule table, MRE.6 D)

export interface RuleLine {
  technique: string;
  rule: string;
  source: string;
  /** In how many variants of the window the rule held, and in how many it was tried (never 0). */
  held: number;
  tried: number;
}
export interface RuleLineGroup {
  key: string;
  label: string;
  date: string;
  lines: RuleLine[];
}

/** `held` in every variant it was tried, `not_held` in none, `some` in between (a window that fits several variants). */
export const lineState = (l: Pick<RuleLine, 'held' | 'tried'>): 'held' | 'not_held' | 'some' =>
  l.held === 0 ? 'not_held' : l.held === l.tried ? 'held' : 'some';

/**
 * Per dated event of `groups`, one line for each rule the result's table lists for that event and that was tried in this window, with
 * the pack's names and sources. Null where the window carries no per-rule data (a result made before it): the caller then falls back to
 * the counts. A rule the table names but the pack no longer has (the pack changed since the run) is left out.
 */
export function ruleLines(a: {
  window: TimeWindow;
  rules: readonly RuleRef[] | undefined;
  groups: readonly RuleGroup[];
  pack: QuestionPack | null;
  chain: readonly string[];
}): RuleLineGroup[] | null {
  const counts = a.rules && a.pack ? ruleCounts(a.rules, a.window) : null;
  if (!a.rules || !a.pack || !counts) return null;
  const { rules, pack, chain } = a;
  return a.groups.flatMap((g): RuleLineGroup[] => {
    const lines = rules.flatMap((ref, i): RuleLine[] => {
      const c = counts[i];
      const t = pack.techniques.find((x) => x.id === ref.technique);
      const r = t?.rules.find((x) => x.id === ref.rule);
      if (ref.answer !== g.key || !c || c.tried === 0 || !t || !r) return [];
      return [
        {
          technique: resolveI18n(t.name, chain) ?? t.id,
          rule: resolveI18n(r.label, chain) ?? r.id,
          source: r.source ?? t.source,
          held: c.held,
          tried: c.tried,
        },
      ];
    });
    return lines.length === 0 ? [] : [{ key: g.key, label: g.label, date: g.date, lines }];
  });
}
