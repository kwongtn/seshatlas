// MRE soft/bazi/: the 八字 technique `bazi.dayun_liunian` (brief SO4, ADR-0110 item 4). Pure: no clock, no Intl, no Node import.
// A rule holds when the 十神 of the stem of a flow year (流年) or luck period (大运) that the event touches, against the 日主 of the
// candidate chart, is one of the rule's `ten_god:` ids. A count comes out (held of tried), never a probability and never an interval.
// Conventions are `baziFacts`' (providers/bazi.ts), re-derived here so that the worker does not load the provider (it pulls iztro):
//   - 日主: the day pillar's stem of the variant (civil rule, 晚子时, 真太阳时), read by the K2a segmenter;
//   - 流年: 立春 starts the year, read on the UTC+8 clock the library computes 节 on (the school's `year_divide` is for the natal 年柱);
//   - 大运: the library's rule sect 1 (3 days = 1 year), found by the 流年 number as `baziFacts` does (`start_year <= year <= end_year`);
//     the cycles depend on the absolute instant and the gender only.
// The window is read at its middle instant (a window is minutes to hours wide once the hard facts have cut it).
// shortcut: a window that spans several 日柱 is read by the chart at its middle, not by each; upgrade by reading each pillar segment
// of the window when windows wider than a day are ranked.
import { LunarUtil, LunarYear, Solar } from 'lunar-typescript';
import { variantSegments } from '../../civil/index.js';
import { pillarSegments } from '../../pillars/index.js';
import { PredicateError } from '../../predicates/index.js';
import type { SoftContext, SoftPredicateFn } from '../../types.js';
import {
  eventWhen,
  NO_SCORE,
  orbFor,
  parseSignificator,
  rulesForEvent,
} from '../techniques/index.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CHINA_MS = 8 * HOUR;
const STEMS = '甲乙丙丁戊己庚辛壬癸';
/** 起运 by the library's rule sect 1 (3 days = 1 year), the default of `baziFacts`. */
const YUN_SECT = 1;

/** The names `LunarUtil.SHI_SHEN` gives for the ids of `SIGNIFICATOR_VOCABULARY.bazi.ten_god`. */
export const TEN_GOD_NAME: Readonly<Record<string, string>> = {
  friend: '比肩',
  rob_wealth: '劫财',
  eating_god: '食神',
  hurting_officer: '伤官',
  indirect_wealth: '偏财',
  direct_wealth: '正财',
  seven_killings: '七杀',
  direct_officer: '正官',
  indirect_seal: '偏印',
  direct_seal: '正印',
};

/** 立春 starting the 干支 year `y`, as an instant (the library gives it on the UTC+8 clock). */
function liChun(y: number): number {
  const s = Solar.fromJulianDay(LunarYear.fromYear(y).getJieQiJulianDays()[4] as number);
  return (
    Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond()) -
    CHINA_MS
  );
}

/** The number of the 干支 year (the Gregorian year whose 立春 starts it) that holds the instant. */
function flowYearOf(t: number): number {
  const y = new Date(t + CHINA_MS).getUTCFullYear();
  return t >= liChun(y) ? y : y - 1;
}

/** The stem index of the 干支 year numbered `y` (甲子 is year 4). */
const yearStem = (y: number): number => (((y - 4) % 10) + 10) % 10;

interface Cycle {
  readonly stem: number;
  readonly from: number;
  readonly to: number;
}
const cycleMemo = new Map<string, readonly Cycle[]>();

/** The 大运 of a birth at instant `t` (whole seconds), without the pre-起运 stretch. A pure function of its key, memoised (about 1 ms to make). */
function luckCycles(t: number, gender: 'female' | 'male'): readonly Cycle[] {
  const key = `${t}|${gender}`;
  const hit = cycleMemo.get(key);
  if (hit) return hit;
  const w = new Date(t + CHINA_MS);
  const yun = Solar.fromYmdHms(
    w.getUTCFullYear(),
    w.getUTCMonth() + 1,
    w.getUTCDate(),
    w.getUTCHours(),
    w.getUTCMinutes(),
    w.getUTCSeconds(),
  )
    .getLunar()
    .getEightChar()
    .getYun(gender === 'male' ? 1 : 0, YUN_SECT);
  const cycles = yun
    .getDaYun(11)
    .filter((d) => d.getIndex() > 0)
    .map((d) => ({
      stem: STEMS.indexOf(d.getGanZhi().charAt(0)),
      from: d.getStartYear(),
      to: d.getEndYear(),
    }));
  if (cycleMemo.size >= 512) cycleMemo.clear(); // shortcut: a crude bound; a derive reads far fewer instants than this
  cycleMemo.set(key, cycles);
  return cycles;
}

