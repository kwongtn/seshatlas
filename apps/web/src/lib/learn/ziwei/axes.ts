// The unit lists of the stack (plan 5.2): which list belongs to which parent, which unit holds a moment, and how a unit reads in a typed
// twin. The lists come from the server (`axis` of `POST /api/learn/flow`, ADR-0091/0094) with their own `from`/`to`, so nothing here
// knows what a leap month is or how long a month lasts: it only compares instants and follows parents. Pure; no clock, no network.
import type {
  DailyUnit,
  DecadalUnit,
  HourlyUnit,
  MonthlyUnit,
  YearlyUnit,
  ZiweiAxisSpec,
} from '@seshatlas/core';
import { epochMs } from '@seshatlas/core';
import type { Unit } from '../granularity.js';

export const LEVELS = ['decadal', 'yearly', 'monthly', 'daily', 'hourly'] as const;
export type Level = (typeof LEVELS)[number];

export type UnitOf = {
  decadal: DecadalUnit;
  yearly: YearlyUnit;
  monthly: MonthlyUnit;
  daily: DailyUnit;
  hourly: HourlyUnit;
};
export type AnyUnit = UnitOf[Level];
export type Lists = { [L in Level]?: readonly UnitOf[L][] };

/** The step size each list is stepped in. */
export const LEVEL_UNIT: Record<Level, Unit> = {
  decadal: 'decade',
  yearly: 'year',
  monthly: 'month',
  daily: 'day',
  hourly: 'shichen',
};
/** How many lists the scrubbers show for a step size (the slices step inside the 时辰, so they show all five). */
export function depthOf(unit: Unit): number {
  const at = LEVELS.findIndex((l) => LEVEL_UNIT[l] === unit);
  return at < 0 ? LEVELS.length : at + 1;
}

/** The request that lists `level` inside its parent unit (the parent is the unit of the level above). */
export function specFor(level: Level, parent: AnyUnit | undefined): ZiweiAxisSpec | undefined {
  if (level === 'decadal') return { layer: 'decadal' };
  if (!parent) return undefined;
  switch (level) {
    case 'yearly':
      return { layer: 'yearly', decadal: (parent as DecadalUnit).ordinal };
    case 'monthly':
      return { layer: 'monthly', year: (parent as YearlyUnit).year };
    case 'daily': {
      const m = parent as MonthlyUnit;
      return { layer: 'daily', year: m.year, month: m.month, leap: m.is_leap };
    }
    case 'hourly':
      return { layer: 'hourly', date: (parent as DailyUnit).solar_date };
  }
}

export const specKey = (spec: ZiweiAxisSpec) => JSON.stringify(spec);

/** Start and end of a unit as instants. */
export const spanMs = (u: { from: string; to: string }) => ({
  from: epochMs(u.from),
  to: epochMs(u.to),
});

/**
 * The index of the unit holding the instant `ms`; the first or the last unit when it lies before or after the whole list (a month of a
 * year that begins a little after the 流年 does); -1 for an empty list. The lists tile their parent, so at most one holds it.
 */
export function unitHolding(units: readonly { from: string; to: string }[], ms: number): number {
  if (units.length === 0) return -1;
  const at = units.findIndex((u) => {
    const s = spanMs(u);
    return s.from <= ms && ms < s.to;
  });
  if (at >= 0) return at;
  return ms < epochMs((units[0] as { from: string }).from) ? 0 : units.length - 1;
}

/** Does the instant lie inside the list's whole range? */
export function covers(units: readonly { from: string; to: string }[], ms: number): boolean {
  const first = units[0];
  const last = units[units.length - 1];
  return !!first && !!last && epochMs(first.from) <= ms && ms < epochMs(last.to);
}

/** A unit of a list inside a parent that is itself a part (the two halves of a 闰月): only the days of that part. */
export function within<T extends { from: string; to: string }>(
  units: readonly T[],
  parent: { from: string; to: string } | undefined,
): T[] {
  if (!parent) return [...units];
  const p = spanMs(parent);
  return units.filter((u) => {
    const s = epochMs(u.from);
    return s >= p.from && s < p.to;
  });
}

/** How a unit reads in the twin field (short, and the same text the field accepts): an age range, a year, a month, a day, a branch. */
export function unitKey(level: Level, u: AnyUnit): string {
  switch (level) {
    case 'decadal': {
      const d = u as DecadalUnit;
      return d.age_range[0] === d.age_range[1]
        ? String(d.age_range[0])
        : `${d.age_range[0]}-${d.age_range[1]}`;
    }
    case 'yearly':
      return String((u as YearlyUnit).year);
    case 'monthly': {
      const m = u as MonthlyUnit;
      const base = `${m.is_leap ? '闰' : ''}${m.month}`;
      return m.part === 'normal' ? base : `${base}.${m.part === 'first' ? 1 : 2}`;
    }
    case 'daily':
      return String((u as DailyUnit).day);
    case 'hourly': {
      const h = u as HourlyUnit;
      return h.late_zi ? `${h.branch}*` : h.branch;
    }
  }
}

/** The index of the unit a typed twin text names; undefined when none does. Dashes of any kind read alike. */
export function unitFromKey(
  level: Level,
  units: readonly AnyUnit[],
  text: string,
): number | undefined {
  const norm = (s: string) => s.trim().replace(/[–—−]/g, '-');
  const want = norm(text);
  const at = units.findIndex((u) => norm(unitKey(level, u)) === want);
  return at < 0 ? undefined : at;
}
