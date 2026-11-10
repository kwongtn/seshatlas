// The 紫微 flow provider (M8.5 L3a, ADR-0091): differential against `ziweiFacts` and iztro, spans one second either side of every
// edge, the axes against iztro's own lists, schools, hostile input, determinism. Instants are an arithmetic sequence, never random.
import { LunarYear } from 'lunar-typescript';
import { describe, expect, it, vi } from 'vitest';
import { buildZiweiScene, ZIWEI_PERIODS, ZIWEI_STRINGS_EN } from '../chartviz/ziwei.js';
import type { EntityBirth } from '../domain/entity.js';
import { epochMs, toOffsetTimestamp, zonedTimestamp } from '../time.js';
import { ChartError } from './chart.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import type { ProviderOptions } from './types.js';
import { timeIndexOf, type ZiweiPayload, ziweiFacts } from './ziwei.js';
import {
  type FlowLayerName,
  MAX_ZIWEI_FLOW_INSTANTS,
  type ZiweiFlow,
  type ZiweiFlowChart,
  type ZiweiFlowItem,
  type ZiweiFlowLayer,
  type ZiweiFlowOptions,
  ziweiAxis,
  ziweiFlow,
} from './ziwei-flow.js';

// 1,000 comparisons with ziweiFacts and the iztro oracles are slow on a busy machine (every agent shares one).
vi.setConfig({ testTimeout: 300_000 });

const pack = await loadChartPack(BUILTIN('ziwei-default'));
const school = (id: string): ProviderOptions => ({
  chart_data: pack.data,
  chart_pack: pack.ref,
  school: id,
});

const SH = 'Asia/Shanghai';
const KL = 'Asia/Kuala_Lumpur';
const NY = 'America/New_York';
const LAYERS = ['decadal', 'age', 'yearly', 'monthly', 'daily', 'hourly'] as const;
const DAYS = 86_400_000;

const birth = (
  datetime: string,
  tz = SH,
  extra: Partial<EntityBirth> = {},
): NonNullable<ZiweiFlowChart['birth']> => ({
  datetime: zonedTimestamp(datetime, tz),
  tz,
  time_known: 'exact',
  ...extra,
});
const chartOf = (
  b: ZiweiFlowChart['birth'],
  gender: ZiweiFlowChart['gender'] = 'female',
  tz = SH,
): ZiweiFlowChart => ({ tz, birth: b, gender });

const must = <T>(x: T | undefined | null): T => {
  if (x === undefined || x === null) throw new Error('missing');
  return x;
};
const codeOf = async (fn: () => unknown) => {
  try {
    await fn();
  } catch (e) {
    return e instanceof ChartError ? e.code : `not a ChartError: ${String(e)}`;
  }
  return 'no error';
};
const real = (l: ZiweiFlowItem[FlowLayerName]): ZiweiFlowLayer => {
  if (l.index === null) throw new Error('expected a layer that exists');
  return l as ZiweiFlowLayer;
};

/** A flow of any number of instants, in calls of at most 64. */
async function flowOf(
  chart: ZiweiFlowChart,
  at: string[],
  opts: ZiweiFlowOptions,
): Promise<ZiweiFlow> {
  const parts: ZiweiFlow[] = [];
  for (let i = 0; i < at.length; i += MAX_ZIWEI_FLOW_INSTANTS)
    parts.push(await ziweiFlow(chart, at.slice(i, i + MAX_ZIWEI_FLOW_INSTANTS), opts));
  const first = must(parts[0]);
  return { ...first, items: parts.flatMap((f) => f.items) };
}

/** `ziweiFacts` for the same person with the periods read at `at` on `readTz`: the reference of the differential. */
const facts = (chart: ZiweiFlowChart, at: string, opts: ZiweiFlowOptions, readTz: string) => {
  const { as_of_tz: _z, ...rest } = opts;
  return ziweiFacts(
    { occurred_at: at, tz: readTz, birth: chart.birth, gender: chart.gender },
    { ...rest, as_of: at },
  );
};

/** What identifies a layer in iztro's output; a layer that does not exist is `out`. */
const signature = (l: ZiweiPayload['horoscope'][FlowLayerName]) =>
  l.index === -1
    ? 'out'
    : JSON.stringify([l.index, l.name, l.heavenlyStem, l.earthlyBranch, l.nominalAge ?? null]);

function expectItemEquals(item: ZiweiFlowItem, p: ZiweiPayload, label: string) {
  const h = p.horoscope;
  expect(item.lunarDate, label).toBe(h.lunarDate);
  expect(item.solarDate, label).toBe(h.solarDate);
  for (const name of LAYERS) {
    const f = h[name];
    const l = item[name];
    if (f.index === -1) {
      expect(l.index, `${label} ${name} outside`).toBeNull();
      continue;
    }
    const x = real(l);
    expect(
      {
        index: x.index,
        name: x.name,
        heavenlyStem: x.heavenlyStem,
        earthlyBranch: x.earthlyBranch,
        palaceNames: x.palaceNames,
        palaceKeys: x.palaceKeys,
        mutagen: x.mutagen,
        stars: x.stars,
        nominalAge: (x as { nominalAge?: number }).nominalAge,
      },
      `${label} ${name}`,
    ).toEqual({
      index: f.index,
      name: f.name,
      heavenlyStem: f.heavenlyStem,
      earthlyBranch: f.earthlyBranch,
      palaceNames: f.palaceNames,
      palaceKeys: f.palaceKeys,
      mutagen: f.mutagen,
      stars: f.stars,
      nominalAge: f.nominalAge,
    });
  }
}

type Person = {
  name: string;
  chart: ZiweiFlowChart;
  opts: ZiweiFlowOptions;
  readTz: string;
};
const person = (
  name: string,
  chart: ZiweiFlowChart,
  opts: ZiweiFlowOptions = {},
  readTz?: string,
): Person => ({ name, chart, opts, readTz: readTz ?? opts.as_of_tz ?? chart.tz });

