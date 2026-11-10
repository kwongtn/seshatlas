import { SearchSunLongitude } from 'astronomy-engine';
import { Solar } from 'lunar-typescript';
import { describe, expect, it } from 'vitest';
import type { EntityBirth } from '../domain/entity.js';
import { epochMs, toOffsetTimestamp, tzOffsetMinutes, zonedTimestamp } from '../time.js';
import { type BaziPillar, baziFacts, tenGod } from './bazi.js';
import {
  type BaziFlow,
  type BaziFlowChart,
  type BaziFlowItem,
  type BaziFlowOptions,
  baziFlow,
  MAX_BAZI_FLOW_INSTANTS,
} from './bazi-flow.js';
import { ChartError } from './chart.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';

const pack = await loadChartPack(BUILTIN('bazi-default'));
const packOpts = (school: string): BaziFlowOptions => ({
  chart_data: pack.data,
  chart_pack: pack.ref,
  school,
});

const SH = 'Asia/Shanghai';
const KL = 'Asia/Kuala_Lumpur';
const NY = 'America/New_York';
const LAYERS = ['liu_nian', 'liu_yue', 'liu_ri', 'liu_shi'] as const;
type Layer = (typeof LAYERS)[number];
const BORN_KEY = { liu_nian: 'year', liu_yue: 'month', liu_ri: 'day', liu_shi: 'hour' } as const;

const must = <T>(x: T | undefined | null): T => {
  if (x === undefined || x === null) throw new Error('missing');
  return x;
};
const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof ChartError ? e.code : `not a ChartError: ${String(e)}`;
  }
  return 'no error';
};

type Person = { name: string; chart: BaziFlowChart; opts: BaziFlowOptions };
const person = (
  name: string,
  datetime: string,
  tz: string,
  gender: 'male' | 'female' | 'other',
  opts: BaziFlowOptions = {},
  extra: Partial<EntityBirth> = {},
  chartTz = tz,
): Person => ({
  name,
  chart: { tz: chartTz, gender, birth: { datetime, tz, time_known: 'exact', ...extra } },
  opts,
});
const readTzOf = (p: Person) => p.opts.as_of_tz ?? p.chart.tz;
const at = (ms: number, tz: string) => toOffsetTimestamp(ms, tz);

/** Calls in chunks of 64, the way a route would. */
function flowAll(p: Person, ats: string[], opts: BaziFlowOptions = p.opts): BaziFlow {
  let head: BaziFlow | undefined;
  const items: BaziFlowItem[] = [];
  for (let i = 0; i < ats.length; i += MAX_BAZI_FLOW_INSTANTS) {
    const f = baziFlow(p.chart, ats.slice(i, i + MAX_BAZI_FLOW_INSTANTS), opts);
    head ??= f;
    items.push(...f.items);
  }
  return { ...must(head), items };
}

/**
 * The pillars of a person born at the instant, on the clock the flow reads: the civil clock of `tz`. The as-of layers never read
 * 真太阳时 (ADR-0098, which supersedes ADR-0090 convention 4), so the reference is built without it.
 */
function bornAt(p: Person, instant: string, tz: string, opts: BaziFlowOptions = p.opts) {
  const { bazi_true_solar_time: _solar, ...civil } = opts;
  return baziFacts(
    {
      occurred_at: instant,
      tz,
      birth: { datetime: instant, tz, time_known: 'exact' },
      gender: p.chart.gender,
    },
    civil,
  ).pillars;
}

const RENAME: Record<string, string> = { 七杀: '偏官', 偏印: '枭神' };
const STAGES = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'];
const BRANCH = '子丑寅卯辰巳午未申酉戌亥';
/** 十二长生 from the textbook: a yang stem runs forward from its 长生 branch, a yin stem backward from its own. */
const STAGE_START: Record<string, [number, 1 | -1]> = {
  甲: [11, 1],
  丙: [2, 1],
  戊: [2, 1],
  庚: [5, 1],
  壬: [8, 1],
  乙: [6, -1],
  丁: [9, -1],
  己: [9, -1],
  辛: [0, -1],
  癸: [3, -1],
};
const stageOf = (master: string, branch: string) => {
  const [start, dir] = must(STAGE_START[master]);
  return STAGES[((((BRANCH.indexOf(branch) - start) * dir) % 12) + 12) % 12];
};

/** What a layer pillar must show, given the born-at pillar of the same 干支 (same 藏干, 纳音) and the NATAL day master. */
function expectPillar(
  got: BaziPillar,
  want: BaziPillar,
  master: string,
  opts: BaziFlowOptions,
  label: string,
) {
  const rename = (g: string) => (opts.school === 'classic-names' ? (RENAME[g] ?? g) : g);
  expect(got.ganzhi, label).toBe(want.ganzhi);
  expect(got.stem, label).toBe(want.stem);
  expect(got.branch, label).toBe(want.branch);
  expect(got.stem_element, label).toBe(want.stem_element);
  expect(got.branch_element, label).toBe(want.branch_element);
  expect(got.hidden_stems, label).toEqual(want.hidden_stems);
  expect(got.nayin, label).toBe(want.nayin);
  expect(got.ten_god_stem, label).toBe(rename(tenGod(master, got.stem)));
  expect(got.ten_gods_hidden, label).toEqual(
    got.hidden_stems.map((h) => rename(tenGod(master, h))),
  );
  if (opts.show_twelve_stages) expect(got.twelve_stage, label).toBe(stageOf(master, got.branch));
  else expect(got.twelve_stage, label).toBeUndefined();
}

const bare = <T extends { from: string; to: string }>(x: T) => {
  const { from: _from, to: _to, ...rest } = x;
  return rest;
};

/** An arithmetic sequence over 1900-2100: no randomness, clock times that wander. */
function instants(k: number, n: number) {
  const start = Date.UTC(1900, 0, 1) + k * 7_919_000;
  const step = Math.floor((Date.UTC(2100, 0, 1) - start) / n) - 86_400_000;
  return Array.from(
    { length: n },
    (_, i) => start + i * step + ((i * 48_271 + 13) % 1440) * 60_000 + ((i * 37) % 60) * 1000,
  );
}

/** Each layer's span holds the instant, the pillar holds on both sides of the inside edges and changes at the outside ones. */
function expectEdges(p: Person, item: BaziFlowItem, ms: number) {
  const tz = readTzOf(p);
  for (const layer of LAYERS) {
    const L = item[layer];
    const f = epochMs(L.from);
    const t = epochMs(L.to);
    const key = BORN_KEY[layer];
    const gz = (m: number) => bornAt(p, at(m, tz), tz)[key].ganzhi;
    const label = `${p.name} ${item.at} ${layer}`;
    expect(f <= ms && ms < t, `${label} holds the instant`).toBe(true);
    expect(gz(f), `${label} first second`).toBe(L.ganzhi);
    expect(gz(t - 1000), `${label} last second`).toBe(L.ganzhi);
    expect(gz(t), `${label} next second`).not.toBe(L.ganzhi);
    expect(gz(f - 1000), `${label} second before`).not.toBe(L.ganzhi);
  }
}

