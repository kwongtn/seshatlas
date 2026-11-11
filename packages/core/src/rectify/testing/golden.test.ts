import { Body, Equator, Horizon, Observer, SearchRiseSet, SunPosition } from 'astronomy-engine';
import { Solar } from 'lunar-typescript';
import { describe, expect, it } from 'vitest';
import { moonFacts, ZODIAC_SIGNS } from '../../providers/moon.js';
import { wallParts } from '../../providers/wall.js';
import { toOffsetTimestamp, tzOffsetMinutes } from '../../time.js';
import {
  AnswersMap,
  GOLDEN_SEED,
  HARD_PREDICATE_KINDS,
  PREDICATE_VALUE_KINDS,
  QuestionPack,
} from '../types.js';
import {
  degrade,
  falseFact,
  GOLDEN_FACT_KEYS,
  type GoldenPerson,
  goldenPack,
  goldenPeople,
  permute,
} from './golden.js';
import { mulberry32 } from './prng.js';

const STEM = '甲乙丙丁戊己庚辛壬癸';
const BRANCH = '子丑寅卯辰巳午未申酉戌亥';
const gz = (stem: number, branch: number) =>
  `${STEM[((stem % 10) + 10) % 10]}${BRANCH[((branch % 12) + 12) % 12]}`;
const ganzhiOf = (s: string) => ({
  stem: STEM.indexOf(s[0] ?? ''),
  branch: BRANCH.indexOf(s[1] ?? ''),
});
const DAY = 86_400_000;
/** The same instant on the UTC+8 clock the Chinese calendar is defined on (not Shanghai's, which had summer time in 1988). */
const china8 = (ms: number) => {
  const d = new Date(ms + 8 * 3_600_000);
  return {
    y: d.getUTCFullYear(),
    mo: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    h: d.getUTCHours(),
    mi: d.getUTCMinutes(),
    s: d.getUTCSeconds(),
  };
};

/** Textbook pillars from the Sun's longitude and the Julian day number, independent of lunar-typescript (as in bazi.test.ts). */
function oracle(p: GoldenPerson) {
  const ts = toOffsetTimestamp(p.instant, p.place.tz);
  const lon = SunPosition(new Date(p.instant)).elon;
  const china = china8(p.instant);
  const year = china.y - (china.mo <= 2 && lon >= 270 && lon < 315 ? 1 : 0); // before 立春 the year is still the last
  const yearStem = (((year - 4) % 10) + 10) % 10;
  const m = Math.floor(((((lon - 315) % 360) + 360) % 360) / 30); // 0 = 寅 month
  const w = wallParts(ts, p.place.tz);
  const dayIdx = (Math.round(Date.UTC(w.y, w.mo - 1, w.d) / DAY) + 2_440_588 + 49) % 60;
  const day = w.h === 23 ? (dayIdx + 1) % 60 : dayIdx; // 晚子时 counts as the next day
  const hourBranch = w.h === 23 ? 0 : Math.floor((w.h + 1) / 2);
  return {
    year: gz(yearStem, year - 4),
    month: gz(((yearStem % 5) * 2 + 2 + m) % 10, 2 + m),
    day: gz(day, day),
    hour: gz(((day % 10) % 5) * 2 + hourBranch, hourBranch),
    hourBranch,
    weekday: (((Math.round(Date.UTC(w.y, w.mo - 1, w.d) / DAY) + 4) % 7) + 7) % 7, // 1970-01-01 was a Thursday
    w,
  };
}

/** Whether the Sun is up, from `SearchRiseSet` alone (the next set before the next rise), polar days by refracted altitude. */
function sunIsUp(p: GoldenPerson): boolean {
  const obs = new Observer(p.place.lat, p.place.lon, 0);
  const from = new Date(p.instant);
  const rise = SearchRiseSet(Body.Sun, obs, 1, from, 2)?.date.getTime() ?? Infinity;
  const set = SearchRiseSet(Body.Sun, obs, -1, from, 2)?.date.getTime() ?? Infinity;
  if (rise === Infinity && set === Infinity) {
    const eq = Equator(Body.Sun, from, obs, true, true);
    return Horizon(from, obs, eq.ra, eq.dec, 'normal').altitude > 0;
  }
  return set < rise;
}

