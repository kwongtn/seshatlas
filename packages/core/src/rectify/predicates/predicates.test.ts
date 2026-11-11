// E1: the hard predicates against the PRODUCTION providers on seeded instants (docs/handoffs/mre-contracts.md section 10, plan section 11).
// Truth comes from `baziFacts` (through `referencePillars`), `lunarFacts`, `Yun`, `zonedTimestamp`/`toOffsetTimestamp`, astronomy-engine's
// altitude and the default ephemeris backend; the Ascendant and Midheaven come from K3's `ascMc` (core has no houses backend; K3's own
// server test holds that to the Swiss houses). Every probe is a whole second, as the kernels' boundaries are.
import { Body, Equator, Horizon, Observer } from 'astronomy-engine';
import { Solar } from 'lunar-typescript';
import { describe, expect, it } from 'vitest';
import { astronomyEngineBackend, julianDay } from '../../providers/ephemeris-astronomy.js';
import { lunarFacts } from '../../providers/lunar.js';
import { utcMs, wallParts } from '../../providers/wall.js';
import { toOffsetTimestamp } from '../../time.js';
import { ascMc } from '../angles/index.js';
import { buildTzSegments } from '../civil/index.js';
import { contains, intersect, measure, subtract, union } from '../interval/index.js';
import { BRANCHES, referencePillars, STEMS } from '../pillars/pillars.fixtures.js';
import { goldenPeople } from '../testing/golden.js';
import { intIn, mulberry32 } from '../testing/prng.js';
import {
  type AnswerValue,
  CAPABILITY_IDS,
  type Capability,
  type CivilVariant,
  HARD_PREDICATE_KINDS,
  HardPredicateSpec,
  type Interval,
  type IntervalSet,
  PREDICATE_REQUIRES,
  PREDICATE_VALUE_KINDS,
  type Precision,
  type PredicateContext,
  type SchoolVariant,
  SUN_STATE_OPTIONS,
} from '../types.js';
import {
  acceptsValue,
  DEFAULT_MARGINS,
  evaluateHard,
  inertReason,
  PredicateError,
  predicateRequires,
  resolveMargin,
} from './index.js';

const SEC = 1000;
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const utc = (s: string): number => Date.parse(s);
const iso = (t: number): string => new Date(t).toISOString();

const place = (name: string, lat: number, lon: number, tz: string) => ({
  id: 'p1',
  name,
  lat,
  lon,
  tz,
});
const KL = place('Kuala Lumpur', 3.139, 101.687, 'Asia/Kuala_Lumpur');
const SHANGHAI = place('Shanghai', 31.23, 121.47, 'Asia/Shanghai');
const NEW_YORK = place('New York', 40.71, -74, 'America/New_York');
const TROMSO = place('Tromso', 69.65, 18.96, 'Europe/Oslo');
const SINGAPORE = place('Singapore', 1.35, 103.82, 'Asia/Singapore');
type Spot = typeof KL;

// Spans with a change of clock inside: Malaysia moved to UTC+8 at the turn of 1981/82, China kept summer time 1986-91, New York.
const KL_SPAN: Interval = { start: utc('1981-06-01T00:00:00Z'), end: utc('1983-06-01T00:00:00Z') };
const SH_SPAN: Interval = { start: utc('1987-01-01T00:00:00Z'), end: utc('1989-01-01T00:00:00Z') };
const NY_SPAN: Interval = { start: utc('2019-01-01T00:00:00Z'), end: utc('2021-01-01T00:00:00Z') };
const SG_SPAN: Interval = { start: utc('2000-01-01T00:00:00Z'), end: utc('2001-07-01T00:00:00Z') };
const WITH_SPAN: [Spot, Interval][] = [
  [KL, KL_SPAN],
  [SHANGHAI, SH_SPAN],
  [NEW_YORK, NY_SPAN],
];

const TZ_RULE: CivilVariant = { id: 'tz', kind: 'tz_rule' };
const school = (id: string, over: Partial<SchoolVariant> = {}): SchoolVariant => ({
  id,
  late_zi_next_day: true,
  true_solar_time: false,
  year_divide: 'lichun',
  ...over,
});
const COMMON = school('common');
const SAME_DAY = school('same_day', { late_zi_next_day: false });
const NEW_YEAR = school('new_year', { year_divide: 'lunar_new_year' });
const SOLAR = school('solar', { true_solar_time: true });
const SCHOOLS = [COMMON, SAME_DAY, NEW_YEAR, SOLAR];

const segCache = new Map<string, ReturnType<typeof buildTzSegments>>();
const tzSegs = (tz: string, span: Interval) => {
  const key = `${tz}|${span.start}|${span.end}`;
  const hit = segCache.get(key);
  if (hit) return hit;
  const made = buildTzSegments(tz, span.start, span.end);
  segCache.set(key, made);
  return made;
};

interface Opts {
  place: Spot | null;
  span: Interval;
  civil?: CivilVariant;
  school?: SchoolVariant;
  gender?: 'female' | 'male';
  margin?: number;
  precision?: Precision;
  space?: IntervalSet;
  capabilities?: readonly Capability[];
}
function ctxOf(o: Opts): PredicateContext {
  const civil = o.civil ?? TZ_RULE;
  const sch = o.school ?? COMMON;
  return {
    variant: {
      civil: civil.id,
      school: sch.id,
      gender: o.gender ?? 'female',
      place: o.place ? 'p1' : null,
    },
    space: o.space ?? [o.span],
    place: o.place,
    civil,
    school: sch,
    segments: o.place && civil.kind === 'tz_rule' ? tzSegs(o.place.tz, o.span) : [],
    margin: o.margin ?? 0,
    precision: o.precision,
    capabilities: new Set(o.capabilities ?? CAPABILITY_IDS),
  };
}
const spec = (kind: HardPredicateSpec['kind'], extra: Record<string, unknown> = {}) =>
  HardPredicateSpec.parse({
    kind,
    ...(kind === 'pillar_equals' ? { pillar: 'day' } : {}),
    ...extra,
  });