/** The 日主 stem index of the variant's chart at instant `t`. */
function dayMaster(ctx: SoftContext, t: number): number {
  const range = { start: t, end: t + 1000 };
  const seg = pillarSegments({
    range,
    segs: variantSegments(ctx.civil, ctx.place, ctx.segments, range),
    school: ctx.school,
    ...(ctx.place ? { lon: ctx.place.lon } : {}),
  })[0];
  if (!seg) throw new RangeError('No pillar segment at the window');
  return seg.day.stem;
}

/**
 * Evaluates the rules of a `bazi.dayun_liunian` technique for one event at one window of one variant. With `spec.rule` it scores that
 * rule alone, without it every rule of the technique for the event's category. A rule that names a `gender:` the variant does not have,
 * or another category, is not tried (`tried` counts the rules that applied). Throws `PredicateError` for a value that is not an event
 * or a context without `kernel.pillars`, and `RangeError` for a technique of another kind.
 */
export const evaluateBaziSoft: SoftPredicateFn = (value, spec, ctx) => {
  if (value.kind !== 'event')
    throw new PredicateError('value_refused', `${spec.kind} reads event answers`);
  if (ctx.technique.kind !== 'bazi.dayun_liunian')
    throw new RangeError(`${ctx.technique.id} is not a bazi.dayun_liunian technique`);
  if (!ctx.capabilities.has('kernel.pillars'))
    throw new PredicateError('missing_capability', `${ctx.technique.id} needs kernel.pillars`);
  const gender = ctx.variant.gender;
  const rules = rulesForEvent(ctx.technique, value.category).filter(
    (r) =>
      (spec.rule === undefined || r.id === spec.rule) &&
      r.significators.every((id) => {
        const s = parseSignificator(id);
        return s?.ns !== 'gender' || s.name === gender;
      }),
  );
  const when = eventWhen(value.date, ctx.precision);
  if (!when) throw new PredicateError('value_refused', 'The event date is not readable');
  if (rules.length === 0) return { kind: 'soft', score: NO_SCORE };

  // The flow years the event span touches, widened by the orb (days) each side.
  const orb = Math.round(orbFor(ctx.technique, when.precision) * DAY);
  const [fy, fm, fd] = when.from.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = when.to.split('-').map(Number) as [number, number, number];
  const lo = Date.UTC(fy, fm - 1, fd) - CHINA_MS - orb;
  const hi = Date.UTC(ty, tm - 1, td) - CHINA_MS + DAY - 1 + orb;

  const at = Math.floor((ctx.window.start + ctx.window.end) / 2 / 1000) * 1000;
  const master = STEMS.charAt(dayMaster(ctx, at));
  const cycles = luckCycles(at, gender);
  const seen = new Set<string>();
  const lastYear = flowYearOf(hi);
  for (let y = flowYearOf(lo); y <= lastYear; y++) {
    seen.add(LunarUtil.SHI_SHEN[master + STEMS.charAt(yearStem(y))] ?? '');
    const c = cycles.find((k) => k.from <= y && y <= k.to);
    if (c) seen.add(LunarUtil.SHI_SHEN[master + STEMS.charAt(c.stem)] ?? '');
  }
  const held = rules.filter((r) =>
    r.significators.some((id) => {
      const s = parseSignificator(id);
      return s?.ns === 'ten_god' && seen.has(TEN_GOD_NAME[s.name] ?? '');
    }),
  );
  return { kind: 'soft', score: { held: held.length, tried: rules.length } };
};