const PEOPLE: Person[] = [
  person('A female default', chartOf(birth('1990-05-17T08:30:00'))),
  person('B male, born in the late 子 hour', chartOf(birth('1985-11-30T23:40:00'), 'male')),
  person(
    'C male, 立春 boundary school',
    chartOf(birth('1976-02-05T03:10:00'), 'male'),
    school('lichun-boundary'),
  ),
  person(
    'D female, 真太阳时 at Kuala Lumpur',
    chartOf(
      birth('2001-08-09T14:20:00', KL, { location: { lat: 3.14, lon: 101.69 } }),
      'female',
      KL,
    ),
    { true_solar_time: true },
  ),
  person(
    'E male, 子 hour keeps the day',
    chartOf(birth('1964-12-30T00:45:00'), 'male'),
    school('zi-same-day'),
  ),
  person('F female born in a 闰月', chartOf(birth('2023-04-06T10:00:00'))),
  person('G male, age_divide birthday', chartOf(birth('1980-09-14T21:15:00'), 'male'), {
    age_divide: 'birthday',
  }),
  person('H female, English, Zhongzhou', chartOf(birth('1993-07-03T05:05:00')), {
    ...school('zhongzhou'),
    language: 'en',
  }),
  person(
    'I other gender read as male, New York, read in Kuala Lumpur',
    chartOf(birth('1972-03-18T12:00:00', NY), 'other', NY),
    { gender_other_as: 'male', as_of_tz: KL },
  ),
  person(
    'J female, zh-TW, 流年 at 立春, no fix_leap, read in Los Angeles',
    chartOf(birth('1958-01-20T22:30:00')),
    {
      language: 'zh-TW',
      horoscope_divide: 'exact',
      fix_leap: false,
      as_of_tz: 'America/Los_Angeles',
    },
  ),
];

/** `n` instants of an arithmetic sequence from 40 days before the birth, written in `tz`. About 344 days apart, so the hour of day cycles. */
function sequence(p: Person, n: number, stepS: number): string[] {
  const start = epochMs(must(p.chart.birth).datetime) - 40 * DAYS;
  return Array.from({ length: n }, (_, k) =>
    toOffsetTimestamp(start + k * stepS * 1000 + PEOPLE.indexOf(p) * 17_000_000, p.readTz),
  );
}
const STEP = 29_723_017;

describe('the differential: a flow item equals ziweiFacts at the same instant', () => {
  for (const p of PEOPLE) {
    it(`${p.name}: 100 instants, every layer, and every 25th item's edges one second either side`, async () => {
      const at = sequence(p, 100, STEP);
      const flow = await flowOf(p.chart, at, p.opts);
      expect(flow.items).toHaveLength(100);
      expect(flow.options.as_of_tz).toBe(p.readTz);
      for (const [n, item] of flow.items.entries()) {
        expect(item.at).toBe(at[n]);
        expectItemEquals(
          item,
          await facts(p.chart, item.at, p.opts, p.readTz),
          `${p.name} ${item.at}`,
        );
      }
      // Edges: the layer holds from `from` up to the second before `to`, and is a different one a second outside.
      const second = (iso: string, d: number) =>
        toOffsetTimestamp(epochMs(iso) + d * 1000, p.readTz);
      for (const item of flow.items.filter((_, n) => n % 25 === 7)) {
        const here = await facts(p.chart, item.at, p.opts, p.readTz);
        for (const name of LAYERS) {
          const l = item[name];
          const sig = signature(here.horoscope[name]);
          const at = async (iso: string) =>
            signature((await facts(p.chart, iso, p.opts, p.readTz)).horoscope[name]);
          const label = `${p.name} ${item.at} ${name}`;
          if (l.from) {
            expect(await at(l.from), `${label} from`).toBe(sig);
            expect(await at(second(l.from, -1)), `${label} before from`).not.toBe(sig);
          }
          if (l.to) {
            expect(await at(second(l.to, -1)), `${label} before to`).toBe(sig);
            expect(await at(l.to), `${label} to`).not.toBe(sig);
          }
        }
      }
    });
  }
});

describe('the item at an instant, field by field', () => {
  it('has the shape L1 and L6 read', async () => {
    const p = must(PEOPLE[0]);
    const flow = await ziweiFlow(p.chart, ['2024-03-05T23:30:00+08:00'], p.opts);
    const item = must(flow.items[0]);
    expect(Object.keys(flow).sort()).toEqual(
      [
        'birth',
        'gender_used',
        'items',
        'library',
        'mutagen_table',
        'natal',
        'options',
        'slice_tables',
      ].sort(),
    );
    expect(Object.keys(item).sort()).toEqual(
      [
        'age',
        'at',
        'clock',
        'daily',
        'decadal',
        'hourly',
        'lunarDate',
        'monthly',
        'solarDate',
        'yearly',
      ].sort(),
    );
    const y = real(item.yearly);
    expect(Object.keys(y).sort()).toEqual(
      [
        'branch_key',
        'earthlyBranch',
        'fly',
        'from',
        'heavenlyStem',
        'index',
        'mutagen',
        'name',
        'palaceKeys',
        'palaceNames',
        'stars',
        'stem_key',
        'to',
      ].sort(),
    );
    expect(item.clock).toBe('2024-03-05T23:30:00');
    const a = real(item.age) as ZiweiFlowLayer & { nominalAge: number };
    expect(a.nominalAge).toBe(35);
    expect(a.stars).toBeUndefined(); // iztro gives no 流耀 for the 小限
    expect(real(item.hourly).stars).toHaveLength(12);
    // typed flowing stars: iztro's own fields, no `unknown`
    const star = must(real(item.hourly).stars?.flat()[0]);
    expect(Object.keys(star).sort()).toEqual(['name', 'scope', 'type']);
    expect(star.scope).toBe('hourly');
    expect(flow.slice_tables.roles).toHaveLength(12);
    expect(flow.slice_tables.roles[0]).toBe('命宫');
    expect(flow.slice_tables.natal_ming).toBe(
      (
        await ziweiFacts({
          occurred_at: must(p.chart.birth).datetime,
          tz: SH,
          birth: p.chart.birth,
          gender: 'female',
        })
      ).astrolabe.palaces.findIndex((x) => x.name === '命宫'),
    );
  });
});

