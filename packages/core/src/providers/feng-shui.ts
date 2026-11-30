// The Feng Shui facts of an entity (SPEC §12.14, MM.7), in up to three blocks: `kua` (the Kua number of a birth year and a gender,
// its trigram, its group and the eight mansions by compass point), `flying_stars` (the base, mountain and water plates of a
// property from a facing in degrees and a period) and `annual` (the annual star and its plate, the palace of the star 5, the Tai
// Sui, the Three Killings and, for a date, the monthly star, for a year or date the person typed). Names and numbers only:
// nothing says what a direction, a mansion, a star, a mountain, a period or a year means (P2). The arithmetic is
// `feng-shui-kernel.ts`; the tables are the chart-data pack's (`chart-data-feng-shui.ts`, P4). A block that cannot be computed
// is `{ status: 'unavailable', reason }`, never a guess. The calendar library supplies the instants of 立春 and the month of a date
// and nothing else; the stars of a year and of a month are arithmetic, and the library's nine-star classes are never imported.
import { epochMs } from '../time.js';
import { calendar } from './bazi.js';
import {
  ChartError,
  type ChartErrorCode,
  civilDateOf,
  FENG_SHUI_CHECK,
  LIB_VERSIONS,
  requireBirthDate,
  requireGender,
} from './chart.js';
import { type I18nName, pickSchool } from './chart-data.js';
import {
  type Compass,
  type FengShuiChartData,
  FS_YEAR_BOUNDARIES,
  type FsKillings,
  type FsMansions,
  type FsMountains,
  type FsPeriods,
  type FsSchool,
  type FsStars,
  type FsYearBoundary,
  hasFengShuiData,
  parseFengShuiData,
} from './chart-data-feng-shui.js';
import { annualOf, flyingOf, kuaOf, monthOf, periodOfYear } from './feng-shui-kernel.js';
import { lunarOf } from './lunar.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { chinaWall, fromChinaWall, utcMs, type Wall, wallParts } from './wall.js';

export const FENG_SHUI = { id: 'feng-shui', version: '1' } as const;

/** Why a block is not there: the lower-case code of the error that would have been thrown, as the page words it. */
export type FengShuiMissing =
  | 'birth_missing'
  | 'gender_missing'
  | 'gender_unsupported'
  | 'birth_time_unknown'
  | 'facing_missing'
  | 'period_missing'
  | 'date_out_of_range'
  | 'target_required';
export type FengShuiUnavailable = { status: 'unavailable'; reason: FengShuiMissing };

const REASON: Partial<Record<ChartErrorCode, FengShuiMissing>> = {
  BIRTH_REQUIRED: 'birth_missing',
  GENDER_REQUIRED: 'gender_missing',
  GENDER_UNSUPPORTED: 'gender_unsupported',
  BIRTH_TIME_UNKNOWN: 'birth_time_unknown',
  FACING_REQUIRED: 'facing_missing',
  PERIOD_REQUIRED: 'period_missing',
  DATE_OUT_OF_RANGE: 'date_out_of_range',
  TARGET_REQUIRED: 'target_required',
};

export type FengShuiKua =
  | {
      status: 'ok';
      /** The 立春 year (or lunar year) the Kua number is read from. */
      year: number;
      year_boundary: FsYearBoundary;
      raw: number;
      number: number;
      converted: boolean;
      trigram: string;
      group: string;
      mansions: { id: string; direction: Compass }[];
    }
  | FengShuiUnavailable;
export type FengShuiPlate = { centre: number; direction: 'forward' | 'reverse' };
export type FengShuiFlying =
  | {
      status: 'ok';
      /** `reading` is always `compass`: the facing is as measured, with no correction for magnetic declination. */
      facing: { degrees: number; mountain: string; palace: string; reading: 'compass' };
      sitting: { mountain: string; palace: string };
      period: { number: number; source: 'typed' | 'date' };
      mountain_plate: FengShuiPlate;
      water_plate: FengShuiPlate;
      /** The nine palaces in the drawing order of the pack (South at the top). */
      palaces: { palace: string; base: number; mountain: number; water: number }[];
    }
  | FengShuiUnavailable;
