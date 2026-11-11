// The Candidates screen's plain functions (MRE.3 U5): the headline figures, how a window is worded, which answer an id points at.
// Pure: no Svelte, no clock, no fetch.
import {
  type CaseSelection,
  type CaseSettings,
  type QuestionPack,
  resolveI18n,
  type TimeWindow,
} from '@seshatlas/core';

/** The windows listed before "Show more", and what one press adds. */
export const SHOWN_FIRST = 20;

/** `{ narrowest, widest }` in ms over the listed windows, or null for none. */
export function spread(ws: readonly TimeWindow[]): { narrowest: number; widest: number } | null {
  if (ws.length === 0) return null;
  const widths = ws.map((w) => w.end - w.start);
  return { narrowest: Math.min(...widths), widest: Math.max(...widths) };
}

export type DurationUnit = 'd' | 'h' | 'm' | 's' | 'ms';
const STEPS: readonly [DurationUnit, number][] = [
  ['d', 86_400_000],
  ['h', 3_600_000],
  ['m', 60_000],
  ['s', 1000],
];

/**
 * A width as its largest unit and the one below it, dropping a zero: 2 h 5 s is "2 h", 1 d 3 h 20 min is "1 d 3 h". Under one
 * second it is milliseconds, so a half-second window never reads as "0 s".
 */
export function durationParts(ms: number): { unit: DurationUnit; n: number }[] {
  const total = Math.max(0, Math.round(ms));
  const i = STEPS.findIndex(([, size]) => total >= size);
  if (i < 0) return [{ unit: 'ms', n: total }];
  const [unit, size] = STEPS[i] as [DurationUnit, number];
  const out = [{ unit, n: Math.floor(total / size) }];
  const next = STEPS[i + 1];
  if (next) {
    const n = Math.floor((total % size) / next[1]);
    if (n > 0) out.push({ unit: next[0], n });
  }
  return out;
}

/** `+08:00`, `+08:05:43`, `-03:30` for an offset in seconds. */
export function offsetText(offsetS: number): string {
  const a = Math.abs(offsetS);
  const p = (n: number) => String(n).padStart(2, '0');
  const sec = a % 60;
  return `UTC${offsetS < 0 ? '-' : '+'}${p(Math.floor(a / 3600))}:${p(Math.floor((a % 3600) / 60))}${sec ? `:${p(sec)}` : ''}`;
}

/**
 * The two ends of a local span as the engine gave them (`YYYY-MM-DDTHH:mm[:ss]`): the date and clock of the start, then the clock of the
 * end, with its date only when it is another day. Seconds show only when an end has some.
 */
export function spanText(from: string, to: string): { from: string; to: string } {
  const clock = (s: string) => s.slice(11, 19);
  const secs = [from, to].some((s) => s.length > 16 && !s.endsWith(':00'));
  const cut = (s: string) => (secs ? clock(s).padEnd(8, ':00') : clock(s).slice(0, 5));
  const day = (s: string) => s.slice(0, 10);
  return {
    from: `${day(from)} ${cut(from)}`,
    to: day(to) === day(from) ? cut(to) : `${day(to)} ${cut(to)}`,
  };
}

export const isSelected = (sel: CaseSelection | null | undefined, w: TimeWindow): boolean =>
  !!sel && sel.start === w.start && sel.end === w.end;

/** What choosing a window writes: the window, and the one variant when only one fits. */
export function selectionOf(w: TimeWindow, at: string): CaseSelection {
  return {
    start: w.start,
    end: w.end,
    variant: w.variants.length === 1 ? (w.variants[0] ?? null) : null,
    selected_at: at,
  };
}

/** The question an answer key points at (`events#2` is a copy of `events`). */
export const questionOf = (pack: QuestionPack | null, key: string) =>
  pack?.questions.find((q) => q.id === key.split('#')[0]);

/** The question's own wording in the reader's language, with the copy number; the key itself when the pack lacks it. */
export function answerLabel(pack: QuestionPack | null, key: string, chain: readonly string[]) {
  const text = resolveI18n(questionOf(pack, key)?.text, chain);
  if (!text) return key;
  const copy = key.split('#')[1];
  return copy ? `${text} #${copy}` : text;
}

/** The clock rule of a window's local span, for wording. */
export function civilOf(settings: CaseSettings, id: string) {
  return settings.civil.find((c) => c.id === id) ?? null;
}

/** The names of the schools a window fits, in the case's order: the case's own label, else the pack preset's name, else the id. */
export function schoolNames(
  w: TimeWindow,
  settings: CaseSettings,
  pack: QuestionPack | null,
  chain: readonly string[],
): string[] {
  const fits = new Set(w.variants.map((v) => v.school));
  return settings.schools
    .filter((s) => fits.has(s.id))
    .map(
      (s) => s.label ?? resolveI18n(pack?.schools.find((p) => p.id === s.id)?.name, chain) ?? s.id,
    );
}

/** The genders a window fits, `female` before `male`. */
export const gendersOf = (w: TimeWindow): ('female' | 'male')[] =>
  (['female', 'male'] as const).filter((g) => w.variants.some((v) => v.gender === g));
