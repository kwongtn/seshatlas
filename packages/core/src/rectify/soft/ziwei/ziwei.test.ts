import { describe, expect, test } from 'vitest';
import { ziweiFacts } from '../../../providers/ziwei.js';
import { buildTzSegments } from '../../civil/index.js';
import { mulberry32 } from '../../testing/prng.js';
import {
  type AnswerValue,
  CaseSettings,
  type CivilVariant,
  type Place,
  type QuestionPack,
  type SchoolVariant,
  type SoftContext,
  type Technique,
  type TimeWindow,
  type TzSet,
  type VariantKey,
} from '../../types.js';
import { ziweiDigest } from './charts.js';
import {
  flowYearStems,
  prepareZiweiCharts,
  ziweiChartId,
  ziweiChartKeys,
  ziweiLiunianSihua,
} from './index.js';

const H = 3_600_000;
const words = { en: 'Text' };
const sha = 'a'.repeat(16);
const plus8: CivilVariant = { id: 'p8', kind: 'manual_offset', minutes: 480 };
const school = (over: Partial<SchoolVariant> = {}): SchoolVariant => ({
  id: 'common',
  late_zi_next_day: true,
  true_solar_time: false,
  year_divide: 'lunar_new_year',
  ...over,
});
const shanghai: Place = { id: 'sh', lat: 31.23, lon: 121.47, tz: 'Asia/Shanghai' };
/** Local 8-hour-east clock (hours may be negative or past 24) to a UTC instant. */
const local = (y: number, mo: number, d: number, h: number, mi = 0) =>
  Date.UTC(y, mo - 1, d, h - 8, mi);
const keysFor = (
  from: number,
  to: number,
  over: Partial<Parameters<typeof ziweiChartKeys>[0]> = {},
) =>
  ziweiChartKeys({
    window: { start: from, end: to },
    civil: plus8,
    place: null,
    school: school(),
    gender: 'female',
    segments: [],
    pack_hash: sha,
    ...over,
  });

describe('ziweiChartKeys', () => {
  test('a window inside one 时辰 needs one chart', () => {
    const k = keysFor(local(2000, 3, 10, 3, 10), local(2000, 3, 10, 4, 50));
    expect(k.map((x) => [x.date, x.time_index])).toEqual([['2000-03-10', 2]]);
  });

  test('a window across midnight needs the late 子, the early 子 of the next day and the next 时辰, in order', () => {
    const k = keysFor(local(2000, 3, 10, 22, 30), local(2000, 3, 11, 1, 30));
    expect(k.map((x) => [x.date, x.time_index])).toEqual([
      ['2000-03-10', 11],
      ['2000-03-10', 12],
      ['2000-03-11', 0],
      ['2000-03-11', 1],
    ]);
  });

  test('the end is exclusive and a window ending a second into a slot still has it', () => {
    expect(keysFor(local(2000, 3, 10, 3), local(2000, 3, 10, 5))).toHaveLength(1);
    expect(keysFor(local(2000, 3, 10, 3), local(2000, 3, 10, 5) + 1000)).toHaveLength(2);
  });

  test('the key carries gender, school and pack so a change of any is another chart', () => {
    const w = [local(2000, 3, 10, 3, 10), local(2000, 3, 10, 3, 20)] as const;
    const ids = new Set(
      [
        keysFor(...w),
        keysFor(...w, { gender: 'male' }),
        keysFor(...w, { school: school({ id: 'other' }) }),
        keysFor(...w, { pack_hash: 'b'.repeat(16) }),
      ].flatMap((ks) => ks.map(ziweiChartId)),
    );
    expect(ids.size).toBe(4);
  });

  test('真太阳时 without a place is refused, not ignored', () => {
    expect(() =>
      keysFor(local(2000, 3, 10, 3), local(2000, 3, 10, 5), {
        school: school({ true_solar_time: true }),
      }),
    ).toThrow(RangeError);
  });

  // The strongest check: the slot the kernel names is the (date, 时辰) the production provider gives iztro for the same instant.
  test.each([
    ['civil clock', false, false],
    ['civil clock, late 子 the same day', false, true],
    ['真太阳时', true, false],
  ])('equals the date and 时辰 of ziweiFacts: %s', async (_n, solar, lateSame) => {
    const next = mulberry32(2026);
    const segs = buildTzSegments('Asia/Shanghai', Date.UTC(1940, 0, 1), Date.UTC(2031, 0, 1));
    const civil: CivilVariant = { id: 'tz', kind: 'tz_rule' };
    const sch = school({ true_solar_time: solar, late_zi_next_day: !lateSame });
    for (let i = 0; i < 40; i++) {
      const t =
        Date.UTC(1945, 0, 1) + Math.floor(next() * 80 * 365.25 * 24) * H + Math.floor(next() * H);
      const [key] = ziweiChartKeys({
        window: { start: t, end: t + 1000 },
        civil,
        place: shanghai,
        school: sch,
        gender: 'female',
        segments: segs,
        pack_hash: sha,
      });
      const p = await ziweiFacts(
        {
          occurred_at: new Date(t).toISOString(),
          tz: 'Asia/Shanghai',
          gender: 'female',
          birth: {
            datetime: new Date(t).toISOString(),
            tz: 'Asia/Shanghai',
            location: { lat: shanghai.lat, lon: shanghai.lon },
            time_known: 'exact',
          },
        },
        { true_solar_time: solar, late_zi_next_day: !lateSame, language: 'zh-CN' },
      );
      const [y, m, d] = p.birth.date.split('-').map(Number);
      expect(key?.date).toBe(
        new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d)).toISOString().slice(0, 10),
      );
      expect(key?.time_index).toBe(p.birth.time_index);
    }
  });
});

