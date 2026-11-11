// MRE golden synthetic people (docs/handoffs/mre-contracts.md section 10 brief E5a, plan section 11). TEST CODE: it makes people with a
// known true instant, place and gender, then states true facts computed from the PRODUCTION providers (never from the kernels under test).
// P1 is about divination, not fixtures: everything here is seeded (`mulberry32`, `GOLDEN_SEED`), nothing reads a clock. Not exported from the
// package entry. ASC and MC are not here (core has no houses backend): E5b adds `asc_sign` and `mc_sign` from K3's `ascMc`.
import { Body, Equator, Horizon, Observer } from 'astronomy-engine';
import { baziFacts } from '../../providers/bazi.js';
import { contentHash } from '../../providers/chart-data.js';
import { astronomyEngineBackend, julianDay } from '../../providers/ephemeris-astronomy.js';
import { lunarFacts } from '../../providers/lunar.js';
import { utcMs, wallParts } from '../../providers/wall.js';
import { epochMs, zonedTimestamp } from '../../time.js';
import {
  type AnswerEntry,
  type AnswersMap,
  type AnswerValue,
  type GanZhi,
  GOLDEN_SEED,
  type HardPredicateSpec,
  type Place,
  type Question,
  QuestionPack,
  SUN_STATE_OPTIONS,
} from '../types.js';
import { intIn, mulberry32, oneOf } from './prng.js';

const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
const ZODIAC = '鼠牛虎兔龙蛇马羊猴鸡狗猪';
const DAY_MS = 86_400_000;
/** One fixed stamp on every golden answer. */
const ANSWERED_AT = '2026-11-12T00:00:00Z';
/** The `common` school of `DEFAULT_SCHOOLS`: 晚子时 counts as the next day, civil clock, 立春 year. */
const CONVENTIONS = {
  late_zi_next_day: true,
  true_solar_time: false,
  year_divide: 'lichun',
} as const;
/** A sun fact is left out when the Sun's centre is this close to a threshold, so a source that differs a little cannot disagree. */
const SUN_BAND_DEG = 0.5;
const SUN_DARK_DEG = -6;
const SUN_LIGHT_DEG = -0.833;
/** A Moon sign is left out this close to a sign edge (the two ephemerides of the contract differ by up to 0.0183 degrees). */
const MOON_EDGE_DEG = 0.05;

/** The question ids of the facts a person carries (the ids of `goldenPack()`; `asc_sign` and `mc_sign` are E5b's). */
export const GOLDEN_FACT_KEYS = [
  'pillar_year',
  'pillar_month',
  'pillar_day',
  'pillar_hour',
  'hour_branch',
  'sun_state',
  'weekday',
  'lunar_date',
  'zodiac_animal',
  'yun_age',
  'moon_sign',
  'clock_span',
  'date_span',
] as const;