const PEOPLE: Person[] = [
  person('sh-male', '2000-01-01T12:00:00+08:00', SH, 'male'),
  person('sh-female-late-zi', '1975-11-23T23:30:00+08:00', SH, 'female', {
    late_zi_next_day: true,
  }),
  person(
    'kl-male-true-solar',
    '1982-01-01T00:40:00+08:00',
    KL,
    'male',
    { bazi_true_solar_time: true },
    { location: { lat: 3.14, lon: 101.69 } },
  ),
  person(
    'ny-female-approximate-day-boundary',
    '1963-02-04T10:00:00-05:00',
    NY,
    'female',
    { jie_boundary: 'day', late_zi_next_day: true },
    { time_known: 'approximate', location: { lat: 40.7, lon: -74 } },
  ),
  person(
    'london-male-date-only',
    '1995-05-05T00:00:00+01:00',
    'Europe/London',
    'male',
    {},
    { time_known: 'date_only' },
  ),
  person('kl-female-minute-yun-read-in-la', '1988-08-08T20:08:00+08:00', KL, 'female', {
    yun_method: 'minute',
    show_nayin: true,
    show_twelve_stages: true,
    as_of_tz: 'America/Los_Angeles',
  }),
  person(
    'chicago-other-as-female-read-in-shanghai',
    '1970-12-31T23:45:00-06:00',
    'America/Chicago',
    'other',
    {
      gender_other_as: 'female',
      late_zi_next_day: true,
      bazi_true_solar_time: true,
      as_of_tz: SH,
    },
    { location: { lat: 41.9, lon: -87.6 } },
  ),
  person('classic-names', '1999-12-31T23:30:00+08:00', SH, 'female', packOpts('classic-names')),
  person('day-boundary', '1984-02-04T23:30:00+08:00', SH, 'male', packOpts('day-boundary')),
  person(
    'precise-yun-true-solar',
    '1950-06-15T03:15:00+08:00',
    SH,
    'male',
    { ...packOpts('precise-yun'), bazi_true_solar_time: true },
    { location: { lat: 31.2, lon: 121.47 } },
  ),
];

/** The birth `baziFacts` is asked about: a date-only birth is read at noon, as the flow does. */
function factsBirth(p: Person): EntityBirth {
  const b = must(p.chart.birth);
  if (b.time_known === 'exact' || b.time_known === 'approximate') return b;
  return {
    ...b,
    datetime: zonedTimestamp(`${b.datetime.slice(0, 10)}T12:00:00`, b.tz),
    time_known: 'approximate',
  };
}

describe('differential against baziFacts: 2,100 instants over 1900-2100, ten people', () => {
  for (const [k, p] of PEOPLE.entries()) {
    it(p.name, () => {
      const tz = readTzOf(p);
      const ms = instants(k, 210);
      const ats = ms.map((m, i) =>
        i % 2 ? at(m, tz) : `${new Date(m).toISOString().slice(0, 19)}Z`,
      );
      const flow = flowAll(p, ats);
      expect(flow.items).toHaveLength(210);

      // The head is baziFacts' own natal part.
      const natal = baziFacts(
        {
          occurred_at: factsBirth(p).datetime,
          tz: p.chart.tz,
          birth: factsBirth(p),
          gender: p.chart.gender,
        },
        { ...p.opts, as_of: factsBirth(p).datetime },
      );
      const date = p.chart.birth?.time_known === 'date_only';
      expect(flow.pillars.year).toEqual(natal.pillars.year);
      expect(flow.pillars.month).toEqual(natal.pillars.month);
      expect(flow.pillars.day).toEqual(natal.pillars.day);
      expect(flow.pillars.hour).toEqual(date ? null : natal.pillars.hour);
      expect(flow.day_master).toEqual(natal.day_master);
      expect(flow.da_yun).toEqual({
        ...natal.da_yun,
        approximate: date || natal.birth.approximate_time,
      });
      expect(flow.gender_used).toBe(natal.gender_used);
      expect(flow.library).toEqual(natal.library);
      expect(flow.chart_data).toEqual(natal.chart_data);
      const { as_of: _a, ...natalOptions } = natal.options;
      expect(flow.options).toEqual({ ...natalOptions, as_of_tz: tz });
      const master = natal.day_master.stem;

      let before = 0;
      let after = 0;
      let inside = 0;
      for (const [i, item] of flow.items.entries()) {
        const label = `${p.name} ${item.at}`;
        const facts = baziFacts(
          { occurred_at: item.at, tz: p.chart.tz, birth: factsBirth(p), gender: p.chart.gender },
          { ...p.opts, as_of: item.at },
        );
        // The as-of fields of baziFacts: liu_nian and the current 大运.
        expect(item.liu_nian, label).toMatchObject(facts.liu_nian);
        const idx = facts.liu_nian.da_yun_index;
        if (idx === null) {
          expect(item.da_yun.index, label).toBeNull();
          if (item.liu_nian.year < must(facts.da_yun.cycles[0]).start_year) before++;
          else after++;
        } else {
          inside++;
          expect(item.da_yun, label).toMatchObject({
            ...must(facts.da_yun.cycles[idx]),
            index: idx,
            forward: facts.da_yun.forward,
          });
        }
        // The pillars of a person born at the instant, on the clock the layers are read on.
        const born = bornAt(p, item.at, tz);
        for (const layer of LAYERS)
          expectPillar(
            bare(item[layer]),
            must(born[BORN_KEY[layer]]),
            master,
            p.opts,
            `${label} ${layer}`,
          );
        expect(item.clock).toBe(toOffsetTimestamp(epochMs(item.at), tz).slice(0, 19));
        if (i % 15 === 0) expectEdges(p, item, epochMs(item.at));
      }
      expect(before + after + inside).toBe(210);
    }, 120_000);
  }

  it('reaches both ends of the 大运 list (before the first and after the last)', () => {
    const p = must(PEOPLE[0]);
    const f = baziFlow(p.chart, [
      '1950-01-01T00:00:00Z',
      '2000-06-01T00:00:00Z',
      '2150-01-01T00:00:00Z',
    ]);
    expect(f.items.map((i) => i.da_yun.index)).toEqual([null, null, null]);
    expect(f.items.map((i) => (i.da_yun.index === null ? i.da_yun.phase : ''))).toEqual([
      'before_first',
      'before_first',
      'after_last',
    ]);
    const [early, mid, late] = f.items.map((i) => i.da_yun);
    expect([early?.from, mid?.from, late?.to]).toEqual([null, null, null]);
    // the open end of the first stretch is the start of the first 大运, and the last 大运 ends where the open end starts
    const first = must(baziFlow(p.chart, ['2008-06-01T00:00:00Z']).items[0]).da_yun;
    expect(mid?.to).toBe(first.from);
    const last = must(baziFlow(p.chart, ['2099-06-01T00:00:00Z']).items[0]).da_yun;
    expect(last.index).toBe(9);
    expect(late?.from).toBe(last.to);
  });
});