describe('goldenPeople', () => {
  const people = goldenPeople(40);

  it('is deterministic: the same seed gives the same people, and person i does not depend on n', () => {
    expect(JSON.stringify(goldenPeople(40))).toBe(JSON.stringify(people));
    expect(goldenPeople(6)[5]).toEqual(people[5]);
    expect(new Set(people.map((p) => p.id)).size).toBe(40);
    expect(new Set(people.map((p) => p.instant)).size).toBe(40);
    expect(GOLDEN_SEED).toBe(20_261_106);
  });

  it('holds the forced cases first: Kuala Lumpur 1982, Shanghai 1988, 70 N, pre-1970', () => {
    const [kl, sh, polar, old] = people;
    expect(kl?.place.tz).toBe('Asia/Kuala_Lumpur');
    expect(kl?.local.startsWith('1982-01-01')).toBe(true);
    expect(tzOffsetMinutes('Asia/Kuala_Lumpur', kl?.instant ?? 0)).toBe(480); // after the 7:30 -> 8:00 change
    expect(sh?.local.startsWith('1988-07')).toBe(true);
    expect(tzOffsetMinutes('Asia/Shanghai', sh?.instant ?? 0)).toBe(540); // summer time
    expect(polar?.place.lat).toBeGreaterThanOrEqual(70);
    expect(polar?.facts.sun_state).toEqual({ kind: 'choice', option: 'light' });
    expect(old?.instant).toBeLessThan(0);
  });

  it('stamps the true clock: whole minutes, minute of the hour 1..58, local text equals the instant', () => {
    for (const p of people) {
      expect(Math.abs(p.instant % 60_000)).toBe(0);
      const w = wallParts(toOffsetTimestamp(p.instant, p.place.tz), p.place.tz);
      expect(w.mi).toBeGreaterThanOrEqual(1);
      expect(w.mi).toBeLessThanOrEqual(58);
      expect(p.local).toBe(
        `${w.y}-${String(w.mo).padStart(2, '0')}-${String(w.d).padStart(2, '0')}T${String(w.h).padStart(2, '0')}:${String(w.mi).padStart(2, '0')}`,
      );
    }
  });

  it('has every fact equal to its provider', () => {
    let sun = 0;
    let moon = 0;
    for (const p of people) {
      const o = oracle(p);
      const ts = toOffsetTimestamp(p.instant, p.place.tz);
      expect(p.facts.pillar_year).toEqual({ kind: 'ganzhi', ganzhi: ganzhiOf(o.year) });
      expect(p.facts.pillar_month).toEqual({ kind: 'ganzhi', ganzhi: ganzhiOf(o.month) });
      expect(p.facts.pillar_day).toEqual({ kind: 'ganzhi', ganzhi: ganzhiOf(o.day) });
      expect(p.facts.pillar_hour).toEqual({ kind: 'ganzhi', ganzhi: ganzhiOf(o.hour) });
      expect(p.facts.hour_branch).toEqual({ kind: 'branches', branches: [o.hourBranch] });
      expect(p.facts.weekday).toEqual({ kind: 'weekday', weekday: o.weekday });

      // The library directly: 农历 date, 生肖, 起运.
      const lunar = Solar.fromYmdHms(o.w.y, o.w.mo, o.w.d, o.w.h, o.w.mi, o.w.s).getLunar();
      expect(p.facts.lunar_date).toEqual({
        kind: 'lunar_date',
        year: lunar.getYear(),
        month: Math.abs(lunar.getMonth()),
        day: lunar.getDay(),
        leap: lunar.getMonth() < 0,
      });
      expect(p.facts.zodiac_animal).toEqual({
        kind: 'branch',
        branch: '鼠牛虎兔龙蛇马羊猴鸡狗猪'.indexOf(lunar.getYearShengXiao()),
      });
      const china = china8(p.instant);
      const yun = Solar.fromYmdHms(china.y, china.mo, china.d, china.h, china.mi, china.s)
        .getLunar()
        .getEightChar()
        .getYun(p.gender === 'male' ? 1 : 0, 1);
      expect(p.facts.yun_age).toEqual({
        kind: 'yun_age',
        years: yun.getStartYear(),
        months: yun.getStartMonth(),
        days: yun.getStartDay(),
      });
      expect(p.zodiac_gap).toBe(
        (p.facts.zodiac_animal as { branch: number }).branch !== ganzhiOf(o.year).branch,
      );

      // The clock and date spans contain the truth.
      const [h = 0, mi = 0] = p.local.slice(11).split(':').map(Number);
      const clock = p.facts.clock_span as { from: string; to: string };
      const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
      expect(minutes(clock.from)).toBeLessThanOrEqual(h * 60 + mi);
      expect(minutes(clock.to)).toBeGreaterThanOrEqual(h * 60 + mi);
      const span = p.facts.date_span as { from: string; to: string };
      expect(span.from < p.local.slice(0, 10) && p.local.slice(0, 10) < span.to).toBe(true);

      // The Sun: `SearchRiseSet` says up or down, and the twilight facts are never "up".
      const state = p.facts.sun_state;
      if (state?.kind === 'choice') {
        sun++;
        expect(sunIsUp(p)).toBe(state.option === 'light');
      }
      // The Moon: the app's own moon provider names the same sign.
      const sign = p.facts.moon_sign;
      if (sign?.kind === 'sign') {
        moon++;
        expect(ZODIAC_SIGNS[sign.sign]).toBe(
          moonFacts({ occurred_at: ts, tz: p.place.tz }).moon_sign,
        );
      }
    }
    // Facts left out at an edge are rare.
    expect(sun).toBeGreaterThan(30);
    expect(moon).toBeGreaterThan(34);
  });
});

