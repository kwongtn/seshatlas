// Pure helpers for the statistics dashboard: number formatting, chart scales, time-axis gaps and the
// names a result's keys stand for. Nothing here computes a statistic (the server does, SPEC §5.14).
import { type DeckDetail, type DeckSummary, isoWeek } from '@seshatlas/core';
import { formatNumber, formatWhen, i18n } from '../i18n/index.svelte.js';

/** 0.62 -> "62%"; shares under 10% keep one decimal so small ones do not all read "0%". */
export function percent(share: number): string {
  const digits = share > 0 && share < 0.1 ? 1 : 0;
  return new Intl.NumberFormat(i18n.locale, {
    style: 'percent',
    maximumFractionDigits: digits,
  }).format(share);
}

export function decimal(x: number, digits = 2): string {
  return new Intl.NumberFormat(i18n.locale, { maximumFractionDigits: digits }).format(x);
}

export function pValue(p: number): string {
  return p < 0.001 ? `< ${decimal(0.001, 3)}` : decimal(p, 3);
}

export const count = (n: number) => formatNumber(n);

/** The smallest 1, 2 or 5 × 10^k at or above `v` (a clean top for an axis). */
export function niceMax(v: number): number {
  if (!(v > 0)) return 1;
  const e = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 5]) if (m * e >= v) return m * e;
  return 10 * e;
}

/** 0..4 by the share of the row maximum (a value present is never level 0). */
export function heatLevel(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((value / max) * 4))) as 1 | 2 | 3 | 4;
}

interface Period {
  key: string;
  count: number;
}

// Guard for a hand-built series; 2000 weeks is 38 years.
const MAX_STEPS = 2000;

/** Every month from the first to the last key (`YYYY-MM`), zero where none was recorded. */
export function fillMonths(rows: readonly Period[]): Period[] {
  const first = rows[0]?.key;
  const last = rows.at(-1)?.key;
  if (!first || !last) return [];
  const counts = new Map(rows.map((r) => [r.key, r.count]));
  const out: Period[] = [];
  let y = Number(first.slice(0, 4));
  let m = Number(first.slice(5, 7));
  for (let i = 0; i < MAX_STEPS; i++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    out.push({ key, count: counts.get(key) ?? 0 });
    if (key >= last) break;
    m = m === 12 ? 1 : m + 1;
    if (m === 1) y++;
  }
  return out;
}

const DAY = 86_400_000;

/** The Monday (`YYYY-MM-DD`) of an ISO week key (`YYYY-Www`). */
export function weekMonday(key: string): string {
  const year = Number(key.slice(0, 4));
  const week = Number(key.slice(6));
  const jan4 = Date.UTC(year, 0, 4);
  const dow = (new Date(jan4).getUTCDay() + 6) % 7;
  return new Date(jan4 + ((week - 1) * 7 - dow) * DAY).toISOString().slice(0, 10);
}

/** Every ISO week from the first to the last key, zero where none was recorded. */
export function fillWeeks(rows: readonly Period[]): Period[] {
  const first = rows[0]?.key;
  const last = rows.at(-1)?.key;
  if (!first || !last) return [];
  const counts = new Map(rows.map((r) => [r.key, r.count]));
  const out: Period[] = [];
  let ms = Date.parse(`${weekMonday(first)}T00:00:00Z`);
  for (let i = 0; i < MAX_STEPS; i++) {
    const { key } = isoWeek(new Date(ms).toISOString().slice(0, 10));
    out.push({ key, count: counts.get(key) ?? 0 });
    if (key >= last) break;
    ms += 7 * DAY;
  }
  return out;
}

// Hong Kong Observatory style, as the lunar provider names them.
const LUNAR_MONTHS = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

/** 6, leap -> "闰六月"; 1 -> "正月". */
export function lunarMonthName(month: number, leap: boolean): string {
  return `${leap ? '闰' : ''}${LUNAR_MONTHS[month - 1] ?? month}月`;
}

const midMonth = (key: string) => `${key}-15T12:00:00Z`;
/** `2026-10` -> "Oct 2026" / "2026年10月". */
export const monthLabel = (key: string) =>
  formatWhen(midMonth(key), 'UTC', { month: 'short', year: 'numeric' });
/** `2026-10` -> "Oct 26" (an axis tick). */
export const monthTick = (key: string) =>
  formatWhen(midMonth(key), 'UTC', { month: 'short', year: '2-digit' });

/** Weekday names, Monday first (2026-01-05 is a Monday). */
export function weekdayName(index: number): string {
  return formatWhen(`2026-01-${String(5 + index).padStart(2, '0')}T12:00:00Z`, 'UTC', {
    weekday: 'long',
  });
}

/** What the keys of a result stand for, from the installed decks (raw keys when unknown). */
export interface Names {
  deck(id: string): string;
  card(key: string): string;
  orientation(deckId: string, key: string): string;
  suit(key: string): string;
}

export function namesFrom(
  decks: readonly DeckSummary[],
  details: readonly (DeckDetail | null)[],
): Names {
  const loaded = details.filter((d): d is DeckDetail => d !== null);
  const cards = new Map<string, string>();
  for (const d of loaded)
    for (const c of d.cards) {
      cards.set(c.card_ref, c.name);
      if (c.canonical && !cards.has(c.canonical)) cards.set(c.canonical, c.name);
    }
  return {
    deck: (id) =>
      loaded.find((d) => d.id === id)?.name ?? decks.find((d) => d.id === id)?.name ?? id,
    card: (key) => cards.get(key) ?? key,
    orientation: (deckId, key) =>
      loaded.find((d) => d.id === deckId)?.orientation_labels[key] ?? key,
    suit: (key) => loaded.find((d) => d.suit_names[key])?.suit_names[key] ?? key,
  };
}