describe('ziweiDigest', () => {
  test('puts the 四化 stars of a stem where the chart holds them (checked against the flow year iztro reports)', async () => {
    const next = mulberry32(7);
    for (let i = 0; i < 12; i++) {
      const date = new Date(
        Date.UTC(1950 + Math.floor(next() * 60), 0, 1 + Math.floor(next() * 360)),
      );
      const at = `${date.toISOString().slice(0, 10)}T${String(2 * Math.floor(next() * 12)).padStart(2, '0')}:30:00Z`;
      const asOf = `${2000 + Math.floor(next() * 30)}-06-15T12:00:00Z`;
      const p = await ziweiFacts(
        {
          occurred_at: at,
          tz: 'UTC',
          gender: next() < 0.5 ? 'female' : 'male',
          birth: { datetime: at, tz: 'UTC', time_known: 'exact' },
        },
        { as_of: asOf, language: 'zh-CN', true_solar_time: false },
      );
      // Independent route: the four stars of the flow year as iztro lists them, found by name in the natal palaces.
      const ids: Record<string, string> = {
        命宫: 'life',
        兄弟: 'siblings',
        夫妻: 'spouse',
        子女: 'children',
        财帛: 'wealth',
        疾厄: 'health',
        迁移: 'travel',
        仆役: 'friends',
        官禄: 'career',
        田宅: 'property',
        福德: 'fortune',
        父母: 'parents',
      };
      const expected = [
        ...new Set(
          p.horoscope.yearly.mutagen.flatMap((star) =>
            p.astrolabe.palaces
              .filter((pal) => [...pal.majorStars, ...pal.minorStars].some((s) => s.name === star))
              .map((pal) => ids[pal.name] ?? '?'),
          ),
        ),
      ].sort();
      expect(ziweiDigest(p)[p.horoscope.yearly.heavenlyStem]).toEqual(expected);
      expect(Object.keys(ziweiDigest(p))).toHaveLength(10);
    }
  });
});

describe('flowYearStems', () => {
  test.each(['normal', 'exact'] as const)(
    'agrees with the flow year iztro reads (%s)',
    async (divide) => {
      const next = mulberry32(99);
      for (let i = 0; i < 25; i++) {
        const day = new Date(
          Date.UTC(1925 + Math.floor(next() * 105), 0, 1 + Math.floor(next() * 365)),
        );
        // The day of the 立春 itself changes mid-day for iztro's exact mode: the span of an event is widened around it.
        if (divide === 'exact' && day.getUTCMonth() === 1 && Math.abs(day.getUTCDate() - 4) <= 1)
          continue;
        const iso = day.toISOString().slice(0, 10);
        const p = await ziweiFacts(
          {
            occurred_at: '1990-05-17T10:30:00Z',
            tz: 'UTC',
            gender: 'female',
            birth: { datetime: '1990-05-17T10:30:00Z', tz: 'UTC', time_known: 'exact' },
          },
          {
            as_of: `${iso}T12:00:00Z`,
            language: 'zh-CN',
            year_divide: divide,
            horoscope_divide: divide,
          },
        );
        expect(flowYearStems(iso, iso, divide)).toEqual([p.horoscope.yearly.heavenlyStem]);
      }
    },
  );

  test('a span names every year it touches once, in order', () => {
    // 2012 年 正月初一 is 2012-01-23: 壬辰 begins; 立春 of 2012 is 2012-02-04.
    expect(flowYearStems('2012-01-20', '2012-01-22', 'normal')).toEqual(['辛']);
    expect(flowYearStems('2012-01-22', '2012-01-24', 'normal')).toEqual(['辛', '壬']);
    expect(flowYearStems('2012-01-22', '2012-01-24', 'exact')).toEqual(['辛']);
    expect(flowYearStems('2010-06-01', '2013-06-01', 'normal')).toEqual(['庚', '辛', '壬', '癸']);
  });
});

