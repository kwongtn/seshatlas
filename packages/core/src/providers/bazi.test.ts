import { join } from 'node:path';
import { SearchSunLongitude, SunPosition } from 'astronomy-engine';
import { EightChar, Solar } from 'lunar-typescript';
import { describe, expect, it } from 'vitest';
import type { EntityBirth } from '../domain/entity.js';
import { epochMs, toOffsetTimestamp } from '../time.js';
import { baziFacts, tenGod } from './bazi.js';
import { renderBaziBody } from './bazi-render.js';
import { ChartError, chartApplicability } from './chart.js';
import { baziProvider } from './registry.js';
import { computeSnapshot } from './snapshot.js';
import type { ProviderInput } from './types.js';
import { wallParts } from './wall.js';

const STEM = '甲乙丙丁戊己庚辛壬癸';
const BRANCH = '子丑寅卯辰巳午未申酉戌亥';
const gz = (stem: number, branch: number) =>
  `${STEM[((stem % 10) + 10) % 10]}${BRANCH[((branch % 12) + 12) % 12]}`;

/**
 * An independent bazi: year and month from the Sun's apparent longitude (astronomy-engine, not
 * lunar-typescript), day from the Julian day number ((JDN + 49) mod 60 is 甲子 = 0; 2000-01-01 is 戊午),
 * hour by 五鼠遁. Textbook rules, written out here on purpose.
 */
function oracle(datetime: string, tz: string, lateZi: boolean) {
  const ms = epochMs(datetime);
  const lon = SunPosition(new Date(ms)).elon;
  const china = wallParts(toOffsetTimestamp(ms, 'Asia/Shanghai'), 'Asia/Shanghai');
  // 立春 is 315 degrees: before it, in January or February, the year is still the previous one.
  const year = china.y - (china.mo <= 2 && lon >= 270 && lon < 315 ? 1 : 0);
  const yearStem = (((year - 4) % 10) + 10) % 10;
  const m = Math.floor(((((lon - 315) % 360) + 360) % 360) / 30); // 0 = 寅 month
  const monthStem = ((yearStem % 5) * 2 + 2 + m) % 10;
  const w = wallParts(datetime, tz);
  const jdn = Math.round(Date.UTC(w.y, w.mo - 1, w.d) / 86_400_000) + 2_440_588;
  const dayIdx = (jdn + 49) % 60;
  const day = lateZi && w.h === 23 ? (dayIdx + 1) % 60 : dayIdx;
  const hourBranch = w.h === 23 ? 0 : Math.floor((w.h + 1) / 2);
  const stemOfDayForHour = (w.h === 23 ? (dayIdx + 1) % 60 : dayIdx) % 10;
  return {
    year: gz(yearStem, year - 4),
    month: gz(monthStem, 2 + m),
    day: gz(day, day),
    hour: gz((stemOfDayForHour % 5) * 2 + hourBranch, hourBranch),
  };
}

const birth = (
  datetime: string,
  tz: string,
  time_known: EntityBirth['time_known'] = 'exact',
): EntityBirth => ({
  datetime,
  tz,
  time_known,
});
const input = (
  b: EntityBirth,
  gender: ProviderInput['gender'] = 'male',
  occurred_at = '2024-06-15T12:00:00+08:00',
): ProviderInput => ({
  occurred_at,
  tz: 'Asia/Shanghai',
  birth: b,
  gender,
});
const pillarsOf = (i: ProviderInput, o = {}) => {
  const p = baziFacts(i, o).pillars;
  return { year: p.year.ganzhi, month: p.month.ganzhi, day: p.day.ganzhi, hour: p.hour.ganzhi };
};

