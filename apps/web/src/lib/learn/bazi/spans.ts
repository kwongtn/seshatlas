// The unit lists of the 八字 stack (plan 5.2): which spans make a list, which unit holds an instant, and which instants to ask the server
// about to learn a list. The server gives every layer its own `from` and `to` (ADR-0090), so nothing here knows that a 节 month is 29 or
// 31 days, that a year turns at 立春 or that a day may start at 23:00: it only compares instants the server wrote. Sampling a span at a
// fixed step is not calendar arithmetic either (the step is far below the shortest unit, so every unit of the span is hit at least once, and
// what a hit says about its unit comes from the server). Pure; no clock, no network.
import { type BaziFlow, type BaziFlowItem, epochMs } from '@seshatlas/core';
import type { Unit as Step } from '../granularity.js';

export const LEVELS = ['dayun', 'liunian', 'liuyue', 'liuri', 'liushi'] as const;
export type Level = (typeof LEVELS)[number];

/** The step size each list is stepped in. */
export const LEVEL_STEP: Record<Level, Step> = {
  dayun: 'decade',
  liunian: 'year',
  liuyue: 'month',
  liuri: 'day',
  liushi: 'shichen',
};
/** How many lists the scrubbers show for a step size. */
export function depthOf(step: Step): number {
  const i = LEVELS.findIndex((l) => LEVEL_STEP[l] === step);
  return i < 0 ? LEVELS.length : i + 1;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Mean length of a year, used only to place sample instants inside a cycle (never to name a unit's edge). */
const MEAN_YEAR = 365.2425 * DAY;
/** The most instants one request holds (the route's cap). */
export const MAX_AT = 64;
/** Sampling steps, each below the shortest unit of its level (a year is at least 364 days, a 节 month 29, a day 23 hours, a 时辰 1 hour). */
const STEP_MS = {
  liunian: 180 * DAY,
  liuyue: 14 * DAY,
  liuri: 20 * HOUR,
  liushi: 45 * 60_000,
} as const;

export interface Span {
  from: number;
  to: number;
}

/** A unit of a list: its own span as the server wrote it, and the few facts its text needs. */
export interface Unit extends Span {
  level: Level;
  ganzhi: string;
  /** 流年: the 立春 year number and the 虚岁. */
  year?: number;
  age?: number;
  /** 大运: its index in the person's list (null: the stretch before the first cycle) and its ranges. */
  index?: number | null;
  startAge?: number;
  endAge?: number;
  startYear?: number;
  endYear?: number;
}

/** What a held item covers: the cell where its five spans overlap. Two items either share a cell or have disjoint ones. */
export interface Cell extends Span {
  item: BaziFlowItem;
}

export function cellOf(item: BaziFlowItem): Cell {
  let from = -Infinity;
  let to = Infinity;
  for (const s of [item.da_yun, item.liu_nian, item.liu_yue, item.liu_ri, item.liu_shi]) {
    if (s.from !== null) from = Math.max(from, epochMs(s.from));
    if (s.to !== null) to = Math.min(to, epochMs(s.to));
  }
  return { from, to, item };
}

/** The unit of `level` an item holds; the stretch before the first 大运 starts at the birth; undefined after the last cycle. */
export function unitOf(level: Level, item: BaziFlowItem, birth: number): Unit | undefined {
  switch (level) {
    case 'dayun': {
      const d = item.da_yun;
      if (d.index === null)
        return d.phase === 'before_first' && d.to !== null
          ? { level, from: birth, to: epochMs(d.to), ganzhi: '', index: null }
          : undefined;
      return {
        level,
        from: epochMs(d.from),
        to: epochMs(d.to),
        ganzhi: d.ganzhi,
        index: d.index,
        startAge: d.start_age,
        endAge: d.end_age,
        startYear: d.start_year,
        endYear: d.end_year,
      };
    }
    case 'liunian': {
      const y = item.liu_nian;
      return {
        level,
        from: epochMs(y.from),
        to: epochMs(y.to),
        ganzhi: y.ganzhi,
        year: y.year,
        age: y.age,
      };
    }
    case 'liuyue':
      return {
        level,
        from: epochMs(item.liu_yue.from),
        to: epochMs(item.liu_yue.to),
        ganzhi: item.liu_yue.ganzhi,
      };
    case 'liuri':
      return {
        level,
        from: epochMs(item.liu_ri.from),
        to: epochMs(item.liu_ri.to),
        ganzhi: item.liu_ri.ganzhi,
      };
    case 'liushi':
      return {
        level,
        from: epochMs(item.liu_shi.from),
        to: epochMs(item.liu_shi.to),
        ganzhi: item.liu_shi.ganzhi,
      };
  }
}

/** The units of `level` the items hold that overlap `parent` (all of them without a parent), by start, once each. */
export function listOf(
  level: Level,
  items: readonly BaziFlowItem[],
  birth: number,
  parent?: Span,
): Unit[] {
  const seen = new Map<number, Unit>();
  for (const item of items) {
    const u = unitOf(level, item, birth);
    if (!u || seen.has(u.from)) continue;
    if (parent && !(u.to > parent.from && u.from < parent.to)) continue;
    seen.set(u.from, u);
  }
  return [...seen.values()].sort((a, b) => a.from - b.from);
}

/** The index of the unit holding `ms`; the first or the last when it lies outside the list; -1 for an empty list. */
export function unitHolding(units: readonly Span[], ms: number): number {
  if (units.length === 0) return -1;
  const at = units.findIndex((u) => u.from <= ms && ms < u.to);
  if (at >= 0) return at;
  return ms < (units[0] as Span).from ? 0 : units.length - 1;
}

/** Where the scene instant goes when unit `u` is chosen inside `parent`: its own start, or the parent's when it began before it. */
export const startIn = (u: Span, parent: Span | undefined): number =>
  parent ? Math.max(u.from, parent.from) : u.from;

/** Identity of a list: its level and the start of the unit it lies in. */
export const listKey = (level: Level, parent: Span | undefined): string =>
  `${level}|${parent ? parent.from : 'root'}`;

/** The instants that show the units of `level` inside `parent`: a fixed step apart, and one second before the end. */
export function sampleIn(level: Exclude<Level, 'dayun'>, parent: Span): number[] {
  const step = STEP_MS[level];
  const out: number[] = [];
  for (let t = parent.from; t < parent.to && out.length < MAX_AT - 1; t += step) out.push(t);
  if (parent.to - 1000 > parent.from) out.push(parent.to - 1000);
  return out;
}

/**
 * One instant inside each 大运 and one at the birth (the stretch before the first cycle). A cycle is a run of whole 流年, so the middle
 * year of each is placed from a 流年 the server gave (`anchor`) by whole mean years: a few days off at most, against a margin of half a
 * year. The span of a cycle is what the server writes for that instant; a miss only leaves a cycle out of the list.
 */
export function cycleInstants(head: BaziFlow, anchor: BaziFlowItem, birth: number): number[] {
  const y0 = anchor.liu_nian.year;
  const t0 = epochMs(anchor.liu_nian.from);
  const at = head.da_yun.cycles.map((c) => {
    const middle = Math.floor((c.start_year + c.end_year) / 2);
    return Math.round(t0 + (middle - y0 + 0.5) * MEAN_YEAR);
  });
  return [birth, ...at].slice(0, MAX_AT);
}