describe('unit boundaries', () => {
  const sh = must(PEOPLE[0]);
  // astronomy-engine's search fails from a far-away start for some longitudes: start about a fortnight before each 节
  const jie = (year: number) =>
    Array.from({ length: 12 }, (_, k) =>
      must(
        SearchSunLongitude(
          (315 + 30 * k) % 360,
          new Date(Date.UTC(year, 1, 4) + (30.44 * k - 14) * 86_400_000),
          40,
        ),
      ).date.getTime(),
    );

  it('the month changes at the 节 moment, to the minute, in both boundary conventions and from any zone', () => {
    for (const year of [2000, 2024]) {
      for (const [k, t] of jie(year).entries()) {
        for (const day of [false, true]) {
          for (const tz of [SH, 'America/Los_Angeles']) {
            const p = {
              ...sh,
              opts: { ...(day && { jie_boundary: 'day' as const }), as_of_tz: tz },
            };
            // by day the month turns at 0:00 of the 节 day (UTC+8), so look at the last second before it
            const dayStart =
              Math.floor((t + 8 * 3_600_000) / 86_400_000) * 86_400_000 - 8 * 3_600_000;
            const item = must(
              baziFlow(p.chart, [at(day ? dayStart - 1000 : t - 600_000, tz)], p.opts).items[0],
            );
            const to = epochMs(item.liu_yue.to);
            if (day) {
              expect(to).toBe(dayStart);
            } else {
              // the library's 节 table against the Sun's longitude: a minute or two
              expect(Math.abs(to - t), `${year} 节 ${k} ${tz}`).toBeLessThan(120_000);
            }
            const gz = (m: number) => bornAt(p, at(m, tz), tz).month.ganzhi;
            expect(gz(to - 1000)).toBe(item.liu_yue.ganzhi);
            expect(gz(to)).not.toBe(item.liu_yue.ganzhi);
            // 立春 is also the year boundary
            if (k === 0) expect(item.liu_nian.to).toBe(item.liu_yue.to);
          }
        }
      }
    }
  });

  it('a 节 day with a time before and after the 节 moment: the month pillar is the old one, then the new one', () => {
    // 2024-06-05 12:09:54 +08:00 is 芒种 in the library's table.
    const month = (time: string) =>
      baziFlow(sh.chart, [`2024-06-05T${time}+08:00`]).items[0]?.liu_yue;
    const before = must(month('12:09:53'));
    const after = must(month('12:09:54'));
    expect([before.ganzhi, after.ganzhi]).toEqual(['己巳', '庚午']);
    expect(before.to).toBe(after.from);
    expect(after.from).toBe('2024-06-05T12:09:54+08:00');
    expect(must(month('00:00:00')).ganzhi).toBe('己巳');
    const day = { ...sh.chart };
    const byDay = baziFlow(day, ['2024-06-05T00:00:00+08:00'], { jie_boundary: 'day' }).items[0];
    expect(byDay?.liu_yue.ganzhi).toBe('庚午');
    expect(byDay?.liu_yue.from).toBe('2024-06-05T00:00:00+08:00');
  });

  it('the year turns at 立春, not at 正月初一, in both conventions', () => {
    // 1984: 正月初一 is 02-02, 立春 is 02-04 at 23:19.
    for (const opts of [{}, { jie_boundary: 'day' as const }]) {
      const items = baziFlow(
        sh.chart,
        [
          '1984-01-31T12:00:00+08:00',
          '1984-02-03T12:00:00+08:00',
          '1984-02-04T12:00:00+08:00',
          '1984-02-05T12:00:00+08:00',
        ],
        opts,
      ).items;
      const [a, b, c, d] = items.map((i) => i.liu_nian);
      expect([a?.ganzhi, b?.ganzhi]).toEqual(['癸亥', '癸亥']);
      expect([a?.from, a?.to]).toEqual([b?.from, b?.to]); // 正月初一 changes nothing
      expect(d?.ganzhi).toBe('甲子');
      if ('jie_boundary' in opts) {
        expect(c?.ganzhi).toBe('甲子');
        expect(c?.from).toBe('1984-02-04T00:00:00+08:00');
      } else {
        expect(c?.ganzhi).toBe('癸亥');
        expect(c?.to).toMatch(/^1984-02-04T23:1\d:/);
      }
      expect(d?.from).toBe(c?.to === d?.from ? c?.to : d?.from);
    }
    // 2024: 立春 is 02-04, 正月初一 is 02-10: the year already turned.
    const x = baziFlow(sh.chart, ['2024-02-09T12:00:00+08:00', '2024-02-11T12:00:00+08:00']).items;
    expect(x[0]?.liu_nian).toMatchObject({ ganzhi: '甲辰', year: 2024 });
    expect([x[1]?.liu_nian.from, x[1]?.liu_nian.to]).toEqual([
      x[0]?.liu_nian.from,
      x[0]?.liu_nian.to,
    ]);
  });

  it('the day changes at 00:00, or at 23:00 with late_zi_next_day; the 子 hour holds 23:00-01:00 either way', () => {
    const ats = [
      '1999-12-31T22:59:59+08:00',
      '1999-12-31T23:30:00+08:00',
      '2000-01-01T00:30:00+08:00',
    ];
    const plain = baziFlow(sh.chart, ats).items;
    const late = baziFlow(sh.chart, ats, { late_zi_next_day: true }).items;
    expect(plain.map((i) => i.liu_ri.ganzhi)).toEqual(['丁巳', '丁巳', '戊午']);
    expect(plain[1]?.liu_ri.to).toBe('2000-01-01T00:00:00+08:00');
    expect(late.map((i) => i.liu_ri.ganzhi)).toEqual(['丁巳', '戊午', '戊午']);
    expect([late[1]?.liu_ri.from, late[1]?.liu_ri.to]).toEqual([
      '1999-12-31T23:00:00+08:00',
      '2000-01-01T23:00:00+08:00',
    ]);
    for (const items of [plain, late]) {
      expect(items[1]?.liu_shi.ganzhi).toBe('壬子');
      expect(items[2]?.liu_shi.ganzhi).toBe('壬子');
      expect(items[1]?.liu_shi.from).toBe('1999-12-31T23:00:00+08:00');
      expect(items[2]?.liu_shi.to).toBe('2000-01-01T01:00:00+08:00');
      expect(items[1]?.liu_shi.from).toBe(items[2]?.liu_shi.from);
    }
  });

  it('真太阳时 is natal only: the as-of layers read the civil clock of the zone they are read on, with the option on or off (ADR-0098)', () => {
    const p = must(PEOPLE[2]); // Kuala Lumpur, 101.69 E, 真太阳时 on
    const ats = instants(5, 64).map((m) => at(m, KL));
    const on = baziFlow(p.chart, ats, p.opts);
    const off = baziFlow(p.chart, ats, { ...p.opts, bazi_true_solar_time: false });
    // the clock, the pillars and every span of the four layers are the same (the 十神 can differ: the natal day master does with 真太阳时)
    const shape = (f: BaziFlow) =>
      f.items.map((i) => [
        i.clock,
        ...LAYERS.map((l) => [i[l].ganzhi, i[l].from, i[l].to]),
        i.da_yun.from,
        i.da_yun.to,
      ]);
    expect(shape(on)).toEqual(shape(off));
    // and no item carries a solar clock any more
    for (const item of on.items) {
      expect(item).not.toHaveProperty('true_solar_clock');
      expect(item).not.toHaveProperty('true_solar_shift_seconds');
    }
    // the natal part still does: the birth records the shift, and the option is printed
    expect(on.birth.true_solar_shift_seconds).not.toBeUndefined();
    expect(off.birth.true_solar_shift_seconds).toBeUndefined();
    expect(on.options.true_solar_time).toBe(true);
    // the 时辰 edge is the civil one: a whole odd hour on the clock of the zone
    const noon = must(baziFlow(p.chart, ['2024-06-15T12:00:00+08:00'], p.opts).items[0]);
    expect(noon.liu_shi.from).toBe('2024-06-15T11:00:00+08:00');
    expect(noon.liu_shi.to).toBe('2024-06-15T13:00:00+08:00');
  });

  it('the layers follow the zone they are read on, also with 真太阳时 on', () => {
    const p = must(PEOPLE[6]); // born in Chicago (87.6 W), 真太阳时 on, late 子; read in Shanghai by default
    const ats = instants(7, 64).map((m) => at(m, SH));
    const spans = (f: BaziFlow) =>
      f.items.map((i) =>
        [i.liu_ri, i.liu_shi].map((l) => [l.ganzhi, epochMs(l.from), epochMs(l.to)]),
      );
    const base = spans(baziFlow(p.chart, ats, p.opts));
    expect(spans(baziFlow(p.chart, ats, { ...p.opts, as_of_tz: 'America/Chicago' }))).not.toEqual(
      base,
    );
    // the date is the one the clock of the read zone shows: 12:00 UTC is 20:00 in Shanghai, and with late 子 the day began at 23:00 the day before
    const noon = must(baziFlow(p.chart, ['2024-06-15T12:00:00Z'], p.opts).items[0]);
    expect(noon.clock).toBe('2024-06-15T20:00:00');
    expect(noon.liu_ri.from).toBe('2024-06-14T23:00:00+08:00');
    const chicago = must(
      baziFlow(p.chart, ['2024-06-15T12:00:00Z'], { ...p.opts, as_of_tz: 'America/Chicago' })
        .items[0],
    );
    expect(chicago.clock).toBe('2024-06-15T07:00:00');
    expect(chicago.liu_ri.from).toBe('2024-06-14T23:00:00-05:00');
  });

  it('Asia/Kuala_Lumpur, 1982-01-01: the clock jumped from 23:30 (UTC+7:30) to 00:00 (UTC+8)', () => {
    const p = person('kl-1982', '1990-01-01T12:00:00+08:00', KL, 'male');
    const jump = Date.UTC(1981, 11, 31, 16, 0, 0);
    expect(tzOffsetMinutes(KL, jump - 1000)).toBe(450);
    expect(tzOffsetMinutes(KL, jump)).toBe(480);
    const day = (ms: number, opts: BaziFlowOptions = {}) =>
      must(baziFlow(p.chart, [at(ms, KL)], opts).items[0]);
    // default: the new date begins at the instant the clock reads 00:00 on 1 January
    const before = day(jump - 3_600_000);
    expect(epochMs(before.liu_ri.to)).toBe(jump);
    expect(before.liu_ri.to).toBe('1982-01-01T00:00:00+08:00');
    expect(day(jump).liu_ri.from).toBe(before.liu_ri.to);
    // late_zi_next_day: 23:00 on the old clock (15:30 UTC) is the edge
    const late = day(jump - 3_600_000, { late_zi_next_day: true });
    expect(epochMs(late.liu_ri.to)).toBe(Date.UTC(1981, 11, 31, 15, 30, 0));
    // the 子 hour: 23:00 (+7:30) to 01:00 (+8:00) is an hour and a half of real time
    const zi = day(jump - 1000).liu_shi;
    expect([epochMs(zi.from), epochMs(zi.to)]).toEqual([
      Date.UTC(1981, 11, 31, 15, 30, 0),
      Date.UTC(1981, 11, 31, 17, 0, 0),
    ]);
    expect(zi.ganzhi).toBe(day(jump + 1000).liu_shi.ganzhi);
    expect(zi.to).toBe('1982-01-01T01:00:00+08:00');
  });

  it('Asia/Shanghai 1986-91: a 23-hour day, a 25-hour day, a 1-hour and a 3-hour 时辰', () => {
    const p = person('sh-dst', '1990-01-01T12:00:00+08:00', SH, 'male');
    // 1986-05-04 02:00 CST -> 03:00 CDT, 1986-09-14 02:00 CDT -> 01:00 CST
    const spring = Date.UTC(1986, 4, 3, 18, 0, 0);
    const fall = Date.UTC(1986, 8, 13, 17, 0, 0);
    expect([tzOffsetMinutes(SH, spring - 1000), tzOffsetMinutes(SH, spring)]).toEqual([480, 540]);
    expect([tzOffsetMinutes(SH, fall - 1000), tzOffsetMinutes(SH, fall)]).toEqual([540, 480]);
    const one = (ms: number) => must(baziFlow(p.chart, [at(ms, SH)]).items[0]);
    const len = (s: { from: string; to: string }) => (epochMs(s.to) - epochMs(s.from)) / 1000;
    expect(len(one(spring + 3_600_000).liu_ri)).toBe(23 * 3600);
    expect(len(one(fall + 3_600_000).liu_ri)).toBe(25 * 3600);
    // 丑 is 01:00-03:00 on the wall: in spring 02:00-03:00 does not exist, in autumn 01:00-02:00 happens twice
    expect(len(one(spring - 1_800_000).liu_shi)).toBe(3600);
    expect(len(one(fall + 1_800_000).liu_shi)).toBe(3 * 3600);
    expect(one(fall - 1_800_000).liu_shi).toEqual(one(fall + 1_800_000).liu_shi);
    expect(one(fall - 1_800_000).liu_shi.from).toBe('1986-09-14T01:00:00+09:00');
    expect(one(fall - 1_800_000).liu_shi.to).toBe('1986-09-14T03:00:00+08:00');
    // every year of 1986-1991 has one of each; each day's span is the zone's own length
    for (const year of [1987, 1988, 1989, 1990, 1991]) {
      const d = zonedTimestamp(`${year}-07-01T12:00:00`, SH);
      expect(len(must(baziFlow(p.chart, [d]).items[0]).liu_ri)).toBe(24 * 3600);
    }
  });

  it('refuses the days dropped in October 1582 (and the years the library cannot read)', () => {
    const dropped = '1582-10-10T12:00:00+08:06';
    expect(codeOf(() => baziFlow(sh.chart, [dropped]))).toBe('DATE_OUT_OF_RANGE');
    expect(codeOf(() => baziFlow(sh.chart, ['1582-10-10T12:00:00Z'], { as_of_tz: 'UTC' }))).toBe(
      'DATE_OUT_OF_RANGE',
    );
    const born = person('dropped', dropped, SH, 'male');
    expect(codeOf(() => baziFlow(born.chart, ['2000-01-01T00:00:00Z']))).toBe('DATE_OUT_OF_RANGE');
    for (const t of ['0000-12-31T00:00:00Z', '9999-12-31T00:00:00Z', '9999-06-01T00:00:00Z'])
      expect(
        codeOf(() => baziFlow(sh.chart, [t])),
        t,
      ).toBe('DATE_OUT_OF_RANGE');
    // either side of the gap is fine
    expect(baziFlow(sh.chart, ['1582-10-04T12:00:00Z', '1582-10-15T12:00:00Z']).items).toHaveLength(
      2,
    );
  });
});