describe('四化 and 飞化 against iztro, layer indexes for all twelve palaces', () => {
  it('carries the 四化 of every one of the ten stems, as iztro and the pack table give them, and lands them in the palaces that hold the stars', async () => {
    const p = must(PEOPLE[0]);
    const at = Array.from({ length: 10 }, (_, k) => `${2020 + k}-07-01T10:00:00+08:00`);
    for (const opts of [p.opts, school('default')]) {
      const flow = await ziweiFlow(p.chart, at, opts);
      const natal = await ziweiFacts(
        { occurred_at: at[0] as string, tz: SH, birth: p.chart.birth, gender: 'female' },
        opts,
      );
      const seen = new Set<string>();
      for (const item of flow.items) {
        const y = real(item.yearly);
        seen.add(y.stem_key);
        const { util } = await import('iztro');
        expect(y.mutagen, `${y.stem_key}`).toEqual(
          util.getMutagensByHeavenlyStem(y.stem_key as never),
        );
        expect(y.mutagen).toEqual(must(flow.mutagen_table.stems[y.stem_key]));
        // 飞化: each star lands in the palace that holds it (found here from the payload, not by the helper)
        const fly = must(y.fly);
        expect(fly.stem).toBe(y.stem_key);
        fly.fly.forEach((f, n) => {
          const holder = natal.astrolabe.palaces.findIndex((pal) =>
            [...pal.majorStars, ...pal.minorStars, ...pal.adjectiveStars].some(
              (s) => s.key === f.star,
            ),
          );
          expect(f.kind).toEqual(['lu', 'quan', 'ke', 'ji'][n]);
          expect(f.star).toBe(must(flow.mutagen_table.stems[y.stem_key])[n]);
          expect(f.palace, `${f.star}`).toBe(holder === -1 ? null : holder);
          expect(f.self).toBe(holder === y.index);
        });
      }
      expect(seen.size).toBe(10);
    }
  });

  it('the 四化 table of a pack is the one the layers use', async () => {
    const p = must(PEOPLE[0]);
    const alt = {
      ...pack.data,
    } as Record<string, unknown>;
    const flow = await ziweiFlow(p.chart, ['2024-06-15T10:00:00+08:00'], {
      ...p.opts,
      chart_data: alt,
      chart_pack: pack.ref,
      school: 'default',
    });
    const natal = await ziweiFacts(
      { occurred_at: '2024-06-15T10:00:00+08:00', tz: SH, birth: p.chart.birth, gender: 'female' },
      { chart_data: alt, chart_pack: pack.ref, school: 'default' },
    );
    expect(flow.mutagen_table).toEqual(natal.mutagen_table);
    expect(real(must(flow.items[0]).monthly).mutagen).toEqual(natal.horoscope.monthly.mutagen);
  });

  it('follows a pack whose 四化 table differs: the layers, the head and the 飞化 use the pack table, as ziweiFacts does', async () => {
    const p = must(PEOPLE[0]);
    const edited = structuredClone(pack.data) as Record<
      string,
      { tables: Record<string, { stems: Record<string, string[]> }> }
    >;
    const file = Object.keys(edited).find((f) => f.endsWith('transformations.yaml')) ?? '';
    const table = Object.values(edited[file]?.tables ?? {})[0];
    (table as { stems: Record<string, string[]> }).stems.甲 = ['破军', '廉贞', '武曲', '太阳'];
    const opts = { chart_data: edited, chart_pack: pack.ref };
    const at = ['2024-06-15T10:00:00+08:00', '2025-06-15T10:00:00+08:00'];
    const flow = await ziweiFlow(p.chart, at, opts);
    const jia = real(must(flow.items[0]).yearly); // 甲辰 year
    expect(jia.stem_key).toBe('甲');
    expect(jia.mutagen).toEqual(['破军', '廉贞', '武曲', '太阳']);
    expect(must(jia.fly).fly.map((f) => f.star)).toEqual(['破军', '廉贞', '武曲', '太阳']);
    expect(flow.mutagen_table.stems.甲).toEqual(['破军', '廉贞', '武曲', '太阳']);
    expect(flow.slice_tables.mutagen.甲).toEqual(['破军', '廉贞', '武曲', '太阳']);
    for (const item of flow.items)
      expectItemEquals(item, await facts(p.chart, item.at, opts, SH), item.at);
    // the default table gives the other order, so the pack really was read
    const plain = await ziweiFlow(p.chart, at, {});
    expect(real(must(plain.items[0]).yearly).mutagen).toEqual(['廉贞', '破军', '武曲', '太阳']);
  });

  it('puts every layer on a palace, the role 命宫 on its own index, and steps by one palace per unit, for all twelve palaces', async () => {
    const p = must(PEOPLE[0]);
    // 12 consecutive 时辰 on one day, 12 consecutive days, 12 consecutive lunar months of 2024
    const day = Array.from(
      { length: 12 },
      (_, k) => `2024-03-06T${k === 0 ? '00:30' : `${String(2 * k).padStart(2, '0')}:00`}:00+08:00`,
    );
    const flow = await ziweiFlow(p.chart, day, p.opts);
    const hours = flow.items.map((i) => real(i.hourly));
    expect(new Set(hours.map((l) => l.index)).size).toBe(12);
    hours.forEach((l, k) => {
      expect(l.palaceNames[l.index]).toBe('命宫');
      expect(l.palaceKeys[l.index]).toBe('命宫');
      expect(l.palaceKeys.join()).not.toContain('undefined');
      if (k > 0) expect(l.index).toBe((must(hours[k - 1]).index + 1) % 12);
    });
    // the same twelve roles rotate: palaceKeys[i] is the role (i - index) positions from 命宫
    const roles = flow.slice_tables.roles;
    for (const l of hours)
      for (let i = 0; i < 12; i++) expect(l.palaceNames[i]).toBe(roles[(i - l.index + 12) % 12]);
    const days = Array.from(
      { length: 12 },
      (_, k) => `2024-03-${String(10 + k).padStart(2, '0')}T12:00:00+08:00`,
    );
    const dFlow = await ziweiFlow(p.chart, days, p.opts);
    const dIdx = dFlow.items.map((i) => real(i.daily).index);
    expect(new Set(dIdx).size).toBe(12);
    dIdx.forEach((x, k) => {
      if (k > 0) expect(x).toBe((must(dIdx[k - 1]) + 1) % 12);
    });
    const months = (await ziweiAxis(p.chart, { layer: 'monthly', year: 2024 }, p.opts)).units;
    const mFlow = await ziweiFlow(
      p.chart,
      months.map((u) => u.from),
      p.opts,
    );
    const mIdx = mFlow.items.map((i) => real(i.monthly).index);
    expect(mIdx).toHaveLength(12);
    expect(new Set(mIdx).size).toBe(12);
    mIdx.forEach((x, k) => {
      if (k > 0) expect(x).toBe((must(mIdx[k - 1]) + 1) % 12);
    });
  });
});