const evalAt = (value: AnswerValue, s: HardPredicateSpec, o: Opts): IntervalSet =>
  evaluateHard(value, s, ctxOf(o)).intervals;

/** `n` whole-second instants of the span. */
function probes(next: () => number, span: Interval, n: number): number[] {
  return Array.from(
    { length: n },
    () => Math.floor((span.start + next() * (span.end - span.start)) / SEC) * SEC,
  );
}
const nearEdge = (set: IntervalSet, t: number, tol: number): boolean =>
  set.some((i) => Math.abs(i.start - t) <= tol || Math.abs(i.end - t) <= tol);

/** Every probe is in the set exactly when the production truth says so (root-found kinds skip a probe within `tol` of an edge). */
function agree(set: IntervalSet, holds: (t: number) => boolean, ts: number[], tol = 0): void {
  const bad: string[] = [];
  for (const t of ts) {
    if (tol && nearEdge(set, t, tol)) continue;
    if (contains(set, t) !== holds(t)) bad.push(iso(t));
  }
  expect(bad.slice(0, 5)).toEqual([]);
}
/** Whole-second kinds: each interval edge is where the truth turns. Edges at the span ends are the span's, not the fact's. */
function edgesTurn(
  set: IntervalSet,
  holds: (t: number) => boolean,
  span: Interval,
  max = 12,
): void {
  const bad: string[] = [];
  for (const i of set.slice(0, max)) {
    if (i.start > span.start && !(holds(i.start) && !holds(i.start - SEC)))
      bad.push(`s ${iso(i.start)}`);
    if (i.end < span.end && !(holds(i.end - SEC) && !holds(i.end))) bad.push(`e ${iso(i.end)}`);
  }
  expect(bad.slice(0, 5)).toEqual([]);
}

const wallAt = (t: number, p: Spot) => wallParts(toOffsetTimestamp(t, p.tz), p.tz);
const ganzhi = (name: string) => ({
  stem: STEMS.indexOf(name.charAt(0)),
  branch: BRANCHES.indexOf(name.charAt(1)),
});
const pillarsAt = (t: number, p: Spot, s: SchoolVariant) => referencePillars(t, p, s);
const PILLARS = ['year', 'month', 'day', 'hour'] as const;

// ------------------------------------------------------------------------------------------------ pillars, 时辰, 生肖

describe('pillar_equals', () => {
  for (const [p, span] of [WITH_SPAN[0], WITH_SPAN[1]] as [Spot, Interval][])
    for (const s of SCHOOLS)
      for (const [k, pillar] of PILLARS.entries())
        it(`${p.name}, school ${s.id}, ${pillar} pillar equals the production reading`, () => {
          const next = mulberry32(1000 + k);
          const targets = probes(next, span, 5);
          const ts = probes(next, span, 40).concat(targets);
          for (const t0 of targets) {
            const g = pillarsAt(t0, p, s)[k] ?? '';
            const holds = (t: number) => pillarsAt(t, p, s)[k] === g;
            const set = evalAt(
              { kind: 'ganzhi', ganzhi: ganzhi(g) },
              spec('pillar_equals', { pillar }),
              { place: p, span, school: s },
            );
            expect(contains(set, t0)).toBe(true);
            agree(set, holds, ts);
            edgesTurn(set, holds, span, 6);
          }
        }, 60_000);

  it('a pillar answer with no place reads the UTC+8 clock', () => {
    const next = mulberry32(7);
    for (const t0 of probes(next, SG_SPAN, 6)) {
      const g = ganzhi(pillarsAt(t0, SINGAPORE, COMMON)[2] ?? '');
      const v: AnswerValue = { kind: 'ganzhi', ganzhi: g };
      const s = spec('pillar_equals', { pillar: 'day' });
      expect(evalAt(v, s, { place: null, span: SG_SPAN })).toEqual(
        evalAt(v, s, { place: SINGAPORE, span: SG_SPAN }),
      );
    }
  });
});

describe('hour_branch_in', () => {
  for (const [p, span] of [WITH_SPAN[1], WITH_SPAN[2]] as [Spot, Interval][])
    for (const s of [COMMON, SAME_DAY, SOLAR])
      it(`${p.name}, school ${s.id}: the 时辰 of the production pillar is in the set`, () => {
        const next = mulberry32(2000);
        const ts = probes(next, span, 60);
        for (let i = 0; i < 6; i++) {
          const branches = [...new Set([intIn(next, 0, 11), intIn(next, 0, 11)])];
          const holds = (t: number) =>
            branches.includes(ganzhi(pillarsAt(t, p, s)[3] ?? '').branch);
          const set = evalAt({ kind: 'branches', branches }, spec('hour_branch_in'), {
            place: p,
            span,
            school: s,
          });
          agree(set, holds, ts);
          edgesTurn(set, holds, span, 6);
        }
      }, 60_000);
});

