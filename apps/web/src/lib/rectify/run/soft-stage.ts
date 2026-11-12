// The soft stage as the run store sees it (MRE.6 SW): pure helpers, apart from the store so they can be tested without a worker.
// The soft stage never prunes: it takes the windows the hard stage left and returns the same windows with counts (`support`).
// One soft run goes to one runner, so a pack whose techniques are served by different runners (R4's `planDerive`) is run as one soft
// run per runner and the results are put together here. Counts add over techniques (SO5), so the sums are what one run would give;
// the hold-out check is not additive and reads "not tested" for a merged result.
import {
  type DerivePlan,
  type DeriveResult,
  type Estimate,
  levelOf,
  RUNNER_KINDS,
  type RuleRef,
  type RunnerKind,
  type TimeWindow,
} from '@seshatlas/core';

type Support = NonNullable<TimeWindow['support']>;

/** The techniques the plan can run, grouped by the runner it chose for each (ids sorted; the browser first, as the runner list is). */
export function softGroups(plan: DerivePlan): { runner: RunnerKind; ids: string[] }[] {
  return RUNNER_KINDS.flatMap((runner) => {
    const ids = plan.soft
      .filter((s) => s.runner === runner)
      .map((s) => s.technique)
      .sort();
    return ids.length > 0 ? [{ runner, ids }] : [];
  });
}

/** One price for the steps of the soft stage: they run one after the other, so the times add and the level follows the sum. */
export function combineEstimates(steps: readonly Estimate[]): Estimate | null {
  const [first, ...rest] = steps;
  if (!first) return null;
  if (rest.length === 0) return first;
  const sum = (k: 'point_ms' | 'low_ms' | 'high_ms') => steps.reduce((n, e) => n + e[k], 0);
  const longest = steps.reduce((a, b) => (b.high_ms > a.high_ms ? b : a));
  return {
    ...longest,
    point_ms: sum('point_ms'),
    low_ms: sum('low_ms'),
    high_ms: sum('high_ms'),
    level: levelOf(sum('high_ms')),
    notes: [...new Set(steps.flatMap((e) => e.notes))],
  };
}

const byIndex = (a: number, b: number) => a - b;

/**
 * The tables of the runs as one: the rules of all, each once (a rule in two tables is one entry), and for each run where its
 * entries went. Null when a run has no per-rule data (a result made before it): the lists of all are then dropped, because a list that
 * covers only some runs would not add up to the count (the lines then say "counted").
 */
function mergeRules(
  results: readonly DeriveResult[],
): { rules: RuleRef[]; maps: number[][] } | null {
  const rules: RuleRef[] = [];
  const at = new Map<string, number>();
  const maps: number[][] = [];
  for (const r of results) {
    if (!r.rules) {
      // A run that counted nothing has no lists to move; one that counted without per-rule data spoils the sum.
      if (r.windows.some((w) => w.support)) return null;
      maps.push([]);
      continue;
    }
    maps.push(
      r.rules.map((ref) => {
        const key = JSON.stringify([ref.answer, ref.technique, ref.rule]);
        const known = at.get(key);
        if (known !== undefined) return known;
        at.set(key, rules.length);
        rules.push(ref);
        return rules.length - 1;
      }),
    );
  }
  return { rules, maps };
}

/** A support with its rule lists moved into the merged table (or without them when there is no merged table). */
function reindex(s: Support | undefined, map: readonly number[] | undefined): Support | undefined {
  if (!s) return s;
  const { held_rules, untried_rules, ...rest } = s;
  if (!map || !held_rules) return rest;
  const to = (xs: readonly number[]) => xs.map((i) => map[i] ?? i).sort(byIndex);
  return {
    ...rest,
    held_rules: to(held_rules),
    ...(untried_rules ? { untried_rules: to(untried_rules) } : {}),
  };
}

function addSupport(a: Support | undefined, b: Support | undefined): Support | undefined {
  if (!a || !b) return a ?? b;
  const shifts = new Map<number, { held: number; tried: number }>();
  for (const c of [...a.control, ...b.control]) {
    const x = shifts.get(c.shift_min);
    shifts.set(c.shift_min, { held: (x?.held ?? 0) + c.held, tried: (x?.tried ?? 0) + c.tried });
  }
  // Counts add and so do the lists: the runs serve different techniques, so an index is in one run's lists only.
  const untried = [...(a.untried_rules ?? []), ...(b.untried_rules ?? [])].sort(byIndex);
  return {
    held: a.held + b.held,
    tried: a.tried + b.tried,
    control: [...shifts]
      .map(([shift_min, c]) => ({ shift_min, ...c }))
      .sort((x, y) => x.shift_min - y.shift_min),
    holdout_stable: null,
    ...(a.held_rules && b.held_rules
      ? {
          held_rules: [...a.held_rules, ...b.held_rules].sort(byIndex),
          ...(untried.length > 0 ? { untried_rules: untried } : {}),
        }
      : {}),
  };
}

/**
 * The results of the soft runs of one hard result as one result: the windows of the first, with the counts of all added and the
 * rule tables put together (the hold-out is not additive and reads "not tested").
 */
export function mergeSoft(results: readonly DeriveResult[]): DeriveResult {
  const [first, ...rest] = results;
  if (!first) throw new RangeError('no soft result to merge');
  if (rest.length === 0) return first;
  const table = mergeRules(results);
  const others = rest.map(
    (r, n) => new Map(r.windows.map((w) => [w.id, reindex(w.support, table?.maps[n + 1])])),
  );
  const { rules: _own, ...head } = first;
  return {
    ...head,
    capabilities_used: [...new Set(results.flatMap((r) => r.capabilities_used))].sort(),
    windows: first.windows.map((w) => {
      const support = others.reduce(
        (s, m) => addSupport(s, m.get(w.id)),
        reindex(w.support, table?.maps[0]),
      );
      return support ? { ...w, support } : w;
    }),
    audit: results.flatMap((r) => r.audit),
    unavailable: results.flatMap((r) => r.unavailable),
    charts: {
      made: results.reduce((n, r) => n + r.charts.made, 0),
      skipped: results.reduce((n, r) => n + r.charts.skipped, 0),
    },
    ...(table ? { rules: table.rules } : {}),
  };
}