describe('the axes against iztro lists, tiling with no gap or overlap', () => {
  const tiles = (units: { from: string; to: string }[]) => {
    units.forEach((u, k) => {
      expect(epochMs(u.to), `unit ${k} is not empty`).toBeGreaterThan(epochMs(u.from));
      if (k > 0)
        expect(u.from, `unit ${k} starts where the one before ends`).toBe(must(units[k - 1]).to);
    });
  };
  it('2023 has a 闰二月: 14 monthly units with fix_leap and 13 without, as iztro lists them, tiling the lunar year', async () => {
    const p = must(PEOPLE[0]);
    const { astro } = await import('iztro');
    const ref = astro.withOptions({
      type: 'solar',
      dateStr: '1990-5-17',
      timeIndex: 4,
      gender: '女',
      fixLeap: true,
      language: 'zh-CN',
    });
    for (const fix of [true, false]) {
      const axis = await ziweiAxis(p.chart, { layer: 'monthly', year: 2023 }, { fix_leap: fix });
      if (axis.layer !== 'monthly') throw new Error('layer');
      const listed = ref.monthlyList(2023, fix);
      expect(axis.units).toHaveLength(fix ? 14 : 13);
      expect(axis.units.map((u) => [u.month, u.is_leap, u.part, u.day_range])).toEqual(
        listed.map((m) => [m.month, m.isLeapMonth, m.part, m.dayRange]),
      );
      tiles(axis.units);
      expect(axis.units[0]?.from).toBe('2023-01-21T23:00:00+08:00'); // 正月初一 is 2023-01-22; the 子 hour convention starts the day at 23:00
      expect(axis.units.at(-1)?.to).toBe('2024-02-09T23:00:00+08:00'); // 正月初一 of 2024 is 2024-02-10
      // the unit that starts on 闰二月十六 starts at 2023-04-05T23:00 (the 16th is 2023-04-06)
      expect(axis.units.find((u) => u.part === 'second')?.from).toBe(
        fix ? '2023-04-05T23:00:00+08:00' : undefined,
      );
      // the index of the unit equals iztro's `monthlyList` index
      expect(axis.units.map((u) => u.index)).toEqual(listed.map((m) => m.index));
    }
  });

  it('every leap year in a century: 12 months plus the 闰月 (two halves with fix_leap), spans tiling, first and last unit at 正月初一', async () => {
    const p = must(PEOPLE[0]);
    const leaps = Array.from({ length: 80 }, (_, i) => 1950 + i).filter(
      (y) => LunarYear.fromYear(y).getLeapMonth() > 0,
    );
    expect(leaps.length).toBeGreaterThan(20);
    for (const y of [leaps[0], leaps[7], leaps[15], leaps[23]].filter(Boolean) as number[]) {
      for (const fix of [true, false]) {
        const axis = await ziweiAxis(p.chart, { layer: 'monthly', year: y }, { fix_leap: fix });
        expect(axis.units).toHaveLength(fix ? 14 : 13);
        tiles(axis.units);
        const dayCount = (axis.units as { day_range: [number, number] }[]).map(
          (u) => u.day_range[1] - u.day_range[0] + 1,
        );
        const total = LunarYear.fromYear(y)
          .getMonthsInYear()
          .reduce((n, m) => n + m.getDayCount(), 0);
        expect(dayCount.reduce((a, b) => a + b, 0)).toBe(total);
        // the days between first.from and last.to are the days of the lunar year, one 23:00 to 23:00 stretch each
        const days =
          (epochMs(must(axis.units.at(-1)).to) - epochMs(must(axis.units[0]).from)) / DAYS;
        expect(days).toBe(total);
      }
    }
  });

  it('the 大限 list: 童限 years, then twelve 大限 as iztro lists them, tiling the ages; 小限 and 流年 of each', async () => {
    const p = must(PEOPLE[0]);
    const { astro } = await import('iztro');
    const ref = astro.withOptions({
      type: 'solar',
      dateStr: '1990-5-17',
      timeIndex: 4,
      gender: '女',
      fixLeap: true,
      language: 'zh-CN',
    });
    const axis = await ziweiAxis(p.chart, { layer: 'decadal' }, p.opts);
    if (axis.layer !== 'decadal') throw new Error('layer');
    const dec = ref.decadalList();
    const kids = axis.units.filter((u) => u.kind === 'childhood');
    const big = axis.units.filter((u) => u.kind === 'decadal');
    expect(big).toHaveLength(12);
    expect(kids.length).toBe(must(dec[0]).ageRange[0] - 1);
    expect(big.map((u) => [u.index, u.age_range, u.year_range])).toEqual(
      dec.map((d) => [d.index, d.ageRange, d.yearRange]),
    );
    tiles(axis.units);
    // ten 大限 from the first tile the ages 6..105 with no gap
    big.slice(0, 10).forEach((u, k) => {
      expect(u.age_range[1] - u.age_range[0]).toBe(9);
      if (k > 0) expect(u.age_range[0]).toBe(must(big[k - 1]).age_range[1] + 1);
    });
    // each 大限's span runs from the 正月初一 that opens its first year to the one that opens the year after its last
    const first = must(big[0]);
    expect(first.from).toBe('1995-01-30T23:00:00+08:00'); // 正月初一 of 1995 is 1995-01-31
    expect(first.to).toBe(must(big[1]).from);
    for (const [i, u] of big.slice(0, 3).entries()) {
      const yearly = await ziweiAxis(
        p.chart,
        { layer: 'yearly', decadal: kids.length + i },
        p.opts,
      );
      if (yearly.layer !== 'yearly') throw new Error('layer');
      const list = ref.yearlyList(i);
      expect(yearly.units.map((y) => [y.age, y.year, y.index])).toEqual(
        list.map((y) => [y.age, y.year, y.index]),
      );
      tiles(yearly.units);
      expect(must(yearly.units[0]).from).toBe(u.from);
      expect(must(yearly.units.at(-1)).to).toBe(u.to);
      const age = await ziweiAxis(p.chart, { layer: 'age', decadal: kids.length + i }, p.opts);
      if (age.layer !== 'age') throw new Error('layer');
      expect(age.units.map((a) => a.age)).toEqual(list.map((y) => y.age));
      tiles(age.units);
      expect(must(age.units[0]).from).toBe(u.from);
      expect(must(age.units.at(-1)).to).toBe(u.to);
    }
  });

  it('a day: 12 时辰 with late_zi_next_day (子 from 23:00 of the evening before), 13 without (early and late 子), tiling', async () => {
    const p = must(PEOPLE[0]);
    const fwd = await ziweiAxis(p.chart, { layer: 'hourly', date: '2024-03-06' }, p.opts);
    expect(fwd.units).toHaveLength(12);
    tiles(fwd.units);
    expect(must(fwd.units[0]).from).toBe('2024-03-05T23:00:00+08:00');
    expect(must(fwd.units[0]).to).toBe('2024-03-06T01:00:00+08:00');
    expect(must(fwd.units.at(-1)).to).toBe('2024-03-06T23:00:00+08:00');
    const cur = await ziweiAxis(
      p.chart,
      { layer: 'hourly', date: '2024-03-06' },
      { late_zi_next_day: false },
    );
    expect(cur.units).toHaveLength(13);
    tiles(cur.units);
    expect(must(cur.units[0]).from).toBe('2024-03-06T00:00:00+08:00');
    expect(must(cur.units.at(-1)).to).toBe('2024-03-07T00:00:00+08:00');
    const [early, late] = [must(cur.units[0]), must(cur.units.at(-1))];
    expect(early.branch).toBe('子');
    expect(late.branch).toBe('子');
    expect([early.late_zi, late.late_zi]).toEqual([false, true]);
    expect([early.index, early.stem_key]).toEqual([late.index, late.stem_key]); // the same palace and stem, as iztro reads them
  });

  it('a lunar month: the days of 2023 闰二月, one unit per day from the first to the last', async () => {
    const p = must(PEOPLE[0]);
    const axis = await ziweiAxis(
      p.chart,
      { layer: 'daily', year: 2023, month: 2, leap: true },
      p.opts,
    );
    if (axis.layer !== 'daily') throw new Error('layer');
    expect(axis.units).toHaveLength(29);
    tiles(axis.units);
    expect(must(axis.units[0]).solar_date).toBe('2023-03-22');
    expect(must(axis.units[0]).from).toBe('2023-03-21T23:00:00+08:00');
  });
});

