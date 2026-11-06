/**
 * Relative-horizon grammar (SPEC §5.11, §10.2 item 4). Case-insensitive, NFKC (full-width digits
 * work), Traditional Chinese folds to Simplified, whitespace collapses, trailing `. , ; ! ? 。` are
 * ignored, phrases over 100 characters are rejected. D is the reading's local date; `+N` adds
 * calendar units (months keep the day number and clamp: Jan 31 + 1 month = Feb 28/29). Weeks are
 * ISO (Monday..Sunday), quarters are calendar quarters (Q1 = Jan..Mar). Counts are 1..999 (digits)
 * or 1..12 (words) or 一..九十九; 0 is never a count. Anything else is not parsed (the horizon stays
 * open): nothing is guessed.
 *
 * | Form | Examples | from .. to |
 * |---|---|---|
 * | Range | `2-3 weeks`, `2–3 wks`, `two to three weeks`, `2 or 3 months`, `between 2 and 3 weeks`, `2~3 weeks`, `a few weeks` / `several days` / `few months` (= 2..4), `两三周`, `三四个月`, `一两天`, `2到3周`, `2-3周`, `两到三周`, `二至三个月`, `几天` / `几个月` (= 2..4) | D+N .. D+M (N <= M) |
 * | Within | `within 6 weeks`, `within a year`, `within half a year`, `within the next 2 months`, `within the next month`, `in the next week`, `over the next 3 days`, `the next 2 weeks`, `next 10 days`, `6 weeks`, `a month`, `a couple of weeks`, `三个月内`, `三天之内`, `一年以内`, `半年内`, `在两周内`, `两周` | D .. D+N (a range inside: D .. D+M) |
 * | Point | `in 3 weeks`, `in about 3 weeks`, `in around 2 months`, `about 10 days`, `roughly a month`, `~3 weeks`, `after 2 weeks`, `3 weeks from now`, `两周后`, `三个月以后`, `约两周`, `大概一个月`, `两周左右` | D+N .. D+N (a range inside: D+N .. D+M) |
 * | This period | `end of week`, `by the end of the month`, `by end of this quarter`, `by month end`, `month-end`, `year-end`, `this year`, `月底`, `本月底`, `月末`, `本月内`, `这个月`, `年底`, `今年内`, `本周`, `这个星期`, `周末前`, `季度末`, `本季度` | D .. last day of D's period |
 * | Next period | `next week`, `next month`, `next quarter`, `next year`, `下周`, `下星期`, `下礼拜`, `下个月`, `下季度`, `明年` | first .. last day of the next period |
 * | By end of next | `by the end of next month`, `end of next year`, `下个月底`, `下周末`, `下季度末`, `明年年底` | D .. last day of the next period |
 * | By month / quarter | `by March`, `by end of March`, `by the end of Sept 2027`, `by Q2`, `by end of Q3 2027` | D .. last day of its next occurrence (D's own month/quarter counts; an explicit year before D's month/quarter is not parsed) |
 * | In month / quarter | `in March`, `in May 2027`, `March`, `Q3`, `in Q3 2027` | max(D, first day) .. last day of that occurrence |
 * | Days | `明天`, `后天` | D+1, D+2 |
 *
 * Units: day/days/d, week/weeks/wk/wks/w, fortnight(s) (14 days), month/months/mo/mos,
 * quarter(s) (3 months), year/years/yr/yrs/y; 天/日, 周/星期/礼拜 (个 optional), 个月, 季度, 年.
 * `half a month` / 半个月 / 半月 = 15 days, `half a year` / 半年 = 6 months; other halves are not
 * parsed. 月 and 日 without 个 need 内/后/左右/约 (bare 三月 is March, 三日 the 3rd).
 */
import type { Period } from './dates.js';
import type { Amount, Plan, Which } from './plan.js';
import { normalise, type Tok, tokenize } from './tokens.js';
import { chinesePeriod } from './zh-periods.js';

type UnitName = 'day' | 'week' | 'fortnight' | 'month' | 'quarter' | 'year';

const PER: Record<UnitName, Amount> = {
  day: { n: 1, unit: 'day' },
  week: { n: 7, unit: 'day' },
  fortnight: { n: 14, unit: 'day' },
  month: { n: 1, unit: 'month' },
  quarter: { n: 3, unit: 'month' },
  year: { n: 12, unit: 'month' },
};
const HALF: Partial<Record<UnitName, Amount>> = {
  month: { n: 15, unit: 'day' },
  year: { n: 6, unit: 'month' },
};

function lexicon<V>(entries: [string, V][]): Map<string, V> {
  return new Map(entries.flatMap(([words, v]) => words.split(' ').map((w) => [w, v] as const)));
}

