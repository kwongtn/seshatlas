import type { Period } from './dates.js';

export interface Amount {
  n: number;
  unit: 'day' | 'month';
}

export type Which = 'this' | 'next' | 'byNext';

/** A parsed phrase, before it meets a reading's date. */
export type Plan =
  | { k: 'span'; lo: Amount; hi: Amount; fromToday: boolean }
  | { k: 'period'; period: Period; which: Which }
  | { k: 'named'; month: number; months: 1 | 3; year: number | null; by: boolean };