describe('age_divide birthday and a 闰月 numbered like the birth month (an iztro quirk the spans must survive)', () => {
  it('the early days of 闰二月 2023 read one year younger for someone born on 二月初十; no span holds two ages, and every edge is exact', async () => {
    const chart = chartOf(birth('1990-03-06T08:30:00'));
    const opts: ZiweiFlowOptions = { age_divide: 'birthday' };
    const days = Array.from(
      { length: 400 },
      (_, i) => `${new Date(Date.UTC(2022, 11, 20 + i)).toISOString().slice(0, 10)}T12:00:00+08:00`,
    );
    const items = (await flowOf(chart, days, opts)).items;
    const ages = new Map<string, Set<number>>();
    for (const it of items) {
      const a = it.age as ZiweiFlowLayer & { nominalAge: number };
      const k = `${a.from}|${a.to}`;
      ages.set(k, (ages.get(k) ?? new Set()).add(a.nominalAge));
    }
    expect([...ages.values()].every((v) => v.size === 1)).toBe(true);
    const seq = items.map((it) => (it.age as { nominalAge: number }).nominalAge);
    expect(seq.some((x, n) => n > 0 && x < (seq[n - 1] as number))).toBe(true); // the dip exists in iztro
    expect(ages.size).toBeGreaterThanOrEqual(5); // 33 | 34 | the dip (33) | 34 again | 35
    for (const k of ages.keys()) {
      const [from, to] = k.split('|') as [string, string];
      const sig = async (iso: string) =>
        signature((await facts(chart, iso, opts, SH)).horoscope.age);
      const here = await sig(from);
      expect(await sig(toOffsetTimestamp(epochMs(to) - 1000, SH))).toBe(here);
      expect(await sig(to)).not.toBe(here);
      expect(await sig(toOffsetTimestamp(epochMs(from) - 1000, SH))).not.toBe(here);
    }
  });
});