const UNITS = lexicon<UnitName>([
  ['day days d zh-day', 'day'],
  ['week weeks wk wks w', 'week'],
  ['fortnight fortnights', 'fortnight'],
  ['month months mo mos zh-month', 'month'],
  ['quarter quarters', 'quarter'],
  ['year years yr yrs y', 'year'],
]);
/** Units that take the measure word 个 (三个月, 两个星期, 一个季度; not 三个天). */
const CLASSIFIABLE = new Set(['zh-month', 'week', 'quarter']);
const PERIODS = new Map((['week', 'month', 'quarter', 'year'] as const).map((p) => [p, p]));
const NUMBER_WORDS = new Map(
  'one two three four five six seven eight nine ten eleven twelve'
    .split(' ')
    .map((w, i) => [w, i + 1] as const),
);
const MONTHS = new Map(
  'january february march april may june july august september october november december'
    .split(' ')
    .flatMap((w, i) => [[w, i + 1] as const, [w.slice(0, 3), i + 1] as const]),
);
MONTHS.set('sept', 9);
const APPROX = new Set(['about', 'around', 'roughly', 'approximately', '~']);
const SEPARATORS = new Set(['-', '~', 'to', 'or']);

class Cursor {
  i = 0;
  readonly toks: readonly Tok[];
  constructor(toks: readonly Tok[]) {
    this.toks = toks;
  }
  get done(): boolean {
    return this.i >= this.toks.length;
  }
  peek(): Tok | undefined {
    return this.toks[this.i];
  }
  /** Consumes the whole word sequence, or nothing. */
  eat(...words: string[]): boolean {
    const ok = words.every((w, j) => {
      const t = this.toks[this.i + j];
      return t?.k === 'w' && t.w === w;
    });
    if (ok) this.i += words.length;
    return ok;
  }
  /** Consumes one word found in `table` and returns its value. */
  take<V>(table: ReadonlyMap<string, V>): V | undefined {
    const t = this.peek();
    const v = t?.k === 'w' ? table.get(t.w) : undefined;
    if (v !== undefined) this.i++;
    return v;
  }
  /** Consumes one word that is in `set`. */
  eatAny(set: ReadonlySet<string>): boolean {
    const t = this.peek();
    const ok = t?.k === 'w' && set.has(t.w);
    if (ok) this.i++;
    return ok;
  }
}

function count(c: Cursor): number | undefined {
  const t = c.peek();
  if (t?.k !== 'n') return c.take(NUMBER_WORDS);
  if (t.digits > 3) return undefined;
  c.i++;
  return t.v;
}

interface Unit {
  name: UnitName;
  ambiguous: boolean;
}

function unit(c: Cursor): Unit | undefined {
  const classified = c.eat('zh-cl');
  const t = c.peek();
  const name = c.take(UNITS);
  if (!name || t?.k !== 'w' || (classified && !CLASSIFIABLE.has(t.w))) return undefined;
  return { name, ambiguous: t.w === 'zh-day' || (t.w === 'zh-month' && !classified) };
}

interface Quantity {
  lo: Amount;
  hi: Amount;
  range: boolean;
  ambiguous: boolean;
  /** Started with `a`/`an` ("a week"), which `next` does not take. */
  article: boolean;
}

function counted(
  lo: number,
  hi: number | undefined,
  u: Unit | undefined,
  range: boolean,
  article = false,
): Quantity | undefined {
  if (!u || hi === undefined || lo < 1 || hi < lo) return undefined;
  const per = PER[u.name];
  const scale = (n: number): Amount => ({ n: n * per.n, unit: per.unit });
  return { lo: scale(lo), hi: scale(hi), range, ambiguous: u.ambiguous, article };
}

function quantity(c: Cursor, implicitOne: boolean): Quantity | undefined {
  if (c.eat('half', 'a') || c.eat('half', 'an') || c.eat('zh-half')) {
    const u = unit(c);
    const half = u && HALF[u.name];
    return half && { lo: half, hi: half, range: false, ambiguous: false, article: false };
  }
  if (c.eat('between')) {
    const lo = count(c);
    if (lo === undefined || !c.eat('and')) return undefined;
    const hi = count(c);
    return counted(lo, hi, unit(c), true);
  }
  const article = c.eat('a') || c.eat('an');
  if (c.eat('few') || (!article && c.eat('several'))) return counted(2, 4, unit(c), true, article);
  if (c.eat('couple')) {
    c.eat('of');
    return counted(2, 2, unit(c), false, article);
  }
  if (article) return counted(1, 1, unit(c), false, true);
  const t = c.peek();
  if (t?.k === 'r') {
    c.i++;
    return counted(t.lo, t.hi, unit(c), true);
  }
  const lo = count(c);
  if (lo === undefined) return implicitOne ? counted(1, 1, unit(c), false) : undefined;
  if (!c.eatAny(SEPARATORS)) return counted(lo, lo, unit(c), false);
  const hi = count(c);
  return counted(lo, hi, unit(c), true);
}