describe('from/to tile the timeline', () => {
  type Span = { from: string | null; to: string | null; ganzhi?: string };
  function tiles(
    p: Person,
    startMs: number,
    stepMs: number,
    count: number,
    layers: (Layer | 'da_yun')[],
  ) {
    const tz = readTzOf(p);
    const ats = Array.from({ length: count }, (_, i) => at(startMs + i * stepMs, tz));
    const items = flowAll(p, ats).items;
    let changes = 0;
    for (const [i, item] of items.entries()) {
      for (const layer of layers) {
        const cur: Span = item[layer];
        const ms = epochMs(item.at);
        expect(
          cur.from === null || epochMs(cur.from) <= ms,
          `${p.name} ${item.at} ${layer} from`,
        ).toBe(true);
        expect(cur.to === null || ms < epochMs(cur.to), `${p.name} ${item.at} ${layer} to`).toBe(
          true,
        );
        const prev: Span | undefined = items[i - 1]?.[layer];
        if (!prev) continue;
        const same = prev.from === cur.from && prev.to === cur.to;
        const next =
          prev.to !== null && cur.from !== null && epochMs(prev.to) === epochMs(cur.from);
        expect(same || next, `${p.name} ${item.at} ${layer}: no gap, no overlap`).toBe(true);
        if (same) expect(cur.ganzhi).toBe(prev.ganzhi);
        else {
          changes++;
          if ('ganzhi' in cur && 'ganzhi' in prev && cur.ganzhi)
            expect(cur.ganzhi).not.toBe(prev.ganzhi);
        }
      }
    }
    return changes;
  }
  const ALL: (Layer | 'da_yun')[] = ['da_yun', ...LAYERS];
  const min = 60_000;

  it('every layer, 20-minute steps over two weeks (default, late 子, 真太阳时, a DST zone)', () => {
    const start = Date.UTC(2024, 2, 1);
    for (const p of [PEOPLE[0], PEOPLE[1], PEOPLE[2], PEOPLE[3], PEOPLE[5], PEOPLE[6]])
      expect(tiles(must(p), start, 20 * min, 1008, ALL)).toBeGreaterThan(150);
  });

  it('through the DST changes of New York, Shanghai 1986 and Kuala Lumpur 1982', () => {
    const ny = must(PEOPLE[3]);
    tiles(ny, Date.UTC(2024, 2, 9), 10 * min, 432, ALL);
    tiles(ny, Date.UTC(2024, 10, 2), 10 * min, 432, ALL);
    const sh = person('sh-dst', '1990-01-01T12:00:00+08:00', SH, 'female', {
      late_zi_next_day: true,
    });
    tiles(sh, Date.UTC(1986, 4, 2), 10 * min, 432, ALL);
    tiles(sh, Date.UTC(1986, 8, 12), 10 * min, 432, ALL);
    const kl = person('kl-1982', '1990-01-01T12:00:00+08:00', KL, 'male', {
      late_zi_next_day: true,
    });
    tiles(kl, Date.UTC(1981, 11, 30), 10 * min, 432, ALL);
  });

  it('months and years, 3-day steps over four years (every 节 and 立春)', () => {
    for (const p of [PEOPLE[0], PEOPLE[3], PEOPLE[8]])
      expect(
        tiles(must(p), Date.UTC(2021, 0, 1), 3 * 86_400_000, 487, [
          'da_yun',
          'liu_nian',
          'liu_yue',
        ]),
      ).toBeGreaterThan(40);
  });

  it('大运 and years, 30-day steps over 130 years, with the open ends', () => {
    const p = must(PEOPLE[1]);
    tiles(p, Date.UTC(1960, 0, 1), 30 * 86_400_000, 1560, ['da_yun', 'liu_nian']);
    const last = baziFlow(p.chart, ['2040-01-01T00:00:00Z']).da_yun.cycles.at(-1);
    expect(last?.end_year).toBeGreaterThan(2060);
  });

  it('each 大运 holds exactly the 流年 of its start_year to end_year', () => {
    const p = must(PEOPLE[0]);
    const f = baziFlow(p.chart, ['2024-06-15T12:00:00+08:00']);
    for (const [i, c] of f.da_yun.cycles.entries()) {
      const d = must(baziFlow(p.chart, [`${c.start_year}-06-15T12:00:00+08:00`]).items[0]);
      expect(d.da_yun.index).toBe(i);
      if (d.da_yun.index === null) throw new Error('unreachable');
      const [a, z] = [epochMs(d.da_yun.from), epochMs(d.da_yun.to)];
      const gz = (m: number) => baziFlow(p.chart, [at(m, SH)]).items[0]?.da_yun.index;
      expect([gz(a), gz(z - 1000), gz(z), gz(a - 1000)]).toEqual([
        i,
        i,
        i + 1 < 10 ? i + 1 : null,
        i > 0 ? i - 1 : null,
      ]);
      expect(d.liu_nian.year).toBe(c.start_year);
    }
  });
});