describe('what iztro does with fix_leap and the pack schools, as found by running it', () => {
  it("iztro's horoscope ignores fix_leap: the 流月 of 闰二月 2023 moves at the 16th with fix_leap false too, so only the axis (monthlyList) differs", async () => {
    const chart = chartOf(birth('1990-05-17T08:30:00'));
    const at = [
      '2023-04-05T12:00:00+08:00',
      '2023-04-06T12:00:00+08:00',
      '2023-04-20T12:00:00+08:00',
    ];
    const a = await ziweiFlow(chart, at, { fix_leap: true });
    const b = await ziweiFlow(chart, at, { fix_leap: false });
    expect(JSON.stringify(b.items)).toBe(JSON.stringify(a.items));
    const [d15, d16, march] = a.items.map((i) => real(i.monthly));
    expect(must(d15).index).not.toBe(must(d16).index); // the 16th moves the 流月 palace (闰二月 second half = 三月)
    expect(must(d16).index).toBe(must(march).index);
    expect(must(d16).from).toBe(must(march).from); // so the item's span runs on into 三月
    const fix = await ziweiAxis(chart, { layer: 'monthly', year: 2023 }, { fix_leap: true });
    const raw = await ziweiAxis(chart, { layer: 'monthly', year: 2023 }, { fix_leap: false });
    expect([fix.units.length, raw.units.length]).toEqual([14, 13]);
  });
  it("the Zhongzhou school lists only 杂曜, 命主 and 十二神: the flow items are the default school's, the head names the school", async () => {
    const chart = chartOf(birth('1990-05-17T08:30:00'));
    const at = sequence(must(PEOPLE[0]), 30, STEP);
    const a = await ziweiFlow(chart, at, school('default'));
    const z = await ziweiFlow(chart, at, school('zhongzhou'));
    expect(JSON.stringify(z.items)).toBe(JSON.stringify(a.items));
    expect(z.options.algorithm).toBe('zhongzhou');
    expect(a.options.algorithm).toBe('default');
  });
  it('the 立春 school moves the 流年 (and what hangs on it) between 立春 and 正月初一, and only the 流月 干支 outside that window, never a palace, the 大限 or the 小限', async () => {
    const chart = chartOf(birth('1990-05-17T08:30:00'));
    const inside = ['2024-02-05T12:00:00+08:00', '2024-02-08T12:00:00+08:00']; // 立春 is 02-04, 正月初一 02-10
    const outside = [
      '2024-03-05T12:00:00+08:00',
      '2024-09-20T12:00:00+08:00',
      '2023-11-02T12:00:00+08:00',
    ];
    const a = await ziweiFlow(chart, [...inside, ...outside], school('default'));
    const c = await ziweiFlow(chart, [...inside, ...outside], school('lichun-boundary'));
    a.items.forEach((x, n) => {
      const y = must(c.items[n]);
      expect(JSON.stringify(y.decadal)).toBe(JSON.stringify(x.decadal));
      expect(JSON.stringify(y.age)).toBe(JSON.stringify(x.age));
      if (n < inside.length) {
        expect(real(y.yearly).heavenlyStem + real(y.yearly).earthlyBranch).toBe('甲辰');
        expect(real(x.yearly).heavenlyStem + real(x.yearly).earthlyBranch).toBe('癸卯');
      } else {
        // outside the window only the 流月 干支 follows the 节 (惊蛰 on 03-05 gives 卯, the lunar month 寅), never its palace
        for (const name of ['yearly', 'monthly', 'daily', 'hourly'] as const) {
          const [u, v] = [real(x[name]), real(y[name])];
          expect(v.index, name).toBe(u.index);
          if (name !== 'monthly')
            expect([v.heavenlyStem, v.earthlyBranch], name).toEqual([
              u.heavenlyStem,
              u.earthlyBranch,
            ]);
        }
      }
    });
  });
});

describe('a school or an option changes only what it lists', () => {
  const at = Array.from(
    { length: 24 },
    (_, k) =>
      `${2016 + k}-0${1 + (k % 9)}-1${k % 9}T${String(1 + (k % 11) * 2).padStart(2, '0')}:20:00+08:00`,
  );
  const flat = (f: ZiweiFlow) => JSON.parse(JSON.stringify(f.items)) as ZiweiFlowItem[];
  it('horoscope_divide exact moves the 流年 and what is derived from it, never the 大限 or the 小限', async () => {
    const p = must(PEOPLE[0]);
    const a = flat(await ziweiFlow(p.chart, at, p.opts));
    const b = flat(await ziweiFlow(p.chart, at, { ...p.opts, horoscope_divide: 'exact' }));
    for (const [n, x] of a.entries()) {
      const y = must(b[n]);
      expect(y.decadal).toEqual(x.decadal);
      expect(y.age).toEqual(x.age);
    }
  });
  it('age_divide birthday changes the 小限 and 大限 age, and nothing of the 流年, 流月, 流日, 流时 values', async () => {
    const p = must(PEOPLE[0]);
    const a = flat(await ziweiFlow(p.chart, at, p.opts));
    const b = flat(await ziweiFlow(p.chart, at, { ...p.opts, age_divide: 'birthday' }));
    for (const [n, x] of a.entries()) {
      const y = must(b[n]);
      for (const name of ['yearly', 'monthly', 'daily', 'hourly'] as const) {
        const [u, v] = [real(x[name]), real(y[name])];
        expect([
          v.index,
          v.heavenlyStem,
          v.earthlyBranch,
          v.palaceNames,
          v.mutagen,
          v.stars,
        ]).toEqual([u.index, u.heavenlyStem, u.earthlyBranch, u.palaceNames, u.mutagen, u.stars]);
      }
    }
    expect(b.some((y, n) => JSON.stringify(y.age) !== JSON.stringify(must(a[n]).age))).toBe(true);
  });
  it('the late-子 convention changes the values only inside the 23:00 hour', async () => {
    const p = must(PEOPLE[0]);
    const hours = Array.from(
      { length: 24 },
      (_, h) => `2024-03-05T${String(h).padStart(2, '0')}:20:00+08:00`,
    );
    const a = await ziweiFlow(p.chart, hours, p.opts);
    const b = await ziweiFlow(p.chart, hours, { ...p.opts, late_zi_next_day: false });
    a.items.forEach((x, h) => {
      const y = must(b.items[h]);
      const [same, differs] = [JSON.stringify(layersOf(x)), JSON.stringify(layersOf(y))];
      if (h === 23) expect(differs).not.toBe(same);
      else expect(differs, `${h}:20`).toBe(same);
    });
  });
});
const layersOf = (i: ZiweiFlowItem) =>
  LAYERS.map((name) => {
    const l = i[name];
    if (l.index === null) return l.phase;
    const { from: _f, to: _t, ...rest } = l as ZiweiFlowLayer & { shichen?: unknown };
    const { shichen: _s, ...values } = rest as typeof rest & { shichen?: unknown };
    return values;
  });

