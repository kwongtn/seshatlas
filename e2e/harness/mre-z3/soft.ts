// MRE Z3: the soft stage against its estimate. The real `rectification-default` pack (events and techniques included since 2026-11-12), the first golden person, `hour_branch` as the one hard
// answer so that a range of N days leaves about N windows (one 时辰 each), and dated marriage events. Each row is the warm best of two
// soft derives; the estimate is `countUnits` + `estimate` with the benchmark and the measured 紫微 chart time of this process.

import { buildTzSegments } from '../../../packages/core/src/rectify/civil/index.js';
import { derive } from '../../../packages/core/src/rectify/engine/derive.js';
import { buildDeriveInput } from '../../../packages/core/src/rectify/engine/input.js';
import {
  countUnits,
  estimate,
  estimateNotes,
  measureChartMs,
  runBenchmark,
} from '../../../packages/core/src/rectify/estimate/index.js';
import { goldenEntry } from '../../../packages/core/src/rectify/testing/golden.js';
import { type AnswersMap, CaseSettings } from '../../../packages/core/src/rectify/types.js';
import { loadPack, person } from './cases.js';

const now = () => performance.now();
const DAY = 86_400_000;
const YEAR = 365.25 * DAY;
const EVENT_YEARS = [19.3, 23.7, 26.1, 29.8, 33.4, 36.2, 38.9, 41.5];
const WESTERN = ['western_transit_angles', 'western_secondary_progression', 'western_solar_arc'];
const TECHNIQUES: [string, string[]][] = [
  ['transit', ['western_transit_angles']],
  ['progression', ['western_secondary_progression']],
  ['solar arc', ['western_solar_arc']],
  ['bazi', ['bazi_dayun_liunian']],
  ['ziwei', ['ziwei_liunian_sihua']],
  ['western x3', WESTERN],
  ['all five', [...WESTERN, 'bazi_dayun_liunian', 'ziwei_liunian_sihua']],
];
/** (days of range, events): about that many windows. */
const SHAPES: [number, number][] = [
  [5, 2],
  [30, 6],
  [120, 4],
];
/** The 紫微 charts of a wide shape run into the cap and take seconds; the cost per unit is already clear from the smaller ones. */
const SKIP_WIDE = new Set(['ziwei', 'all five']);

export async function softTable(): Promise<void> {
  const pack = await loadPack('rectification-default', 'rectification-default@1.0.0');
  const p = person();
  const day0 = Date.parse(`${p.local.slice(0, 10)}T00:00:00Z`);
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const tz = {
    source: { kind: 'server' as const },
    places: {
      [p.place.id]: buildTzSegments(p.place.tz, p.instant - 2 * YEAR, p.instant + 60 * YEAR),
    },
  };
  const chart_ms = await measureChartMs({ now });
  const bench = runBenchmark({ runner: 'browser-worker', now, chart_ms });
  console.log(
    `Z3 soft | angle_solve ${bench.costs.angle_solve_us.toFixed(2)} us, soft_unit ${bench.costs.soft_unit_us.toFixed(0)} us (estimate), chart ${chart_ms.toFixed(1)} ms | pack ${pack.ref}`,
  );
  for (const [days, nEvents] of SHAPES) {
    const base = CaseSettings.parse({
      range: {
        from: iso(day0 - (days / 2) * DAY),
        to: iso(day0 + (days / 2) * DAY),
        entered_as: 'solar',
      },
      places: [p.place],
      gender: p.gender,
    });
    const hardAnswers: AnswersMap = {
      birth_hour_branch: goldenEntry(p.facts.hour_branch as never),
    };
    const hard = await derive(
      buildDeriveInput({
        stage: 'hard',
        runner: 'browser-worker',
        settings: base,
        answers: hardAnswers,
        pack,
        tz,
      }),
    );
    const answers: AnswersMap = { ...hardAnswers };
    for (let i = 0; i < nEvents; i++)
      answers[i === 0 ? 'marriage' : `marriage#${i + 1}`] = goldenEntry({
        kind: 'event',
        category: 'marriage',
        date: iso(day0 + (EVENT_YEARS[i] as number) * YEAR),
      });
    for (const [label, ids] of TECHNIQUES) {
      if (days > 60 && SKIP_WIDE.has(label)) continue;
      const settings = CaseSettings.parse({ ...base, soft: { enabled: true, techniques: ids } });
      const input = buildDeriveInput({
        stage: 'soft',
        runner: 'browser-worker',
        settings,
        answers,
        pack,
        tz,
        windows: hard.windows,
        technique_ids: ids,
      });
      await derive(input); // warm
      let ms = Number.POSITIVE_INFINITY;
      let charts = { made: 0, skipped: 0 };
      for (let i = 0; i < 2; i++) {
        const t0 = now();
        charts = (await derive(input)).charts;
        ms = Math.min(ms, now() - t0);
      }
      const args = {
        settings,
        answers,
        pack,
        stage: 'soft',
        listed_windows: hard.windows.length,
      } as const;
      const units = countUnits(args);
      const e = estimate({ units, bench, notes: estimateNotes(args) });
      const hit = ms >= e.low_ms && ms <= e.high_ms;
      // The cost of one (technique, event, window) without the charts, in angle solves of this process: what SOFT_KIND_UNITS is made from.
      const solves =
        ((ms - charts.made * chart_ms) * 1000) /
        Math.max(1, ids.length * nEvents * hard.windows.length) /
        bench.costs.angle_solve_us;
      console.log(
        `Z3 soft | ${label.padEnd(11)} | ${hard.windows.length} windows x ${nEvents} events | measured ${ms.toFixed(1)} ms | est ${e.low_ms.toFixed(0)}/${e.point_ms.toFixed(0)}/${e.high_ms.toFixed(0)} ms | measured/point ${(ms / e.point_ms).toFixed(2)} | ${hit ? 'inside' : 'OUTSIDE'} | charts made ${charts.made} skipped ${charts.skipped} est ${units.charts} | soft units ${units.soft_units} | one unit costs ${solves.toFixed(0)} angle solves`,
      );
    }
  }
}
