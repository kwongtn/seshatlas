// Pure helpers of the run panel (MRE.3 U3): the words a number or a code turns into, apart from the markup so they can be tested
// without a browser. Nothing here reads a clock or decides anything about a search; the run store does that.
import type {
  Capability,
  CaseSettings,
  DerivePlan,
  QuestionPack,
  Unavailable,
} from '@seshatlas/core';
import type { MessageKey } from '../../i18n/index.svelte.js';
import type { RunFailure } from './run.svelte.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** Time left as whole seconds, minutes or hours, chosen like the estimate line (`EstimateBox`); never less than 1. */
export function leftIn(ms: number): { unit: 'seconds' | 'minutes' | 'hours'; n: number } {
  if (ms < 90 * SECOND) return { unit: 'seconds', n: Math.max(1, Math.ceil(ms / SECOND)) };
  if (ms < 90 * MINUTE) return { unit: 'minutes', n: Math.ceil(ms / MINUTE) };
  return { unit: 'hours', n: Math.ceil(ms / (60 * MINUTE)) };
}

/** The sentence for a run that ended without a result. A code this list does not know reads as `INTERNAL`. */
export function failureKey(f: Pick<RunFailure, 'code' | 'detail'>): MessageKey {
  switch (f.code) {
    case 'COMPUTE_DISABLED':
      return f.detail === 'OPERATOR_DISABLED'
        ? 'rectify.run.fail.disabledOperator'
        : 'rectify.run.fail.disabledPerson';
    case 'COMPUTE_BUSY':
      return f.detail === 'PER_USER_CONCURRENT'
        ? 'rectify.run.fail.busyConcurrent'
        : f.detail === 'JOBS_PER_DAY'
          ? 'rectify.run.fail.busyDaily'
          : 'rectify.run.fail.COMPUTE_BUSY';
    case 'WORKER_LOST':
      return 'rectify.run.fail.WORKER_LOST';
    case 'TIME_BUDGET':
      return 'rectify.run.fail.TIME_BUDGET';
    case 'MEMORY':
      return 'rectify.run.fail.MEMORY';
    case 'UNAVAILABLE':
      return 'rectify.run.fail.UNAVAILABLE';
    case 'INPUT_INVALID':
      return 'rectify.run.fail.INPUT_INVALID';
    case 'COMPUTE_TOO_LARGE':
      return 'rectify.run.fail.COMPUTE_TOO_LARGE';
    default:
      return 'rectify.run.fail.INTERNAL';
  }
}

/** A failure on the server that the browser could still try (it was the server that stopped, not the browser). */
export const browserCouldTry = (f: Pick<RunFailure, 'runner'>) => f.runner === 'server';

/**
 * The questions and techniques that cannot run here: the chooser's plain reasons first (R4, which knows the switches), then the
 * engine's generic rows for anything the chooser did not list. The engine's rows are only passed when they belong to today's input.
 */
export function mergeUnavailable(
  planned: readonly Unavailable[],
  fromEngine: readonly Unavailable[],
): Unavailable[] {
  const seen = new Set(planned.map((u) => `${u.what}:${u.id}`));
  return [...planned, ...fromEngine.filter((u) => !seen.has(`${u.what}:${u.id}`))];
}

/** The catalog key of the plain name of each capability. */
export const CAPABILITY_KEY: Readonly<Record<Capability, MessageKey>> = {
  'kernel.pillars': 'rectify.run.cap.pillars',
  'kernel.sun': 'rectify.run.cap.sun',
  'kernel.angles': 'rectify.run.cap.angles',
  'civil.tz': 'rectify.run.cap.civilTime',
  'chart.ziwei': 'rectify.run.cap.ziwei',
  'ephemeris.astronomy': 'rectify.run.cap.astronomy',
  'ephemeris.swiss': 'rectify.run.cap.swiss',
};

/** The catalog key and values of the one-line state of the life events beside the search: how many, and whether they rank the windows. */
export type EventsLine = {
  key: MessageKey;
  n?: number;
  /** Techniques ranking, and how many ticked ones cannot run here. */
  m?: number;
  k?: number;
  /** The plain reason of the first technique that cannot run, when none can. */
  reason?: MessageKey;
};

/**
 * "Life events: N entered; M techniques ranking the windows", or why nothing ranks them: no events, the ranking switched off, a pack with
 * no techniques, none ticked, or none able to run here (with the plain reason). `plan` is null until the run store has priced the case.
 * Mechanics only (P2).
 */
export function eventsLine(a: {
  events: number;
  soft: CaseSettings['soft'];
  pack: Pick<QuestionPack, 'techniques'>;
  plan: DerivePlan | null;
}): EventsLine {
  const n = a.events;
  if (n === 0) return { key: 'rectify.run.events.none' };
  if (!a.soft.enabled) return { key: 'rectify.run.events.off', n };
  if (a.pack.techniques.length === 0) return { key: 'rectify.run.events.noTechniques', n };
  if (!a.pack.techniques.some((x) => a.soft.techniques.includes(x.id)))
    return { key: 'rectify.run.events.noneTicked', n };
  if (!a.plan) return { key: 'rectify.run.events.preparing', n };
  const m = a.plan.soft.length;
  const cannot = a.plan.unavailable.filter((u) => u.what === 'technique');
  if (m === 0) {
    const first = cannot[0];
    return first
      ? {
          key: 'rectify.run.events.blocked',
          n,
          reason: `rectify.run.unavail.reason.${first.reason}`,
        }
      : { key: 'rectify.run.events.preparing', n }; // the plan is older than the settings
  }
  return cannot.length > 0
    ? { key: 'rectify.run.events.rankingSome', n, m, k: cannot.length }
    : { key: 'rectify.run.events.ranking', n, m };
}
