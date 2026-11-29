// The Dreamspell count of a civil date (SPEC §12.9, round R-3a4): pure integers, no clock, no table, no name. The count is a
// modern one (1990) and is not the Tzolk'in position of `mesoamerican-calendar.ts`; it uses the civil date only, so it does
// not depend on the correlation. The date arithmetic is a method (no primary text was found; see E-dreamspell.md in the
// diagrams evidence); the four related kins follow RULES that a pack row supplies (`DreamspellRules`), because the sources
// disagree on them: nothing a school may change is fixed here. A seal is its number 1..20 and a tone its number 1..13: the
// pack key and the name of a seal come from the pack's list in the order of that number. Names only, never a meaning (P2).
import { type CivilDate, jdnOf, mod } from './mesoamerican-calendar.js';

/** 26 July 1987 is kin 34 (seal 14, tone 8): the anchor of the count, an input of the formula and not a test of it. */
export const DREAMSPELL_ANCHOR: CivilDate = { y: 1987, m: 7, d: 26 };
export const DREAMSPELL_ANCHOR_KIN = 34;
export const DREAMSPELL_KINS = 260;
export const DREAMSPELL_SEALS = 20;
export const DREAMSPELL_TONES = 13;

/** A kin with its seal number (1..20) and tone number (1..13). */
export interface DreamspellKin {
  kin: number;
  seal: number;
  tone: number;
}
/** The kin of a date, or the typed state of a 29 February (no kin, and never a neighbour's). */
export type DreamspellDay =
  | DreamspellKin
  | { kin: null; seal: null; tone: null; reason: 'leap_day' };

/** Wraps `x` onto 1..n (the ring of the seals, the ring of the tones). */
const ring = (x: number, n: number) => mod(x - 1, n) + 1;

export const isLeapDay = ({ m, d }: CivilDate) => m === 2 && d === 29;
const isLeapYear = (y: number) => mod(y, 4) === 0 && (mod(y, 100) !== 0 || mod(y, 400) === 0);
/** The 29 Februaries on or before a date, up to a constant that cancels in a difference (`Math.floor`, so also for years before 1). */
const leapsThrough = ({ y, m, d }: CivilDate) =>
  Math.floor((y - 1) / 4) -
  Math.floor((y - 1) / 100) +
  Math.floor((y - 1) / 400) +
  (isLeapYear(y) && (m > 2 || (m === 2 && d === 29)) ? 1 : 0);

/**
 * D of SPEC 12.9: the Gregorian days from 26 July 1987 to `date` (negative before it) with every 29 February between the two
 * left out. On a 29 February itself it gives the D of 28 February: the day has no kin, so `dreamspellKin` never uses it.
 */
export const dreamspellDays = (date: CivilDate): number =>
  jdnOf(date) - jdnOf(DREAMSPELL_ANCHOR) - (leapsThrough(date) - leapsThrough(DREAMSPELL_ANCHOR));

/** The seal and tone of a kin (1..260): seal = ((kin - 1) mod 20) + 1, tone = ((kin - 1) mod 13) + 1. */
export const kinParts = (kin: number): DreamspellKin => ({
  kin,
  seal: mod(kin - 1, DREAMSPELL_SEALS) + 1,
  tone: mod(kin - 1, DREAMSPELL_TONES) + 1,
});

/**
 * The one kin with this seal and tone: kin - 1 is seal - 1 (mod 20) and tone - 1 (mod 13). 20 and 13 are coprime and 20 is 7 mod 13,
 * whose inverse is 2, so kin = seal + 20 * j with j = 2 * (tone - seal) mod 13.
 */
export const kinFrom = (seal: number, tone: number): number =>
  seal + DREAMSPELL_SEALS * mod(2 * (tone - seal), DREAMSPELL_TONES);

/** The kin of a civil date: ((D + 33) mod 260) + 1 (a remainder is never negative, so also before 1987). */
export function dreamspellKin(date: CivilDate): DreamspellDay {
  if (isLeapDay(date)) return { kin: null, seal: null, tone: null, reason: 'leap_day' };
  return kinParts(mod(dreamspellDays(date) + DREAMSPELL_ANCHOR_KIN - 1, DREAMSPELL_KINS) + 1);
}

// ---- the four related kins, by rules that a pack row supplies ----

/** The Guide: the seal moves by `moves[tone - 1]` places round the ring of twenty, the tone is kept. Thirteen entries. */
export interface GuideRule {
  moves: readonly number[];
}
/** The Analog: the seals add to `seal_sum` round the ring (19: seals 19 and 20 pair), the tone is kept. */
export interface AnalogRule {
  seal_sum: number;
}
/** The Antipode: the seal moves `seal_step` places round the ring (10), the tone is kept. */
export interface AntipodeRule {
  seal_step: number;
}
/**
 * The Occult: the seals add to `seal_sum` (21). With `flip_tone` the tones add to `tone_sum` (14), which is the kin that adds to
 * 261 with the birth kin; without it the tone is kept (the school `occult-same-tone`).
 */
export type OccultRule = { seal_sum: number } & (
  | { flip_tone: false }
  | { flip_tone: true; tone_sum: number }
);
export interface DreamspellRules {
  guide: GuideRule;
  analog: AnalogRule;
  antipode: AntipodeRule;
  occult: OccultRule;
}
export interface DreamspellPositions {
  guide: DreamspellKin;
  analog: DreamspellKin;
  antipode: DreamspellKin;
  occult: DreamspellKin;
}

/** The four related kins of a kin under the rules; the Guide table must have a move for the tone (`RangeError` if it does not). */
export function dreamspellPositions(k: DreamspellKin, rules: DreamspellRules): DreamspellPositions {
  const move = rules.guide.moves[k.tone - 1];
  if (move === undefined) throw new RangeError('The Guide table has no move for this tone.');
  const at = (seal: number, tone: number) =>
    kinParts(kinFrom(ring(seal, DREAMSPELL_SEALS), ring(tone, DREAMSPELL_TONES)));
  const { occult } = rules;
  return {
    guide: at(k.seal + move, k.tone),
    analog: at(rules.analog.seal_sum - k.seal, k.tone),
    antipode: at(k.seal + rules.antipode.seal_step, k.tone),
    occult: at(occult.seal_sum - k.seal, occult.flip_tone ? occult.tone_sum - k.tone : k.tone),
  };
}
