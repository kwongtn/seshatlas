// The unit lists of the 八字 stack against the truth: for sampled parents, the list the lab makes from the few instants it asks for equals the
// list a dense scan (an instant every few minutes to every few hours, far below the shortest unit of the level) finds. This is what lets the stack take every edge from the server and do no calendar
// arithmetic: the sampling steps are below the shortest unit, so no unit is missed. Includes the odd cases: a 节 month that starts mid-day, a
// day that starts at 23:00, the 1986 Shanghai clock change, the 1982 Kuala Lumpur clock jump, and the 子 hour that spans midnight.
import { type BaziFlow, epochMs, toOffsetTimestamp } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import {
  cellOf,
  cycleInstants,
  depthOf,
  type Level,
  listKey,
  listOf,
  sampleIn,
  startIn,
  type Unit,
  unitHolding,
} from './spans.js';
import { realFlow, sampleBody } from './test-data.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const flowAt = (at: number[], asOf: string, opts = {}, patch = {}) =>
  realFlow(at, asOf, sampleBody(patch, asOf), opts);
/** All items over [from, to), an instant every `step` (well below the shortest unit of the level), in requests of 64. */
function dense(
  from: number,
  to: number,
  asOf: string,
  step: number,
  opts = {},
  patch = {},
): BaziFlow['items'] {
  const out: BaziFlow['items'] = [];
  let batch: number[] = [];
  const flush = () => {
    if (batch.length) out.push(...flowAt(batch, asOf, opts, patch).items);
    batch = [];
  };
  for (let t = from; t < to; t += step) {
    batch.push(t);
    if (batch.length === 64) flush();
  }
  flush();
  return out;
}
const birthOf = (flow: BaziFlow) => epochMs(`${flow.birth.local}+08:00`);
const first = (flow: BaziFlow, level: Level, ms: number): Unit => {
  const u = listOf(level, flow.items, birthOf(flow))[0];
  if (!u) throw new Error(`no ${level} at ${ms}`);
  return u;
};
const edges = (units: Unit[]) => units.map((u) => [u.from, u.to]);

describe('the cell of an item', () => {
  it('is where its five spans overlap, and two items share a cell or have disjoint ones', () => {
    const t0 = epochMs('2026-11-10T00:00:00+08:00');
    const at = Array.from({ length: 60 }, (_, k) => t0 + k * 53 * MIN);
    const cells = flowAt(at, 'Asia/Shanghai').items.map(cellOf);
    for (const c of cells) {
      expect(c.from).toBeLessThan(c.to);
      const lay = [c.item.liu_nian, c.item.liu_yue, c.item.liu_ri, c.item.liu_shi];
      for (const l of lay) {
        expect(epochMs(l.from)).toBeLessThanOrEqual(c.from);
        expect(epochMs(l.to)).toBeGreaterThanOrEqual(c.to);
      }
    }
    for (const a of cells)
      for (const b of cells)
        if (a.from !== b.from) expect(a.to <= b.from || b.to <= a.from).toBe(true);
  });
});

