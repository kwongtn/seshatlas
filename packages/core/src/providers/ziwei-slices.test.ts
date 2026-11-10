// 流分 and 流秒 on top of the real 紫微 flow (M8.5 L3a, ADR-0091): the 时辰 level against iztro's `hourly` for every day of a leap-month
// year, and plan 5.4 edge (a) RUN against iztro: what the 子 hour does at 00:00 under both day conventions.
import { describe, expect, it, vi } from 'vitest';
import { sliceAt } from '../learn/slices.js';
import { epochMs, toOffsetTimestamp, zonedTimestamp } from '../time.js';
import { trueSolarShiftSeconds } from './ziwei.js';
import { type ZiweiFlowItem, type ZiweiFlowLayer, ziweiFlow } from './ziwei-flow.js';

// 1,000 comparisons with ziweiFacts and the iztro oracles are slow on a busy machine (every agent shares one).
vi.setConfig({ testTimeout: 300_000 });

const SH = 'Asia/Shanghai';
const chart = {
  tz: SH,
  gender: 'female' as const,
  birth: {
    datetime: zonedTimestamp('1990-05-17T08:30:00', SH),
    tz: SH,
    time_known: 'exact' as const,
  },
};
const mod = (n: number, m: number) => ((n % m) + m) % m;
const must = <T>(x: T | undefined | null): T => {
  if (x === undefined || x === null) throw new Error('missing');
  return x;
};
const layer = (l: ZiweiFlowItem['hourly'] | ZiweiFlowItem['daily']) => l as ZiweiFlowLayer;
const T = (date: string, hms: string) => `${date}T${hms}+08:00`;

/** The slices of the item at its own moment. */
function slicesOf(flow: Awaited<ReturnType<typeof ziweiFlow>>, n: number) {
  const item = must(flow.items[n]);
  const h = item.hourly;
  return sliceAt(
    { clock: item.clock, start: h.shichen.from_clock, index: h.index, stem: h.stem_key },
    flow.slice_tables,
  );
}

describe('plan 5.4 edge (a), run against iztro: the 子 hour at 00:00', () => {
  // [day, next day, what, the step of the 流日 palace across midnight]. Inside a lunar month the 流日 is the 流月 palace plus the day
  // number minus 1, so it steps by 1; from the 29th of a 29-day month to the 1st of the next the 流月 moves by 1 and the day number falls
  // by 28 (step 9), from the 30th by 29 (step 8); the 15th to the 16th of a 闰月 moves the 流月 by one more (step 2).
  const days: [string, string, string, number][] = [
    ['2024-03-05', '2024-03-06', 'an ordinary day', 1],
    ['2024-03-09', '2024-03-10', 'the last day of a 29-day month', 9],
    ['2024-04-08', '2024-04-09', 'the last day of a 30-day month', 8],
    ['2024-02-09', '2024-02-10', 'the last day of the lunar year', 9],
    ['2023-04-05', '2023-04-06', '闰二月十五 to 十六', 2],
    ['2024-12-31', '2025-01-01', 'a civil New Year (an ordinary lunar day)', 1],
  ];
  const probe = (d1: string, d2: string) => [
    T(d1, '22:59:59'),
    T(d1, '23:00:00'),
    T(d1, '23:59:59'),
    T(d2, '00:00:00'),
    T(d2, '00:59:59'),
    T(d2, '01:00:00'),
  ];

  for (const [d1, d2, what, expectedStep] of days) {
    it(`late_zi_next_day (the default): the walk is continuous through 00:00 on ${what}`, async () => {
      const f = await ziweiFlow(chart, probe(d1, d2), {});
      const [, , a, b] = [0, 1, 2, 3].map((n) => slicesOf(f, n));
      // one 流时 span, one palace and stem on both sides of midnight, and the 流分 walk goes on by one palace
      expect(f.items[1]?.hourly.from).toBe(f.items[4]?.hourly.from);
      expect(layer(f.items[2]?.hourly as never).index).toBe(
        layer(f.items[3]?.hourly as never).index,
      );
      expect(mod(must(b?.[0]).index - must(a?.[0]).index, 12)).toBe(1);
      expect(must(a?.[0]).ordinal).toBe(5);
      expect(must(b?.[0]).ordinal).toBe(6);
      // twelve different palaces in the twelve 流分 of the 时辰
      const first = slicesOf(f, 1)[0] as { index: number };
      const palaces = Array.from({ length: 12 }, (_, k) => mod(first.index + k, 12));
      expect(new Set(palaces).size).toBe(12);
    });

    it(`late_zi_next_day false: the 流日 turns at 00:00 inside the 子 hour, the palace jumps by the 流日 step, on ${what}`, async () => {
      const f = await ziweiFlow(chart, probe(d1, d2), { late_zi_next_day: false });
      const late = must(f.items[2]);
      const early = must(f.items[3]);
      // two 流时 spans, 23:00-00:00 and 00:00-01:00, with different palaces and stems (iztro reads day D and day D+1)
      expect(layer(late.hourly).to).toBe(layer(early.hourly).from);
      expect(layer(early.hourly).to).toBe(must(f.items[5]).hourly.from);
      expect(late.hourly.shichen).toEqual(early.hourly.shichen); // but one 时辰, 23:00 to 01:00
      expect(late.hourly.late_zi).toBe(true);
      expect(early.hourly.late_zi).toBe(false);
      expect(layer(late.hourly).stem_key).not.toBe(layer(early.hourly).stem_key);
      // the jump of the 流时 palace at 00:00 is the jump of the 流日 palace
      const step = mod(layer(early.daily).index - layer(late.daily).index, 12);
      expect(mod(layer(early.hourly).index - layer(late.hourly).index, 12)).toBe(step);
      // so the 流分 walk (ordinal 5 before, 6 after) jumps by step + 1: it skips (step - 1) palaces, which is one palace only when step is 1
      const [a, b] = [2, 3].map((n) => slicesOf(f, n));
      expect([must(a?.[0]).ordinal, must(b?.[0]).ordinal]).toEqual([5, 6]);
      expect(mod(must(b?.[0]).index - must(a?.[0]).index, 12)).toBe((step + 1) % 12);
      expect(step).toBe(expectedStep);
      if (expectedStep === 1) {
        // the twelve 流分 of the 时辰 visit 11 palaces: the first one twice, H + 6 never
        const H = layer(late.hourly).index;
        const visited = [0, 1, 2, 3, 4, 5].map((k) => mod(H + k, 12));
        const H2 = layer(early.hourly).index;
        for (let k = 6; k < 12; k++) visited.push(mod(H2 + k, 12));
        expect(new Set(visited).size).toBe(11);
        expect(visited.filter((x) => x === H)).toHaveLength(2);
        expect(visited).not.toContain(mod(H + 6, 12));
      }
    });
  }
});