export type FengShuiPosition = { branch: string; mountain: string; palace: string };
export type FengShuiAnnual =
  | {
      status: 'ok';
      target: string;
      year: number;
      centre_star: number;
      palaces: { palace: string; star: number }[];
      star_5_palace: string;
      tai_sui: FengShuiPosition;
      three_killings: ({ id: string } & FengShuiPosition)[];
      /** For a date only: the month of the year (1 is 寅) and its plate. */
      month?: {
        index: number;
        branch: string;
        centre_star: number;
        palaces: { palace: string; star: number }[];
      };
    }
  | FengShuiUnavailable;
/** A name in the languages of the payload (a pack key's name, never a meaning). */
export type FengShuiName = { en: string; 'zh-CN'?: string; 'zh-TW'?: string };
/**
 * The names, by pack key, of the keys the payload uses, so that a stored payload renders without the pack. The exception is
 * `mountain` (SPEC §12.14, R-7.2): all 24 in the order of the circle from North (子 first) whenever a mountain is used, else `{}`;
 * the position of a key, counted from 1, is the number of the mountain (the loader refuses a pack in another order).
 */
export type FengShuiLabels = {
  mansion: Record<string, FengShuiName>;
  trigram: Record<string, FengShuiName>;
  group: Record<string, FengShuiName>;
  mountain: Record<string, FengShuiName>;
  branch: Record<string, FengShuiName>;
  killing: Record<string, FengShuiName>;
  /** The star names by number. */
  star: Record<string, FengShuiName>;
  /** The compass point of each palace id (`centre` for the middle one). */
  palace: Record<string, string>;
};

/** Keys in the order of SPEC §12.14; `approximate_time` is an addition (the flag a render needs, §12.4) and `labels` is last. */
export type FengShuiPayload = {
  kua: FengShuiKua;
  flying_stars: FengShuiFlying;
  annual: FengShuiAnnual;
  library: Record<string, string>;
  options: { year_boundary: FsYearBoundary; target: string | null; school: string };
  /** `pack` is `id@version` of the pack the data came from (null when the caller gave none). */
  pack: { pack: string | null; hash: string; school: string };
  /** `time_known: approximate`: computed, the hour-dependent parts may be wrong. */
  approximate_time: boolean;
  labels: FengShuiLabels;
};

// ---- the pack ----

const parsed = new WeakMap<object, FengShuiChartData | null>();

/** The pack's data of a call: undefined without a pack of this adapter, null when it is invalid (parsed once per object). */
function load(files: ProviderOptions['chart_data']): FengShuiChartData | null | undefined {
  if (!files || !hasFengShuiData(files)) return undefined; // another adapter's data in a shared bag is not ours
  if (!parsed.has(files)) parsed.set(files, parseFengShuiData(files).data);
  return parsed.get(files);
}

/** The pack of a call, or a typed refusal: with no library behind it, no pack means no tables. */
export function fengShuiData(files: ProviderOptions['chart_data']): FengShuiChartData {
  const d = load(files);
  if (d === undefined)
    throw new ChartError(
      'CHART_DATA_INVALID',
      'The Feng Shui chart-data pack is not installed or not enabled.',
    );
  if (d === null)
    throw new ChartError('CHART_DATA_INVALID', 'The Feng Shui chart-data pack is not valid.');
  return d;
}

const own = <T>(o: Record<string, T>, k: string): T | undefined =>
  Object.hasOwn(o, k) ? o[k] : undefined;

export interface FengShuiTarget {
  text: string;
  year: number;
  /** The date typed, or null for a year. */
  date: { y: number; m: number; d: number } | null;
}
export interface FengShuiResolved {
  school: FsSchool;
  year_boundary: FsYearBoundary;
  /** The target the person typed; there is no default. */
  target: FengShuiTarget | null;
}

const badOption = (what: string) =>
  new ChartError('OPTION_INVALID', `${what} is not one of the values this chart accepts.`);

function isRealDate(y: number, m: number, d: number) {
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d); // setUTCFullYear keeps years 0-99 literal, unlike Date.UTC
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/**
 * The options a call resolves to: a value the person set beats the school's, which beats the built-in default (`lichun`). The
 * `target` has no default: absent (or blank) is no target. A value the code or the pack does not hold is `OPTION_INVALID` with a
 * fixed sentence that echoes nothing; a school it lacks is `SCHOOL_UNKNOWN`.
 */
