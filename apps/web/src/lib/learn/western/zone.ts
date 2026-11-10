// The civil clock of a place, and its instant. The scene time is an INSTANT (epoch ms); the person edits the PLACE's clock, so the
// lab converts both ways. Intl formats a number (never a Date object), so no clock is read here. A zone is an IANA name, or the
// what-if fixed offset, which is a teaching tool and not a place.
import { civilFromDay, dayNumber } from '../axis-format.js';

export type ZoneRule = { kind: 'iana'; id: string } | { kind: 'fixed'; seconds: number };

export interface Civil {
  /** Days from 1970-01-01 of the civil date. */
  day: number;
  /** Minutes since the civil midnight. */
  minutes: number;
  seconds: number;
  year: number;
  month: number;
  dayOfMonth: number;
  hour: number;
  minute: number;
}

const formats = new Map<string, Intl.DateTimeFormat>();
function format(zone: string): Intl.DateTimeFormat {
  let f = formats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formats.set(zone, f);
  }
  return f;
}

/** Local civil seconds (counted from 1970-01-01 00:00 as if the clock were UTC) of an instant in a zone. */
function localSeconds(zone: string, ms: number): number {
  const p: Record<string, number> = {};
  for (const part of format(zone).formatToParts(ms))
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  return (
    dayNumber(p.year as number, p.month as number, p.day as number) * 86_400 +
    (p.hour as number) * 3600 +
    (p.minute as number) * 60 +
    (p.second as number)
  );
}

/** The zone's UTC offset in seconds at an instant. */
export function offsetAt(rule: ZoneRule, ms: number): number {
  return rule.kind === 'fixed' ? rule.seconds : localSeconds(rule.id, ms) - Math.floor(ms / 1000);
}

export function civilOf(rule: ZoneRule, ms: number): Civil {
  const local = Math.floor(ms / 1000) + offsetAt(rule, ms);
  const day = Math.floor(local / 86_400);
  const seconds = local - day * 86_400;
  const { year, month, day: dayOfMonth } = civilFromDay(day);
  return {
    day,
    minutes: Math.floor(seconds / 60),
    seconds,
    year,
    month,
    dayOfMonth,
    hour: Math.floor(seconds / 3600),
    minute: Math.floor((seconds % 3600) / 60),
  };
}

export type ClockIssue = 'gap' | 'overlap' | undefined;

/**
 * The instant of a civil reading in a zone. A reading the clock skipped (spring forward) is read with the offset before the change,
 * which lands after the gap; a reading the clock showed twice (fall back) is the earlier one: the app's `compatible` rule.
 */
export function instantOf(
  rule: ZoneRule,
  day: number,
  minutes: number,
  seconds = 0,
): { ms: number; issue: ClockIssue } {
  const local = (day * 86_400 + minutes * 60 + seconds) * 1000;
  if (rule.kind === 'fixed') return { ms: local - rule.seconds * 1000, issue: undefined };
  const before = offsetAt(rule, local - 86_400_000);
  const after = offsetAt(rule, local + 86_400_000);
  if (before === after) return { ms: local - before * 1000, issue: undefined };
  const a = local - before * 1000;
  const b = local - after * 1000;
  const okA = offsetAt(rule, a) === before;
  const okB = offsetAt(rule, b) === after;
  if (okA && okB) return { ms: Math.min(a, b), issue: 'overlap' };
  if (okA) return { ms: a, issue: undefined };
  if (okB) return { ms: b, issue: undefined };
  return { ms: a, issue: 'gap' };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** `UTC+8`, `UTC+5:30`, `UTC-3`, `UTC` from an offset in seconds. */
export function offsetText(seconds: number): string {
  if (seconds === 0) return 'UTC';
  const abs = Math.abs(seconds);
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  return `UTC${seconds < 0 ? '-' : '+'}${h}${m ? `:${pad(m)}` : ''}`;
}

/** `2026-11-10 14:35` (and seconds on request) of an instant on a zone's clock. */
export function clockText(rule: ZoneRule, ms: number, withSeconds = false): string {
  const c = civilOf(rule, ms);
  return `${pad(c.year, 4)}-${pad(c.month)}-${pad(c.dayOfMonth)} ${pad(c.hour)}:${pad(c.minute)}${withSeconds ? `:${pad(c.seconds % 60)}` : ''}`;
}

/** RFC 3339 in UTC (`Z`) of an instant: the server takes instants with an offset. Years 1000 to 3000 only. */
export function isoUtc(ms: number): string {
  const s = Math.floor(ms / 1000);
  const day = Math.floor(s / 86_400);
  const rest = s - day * 86_400;
  const { year, month, day: d } = civilFromDay(day);
  const frac = ms - s * 1000;
  return `${pad(year, 4)}-${pad(month)}-${pad(d)}T${pad(Math.floor(rest / 3600))}:${pad(Math.floor((rest % 3600) / 60))}:${pad(rest % 60)}${frac ? `.${pad(frac, 3)}` : ''}Z`;
}