describe('hand-known pillars', () => {
  it('2000-01-01 12:00 Beijing is 己卯 丙子 戊午 戊午', () => {
    expect(pillarsOf(input(birth('2000-01-01T12:00:00+08:00', 'Asia/Shanghai')))).toEqual({
      year: '己卯',
      month: '丙子',
      day: '戊午',
      hour: '戊午',
    });
  });
  it('the year changes at 立春 (1984-02-04 23:19 Beijing), not at 正月初一', () => {
    const before = pillarsOf(input(birth('1984-02-04T12:00:00+08:00', 'Asia/Shanghai')));
    const after = pillarsOf(input(birth('1984-02-04T23:30:00+08:00', 'Asia/Shanghai')));
    expect([before.year, before.month]).toEqual(['癸亥', '乙丑']);
    expect([after.year, after.month]).toEqual(['甲子', '丙寅']);
    // 正月初一 of 1984 is 1984-02-02: the 农历 year is already 甲子 on 02-03, the bazi year is not.
    expect(pillarsOf(input(birth('1984-02-03T12:00:00+08:00', 'Asia/Shanghai'))).year).toBe('癸亥');
  });
  it("the 子 hour: 23:30 takes the next day only with late_zi_next_day; the hour stem is the next day's either way", () => {
    const b = input(birth('1999-12-31T23:30:00+08:00', 'Asia/Shanghai'));
    expect(pillarsOf(b)).toMatchObject({ year: '己卯', month: '丙子', day: '丁巳', hour: '壬子' });
    expect(pillarsOf(b, { late_zi_next_day: true })).toMatchObject({ day: '戊午', hour: '壬子' });
    // 00:30 is the early 子 hour of 戊午: one day pillar in both conventions.
    const early = input(birth('2000-01-01T00:30:00+08:00', 'Asia/Shanghai'));
    expect(pillarsOf(early)).toMatchObject({ day: '戊午', hour: '壬子' });
    expect(pillarsOf(early, { late_zi_next_day: true })).toMatchObject({
      day: '戊午',
      hour: '壬子',
    });
  });
});

describe('against lunar-typescript EightChar (birth place on UTC+8)', () => {
  const cases: [number, number, number, number, number][] = [
    [1984, 2, 4, 12, 0],
    [1984, 2, 4, 23, 30],
    [2000, 1, 1, 12, 0],
    [1999, 12, 31, 23, 30],
    [2000, 1, 1, 0, 30],
    [2023, 12, 7, 12, 0],
    [2024, 2, 4, 16, 26],
    [1950, 6, 15, 3, 15],
    [2035, 8, 8, 8, 8],
  ];
  for (const late of [false, true])
    for (const [y, mo, d, h, mi] of cases)
      it(`${y}-${mo}-${d} ${h}:${mi} late_zi_next_day=${late}`, () => {
        const ec = EightChar.fromLunar(Solar.fromYmdHms(y, mo, d, h, mi, 0).getLunar());
        ec.setSect(late ? 1 : 2);
        const pad = (n: number) => String(n).padStart(2, '0');
        const iso = `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:00+08:00`;
        const p = baziFacts(input(birth(iso, 'Asia/Shanghai')), { late_zi_next_day: late });
        expect(p.pillars.year.ganzhi).toBe(ec.getYear());
        expect(p.pillars.month.ganzhi).toBe(ec.getMonth());
        expect(p.pillars.day.ganzhi).toBe(ec.getDay());
        expect(p.pillars.hour.ganzhi).toBe(ec.getTime());
        expect(p.pillars.year.ten_god_stem).toBe(ec.getYearShiShenGan());
        expect(p.pillars.month.ten_god_stem).toBe(ec.getMonthShiShenGan());
        expect(p.pillars.hour.ten_god_stem).toBe(ec.getTimeShiShenGan());
        expect(p.pillars.day.ten_gods_hidden).toEqual(ec.getDayShiShenZhi());
      });
});

describe('against an independent textbook oracle', () => {
  it('agrees on every instant of a sweep, in four zones, in both 子时 conventions', () => {
    const zones = ['Asia/Shanghai', 'Asia/Kuala_Lumpur', 'Europe/London', 'America/New_York'];
    let n = 0;
    for (
      let ms = Date.UTC(1950, 0, 3, 5, 7);
      ms < Date.UTC(2040, 0, 1);
      ms += 1297 * 3_600_000 + 1_234_000
    ) {
      const tz = zones[n++ % zones.length] ?? 'UTC';
      const datetime = toOffsetTimestamp(ms, tz);
      for (const late of [false, true])
        expect(
          pillarsOf(input(birth(datetime, tz)), { late_zi_next_day: late }),
          `${datetime} ${late}`,
        ).toEqual(oracle(datetime, tz, late));
    }
    expect(n).toBeGreaterThan(550);
  }, 30_000);
  it('agrees ten minutes either side of every 节 (month boundary) in 1984, 2000 and 2024', () => {
    for (const year of [1984, 2000, 2024])
      for (let k = 0; k < 12; k++) {
        const t = SearchSunLongitude((315 + 30 * k) % 360, new Date(Date.UTC(year, 0, 1)), 400);
        for (const delta of [-10, 10])
          for (const tz of ['Asia/Shanghai', 'America/Los_Angeles']) {
            const datetime = toOffsetTimestamp((t?.date.getTime() ?? 0) + delta * 60_000, tz);
            expect(pillarsOf(input(birth(datetime, tz))), datetime).toEqual(
              oracle(datetime, tz, false),
            );
          }
      }
  });
  it('changes the year exactly at 立春 (Sun at 315 degrees) for every year 1950-2039', () => {
    for (let year = 1950; year < 2040; year++) {
      const t = SearchSunLongitude(315, new Date(Date.UTC(year, 0, 1)), 90)?.date.getTime() ?? 0;
      const yearOf = (ms: number) =>
        pillarsOf(input(birth(toOffsetTimestamp(ms, 'Asia/Shanghai'), 'Asia/Shanghai'))).year;
      expect(yearOf(t - 600_000), `${year} before`).toBe(gz(year - 5, year - 5));
      expect(yearOf(t + 600_000), `${year} after`).toBe(gz(year - 4, year - 4));
    }
  });
});