export function resolveFengShuiOptions(
  data: FengShuiChartData,
  opts: ProviderOptions,
): FengShuiResolved {
  const yb = opts.year_boundary;
  if (yb !== undefined && !(FS_YEAR_BOUNDARIES as readonly unknown[]).includes(yb))
    throw badOption('year_boundary');
  if (opts.target !== undefined && typeof opts.target !== 'string') throw badOption('target');
  const typed = (opts.target ?? '').trim();
  let target: FengShuiTarget | null = null;
  if (typed) {
    const m = /^(\d{4})(?:-(\d{2})-(\d{2}))?$/.exec(typed);
    if (!m) throw badOption('target');
    const date = m[2] ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
    if (date && !isRealDate(date.y, date.m, date.d)) throw badOption('target');
    target = { text: typed, year: Number(m[1]), date };
  }
  const school = pickSchool(data, opts.school);
  if (school === undefined)
    throw new ChartError('SCHOOL_UNKNOWN', 'The chart-data pack has no school with that id.');
  if (school === null)
    throw new ChartError('CHART_DATA_INVALID', 'The Feng Shui chart-data pack has no school.');
  return { school, year_boundary: yb ?? school.conventions.year_boundary ?? 'lichun', target };
}

// ---- the calendar (the library gives instants of 立春 and the month of a date, nothing else) ----

const outOfRange = (what: string) =>
  new ChartError(
    'DATE_OUT_OF_RANGE',
    `${what} The Feng Shui chart is computed for the dates 1582-10-15 to 2400-12-31 only.`,
  );
/** Dates as `YYYYMMDD`: the Gregorian calendar from its start in 1582 to the end of 2400. */
const FIRST_DAY = 15_821_015;
const LAST_DAY = 24_001_231;
const dayNumber = (y: number, m: number, d: number) => y * 10_000 + m * 100 + d;
const inSupported = (y: number, m: number, d: number) => {
  const n = dayNumber(y, m, d);
  return n >= FIRST_DAY && n <= LAST_DAY;
};

/** 立春 of a Gregorian year on the library's UTC+8 clock. A plain memo of a pure function, bounded by the supported years. */
const LI_CHUN = new Map<number, Wall>();
function liChunOf(y: number): Wall {
  let hit = LI_CHUN.get(y);
  if (!hit) {
    const s = lunarOf({ y, mo: 6, d: 15, h: 12, mi: 0, s: 0 }).getJieQiTable().立春;
    if (!s) throw new RangeError('The Chinese calendar library has no 立春 for this year.');
    hit = {
      y: s.getYear(),
      mo: s.getMonth(),
      d: s.getDay(),
      h: s.getHour(),
      mi: s.getMinute(),
      s: s.getSecond(),
    };
    LI_CHUN.set(y, hit);
  }
  return hit;
}

const timeKnown = (b: { time_known: string }) =>
  b.time_known !== 'date_only' && b.time_known !== 'unknown';

/** The year of a birth: a number, or the two candidates when the date is the 立春 day and the time of day is not known. */
type YearRead = { year: number } | { candidates: [number, number] };

function yearOfBirth(
  birth: NonNullable<ProviderInput['birth']>,
  boundary: FsYearBoundary,
): YearRead {
  const civil = civilDateOf(birth);
  if (boundary === 'lunar_new_year') {
    // The lunar year of the date: the instant on a UTC+8 clock when the time is known, else the civil date as typed.
    const w = timeKnown(birth)
      ? chinaWall(birth.datetime)
      : { y: civil.y, mo: civil.m, d: civil.d, h: 12, mi: 0, s: 0 };
    return { year: lunarOf(w).getYear() };
  }
  if (timeKnown(birth)) {
    const y = chinaWall(birth.datetime).y;
    const li = liChunOf(y);
    return { year: epochMs(birth.datetime) < utcMs(li) - 8 * 3_600_000 ? y - 1 : y };
  }
  // No time of day: the civil date as typed against the civil date of 立春 in the birth's own zone.
  const li = liChunOf(civil.y);
  const at = wallParts(fromChinaWall(li, birth.tz), birth.tz);
  const a = dayNumber(civil.y, civil.m, civil.d);
  const b = dayNumber(at.y, at.mo, at.d);
  if (a === b) return { candidates: [civil.y - 1, civil.y] };
  return { year: a < b ? civil.y - 1 : civil.y };
}

