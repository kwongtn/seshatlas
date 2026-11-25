// Aspect patterns (SPEC §12.4, MM.4b): a pattern is a set of member bodies and the aspects between them, declared by the pack as data.
// Each aspect between two members is one the chart already has (found within the orb of the active orb preset), so a pattern has no orbs
// of its own. Geometry only: a pattern is named and nothing says what it means (P2). Pure functions over the aspect list.
import type { ZodiacSign } from './moon.js';
import type { Missing, WesternAspect } from './western.js';
import type { PatternRow, PatternsData } from './western-data.js';

export type PatternFound = {
  /** A pattern or cluster id of the pack's patterns.yaml. */
  pattern: string;
  /** Member bodies, in the order of the chart's body list. */
  bodies: string[];
  /** The aspects between the members, in the pack's edge order; empty for a stellium. */
  aspects: WesternAspect[];
  /** A stellium: the sign the bodies share. */
  sign?: ZodiacSign;
};

/** A pattern that was not looked for, and why. `aspect_not_in_use`: it needs an aspect the orb preset, or the minor-aspect switch, leaves out. */
export type PatternNotSearched = {
  pattern: string;
  reason: 'aspect_not_in_use';
  /** The aspect ids it needs that are not in use. */
  aspects: string[];
};

export type WesternPatterns =
  | {
      status: 'ok';
      found: PatternFound[];
      not_searched: PatternNotSearched[];
      /** The pack's note on the table: its definitions are its own. */
      source: string;
    }
  | { status: 'unavailable'; reason: Missing };

export type PatternMember = { id: string; sign: ZodiacSign };

/**
 * The patterns of `table` among `members` (bodies, in chart order) over the chart's own `aspects`; `inUse` holds the aspect ids the orb
 * preset looks for. Members are interchangeable: a match is a set of bodies. A smaller pattern that lies wholly inside a larger match
 * the larger one lists in `suppresses` is hidden.
 */
export function findPatterns(
  table: PatternsData,
  members: readonly PatternMember[],
  aspects: readonly WesternAspect[],
  inUse: ReadonlySet<string>,
): { found: PatternFound[]; not_searched: PatternNotSearched[] } {
  const pair = (a: string, b: string) => (a < b ? `${a}\0${b}` : `${b}\0${a}`);
  const between = new Map<string, WesternAspect>();
  for (const x of aspects) between.set(pair(x.a, x.b), x);
  const ids = members.map((m) => m.id);
  const matches: (PatternFound & { row: PatternRow | null })[] = [];
  const not_searched: PatternNotSearched[] = [];

  for (const row of table.patterns) {
    const lacking = [...new Set(row.edges.map((e) => e[2]))].filter((a) => !inUse.has(a));
    if (lacking.length) {
      not_searched.push({ pattern: row.id, reason: 'aspect_not_in_use', aspects: lacking });
      continue;
    }
    const slot = new Map(row.nodes.map((n, i) => [n, i]));
    const edges = row.edges.map(
      ([a, b, asp]) => [slot.get(a) as number, slot.get(b) as number, asp] as const,
    );
    const seen = new Set<string>();
    const pick: number[] = [];
    const walk = (k: number) => {
      if (k === row.nodes.length) {
        const key = [...pick].sort((a, b) => a - b).join(',');
        if (seen.has(key)) return;
        seen.add(key);
        matches.push({
          pattern: row.id,
          bodies: [...pick].sort((a, b) => a - b).map((i) => ids[i] as string),
          aspects: edges.map(
            ([i, j]) =>
              between.get(
                pair(ids[pick[i] as number] as string, ids[pick[j] as number] as string),
              ) as WesternAspect,
          ),
          row,
        });
        return;
      }
      for (let m = 0; m < ids.length; m++) {
        if (pick.slice(0, k).includes(m)) continue;
        pick[k] = m;
        // Every edge between this slot and one already placed must be the aspect the pattern names.
        const ok = edges.every(([i, j, asp]) => {
          if (Math.max(i, j) !== k) return true;
          return (
            between.get(pair(ids[pick[i] as number] as string, ids[pick[j] as number] as string))
              ?.aspect === asp
          );
        });
        if (ok) walk(k + 1);
      }
      pick.length = k;
    };
    walk(0);
  }
  // Hide a smaller pattern that lies wholly inside a match of a larger one that lists it, judged on every match found (order does not matter).
  const hidden = (m: (typeof matches)[number]) =>
    matches.some(
      (big) =>
        big.row?.suppresses.includes(m.pattern) &&
        m.bodies.every((b) => big.bodies.includes(b)) &&
        big !== m,
    );
  const found: PatternFound[] = matches.filter((m) => !hidden(m)).map(({ row: _row, ...m }) => m);

  for (const c of table.clusters) {
    // by === 'sign': three or more bodies in one sign (the pack's number), counted among the same members as the patterns.
    const signs = [...new Set(members.map((m) => m.sign))];
    for (const sign of signs) {
      const inSign = members.filter((m) => m.sign === sign).map((m) => m.id);
      if (inSign.length >= c.min_bodies)
        found.push({ pattern: c.id, bodies: inSign, aspects: [], sign });
    }
  }
  return { found, not_searched };
}