describe('degrade, permute, falseFact, goldenPack', () => {
  const [person = goldenPeople(1)[0] as GoldenPerson] = goldenPeople(1);

  it('gives valid answers for a subset, in the order asked', () => {
    const a = degrade(person, ['weekday', 'pillar_day', 'nope'], ['pillar_day', 'weekday']);
    expect(Object.keys(a)).toEqual(['pillar_day', 'weekday']);
    expect(Object.keys(degrade(person, ['weekday', 'pillar_day'], ['pillar_day']))).toEqual([
      'pillar_day',
      'weekday',
    ]);
    const all = degrade(person, GOLDEN_FACT_KEYS);
    expect(AnswersMap.safeParse(all).success).toBe(true);
    expect(Object.keys(all).length).toBeGreaterThanOrEqual(GOLDEN_FACT_KEYS.length - 2);
    expect(all.weekday).toMatchObject({ state: 'answered', confidence: 'certain', history: [] });
  });

  it('permutes with a seed and never changes the input', () => {
    const xs = [...GOLDEN_FACT_KEYS];
    const a = permute(xs, mulberry32(7));
    expect(a).toEqual(permute(xs, mulberry32(7)));
    expect([...a].sort()).toEqual([...xs].sort());
    expect(a).not.toEqual(xs);
    expect(xs).toEqual([...GOLDEN_FACT_KEYS]);
  });

  it('makes a false fact that differs from the true one', () => {
    const f = falseFact(person);
    expect(f.key).toBe('weekday');
    expect(f.entry.value).not.toEqual(person.facts.weekday);
    expect(f.entry.value?.kind).toBe('weekday');
  });

  it('builds a pack that parses, covers the 12 hard kinds, and fits every fact', () => {
    const pack = goldenPack();
    expect(QuestionPack.safeParse(pack).success).toBe(true);
    expect(pack.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(new Set(pack.questions.map((q) => q.predicate.kind))).toEqual(
      new Set(HARD_PREDICATE_KINDS),
    );
    for (const p of goldenPeople(6)) {
      for (const [key, value] of Object.entries(p.facts)) {
        const question = pack.questions.find((x) => x.id === key);
        expect(question, key).toBeDefined();
        const kinds: readonly string[] =
          PREDICATE_VALUE_KINDS[question?.predicate.kind as keyof typeof PREDICATE_VALUE_KINDS];
        expect(kinds).toContain(value.kind);
        if (value.kind === 'choice') expect(question?.options).toContain(value.option);
      }
    }
  });
});