function checkBirthRange(birth: NonNullable<ProviderInput['birth']>) {
  const c = civilDateOf(birth);
  if (!inSupported(c.y, c.m, c.d)) throw outOfRange('The birth is outside the supported dates.');
}

const dayUnknown = () =>
  new ChartError(
    'BIRTH_TIME_UNKNOWN',
    'The birth date is the day the year changes at 立春: the time of day is needed to say which year it belongs to; it is not computed from a guess.',
  );

// ---- the blocks ----

type Tables = {
  mansions: FsMansions;
  mountains: FsMountains;
  stars: FsStars;
  periods: FsPeriods;
  killings: FsKillings;
};

function tablesOf(data: FengShuiChartData, school: FsSchool): Tables {
  const t = {
    mansions: own(data.mansions, school.mansions),
    mountains: own(data.mountains, school.mountains),
    stars: own(data.stars, school.stars),
    periods: own(data.periods, school.periods),
    killings: own(data.killings, school.killings),
  };
  if (!t.mansions || !t.mountains || !t.stars || !t.periods || !t.killings)
    throw new ChartError('CHART_DATA_INVALID', 'The school names a table the pack lacks.');
  return t as Tables;
}

/** The names of the keys a payload uses. */
type Used = {
  mansion: Set<string>;
  trigram: Set<string>;
  group: Set<string>;
  mountain: Set<string>;
  branch: Set<string>;
  killing: Set<string>;
  star: Set<number>;
  palace: Set<string>;
};
const usedNone = (): Used => ({
  mansion: new Set(),
  trigram: new Set(),
  group: new Set(),
  mountain: new Set(),
  branch: new Set(),
  killing: new Set(),
  star: new Set(),
  palace: new Set(),
});

function kuaBlock(
  input: ProviderInput,
  opts: ProviderOptions,
  o: FengShuiResolved,
  t: Tables,
  used: Used,
): Extract<FengShuiKua, { status: 'ok' }> {
  const birth = requireBirthDate(input);
  const gender = requireGender(input, opts);
  checkBirthRange(birth);
  const y = calendar(() => yearOfBirth(birth, o.year_boundary));
  if ('candidates' in y) throw dayUnknown();
  const k = kuaOf(t.mansions, y.year, gender);
  for (const m of k.mansions) used.mansion.add(m.id);
  used.trigram.add(k.trigram);
  used.group.add(k.group);
  return {
    status: 'ok',
    year: y.year,
    year_boundary: o.year_boundary,
    raw: k.raw,
    number: k.number,
    converted: k.converted,
    trigram: k.trigram,
    group: k.group,
    mansions: k.mansions,
  };
}

function periodOfBirth(birth: NonNullable<ProviderInput['birth']>, t: FsPeriods): number {
  checkBirthRange(birth);
  const y = calendar(() => yearOfBirth(birth, 'lichun'));
  if ('year' in y) return periodOfYear(t, y.year);
  // The 立春 day without a time: the period is known only when the two years either side of the instant are in the same period.
  const [a, b] = y.candidates.map((x) => periodOfYear(t, x)) as [number, number];
  if (a !== b) throw dayUnknown();
  return a;
}

function flyingBlock(
  input: ProviderInput,
  t: Tables,
  used: Used,
): Extract<FengShuiFlying, { status: 'ok' }> {
  const p = input.property;
  const degrees = p?.facing_degrees;
  if (degrees === undefined || degrees === null)
    throw new ChartError('FACING_REQUIRED', 'This chart needs the facing of the property.');
  if (typeof degrees !== 'number' || !Number.isFinite(degrees) || degrees < 0 || degrees >= 360)
    throw badOption('The facing');
  let period: { number: number; source: 'typed' | 'date' };
  const typed = p?.period;
  if (typed !== undefined && typed !== null) {
    if (!Number.isInteger(typed) || typed < 1 || typed > 9) throw badOption('The period');
    period = { number: typed, source: 'typed' };
  } else {
    if (!input.birth)
      throw new ChartError(
        'PERIOD_REQUIRED',
        'This chart needs the period: type it, or the date the property began.',
      );
    period = { number: periodOfBirth(input.birth, t.periods), source: 'date' };
  }
  const f = flyingOf(t, degrees, period.number);
  const plate = (x: typeof f.mountain) => ({ centre: x.centre, direction: x.direction });
  used.mountain.add(f.facing.id).add(f.sitting.id);
  used.star.add(f.mountain.centre).add(f.water.centre);
  for (const q of t.stars.palaces) used.palace.add(q.id);
  return {
    status: 'ok',
    facing: { degrees, mountain: f.facing.id, palace: f.facing.palace, reading: 'compass' },
    sitting: { mountain: f.sitting.id, palace: f.sitting.palace },
    period,
    mountain_plate: plate(f.mountain),
    water_plate: plate(f.water),
    palaces: t.stars.grid.map((palace) => ({
      palace,
      base: f.base[palace] as number,
      mountain: f.mountain.cells[palace] as number,
      water: f.water.cells[palace] as number,
    })),
  };
}

