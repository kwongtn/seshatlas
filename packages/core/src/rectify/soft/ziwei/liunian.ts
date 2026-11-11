// MRE soft/ziwei: the 流年四化 palace rule (brief SO3, ADR-0110 item 4). For one event, one rule and one window: the rule HOLDS when the 四化
// of a flow year the event's dates touch (widened by the orb, in days) land in a palace the rule lists, in the natal chart of at
// least one of the window's 时辰 charts. A window with a 时辰 that was not charted gets no score at all (nothing tried): the
// count is only ever over charts that exist. A count, never a probability, never a time range (P1, P2).
import { Solar } from 'lunar-typescript';
import type { AnswerValue, SoftEvaluation, SoftPredicateFn, SoftScore } from '../../types.js';
import {
  eventWhen,
  NO_SCORE,
  orbFor,
  parseSignificator,
  rulesForEvent,
} from '../techniques/index.js';
import {
  divideOf,
  type ZiweiChartKey,
  type ZiweiCharts,
  ziweiChartId,
  ziweiChartKeys,
} from './charts.js';

const DAY = 86_400_000;
const isoOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * The heavenly stems of the flow years the dates `from` to `to` (ISO, inclusive) touch, in order. A flow year lasts 353 days or
 * more, so every year in the span is met by sampling both ends and every 60 days between.
 */
export function flowYearStems(from: string, to: string, divide: 'normal' | 'exact'): string[] {
  const out: string[] = [];
  const add = (iso: string) => {
    const lunar = Solar.fromYmd(
      Number(iso.slice(0, 4)),
      Number(iso.slice(5, 7)),
      Number(iso.slice(8, 10)),
    ).getLunar();
    const stem = divide === 'exact' ? lunar.getYearGanByLiChun() : lunar.getYearGan();
    if (!out.includes(stem)) out.push(stem);
  };
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = Date.parse(`${from}T00:00:00Z`); t < end; t += 60 * DAY) add(isoOf(t));
  add(to);
  return out;
}

const none: SoftEvaluation = { kind: 'soft', score: NO_SCORE };

/**
 * The `SoftPredicateFn` of the 紫微 technique over charts made by `prepareZiweiCharts`. A closure, because the predicate type is
 * synchronous and a chart is not: all the awaiting happens before. `spec.rule` names one rule; without it every rule of the
 * event's category is tried and the counts add.
 */
export function ziweiLiunianSihua(charts: ZiweiCharts): SoftPredicateFn {
  const memo = new Map<string, ZiweiChartKey[]>();
  return (value: AnswerValue, spec, ctx) => {
    if (
      value.kind !== 'event' ||
      ctx.technique.tradition !== 'ziwei' ||
      spec.technique !== ctx.technique.id
    )
      return none;
    const rules = rulesForEvent(ctx.technique, value.category).filter(
      (r) => spec.rule === undefined || r.id === spec.rule,
    );
    const when = eventWhen(value.date, ctx.precision);
    if (!when || rules.length === 0) return none;

    const memoKey = [
      ctx.window.start,
      ctx.window.end,
      ctx.civil.id,
      ctx.place?.id,
      ctx.school.id,
      ctx.variant.gender,
    ].join('|');
    let keys = memo.get(memoKey);
    if (!keys) {
      keys = ziweiChartKeys({
        window: ctx.window,
        civil: ctx.civil,
        place: ctx.place,
        school: ctx.school,
        gender: ctx.variant.gender,
        segments: ctx.segments,
        pack_hash: charts.pack_hash,
      });
      memo.set(memoKey, keys);
    }
    const digests = keys.map((k) => charts.digests.get(ziweiChartId(k)));
    if (digests.length === 0 || digests.some((d) => d === undefined)) return none;

    const orb = Math.ceil(orbFor(ctx.technique, when.precision));
    const shift = (iso: string, days: number) => isoOf(Date.parse(`${iso}T00:00:00Z`) + days * DAY);
    const stems = flowYearStems(shift(when.from, -orb), shift(when.to, orb), divideOf(ctx.school));
    let held = 0;
    for (const rule of rules) {
      const palaces = rule.significators
        .map(parseSignificator)
        .flatMap((s) => (s?.ns === 'palace' ? [s.name] : []));
      if (digests.some((d) => stems.some((s) => palaces.some((p) => d?.[s]?.includes(p))))) held++;
    }
    const score: SoftScore = { held, tried: rules.length };
    return { kind: 'soft', score };
  };
}
