// Calendar arithmetic on civil dates (the reading's own calendar): no instants, no zones.

export interface Ymd {
  y: number;
  /** 1..12 */
  m: number;
  d: number;
}

export type Period = 'week' | 'month' | 'quarter' | 'year';

/** Normalises overflowing parts (month 13, day 0, day 40) the way the proleptic Gregorian calendar does. */
function civil(y: number, monthIndex: number, d: number): Ymd {
  const t = new Date(0);
  t.setUTCFullYear(y, monthIndex, d); // keeps years 0-99 literal, unlike Date.UTC
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function daysInMonth(y: number, m: number): number {
  return civil(y, m, 0).d;
}

export function plusDays(a: Ymd, n: number): Ymd {
  return civil(a.y, a.m - 1, a.d + n);
}

/** Keeps the day number, clamped to the target month (Jan 31 + 1 month = Feb 28 or 29). */
export function plusMonths(a: Ymd, n: number): Ymd {
  const first = civil(a.y, a.m - 1 + n, 1);
  return { ...first, d: Math.min(a.d, daysInMonth(first.y, first.m)) };
}

/** 0 = Monday .. 6 = Sunday (ISO). */
export function isoWeekday(a: Ymd): number {
  const t = new Date(0);
  t.setUTCFullYear(a.y, a.m - 1, a.d);
  return (t.getUTCDay() + 6) % 7;
}

/** First and last day of the period containing `a`. */
export function periodBounds(p: Period, a: Ymd): [Ymd, Ymd] {
  if (p === 'week') {
    const start = plusDays(a, -isoWeekday(a));
    return [start, plusDays(start, 6)];
  }
  if (p === 'year')
    return [
      { y: a.y, m: 1, d: 1 },
      { y: a.y, m: 12, d: 31 },
    ];
  const first = p === 'quarter' ? a.m - ((a.m - 1) % 3) : a.m;
  const last = p === 'quarter' ? first + 2 : first;
  return [
    { y: a.y, m: first, d: 1 },
    { y: a.y, m: last, d: daysInMonth(a.y, last) },
  ];
}

export function compareYmd(a: Ymd, b: Ymd): number {
  return a.y - b.y || a.m - b.m || a.d - b.d;
}

/** `YYYY-MM-DD`; reads the date part of a wall-clock or date string. */
export function parseYmd(s: string): Ymd {
  return { y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)), d: Number(s.slice(8, 10)) };
}

/** `YYYY-MM-DD`, or undefined past 9999-12-31 (not an IsoDate). */
export function formatYmd(a: Ymd): string | undefined {
  if (a.y > 9999) return undefined;
  const p = (n: number, w: number) => String(n).padStart(w, '0');
  return `${p(a.y, 4)}-${p(a.m, 2)}-${p(a.d, 2)}`;
}