describe('the boundary seconds of the plan, through the real flow, under both 子 conventions', () => {
  const rows: [string, string, number, number][] = [
    ['2024-03-05', '22:59:59', 11, 11],
    ['2024-03-05', '23:00:00', 0, 0],
    ['2024-03-05', '23:09:59', 0, 11],
    ['2024-03-05', '23:10:00', 1, 0],
    ['2024-03-05', '23:59:59', 5, 11],
    ['2024-03-06', '00:00:00', 6, 0],
    ['2024-03-06', '00:59:59', 11, 11],
    ['2024-03-06', '01:00:00', 0, 0],
  ];
  for (const late_zi_next_day of [true, false])
    it(`late_zi_next_day ${late_zi_next_day}: the ordinals are the plan's, whichever convention names the day`, async () => {
      const f = await ziweiFlow(
        chart,
        rows.map(([d, hms]) => T(d, hms)),
        { late_zi_next_day },
      );
      rows.forEach(([d, hms, fen, miao], n) => {
        const s = slicesOf(f, n);
        expect([s[0]?.ordinal, s[1]?.ordinal], `${d} ${hms}`).toEqual([fen, miao]);
        // the 流秒 palace is the 流分 palace plus its ordinal, the 流分 palace the 流时 palace plus its ordinal
        const h = layer(must(f.items[n]).hourly);
        expect(must(s[0]).index).toBe(mod(h.index + must(s[0]).ordinal, 12));
        expect(must(s[1]).index).toBe(mod(must(s[0]).index + must(s[1]).ordinal, 12));
      });
    });

  for (const late_zi_next_day of [true, false])
    it(`late_zi_next_day ${late_zi_next_day}: one second either side of every 50-second edge of the 子 hour`, async () => {
      // 23:00:00 of 2024-03-05 is 82 800 s after midnight; the 子 hour has 144 edges of 50 seconds
      const start = Date.UTC(2024, 2, 5, 23, 0, 0) / 1000 - 8 * 3600;
      const at = (t: number) => toOffsetTimestamp((start + t) * 1000, SH);
      const edges = Array.from({ length: 143 }, (_, m) => 50 * (m + 1));
      const secs = edges.flatMap((e) => [e - 1, e]);
      const all: ZiweiFlowItem[] = [];
      let flow: Awaited<ReturnType<typeof ziweiFlow>> | undefined;
      for (let i = 0; i < secs.length; i += 64) {
        flow = await ziweiFlow(chart, secs.slice(i, i + 64).map(at), { late_zi_next_day });
        all.push(...flow.items);
      }
      const tables = must(flow).slice_tables;
      all.forEach((item, n) => {
        const t = must(secs[n]);
        const [fen, miao] = sliceAt(
          {
            clock: item.clock,
            start: item.hourly.shichen.from_clock,
            index: item.hourly.index,
            stem: item.hourly.stem_key,
          },
          tables,
        );
        expect([fen?.ordinal, miao?.ordinal], `t=${t}`).toEqual([
          Math.floor(t / 600),
          Math.floor((t % 600) / 50),
        ]);
        // an edge second starts a slice; the second before ends the previous one
        if (n % 2 === 1) expect(miao?.from, `t=${t}`).toBe(item.clock);
      });
    });
});