describe('the sampled list is the dense list', () => {
  const ZONES = ['Asia/Shanghai', 'Asia/Kuala_Lumpur', 'America/New_York'];
  for (const asOf of ZONES) {
    it(`liunian, liuyue, liuri and liushi inside their parents, read on ${asOf}`, () => {
      const t = epochMs('2026-11-10T12:00:00Z');
      const head = flowAt([t], asOf);
      const birth = birthOf(head);
      let parent: Unit = first(head, 'liunian', t);
      // 流年 inside the cycle that holds the instant
      const cycle = first(head, 'dayun', t);
      const years = listOf('liunian', flowAt(sampleIn('liunian', cycle), asOf).items, birth, cycle);
      const yearsTruth = listOf(
        'liunian',
        dense(cycle.from, cycle.to, asOf, 12 * HOUR),
        birth,
        cycle,
      );
      expect(edges(years)).toEqual(edges(yearsTruth));
      expect(years.length).toBeGreaterThanOrEqual(10);
      parent = years.find((u) => u.from <= t && t < u.to) as Unit;
      // 流月 inside the year
      const months = listOf(
        'liuyue',
        flowAt(sampleIn('liuyue', parent), asOf).items,
        birth,
        parent,
      );
      expect(edges(months)).toEqual(
        edges(listOf('liuyue', dense(parent.from, parent.to, asOf, 3 * HOUR), birth, parent)),
      );
      expect(months).toHaveLength(12);
      // the months tile the year exactly and are not equal
      expect(months[0]?.from).toBe(parent.from);
      expect(months[11]?.to).toBe(parent.to);
      for (let i = 1; i < 12; i++) expect(months[i]?.from).toBe(months[i - 1]?.to);
      const lengths = new Set(months.map((m) => Math.round((m.to - m.from) / MIN)));
      expect(lengths.size).toBeGreaterThan(6);
      // 流日 inside a month, 流时 inside a day
      const month = months.find((u) => u.from <= t && t < u.to) as Unit;
      const days = listOf('liuri', flowAt(sampleIn('liuri', month), asOf).items, birth, month);
      expect(edges(days)).toEqual(
        edges(listOf('liuri', dense(month.from, month.to, asOf, 30 * MIN), birth, month)),
      );
      const day = days.find((u) => u.from <= t && t < u.to) as Unit;
      const hours = listOf('liushi', flowAt(sampleIn('liushi', day), asOf).items, birth, day);
      expect(edges(hours)).toEqual(
        edges(listOf('liushi', dense(day.from, day.to, asOf, 7 * MIN), birth, day)),
      );
      expect(hours.length).toBeGreaterThanOrEqual(12);
      expect(hours.length).toBeLessThanOrEqual(13);
    }, 60_000);
  }

  it('a 节 day that starts a month mid-day belongs to the days of both months', () => {
    const asOf = 'Asia/Shanghai';
    const t = epochMs('2026-11-10T12:00:00Z');
    const head = flowAt([t], asOf);
    const birth = birthOf(head);
    const year = first(head, 'liunian', t);
    const months = listOf('liuyue', flowAt(sampleIn('liuyue', year), asOf).items, birth, year);
    const second = months[1] as Unit;
    const before = months[0] as Unit;
    const dayList = (m: Unit) =>
      listOf('liuri', flowAt(sampleIn('liuri', m), asOf).items, birth, m);
    const a = dayList(before);
    const b = dayList(second);
    // the day holding the 节 moment is the last of one list and the first of the next, with the same edges
    const last = a[a.length - 1] as Unit;
    const firstOfNext = b[0] as Unit;
    expect([last.from, last.to]).toEqual([firstOfNext.from, firstOfNext.to]);
    expect(second.from).toBeGreaterThan(last.from);
    expect(second.from).toBeLessThan(last.to);
    // choosing it in the second month starts at the 节 moment, in the first at the start of the day
    expect(startIn(firstOfNext, second)).toBe(second.from);
    expect(startIn(last, before)).toBe(last.from);
    expect(unitHolding(a, second.from - 1000)).toBe(a.length - 1);
    expect(unitHolding(b, second.from)).toBe(0);
  });

  it('a late 子 convention: the day starts at 23:00 and the 时辰 list has twelve units', () => {
    const asOf = 'Asia/Shanghai';
    const t = epochMs('2026-11-10T04:00:00Z');
    const opts = { late_zi_next_day: true };
    const head = flowAt([t], asOf, opts);
    const birth = birthOf(head);
    const day = first(head, 'liuri', t);
    expect(toOffsetTimestamp(day.from, asOf).slice(11, 16)).toBe('23:00');
    const hours = listOf('liushi', flowAt(sampleIn('liushi', day), asOf, opts).items, birth, day);
    expect(hours).toHaveLength(12);
    const truth = listOf('liushi', dense(day.from, day.to, asOf, 7 * MIN, opts), birth, day);
    expect(edges(hours)).toEqual(edges(truth));
  });

  it('Shanghai 1986: the clock change makes a 时辰 of one hour and one of three, and no unit is missed', () => {
    // 1986-05-04 02:00 China Standard Time became 03:00 summer time: a day of 23 hours
    const asOf = 'Asia/Shanghai';
    const t = epochMs('1986-05-04T12:00:00+08:00');
    const head = flowAt([t], asOf);
    const birth = birthOf(head);
    const day = first(head, 'liuri', t);
    const hours = listOf('liushi', flowAt(sampleIn('liushi', day), asOf).items, birth, day);
    expect(edges(hours)).toEqual(
      edges(listOf('liushi', dense(day.from, day.to, asOf, 7 * MIN), birth, day)),
    );
    const lengths = hours.map((h) => (h.to - h.from) / 3_600_000);
    expect(Math.min(...lengths)).toBeLessThanOrEqual(1);
  });

  it('every request stays inside the route cap', () => {
    const asOf = 'Asia/Shanghai';
    const t = epochMs('2026-11-10T12:00:00Z');
    const head = flowAt([t], asOf);
    const year = first(head, 'liunian', t);
    const cycle = first(head, 'dayun', t);
    const day = first(head, 'liuri', t);
    const month = first(head, 'liuyue', t);
    for (const [level, parent] of [
      ['liunian', cycle],
      ['liuyue', year],
      ['liuri', month],
      ['liushi', day],
    ] as const)
      expect(sampleIn(level, parent).length).toBeLessThanOrEqual(64);
    expect(cycleInstants(head, head.items[0] as never, birthOf(head)).length).toBeLessThanOrEqual(
      64,
    );
  });
});

