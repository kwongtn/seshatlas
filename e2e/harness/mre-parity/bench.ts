// MRE.0 B1: a prototype of R3's on-device benchmark. Times the unit costs of the real kernels in whatever engine runs it (worker or page),
// with an injected clock (`now`), so the numbers say what an estimate would be built from on that device.
import { ascMc, signIntervals } from '../../../packages/core/src/rectify/angles/index.js';
import { pillarSegments } from '../../../packages/core/src/rectify/pillars/index.js';
import { sunStateIntervals } from '../../../packages/core/src/rectify/sun/index.js';
import { ziwei } from './kernels.js';

export interface BenchResult {
  /** microseconds per pillar segment (civil clock, 20-year style walks cut into 30-day pieces) */
  pillar_segment_us: number;
  /** microseconds per day of one sun-state threshold at 3 N */
  sun_day_us: number;
  /** microseconds per day of one Ascendant sign search at 3 N */
  angle_day_us: number;
  /** milliseconds per 紫微 chart once iztro is loaded */
  chart_ms: number;
  /** milliseconds of the first chart, which includes loading the lazy chunks */
  chart_first_ms: number;
  /** wall time of the whole benchmark */
  total_ms: number;
}

const DAY = 86_400_000;
const START = Date.UTC(2000, 0, 1);
const SEG = [{ from: START - 400 * DAY, to: START + 8000 * DAY, offset_s: 28_800 }];

/** Runs `fn` (returning the units it did) until `minMs` has passed; microseconds per unit. */
function perUnitUs(now: () => number, minMs: number, fn: (k: number) => number): number {
  fn(0); // warm up: JIT, tables
  let units = 0;
  let k = 1;
  const t0 = now();
  while (now() - t0 < minMs) units += fn(k++);
  return ((now() - t0) * 1000) / units;
}

export async function runBench(now: () => number, minMs = 60): Promise<BenchResult> {
  const t0 = now();
  const pillar_segment_us = perUnitUs(
    now,
    minMs,
    (k) =>
      pillarSegments({
        range: { start: START + (k % 200) * 30 * DAY, end: START + ((k % 200) + 1) * 30 * DAY },
        segs: SEG,
        school: { late_zi_next_day: true, true_solar_time: false, year_divide: 'lichun' },
      }).length,
  );
  const sun_day_us = perUnitUs(now, minMs, (k) => {
    sunStateIntervals({
      lat: 3.139,
      lon: 101.687,
      range: { start: START + (k % 600) * 10 * DAY, end: START + ((k % 600) + 1) * 10 * DAY },
      state: 'light',
      dark_below_deg: -6,
      light_above_deg: -0.833,
      marginMin: 0,
    });
    return 10;
  });
  const angle_day_us = perUnitUs(now, minMs, (k) => {
    if (ascMc(START, 3.139, 101.687).asc === null) throw new Error('asc undefined');
    signIntervals({
      body: 'asc',
      sign: k % 12,
      lat: 3.139,
      lon: 101.687,
      range: { start: START + (k % 600) * 10 * DAY, end: START + ((k % 600) + 1) * 10 * DAY },
      marginDeg: 0,
    });
    return 10;
  });
  const chart = (k: number) =>
    ziwei({
      datetime: `19${70 + (k % 25)}-0${1 + (k % 9)}-1${k % 9}T10:15:00+08:00`,
      gender: k % 2 ? 'male' : 'female',
    });
  const c0 = now();
  await chart(0);
  const chart_first_ms = now() - c0;
  const c1 = now();
  const n = 8;
  for (let k = 1; k <= n; k++) await chart(k);
  const chart_ms = (now() - c1) / n;
  return {
    pillar_segment_us,
    sun_day_us,
    angle_day_us,
    chart_ms,
    chart_first_ms,
    total_ms: now() - t0,
  };
}