describe('zodiac_animal', () => {
  // The 生肖 is read on the 农历 year whatever the school's 年柱 divide, so the truth is the year pillar of the lunar_new_year reading.
  const animalAt = (t: number, p: Spot, s: SchoolVariant) =>
    ganzhi(pillarsAt(t, p, { ...s, year_divide: 'lunar_new_year' })[0] ?? '').branch;
  for (const s of [COMMON, NEW_YEAR, SOLAR])
    it(`school ${s.id}: the branch of the 农历 year`, () => {
      const [p, span] = WITH_SPAN[1] as [Spot, Interval];
      const next = mulberry32(3000);
      const ts = probes(next, span, 60);
      for (const branch of [0, 3, 7, 11, 5]) {
        const holds = (t: number) => animalAt(t, p, s) === branch;
        const set = evalAt({ kind: 'branch', branch }, spec('zodiac_animal'), {
          place: p,
          span,
          school: s,
        });
        agree(set, holds, ts);
        edgesTurn(set, holds, span);
      }
    });

  it('between 立春 and 正月初一 the common school still gets the 农历-year animal', () => {
    // 1988: 立春 is 4 February and 正月初一 is 17 February. The 年柱 is 戊辰 (Dragon) from 立春; the 农历 year is 丁卯 (Rabbit) until 17 Feb.
    const [p, span] = WITH_SPAN[1] as [Spot, Interval];
    const o = { place: p, span, school: COMMON };
    const inGap = utc('1988-02-10T12:00:00+08:00');
    expect(pillarsAt(inGap, p, COMMON)[0]).toBe('戊辰');
    const rabbit = evalAt({ kind: 'branch', branch: 3 }, spec('zodiac_animal'), o);
    const dragon = evalAt({ kind: 'branch', branch: 4 }, spec('zodiac_animal'), o);
    expect(contains(rabbit, inGap)).toBe(true);
    expect(contains(dragon, inGap)).toBe(false);
    const eve = utc('1988-02-16T23:59:59+08:00');
    const newYear = utc('1988-02-17T00:00:00+08:00');
    expect(contains(rabbit, eve)).toBe(true);
    expect(contains(rabbit, newYear)).toBe(false);
    expect(contains(dragon, eve)).toBe(false);
    expect(contains(dragon, newYear)).toBe(true);
    // The year pillar itself keeps the school's 立春 divide.
    const pillar = evalAt(
      { kind: 'ganzhi', ganzhi: ganzhi('戊辰') },
      spec('pillar_equals', { pillar: 'year' }),
      o,
    );
    expect(contains(pillar, inGap)).toBe(true);
  });

  it('a golden person born in the gap: the true instant is in the interval of their own fact', () => {
    const gap = goldenPeople(240).filter((g) => g.zodiac_gap);
    expect(gap.length).toBeGreaterThanOrEqual(3);
    for (const g of gap)
      for (const s of [COMMON, NEW_YEAR]) {
        const span: Interval = { start: g.instant - 45 * DAY, end: g.instant + 45 * DAY };
        const p = { ...g.place, id: 'p1', name: g.place.name ?? g.label };
        const set = evalAt(g.facts.zodiac_animal as AnswerValue, spec('zodiac_animal'), {
          place: p,
          span,
          school: s,
        });
        expect(contains(set, g.instant), `${g.label} ${s.id}`).toBe(true);
      }
  });
});

// ------------------------------------------------------------------------------------------------ the civil clock

describe('weekday', () => {
  for (const [p, span] of WITH_SPAN)
    it(`${p.name}: the local civil date of the production clock`, () => {
      const next = mulberry32(4000);
      const ts = probes(next, span, 80);
      for (let wd = 0; wd < 7; wd++) {
        const holds = (t: number) => new Date(utcMs(wallAt(t, p))).getUTCDay() === wd;
        agree(
          evalAt({ kind: 'weekday', weekday: wd }, spec('weekday'), { place: p, span }),
          holds,
          ts,
        );
      }
    });

  it('manual offset and local mean time move the date line', () => {
    const next = mulberry32(4001);
    const ts = probes(next, KL_SPAN, 120);
    const manual: CivilVariant = { id: 'm', kind: 'manual_offset', minutes: -300 };
    const lmt: CivilVariant = { id: 'l', kind: 'lmt' };
    const lmtSeconds = Math.round(KL.lon * 240);
    for (const wd of [0, 3, 6]) {
      agree(
        evalAt({ kind: 'weekday', weekday: wd }, spec('weekday'), {
          place: KL,
          span: KL_SPAN,
          civil: manual,
        }),
        (t) => new Date(t - 300 * MIN).getUTCDay() === wd,
        ts,
      );
      agree(
        evalAt({ kind: 'weekday', weekday: wd }, spec('weekday'), {
          place: KL,
          span: KL_SPAN,
          civil: lmt,
        }),
        (t) => new Date(t + lmtSeconds * SEC).getUTCDay() === wd,
        ts,
      );
    }
  });
});

describe('lunar_date', () => {
  const lunarAt = (t: number, p: Spot) => {
    const ts = toOffsetTimestamp(t, p.tz);
    return lunarFacts(
      {
        occurred_at: ts,
        tz: p.tz,
        birth: { datetime: ts, tz: p.tz, time_known: 'exact' },
        gender: 'female',
      },
      { late_zi_next_day: true },
    ).date;
  };
  for (const [p, span] of [WITH_SPAN[0], WITH_SPAN[1]] as [Spot, Interval][])
    it(`${p.name}: month, day, leap and year of the production 农历 date`, () => {
      const next = mulberry32(5000);
      const ts = probes(next, span, 80);
      for (const t0 of probes(next, span, 5)) {
        const d = lunarAt(t0, p);
        for (const withYear of [false, true])
          for (const withLeap of [false, true]) {
            const value: AnswerValue = {
              kind: 'lunar_date',
              month: d.month,
              day: d.day,
              ...(withYear ? { year: d.year } : {}),
              ...(withLeap ? { leap: d.leap_month } : {}),
            };
            const holds = (t: number) => {
              const x = lunarAt(t, p);
              return (
                x.month === d.month &&
                x.day === d.day &&
                (!withYear || x.year === d.year) &&
                (!withLeap || x.leap_month === d.leap_month)
              );
            };
            const set = evalAt(value, spec('lunar_date'), { place: p, span });
            expect(contains(set, t0)).toBe(true);
            agree(set, holds, ts.concat(t0));
          }
      }
    });
});

