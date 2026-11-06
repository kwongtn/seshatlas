import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { epochMs, wallClock, zonedTimestamp } from '../time.js';
import { lunarFacts, lunarMonthOf } from './lunar.js';
import { renderLunarBody } from './lunar-render.js';
import { lunarProvider } from './registry.js';

interface Case {
  name: string;
  at: string;
  tz: string;
  late_zi_next_day?: boolean;
  lunar: [number, number, number, boolean, string, string];
  zodiac: string;
  ganzhi: [string, string, string, string];
  shichen: number;
  current: [string, string];
  next: [string, string];
  sources: string[];
}
const fixture = parse(
  readFileSync(join(import.meta.dirname, '../../../../fixtures/providers/lunar.yaml'), 'utf8'),
) as { sources: Record<string, string>; cases: Case[] };

const TOLERANCE_MS = 60_000;

function expectTerm(
  actual: { name: string; at: string },
  [name, when]: [string, string],
  tz: string,
) {
  expect(actual.name).toBe(name);
  if (when.length === 10) expect(wallClock(actual.at, tz).slice(0, 10)).toBe(when);
  else {
    const want = epochMs(zonedTimestamp(when.replace(' ', 'T'), tz));
    expect(Math.abs(epochMs(actual.at) - want)).toBeLessThanOrEqual(TOLERANCE_MS);
    expect(actual.at).toMatch(/[+-]\d{2}:\d{2}$/);
    expect(actual.at.slice(-6)).toBe(zonedTimestamp(when.replace(' ', 'T'), tz).slice(-6));
  }
}

const input = (c: Case) => ({ occurred_at: c.at, tz: c.tz });
const opts = (c: Case) => ({ late_zi_next_day: c.late_zi_next_day ?? false });

describe('lunar fixtures (verified against HKO, NAOJ and Liu; see fixtures/providers/lunar.yaml)', () => {
  it('every case cites known sources', () => {
    expect(fixture.cases.length).toBeGreaterThanOrEqual(12);
    for (const c of fixture.cases)
      for (const s of c.sources) expect(fixture.sources[s], `${c.name}: ${s}`).toMatch(/^https:/);
  });

  for (const c of fixture.cases)
    it(c.name, () => {
      const p = lunarFacts(input(c), opts(c));
      const [year, month, day, leap, month_name, day_name] = c.lunar;
      expect(p.date).toEqual({ year, month, day, leap_month: leap, month_name, day_name });
      expect(p.zodiac).toBe(c.zodiac);
      const [y, m, d, h] = c.ganzhi;
      expect(p.ganzhi).toEqual({ year: y, month: m, day: d, hour: h });
      expect(p.shichen.index).toBe(c.shichen);
      expect(p.shichen.branch).toBe(h.slice(1));
      expectTerm(p.solar_term.current, c.current, c.tz);
      expectTerm(p.solar_term.next, c.next, c.tz);
      expect(p.civil_date).toBe(wallClock(c.at, c.tz).slice(0, 10));
      expect(p.options.late_zi_next_day).toBe(c.late_zi_next_day ?? false);
      expect(lunarMonthOf(c.at, c.tz)).toEqual({ year, month, leap });
    });
});

describe('late_zi_next_day', () => {
  const at = { occurred_at: '2026-02-16T23:59:59+08:00', tz: 'Asia/Kuala_Lumpur' };
  it('defaults to false and changes only the day 干支', () => {
    const off = lunarFacts(at);
    const on = lunarFacts(at, { late_zi_next_day: true });
    expect(off.options.late_zi_next_day).toBe(false);
    expect({ ...on, ganzhi: { ...on.ganzhi, day: off.ganzhi.day }, options: off.options }).toEqual(
      off,
    );
    expect([off.ganzhi.day, on.ganzhi.day]).toEqual(['辛酉', '壬戌']);
  });
  it('has no effect outside 23:00–23:59', () => {
    const noon = { ...at, occurred_at: '2026-02-16T00:30:00+08:00' };
    expect(lunarFacts(noon, { late_zi_next_day: true }).ganzhi).toEqual(lunarFacts(noon).ganzhi);
  });
  it('enters the cache key', () => {
    expect(lunarProvider.cacheKey(at, {})).not.toBe(
      lunarProvider.cacheKey(at, { late_zi_next_day: true }),
    );
    expect(lunarProvider.cacheKey(at, {})).toBe(
      lunarProvider.cacheKey(at, { late_zi_next_day: false }),
    );
  });
});