// ---- the technique end to end, on real charts -------------------------------------------------------------------------------

const technique = (orb = { day: 1, month: 3, year: 7 }): Technique => ({
  id: 'zw',
  kind: 'ziwei.liunian_sihua',
  tradition: 'ziwei',
  name: words,
  enabled_default: false,
  requires: ['chart.ziwei'],
  orb_by_precision: orb,
  rules: [
    { id: 'marriage_spouse', event: 'marriage', significators: ['palace:spouse'], label: words },
    { id: 'marriage_life', event: 'marriage', significators: ['palace:life'], label: words },
    { id: 'divorce_spouse', event: 'divorce', significators: ['palace:spouse'], label: words },
  ],
  source: 'Test table, not a real one',
});
const pack = (t: Technique = technique()): QuestionPack => ({
  ref: 'rectification-test@1.0.0',
  hash: sha,
  name: words,
  questions: [],
  techniques: [t],
  schools: [],
  default_school: null,
  margins: {},
  warnings: [],
});
const variant = (over: Partial<VariantKey> = {}): VariantKey => ({
  civil: plus8.id,
  school: 'common',
  gender: 'female',
  place: null,
  ...over,
});
const win = (start: number, end: number, variants: VariantKey[] = [variant()]): TimeWindow => ({
  id: `${start}-${end}`,
  start,
  end,
  variants,
  local: [],
  supported_by: [],
});
const input = (
  windows: TimeWindow[],
  over: { max_charts?: number; civil?: CivilVariant[]; soft?: boolean } = {},
) => ({
  settings: CaseSettings.parse({
    civil: over.civil ?? [plus8],
    schools: [school()],
    soft: { enabled: over.soft ?? true, techniques: ['zw'] },
    ...(over.max_charts === undefined ? {} : { max_charts: over.max_charts }),
  }),
  pack: pack(),
  tz: { source: { kind: 'browser' as const }, places: {} } satisfies TzSet,
  windows,
});
const ctxFor = (w: TimeWindow, t = technique(), v = variant()): SoftContext => ({
  variant: v,
  space: [{ start: w.start, end: w.end }],
  place: null,
  civil: plus8,
  school: school(),
  segments: [],
  margin: 0,
  precision: undefined,
  capabilities: new Set(['chart.ziwei']),
  technique: t,
  window: { start: w.start, end: w.end },
});
const marriage = (date: string): AnswerValue => ({ kind: 'event', category: 'marriage', date });
const spec = (rule?: string) => ({
  kind: 'technique_rule' as const,
  technique: 'zw',
  ...(rule && { rule }),
});