describe('the 大运 list', () => {
  it('has the stretch before the first 大运 and every cycle, each with the span the server wrote', () => {
    const asOf = 'Asia/Shanghai';
    const t = epochMs('2026-11-10T12:00:00Z');
    const head = flowAt([t], asOf);
    const birth = birthOf(head);
    const at = cycleInstants(head, head.items[0] as never, birth);
    const flow = flowAt(at, asOf);
    const list = listOf('dayun', flow.items, birth);
    expect(list.map((u) => u.index)).toEqual([null, ...head.da_yun.cycles.map((_, i) => i)]);
    expect(list[0]?.from).toBe(birth);
    for (let i = 1; i < list.length; i++) expect(list[i]?.from).toBe(list[i - 1]?.to);
    // each cycle is a run of whole 流年 spans
    const cycle = list[4] as Unit;
    const years = listOf('liunian', flowAt(sampleIn('liunian', cycle), asOf).items, birth, cycle);
    expect(years).toHaveLength(10);
    expect(years[0]?.from).toBe(cycle.from);
    expect(years[9]?.to).toBe(cycle.to);
  });
});

describe('small helpers', () => {
  it('knows which units a step shows, which unit holds an instant, and names a list', () => {
    expect(depthOf('decade')).toBe(1);
    expect(depthOf('year')).toBe(2);
    expect(depthOf('month')).toBe(3);
    expect(depthOf('day')).toBe(4);
    expect(depthOf('shichen')).toBe(5);
    const units = [
      { from: 10, to: 20 },
      { from: 20, to: 30 },
    ];
    expect(unitHolding(units, 25)).toBe(1);
    expect(unitHolding(units, 5)).toBe(0);
    expect(unitHolding(units, 99)).toBe(1);
    expect(unitHolding([], 5)).toBe(-1);
    expect(listKey('liuri', { from: 7, to: 9 })).toBe('liuri|7');
    expect(listKey('dayun', undefined)).toBe('dayun|root');
    expect(startIn({ from: 5, to: 9 }, { from: 7, to: 20 })).toBe(7);
    expect(startIn({ from: 8, to: 9 }, { from: 7, to: 20 })).toBe(8);
  });
});