describe('not computable, never guessed; hostile input', () => {
  const ok = chartOf(birth('1990-05-17T08:30:00'));
  const T = '2024-06-15T10:00:00+08:00';
  it('a birth without a 时辰 is the existing typed error, not a guess', async () => {
    for (const time_known of ['date_only', 'unknown'] as const)
      expect(
        await codeOf(() =>
          ziweiFlow(chartOf(birth('1990-05-17T00:00:00', SH, { time_known })), [T]),
        ),
      ).toBe('BIRTH_TIME_UNKNOWN');
    expect(
      await codeOf(() =>
        ziweiAxis(chartOf(birth('1990-05-17T00:00:00', SH, { time_known: 'unknown' })), {
          layer: 'decadal',
        }),
      ),
    ).toBe('BIRTH_TIME_UNKNOWN');
  });
  it('names the missing piece', async () => {
    expect(await codeOf(() => ziweiFlow(chartOf(null), [T]))).toBe('BIRTH_REQUIRED');
    expect(await codeOf(() => ziweiFlow(chartOf(birth('1990-05-17T08:30:00'), null), [T]))).toBe(
      'GENDER_REQUIRED',
    );
    expect(await codeOf(() => ziweiFlow(chartOf(birth('1990-05-17T08:30:00'), 'other'), [T]))).toBe(
      'GENDER_UNSUPPORTED',
    );
    expect(await codeOf(() => ziweiFlow(ok, [T], { true_solar_time: true }))).toBe(
      'LONGITUDE_REQUIRED',
    );
    expect(
      await codeOf(() =>
        ziweiFlow(ok, [T], {
          ...pack,
          chart_data: pack.data,
          chart_pack: pack.ref,
          school: 'nope',
        }),
      ),
    ).toBe('SCHOOL_UNKNOWN');
  });
  it('refuses 65 instants, malformed instants, non-lists and bad zones with OPTION_INVALID', async () => {
    expect(MAX_ZIWEI_FLOW_INSTANTS).toBe(64);
    expect((await ziweiFlow(ok, Array(64).fill(T))).items).toHaveLength(64);
    expect(await codeOf(() => ziweiFlow(ok, Array(65).fill(T)))).toBe('OPTION_INVALID');
    for (const bad of [
      '',
      'x',
      '2024-06-15',
      '2024-06-15T10:00:00',
      '2024-13-45T10:00:00+08:00',
      '2024-06-15T10:00:00+25:00',
      'NaN',
    ])
      expect(await codeOf(() => ziweiFlow(ok, [bad])), bad).toBe('OPTION_INVALID');
    for (const bad of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      null,
      undefined,
      1.5,
      {},
      [],
    ] as unknown[])
      expect(await codeOf(() => ziweiFlow(ok, [bad as string])), String(bad)).toBe(
        'OPTION_INVALID',
      );
    expect(await codeOf(() => ziweiFlow(ok, 'x' as never))).toBe('OPTION_INVALID');
    expect(await codeOf(() => ziweiFlow(ok, [T], { as_of_tz: 'Nowhere/Land' }))).toBe(
      'OPTION_INVALID',
    );
    expect(await codeOf(() => ziweiFlow(ok, [T], { as_of_tz: 5 as never }))).toBe('OPTION_INVALID');
    expect(await codeOf(() => ziweiFlow({ ...ok, tz: 'Nowhere/Land' }, [T]))).toBe(
      'OPTION_INVALID',
    );
    expect(
      await codeOf(() =>
        ziweiFlow(chartOf({ ...birth('1990-05-17T08:30:00'), tz: 'Nowhere/Land' }), [T]),
      ),
    ).toBe('OPTION_INVALID');
  });
  it('refuses years outside the library and the days dropped in October 1582 with DATE_OUT_OF_RANGE', async () => {
    for (const bad of [
      '0000-06-15T10:00:00+00:00',
      '0001-01-01T00:00:00+00:00',
      '9999-12-31T23:30:00+00:00',
      '1582-10-10T12:00:00+08:00',
    ])
      expect(await codeOf(() => ziweiFlow(ok, [bad])), bad).toBe('DATE_OUT_OF_RANGE');
    expect(await codeOf(() => ziweiFlow(chartOf(birth('1582-10-10T12:00:00')), [T]))).toBe(
      'DATE_OUT_OF_RANGE',
    );
    // inside the library, early and late years still work
    const edge = await ziweiFlow(ok, ['0100-06-15T10:00:00+08:00', '9990-06-15T10:00:00+08:00']);
    expect(edge.items[0]?.decadal.index).toBeNull();
    expect(real(must(edge.items[1]).yearly).index).toBeGreaterThanOrEqual(0);
  });
  it('refuses a parent that does not exist in an axis', async () => {
    expect(await codeOf(() => ziweiAxis(ok, { layer: 'yearly', decadal: 99 }))).toBe(
      'OPTION_INVALID',
    );
    expect(await codeOf(() => ziweiAxis(ok, { layer: 'yearly', decadal: 1.5 }))).toBe(
      'OPTION_INVALID',
    );
    expect(await codeOf(() => ziweiAxis(ok, { layer: 'monthly', year: 0 }))).toBe(
      'DATE_OUT_OF_RANGE',
    );
    expect(await codeOf(() => ziweiAxis(ok, { layer: 'monthly', year: 2024.5 }))).toBe(
      'OPTION_INVALID',
    );
    expect(
      await codeOf(() => ziweiAxis(ok, { layer: 'daily', year: 2023, month: 3, leap: true })),
    ).toBe('OPTION_INVALID');
    expect(await codeOf(() => ziweiAxis(ok, { layer: 'hourly', date: '2024-02-30' }))).toBe(
      'OPTION_INVALID',
    );
    expect(await codeOf(() => ziweiAxis(ok, { layer: 'hourly', date: 'tomorrow' }))).toBe(
      'OPTION_INVALID',
    );
  });
  it('a 大限 and 小限 that do not exist are `phase` objects with an open end, not iztro numbers', async () => {
    const f = await ziweiFlow(ok, ['1985-01-01T12:00:00+08:00', '2125-01-01T12:00:00+08:00']);
    const [before, after] = f.items;
    expect(before?.decadal).toMatchObject({ index: null, phase: 'before_birth', from: null });
    expect(before?.age).toMatchObject({ index: null, phase: 'before_birth', from: null });
    expect(real(must(before).yearly).index).toBeGreaterThanOrEqual(0);
    expect(after?.age).toMatchObject({ index: null, phase: 'after_last', to: null });
  });
});