describe('lunar_date, the leap month', () => {
  // 1982 has a 闰四月: the 10th day of the 4th month falls twice in the Kuala Lumpur span.
  it('leap true is the 闰月 only, leap false the ordinary month only, no flag either', () => {
    const noons: number[] = [];
    for (let t = KL_SPAN.start; t < KL_SPAN.end; t += DAY) noons.push(t + 12 * HOUR);
    const flag = (t: number) => {
      const ts = toOffsetTimestamp(t, KL.tz);
      return lunarFacts(
        {
          occurred_at: ts,
          tz: KL.tz,
          birth: { datetime: ts, tz: KL.tz, time_known: 'exact' },
          gender: 'female',
        },
        {},
      ).date;
    };
    const days = noons.filter((t) => flag(t).month === 4 && flag(t).day === 10);
    expect(days.map((t) => flag(t).leap_month).sort()).toEqual([false, false, true]);
    for (const leap of [true, false, undefined]) {
      const v: AnswerValue = {
        kind: 'lunar_date',
        month: 4,
        day: 10,
        ...(leap === undefined ? {} : { leap }),
      };
      const set = evalAt(v, spec('lunar_date'), { place: KL, span: KL_SPAN });
      const bad = noons.filter((t) => {
        const x = flag(t);
        return (
          contains(set, t) !==
          (x.month === 4 && x.day === 10 && (leap === undefined || x.leap_month === leap))
        );
      });
      expect(bad.map(iso)).toEqual([]);
    }
  });
});

describe('clock_between', () => {
  const secondOfDay = (t: number, p: Spot) => {
    const w = wallAt(t, p);
    return w.h * 3600 + w.mi * 60 + w.s;
  };
  const hhmm = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  for (const [p, span] of WITH_SPAN)
    it(`${p.name}: the production wall clock, spans, a span across midnight and a single minute`, () => {
      const next = mulberry32(6000);
      const ts = probes(next, span, 100);
      for (let i = 0; i < 8; i++) {
        const a = intIn(next, 0, 1439);
        const b = i === 0 ? (a + 600) % 1440 : intIn(next, 0, 1439); // case 0 may run across midnight
        if (a === b) continue;
        const holds = (t: number) => {
          const s = secondOfDay(t, p);
          return a < b ? s >= a * 60 && s < b * 60 : s >= a * 60 || s < b * 60;
        };
        agree(
          evalAt({ kind: 'clock', from: hhmm(a), to: hhmm(b) }, spec('clock_between'), {
            place: p,
            span,
          }),
          holds,
          ts,
        );
      }
      const m = intIn(next, 0, 1439);
      agree(
        evalAt({ kind: 'clock', from: hhmm(m) }, spec('clock_between'), { place: p, span }),
        (t) => Math.floor(secondOfDay(t, p) / 60) === m,
        ts.concat(probes(next, span, 100).map((t) => t - (t % DAY) + m * MIN)),
      );
    });
});

describe('date_between', () => {
  /** Local date `YYYY-MM-DD` by civil variant. */
  const dateOf = (t: number, p: Spot, civil: CivilVariant): string =>
    civil.kind === 'tz_rule'
      ? (({ y, mo, d }) =>
          `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`)(
          wallAt(t, p),
        )
      : new Date(
          t +
            (civil.kind === 'manual_offset' ? civil.minutes * MIN : Math.round(p.lon * 240) * SEC),
        )
          .toISOString()
          .slice(0, 10);
  const CIVILS: CivilVariant[] = [
    TZ_RULE,
    { id: 'm', kind: 'manual_offset', minutes: 420 },
    { id: 'l', kind: 'lmt' },
  ];
  for (const [p, span] of WITH_SPAN.slice(0, 2) as [Spot, Interval][])
    for (const civil of CIVILS)
      it(`${p.name}, civil ${civil.kind}: date_range, year_range and age_now on the local civil date`, () => {
        const next = mulberry32(7000);
        const ts = probes(next, span, 120);
        const cases: { value: AnswerValue; holds: (d: string) => boolean }[] = [
          {
            value: { kind: 'date_range', from: '1987-03-10', to: '1988-02-29' },
            holds: (d) => d >= '1987-03-10' && d <= '1988-02-29',
          },
          {
            value: { kind: 'date_range', from: '1982-08-01', to: '1982-08-01' },
            holds: (d) => d === '1982-08-01',
          },
          {
            value: { kind: 'year_range', from_year: 1988, to_year: 1988 },
            holds: (d) => d.startsWith('1988'),
          },
          {
            value: { kind: 'year_range', from_year: 1981, to_year: 1982 },
            holds: (d) => d.startsWith('1981') || d.startsWith('1982'),
          },
          {
            // Age 3 on 1991-03-01: born after 1987-03-01 and on or before 1988-03-01.
            value: { kind: 'age_now', years: 3, as_of: '1991-03-01' },
            holds: (d) => d > '1987-03-01' && d <= '1988-03-01',
          },
          {
            // 29 February as_of: the leap day of 1988 is a real day.
            value: { kind: 'age_now', years: 4, as_of: '1988-02-29' },
            holds: (d) => d > '1983-02-28' && d <= '1984-02-29',
          },
        ];
        for (const c of cases) {
          const set = evalAt(c.value, spec('date_between'), { place: p, span, civil });
          agree(
            set,
            (t) => c.holds(dateOf(t, p, civil)),
            ts.concat(probes(mulberry32(7001), span, 60)),
          );
        }
      });
});