/** The month (1 is 寅, which begins at 立春) of a date, by the 節 dates at day level: the month turns at 00:00 of the 節 date. */
const MONTH_BRANCH = '子丑寅卯辰巳午未申酉戌亥';
function monthIndexOf(d: { y: number; m: number; d: number }): number {
  const gz = lunarOf({ y: d.y, mo: d.m, d: d.d, h: 0, mi: 0, s: 0 }).getMonthInGanZhi();
  const b = MONTH_BRANCH.indexOf(gz.charAt(1));
  if (b < 0) throw new RangeError('The Chinese calendar library gave no month.');
  return ((b - 2 + 12) % 12) + 1;
}

function annualBlock(
  o: FengShuiResolved,
  t: Tables,
  used: Used,
): Extract<FengShuiAnnual, { status: 'ok' }> {
  const target = o.target;
  if (!target)
    throw new ChartError(
      'TARGET_REQUIRED',
      'The annual stars need a year or a date to be typed. There is no default.',
    );
  let year = target.year;
  let month: ReturnType<typeof monthOf> | null = null;
  const d = target.date;
  if (d) {
    if (!inSupported(d.y, d.m, d.d)) throw outOfRange('The target is outside the supported dates.');
    // The year turns at 00:00 of the date of 立春 (a typed date has no time of day).
    const index = calendar(() => {
      const li = liChunOf(d.y);
      year = dayNumber(d.y, d.m, d.d) < dayNumber(li.y, li.mo, li.d) ? d.y - 1 : d.y;
      return monthIndexOf(d);
    });
    month = monthOf(t.stars, year, index);
  } else if (year < 1583 || year > 2400)
    throw outOfRange('The target is outside the supported dates.');
  const a = annualOf(t, year);
  const rows = (cells: Record<string, number>) =>
    t.stars.grid.map((palace) => ({ palace, star: cells[palace] as number }));
  used.star.add(a.centre_star);
  for (const q of t.stars.palaces) used.palace.add(q.id);
  const place = (x: FengShuiPosition) => {
    used.branch.add(x.branch);
    used.mountain.add(x.mountain);
  };
  place(a.tai_sui);
  for (const k of a.three_killings) {
    place(k);
    used.killing.add(k.id);
  }
  if (month) {
    used.branch.add(month.branch);
    used.star.add(month.centre_star);
  }
  return {
    status: 'ok',
    target: target.text,
    year,
    centre_star: a.centre_star,
    palaces: rows(a.cells),
    star_5_palace: a.star_5_palace,
    tai_sui: a.tai_sui,
    three_killings: a.three_killings,
    ...(month && {
      month: {
        index: month.index,
        branch: month.branch,
        centre_star: month.centre_star,
        palaces: rows(month.cells),
      },
    }),
  };
}

type Attempt<T> = { block: T } | { error: ChartError; block: FengShuiUnavailable };
/** A block, or the typed reason it is not there. An error that is not a missing or unreadable input (an option, the pack) goes on up. */
function attempt<T extends { status: 'ok' }>(read: () => T): Attempt<T> {
  try {
    return { block: read() };
  } catch (e) {
    const reason = e instanceof ChartError ? REASON[e.code] : undefined;
    if (e instanceof ChartError && reason)
      return { error: e, block: { status: 'unavailable', reason } };
    throw e;
  }
}

/** A pack name as the payload carries it: English, and Chinese in the two scripts when the pack gives it (`zh` serves both). */
function nameOf(n: I18nName): FengShuiName {
  if (typeof n === 'string') return { en: n };
  const cn = n['zh-CN'] ?? n.zh;
  const tw = n['zh-TW'] ?? n.zh;
  return { en: n.en ?? cn ?? tw ?? '', ...(cn && { 'zh-CN': cn }), ...(tw && { 'zh-TW': tw }) };
}

