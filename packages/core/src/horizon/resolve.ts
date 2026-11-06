import { IsoDate } from '../domain/common.js';
import type { Horizon } from '../domain/prediction.js';
import { addDays, wallClock, zonedTimestamp } from '../time.js';
import { type HorizonAnchor, parseRelativeHorizon } from './parse.js';
import { MAX_PHRASE } from './tokens.js';

export const DEFAULT_CHECK_IN_DAYS = 21;

type HorizonLike =
  | {
      kind?: 'absolute' | 'relative' | 'open' | undefined;
      from?: string | null | undefined;
      to?: string | null | undefined;
      relative?: string | null | undefined;
    }
  | undefined;

function phraseOf(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  let s = v.trim().slice(0, MAX_PHRASE);
  const last = s.charCodeAt(s.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) s = s.slice(0, -1); // the cut split a surrogate pair
  return s.trimEnd() || null;
}

function isoDate(v: unknown): string | null {
  return typeof v === 'string' && IsoDate.safeParse(v).success ? v : null;
}

/**
 * Normalises a horizon-ish input (a trailer horizon or undefined) into a Horizon that satisfies
 * `HorizonInput`. A phrase our grammar parses wins over given dates (models miscompute dates);
 * otherwise valid given dates are kept (swapped when reversed) with the phrase; otherwise open.
 * `kind` is advisory: it never makes an undated horizon absolute. Never throws for bad horizon
 * input; an invalid anchor (timestamp or zone) throws RangeError when a phrase needs it.
 */
export function resolveHorizon(h: HorizonLike, anchor: HorizonAnchor): Horizon {
  const relative = phraseOf(h?.relative);
  const parsed = relative === null ? null : parseRelativeHorizon(relative, anchor);
  if (parsed) return { kind: 'relative', ...parsed, relative };
  let from = isoDate(h?.from);
  let to = isoDate(h?.to);
  if (from && to && from > to) [from, to] = [to, from];
  if (from || to) return { kind: relative ? 'relative' : 'absolute', from, to, relative };
  return { kind: 'open', from: null, to: null, relative };
}

/**
 * `horizon.to` at the wall-clock time of `occurred_at` in the reading's tz (a time skipped by DST
 * moves forward, an ambiguous one takes the earlier instant), else `occurred_at + 21 days`.
 * Throws RangeError for an invalid anchor or a `to` that is not a date.
 */
export function defaultCheckInAt(horizon: Pick<Horizon, 'to'>, anchor: HorizonAnchor): string {
  if (!horizon.to) return addDays(anchor.occurred_at, DEFAULT_CHECK_IN_DAYS, anchor.tz);
  const time = wallClock(anchor.occurred_at, anchor.tz).slice(10);
  return zonedTimestamp(`${horizon.to}${time}`, anchor.tz, 'compatible');
}