describe('as_of_tz: the zone the instants are read on', () => {
  const sh = must(PEOPLE[0]);
  const instant = '2024-06-15T22:30:00Z'; // 06:30 on 16 June in Shanghai, 15:30 on 15 June in Los Angeles
  const read = (tz?: string) => baziFlow(sh.chart, [instant], tz ? { as_of_tz: tz } : {});

  it('defaults to the chart zone, byte for byte', () => {
    expect(JSON.stringify(read())).toBe(
      JSON.stringify(baziFlow(sh.chart, [instant], { as_of_tz: SH })),
    );
  });

  it('can change the 流日 and 流时, never the natal chart or the year and month', () => {
    const a = read();
    const b = read('America/Los_Angeles');
    const [x, y] = [must(a.items[0]), must(b.items[0])];
    expect(x.liu_ri.ganzhi).not.toBe(y.liu_ri.ganzhi);
    expect(x.liu_shi.ganzhi).not.toBe(y.liu_shi.ganzhi);
    expect([x.clock, y.clock]).toEqual(['2024-06-16T06:30:00', '2024-06-15T15:30:00']);
    expect(a.pillars).toEqual(b.pillars);
    expect(a.da_yun).toEqual(b.da_yun);
    expect(a.day_master).toEqual(b.day_master);
    expect(a.birth).toEqual(b.birth);
    expect(bare(x.liu_nian)).toEqual(bare(y.liu_nian));
    expect(bare(x.liu_yue)).toEqual(bare(y.liu_yue));
    // the same instants, written in the zone each was read on
    const instantsOf = (d: BaziFlowItem['da_yun']) => ({
      ...d,
      from: d.from && epochMs(d.from),
      to: d.to && epochMs(d.to),
    });
    expect(instantsOf(x.da_yun)).toEqual(instantsOf(y.da_yun));
    const xy = (i: BaziFlowItem) => ({
      ...i.xiao_yun,
      from: epochMs(must(i.xiao_yun).from),
      to: epochMs(must(i.xiao_yun).to),
    });
    expect(xy(x)).toEqual(xy(y));
    expect([epochMs(x.liu_nian.from), epochMs(x.liu_yue.to)]).toEqual([
      epochMs(y.liu_nian.from),
      epochMs(y.liu_yue.to),
    ]);
    expect(b.options.as_of_tz).toBe('America/Los_Angeles');
  });

  it('keeps every span consistent with the instant, in any zone', () => {
    for (const tz of [
      'America/Los_Angeles',
      'Pacific/Kiritimati',
      'Pacific/Pago_Pago',
      'Asia/Kolkata',
      'Pacific/Chatham',
    ]) {
      const p = { ...sh, opts: { as_of_tz: tz } };
      const item = must(baziFlow(p.chart, [instant], p.opts).items[0]);
      expectEdges(p, item, epochMs(instant));
      // a span is written with the offset of the read zone
      expect(
        item.liu_ri.from.endsWith(toOffsetTimestamp(epochMs(item.liu_ri.from), tz).slice(-6)),
      ).toBe(true);
      expect(item.liu_ri.from.slice(11, 19)).toBe('00:00:00');
    }
  });

  it('the year number of the 流年 does not depend on the zone (New Year in the Pacific)', () => {
    for (const tz of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', SH]) {
      const item = must(
        baziFlow(sh.chart, ['2023-12-31T18:00:00Z', '2024-01-01T09:00:00Z'], { as_of_tz: tz })
          .items[0],
      );
      expect(item.liu_nian).toMatchObject({ year: 2023, ganzhi: '癸卯' });
    }
  });

  it('rejects an unknown zone', () => {
    expect(codeOf(() => baziFlow(sh.chart, [instant], { as_of_tz: 'Mars/Olympus' }))).toBe(
      'OPTION_INVALID',
    );
    expect(codeOf(() => baziFlow({ ...sh.chart, tz: 'Nowhere' }, [instant]))).toBe(
      'OPTION_INVALID',
    );
    const noTz = { ...sh.chart, tz: undefined as unknown as string };
    expect(codeOf(() => baziFlow(noTz, [instant]))).toBe('OPTION_INVALID');
    const badBirth = { ...sh.chart, birth: { ...must(sh.chart.birth), tz: 'Nowhere' } };
    expect(codeOf(() => baziFlow(badBirth, [instant]))).toBe('OPTION_INVALID');
  });
});