describe('十神, 五行 and 藏干', () => {
  it('match the textbook relations for all 100 stem pairs', () => {
    for (let m = 0; m < 10; m++)
      for (let o = 0; o < 10; o++) {
        const rel = (Math.floor(o / 2) - Math.floor(m / 2) + 5) % 5;
        const same = m % 2 === o % 2;
        const want = [
          ['比肩', '劫财'],
          ['食神', '伤官'],
          ['偏财', '正财'],
          ['七杀', '正官'],
          ['偏印', '正印'],
        ][rel]?.[same ? 0 : 1];
        expect(tenGod(STEM[m] ?? '', STEM[o] ?? ''), `${STEM[m]}${STEM[o]}`).toBe(want);
      }
  });
  it('count 己卯 丙子 戊午 戊午: 木1 火3 土3 金0 水1, and with 藏干 木2 火5 土5 金0 水2', () => {
    const p = baziFacts(input(birth('2000-01-01T12:00:00+08:00', 'Asia/Shanghai')));
    expect(p.element_counts.visible).toEqual({ 木: 1, 火: 3, 土: 3, 金: 0, 水: 1 });
    expect(p.element_counts.with_hidden_stems).toEqual({ 木: 2, 火: 5, 土: 5, 金: 0, 水: 2 });
    expect(p.day_master).toEqual({ stem: '戊', element: '土', yin_yang: '阳' });
    expect(p.pillars.day.ten_god_stem).toBe('日主');
    expect(p.pillars.year.hidden_stems).toEqual(['乙']);
    expect(p.pillars.day.hidden_stems).toEqual(['丁', '己']);
  });
});

describe('大运 and 流年', () => {
  const b = birth('2000-01-01T12:00:00+08:00', 'Asia/Shanghai');
  it('runs backward for a yin-year man and forward for a yin-year woman, from the month pillar', () => {
    const m = baziFacts(input(b, 'male'));
    expect(m.da_yun.forward).toBe(false);
    expect(m.da_yun.cycles.map((c) => c.ganzhi)).toEqual([
      '乙亥',
      '甲戌',
      '癸酉',
      '壬申',
      '辛未',
      '庚午',
      '己巳',
      '戊辰',
      '丁卯',
      '丙寅',
    ]);
    const f = baziFacts(input(b, 'female'));
    expect(f.da_yun.forward).toBe(true);
    expect(f.da_yun.cycles.slice(0, 3).map((c) => c.ganzhi)).toEqual(['丁丑', '戊寅', '己卯']);
  });
  it('starts after birth by 3 days = 1 year from the previous 节 (大雪 1999-12-07)', () => {
    const m = baziFacts(input(b, 'male'));
    const prev = SearchSunLongitude(255, new Date(Date.UTC(1999, 10, 1)), 60)?.date.getTime() ?? 0;
    const days = (epochMs(b.datetime) - prev) / 86_400_000;
    expect(m.da_yun.start.years).toBe(Math.floor(days / 3));
    expect(m.da_yun.start_age).toBe(9);
    expect(m.da_yun.cycles[0]).toMatchObject({
      start_age: 9,
      end_age: 18,
      start_year: 2008,
      end_year: 2017,
    });
    expect(m.da_yun.cycles[1]?.start_age).toBe(19);
  });
  it('gives the 流年 of the reading year, which turns at 立春', () => {
    const june = baziFacts(input(b, 'male', '2024-06-15T12:00:00+08:00')).liu_nian;
    expect(june).toMatchObject({ year: 2024, ganzhi: '甲辰', age: 25, da_yun_index: 1 });
    expect(june.ten_god_stem).toBe(tenGod('戊', '甲'));
    const jan = baziFacts(input(b, 'male', '2024-01-15T12:00:00+08:00')).liu_nian;
    expect(jan).toMatchObject({ year: 2023, ganzhi: '癸卯' });
    const childhood = baziFacts(input(b, 'male', '2003-06-01T12:00:00+08:00')).liu_nian;
    expect(childhood).toMatchObject({ year: 2003, ganzhi: '癸未', da_yun_index: null });
    expect(
      baziFacts(input(b, 'male'), { as_of: '2010-03-01T12:00:00+08:00' }).liu_nian.ganzhi,
    ).toBe('庚寅');
  });
});

