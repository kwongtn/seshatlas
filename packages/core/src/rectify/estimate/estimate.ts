// MRE estimate/ (R3): unit counts x unit costs = a bracketed time and a warning level (contracts 7.3). Pure.
import {
  type Benchmark,
  ESTIMATE_BAND,
  ESTIMATE_THRESHOLDS,
  type Estimate,
  type EstimateLevel,
  type UnitCounts,
} from '../types.js';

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
 */
export function estimate(a: {
  units: UnitCounts;
  bench: Benchmark;
  notes?: Estimate['notes'];
}): Estimate {
  const { units: u, bench } = a;
  const c = bench.costs;
  const point_ms =
    c.startup_ms +
    (u.segments * c.pillar_segment_us +
      u.sun_days * c.sun_day_us +
      u.angle_solves * c.angle_solve_us +
      u.soft_units * c.soft_unit_us) /
      1000 +
    u.charts * c.chart_ms;
  const low_ms = point_ms * ESTIMATE_BAND.low;
  const high_ms = point_ms * ESTIMATE_BAND.high;
  const notes = a.notes ?? [];
  return {
    runner: bench.runner,
    units: u,
    point_ms,
    low_ms,
    high_ms,
    level: notes.includes('range_over_confirm') ? 'confirm' : levelOf(high_ms),
    notes: [...notes],
  };
}