// ------------------------------------------------------------------------------------------------ 起运

describe('yun_age', () => {
  const CHINA_MS = 8 * HOUR;
  const printed = (t: number, gender: 'female' | 'male', sect: 1 | 2) => {
    const w = new Date(t + CHINA_MS);
    const y = Solar.fromYmdHms(
      w.getUTCFullYear(),
      w.getUTCMonth() + 1,
      w.getUTCDate(),
      w.getUTCHours(),
      w.getUTCMinutes(),
      w.getUTCSeconds(),
    )
      .getLunar()
      .getEightChar()
      .getYun(gender === 'male' ? 1 : 0, sect);
    return { years: y.getStartYear(), months: y.getStartMonth(), days: y.getStartDay() };
  };
  const age = (a: { years: number; months: number; days: number }) =>
    a.years * 360 + a.months * 30 + a.days;
  for (const gender of ['female', 'male'] as const)
    for (const sect of [1, 2] as const)
      for (const sch of [COMMON, NEW_YEAR])
        it(`${gender}, sect ${sect}, school ${sch.id}: the printed 起运 of the library, from real pillar segments`, () => {
          const next = mulberry32(8000 + sect);
          const span = SH_SPAN;
          const ts = probes(next, span, 400);
          for (const t0 of probes(next, span, 4)) {
            const want = printed(t0, gender, sect);
            const set = evalAt({ kind: 'yun_age', ...want }, spec('yun_age', { sect }), {
              place: SHANGHAI,
              span,
              gender,
              school: sch,
            });
            expect(contains(set, t0)).toBe(true);
            agree(set, (t) => age(printed(t, gender, sect)) === age(want), ts);
          }
        }, 60_000);

  it('needs no place and does not read the civil clock', () => {
    const t0 = utc('1988-05-17T03:20:00Z');
    const want = printed(t0, 'male', 1);
    const s = spec('yun_age', { sect: 1 });
    const v: AnswerValue = { kind: 'yun_age', ...want };
    expect(evalAt(v, s, { place: null, span: SH_SPAN, gender: 'male' })).toEqual(
      evalAt(v, s, { place: NEW_YORK, span: SH_SPAN, gender: 'male', school: SOLAR }),
    );
  });
});

// ------------------------------------------------------------------------------------------------ the sky

describe('sun_state', () => {
  const altitude = (t: number, p: Spot): number => {
    const obs = new Observer(p.lat, p.lon, 0);
    const at = new Date(t);
    const eq = Equator(Body.Sun, at, obs, true, true);
    return Horizon(at, obs, eq.ra, eq.dec).altitude; // the Sun's centre, no refraction
  };
  const stateOf = (alt: number) => (alt < -6 ? 'dark' : alt > -0.833 ? 'light' : 'dawn_or_dusk');
  const cases: [Spot, Interval][] = [
    [KL, { start: utc('1990-03-01T00:00:00Z'), end: utc('1990-03-20T00:00:00Z') }],
    [NEW_YORK, { start: utc('2019-12-01T00:00:00Z'), end: utc('2019-12-20T00:00:00Z') }],
    [TROMSO, { start: utc('2019-05-10T00:00:00Z'), end: utc('2019-06-05T00:00:00Z') }],
    [TROMSO, { start: utc('2019-11-20T00:00:00Z'), end: utc('2019-12-10T00:00:00Z') }],
  ];
  for (const [p, span] of cases)
    for (const state of SUN_STATE_OPTIONS)
      it(`${p.name} ${iso(span.start).slice(0, 10)}, ${state}: the Sun's altitude`, () => {
        const ts = probes(mulberry32(9000), span, 300).filter((t) => {
          const a = altitude(t, p);
          return Math.abs(a + 6) > 0.03 && Math.abs(a + 0.833) > 0.03;
        });
        const set = evalAt({ kind: 'choice', option: state }, spec('sun_state'), {
          place: p,
          span,
        });
        agree(set, (t) => stateOf(altitude(t, p)) === state, ts);
      });

  it('uses the thresholds of the spec', () => {
    const span = cases[0]?.[1] as Interval;
    const wide = evalAt(
      { kind: 'choice', option: 'dark' },
      spec('sun_state', { dark_below_deg: -12 }),
      { place: KL, span },
    );
    const narrow = evalAt(
      { kind: 'choice', option: 'dark' },
      spec('sun_state', { dark_below_deg: -6 }),
      { place: KL, span },
    );
    expect(measure(wide)).toBeLessThan(measure(narrow));
  });
});

describe('moon_sign', () => {
  const lon = (t: number) => {
    const r = astronomyEngineBackend.body({ body: 'moon', jd: julianDay(t), ayanamsa: null });
    if (!r.ok) throw new Error('moon');
    return r.lon;
  };
  it('the sign of the default ephemeris backend, with no place and on either clock', () => {
    const ts = probes(mulberry32(10_000), NY_SPAN, 300).filter((t) => {
      const into = lon(t) % 30;
      return into > 0.01 && into < 29.99;
    });
    for (const sign of [0, 4, 11]) {
      const set = evalAt({ kind: 'sign', sign }, spec('moon_sign'), { place: null, span: NY_SPAN });
      agree(set, (t) => Math.floor(lon(t) / 30) === sign, ts, 2 * SEC);
    }
  });
});