describe('not computable, never guessed', () => {
  const codeOf = (fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      return e instanceof ChartError ? e.code : String(e);
    }
    return 'no error';
  };
  it('names the missing piece', () => {
    const ok = birth('2000-01-01T12:00:00+08:00', 'Asia/Shanghai');
    expect(
      codeOf(() => baziFacts({ occurred_at: '2024-06-15T12:00:00Z', tz: 'UTC', gender: 'male' })),
    ).toBe('BIRTH_REQUIRED');
    for (const k of ['date_only', 'unknown'] as const)
      expect(codeOf(() => baziFacts(input(birth(ok.datetime, ok.tz, k))))).toBe(
        'BIRTH_TIME_UNKNOWN',
      );
    expect(codeOf(() => baziFacts(input(ok, null)))).toBe('GENDER_REQUIRED');
    expect(codeOf(() => baziFacts(input(ok, 'other')))).toBe('GENDER_UNSUPPORTED');
    expect(baziFacts(input(ok, 'other'), { gender_other_as: 'male' }).da_yun).toEqual(
      baziFacts(input(ok, 'male')).da_yun,
    );
    expect(chartApplicability('bazi', input(ok, 'other'))).toMatchObject({
      ok: false,
      code: 'GENDER_UNSUPPORTED',
    });
    expect(chartApplicability('bazi', input(ok, 'female'))).toEqual({ ok: true });
  });
  it('flags an approximate time', () => {
    const p = baziFacts(input(birth('2000-01-01T12:00:00+08:00', 'Asia/Shanghai', 'approximate')));
    expect(p.birth).toMatchObject({ time_known: 'approximate', approximate_time: true });
    expect(renderBaziBody(p, 'en')).toContain('approximate');
  });
});

describe('provider', () => {
  const i = input(birth('1990-07-01T12:00:00+01:00', 'Europe/London'), 'female');
  it('is deterministic and ends with the footer in every locale', async () => {
    const a = await computeSnapshot(baziProvider, i, {}, { now: '2026-11-05T00:00:00Z' });
    const b = await computeSnapshot(baziProvider, i, {}, { now: '2026-11-05T00:00:00Z' });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const p = await baziProvider.compute(i, {});
    for (const l of ['en', 'zh-CN', 'zh-TW'])
      expect(
        baziProvider
          .render(p, l)
          .endsWith('Computed by bazi v1. This is a calculation, not an interpretation.'),
      ).toBe(true);
    expect(baziProvider).toMatchObject({
      id: 'bazi',
      version: '1',
      appliesTo: ['entity'],
      requires: ['birth', 'gender'],
    });
  });
  it('keys the cache on every option, the birth, the gender and the library version', () => {
    const k = baziProvider.cacheKey;
    expect(k(i, {})).toBe(k(i, { late_zi_next_day: false }));
    for (const o of [
      { late_zi_next_day: true },
      { as_of: '2030-01-01T00:00:00Z' },
      { gender_other_as: 'male' as const },
    ])
      expect(k(i, o)).not.toBe(k(i, {}));
    expect(k(i, {})).not.toBe(k({ ...i, gender: 'male' }, {}));
    expect(k(i, {})).toContain('"lunar-typescript":"1.8.6"');
  });
  it('renders golden text in en, zh-CN and zh-TW', async () => {
    const p = baziFacts(i);
    const dir = join(import.meta.dirname, '../../../../fixtures/providers/golden');
    for (const l of ['en', 'zh-CN', 'zh-TW'])
      await expect(renderBaziBody(p, l)).toMatchFileSnapshot(join(dir, `bazi.${l}.md`));
  });
});