describe('spans tile through clock changes (DST gaps and repeats) on the read clock', () => {
  const cases: [string, string, string][] = [
    ['America/New_York', '2024-03-09T20:00:00-05:00', 'spring forward: 02:00 does not exist'],
    ['America/New_York', '2024-11-02T20:00:00-04:00', 'fall back: 01:00-02:00 happens twice'],
    ['Asia/Shanghai', '1986-05-03T20:00:00+08:00', 'Shanghai 1986: the 丑 hour is one hour long'],
    [
      'Asia/Shanghai',
      '1986-09-13T20:00:00+08:00',
      'Shanghai 1986: the 丑 hour is three hours long',
    ],
  ];
  for (const [tz, start, what] of cases)
    it(`${what}`, async () => {
      const p = must(PEOPLE[0]);
      const t0 = epochMs(start);
      const at = Array.from({ length: 192 }, (_, k) => toOffsetTimestamp(t0 + k * 15 * 60_000, tz));
      const flow = await flowOf(p.chart, at, { as_of_tz: tz });
      flow.items.forEach((item, n) => {
        for (const name of ['daily', 'hourly'] as const) {
          const l = real(item[name]);
          expect(epochMs(l.from), `${item.at} ${name}`).toBeLessThanOrEqual(epochMs(item.at));
          expect(epochMs(l.to), `${item.at} ${name}`).toBeGreaterThan(epochMs(item.at));
          const prev = flow.items[n - 1];
          if (!prev) continue;
          const pl = real(prev[name]);
          // the same span, or the next one starts exactly where the last ends
          if (pl.from === l.from) expect(pl.to).toBe(l.to);
          else expect(pl.to).toBe(l.from);
        }
        // the 时辰 is the wall-clock 2 hours: its readings are 2 hours apart whatever the clock did
        const sh = item.hourly.shichen;
        const hours = (Date.parse(`${sh.to_clock}Z`) - Date.parse(`${sh.from_clock}Z`)) / 3_600_000;
        expect(hours).toBe(2);
      });
      // and iztro agrees at a few instants of the changed stretch
      for (const item of flow.items.filter((_, n) => n % 29 === 3)) {
        const ref = await facts(p.chart, item.at, { as_of_tz: tz }, tz);
        expectItemEquals(item, ref, `${tz} ${item.at}`);
      }
    });
});

describe('the natal chart the layers belong to (M8.5 L6a, ADR-0097)', () => {
  for (const p of PEOPLE) {
    it(`${p.name}: \`natal\` is the astrolabe of ziweiFacts, whatever the instants and the read zone`, async () => {
      const at = sequence(p, 3, STEP);
      const flow = await ziweiFlow(p.chart, at, p.opts);
      const first = must(at[0]);
      const reference = (await facts(p.chart, first, p.opts, p.readTz)).astrolabe;
      expect(flow.natal).toEqual(reference);
      // The astrolabe does not depend on the instants asked for (nor on the zone they are read in): same bytes for other ones.
      const other = await ziweiFlow(p.chart, [must(at[2])], { ...p.opts, as_of_tz: NY });
      expect(JSON.stringify(other.natal)).toBe(JSON.stringify(flow.natal));
      expect(JSON.parse(JSON.stringify(flow.natal))).toEqual(flow.natal);
    });
  }

  it('is all the picture needs: the flow head, the natal chart and one item make the scene ziweiFacts makes, for every period', async () => {
    for (const p of [must(PEOPLE[0]), must(PEOPLE[1]), must(PEOPLE[5]), must(PEOPLE[7])]) {
      const at = sequence(p, 4, STEP);
      const flow = await ziweiFlow(p.chart, at, p.opts);
      for (const item of flow.items) {
        const reference = await facts(p.chart, item.at, p.opts, p.readTz);
        const { as_of_tz: _zone, ...options } = flow.options;
        const assembled = {
          library: flow.library,
          options,
          as_of: reference.as_of,
          birth: flow.birth,
          gender_used: flow.gender_used,
          astrolabe: flow.natal,
          horoscope: {
            lunarDate: item.lunarDate,
            solarDate: item.solarDate,
            decadal: item.decadal,
            age: item.age,
            yearly: item.yearly,
            monthly: item.monthly,
            daily: item.daily,
            hourly: item.hourly,
          },
          mutagen_table: flow.mutagen_table,
          ...(flow.chart_data && { chart_data: flow.chart_data }),
        } as unknown as ZiweiPayload;
        for (const period of ZIWEI_PERIODS) {
          const build = (payload: ZiweiPayload) =>
            buildZiweiScene(payload, { strings: ZIWEI_STRINGS_EN, period });
          expect(JSON.stringify(build(assembled)), `${p.name} ${item.at} ${period}`).toBe(
            JSON.stringify(build(reference)),
          );
        }
      }
    }
  });
});

describe('determinism, order and purity', () => {
  it('gives the same bytes for the same input, whatever the order of the instants, and plain JSON', async () => {
    const p = must(PEOPLE[3]);
    const at = sequence(p, 20, STEP);
    const a = JSON.stringify(await ziweiFlow(p.chart, at, p.opts));
    expect(JSON.stringify(await ziweiFlow(p.chart, at, p.opts))).toBe(a);
    const rev = await ziweiFlow(p.chart, [...at].reverse(), p.opts);
    expect(JSON.stringify(rev.items.slice().reverse())).toBe(JSON.stringify(JSON.parse(a).items));
    expect(JSON.parse(a)).toEqual(JSON.parse(JSON.stringify(JSON.parse(a))));
    expect(JSON.stringify(await ziweiAxis(p.chart, { layer: 'monthly', year: 2023 }, p.opts))).toBe(
      JSON.stringify(await ziweiAxis(p.chart, { layer: 'monthly', year: 2023 }, p.opts)),
    );
  });
  it('as_of_tz defaults to the chart zone (byte for byte) and another zone changes only the clock readings and 时辰 edges', async () => {
    const p = must(PEOPLE[0]);
    const at = sequence(p, 12, STEP);
    const a = await ziweiFlow(p.chart, at, p.opts);
    const b = await ziweiFlow(p.chart, at, { ...p.opts, as_of_tz: SH });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    const c = await ziweiFlow(p.chart, at, { ...p.opts, as_of_tz: NY });
    expect(c.options.as_of_tz).toBe(NY);
    expect(c.birth).toEqual(a.birth);
    expect(c.items.some((x, n) => x.clock !== must(a.items[n]).clock)).toBe(true);
    for (const [n, x] of c.items.entries()) {
      // every span holds its instant, in the zone it is written in
      for (const name of LAYERS) {
        const l = x[name];
        if (l.from) expect(epochMs(l.from)).toBeLessThanOrEqual(epochMs(must(at[n])));
        if (l.to) expect(epochMs(l.to)).toBeGreaterThan(epochMs(must(at[n])));
      }
      expect(timeIndexOf(Number(x.clock.slice(11, 13)))).toBeGreaterThanOrEqual(0);
    }
  });
});
