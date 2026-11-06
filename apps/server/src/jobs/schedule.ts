// When the nightly jobs are due: the daily slot `HH:mm` in the owner's zone. Pure functions of an
// instant, so the scheduler is testable with a fake clock and DST needs no special case (a time inside
// a spring-forward gap runs just after it; one in a fall-back overlap runs at its first occurrence).
import { epochMs, toOffsetTimestamp, wallClock, zonedTimestamp } from '@seshatlas/core';

const DAY_MS = 24 * 3_600_000;

function slotOn(date: string, time: string, tz: string): number {
  return epochMs(zonedTimestamp(`${date}T${time}:00`, tz));
}

const shiftDay = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** The latest slot at or before `now`. */
export function lastSlot(now: number, tz: string, time: string): number {
  const today = wallClock(toOffsetTimestamp(now, tz), tz).slice(0, 10);
  const slot = slotOn(today, time, tz);
  return slot <= now ? slot : slotOn(shiftDay(today, -1), time, tz);
}

/** The first slot after `now`. */
export function nextSlot(now: number, tz: string, time: string): number {
  const today = wallClock(toOffsetTimestamp(now, tz), tz).slice(0, 10);
  const slot = slotOn(today, time, tz);
  return slot > now ? slot : slotOn(shiftDay(today, 1), time, tz);
}