describe('小运', () => {
  it('matches lunar-typescript for a birth on the UTC+8 clock, forward and backward', () => {
    for (const [gender, code] of [
      ['male', 1],
      ['female', 0],
    ] as const) {
      const p = person(`xy-${gender}`, '2000-01-01T12:00:00+08:00', SH, gender);
      const yun = Solar.fromYmdHms(2000, 1, 1, 12, 0, 0).getLunar().getEightChar().getYun(code, 1);
      let n = 0;
      for (const d of yun.getDaYun(11))
        for (const x of d.getXiaoYun()) {
          const item = must(baziFlow(p.chart, [`${x.getYear()}-07-01T12:00:00+08:00`]).items[0]);
          expect(item.xiao_yun?.ganzhi, `${gender} ${x.getYear()}`).toBe(x.getGanZhi());
          expect(item.xiao_yun?.age).toBe(x.getAge());
          n++;
        }
      expect(n).toBeGreaterThan(90);
    }
  });

  it('counts from the 时柱 the chart shows, forward or backward with the 大运, in any birth zone', () => {
    const stem = '甲乙丙丁戊己庚辛壬癸';
    const jiaZi = (i: number) => `${stem[((i % 60) + 60) % 10]}${BRANCH[((i % 60) + 60) % 12]}`;
    const indexOf = (gz: string) =>
      Array.from({ length: 60 }, (_, i) => i).find((i) => jiaZi(i) === gz) ?? -1;
    for (const k of [0, 2, 3, 6]) {
      const p = must(PEOPLE[k]);
      const first = must(baziFlow(p.chart, ['2000-07-01T00:00:00Z'], p.opts).items[0]);
      const hour = must(baziFlow(p.chart, [first.at], p.opts).pillars.hour).ganzhi;
      const forward = baziFlow(p.chart, [first.at], p.opts).da_yun.forward;
      const birthYear = Number(must(p.chart.birth).datetime.slice(0, 4));
      for (const age of [1, 2, 9, 10, 31, 60, 99]) {
        const item = must(
          baziFlow(p.chart, [`${birthYear + age - 1}-07-01T12:00:00Z`], p.opts).items[0],
        );
        expect(item.xiao_yun?.age, `${p.name} ${age}`).toBe(age);
        expect(item.xiao_yun?.ganzhi, `${p.name} ${age}`).toBe(
          jiaZi(indexOf(hour) + (forward ? age : -age)),
        );
      }
    }
  });

  it('is withheld without a birth time, and before the birth year', () => {
    const none = person(
      'xy-none',
      '2000-01-01T12:00:00+08:00',
      SH,
      'male',
      {},
      { time_known: 'date_only' },
    );
    expect(baziFlow(none.chart, ['2024-06-15T12:00:00+08:00']).items[0]?.xiao_yun).toBeNull();
    const p = must(PEOPLE[0]);
    expect(baziFlow(p.chart, ['1990-06-15T12:00:00+08:00']).items[0]?.xiao_yun).toBeNull();
    expect(baziFlow(p.chart, ['2000-06-15T12:00:00+08:00']).items[0]?.xiao_yun?.age).toBe(1);
  });
});

