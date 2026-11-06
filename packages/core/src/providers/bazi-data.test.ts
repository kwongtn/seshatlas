// Chart-data packs for 八字 (ADR-0052): the built-in pack changes nothing, its tables equal the library's own facts,
// the conventions are switches with hand-verified results, the cache key and the payload carry the pack.
import { SearchSunLongitude } from 'astronomy-engine';
import { Solar } from 'lunar-typescript';
import { describe, expect, it } from 'vitest';
import { baziFacts, resolveBaziOptions } from './bazi.js';
import { birthKey, chartKeyHead } from './chart.js';
import { parseBaziData } from './chart-data-bazi.js';
import { BUILTIN, births, loadChartPack } from './chart-data-test-util.js';
import { baziProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';

const input = (
  datetime: string,
  gender: 'male' | 'female' = 'male',
  lon?: number,
): ProviderInput => ({
  occurred_at: '2026-11-05T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  birth: {
    datetime,
    tz: 'Asia/Shanghai',
    time_known: 'exact',
    ...(lon === undefined ? {} : { location: { lat: 40, lon } }),
  },
  gender,
});
const strip = <T extends { chart_data?: unknown }>(p: T) => {
  const { chart_data: _c, ...rest } = p;
  return rest;
};
const pil = (p: ReturnType<typeof baziFacts>) => [
  p.pillars.year,
  p.pillars.month,
  p.pillars.day,
  p.pillars.hour,
];

describe('the built-in bazi-default pack', () => {
  it('is valid, has no warnings and offers six schools', async () => {
    const { data, warnings } = await loadChartPack(BUILTIN('bazi-default'));
    expect(warnings).toEqual([]);
    const parsed = parseBaziData(data);
    expect(parsed.problems).toEqual([]);
    expect(parsed.data?.schools.map((s) => s.id)).toEqual([
      'default',
      'late-zi-next-day',
      'precise-yun',
      'day-boundary',
      'classic-names',
      'with-nayin',
    ]);
  });

  it('changes nothing: the default school applied to 132 charts is the identity', async () => {
    const { data, ref } = await loadChartPack(BUILTIN('bazi-default'));
    for (const { input: i, opts } of births()) {
      const o: ProviderOptions = { late_zi_next_day: opts.late_zi_next_day };
      const plain = baziFacts(i, o);
      const withPack = baziFacts(i, { ...o, chart_data: data, chart_pack: ref });
      expect(strip(withPack)).toEqual(plain);
      expect(withPack.chart_data).toMatchObject({
        pack: 'bazi-default@1.0.0',
        school: 'default',
        ten_gods: 'default',
      });
    }
  });

  it('lists 纳音 and 十二长生 exactly as the library does (raw facts, 132 charts)', async () => {
    const { data } = await loadChartPack(BUILTIN('bazi-default'));
    // The library reads the UTC+8 clock; the provider reads the birth place's clock (Shanghai kept summer time 1986-1991), so those are left out.
    for (const { input: i, opts } of births().filter((b) =>
      b.input.birth?.datetime.endsWith('+08:00'),
    )) {
      const late = opts.late_zi_next_day === true;
      const p = baziFacts(i, { late_zi_next_day: late, chart_data: data, school: 'with-nayin' });
      const { Lunar } = await import('lunar-typescript');
      const bj = new Date(Date.parse(i.birth?.datetime ?? '') + 8 * 3600e3)
        .toISOString()
        .slice(0, 19)
        .split(/[-T:]/)
        .map(Number);
      const china = Lunar.fromSolar(
        Solar.fromYmdHms(bj[0] ?? 0, bj[1] ?? 0, bj[2] ?? 0, bj[3] ?? 0, bj[4] ?? 0, bj[5] ?? 0),
      );
      const ec = china.getEightChar();
      ec.setSect(late ? 1 : 2); // the library's sect 1 is the next-day rule, sect 2 keeps the 子 hour on the day
      // The year and month pillars (read on the UTC+8 clock) against the library's EightChar of the same instant.
      expect(p.pillars.year.nayin).toBe(ec.getYearNaYin());
      expect(p.pillars.month.nayin).toBe(ec.getMonthNaYin());
      expect(p.pillars.year.twelve_stage).toBe(ec.getYearDiShi());
      expect(p.pillars.month.twelve_stage).toBe(ec.getMonthDiShi());
    }
  });
});

