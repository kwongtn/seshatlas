// Pure formatters and parsers for the three kinds of twin field of an `AxisSlider`: a number, a calendar date and a time of
// day. Civil-calendar arithmetic only (no `Date`, no zone): a date is a day number counted from 1970-01-01, a time is minutes
// since midnight (or seconds, with the `seconds` flag). The zone and the instant are the lab's business.

/** Decimals needed to show a step, so that 0.1 + 0.2 shows as 0.3. */
export function decimalsOf(step: number): number {
  const s = String(step);
  if (s.includes('e-')) return Number(s.split('e-')[1]);
  return s.includes('.') ? (s.split('.')[1] ?? '').length : 0;
}

export const roundTo = (v: number, decimals: number): number => Number(v.toFixed(decimals));

/** A typed number: dot or comma as the decimal mark, a plain minus or the Unicode one. Undefined when it is not a number. */
export function parseNumber(text: string): number | undefined {
  const s = text.trim().replace(/−/g, '-').replace(',', '.');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

/** Days from 1970-01-01 for a proleptic Gregorian date (Howard Hinnant's civil-from-days, inverted). */
export function dayNumber(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function civilFromDay(days: number): { year: number; month: number; day: number } {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** `YYYY-MM-DD`, the value format of `<input type="date">`. */
export function formatIsoDate(days: number): string {
  const { year, month, day } = civilFromDay(days);
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** The day number of a `YYYY-MM-DD` text, or undefined when it is not a real calendar date. */
export function parseIsoDate(text: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!m) return undefined;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12 || day < 1) return undefined;
  const n = dayNumber(year, month, day);
  const back = civilFromDay(n);
  return back.year === year && back.month === month && back.day === day ? n : undefined;
}

/** `HH:MM` (or `HH:MM:SS` with `seconds`) from minutes (or seconds) since midnight; the value format of `<input type="time">`. */
export function formatTimeOfDay(count: number, seconds = false): string {
  const total = seconds ? count : count * 60;
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}${seconds ? `:${pad(total % 60)}` : ''}`;
}

export function parseTimeOfDay(text: string, seconds = false): number | undefined {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text.trim());
  if (!m) return undefined;
  const [h, min, sec] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  if (h > 23 || min > 59 || sec > 59) return undefined;
  return seconds ? h * 3600 + min * 60 + sec : h * 60 + min;
}