describe('time zones', () => {
  const original = process.env.TZ;
  afterEach(() => {
    process.env.TZ = original;
  });

  it('does not depend on the machine time zone', () => {
    const baseline = fixture.cases.map((c) => lunarFacts(input(c), opts(c)));
    for (const tz of ['America/Los_Angeles', 'Pacific/Kiritimati', 'UTC']) {
      process.env.TZ = tz;
      expect(fixture.cases.map((c) => lunarFacts(input(c), opts(c)))).toEqual(baseline);
    }
  });

  it('writes 节气 times in the reading zone across a DST change', () => {
    // 春分 2026 is 2026-03-20 22:46 HKT (HKO), after New York moved to EDT on 2026-03-08.
    const p = lunarFacts({ occurred_at: '2026-03-01T12:00:00-05:00', tz: 'America/New_York' });
    expect(p.solar_term.next.name).toBe('惊蛰');
    const later = lunarFacts({ occurred_at: '2026-03-10T12:00:00-04:00', tz: 'America/New_York' });
    expect(later.solar_term.next.name).toBe('春分');
    expect(later.solar_term.next.at.slice(-6)).toBe('-04:00');
    expect(
      Math.abs(epochMs(later.solar_term.next.at) - epochMs('2026-03-20T22:46:00+08:00')),
    ).toBeLessThanOrEqual(TOLERANCE_MS);
  });

  it('rejects an unknown zone or a timestamp without offset', () => {
    expect(() => lunarFacts({ occurred_at: '2026-02-17T12:00:00+08:00', tz: 'Mars/Base' })).toThrow(
      RangeError,
    );
    expect(() => lunarFacts({ occurred_at: '2026-02-17T12:00:00', tz: 'UTC' })).toThrow(RangeError);
  });
});

describe('lunarMonthOf', () => {
  it('agrees with lunarFacts on every 3rd day from 2019 to 2034', () => {
    const start = Date.UTC(2019, 0, 1);
    for (let day = 0; day < 16 * 366; day += 3) {
      const at = `${new Date(start + day * 86_400_000).toISOString().slice(0, 10)}T12:00:00+08:00`;
      const { date } = lunarFacts({ occurred_at: at, tz: 'Asia/Kuala_Lumpur' });
      expect(lunarMonthOf(at, 'Asia/Kuala_Lumpur'), at).toEqual({
        year: date.year,
        month: date.month,
        leap: date.leap_month,
      });
    }
  });
});

describe('render', () => {
  const p = lunarFacts({ occurred_at: '2023-03-22T12:00:00+08:00', tz: 'Asia/Kuala_Lumpur' });

  it('zh-CN keeps the terms as written', () => {
    expect(renderLunarBody(p, 'zh-CN')).toBe(
      '农历癸卯年闰二月初一 · 干支：癸卯年 乙卯月 己卯日 庚午时 · 生肖兔 · 午时（6） · 节气：春分（2023-03-21 05:24 起），下一个清明（2023-04-05 09:13）',
    );
  });

  it('zh-TW writes the same terms in Traditional characters', () => {
    expect(renderLunarBody(p, 'zh-TW')).toBe(
      '農曆癸卯年閏二月初一 · 干支：癸卯年 乙卯月 己卯日 庚午時 · 生肖兔 · 午時（6） · 節氣：春分（2023-03-21 05:24 起），下一個清明（2023-04-05 09:13）',
    );
  });

  it('en glosses the terms', () => {
    expect(renderLunarBody(p, 'en')).toBe(
      'Chinese calendar: 癸卯 year (Rabbit), leap month 2 (闰二月), day 1 (初一) · Ganzhi: year 癸卯, month 乙卯, day 己卯, hour 庚午 · Shichen 午 (6) · Solar term 春分 (Spring Equinox) 2023-03-21 05:24 (started), next 清明 (Pure Brightness) 2023-04-05 09:13',
    );
  });

  it('ends with the provider footer and mentions the late 子 setting only when on', () => {
    const text = lunarProvider.render(p, 'en');
    expect(text.split('\n')).toHaveLength(2);
    expect(text.split('\n')[1]).toBe(
      'Computed by lunar v1.0. This is a calculation, not an interpretation.',
    );
    expect(text).not.toContain('late 子');
    const late = lunarFacts(
      { occurred_at: '2023-03-22T12:00:00+08:00', tz: 'Asia/Kuala_Lumpur' },
      { late_zi_next_day: true },
    );
    expect(renderLunarBody(late, 'en')).toContain('late 子 hour counts as the next day');
    expect(renderLunarBody(late, 'zh-CN')).toContain('晚子时按次日');
  });
});