describe('the conventions change exactly what they should', () => {
  it('子时: 1999-12-31 23:30 is 丁巳 by 早晚子时 and 戊午 by 子初换日; the hour pillar is 壬子 either way', async () => {
    const { data } = await loadChartPack(BUILTIN('bazi-default'));
    const b = input('1999-12-31T23:30:00+08:00');
    const same = baziFacts(b, {});
    const next = baziFacts(b, { late_zi_next_day: true });
    expect([same.pillars.day.ganzhi, same.pillars.hour.ganzhi]).toEqual(['丁巳', '壬子']);
    expect([next.pillars.day.ganzhi, next.pillars.hour.ganzhi]).toEqual(['戊午', '壬子']);
    const school = baziFacts(b, { chart_data: data, school: 'late-zi-next-day' });
    expect(school.pillars.day.ganzhi).toBe('戊午');
    expect(school.options.late_zi_next_day).toBe(true);
    // An option passed explicitly beats the school.
    expect(
      baziFacts(b, { chart_data: data, school: 'late-zi-next-day', late_zi_next_day: false })
        .pillars.day.ganzhi,
    ).toBe('丁巳');
  });

  it('节 boundary: 1984-02-04 10:00 (立春 is 23:18 that day) is 癸亥 乙丑 at the exact moment and 甲子 丙寅 by the day', async () => {
    const { data } = await loadChartPack(BUILTIN('bazi-default'));
    const b = input('1984-02-04T10:00:00+08:00');
    expect(
      pil(baziFacts(b))
        .slice(0, 2)
        .map((x) => x.ganzhi),
    ).toEqual(['癸亥', '乙丑']);
    expect(
      pil(baziFacts(b, { jie_boundary: 'day' }))
        .slice(0, 2)
        .map((x) => x.ganzhi),
    ).toEqual(['甲子', '丙寅']);
    expect(baziFacts(b, { chart_data: data, school: 'day-boundary' }).pillars.year.ganzhi).toBe(
      '甲子',
    );
    // After the moment both agree.
    const after = input('1984-02-04T23:30:00+08:00');
    expect(baziFacts(after).pillars.year.ganzhi).toBe('甲子');
    expect(baziFacts(after, { jie_boundary: 'day' }).pillars.year.ganzhi).toBe('甲子');
  });

  // 立夏 1990 is 02:35:35 on 6 May and 清明 1990 is 09:12:55 on 5 April, Beijing time (astronomy-engine, Sun at 45 and 15 degrees).
  it('起运 by hand: 3 days = 1 year to the 时辰 (sect 1) and to the minute (sect 2)', async () => {
    const bj = (lon: number, from: string, days: number) => {
      const t = SearchSunLongitude(lon, new Date(from), days);
      return new Date((t?.date.getTime() ?? 0) + 8 * 3600e3).toISOString().slice(0, 19);
    };
    expect(bj(45, '1990-05-01T00:00:00Z', 20)).toBe('1990-05-06T02:35:35');
    expect(bj(15, '1990-03-20T00:00:00Z', 40)).toBe('1990-04-05T09:12:55');
    const born = '1990-05-05T12:00:00+08:00'; // 庚午 (yang): a man's luck runs forward to the next 节, a woman's back to the previous one
    const start = (g: 'male' | 'female', o: ProviderOptions) => baziFacts(input(born, g), o).da_yun;
    // Man, forward to 立夏: 12:00 (午, index 6) to 02:35 next day (丑, index 1).
    //   sect 1: 1 day, 丑 - 午 = -5 时辰 -> +12 = 7, 0 days left. 7 时辰 = 70 days -> 2 months (60 days) and 10 days: 0y 2m 10d.
    //   sect 2: 12:00 -> 02:35 = 14 h 35 min = 875 min. 4320 min = 1 year (0), 360 min = 1 month (2, 720 min), 12 min = 1 day (12, 144 min), 11 min left = 22 h.
    expect(start('male', {})).toMatchObject({
      forward: true,
      start: { years: 0, months: 2, days: 10, hours: 0 },
      start_date: '1990-07-15',
    });
    expect(start('male', { yun_method: 'minute' })).toMatchObject({
      forward: true,
      start: { years: 0, months: 2, days: 12, hours: 22 },
    });
    // Woman, back to 清明: 09:12 on 5 April (巳, index 5) to 12:00 on 5 May (午, index 6).
    //   sect 1: 30 days, 午 - 巳 = 1 时辰: 30 days = 120 months = 10 years, 1 时辰 = 10 days: 10y 0m 10d.
    //   sect 2: 09:12 -> 12:00 is 168 min (the library drops seconds) + 30 days = 43,368 min = 10 years (43,200) + 168 min = 0 months, 14 days exactly: 10y 0m 14d 0h.
    expect(start('female', {})).toMatchObject({
      forward: false,
      start: { years: 10, months: 0, days: 10, hours: 0 },
      start_date: '2000-05-15',
    });
    expect(start('female', { yun_method: 'minute' })).toMatchObject({
      start: { years: 10, months: 0, days: 14, hours: 0 },
      start_date: '2000-05-19',
    });
    const { data } = await loadChartPack(BUILTIN('bazi-default'));
    expect(
      baziFacts(input(born, 'male'), { chart_data: data, school: 'precise-yun' }).da_yun.start.days,
    ).toBe(12);
  });

  it('十神 names: the classical school shows 偏官 for 七杀 and 枭神 for 偏印, nothing else', async () => {
    const { data } = await loadChartPack(BUILTIN('bazi-default'));
    // 2000-01-01 12:00 = 己卯 丙子 戊午 戊午: against 戊, 己 is 劫财, 丙 is 偏印 (same polarity, it produces the Day Master).
    const b = input('2000-01-01T12:00:00+08:00');
    const plain = baziFacts(b);
    const classic = baziFacts(b, { chart_data: data, school: 'classic-names' });
    expect(plain.pillars.month.ten_god_stem).toBe('偏印');
    expect(classic.pillars.month.ten_god_stem).toBe('枭神');
    for (const { input: i } of births()) {
      const a = baziFacts(i, {});
      const c = baziFacts(i, { chart_data: data, school: 'classic-names' });
      const swap = (g: string) => (g === '七杀' ? '偏官' : g === '偏印' ? '枭神' : g);
      const names = (p: typeof a) => [
        ...pil(p).flatMap((x) => [x.ten_god_stem, ...x.ten_gods_hidden]),
        ...p.da_yun.cycles.map((x) => x.ten_god_stem),
        p.liu_nian.ten_god_stem,
      ];
      expect(names(c)).toEqual(names(a).map(swap));
    }
  });

  it('真太阳时: the day and hour pillars read the shifted clock, the year and month pillars stay on the 节 instants', () => {
    // Urumqi, 87.6 E, on UTC+8: the sun is about 2 h 10 min behind the clock.
    const noon = input('2000-06-10T12:00:00+08:00', 'male', 87.6);
    const plain = baziFacts(noon, {});
    const solar = baziFacts(noon, { bazi_true_solar_time: true });
    const shift = solar.birth.true_solar_shift_seconds ?? 0;
    expect(Math.abs(shift / 60 - (87.6 - 120) * 4)).toBeLessThan(17); // longitude term, within the equation of time
    expect(plain.pillars.hour.branch).toBe('午');
    expect(solar.pillars.hour.branch).toBe('巳');
    // The same clock typed in by hand gives the same day and hour pillars (a cross-check, not a restatement).
    const typed = new Date(Date.parse('2000-06-10T12:00:00Z') + shift * 1000)
      .toISOString()
      .slice(0, 19);
    const manual = baziFacts(input(`${typed}+08:00`, 'male'), {});
    expect([solar.pillars.day.ganzhi, solar.pillars.hour.ganzhi]).toEqual([
      manual.pillars.day.ganzhi,
      manual.pillars.hour.ganzhi,
    ]);
    expect([solar.pillars.year.ganzhi, solar.pillars.month.ganzhi]).toEqual([
      plain.pillars.year.ganzhi,
      plain.pillars.month.ganzhi,
    ]);
    // Just after midnight the shifted clock is on the previous day.
    const night = input('2000-06-10T00:20:00+08:00', 'male', 87.6);
    expect(baziFacts(night, {}).pillars.day.ganzhi).not.toBe(
      baziFacts(night, { bazi_true_solar_time: true }).pillars.day.ganzhi,
    );
    expect(() =>
      baziFacts(input('2000-06-10T12:00:00+08:00'), { bazi_true_solar_time: true }),
    ).toThrow(/longitude/);
  });
});