function labelsOf(t: Tables, used: Used): FengShuiLabels {
  const pick = <T extends { id: string; name: I18nName }>(rows: readonly T[], ids: Set<string>) =>
    Object.fromEntries(rows.filter((r) => ids.has(r.id)).map((r) => [r.id, nameOf(r.name)]));
  return {
    mansion: pick(t.mansions.names, used.mansion),
    trigram: pick(t.mansions.trigrams, used.trigram),
    group: pick(t.mansions.groups, used.group),
    mountain:
      used.mountain.size > 0
        ? Object.fromEntries(t.mountains.mountains.map((m) => [m.id, nameOf(m.name)]))
        : {},
    branch: pick(t.killings.branches, used.branch),
    killing: pick(t.killings.killings, used.killing),
    star: Object.fromEntries(
      t.stars.stars.filter((s) => used.star.has(s.number)).map((s) => [s.number, nameOf(s.name)]),
    ),
    palace: Object.fromEntries(
      t.stars.palaces.filter((p) => used.palace.has(p.id)).map((p) => [p.id, p.compass]),
    ),
  };
}

/** The provider's payload. Throws ChartError when no block can be computed or an option or the pack is not valid (never a guess). */
export function fengShuiFacts(input: ProviderInput, opts: ProviderOptions = {}): FengShuiPayload {
  const data = fengShuiData(opts.chart_data);
  const o = resolveFengShuiOptions(data, opts);
  const t = tablesOf(data, o.school);
  const used = usedNone();
  const kua = attempt(() => kuaBlock(input, opts, o, t, used));
  const flying = attempt(() => flyingBlock(input, t, used));
  if ('error' in kua && 'error' in flying) {
    // Neither block: the typed state of the entity's own missing input (a property its facing, any other type its gender or birth).
    const check = FENG_SHUI_CHECK(input, opts);
    if (!check.ok) throw new ChartError(check.code, check.message);
    throw input.entity_type === 'property' ? flying.error : kua.error;
  }
  const annual = attempt(() => annualBlock(o, t, used));
  const birth = input.birth;
  // The birth time counts only when a computed block read it: the Kua year, or a period taken from the date.
  const usesTime =
    birth?.time_known === 'approximate' &&
    (!('error' in kua) ||
      (!('error' in flying) &&
        flying.block.status === 'ok' &&
        flying.block.period.source === 'date'));
  return {
    kua: kua.block,
    flying_stars: flying.block,
    annual: annual.block,
    library: { 'lunar-typescript': LIB_VERSIONS['lunar-typescript'] },
    options: {
      year_boundary: o.year_boundary,
      target: o.target?.text ?? null,
      school: o.school.id,
    },
    pack: { pack: opts.chart_pack ?? null, hash: data.hash, school: o.school.id },
    approximate_time: usesTime,
    labels: labelsOf(t, used),
  };
}

/**
 * What the cache key needs beyond the birth, the gender and the as-of instant (the head has them): the entity type and the
 * property facts (so that editing the facing never serves a stale chart), the resolved options (the raw ones when the pack is
 * unusable) with the `gender_other_as` the Kua may read, and the pack. Never throws (a key is built before a chart is tried).
 */
export function fengShuiKeyParts(input: ProviderInput, opts: ProviderOptions): unknown[] {
  const d = load(opts.chart_data);
  let resolved: FengShuiResolved | null = null;
  if (d) {
    try {
      resolved = resolveFengShuiOptions(d, opts);
    } catch {
      resolved = null; // compute() reports the typed error
    }
  }
  return [
    {
      year_boundary: resolved?.year_boundary ?? opts.year_boundary ?? null,
      target: resolved ? (resolved.target?.text ?? null) : (opts.target ?? null),
      school: resolved?.school.id ?? opts.school ?? null,
      gender_other_as: opts.gender_other_as ?? null,
    },
    [
      input.entity_type ?? null,
      input.property?.facing_degrees ?? null,
      input.property?.period ?? null,
    ],
    d ? { pack: opts.chart_pack ?? null, hash: d.hash } : null,
  ];
}
