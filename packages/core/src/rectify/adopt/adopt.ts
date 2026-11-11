// MRE Adopt helpers (plan 6.9, contract section 3, brief A1): the provenance text, the default time inside a window,
// the "documented" test that gates a replace, and the Rodden-style grade of a source. Pure: no clock, no node: import.
import type { EntityBirth } from '../../domain/entity.js';

const FIVE_MINUTES_MS = 5 * 60_000;

/** Where a person's birth time came from (plan 5, "Provenance grades"). */
export type RoddenSource =
  | 'documented'
  | 'memory'
  | 'biography'
  | 'conflicting'
  | 'unknown'
  | 'rectified';

const RODDEN: Record<RoddenSource, 'AA' | 'A' | 'B' | 'DD' | 'X' | 'C'> = {
  documented: 'AA',
  memory: 'A',
  biography: 'B',
  conflicting: 'DD',
  unknown: 'X',
  rectified: 'C',
};

/** The closest Rodden-style grade of a source (the schema's own words: B is a biography or an unsourced quote). */
export function roddenOf(a: { source: RoddenSource }): 'AA' | 'A' | 'B' | 'DD' | 'X' | 'C' {
  return RODDEN[a.source];
}

/**
 * A birth is documented when its time is `exact` or it is graded AA or A. A time rectified by MRE is graded C
 * and is NOT documented, so it may be replaced without the typed confirm.
 */
export function isDocumentedBirth(b: EntityBirth | null): boolean {
  return (
    b !== null && (b.time_known === 'exact' || b.reliability === 'AA' || b.reliability === 'A')
  );
}

/** The `source` text written on Adopt: `rectified (MRE case <id>, window <a>-<b>[, support <n of m>], <date>)`. */
export function adoptSource(a: {
  caseId: string;
  window: { start: number; end: number };
  support?: { held: number; tried: number };
  date: string;
}): string {
  const support = a.support ? `, support ${a.support.held} of ${a.support.tried}` : '';
  return `rectified (MRE case ${a.caseId}, window ${a.window.start}-${a.window.end}${support}, ${a.date})`;
}

/**
 * The default birth time: the middle of the window, rounded to 5 minutes and kept inside [start, end)
 * (the window is half-open). A window narrower than 5 minutes takes its middle, unrounded.
 */
export function defaultAdoptTime(window: { start: number; end: number }): number {
  const { start, end } = window;
  const mid = Math.floor((start + end) / 2);
  if (end - start < FIVE_MINUTES_MS) return mid;
  // The 5-minute multiples inside [start, end) form a run; the nearest to the middle is that run clamped.
  const first = Math.ceil(start / FIVE_MINUTES_MS) * FIVE_MINUTES_MS;
  const last = Math.floor((end - 1) / FIVE_MINUTES_MS) * FIVE_MINUTES_MS;
  return Math.min(Math.max(Math.round(mid / FIVE_MINUTES_MS) * FIVE_MINUTES_MS, first), last);
}
