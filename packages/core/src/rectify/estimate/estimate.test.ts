import { describe, expect, it } from 'vitest';
import { answered, settingsOf, testPack, yearPillar } from '../engine/e2a.fixtures.js';
import {
  type Benchmark,
  ESTIMATE_BAND,
  ESTIMATE_THRESHOLDS,
  Estimate,
  type UnitCosts,
  type UnitCounts,
} from '../types.js';
import { estimate, levelOf } from './estimate.js';
import { countUnits, estimateNotes } from './units.js';

const COSTS: UnitCosts = {
  pillar_segment_us: 0.25,
  sun_day_us: 100,
  angle_solve_us: 5,
  soft_unit_us: 250,
  chart_ms: 20,
  startup_ms: 0,
};
const bench = (over: Partial<UnitCosts> = {}): Benchmark => ({
  runner: 'browser-worker',
  duration_ms: 200,
  costs: { ...COSTS, ...over },
});
const units = (over: Partial<UnitCounts> = {}): UnitCounts => ({
  days: 0,
  segments: 0,
  variants: 1,
  sun_days: 0,
  angle_solves: 0,
  charts: 0,
  soft_units: 0,
  ...over,
});

describe('estimate', () => {
  it('is the contract formula, bracketed by ESTIMATE_BAND', () => {
    const e = estimate({
      units: units({
        segments: 95_445,
        sun_days: 7305,
        angle_solves: 14_610,
        soft_units: 100,
        charts: 10,
      }),
      bench: bench({ startup_ms: 12 }),
    });
    const point = 12 + (95_445 * 0.25 + 7305 * 100 + 14_610 * 5 + 100 * 250) / 1000 + 10 * 20;
    expect(e.point_ms).toBeCloseTo(point, 9);
    expect(e.low_ms).toBeCloseTo(point * ESTIMATE_BAND.low, 9);
    expect(e.high_ms).toBeCloseTo(point * ESTIMATE_BAND.high, 9);
    expect(e.runner).toBe('browser-worker');
    expect(Estimate.parse(e)).toEqual(e);
  });

  it('nothing to run costs the start-up only', () => {
    expect(estimate({ units: units(), bench: bench({ startup_ms: 7 }) }).point_ms).toBe(7);
  });

  it('keeps the notes it is given', () => {
    expect(estimate({ units: units(), bench: bench(), notes: ['no_range'] }).notes).toEqual([
      'no_range',
    ]);
    expect(estimate({ units: units(), bench: bench() }).notes).toEqual([]);
  });
});

describe('the thresholds fire exactly at the constants', () => {
  const { auto_ms, confirm_ms } = ESTIMATE_THRESHOLDS;
  it('levelOf', () => {
    expect(levelOf(auto_ms - 0.001)).toBe('auto');
    expect(levelOf(auto_ms)).toBe('run');
    expect(levelOf(auto_ms + 0.001)).toBe('run');
    expect(levelOf(confirm_ms)).toBe('run');
    expect(levelOf(confirm_ms + 0.001)).toBe('confirm');
    expect(levelOf(0)).toBe('auto');
  });

  it('estimate decides on the high end, not the point', () => {
    // point x 2.5 = high: a start-up of 400 ms puts the high end on 1,000 ms and 12,000 ms on 30,000 ms.
    const at = (startup_ms: number) => estimate({ units: units(), bench: bench({ startup_ms }) });
    expect(at(399.99).level).toBe('auto');
    expect(at(400).level).toBe('run');
    expect(at(12_000).level).toBe('run');
    expect(at(12_000.01).level).toBe('confirm');
  });

  it('a range over 60 years is always the strong confirmation', () => {
    const e = estimate({
      units: units(),
      bench: bench(),
      notes: ['range_over_default', 'range_over_confirm'],
    });
    expect(e.high_ms).toBeLessThan(auto_ms);
    expect(e.level).toBe('confirm');
  });
});

describe('monotone', () => {
  const pack = testPack();
  const answers = { year_pillar: answered(yearPillar) };
  const high = (settings: ReturnType<typeof settingsOf>) =>
    estimate({ units: countUnits({ settings, answers, pack, stage: 'hard' }), bench: bench() })
      .high_ms;

  it('in the length of the range', () => {
    const years = [1, 2, 5, 10, 20, 40, 60, 100];
    const highs = years.map((y) =>
      high(
        settingsOf({
          range: { from: '1900-01-01', to: `${1900 + y - 1}-12-31`, entered_as: 'solar' },
        }),
      ),
    );
    for (let i = 1; i < highs.length; i++) expect(highs[i]).toBeGreaterThan(highs[i - 1] as number);
  });

  it('in the variants', () => {
    const school = (id: string, solar = false) => ({
      id,
      late_zi_next_day: true,
      true_solar_time: solar,
      year_divide: 'lichun' as const,
    });
    const grid = [
      settingsOf({}),
      settingsOf({ gender: 'unknown' }),
      settingsOf({ schools: [school('a'), school('b')] }),
      settingsOf({ schools: [school('a'), school('b'), school('c', true)] }),
      settingsOf({
        schools: [school('a'), school('b'), school('c', true)],
        civil: [
          { id: 'tz', kind: 'tz_rule' },
          { id: 'man', kind: 'manual_offset', minutes: 480 },
        ],
      }),
    ];
    const highs = grid.map(high);
    for (let i = 1; i < highs.length; i++)
      expect(highs[i]).toBeGreaterThanOrEqual(highs[i - 1] as number);
  });

  it('notes and units of one case line up end to end', () => {
    const settings = settingsOf({
      range: { from: '1900-01-01', to: '2030-12-31', entered_as: 'solar' },
    });
    const a = { settings, answers, pack, stage: 'hard' as const };
    const e = estimate({ units: countUnits(a), bench: bench(), notes: estimateNotes(a) });
    expect(e.notes).toEqual(['range_over_default', 'range_over_confirm']);
    expect(e.level).toBe('confirm');
  });
});
