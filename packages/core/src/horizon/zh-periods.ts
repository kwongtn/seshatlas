// Chinese calendar periods are whole phrases (月底, 下个月), looked up after Traditional folds to
// Simplified and whitespace is removed.
import type { Period } from './dates.js';
import type { Plan, Which } from './plan.js';

const ZH_PERIODS = new Map<string, Plan>();
const of = (period: Period, which: Which): Plan => ({ k: 'period', period, which });
const day = (n: number): Plan => ({
  k: 'span',
  lo: { n, unit: 'day' },
  hi: { n, unit: 'day' },
  fromToday: false,
});
const table: [string, Plan][] = [
  ['月底 月末 本月 本月底 本月末 这个月 这个月底 这个月末 这月 这月底', of('month', 'this')],
  ['年底 年末 今年 今年底 今年年底 今年末 今年年末 本年 本年底', of('year', 'this')],
  ['本周 这周 这个星期 这星期 本星期 这个礼拜 这礼拜 周末 本周末 这周末', of('week', 'this')],
  ['季度末 季末 本季度 本季 本季度末 本季末 这个季度 这季度', of('quarter', 'this')],
  ['下个月 下月', of('month', 'next')],
  ['下周 下星期 下个星期 下礼拜 下个礼拜', of('week', 'next')],
  ['下季度 下个季度 下季', of('quarter', 'next')],
  ['明年', of('year', 'next')],
  ['下个月底 下个月末 下月底 下月末', of('month', 'byNext')],
  ['下周末', of('week', 'byNext')],
  ['下季度末 下个季度末', of('quarter', 'byNext')],
  ['明年底 明年年底 明年末 明年年末', of('year', 'byNext')],
  ['明天', day(1)],
  ['后天', day(2)],
];
for (const [words, plan] of table) for (const w of words.split(' ')) ZH_PERIODS.set(w, plan);

const ZH_WITHIN = ['内', '之内', '以内'];
const ZH_BEFORE = ['前', '之前', '以前'];

/** A whole-phrase Chinese period, with an optional leading 在 and a trailing 内 or 前. */
export function chinesePeriod(s: string): Plan | undefined {
  const core = s.replace(/\s/g, '').replace(/^在/, '');
  const exact = ZH_PERIODS.get(core);
  if (exact) return exact;
  for (const tail of [...ZH_WITHIN, ...ZH_BEFORE]) {
    if (!core.endsWith(tail)) continue;
    const plan = ZH_PERIODS.get(core.slice(0, -tail.length));
    // 下个月前 would mean before next month, not during it.
    if (plan?.k === 'period' && (ZH_WITHIN.includes(tail) || plan.which !== 'next')) return plan;
  }
  return undefined;
}
