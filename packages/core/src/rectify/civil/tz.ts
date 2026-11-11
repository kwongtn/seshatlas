// MRE civil/ (K1): the ONLY file under rectify/ that touches `Intl` (contracts 11.7). It turns a runtime's own time-zone data into
// the explicit `TzSegment[]` every other kernel takes as an argument, so a kernel never asks ICU anything.
import type { TzSegment } from '../types.js';

const DAY_MS = 86_400_000;
/** Probe spacing of the offset scan. */
// shortcut: two offset changes closer together than one day would be missed (none known in tzdata); lower STEP_MS if a zone ever needs it.
const STEP_MS = DAY_MS;
// Offsets like "+08:00" are accepted by newer ICU as zones; a place carries an IANA name, so they are refused (as `time.ts` does).
const IANA_NAME = /^[A-Za-z][A-Za-z0-9_+\-/]*$/;

// Valid zones only, so arbitrary input cannot grow the cache.
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterOf(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (f) return f;
  if (!IANA_NAME.test(tz)) throw new RangeError(`Not an IANA time zone: ${tz}`);
  f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }); // throws RangeError for an unknown zone
  formatters.set(tz, f);
  return f;
}

/** Seconds east of UTC at the whole second containing `ms`: the wall clock Intl prints (it prints seconds) minus the instant. */
function offsetSeconds(f: Intl.DateTimeFormat, ms: number): number {
  const whole = Math.floor(ms / 1000) * 1000;
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(whole)) p[part.type] = Number(part.value);
  const wall = new Date(0);
  wall.setUTCFullYear(p.year ?? 0, (p.month ?? 1) - 1, p.day ?? 1); // keeps years 0-99 literal, unlike Date.UTC
  wall.setUTCHours(p.hour ?? 0, p.minute ?? 0, p.second ?? 0, 0);
  return (wall.getTime() - whole) / 1000;
}

/**
 * The UTC offset of `tz` over [fromMs, toMs) as contiguous segments (the first starts at `fromMs`, the last ends at `toMs`, a new
 * segment wherever the offset changes). Offsets are in whole seconds (pre-1900 local mean time has them: `Asia/Shanghai` in 1895
 * is +08:05:43) and each boundary is a whole second, found by bisection. Throws RangeError for an unknown zone. An empty or
 * reversed range gives `[]`.
 */
export function buildTzSegments(tz: string, fromMs: number, toMs: number): TzSegment[] {
  const f = formatterOf(tz);
  if (!(toMs > fromMs)) return [];
  const out: TzSegment[] = [];
  const last = toMs - 1;
  let segFrom = fromMs;
  let segOff = offsetSeconds(f, fromMs);
  let lo = fromMs; // an instant at or after segFrom whose offset is segOff
  while (lo < last) {
    const hi = Math.min(lo + STEP_MS, last);
    while (offsetSeconds(f, hi) !== segOff) {
      // Offset changes in (lo, hi]: bisect on whole seconds for the first one that differs.
      let a = Math.floor(lo / 1000);
      let b = Math.floor(hi / 1000);
      while (b - a > 1) {
        const m = a + Math.floor((b - a) / 2);
        if (offsetSeconds(f, m * 1000) === segOff) a = m;
        else b = m;
      }
      const at = b * 1000;
      out.push({ from: segFrom, to: at, offset_s: segOff });
      segFrom = at;
      segOff = offsetSeconds(f, at);
      lo = at;
    }
    lo = hi;
  }
  out.push({ from: segFrom, to: toMs, offset_s: segOff });
  return out;
}