describe('missing birth data is typed, never guessed', () => {
  const base = must(PEOPLE[0]);
  const ats = ['2024-06-15T12:00:00+08:00'];
  it('names the missing piece with the codes baziFacts uses', () => {
    expect(codeOf(() => baziFlow({ tz: SH, birth: null, gender: 'male' }, ats))).toBe(
      'BIRTH_REQUIRED',
    );
    expect(codeOf(() => baziFlow({ ...base.chart, gender: null }, ats))).toBe('GENDER_REQUIRED');
    expect(codeOf(() => baziFlow({ ...base.chart, gender: 'other' }, ats))).toBe(
      'GENDER_UNSUPPORTED',
    );
    const other = baziFlow({ ...base.chart, gender: 'other' }, ats, { gender_other_as: 'male' });
    expect(other.da_yun).toEqual(baziFlow(base.chart, ats).da_yun);
    expect(codeOf(() => baziFlow(base.chart, ats, { bazi_true_solar_time: true }))).toBe(
      'LONGITUDE_REQUIRED',
    );
    expect(
      codeOf(() =>
        baziFlow(base.chart, ats, { chart_data: pack.data, chart_pack: pack.ref, school: 'nope' }),
      ),
    ).toBe('SCHOOL_UNKNOWN');
    expect(
      codeOf(() => baziFlow(base.chart, ats, { chart_data: { 'ten-gods': 1 } as never })),
    ).not.toBe('no error');
  });

  it('a date-only birth still needs a gender and a longitude for 真太阳时', () => {
    const none = person(
      'none',
      '2000-01-02T00:00:00+08:00',
      SH,
      'male',
      {},
      { time_known: 'date_only' },
    );
    expect(codeOf(() => baziFlow({ ...none.chart, gender: null }, ats))).toBe('GENDER_REQUIRED');
    expect(codeOf(() => baziFlow({ ...none.chart, birth: null }, ats))).toBe('BIRTH_REQUIRED');
    expect(codeOf(() => baziFlow(none.chart, ats, { bazi_true_solar_time: true }))).toBe(
      'LONGITUDE_REQUIRED',
    );
  });

  it('an approximate time is computed and flagged, as baziFacts does', () => {
    const p = person(
      'approx',
      '2000-01-01T12:00:00+08:00',
      SH,
      'male',
      {},
      { time_known: 'approximate' },
    );
    const f = baziFlow(p.chart, ats);
    expect(f.birth).toMatchObject({ time_known: 'approximate', approximate_time: true });
    expect(f.pillars.hour).not.toBeNull();
    expect(f.da_yun.approximate).toBe(true);
    expect(baziFlow(base.chart, ats).da_yun.approximate).toBe(false);
  });

  for (const known of ['date_only', 'unknown'] as const)
    it(`${known}: no hour pillar, a flagged 起运, the pillars that depend on the time listed`, () => {
      const plainDay = person(
        'none',
        '2000-01-02T00:00:00+08:00',
        SH,
        'male',
        {},
        { time_known: known },
      );
      const f = baziFlow(plainDay.chart, ats);
      expect(f.birth).toMatchObject({
        time_known: 'none',
        approximate_time: true,
        time_assumed: '12:00:00',
      });
      expect(f.birth.pillars_vary_within_date).toEqual([]);
      expect(f.pillars.hour).toBeNull();
      expect(f.da_yun.approximate).toBe(true);
      expect(f.pillars.year).toEqual(
        baziFacts({
          occurred_at: ats[0] as string,
          tz: SH,
          birth: { datetime: '2000-01-02T12:00:00+08:00', tz: SH, time_known: 'approximate' },
          gender: 'male',
        }).pillars.year,
      );
      // 立春 2024 falls on 4 February: the year and the month depend on the time of day
      const jie = person(
        'jie',
        '2024-02-04T00:00:00+08:00',
        SH,
        'female',
        {},
        { time_known: known },
      );
      expect(baziFlow(jie.chart, ats).birth.pillars_vary_within_date).toEqual(['year', 'month']);
      // 23:00-23:59 may take the next day's pillar
      expect(
        baziFlow(jie.chart, ats, { late_zi_next_day: true }).birth.pillars_vary_within_date,
      ).toEqual(['year', 'month', 'day']);
      // the layers still work: they do not need the birth time
      expect(f.items[0]?.liu_shi.ganzhi).toBeTruthy();
    });
});

describe('hostile input is a typed error', () => {
  const p = must(PEOPLE[0]);
  it('65 instants', () => {
    const many = Array.from({ length: 65 }, (_, i) => at(Date.UTC(2024, 0, 1) + i * 3_600_000, SH));
    expect(codeOf(() => baziFlow(p.chart, many))).toBe('OPTION_INVALID');
    expect(baziFlow(p.chart, many.slice(0, 64)).items).toHaveLength(64);
    expect(baziFlow(p.chart, []).items).toEqual([]);
  });
  it('non-finite, malformed and non-string instants', () => {
    for (const bad of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      null,
      undefined,
      {},
      1_700_000_000_000,
      'NaN',
      'Infinity',
      '',
      'now',
      '2024-13-45T00:00:00Z',
      '2024-06-15T12:00:00',
      '2024-02-30T12:00:00Z',
      '2024-06-15 12:00:00Z',
    ])
      expect(
        codeOf(() => baziFlow(p.chart, [bad as unknown as string])),
        String(bad),
      ).toBe('OPTION_INVALID');
    expect(codeOf(() => baziFlow(p.chart, 'x' as unknown as string[]))).toBe('OPTION_INVALID');
    expect(codeOf(() => baziFlow(p.chart, ['2024-06-15T12:00:00+08:00', 'nope']))).toBe(
      'OPTION_INVALID',
    );
  });
  it('dates the library cannot read', () => {
    for (const t of [
      '0000-06-01T00:00:00Z',
      '0001-01-01T00:00:00Z',
      '9999-12-31T23:59:59Z',
      '1582-10-10T00:00:00Z',
    ])
      expect(
        codeOf(() => baziFlow(p.chart, [t])),
        t,
      ).toBe('DATE_OUT_OF_RANGE');
  });
  it('never throws anything that is not a ChartError', () => {
    for (const t of [
      '0002-01-02T00:00:00Z',
      '0100-01-01T00:00:00Z',
      '1000-01-01T00:00:00Z',
      '1582-10-04T23:59:59Z',
      '1582-10-15T00:00:00Z',
      '2400-02-29T12:00:00Z',
      '9998-12-30T00:00:00Z',
    ]) {
      const r = codeOf(() => baziFlow(p.chart, [t]));
      expect(['no error', 'DATE_OUT_OF_RANGE'], t).toContain(r);
    }
  });
});

