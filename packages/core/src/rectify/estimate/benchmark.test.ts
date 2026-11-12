import { describe, expect, it, vi } from 'vitest';
import { BENCHMARK_BUDGET_MS, Benchmark } from '../types.js';
import { DEFAULT_CHART_MS, runBenchmark, SOFT_UNIT_FACTOR } from './benchmark.js';
import { measureChartMs } from './chart-benchmark.js';

/** A clock that moves one millisecond each time it is read. */
const ticking = () => {
  let t = 0;
  return () => ++t;
};

describe('runBenchmark', () => {
  it('reads only the clock it is given', () => {
    const date = vi.spyOn(Date, 'now');
    const perf = vi.spyOn(performance, 'now');
    try {
      const a = runBenchmark({ runner: 'browser-worker', now: ticking(), budgetMs: 10 });
      expect(date).not.toHaveBeenCalled();
      expect(perf).not.toHaveBeenCalled();
      // the same fake clock gives the same numbers: the result is a function of the clock readings alone
      expect(runBenchmark({ runner: 'browser-worker', now: ticking(), budgetMs: 10 })).toEqual(a);
    } finally {
      date.mockRestore();
      perf.mockRestore();
    }
  });

  it('returns a valid Benchmark with the soft unit derived and the chart cost passed through', () => {
    const b = runBenchmark({ runner: 'server', now: ticking(), budgetMs: 10, chart_ms: 3.5 });
    expect(Benchmark.parse(b)).toEqual(b);
    expect(b.runner).toBe('server');
    expect(b.costs.soft_unit_us).toBe(SOFT_UNIT_FACTOR * b.costs.angle_solve_us);
    expect(b.costs.chart_ms).toBe(3.5);
    expect(runBenchmark({ runner: 'server', now: ticking(), budgetMs: 10 }).costs.chart_ms).toBe(
      DEFAULT_CHART_MS,
    );
  });

  it('ends even if the clock never moves', () => {
    const b = runBenchmark({ runner: 'browser-worker', now: () => 0 });
    expect(b.duration_ms).toBe(0);
    expect(b.costs.pillar_segment_us).toBe(0);
  });

  it('on the real clock takes about the budget and gives plausible unit costs', () => {
    const b = runBenchmark({ runner: 'browser-worker', now: () => performance.now() });
    // About the budget; the cap (two budgets) bounds it whatever the load, with a run of slack for a busy machine (benchmark.noise.test.ts
    // holds the exact bound on a virtual clock).
    expect(b.duration_ms).toBeGreaterThan(BENCHMARK_BUDGET_MS * 0.5);
    expect(b.duration_ms).toBeLessThan(BENCHMARK_BUDGET_MS * 3);
    const c = b.costs;
    // K0, K2a, K3 measured 0.06-0.5 us a segment, 75-200 us a sun day, 2-30 us a solve on a laptop; a slow device is some times that.
    expect(c.pillar_segment_us).toBeGreaterThan(0.01);
    expect(c.pillar_segment_us).toBeLessThan(50);
    expect(c.sun_day_us).toBeGreaterThan(5);
    expect(c.sun_day_us).toBeLessThan(2000);
    expect(c.angle_solve_us).toBeGreaterThan(0.2);
    expect(c.angle_solve_us).toBeLessThan(200);
  });
});

describe('measureChartMs', () => {
  it('times real 紫微 charts with the injected clock', async () => {
    const ms = await measureChartMs({ now: () => performance.now(), runs: 3 });
    expect(ms).toBeGreaterThan(0.1);
    expect(ms).toBeLessThan(2000);
    let t = 0;
    // two clock reads ten apart around four charts
    expect(await measureChartMs({ now: () => (t += 10), runs: 4 })).toBe(2.5);
  });
});
