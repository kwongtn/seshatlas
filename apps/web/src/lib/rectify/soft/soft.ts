// Soft evidence on the screen (MRE SO6): the arithmetic the panel shows, apart from the markup so it can be tested without a browser.
// Everything here compares counts the engine made (`TimeWindow.support`, SO5). Nothing is a probability, nothing is summed across
// windows, and nothing returns or changes a time range (P1, contracts 11.4).
import type { Capability, SoftScore, TimeWindow } from '@seshatlas/core';
import type { MessageKey } from '../../i18n/index.svelte.js';

export type Support = NonNullable<TimeWindow['support']>;
export type ScoredWindow = TimeWindow & { support: Support };

/** How many ticked techniques a case may hold (`CaseSettings.soft.techniques` is capped at 20 by the contract). */
export const SOFT_TECHNIQUES_MAX = 20;

/** Windows the panel lists before "show all". */
export const SHOWN_FIRST = 10;

/** `a` held more of what it tried than `b`? Cross-multiplied, so no division. A score with nothing tried never beats one. */
const better = (a: SoftScore, b: SoftScore) =>
  a.tried > 0 && (b.tried === 0 || a.held * b.tried > b.held * a.tried);

/**
 * The windows that have a count, best share held of tried first, a window with nothing tried last, ties by start then id.
 * A ranking only: the input is not changed and no window is dropped.
 */
export function rankWindows(windows: readonly TimeWindow[]): ScoredWindow[] {
  const scored = windows.filter((w): w is ScoredWindow => w.support !== undefined);
  return scored.sort((a, b) =>
    better(a.support, b.support)
      ? -1
      : better(b.support, a.support)
        ? 1
        : a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/**
 * Of the shifted copies that had something to try, how many held the same rules at least as often as the window itself. `null`
 * when the window tried nothing (there is nothing to compare) or no copy could be counted (a copy with no zone data or no chart).
 */
export function controlTally(s: Support): { asOften: number; counted: number } | null {
  const counted = s.control.filter((c) => c.tried > 0);
  if (s.tried === 0 || counted.length === 0) return null;
  return {
    asOften: counted.filter((c) => !better(s, c)).length,
    counted: counted.length,
  };
}

/** A window carries `support` only after the soft stage. */
export const hasCounts = (windows: readonly TimeWindow[]) => windows.some((w) => w.support);

/** `2025-03-04T05:10:00` as `2025-03-04 05:10:00`: the date and the clock as the engine gave them, no rounding. */
export const clockText = (local: string) => local.replace('T', ' ');

/** The words the window's first clock is shown with; the other civil variants and places are counted, not listed. */
export function windowClock(w: TimeWindow): { from: string; to: string; more: number } {
  const first = w.local[0];
  return first
    ? { from: clockText(first.from), to: clockText(first.to), more: w.local.length - 1 }
    : { from: new Date(w.start).toISOString(), to: new Date(w.end).toISOString(), more: 0 };
}

/** The catalog key of the plain name of each capability a technique can need. */
export const CAPABILITY_KEY: Readonly<Record<Capability, MessageKey>> = {
  'kernel.pillars': 'rectify.soft.cap.pillars',
  'kernel.sun': 'rectify.soft.cap.sun',
  'kernel.angles': 'rectify.soft.cap.angles',
  'civil.tz': 'rectify.soft.cap.civilTime',
  'chart.ziwei': 'rectify.soft.cap.ziwei',
  'ephemeris.astronomy': 'rectify.soft.cap.astronomy',
  'ephemeris.swiss': 'rectify.soft.cap.swiss',
};