describe('asc_sign and mc_sign', () => {
  for (const [p, span] of [WITH_SPAN[0], WITH_SPAN[2]] as [Spot, Interval][])
    for (const body of ['asc', 'mc'] as const)
      it(`${p.name}: the sign of ${body} of the angle kernel`, () => {
        const ts = probes(mulberry32(11_000), span, 300);
        for (const sign of [1, 6, 10]) {
          const set = evalAt({ kind: 'sign', sign }, spec(`${body}_sign`), { place: p, span });
          agree(
            set,
            (t) => {
              const a = ascMc(t, p.lat, p.lon);
              return Math.floor((body === 'asc' ? (a.asc ?? -1) : a.mc) / 30) === sign;
            },
            ts,
            2 * SEC,
          );
        }
      });
});

// ------------------------------------------------------------------------------------------------ margins and precision

describe('margin and precision', () => {
  // One winter day in Shanghai (UTC+8, no summer time in January 2021).
  const day: Interval = { start: utc('2021-01-09T16:00:00Z'), end: utc('2021-01-10T16:00:00Z') };
  const at = (h: number, m = 0, s = 0) => day.start + h * HOUR + m * MIN + s * SEC;
  const clock: AnswerValue = { kind: 'clock', from: '08:00', to: '09:00' };

  it('clock: the margin is minutes, the precision half its width, and they add', () => {
    const run = (o: Partial<Opts>) =>
      evalAt(clock, spec('clock_between'), { place: SHANGHAI, span: day, ...o });
    expect(run({})).toEqual([{ start: at(8), end: at(9) }]);
    expect(run({ margin: 15 })).toEqual([{ start: at(7, 45), end: at(9, 15) }]);
    expect(run({ precision: '15min' })).toEqual([{ start: at(7, 52, 30), end: at(9, 7, 30) }]);
    expect(run({ precision: '60min' })).toEqual([{ start: at(7, 30), end: at(9, 30) }]);
    expect(run({ precision: 'exact' })).toEqual([{ start: at(8), end: at(9) }]);
    expect(run({ margin: 15, precision: '15min' })).toEqual([
      { start: at(7, 37, 30), end: at(9, 22, 30) },
    ]);
    // A date precision means nothing for a clock time.
    expect(run({ precision: 'year' })).toEqual([{ start: at(8), end: at(9) }]);
  });

  it('date_between: the margin is days, the precision half its width', () => {
    const wide: Interval = { start: utc('2020-01-01T00:00:00Z'), end: utc('2022-06-01T00:00:00Z') };
    const civil: CivilVariant = { id: 'm', kind: 'manual_offset', minutes: 480 };
    const v: AnswerValue = { kind: 'date_range', from: '2021-03-10', to: '2021-03-12' };
    const run = (o: Partial<Opts>) =>
      evalAt(v, spec('date_between'), { place: SHANGHAI, span: wide, civil, ...o });
    const local = (d: string) => utc(`${d}T00:00:00Z`) - 8 * HOUR;
    expect(run({})).toEqual([{ start: local('2021-03-10'), end: local('2021-03-13') }]);
    expect(run({ margin: 1 })).toEqual([{ start: local('2021-03-09'), end: local('2021-03-14') }]);
    expect(run({ precision: 'day' })).toEqual(run({}));
    expect(run({ precision: 'month' })).toEqual([
      { start: local('2021-03-10') - 15 * DAY, end: local('2021-03-13') + 15 * DAY },
    ]);
    const year = run({ precision: 'year' })[0] as Interval;
    expect(year.start).toBe(local('2021-03-10') - 182.5 * DAY);
    expect(year.end).toBe(local('2021-03-13') + 182.5 * DAY);
    // Not a time precision.
    expect(run({ precision: '60min' })).toEqual(run({}));
  });

  it('sun_state: the margin is minutes on each edge', () => {
    // Kuala Lumpur then ran on UTC+7:30: the Sun is up from about 23:25Z to 11:35Z, inside this span.
    const span: Interval = { start: utc('1990-03-01T14:00:00Z'), end: utc('1990-03-02T20:00:00Z') };
    const base = evalAt({ kind: 'choice', option: 'light' }, spec('sun_state'), {
      place: KL,
      span,
    });
    const wide = evalAt({ kind: 'choice', option: 'light' }, spec('sun_state'), {
      place: KL,
      span,
      margin: 20,
    });
    expect(base).toHaveLength(1);
    expect(wide).toEqual([
      { start: (base[0] as Interval).start - 20 * MIN, end: (base[0] as Interval).end + 20 * MIN },
    ]);
  });

  it('weekday, pillar, lunar date, 生肖, 起运, Moon and angles: a margin only ever adds', () => {
    const span = SH_SPAN;
    const t0 = utc('1988-05-17T03:20:00Z');
    const day3 = ganzhi(pillarsAt(t0, SHANGHAI, COMMON)[2] ?? '');
    const cases: [HardPredicateSpec, AnswerValue, number][] = [
      [spec('weekday'), { kind: 'weekday', weekday: 2 }, 1],
      [spec('pillar_equals', { pillar: 'day' }), { kind: 'ganzhi', ganzhi: day3 }, 1],
      [spec('hour_branch_in'), { kind: 'branches', branches: [6] }, 30],
      [spec('lunar_date'), { kind: 'lunar_date', month: 4, day: 2 }, 1],
      [spec('zodiac_animal'), { kind: 'branch', branch: 4 }, 15],
      [spec('yun_age', { sect: 2 }), { kind: 'yun_age', years: 3, months: 6, days: 0 }, 3],
      [spec('moon_sign'), { kind: 'sign', sign: 3 }, 1],
      [spec('asc_sign'), { kind: 'sign', sign: 3 }, 2],
      [spec('mc_sign'), { kind: 'sign', sign: 3 }, 2],
    ];
    for (const [s, v, margin] of cases) {
      const base = evalAt(v, s, { place: SHANGHAI, span });
      const wide = evalAt(v, s, { place: SHANGHAI, span, margin });
      expect(subtract(base, wide), s.kind).toEqual([]);
      // The 起运 cell of a margin under ten 起运 days on sect 1 is the exception, and this case is sect 2.
      expect(measure(wide), s.kind).toBeGreaterThan(measure(base));
    }
  });
});