describe('the cache key and the payload carry the pack', () => {
  it('records pack id@version, hash and school, and keeps the key of a call without a pack', async () => {
    const { data, ref } = await loadChartPack(BUILTIN('bazi-default'));
    const b = input('1990-05-05T12:00:00+08:00');
    const key = (o: ProviderOptions) => baziProvider.cacheKey(b, o);
    const old = JSON.stringify([
      ...chartKeyHead(baziProvider, b, {}),
      birthKey(b.birth),
      'male',
      { late_zi_next_day: false, gender_other_as: null },
    ]);
    expect(key({})).toBe(old);
    expect(key({ school: 'late-zi-next-day' })).toBe(old); // a school without data is ignored
    const opts = { chart_data: data, chart_pack: ref };
    expect(key(opts)).not.toBe(old);
    expect(key(opts)).toContain('bazi-default@1.0.0');
    expect(key({ ...opts, school: 'precise-yun' })).not.toBe(key(opts));
    expect(key({ ...opts, chart_pack: 'bazi-default@1.0.1' })).not.toBe(key(opts));
    expect(key({ yun_method: 'minute' })).not.toBe(old);
    const edited = structuredClone(data) as Record<
      string,
      { tables: { default: { names: Record<string, string> } } }
    >;
    const f = Object.keys(edited).find((k) => k.endsWith('ten-gods.yaml')) ?? '';
    (edited[f]?.tables.default.names as Record<string, string>).七杀 = '杀';
    expect(key({ chart_data: edited, chart_pack: ref })).not.toBe(key(opts));
    const p = await baziProvider.compute(b, opts);
    expect(p.chart_data).toEqual({
      pack: 'bazi-default@1.0.0',
      hash: expect.stringMatching(/^[0-9a-f]{16}$/),
      school: 'default',
      ten_gods: 'default',
      hidden_stems: 'default',
      nayin: 'default',
      twelve_stages: 'default',
    });
    expect(JSON.stringify(await baziProvider.compute(b, opts))).toBe(JSON.stringify(p));
    expect(resolveBaziOptions({ chart_data: data, school: 'precise-yun' }).yun_method).toBe(
      'minute',
    );
  });

  it("ignores another adapter's data in a shared options bag", () => {
    const western = { './aspects.yaml': { aspects: [] }, './orbs.yaml': { presets: [] } };
    const b = input('1990-05-05T12:00:00+08:00');
    expect(baziFacts(b, { chart_data: western })).toEqual(baziFacts(b, {}));
    expect(baziProvider.cacheKey(b, { chart_data: western })).toBe(baziProvider.cacheKey(b, {}));
  });

  it('refuses an unknown school and invalid data with typed errors', async () => {
    const { data } = await loadChartPack(BUILTIN('bazi-default'));
    const b = input('1990-05-05T12:00:00+08:00');
    expect(() => baziFacts(b, { chart_data: data, school: 'nope' })).toThrow(
      expect.objectContaining({ code: 'SCHOOL_UNKNOWN' }),
    );
    expect(() =>
      baziFacts(b, {
        chart_data: { './nayin.yaml': { tables: { x: { ganzhi: { 甲丑: 'x' } } } } },
      }),
    ).toThrow(expect.objectContaining({ code: 'CHART_DATA_INVALID' }));
  });

  it('a pack can replace a 藏干 row and the 十神 and 五行 counts follow', async () => {
    const hidden = {
      './hidden-stems.yaml': { tables: { t: { branches: { 午: ['丁'] } } } },
      './schools.yaml': { schools: { s: { hidden_stems: 't' } } },
    };
    const b = input('2000-01-01T12:00:00+08:00'); // 戊午 day and hour: 午 hides 丁 己 in the library
    const plain = baziFacts(b, {});
    const alt = baziFacts(b, { chart_data: hidden });
    expect(plain.pillars.day.hidden_stems).toEqual(['丁', '己']);
    expect(alt.pillars.day.hidden_stems).toEqual(['丁']);
    expect(alt.pillars.day.ten_gods_hidden).toEqual(['正印']);
    expect(alt.pillars.year.hidden_stems).toEqual(plain.pillars.year.hidden_stems); // 卯 untouched
    expect(
      plain.element_counts.with_hidden_stems.土 - alt.element_counts.with_hidden_stems.土,
    ).toBe(2); // two 午 lose 己
  });
});

