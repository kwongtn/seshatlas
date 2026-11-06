// Calendar-day arithmetic for the heatmap and streaks. Days are `YYYY-MM-DD` strings (local dates);
// shifting them in UTC avoids any time zone, since a calendar date has none.
import { wallClock } from '@seshatlas/core';

export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Today's date in `tz`. */
export function todayIn(tz: string, now: number = Date.now()): string {
  return wallClock(new Date(now).toISOString(), tz).slice(0, 10);
}

/** Monday = 0 … Sunday = 6. */
export function weekday(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** Heatmap intensity 0–4 from a day's count (fixed steps, so a busy day elsewhere does not fade this one). */
export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  return count <= 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
}

/**
 * Consecutive days with at least one entry, ending today, or yesterday while today has none yet
 * (an unrecorded today does not break the run). Bounded by the days given (the calendar route spans
 * at most 400 days).
 */
export function currentStreak(
  days: readonly { date: string; count: number }[],
  today: string,
): number {
  const have = new Set(days.filter((d) => d.count > 0).map((d) => d.date));
  let day = have.has(today) ? today : shiftDate(today, -1);
  let n = 0;
  while (have.has(day)) {
    n++;
    day = shiftDate(day, -1);
  }
  return n;
}
