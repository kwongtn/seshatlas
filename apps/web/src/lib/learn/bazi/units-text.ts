// How a unit of a scrubber reads aloud (`aria-valuetext`), in its row, and in the typed twin: names, numbers and 干支 only (P2).
// The words are the `learn` catalog's templates; nothing here says what a layer means.
import { toOffsetTimestamp } from '@seshatlas/core';
import type { MessageKey, Params } from '../../i18n/index.svelte.js';
import type { Level, Unit } from './spans.js';

type T = (key: MessageKey, params?: Params) => string;

/** `YYYY-MM-DD HH:mm:ss` on the clock of `tz`. */
export const clockOf = (ms: number, tz: string): string =>
  toOffsetTimestamp(ms, tz).slice(0, 19).replace('T', ' ');

export function unitText(t: T, level: Level, u: Unit, tz: string): string {
  switch (level) {
    case 'dayun':
      return u.index === null
        ? t('learn.bz.unit.before', { date: clockOf(u.from, tz).slice(0, 10) })
        : t('learn.bz.unit.dayun', {
            n: (u.index ?? 0) + 1,
            from: u.startAge ?? '',
            to: u.endAge ?? '',
            ganzhi: u.ganzhi,
          });
    case 'liunian':
      return t('learn.bz.unit.liunian', {
        year: String(u.year ?? ''),
        age: u.age ?? '',
        ganzhi: u.ganzhi,
      });
    case 'liuyue':
      return t('learn.bz.unit.liuyue', { ganzhi: u.ganzhi, from: clockOf(u.from, tz) });
    case 'liuri':
      return t('learn.bz.unit.liuri', { date: clockOf(u.from, tz).slice(0, 10), ganzhi: u.ganzhi });
    case 'liushi':
      return t('learn.bz.unit.liushi', {
        ganzhi: u.ganzhi,
        from: clockOf(u.from, tz).slice(0, 16),
        to: clockOf(u.to, tz).slice(0, 16),
      });
  }
}

/** The typed twin of a unit: the year number, the date of a day, the 干支 of the rest; `before` names the stretch before the first 大运. */
export function unitKey(level: Level, u: Unit, tz: string, before = '-'): string {
  if (level === 'liunian') return String(u.year ?? '');
  if (level === 'liuri') return clockOf(u.from, tz).slice(0, 10);
  return u.index === null ? before : u.ganzhi;
}

/** The index of the unit a typed twin text names; undefined when none does. */
export function unitFromKey(
  level: Level,
  units: readonly Unit[],
  text: string,
  tz: string,
  before = '-',
): number | undefined {
  const want = text.trim();
  const at = units.findIndex((u) => unitKey(level, u, tz, before) === want);
  return at < 0 ? undefined : at;
}