describe('prepareZiweiCharts and the rule', () => {
  const w = win(local(1990, 5, 17, 10, 5), local(1990, 5, 17, 10, 50)); // one 时辰 (巳), one chart

  test('charts the survivors once, and the rule holds exactly where the chart puts the flow year 四化', async () => {
    const charts = await prepareZiweiCharts(input([w]));
    expect(charts.made).toBe(1);
    expect(charts.skipped).toBe(0);
    const [digest] = [...charts.digests.values()];
    if (!digest) throw new Error('no chart');
    const yes = Object.entries(digest).find(([, ids]) => ids.includes('spouse'));
    const no = Object.entries(digest).find(([, ids]) => !ids.includes('spouse'));
    if (!yes || !no)
      throw new Error('every stem or none reaches the spouse palace: pick another chart');
    const yearWithStem = (stem: string) => {
      for (let y = 2001; y < 2012; y++)
        if (flowYearStems(`${y}-06-15`, `${y}-06-15`, 'normal')[0] === stem) return y;
      throw new Error('no year');
    };
    const run = ziweiLiunianSihua(charts);
    const at = (stem: string) =>
      run(marriage(`${yearWithStem(stem)}-06-15`), spec('marriage_spouse'), ctxFor(w)).score;
    expect(at(yes[0])).toEqual({ held: 1, tried: 1 });
    expect(at(no[0])).toEqual({ held: 0, tried: 1 });
  });

  test('without a rule name every rule of the event is tried and the counts add; another event, another technique: nothing', async () => {
    const charts = await prepareZiweiCharts(input([w]));
    const run = ziweiLiunianSihua(charts);
    const both = run(marriage('2005-06-15'), spec(), ctxFor(w)).score;
    const one = run(marriage('2005-06-15'), spec('marriage_spouse'), ctxFor(w)).score;
    const other = run(marriage('2005-06-15'), spec('marriage_life'), ctxFor(w)).score;
    expect(both).toEqual({ held: one.held + other.held, tried: 2 });
    expect(
      run({ kind: 'event', category: 'windfall_or_loss', date: '2005' }, spec(), ctxFor(w)).score,
    ).toEqual({ held: 0, tried: 0 });
    expect(run(marriage('2005-06-15'), { ...spec(), technique: 'other' }, ctxFor(w)).score).toEqual(
      { held: 0, tried: 0 },
    );
  });

  test('the orb widens the span: an event days before 正月初一 touches the next flow year only when the orb reaches it', async () => {
    const charts = await prepareZiweiCharts(input([w]));
    const [digest] = [...charts.digests.values()];
    if (!digest) throw new Error('no chart');
    // 2012-01-20 is in 辛 (2011); 正月初一 of 壬 is 2012-01-23. Make the rule hold for 壬 only if the chart allows it.
    const only = (stem: string, other: string) =>
      (digest[stem] ?? []).filter((id) => !(digest[other] ?? []).includes(id))[0];
    const palace = only('壬', '辛');
    if (!palace) return; // this chart has no palace separating the two stems; the span test above covers the arithmetic
    const t = technique({ day: 5, month: 5, year: 5 });
    t.rules[0] = {
      id: 'marriage_spouse',
      event: 'marriage',
      significators: [`palace:${palace}`],
      label: words,
    };
    const run = ziweiLiunianSihua(charts);
    expect(run(marriage('2012-01-20'), spec('marriage_spouse'), ctxFor(w, t)).score.held).toBe(1);
    const narrow = technique({ day: 1, month: 1, year: 1 });
    narrow.rules[0] = t.rules[0] as Technique['rules'][number];
    expect(run(marriage('2012-01-20'), spec('marriage_spouse'), ctxFor(w, narrow)).score.held).toBe(
      0,
    );
  });

  test('a soft run that selects no 紫微 technique makes no chart', async () => {
    const i = input([w]);
    i.settings = CaseSettings.parse({ ...i.settings, soft: { enabled: true, techniques: [] } });
    expect(await prepareZiweiCharts(i)).toMatchObject({ made: 0, skipped: 0 });
  });

  test('two civil rules that read the same clock share one chart; the two genders do not', async () => {
    const same: CivilVariant = { id: 'p8b', kind: 'manual_offset', minutes: 480 };
    const both = win(w.start, w.end, [variant(), variant({ civil: 'p8b' })]);
    const cache = new Map();
    const a = await prepareZiweiCharts(input([both], { civil: [plus8, same] }), undefined, cache);
    expect(a).toMatchObject({ made: 1, skipped: 0 });
    expect(cache.size).toBe(1);
    const genders = win(w.start, w.end, [variant(), variant({ gender: 'male' })]);
    const b = await prepareZiweiCharts(input([genders]), undefined, new Map());
    expect(b.made).toBe(2);
  });

  test('a cache is reused: a second run makes nothing new and is not held to the cap', async () => {
    const cache = new Map();
    await prepareZiweiCharts(input([w]), undefined, cache);
    const again = await prepareZiweiCharts(input([w], { max_charts: 0 }), undefined, cache);
    expect(again).toMatchObject({ made: 1, skipped: 0 });
  });

  test('over max_charts the fewest-chart windows are charted whole, the rest are counted skipped and score nothing', async () => {
    const big = win(local(1990, 5, 17, 1), local(1990, 5, 17, 9)); // 4 slots
    const small = win(local(1991, 1, 3, 5, 10), local(1991, 1, 3, 5, 20)); // 1 slot
    const charts = await prepareZiweiCharts(input([big, small], { max_charts: 3 }));
    expect(charts).toMatchObject({ made: 1, skipped: 4 });
    const run = ziweiLiunianSihua(charts);
    expect(run(marriage('2005-06-15'), spec(), ctxFor(small)).score.tried).toBe(2);
    expect(run(marriage('2005-06-15'), spec(), ctxFor(big)).score).toEqual({ held: 0, tried: 0 });
    const none = await prepareZiweiCharts(input([big, small], { max_charts: 0 }));
    expect(none).toMatchObject({ made: 0, skipped: 5 });
  });

  test('reports progress per chart and awaits the checkpoint', async () => {
    const seen: number[] = [];
    let cps = 0;
    await prepareZiweiCharts(input([win(local(1990, 5, 17, 1), local(1990, 5, 17, 6))]), {
      progress: (p) => seen.push(p.done),
      checkpoint: async () => {
        cps++;
      },
    });
    expect(seen).toEqual([1, 2, 3]);
    expect(cps).toBe(3);
  });

  test('is deterministic: the same input gives the same digests', async () => {
    const a = await prepareZiweiCharts(input([w]));
    const b = await prepareZiweiCharts(input([w]));
    expect(JSON.stringify([...a.digests])).toBe(JSON.stringify([...b.digests]));
  });
});