type Prefix = 'none' | 'within' | 'in' | 'approx' | 'after';
type Suffix = 'none' | 'from now' | 'zh-in' | 'zh-after' | 'zh-about';
type Mode = 'bare' | 'within' | 'point';

/** Which prefix/suffix pairs make sense, and what they mean; a missing pair is not parsed. */
const MODES: Record<Prefix, Partial<Record<Suffix, Mode>>> = {
  none: {
    none: 'bare',
    'from now': 'point',
    'zh-in': 'within',
    'zh-after': 'point',
    'zh-about': 'point',
  },
  within: { none: 'within', 'from now': 'within' },
  in: { none: 'point' },
  approx: {
    none: 'point',
    'from now': 'point',
    'zh-in': 'within',
    'zh-after': 'point',
    'zh-about': 'point',
  },
  after: { none: 'point' },
};

function prefix(c: Cursor): { pre: Prefix; implicitOne: boolean; needsCount: boolean } {
  const of = (pre: Prefix, implicitOne = false, needsCount = false) => ({
    pre,
    implicitOne,
    needsCount,
  });
  if (c.eat('within', 'the', 'next') || c.eat('in', 'the', 'next') || c.eat('over', 'the', 'next'))
    return of('within', true, true);
  if (c.eat('within')) return of('within');
  // Bare `next month` is the calendar month; `next 2 months` counts from D.
  if (c.eat('the', 'next') || c.eat('next')) return of('within', false, true);
  if (c.eat('in')) {
    c.eatAny(APPROX);
    return of('in');
  }
  if (c.eatAny(APPROX)) return of('approx');
  return c.eat('after') ? of('after') : of('none');
}

function suffix(c: Cursor): Suffix {
  if (c.eat('from', 'now')) return 'from now';
  for (const s of ['zh-in', 'zh-after', 'zh-about'] as const) if (c.eat(s)) return s;
  return 'none';
}

function spanPlan(c: Cursor): Plan | undefined {
  const { pre, implicitOne, needsCount } = prefix(c);
  const q = quantity(c, implicitOne);
  if (!q || (needsCount && q.article)) return undefined;
  const mode = MODES[pre][suffix(c)];
  if (!mode || (mode === 'bare' && q.ambiguous)) return undefined;
  return {
    k: 'span',
    lo: q.lo,
    hi: q.hi,
    fromToday: mode === 'within' || (mode === 'bare' && !q.range),
  };
}

function periodPlan(c: Cursor): Plan | undefined {
  const of = (period: Period | undefined, which: Which): Plan | undefined =>
    period && { k: 'period', period, which };
  if (c.eat('this')) return of(c.take(PERIODS), 'this');
  if (c.eat('next')) return of(c.take(PERIODS), 'next');
  c.eat('by');
  c.eat('the');
  if (c.eat('end', 'of')) {
    c.eat('the');
    if (c.eat('next')) return of(c.take(PERIODS), 'byNext');
    c.eat('this');
    return of(c.take(PERIODS), 'this');
  }
  const period = c.take(PERIODS);
  c.eat('-');
  return c.eat('end') ? of(period, 'this') : undefined;
}

function namedPlan(c: Cursor): Plan | undefined {
  let by = c.eat('by');
  if (c.eat('end', 'of') || c.eat('the', 'end', 'of')) by = true;
  else if (!by) c.eat('in');
  let month = c.take(MONTHS);
  let months: 1 | 3 = 1;
  if (month === undefined) {
    if (!c.eat('q')) return undefined;
    const q = c.peek();
    if (q?.k !== 'n' || q.digits !== 1 || q.v < 1 || q.v > 4) return undefined;
    c.i++;
    month = q.v * 3 - 2;
    months = 3;
  }
  const y = c.peek();
  const year = y?.k === 'n' && y.digits === 4 ? y.v : null;
  if (year !== null) c.i++;
  return { k: 'named', month, months, year, by };
}

const RULES = [spanPlan, periodPlan, namedPlan];

/** The plan for a phrase, or undefined when it is not in the grammar. */
export function parsePlan(phrase: string): Plan | undefined {
  const s = normalise(phrase);
  if (s === undefined) return undefined;
  const zhPlan = chinesePeriod(s);
  if (zhPlan) return zhPlan;
  const toks = tokenize(s);
  if (!toks) return undefined;
  for (const rule of RULES) {
    const c = new Cursor(toks);
    c.eat('zh-at');
    const plan = rule(c);
    if (plan && c.done) return plan;
  }
  return undefined;
}