describe('a school changes only what it lists', () => {
  const noon = person('noon', '1990-03-15T12:00:00+08:00', SH, 'male');
  const instantsOf = () => {
    // 64 instants: the 23:00 hour of eight days, eight days of the 节 day 2024-06-05, and a sweep of 立春 days
    const out: string[] = [];
    for (let d = 0; d < 8; d++)
      out.push(
        `2024-03-${String(10 + d).padStart(2, '0')}T23:${String(15 + d).padStart(2, '0')}:00+08:00`,
      );
    for (let h = 0; h < 24; h += 3)
      out.push(`2024-06-05T${String(h).padStart(2, '0')}:09:00+08:00`);
    for (let h = 0; h < 24; h += 3)
      out.push(`2024-02-04T${String(h).padStart(2, '0')}:30:00+08:00`);
    for (let y = 1; y <= 40; y++) out.push(`${1990 + y * 2}-08-0${(y % 8) + 1}T10:00:00+08:00`);
    return out.slice(0, 64);
  };
  const flat = (v: unknown, path = ''): Map<string, unknown> => {
    const m = new Map<string, unknown>();
    const walk = (x: unknown, p: string) => {
      if (Array.isArray(x) && x.every((y) => y === null || typeof y !== 'object'))
        m.set(p, JSON.stringify(x));
      else if (x !== null && typeof x === 'object')
        for (const [k, y] of Object.entries(x))
          walk(y, `${p}${Array.isArray(x) ? `[${k}]` : `.${k}`}`);
      else m.set(p, x);
    };
    walk(v, path);
    return m;
  };
  const diff = (a: BaziFlow, b: BaziFlow) => {
    const [fa, fb] = [flat(a), flat(b)];
    const changed: string[] = [];
    const added: string[] = [];
    const removed: string[] = [];
    for (const [k, v] of fb) {
      if (!fa.has(k)) added.push(k);
      else if (fa.get(k) !== v) changed.push(k);
    }
    for (const k of fa.keys()) if (!fb.has(k)) removed.push(k);
    return { changed, added, removed, a: fa, b: fb };
  };
  const base = baziFlow(noon.chart, instantsOf(), packOpts('default'));
  const school = (id: string) => baziFlow(noon.chart, instantsOf(), packOpts(id));
  const only = (paths: string[], re: RegExp) =>
    expect(paths.filter((x) => !re.test(x))).toEqual([]);
  const headOnly = /^\.(chart_data\.|options\.)/;

  it('the instants hit what the schools change', () => {
    expect(base.items).toHaveLength(64);
    expect(base.items.some((i) => i.at.includes('T23:'))).toBe(true);
  });

  it('classic-names renames 七杀 and 偏印 and nothing else', () => {
    const d = diff(base, school('classic-names'));
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
    only(d.changed, new RegExp(`${headOnly.source}|\\.(ten_god_stem|ten_gods_hidden)$`));
    const tens = d.changed.filter((k) => /ten_god/.test(k) && !k.startsWith('.chart_data'));
    expect(tens.length).toBeGreaterThan(20);
    for (const k of tens) {
      // each changed value is the old one with 七杀 -> 偏官 and 偏印 -> 枭神, and no other name moved
      const [was, now] = [d.a.get(k), d.b.get(k)].map((v) =>
        ([] as string[]).concat(JSON.parse(/^\[/.test(String(v)) ? String(v) : JSON.stringify(v))),
      );
      expect(now, k).toEqual(was?.map((g) => RENAME[g] ?? g));
    }
  });

  it('with-nayin adds 纳音 and 十二长生 and changes nothing that was there', () => {
    const d = diff(base, school('with-nayin'));
    expect(d.removed).toEqual([]);
    only(d.changed, headOnly);
    only(d.added, /^\.options\.show_|\.(nayin|twelve_stage)$/);
    expect(d.added.filter((k) => k.endsWith('.nayin')).length).toBeGreaterThan(200);
    expect(d.added.filter((k) => k.endsWith('.twelve_stage')).length).toBeGreaterThan(200);
  });

  it('late-zi-next-day changes the 流日 inside 23:00-23:59 and the option, nothing else', () => {
    const d = diff(base, school('late-zi-next-day'));
    expect(d.added.filter((k) => !k.startsWith('.options.'))).toEqual([]);
    only(d.changed, new RegExp(`${headOnly.source}|^\\.items\\[\\d+\\]\\.liu_ri\\.`));
    // the span edges move for every instant (the day is 23:00-23:00), the pillar only inside the 23:00 hour
    const idxOf = (k: string) => Number(k.match(/items\[(\d+)\]/)?.[1]);
    const spans = new Set(d.changed.filter((k) => /liu_ri\.(from|to)$/.test(k)).map(idxOf));
    expect(spans.size).toBe(64);
    const pillars = new Set(d.changed.filter((k) => /liu_ri\.ganzhi$/.test(k)).map(idxOf));
    expect(pillars.size).toBe(8);
    for (const i of pillars) expect(base.items[i]?.at, String(i)).toMatch(/T23:/);
  });

  it('day-boundary moves the year and month edges to 0:00 of the 节 day and changes no other layer', () => {
    const d = diff(base, school('day-boundary'));
    expect(d.removed).toEqual([]);
    only(d.changed, new RegExp(`${headOnly.source}|\\.(liu_nian|liu_yue|da_yun|xiao_yun)\\.`));
    expect(d.changed.some((k) => /liu_yue\.(from|to)$/.test(k))).toBe(true);
    // the 日柱 and 时柱 do not move
    expect(d.changed.some((k) => /liu_(ri|shi)\./.test(k))).toBe(false);
    const dayBoundary = school('day-boundary');
    const jieDay = must(dayBoundary.items.find((i) => i.at.startsWith('2024-06-05T00:09')));
    expect(jieDay.liu_yue.ganzhi).toBe('庚午');
    expect(base.items.find((i) => i.at.startsWith('2024-06-05T00:09'))?.liu_yue.ganzhi).toBe(
      '己巳',
    );
  });

  it('precise-yun changes the 起运 and what depends on it, not the pillars of the layers', () => {
    const d = diff(base, school('precise-yun'));
    expect(d.removed).toEqual([]);
    only(d.changed, new RegExp(`${headOnly.source}|^\\.da_yun\\.|\\.da_yun(\\.|_index$)`));
    expect(d.changed.some((k) => k.startsWith('.da_yun.start'))).toBe(true);
    expect(d.changed.some((k) => /liu_(yue|ri|shi)\./.test(k))).toBe(false);
    expect(d.changed.some((k) => /liu_nian\.ganzhi$/.test(k))).toBe(false);
  });
});

describe('determinism and purity', () => {
  it('the same input gives the same bytes, in any order, cold or warm', () => {
    const p = must(PEOPLE[2]);
    const ats = instants(3, 64).map((m) => at(m, KL));
    const a = JSON.stringify(baziFlow(p.chart, ats, p.opts));
    baziFlow(must(PEOPLE[0]).chart, ['2000-01-01T00:00:00Z']);
    expect(JSON.stringify(baziFlow(p.chart, ats, p.opts))).toBe(a);
    // the order of the instants changes the order of the items and nothing else
    const rev = baziFlow(p.chart, [...ats].reverse(), p.opts);
    expect(JSON.stringify([...rev.items].reverse())).toBe(
      JSON.stringify(baziFlow(p.chart, ats, p.opts).items),
    );
    // one instant alone equals the same instant among others
    const solo = baziFlow(p.chart, [must(ats[40])], p.opts).items[0];
    expect(JSON.stringify(solo)).toBe(JSON.stringify(baziFlow(p.chart, ats, p.opts).items[40]));
  });
  it('is plain JSON (no undefined, NaN or Date) and ignores as_of', () => {
    const p = must(PEOPLE[3]);
    const f = baziFlow(p.chart, ['2024-06-15T12:00:00Z', '1950-01-01T00:00:00Z'], p.opts);
    expect(JSON.parse(JSON.stringify(f))).toEqual(f);
    expect(
      JSON.stringify(
        baziFlow(p.chart, ['2024-06-15T12:00:00Z'], { ...p.opts, as_of: '1900-01-01T00:00:00Z' })
          .items,
      ),
    ).toBe(JSON.stringify(baziFlow(p.chart, ['2024-06-15T12:00:00Z'], p.opts).items));
  });
  it('does not change its input', () => {
    const p = must(PEOPLE[6]);
    const before = JSON.stringify([p.chart, p.opts]);
    baziFlow(p.chart, ['2024-06-15T12:00:00Z'], p.opts);
    expect(JSON.stringify([p.chart, p.opts])).toBe(before);
  });
  it('stays inside a time budget for 64 instants (a route would wait for this)', () => {
    const p = must(PEOPLE[2]);
    const ats = instants(5, 64).map((m) => at(m, KL));
    const t0 = performance.now();
    baziFlow(p.chart, ats, p.opts);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