describe('the 时辰 level equals iztro hourly, for every day of a leap-month year (2023, 闰二月)', () => {
  for (const late_zi_next_day of [true, false])
    it(`late_zi_next_day ${late_zi_next_day}: 365 days, one cell per day (the cells cycle through the late 子, the early 子 and a middle 时辰), flow and iztro agree on the 流日, 流时 and their 干支`, async () => {
      const { astro } = await import('iztro');
      const iztro = astro.withOptions({
        type: 'solar',
        dateStr: '1990-5-17',
        timeIndex: 4,
        gender: '女',
        fixLeap: true,
        language: 'zh-CN',
        config: { dayDivide: late_zi_next_day ? 'forward' : 'current' } as never,
      });
      const days = Array.from({ length: 365 }, (_, i) => {
        const d = new Date(Date.UTC(2023, 0, 1 + i));
        return d.toISOString().slice(0, 10);
      });
      const cell = (i: number) => [12, 0, 5][i % 3] as number;
      const clockOf = (t: number) =>
        t === 0
          ? '00:30:00'
          : t === 12
            ? '23:30:00'
            : `${String(2 * t - 1).padStart(2, '0')}:30:00`;
      const at = days.map((d, i) => T(d, clockOf(cell(i))));
      for (let i = 0; i < at.length; i += 64) {
        const f = await ziweiFlow(chart, at.slice(i, i + 64), { late_zi_next_day });
        f.items.forEach((item, k) => {
          const day = must(days[i + k]);
          const ref = iztro.horoscope(day.replace(/-0/g, '-'), cell(i + k));
          for (const name of ['daily', 'hourly', 'monthly', 'yearly'] as const) {
            const l = layer(item[name]);
            const r = ref[name];
            expect(
              [l.index, l.heavenlyStem, l.earthlyBranch, l.mutagen],
              `${day} ${clockOf(cell(i + k))} ${name}`,
            ).toEqual([r.index, r.heavenlyStem, r.earthlyBranch, r.mutagen]);
          }
        });
      }
    });
});

describe('with 真太阳时 on, only the longitude shift moves the edges', () => {
  it('the slice edges of the shifted clock are the plain edges minus the shift, at the birth longitude of Kuala Lumpur', async () => {
    const KL = 'Asia/Kuala_Lumpur';
    const lon = 101.69;
    const klChart = {
      tz: KL,
      gender: 'female' as const,
      birth: {
        datetime: zonedTimestamp('2001-08-09T14:20:00', KL),
        tz: KL,
        time_known: 'exact' as const,
        location: { lat: 3.14, lon },
      },
    };
    for (const civil of [
      '2024-03-06T10:07:13+08:00',
      '2024-09-21T23:41:02+08:00',
      '2025-01-02T00:30:44+08:00',
    ]) {
      const ms = epochMs(civil);
      const clockHours = (h: number, m: number, sec: number) => h + m / 60 + sec / 3600;
      const c = new Date(ms + 8 * 3600_000);
      const shift = trueSolarShiftSeconds(
        ms,
        lon,
        clockHours(c.getUTCHours(), c.getUTCMinutes(), c.getUTCSeconds()),
      );
      expect(Math.abs(shift)).toBeGreaterThan(600); // a real shift, more than one 流分
      const used = (iso: string) => toOffsetTimestamp(epochMs(iso) + shift * 1000, KL);
      const at = async (iso: string) => {
        const f = await ziweiFlow(klChart, [used(iso)], { true_solar_time: true });
        const item = must(f.items[0]);
        const h = item.hourly;
        return {
          item,
          s: sliceAt(
            { clock: item.clock, start: h.shichen.from_clock, index: h.index, stem: h.stem_key },
            f.slice_tables,
          ),
        };
      };
      const here = await at(civil);
      const miao = must(here.s[1]);
      // seconds from the moment to the end of its 50-second slice, on the used clock: the same on the civil clock
      const left = (Date.parse(`${miao.to}Z`) - Date.parse(`${here.item.clock}Z`)) / 1000;
      const edge = toOffsetTimestamp(ms + left * 1000, KL);
      const before = await at(toOffsetTimestamp(epochMs(edge) - 1000, KL));
      const after = await at(edge);
      expect(must(before.s[1]).ordinal).toBe(miao.ordinal);
      expect(must(after.s[1]).ordinal).toBe((miao.ordinal + 1) % 12);
      expect(must(after.s[1]).from).toBe(miao.to);
    }
  });
});