describe('resolveMargin', () => {
  const pack = {
    schools: [
      {
        id: 'a',
        name: { en: 'A' },
        conventions: {
          late_zi_next_day: true,
          true_solar_time: false,
          year_divide: 'lichun' as const,
        },
        margins: { clock_between: 7 },
      },
      {
        id: 'b',
        name: { en: 'B' },
        conventions: {
          late_zi_next_day: true,
          true_solar_time: false,
          year_divide: 'lichun' as const,
        },
      },
    ],
    margins: { clock_between: 9, weekday: 2 },
  };
  it('certain is 0, guess is null, think_so looks in the preset, then the pack, then the engine', () => {
    expect(resolveMargin('clock_between', 'certain', pack, { id: 'a' })).toBe(0);
    expect(resolveMargin('clock_between', undefined, pack, { id: 'a' })).toBe(0);
    expect(resolveMargin('clock_between', 'guess', pack, { id: 'a' })).toBeNull();
    expect(resolveMargin('clock_between', 'think_so', pack, { id: 'a' })).toBe(7);
    expect(resolveMargin('clock_between', 'think_so', pack, { id: 'b' })).toBe(9);
    expect(resolveMargin('clock_between', 'think_so', pack, { id: 'zzz' })).toBe(9);
    expect(resolveMargin('weekday', 'think_so', pack, { id: 'a' })).toBe(2);
    expect(resolveMargin('moon_sign', 'think_so', pack, { id: 'a' })).toBe(
      DEFAULT_MARGINS.moon_sign,
    );
    expect(resolveMargin('moon_sign', 'think_so', { schools: [], margins: {} }, { id: 'a' })).toBe(
      1,
    );
  });
  it('the engine default names every kind with a positive number', () => {
    expect(Object.keys(DEFAULT_MARGINS).sort()).toEqual([...HARD_PREDICATE_KINDS].sort());
    for (const k of HARD_PREDICATE_KINDS) expect(DEFAULT_MARGINS[k]).toBeGreaterThan(0);
  });
});

// ------------------------------------------------------------------------------------------------ values, capabilities, the space

describe('acceptsValue and predicateRequires', () => {
  const samples: AnswerValue[] = [
    { kind: 'choice', option: 'dark' },
    { kind: 'ganzhi', ganzhi: { stem: 0, branch: 0 } },
    { kind: 'branches', branches: [1] },
    { kind: 'branch', branch: 1 },
    { kind: 'sign', sign: 1 },
    { kind: 'weekday', weekday: 1 },
    { kind: 'lunar_date', month: 1, day: 1 },
    { kind: 'yun_age', years: 1, months: 1, days: 1 },
    { kind: 'clock', from: '10:00' },
    { kind: 'date_range', from: '1990-01-01', to: '1990-01-02' },
    { kind: 'year_range', from_year: 1990, to_year: 1991 },
    { kind: 'age_now', years: 30, as_of: '2026-01-01' },
    { kind: 'event', category: 'marriage', date: '2010' },
    { kind: 'text', text: 'x' },
  ];
  it('accepts exactly the value kinds of the table', () => {
    for (const kind of HARD_PREDICATE_KINDS)
      for (const v of samples) {
        const kinds: readonly string[] = PREDICATE_VALUE_KINDS[kind];
        expect(acceptsValue(spec(kind), v), `${kind} ${v.kind}`).toBe(kinds.includes(v.kind));
      }
  });
  it('sun_state takes only the three options', () => {
    expect(acceptsValue(spec('sun_state'), { kind: 'choice', option: 'dawn_or_dusk' })).toBe(true);
    expect(acceptsValue(spec('sun_state'), { kind: 'choice', option: 'noon' })).toBe(false);
  });
  it('predicateRequires is the table', () => {
    for (const kind of HARD_PREDICATE_KINDS)
      expect(predicateRequires(spec(kind))).toEqual(PREDICATE_REQUIRES[kind]);
  });
});