describe('rendering', () => {
  it('lists 纳音 and 十二长生 rows only when asked, in zh-CN, zh-TW and en, with the same footer', async () => {
    const { data, ref } = await loadChartPack(BUILTIN('bazi-default'));
    const b = input('2000-01-01T12:00:00+08:00');
    const plain = await baziProvider.compute(b, {});
    const shown = await baziProvider.compute(b, {
      chart_data: data,
      chart_pack: ref,
      school: 'with-nayin',
    });
    for (const [locale, nayin, stage] of [
      ['zh-CN', '纳音', '十二长生'],
      ['zh-TW', '納音', '十二長生'],
      ['en', 'Nayin', 'Twelve stages'],
    ] as const) {
      const text = baziProvider.render(shown, locale);
      expect(text, locale).toContain(nayin);
      expect(text, locale).toContain(stage);
      expect(text.trimEnd().endsWith('This is a calculation, not an interpretation.'), locale).toBe(
        true,
      );
      expect(baziProvider.render(plain, locale), locale).not.toContain(stage);
    }
    // 己卯 丙子 戊午 戊午: 纳音 城头土 / 涧下水 / 天上火 / 天上火; 戊 at 卯 沐浴, 子 胎, 午 帝旺.
    expect(baziProvider.render(shown, 'zh-CN')).toContain(
      '| 纳音 | 城头土 | 涧下水 | 天上火 | 天上火 |',
    );
    expect(baziProvider.render(shown, 'zh-CN')).toContain('| 沐浴 | 胎 | 帝旺 | 帝旺 |');
  });
});