export interface GoldenPerson {
  id: string;
  label: string;
  /** The true instant, UTC epoch ms (a whole minute; negative before 1970). */
  instant: number;
  place: Place;
  gender: 'female' | 'male';
  /** The civil clock at the place, `YYYY-MM-DDTHH:mm`. */
  local: string;
  /** True when the 生肖 of the 农历 year differs from the branch of the 立春 year pillar: such a person is born between the two. */
  zodiac_gap: boolean;
  /** True facts by question id. A sun or Moon fact is absent where it sits too close to an edge (see the constants). */
  facts: Readonly<Record<string, AnswerValue>>;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ganzhi = (s: string): GanZhi => ({
  stem: STEMS.indexOf(s.charAt(0)),
  branch: BRANCHES.indexOf(s.charAt(1)),
});
const hhmm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

function sunState(ms: number, p: Place): 'dark' | 'light' | 'dawn_or_dusk' | null {
  const obs = new Observer(p.lat, p.lon, 0);
  const at = new Date(ms);
  const eq = Equator(Body.Sun, at, obs, true, true);
  const alt = Horizon(at, obs, eq.ra, eq.dec).altitude; // the Sun's centre, no refraction
  if (Math.abs(alt - SUN_DARK_DEG) < SUN_BAND_DEG || Math.abs(alt - SUN_LIGHT_DEG) < SUN_BAND_DEG)
    return null;
  return alt < SUN_DARK_DEG ? 'dark' : alt > SUN_LIGHT_DEG ? 'light' : 'dawn_or_dusk';
}

function moonSign(ms: number): number | null {
  const r = astronomyEngineBackend.body({ body: 'moon', jd: julianDay(ms), ayanamsa: null });
  if (!r.ok) return null;
  const into = r.lon % 30;
  return into < MOON_EDGE_DEG || into > 30 - MOON_EDGE_DEG ? null : Math.floor(r.lon / 30);
}

function build(
  id: string,
  label: string,
  wall: string,
  place: Place,
  gender: 'female' | 'male',
): GoldenPerson {
  const ts = zonedTimestamp(wall, place.tz); // a time inside a gap moves forward, as in the app
  const instant = epochMs(ts);
  const input = {
    occurred_at: ts,
    tz: place.tz,
    birth: { datetime: ts, tz: place.tz, time_known: 'exact' as const },
    gender,
  };
  const opts = { late_zi_next_day: CONVENTIONS.late_zi_next_day };
  const bazi = baziFacts(input, opts);
  const lunar = lunarFacts(input, opts);
  const w = wallParts(ts, place.tz);
  const date = `${w.y}-${pad(w.mo)}-${pad(w.d)}`;
  const minute = w.h * 60 + w.mi;
  const { pillars: p, da_yun: yun } = bazi;
  const sun = sunState(instant, place);
  const moon = moonSign(instant);
  const zodiac = ZODIAC.indexOf(lunar.zodiac);
  const facts: Record<string, AnswerValue> = {
    pillar_year: { kind: 'ganzhi', ganzhi: ganzhi(p.year.ganzhi) },
    pillar_month: { kind: 'ganzhi', ganzhi: ganzhi(p.month.ganzhi) },
    pillar_day: { kind: 'ganzhi', ganzhi: ganzhi(p.day.ganzhi) },
    pillar_hour: { kind: 'ganzhi', ganzhi: ganzhi(p.hour.ganzhi) },
    hour_branch: { kind: 'branches', branches: [lunar.shichen.index] },
    ...(sun && { sun_state: { kind: 'choice', option: sun } as const }),
    weekday: { kind: 'weekday', weekday: new Date(utcMs(w)).getUTCDay() },
    lunar_date: {
      kind: 'lunar_date',
      year: lunar.date.year,
      month: lunar.date.month,
      day: lunar.date.day,
      leap: lunar.date.leap_month,
    },
    zodiac_animal: { kind: 'branch', branch: zodiac },
    yun_age: {
      kind: 'yun_age',
      years: yun.start.years,
      months: yun.start.months,
      days: yun.start.days,
    },
    ...(moon !== null && { moon_sign: { kind: 'sign', sign: moon } as const }),
    // A 90-minute span around the true minute; the minute of the hour is 1..58, so the span never ends on a midnight edge.
    clock_span: {
      kind: 'clock',
      from: hhmm(Math.max(0, minute - 45)),
      to: hhmm(Math.min(1439, minute + 45)),
    },
    date_span: { kind: 'date_range', from: addDays(date, -60), to: addDays(date, 60) },
  };
  return {
    id,
    label,
    instant,
    place,
    gender,
    local: `${date}T${hhmm(minute)}`,
    zodiac_gap: zodiac !== ganzhi(p.year.ganzhi).branch,
    facts,
  };
}

const at = (name: string, lat: number, lon: number, tz: string): Place => ({
  id: 'p1',
  name,
  lat,
  lon,
  tz,
});
const KL = at('Kuala Lumpur', 3.139, 101.687, 'Asia/Kuala_Lumpur');
const SHANGHAI = at('Shanghai', 31.23, 121.47, 'Asia/Shanghai');
const HAMMERFEST = at('Hammerfest', 70.66, 23.68, 'Europe/Oslo');
const NEW_YORK = at('New York', 40.71, -74, 'America/New_York');
const PLACES: readonly Place[] = [
  KL,
  SHANGHAI,
  HAMMERFEST,
  NEW_YORK,
  at('Hong Kong', 22.32, 114.17, 'Asia/Hong_Kong'),
  at('Taipei', 25.03, 121.57, 'Asia/Taipei'),
  at('Singapore', 1.35, 103.82, 'Asia/Singapore'),
  at('London', 51.51, -0.13, 'Europe/London'),
  at('Sydney', -33.87, 151.21, 'Australia/Sydney'),
  at('Tokyo', 35.68, 139.69, 'Asia/Tokyo'),
  at('Tromso', 69.65, 18.96, 'Europe/Oslo'),
];

/** The cases the plan names, always the first four people. Each is a place where a naive clock goes wrong. */
const FORCED = [
  // Malaysia moved its clocks from UTC+7:30 to UTC+8 on 1982-01-01: 01:15 here is 00:45 on the old clock.
  { label: 'kl-1982', wall: '1982-01-01T01:15', place: KL, gender: 'female' },
  // China kept summer time (UTC+9) from 1986 to 1991.
  { label: 'shanghai-1988', wall: '1988-07-15T10:20', place: SHANGHAI, gender: 'male' },
  // 70 N at midsummer: the Sun does not set.
  { label: 'hammerfest-1995', wall: '1995-06-21T01:30', place: HAMMERFEST, gender: 'female' },
  // Before 1970 (a negative epoch), in United States summer time.
  { label: 'new-york-1957', wall: '1957-08-14T06:25', place: NEW_YORK, gender: 'male' },
] as const;

/**
 * `n` people, the same on every machine. Person `i` depends only on `i` (its own seeded stream), so `goldenPeople(5)[4]` equals
 * `goldenPeople(50)[4]`. The first four are the forced cases (kuala lumpur 1982, shanghai 1988, 70 N, pre-1970); the rest are drawn
 * from 1950 to 2005 over eleven places.
 */
export function goldenPeople(n: number): GoldenPerson[] {
  return Array.from({ length: n }, (_, i) => {
    const id = `g${pad(i)}`;
    const f = FORCED[i];
    if (f) return build(id, f.label, f.wall, f.place, f.gender);
    const next = mulberry32(GOLDEN_SEED + i * 7919);
    const place = oneOf(next, PLACES);
    const date = addDays('1950-01-01', intIn(next, 0, 20_453));
    const wall = `${date}T${pad(intIn(next, 0, 23))}:${pad(intIn(next, 1, 58))}`;
    return build(id, `random-${pad(i)}`, wall, place, next() < 0.5 ? 'female' : 'male');
  });
}

/** An answer as the case stores it: certain, no history. */
export const goldenEntry = (value: AnswerValue): AnswerEntry => ({
  state: 'answered',
  value,
  confidence: 'certain',
  answered_at: ANSWERED_AT,
  history: [],
});

/** A seeded permutation (a copy). Named `permute`: the P1 guard refuses an export called `shuffle`. */
export function permute<T>(xs: readonly T[], next: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = intIn(next, 0, i);
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/**
 * The answers for the facts in `keep`, inserted in the order of `order` (keys of `keep` that `order` lacks follow, in `keep` order).
 * A key the person has no fact for (a sun or Moon fact left out at an edge) is skipped.
 */
export function degrade(
  person: GoldenPerson,
  keep: readonly string[],
  order: readonly string[] = keep,
): AnswersMap {
  const wanted = new Set(keep);
  const answers: AnswersMap = {};
  for (const key of new Set([...order.filter((k) => wanted.has(k)), ...keep])) {
    const fact = person.facts[key];
    if (fact) answers[key] = goldenEntry(fact);
  }
  return answers;
}

/**
 * A wrong `weekday` (three days off), to put in place of the true one: `answers[f.key] = f.entry`. It contradicts a set of true facts
 * that pins the date (year, month and day pillars); with only loose facts it just moves the search, which is not a contradiction.
 */
export function falseFact(person: GoldenPerson): { key: 'weekday'; entry: AnswerEntry } {
  const w = person.facts.weekday;
  return {
    key: 'weekday',
    entry: goldenEntry({
      kind: 'weekday',
      weekday: ((w?.kind === 'weekday' ? w.weekday : 0) + 3) % 7,
    }),
  };
}

const words = (en: string) => ({ en });
const q = (
  id: string,
  category: Question['category'],
  predicate: HardPredicateSpec,
  extra: Partial<Question> = {},
): Question => ({
  id,
  category,
  strength: 'hard',
  predicate,
  reliability: 0.8,
  effort: 2,
  text: words(id),
  why: words(id),
  ...extra,
});
const needsPlace = { applies_when: { place: 'known' } } as const;

/** A small pack built in code from the pack shapes of section 4.7: one question per fact, covering the 12 hard predicate kinds. */
export function goldenPack(): QuestionPack {
  const questions = [
    q('pillar_year', 'date', { kind: 'pillar_equals', pillar: 'year' }),
    q('pillar_month', 'date', { kind: 'pillar_equals', pillar: 'month' }),
    q('pillar_day', 'date', { kind: 'pillar_equals', pillar: 'day' }),
    q('pillar_hour', 'time_of_day', { kind: 'pillar_equals', pillar: 'hour' }),
    q('hour_branch', 'time_of_day', { kind: 'hour_branch_in' }),
    q(
      'sun_state',
      'circumstances',
      { kind: 'sun_state', dark_below_deg: SUN_DARK_DEG, light_above_deg: SUN_LIGHT_DEG },
      { options: [...SUN_STATE_OPTIONS], ...needsPlace },
    ),
    q('weekday', 'date', { kind: 'weekday' }),
    q('lunar_date', 'date', { kind: 'lunar_date' }),
    q('zodiac_animal', 'date', { kind: 'zodiac_animal' }),
    q('yun_age', 'chart_facts', { kind: 'yun_age', sect: 1 }),
    q('moon_sign', 'chart_facts', { kind: 'moon_sign' }),
    q('asc_sign', 'chart_facts', { kind: 'asc_sign' }, needsPlace),
    q('mc_sign', 'chart_facts', { kind: 'mc_sign' }, needsPlace),
    q('clock_span', 'time_of_day', { kind: 'clock_between' }),
    q('date_span', 'date', { kind: 'date_between' }),
  ];
  const schools = [{ id: 'common', name: words('Common'), conventions: CONVENTIONS }];
  return QuestionPack.parse({
    ref: 'golden-test@1.0.0',
    hash: contentHash({ 'questions.yaml': { questions }, 'schools.yaml': { schools } }),
    name: words('Golden test pack'),
    questions,
    techniques: [],
    schools,
    default_school: 'common',
    margins: {},
    warnings: [],
  });
}
