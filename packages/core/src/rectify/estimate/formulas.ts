// MRE estimate/ (R3): the unit formulas shared by the counts, the benchmark and the phase counts (E7). Pure.
import type { SOFT_TECHNIQUE_KINDS, SUN_STATE_OPTIONS } from '../types.js';

const YEAR_DAYS = 365.2425;

/** Pillar boundaries of one walk: the day boundary and twelve 时辰 per day (13), twelve 节 and twelve 中气 per year (24, as the contract; the 中气 change no pillar). */
const SEGMENTS_PER_DAY = 13;
const SEGMENTS_PER_YEAR = 24;
/** Pillar segments of one civil-clock walk over `days` days: 95,445 for 20 years (plan 6.3: "about 95,000"). */
export const walkSegments = (days: number): number =>
  Math.round(days * SEGMENTS_PER_DAY + (days / YEAR_DAYS) * SEGMENTS_PER_YEAR);

/** Sun-state work in day units: `dawn_or_dusk` searches two thresholds (K0: about twice `light` or `dark`). */
export const sunDayUnits = (days: number, state: (typeof SUN_STATE_OPTIONS)[number]): number =>
  days * (state === 'dawn_or_dusk' ? 2 : 1);
/** ASC or MC sign intervals: two edges a day, per place. */
export const ascMcSolves = (days: number): number => days * 2;
/**
 * Moon sign intervals: one solve a day. The contract counts half a solve a day (about the edges of one sign), but a Moon edge costs
 * about twice an ASC solve (K3: 28 ms for 268 bands in 20 years), so a day count keeps one `angle_solve_us` for all three kinds.
 */
export const moonSolves = (days: number): number => days;

/**
 * Soft units (`SOFT_UNIT_FACTOR` angle solves each) one event costs one technique on one window, with the control copies and the
 * hold-out included. Z3 measured, in angle solves: transit about 20 (11 to 33), progression 130, solar arc 100, 紫微 about 600 without its
 * charts, 八字 about 1,100 (900 at 30 windows, 1,400 at 120). shortcut: marriage events only, other categories have other rule counts;
 * retune when a technique or its rules change.
 */
export const SOFT_KIND_UNITS: Readonly<Record<(typeof SOFT_TECHNIQUE_KINDS)[number], number>> = {
  'western.transit_to_angle': 2,
  'western.secondary_progression': 13,
  'western.solar_arc': 10,
  'ziwei.liunian_sihua': 60,
  'bazi.dayun_liunian': 110,
};
/**
 * 紫微 charts the soft stage makes per listed window: the window's own 时辰 and those its control copies (shifted up to two hours
 * each way) reach. Z3: 25 charts for 6 two-hour windows, 125 for 31. shortcut: a two-hour window; a wider one needs more.
 */
export const CHARTS_PER_WINDOW = 4;
