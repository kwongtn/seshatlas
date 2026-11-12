// MRE soft/support: which rules held in which window (brief D, contracts 16). A by-product of the evaluation `scoreWindow` already does.
// The result keeps ONE table of the rules tried (`DeriveResult.rules`) and per window two index lists (`held_rules`, `untried_rules`),
// so it grows with the rules that held, not with windows x rules x entries: a window's tried count is the table length times its
// variants less its untried list, and its held count is the length of its held list. Counts add over variants (SO5), so an index
// repeats once per variant it held in and the lists always add up to `support.held` and `support.tried`.
import type { RuleRef, TimeWindow } from '../../types.js';
import { ruleSpecs } from '../techniques/index.js';
import type { RuleOutcome, ScoreEnv } from './score.js';

const keyOf = (answer: string, technique: string, rule: string) =>
  `${answer}\u0000${technique}\u0000${rule}`;

/** What the outcomes of one window were, and how many variants it was scored under. */
export interface WindowOutcomes {
  readonly variants: number;
  readonly outcomes: readonly RuleOutcome[];
}

export interface FoldedRules {
  /** The rules tried in at least one window, in the env's order: event key, technique (pack order), rule (pack order). */
  rules: RuleRef[];
  /** Per window, in the order given. */
  windows: { held_rules: number[]; untried_rules?: number[] }[];
}

/** Folds the outcomes of every window into the shared table and the per-window lists. Pure; the same input gives the same bytes. */
export function foldOutcomes(env: ScoreEnv, perWindow: readonly WindowOutcomes[]): FoldedRules {
  const all: RuleRef[] = env.events.flatMap((ev) =>
    env.techniques.flatMap((t) =>
      ruleSpecs(t, ev.category).map((s) => ({
        answer: ev.key,
        technique: t.id,
        rule: s.rule as string,
      })),
    ),
  );
  const at = new Map<string, number>();
  for (const [i, r] of all.entries()) {
    const k = keyOf(r.answer, r.technique, r.rule);
    if (!at.has(k)) at.set(k, i);
  }
  const counts = perWindow.map(({ outcomes }) => {
    const held = new Array<number>(all.length).fill(0);
    const tried = new Array<number>(all.length).fill(0);
    for (const o of outcomes) {
      const ev = env.events[o.event];
      const i = ev ? at.get(keyOf(ev.key, o.technique, o.rule)) : undefined;
      if (i === undefined) continue;
      held[i] = (held[i] ?? 0) + o.score.held;
      tried[i] = (tried[i] ?? 0) + o.score.tried;
    }
    return { held, tried };
  });
  // A rule tried in no window at all (no place, no chart) is left out: it would be listed as untried in every window.
  const used = all.flatMap((_, i) => (counts.some((c) => (c.tried[i] ?? 0) > 0) ? [i] : []));
  const dense = new Map(used.map((i, d) => [i, d]));
  return {
    rules: used.map((i) => all[i] as RuleRef),
    windows: counts.map((c, w) => {
      const variants = perWindow[w]?.variants ?? 0;
      const held = used.flatMap((i) =>
        new Array<number>(c.held[i] ?? 0).fill(dense.get(i) as number),
      );
      const untried = used.flatMap((i) =>
        new Array<number>(Math.max(0, variants - (c.tried[i] ?? 0))).fill(dense.get(i) as number),
      );
      return untried.length > 0
        ? { held_rules: held, untried_rules: untried }
        : { held_rules: held };
    }),
  };
}

/** For each listed rule, in how many variants of the window it held and in how many it was tried. */
export interface RuleCount {
  held: number;
  tried: number;
}

/** Null where the window carries no per-rule data (a result made before it, or no soft count). */
export function ruleCounts(rules: readonly RuleRef[], w: TimeWindow): RuleCount[] | null {
  const s = w.support;
  if (!s?.held_rules) return null;
  const held = new Array<number>(rules.length).fill(0);
  const untried = new Array<number>(rules.length).fill(0);
  for (const i of s.held_rules) held[i] = (held[i] ?? 0) + 1;
  for (const i of s.untried_rules ?? []) untried[i] = (untried[i] ?? 0) + 1;
  return rules.map((_, i) => ({
    held: held[i] ?? 0,
    tried: Math.max(0, w.variants.length - (untried[i] ?? 0)),
  }));
}
