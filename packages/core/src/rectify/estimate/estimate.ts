// MRE estimate/ (R3): unit counts x unit costs = a bracketed time and a warning level (contracts 7.3). Pure.
import {
  type Benchmark,
  ESTIMATE_BAND,
  ESTIMATE_THRESHOLDS,
  type Estimate,
  type EstimateLevel,
} from '../types.js';
import { baseUnitsOf, type UnitCountsWithPhases } from './phases.js';

/** `auto` under `auto_ms`, `confirm` over `confirm_ms`, else `run`: decided on the HIGH end of the range, the bounds themselves are `run`. */
export function levelOf(high_ms: number): EstimateLevel {
  if (high_ms < ESTIMATE_THRESHOLDS.auto_ms) return 'auto';
  if (high_ms > ESTIMATE_THRESHOLDS.confirm_ms) return 'confirm';
  return 'run';
}

/**
 * `point_ms = startup + (segments x pillar + sun_days x sun + angle_solves x angle + soft_units x soft) / 1000 + charts x chart_ms`,
 * bracketed by `ESTIMATE_BAND`. A range over `confirm_range_years` (note `range_over_confirm`) is always `confirm`, whatever the
 * time (contracts section 1, question 6).
 *
 * The question phase and the contradiction search (E7, `PhaseUnits`) are priced from the optional counts on `units`, absent = zero:
 * - the cheap questions go into the point at their `question_share` (the hull shrinks after an answer) and into the high end whole;
 * - the dear questions (Sun, angles, Moon) and the search run only in some cases (the bound leaves the dear ones out; the search
 *   needs a contradiction), so they widen the high end alone, outside the band: `high = band.high x (point + hull not expected) +
 *   dear + search`. The measured time lies below that whatever the case does, and the point stays what the usual case takes.
 * The `Estimate` returned carries the plain `UnitCounts` of the HTTP contract, without the extra fields.
 */
export function estimate(a: {
  units: UnitCountsWithPhases;
  bench: Benchmark;
  notes?: Estimate['notes'];
}): Estimate {
  const { units: u, bench } = a;
  const c = bench.costs;
  const hardMs =
    (u.segments * c.pillar_segment_us +
      u.sun_days * c.sun_day_us +
      u.angle_solves * c.angle_solve_us) /
    1000;
  const questionMs = ((u.question_segments ?? 0) * c.pillar_segment_us) / 1000;
  const share = u.question_share ?? 1;
  const dearMs =
    ((u.question_sun_days ?? 0) * c.sun_day_us +
      (u.question_angle_solves ?? 0) * c.angle_solve_us) /
    1000;
  const searchMs = hardMs * (u.search_factor ?? 0);
  const point_ms =
    c.startup_ms +
    hardMs +
    (u.soft_units * c.soft_unit_us) / 1000 +
    questionMs * share +
    u.charts * c.chart_ms;
  const low_ms = point_ms * ESTIMATE_BAND.low;
  const high_ms = (point_ms + questionMs * (1 - share)) * ESTIMATE_BAND.high + dearMs + searchMs;
  const notes = a.notes ?? [];
  return {
    runner: bench.runner,
    units: baseUnitsOf(u),
    point_ms,
    low_ms,
    high_ms,
    level: notes.includes('range_over_confirm') ? 'confirm' : levelOf(high_ms),
    notes: [...notes],
  };
}