describe('what evaluateHard refuses', () => {
  const code = (f: () => unknown) => {
    try {
      f();
    } catch (e) {
      if (e instanceof PredicateError) return e.code;
      throw e;
    }
    return null;
  };
  const o: Opts = { place: SHANGHAI, span: SH_SPAN };

  it('a value kind or option the predicate does not take', () => {
    expect(
      code(() =>
        evalAt({ kind: 'weekday', weekday: 1 }, spec('pillar_equals', { pillar: 'day' }), o),
      ),
    ).toBe('value_refused');
    expect(code(() => evalAt({ kind: 'text', text: 'Tuesday' }, spec('weekday'), o))).toBe(
      'value_refused',
    );
    expect(code(() => evalAt({ kind: 'choice', option: 'noon' }, spec('sun_state'), o))).toBe(
      'value_refused',
    );
    expect(
      code(() =>
        evalAt({ kind: 'event', category: 'marriage', date: '2010' }, spec('date_between'), o),
      ),
    ).toBe('value_refused');
  });

  it('a capability the context lacks, for each kind that needs one', () => {
    for (const kind of HARD_PREDICATE_KINDS) {
      const need = PREDICATE_REQUIRES[kind][0];
      if (!need) continue;
      const v: AnswerValue = sampleValue(kind);
      const without = CAPABILITY_IDS.filter((c) => c !== need);
      expect(
        code(() =>
          evalAt(v, spec(kind, kind === 'pillar_equals' ? { pillar: 'day' } : {}), {
            ...o,
            capabilities: without,
          }),
        ),
        kind,
      ).toBe('missing_capability');
    }
  });

  it('a variant without a place for the Sun, the angles and 真太阳时; the Ascendant at 70 N', () => {
    const none = { ...o, place: null };
    expect(code(() => evalAt({ kind: 'choice', option: 'dark' }, spec('sun_state'), none))).toBe(
      'no_place',
    );
    expect(code(() => evalAt({ kind: 'sign', sign: 1 }, spec('asc_sign'), none))).toBe('no_place');
    expect(code(() => evalAt({ kind: 'sign', sign: 1 }, spec('mc_sign'), none))).toBe('no_place');
    expect(
      code(() =>
        evalAt({ kind: 'branch', branch: 1 }, spec('zodiac_animal'), { ...none, school: SOLAR }),
      ),
    ).toBe('no_place');
    expect(
      code(() =>
        evalAt({ kind: 'branches', branches: [1] }, spec('hour_branch_in'), {
          ...none,
          school: SOLAR,
        }),
      ),
    ).toBe('no_place');
    const polar = {
      place: TROMSO,
      span: { start: utc('2019-06-01T00:00:00Z'), end: utc('2019-06-03T00:00:00Z') },
    };
    expect(code(() => evalAt({ kind: 'sign', sign: 1 }, spec('asc_sign'), polar))).toBe(
      'polar_latitude',
    );
    expect(evalAt({ kind: 'sign', sign: 1 }, spec('mc_sign'), polar).length).toBeGreaterThan(0);
  });

  it('inertReason names the same cases without computing', () => {
    expect(inertReason(spec('asc_sign'), { place: TROMSO, school: COMMON })).toBe('polar_latitude');
    expect(inertReason(spec('asc_sign'), { place: SHANGHAI, school: COMMON })).toBeNull();
    expect(inertReason(spec('sun_state'), { place: null, school: COMMON })).toBe('no_place');
    expect(
      inertReason(spec('pillar_equals', { pillar: 'day' }), { place: null, school: SOLAR }),
    ).toBe('no_place');
    expect(
      inertReason(spec('pillar_equals', { pillar: 'day' }), { place: null, school: COMMON }),
    ).toBeNull();
    expect(inertReason(spec('weekday'), { place: null, school: SOLAR })).toBeNull();
    expect(inertReason(spec('moon_sign'), { place: null, school: SOLAR })).toBeNull();
  });
});

/** A value each kind takes. */
function sampleValue(kind: HardPredicateSpec['kind']): AnswerValue {
  switch (kind) {
    case 'pillar_equals':
      return { kind: 'ganzhi', ganzhi: { stem: 0, branch: 0 } };
    case 'hour_branch_in':
      return { kind: 'branches', branches: [3] };
    case 'sun_state':
      return { kind: 'choice', option: 'dark' };
    case 'weekday':
      return { kind: 'weekday', weekday: 2 };
    case 'lunar_date':
      return { kind: 'lunar_date', month: 2, day: 3 };
    case 'zodiac_animal':
      return { kind: 'branch', branch: 3 };
    case 'yun_age':
      return { kind: 'yun_age', years: 3, months: 0, days: 0 };
    case 'moon_sign':
    case 'asc_sign':
    case 'mc_sign':
      return { kind: 'sign', sign: 3 };
    case 'clock_between':
      return { kind: 'clock', from: '10:00' };
    case 'date_between':
      return { kind: 'year_range', from_year: 1988, to_year: 1988 };
  }
}

describe('the search space', () => {
  it('an empty space has nothing, and a result never leaves the space', () => {
    const o: Opts = { place: SHANGHAI, span: SH_SPAN };
    expect(
      evaluateHard({ kind: 'weekday', weekday: 1 }, spec('weekday'), ctxOf({ ...o, space: [] }))
        .intervals,
    ).toEqual([]);
    const space: IntervalSet = [
      { start: utc('1987-02-01T00:00:00Z'), end: utc('1987-02-20T00:00:00Z') },
      { start: utc('1987-09-05T00:00:00Z'), end: utc('1987-09-06T00:00:00Z') },
      { start: utc('1988-06-01T12:00:00Z'), end: utc('1988-06-30T00:00:00Z') },
    ];
    for (const kind of HARD_PREDICATE_KINDS) {
      const s = spec(kind, kind === 'pillar_equals' ? { pillar: 'day' } : {});
      const v = sampleValue(kind);
      // With no margin the hull does not matter. A margin cannot reach past the hull of the space it is given (see evaluate.ts).
      expect(evalAt(v, s, { ...o, space }), kind).toEqual(intersect(evalAt(v, s, o), space));
      const inside = evalAt(v, s, { ...o, margin: 1, space });
      expect(subtract(inside, space), kind).toEqual([]);
      expect(subtract(inside, evalAt(v, s, { ...o, margin: 1 })), kind).toEqual([]);
    }
  });

  it('is deterministic', () => {
    const a = evalAt({ kind: 'sign', sign: 2 }, spec('asc_sign'), { place: KL, span: KL_SPAN });
    expect(
      evalAt({ kind: 'sign', sign: 2 }, spec('asc_sign'), { place: KL, span: KL_SPAN }),
    ).toEqual(a);
    expect(union(a, a)).toEqual(a);
  });
});
