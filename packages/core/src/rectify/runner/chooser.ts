// MRE runner chooser (contracts 6.5.2 and 7.4). Pure: imports types.ts only, reads no clock and no environment.
// A runner is usable when this place has it and the server is not switched off. The person's order decides. A need that
// no usable runner serves is not dropped or degraded here: it comes back with the capability that blocks it and a reason.

import {
  type Capability,
  type QuestionId,
  RUNNER_PROVIDES,
  type RunnerKind,
  type Unavailable,
} from '../types.js';

/** Who switched server compute off: the operator's environment or the person in Settings. `null`: it is on. */
export type ServerOff = 'operator' | 'person' | null;

/** What the chooser knows about the place it runs in. */
export type Switches = {
  order: readonly RunnerKind[];
  available: Readonly<Record<RunnerKind, boolean>>;
  serverOff: ServerOff;
};

/**
 * `requires` is null only when the need names no capability and no runner is usable at all: nothing can be named then.
 */
export type RunnerChoice =
  | { ok: true; runner: RunnerKind }
  | { ok: false; requires: Capability | null; reason: Unavailable['reason'] };

/** A hard question and what its predicate needs (`requiredCapabilities` in the engine gives this shape). */
export type HardNeed = { question: QuestionId; requires: readonly Capability[] };

/** A soft technique: what it needs, and the alternatives its pack declares with an error budget. */
export type TechniqueNeed = {
  id: string;
  requires: readonly Capability[];
  accepts?: readonly Capability[];
};

export type DerivePlan = {
  /** The runner of the hard stage; null only when no runner is usable (see `RunnerChoice`). */
  hard: RunnerKind | null;
  /** `serves` is the capability set the runner was chosen for: an accepted alternative shows here, never silently. */
  soft: { technique: string; runner: RunnerKind; serves: readonly Capability[] }[];
  unavailable: Unavailable[];
};

const usableOf = (a: Switches): RunnerKind[] =>
  a.order.filter((r) => a.available[r] && (r !== 'server' || a.serverOff === null));

const provides = (r: RunnerKind, c: Capability): boolean => RUNNER_PROVIDES[r].includes(c);

/** The first usable runner of the order that provides every capability of one of the sets, with that set. */
function firstServing(
  a: Switches,
  sets: readonly (readonly Capability[])[],
): { runner: RunnerKind; serves: readonly Capability[] } | null {
  const usable = usableOf(a);
  for (const runner of a.order) {
    if (!usable.includes(runner)) continue;
    const serves = sets.find((s) => s.every((c) => provides(runner, c)));
    if (serves) return { runner, serves };
  }
  return null;
}

/** Why a need is blocked: the first capability that no usable runner provides, and the plain reason for it. */
function blockedBy(
  a: Switches,
  requires: readonly Capability[],
): { requires: Capability | null; reason: Unavailable['reason'] } {
  const usable = usableOf(a);
  // The fallback is unreachable with RUNNER_PROVIDES (the server provides all): a failed need always has a blocked capability.
  const blocked = requires.find((c) => !usable.some((r) => provides(r, c))) ?? requires[0] ?? null;
  if (
    blocked === null ||
    a.serverOff === null ||
    !a.order.includes('server') ||
    !provides('server', blocked)
  ) {
    return { requires: blocked, reason: 'no_runner_provides' };
  }
  return {
    requires: blocked,
    reason:
      a.serverOff === 'operator' ? 'server_disabled_by_operator' : 'server_disabled_by_person',
  };
}

/**
 * A technique's capability sets: its requires, then each with one capability replaced by an accepted alternative.
 * An alternative stands in for one required capability (`ephemeris.swiss` by `ephemeris.astronomy`).
 */
function optionsOf(
  requires: readonly Capability[],
  accepts: readonly Capability[],
): Capability[][] {
  const sets: Capability[][] = [[...requires]];
  for (const c of requires) {
    for (const alt of accepts) sets.push(requires.map((x) => (x === c ? alt : x)));
  }
  return sets;
}

/** The runner of one need: the first usable runner of the order that provides all its capabilities (contracts 7.4). */
export function chooseRunner(a: Switches & { requires: readonly Capability[] }): RunnerChoice {
  const hit = firstServing(a, [a.requires]);
  return hit ? { ok: true, runner: hit.runner } : { ok: false, ...blockedBy(a, a.requires) };
}

/**
 * The plan of one derive: the hard runner, the runner of each technique, and every need no runner serves, named.
 * Hard questions keep their input order, then techniques theirs; a question with no capability to name (only when no
 * runner is usable) is not listed, and `hard` is null, so the caller must say that no runner is available.
 */
export function planDerive(
  a: Switches & { hard: readonly HardNeed[]; techniques: readonly TechniqueNeed[] },
): DerivePlan {
  const unavailable: Unavailable[] = [];
  const serving: HardNeed[] = [];
  for (const q of a.hard) {
    if (firstServing(a, [q.requires])) {
      serving.push(q);
      continue;
    }
    const why = blockedBy(a, q.requires);
    if (why.requires !== null) {
      unavailable.push({
        what: 'question',
        id: q.question,
        requires: why.requires,
        reason: why.reason,
      });
    }
  }
  // The hard stage runs once, on the first runner that provides every servable question's capabilities.
  const union = [...new Set(serving.flatMap((q) => q.requires))].sort();
  const hard = firstServing(a, [union])?.runner ?? null;

  const soft: DerivePlan['soft'] = [];
  for (const t of a.techniques) {
    if (t.requires.length === 0) throw new RangeError(`technique ${t.id} names no requires`);
    const hit = firstServing(a, optionsOf(t.requires, t.accepts ?? []));
    if (hit) {
      soft.push({ technique: t.id, runner: hit.runner, serves: hit.serves });
      continue;
    }
    const why = blockedBy(a, t.requires);
    if (why.requires !== null) {
      unavailable.push({ what: 'technique', id: t.id, requires: why.requires, reason: why.reason });
    }
  }
  return { hard, soft, unavailable };
}
