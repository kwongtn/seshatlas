// 紫微斗数 flow layers for a list of instants, and the unit lists ("axes") of each layer (M8.5 L3a, ADR-0091). For every instant:
// 大限, 小限, 流年, 流月, 流日 and 流时, each with iztro's own index, 干支, role names, 四化 and flowing stars (typed), the 飞化 landing
// palaces, and a half-open span `[from, to)` so a client never does calendar arithmetic. Pure given the instants: nothing reads a
// clock (P1). Names, indexes, 干支 and 四化 mechanics only (P2).
//
// The VALUES are iztro's: one `horoscope(date, timeIndex)` call per distinct cell, with the date and 时辰 index read exactly as
// `ziweiFacts` reads its as-of (the civil clock of the chart's zone, no 真太阳时), so an item equals `ziweiFacts(...).horoscope` at the
// same instant. The SPANS come from a replica of the part of iztro that decides when a layer changes (a handful of lunar-typescript
// calls per cell; the same calls iztro makes), because one horoscope call costs about nine milliseconds. The replica is checked against
// iztro on every item (an index that disagrees throws) and in the tests, one second either side of every edge.
//
// The unit of time is the CELL: a civil date and a 时辰 index 0..12 (0 is the early 子 hour, 12 the late 子 hour 23:00-23:59). iztro reads
// nothing finer: a late-子 cell is the next day's early 子 (`late_zi_next_day`, the default) or the same day's (`current`), which makes
// the 子 hour one span under the first convention and two under the second (the 流日 turns at 00:00 inside it).
import { Lunar, LunarYear, Solar } from 'lunar-typescript';
import { type Flying, flyingFromStem } from '../chartviz/ziwei.js';
import type { SliceTables } from '../learn/slices.js';
import {
  epochMs,
  isValidTimeZone,
  parseTimestamp,
  toOffsetTimestamp,
  tzOffsetMinutes,
  zonedTimestamp,
} from '../time.js';
import { ChartError } from './chart.js';
import { BRANCHES, STEMS } from './chart-data.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import {
  timeIndexOf,
  type ZiweiOptions,
  type ZiweiPayload,
  ziweiFacts,
  ziweiSchool,
} from './ziwei.js';

/** The most instants one call reads. */
export const MAX_ZIWEI_FLOW_INSTANTS = 64;

/** What a flow needs of the person: the birth, the gender and the chart's own zone (`ProviderInput.tz`). */
export type ZiweiFlowChart = Pick<ProviderInput, 'tz' | 'birth' | 'gender'>;

/** The provider options, plus the zone the instants are read on (default: the chart's zone, which is what `ziweiFacts` does). */
export type ZiweiFlowOptions = ProviderOptions & { as_of_tz?: string | undefined };

export type FlowStarType =
  | 'major'
  | 'soft'
  | 'tough'
  | 'adjective'
  | 'flower'
  | 'helper'
  | 'lucun'
  | 'tianma';
export type FlowStarScope = 'origin' | 'decadal' | 'yearly' | 'monthly' | 'daily' | 'hourly';
/** A flowing star (流耀) as iztro 2.6.4 returns it: the name carries the scope (`流禄`, `时昌`). */
export type FlowStar = {
  name: string;
  type: FlowStarType;
  scope: FlowStarScope;
  brightness?: string;
  mutagen?: string;
};

export type FlowLayerName = 'decadal' | 'age' | 'yearly' | 'monthly' | 'daily' | 'hourly';

/** One layer at an instant. `index` is the natal palace (0 is 寅 … 11 is 丑) the layer's 命宫 falls in. */
export type ZiweiFlowLayer = {
  index: number;
  /** iztro's name for the layer in the payload language (`大限`, `童限`, `小限`, `流年`, ...). */
  name: string;
  /** In the payload language, as iztro gives them; `stem_key` and `branch_key` are the zh-CN characters. */
  heavenlyStem: string;
  earthlyBranch: string;
  stem_key: string;
  branch_key: string;
  /** The twelve roles of the layer aligned with the natal palaces by index; `palaceKeys` are the zh-CN names. */
  palaceNames: string[];
  palaceKeys: string[];
  /** The stem's four 四化 stars in the order 禄 权 科 忌, in the payload language. */
  mutagen: string[];
  /** 飞化: where the layer stem's four 四化 land in the natal chart (`chartviz` `flyingFromStem`, the M7 helper); null without a 四化 table. */
  fly: Flying | null;
  /** The layer's 流耀 per natal palace. iztro gives none for the 小限. */
  stars?: FlowStar[][];
  /** 小限 only: the 虚岁. */
  nominalAge?: number;
  /** `from <= instant < to`, RFC 3339 in the read zone. */
  from: string;
  to: string;
};

/** A 大限 or 小限 that does not exist at the instant: before the birth's lunar year, or after the last year iztro lists. */
export type ZiweiFlowOutside = {
  index: null;
  phase: 'before_birth' | 'after_last';
  /** A null end is unbounded. */
  from: string | null;
  to: string | null;
};

export type ZiweiFlowItem = {
  /** The instant as given. */
  at: string;
  /** The civil clock of the read zone, `YYYY-MM-DDTHH:mm:ss`. */
  clock: string;
  /** iztro's strings for the lunar and solar date of the instant (the lunar date after the 子 hour convention). */
  lunarDate: string;
  solarDate: string;
  decadal: ZiweiFlowLayer | ZiweiFlowOutside;
  age: (ZiweiFlowLayer & { nominalAge: number }) | ZiweiFlowOutside;
  yearly: ZiweiFlowLayer;
  monthly: ZiweiFlowLayer;
  daily: ZiweiFlowLayer;
  hourly: ZiweiFlowLayer & {
    /** True for the 23:00-23:59 cell. */
    late_zi: boolean;
    /** The whole 时辰 (23:00 to 01:00 for the 子 hour even when the span above is half of it), and the clock readings of its edges. */
    shichen: { from: string; to: string; from_clock: string; to_clock: string };
  };
};

export type ZiweiFlow = {
  library: ZiweiPayload['library'];
  options: ZiweiOptions & { as_of_tz: string };
  birth: ZiweiPayload['birth'];
  gender_used: 'female' | 'male';
  /** The 四化 table in force (stem -> star keys), as in the payload. */
  mutagen_table: NonNullable<ZiweiPayload['mutagen_table']>;
  /** What the pure 流分/流秒 function (`sliceAt`, `learn/slices.ts`) needs: the role names, the 四化 per stem, the natal 命宫. */
  slice_tables: Required<SliceTables>;
  /**
   * The natal chart the items are layers of: the `astrolabe` of the `ziweiFacts` payload at the birth, unchanged. With `options`,
   * `birth`, `gender_used`, `mutagen_table` and `chart_data` of this object and one item's layer as `horoscope[layer]`, it is the
   * payload the 紫微 picture draws (M8.5 L6a, ADR-0097); the browser has no iztro to make it.
   */
  natal: ZiweiPayload['astrolabe'];
  items: ZiweiFlowItem[];
  chart_data?: ZiweiPayload['chart_data'];
};

type AxisCommon = { ordinal: number; from: string; to: string };
type Stemmed = { index: number; stem_key: string; branch_key: string };
export type DecadalUnit = AxisCommon &
  Stemmed & {
    /** A 童限 (one year before the first 大限) or a 大限. */
    kind: 'childhood' | 'decadal';
    age_range: [number, number];
    /** The lunar years (iztro's `yearRange`). */
    year_range: [number, number];
  };
export type AgeUnit = AxisCommon & Stemmed & { age: number; year: number };
export type YearlyUnit = AxisCommon & Stemmed & { age: number; year: number };
export type MonthlyUnit = AxisCommon &
  Stemmed & {
    year: number;
    month: number;
    is_leap: boolean;
    /** `first` and `second` halves of a 闰月 (with `fix_leap`), else `normal`. */
    part: 'normal' | 'first' | 'second';
    day_range: [number, number];
  };
export type DailyUnit = AxisCommon & Stemmed & { day: number; solar_date: string };
export type HourlyUnit = AxisCommon &
  Stemmed & {
    /** The branch of the cell (子 for both the early and the late 子 hour). */
    branch: string;
    late_zi: boolean;
  };

type AxisBase = {
  library: ZiweiPayload['library'];
  options: ZiweiOptions & { as_of_tz: string };
};
export type ZiweiAxis =
  | (AxisBase & { layer: 'decadal'; units: DecadalUnit[] })
  | (AxisBase & { layer: 'age'; units: AgeUnit[] })
  | (AxisBase & { layer: 'yearly'; units: YearlyUnit[] })
  | (AxisBase & { layer: 'monthly'; units: MonthlyUnit[] })
  | (AxisBase & { layer: 'daily'; units: DailyUnit[] })
  | (AxisBase & { layer: 'hourly'; units: HourlyUnit[] });

/** The axis a spec asks for, typed by its layer. */
export type ZiweiAxisOf<S extends ZiweiAxisSpec> = Extract<ZiweiAxis, { layer: S['layer'] }>;

/**
 * Which list, and the parent it is a list of. `decadal` is the ordinal in the 大限 list (童限 first, then the 大限 by age).
 * `year` is a lunar year number; `month` a lunar month number with `leap` for a 闰月; `date` a civil date `YYYY-MM-DD` on the read
 * clock: the day iztro reads from its 子 hour convention (a day starts at 23:00 of the evening before with `late_zi_next_day`).
 */
export type ZiweiAxisSpec =
  | { layer: 'decadal' }
  | { layer: 'age'; decadal: number }
  | { layer: 'yearly'; decadal: number }
  | { layer: 'monthly'; year: number }
  | { layer: 'daily'; year: number; month: number; leap?: boolean }
  | { layer: 'hourly'; date: string };

// ---------------------------------------------------------------------------------------------------------------------

/** The calendar library reads the years 1 to 9999; two days of margin keep every zone's clock inside them. */
const FIRST_S = -62_135_596_800 + 2 * 86_400;
const LAST_S = 253_402_300_799 - 2 * 86_400;
const DAY = 86_400;
const CELLS = 13;
const bad = (message: string) => new ChartError('OPTION_INVALID', message);
const outOfRange = () =>
  new ChartError(
    'DATE_OUT_OF_RANGE',
    'The 紫微斗数 library cannot chart this date (for example the days dropped in October 1582, or a year outside 1 to 9999).',
  );
const mod = (n: number, m: number) => ((n % m) + m) % m;
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
/** The reading of a wall-clock second count (a reading taken as UTC), `YYYY-MM-DDTHH:mm:ss`. */
const reading = (wall: number) => new Date(wall * 1000).toISOString().slice(0, 19);
/** The childhood rhyme of iztro (命二财三疾厄 ...): the palace role of a 童限 by age 1 to 6. */
const CHILDHOOD = ['命宫', '财帛', '疾厄', '夫妻', '福德', '官禄'];

/** Epoch seconds of 0001-01-01T00:00:00Z and 9999-12-31T23:59:59Z: the clock (and `Intl`) is only trusted between them. */
const MIN_S = -62_135_596_800;
const MAX_S = 253_402_300_799;
const clampS = (s: number) => Math.min(MAX_S, Math.max(MIN_S, s));

/**
 * First second above (`dir` 1) or lowest second of the run (`dir` -1) of `key(s0)`: gallop, then bisect. A run that reaches the end of
 * the years the clock is trusted for ends there.
 */
function edge(key: (s: number) => unknown, s0: number, dir: 1 | -1, step: number): number {
  const k = key(s0);
  let near = s0;
  let far = clampS(s0 + dir * step);
  while (key(far) === k) {
    if (far === (dir > 0 ? MAX_S : MIN_S)) return far;
    near = far;
    step *= 2;
    far = clampS(near + dir * step);
  }
  while (Math.abs(far - near) > 1) {
    const mid = near + dir * Math.floor(Math.abs(far - near) / 2);
    if (key(mid) === k) near = mid;
    else far = mid;
  }
  return dir > 0 ? far : near;
}

type Phase = 'before_birth' | 'after_last';
/** What decides a layer's value: `key` changes exactly when iztro's value for the layer changes. */
type Lay = { key: string; index: number | null; stem: string; branch: string; phase?: Phase };
type Keys = { nominalAge: number } & Record<FlowLayerName, Lay>;
type Run = { a: number; b: number; openA: boolean; openB: boolean };
type Span = Run & { from: string | null; to: string | null };

type Natal = {
  birthLy: number;
  /** Index of the natal 命宫 palace, and the twelve roles from it (localized and zh-CN keys). */
  soul: number;
  roles: string[];
  roleKeys: string[];
};

/** The natal chart, validated zones, and the replica of iztro's layer rules over cells. */
async function prepare(chart: ZiweiFlowChart, opts: ZiweiFlowOptions) {
  const { as_of_tz, ...rest } = opts;
  const readTz = as_of_tz ?? chart.tz;
  const zone = (z: unknown) => typeof z === 'string' && isValidTimeZone(z);
  if (!zone(readTz)) throw bad('as_of_tz is not a known IANA time zone.');
  if (!zone(chart.tz)) throw bad('The chart time zone is not a known IANA time zone.');
  if (chart.birth && !zone(chart.birth.tz))
    throw bad('The birth time zone is not a known IANA time zone.');
  // The natal chart is `ziweiFacts` itself (BIRTH_REQUIRED, BIRTH_TIME_UNKNOWN, GENDER_*, LONGITUDE_REQUIRED, SCHOOL_UNKNOWN, ...).
  const payload = await ziweiFacts(
    {
      occurred_at: chart.birth?.datetime ?? '',
      tz: chart.tz,
      birth: chart.birth,
      gender: chart.gender,
    },
    { ...rest, as_of: chart.birth?.datetime },
  );
  const o = payload.options;
  const palaces = payload.astrolabe.palaces;
  const raw = payload.astrolabe.rawDates as {
    lunarDate: { lunarYear: number; lunarMonth: number; lunarDay: number; isLeap: boolean };
    chineseDate: { hourly: string[] };
  };
  const soul = palaces.findIndex((p) => p.key === '命宫');
  const roles = Array.from({ length: 12 }, (_, k) => palaces[(soul + k) % 12]?.name ?? '');
  const roleKeys = Array.from({ length: 12 }, (_, k) => palaces[(soul + k) % 12]?.key ?? '');
  const natal: Natal = {
    birthLy: raw.lunarDate.lunarYear,
    soul,
    roles,
    roleKeys,
  };

  const bm = raw.lunarDate.lunarMonth;
  const bd = raw.lunarDate.lunarDay;
  const birthLeapAdd = raw.lunarDate.isLeap && bd > 15 ? 1 : 0;
  const birthHour = BRANCHES.indexOf(raw.chineseDate.hourly[1] ?? '');
  const forward = o.late_zi_next_day;

  // ---- cells -------------------------------------------------------------------------------------------------------
  const wallSec = (s: number) => s + tzOffsetMinutes(readTz, s * 1000) * 60;
  const cellOfWall = (w: number) => {
    const dn = Math.floor(w / DAY);
    return dn * CELLS + timeIndexOf(Math.floor((w - dn * DAY) / 3600));
  };
  const cellOf = (s: number) => cellOfWall(wallSec(s));
  const dnOf = (c: number) => Math.floor(c / CELLS);
  const tOf = (c: number) => c - dnOf(c) * CELLS;
  /** The wall second (a reading taken as UTC) a cell starts at. */
  const cellStartWall = (c: number) => dnOf(c) * DAY + (tOf(c) === 0 ? 0 : (2 * tOf(c) - 1) * 3600);
  /** The first instant at or after which the clock is in cell `c` or later, found from an instant `s0` near it. */
  const cellStart = (c: number, s0: number) =>
    edge((s) => cellOf(s) >= c, s0, cellOf(s0) >= c ? -1 : 1, 3600);
  const ymdOf = (dn: number) => {
    const d = new Date(dn * DAY * 1000);
    return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()] as const;
  };
  const dateOf = (dn: number) => {
    const [y, m, d] = ymdOf(dn);
    return `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
  };
  const dnOfYmd = (y: number, m: number, d: number) => {
    const date = new Date(0);
    date.setUTCFullYear(y, m - 1, d);
    return Math.floor(date.getTime() / (DAY * 1000));
  };
  /** An instant at noon of a civil date on the read clock: a seed for the edge searches. */
  const noonOf = (dn: number) => epochMs(zonedTimestamp(`${dateOf(dn)}T12:00:00`, readTz)) / 1000;
  const fmt = (s: number) => toOffsetTimestamp(s * 1000, readTz);

  // ---- the replica of iztro's rules (FunctionalAstrolabe `_getHoroscopeBySolarDate`, lunar-lite) --------------------------
  const exact = o.horoscope_divide !== 'normal';
  const compute = (dn: number, t: number): Keys | undefined => {
    const [y, mo, d] = ymdOf(dn);
    if (!(y >= 1 && y <= 9999)) return undefined;
    let L: Lunar | null = null;
    try {
      // iztro reads the pillars at the middle of the 时辰 (hour 2t-1, :30; 00:30 for the early 子 hour).
      L = Solar.fromYmdHms(y, mo, d, Math.max(2 * t - 1, 0), 30, 0).getLunar();
    } catch {
      return undefined;
    }
    if (!L) return undefined;
    const lm = L.getMonth();
    const m = Math.abs(lm);
    const ld = L.getDay();
    const leapLate = lm < 0 && ld > 15 ? 1 : 0;
    let nominalAge = L.getYear() - natal.birthLy;
    if (o.age_divide === 'birthday') {
      if (m > bm || (m === bm && ld > bd)) nominalAge += 1;
    } else nominalAge += 1;

    const palaces = payload.astrolabe.palaces;
    const phase: Phase = nominalAge < 1 ? 'before_birth' : 'after_last';
    const outside = (tag: string): Lay => ({
      key: `${tag}-${phase}`,
      index: null,
      stem: '',
      branch: '',
      phase,
    });
    const palaceLay = (tag: string, i: number): Lay => ({
      key: `${tag}${i}`,
      index: i,
      stem: palaces[i]?.heavenlyStemKey ?? '',
      branch: BRANCHES[(i + 2) % 12] ?? '',
    });
    let decadal: Lay;
    const dec = palaces.findIndex(
      (p) => nominalAge >= p.decadal.range[0] && nominalAge <= p.decadal.range[1],
    );
    if (dec >= 0) decadal = palaceLay('D', dec);
    else {
      const child =
        nominalAge >= 1 ? palaces.findIndex((p) => p.key === CHILDHOOD[nominalAge - 1]) : -1;
      decadal = child >= 0 ? palaceLay('C', child) : outside('D');
    }
    const ageAt = palaces.findIndex((p) => p.ages.includes(nominalAge));
    const age = ageAt >= 0 ? palaceLay(`A${nominalAge}:`, ageAt) : outside('A');

    const yStem = exact ? L.getYearGanByLiChun() : L.getYearGan();
    const yBranch = exact ? L.getYearZhiByLiChun() : L.getYearZhi();
    const yIdx = mod(BRANCHES.indexOf(yBranch) - 2, 12);
    let mStem: string;
    let mBranch: string;
    if (exact) {
      mStem = L.getMonthGanExact();
      mBranch = L.getMonthZhiExact();
    } else {
      // 五虎遁 from the year stem; the month number moves on by one after the 16th of a 闰月 (`fix_leap` is not consulted here, as in iztro)
      mStem = STEMS[mod(mod(STEMS.indexOf(yStem), 5) * 2 + 2 + m - 1 + leapLate, 10)] ?? '';
      mBranch = BRANCHES[(m - 1 + leapLate + 2) % 12] ?? '';
      if (m - 1 + leapLate > 11) return undefined; // 闰十二月 after the 15th: iztro has no branch for it
    }
    const mIdx = mod(yIdx - (bm + birthLeapAdd) + birthHour + (m + leapLate), 12);
    const dIdx = mod(mIdx + ld - 1, 12);
    const dStem = L.getDayGanExact();
    const dBranch = L.getDayZhiExact();
    const hStem = L.getTimeGan();
    const hBranch = L.getTimeZhi();
    const hIdx = mod(dIdx + BRANCHES.indexOf(hBranch), 12);
    const lay = (tag: string, index: number, stem: string, branch: string): Lay => ({
      key: `${tag}${index}${stem}${branch}`,
      index,
      stem,
      branch,
    });
    return {
      nominalAge,
      decadal,
      age,
      yearly: lay('Y', yIdx, yStem, yBranch),
      monthly: lay('M', mIdx, mStem, mBranch),
      daily: lay('d', dIdx, dStem, dBranch),
      hourly: lay('h', hIdx, hStem, hBranch),
    };
  };
  const memo = new Map<number, Keys | undefined>();
  /** The layer values iztro reads for a cell: the late 子 cell is the next day's early 子 cell, or the same day's. */
  const keysOf = (c: number): Keys | undefined => {
    const k = tOf(c) === 12 ? (dnOf(c) + (forward ? 1 : 0)) * CELLS : c;
    if (!memo.has(k)) memo.set(k, compute(dnOf(k), tOf(k)));
    return memo.get(k);
  };

  /** The civil day number of the lunar date (`year`, `month`, `day`); a negative month is a 闰月. */
  const lunarDn = (year: number, month: number, day: number) => {
    let sol: Solar | undefined;
    try {
      sol = Lunar.fromYmd(year, month, day).getSolar();
    } catch {
      // reported below
    }
    if (!sol || year < 1 || year > 9999) throw outOfRange();
    return dnOfYmd(sol.getYear(), sol.getMonth(), sol.getDay());
  };
  /** First cell of the iztro day of civil day `dn`: with `late_zi_next_day` the day starts with the late 子 cell of the evening before. */
  const dayStart = (dn: number) => (forward ? (dn - 1) * CELLS + 12 : dn * CELLS);

  /** The maximal run of cells around `c` over which the layer's key is the same (a gallop, then a bisection, over cells). */
  const runOf = (layer: FlowLayerName, c: number): Run => {
    const key = (x: number) => keysOf(x)?.[layer].key;
    const k0 = key(c);
    const walk = (dir: 1 | -1) => {
      let near = c;
      let step = CELLS;
      let far = c + dir * step;
      for (let n = 0; key(far) === k0; n++) {
        if (n > 40) throw new RangeError('A layer of the 紫微 clock does not end.');
        near = far;
        step *= 2;
        far = near + dir * step;
      }
      while (Math.abs(far - near) > 1) {
        const mid = near + dir * Math.floor(Math.abs(far - near) / 2);
        if (key(mid) === k0) near = mid;
        else far = mid;
      }
      return { at: far, open: key(far) === undefined };
    };
    const up = walk(1);
    const down = walk(-1);
    const run = { a: down.at + 1, b: up.at, openA: down.open, openB: up.open };
    return layer === 'age' || layer === 'decadal' ? withoutDips(layer, c, run) : run;
  };
  /**
   * iztro's `age_divide: birthday` compares the lunar month NUMBER with the birthday's and ignores `isLeap`, so in a lunar year whose 闰月
   * has the birth month's number the early days of that 闰月 read one year younger than the days before them. The gallop above can jump
   * over such a stretch; this cuts the run at it (days of that 闰月 whose key differs), so a span never holds two different ages.
   */
  const withoutDips = (layer: FlowLayerName, c: number, run: Run): Run => {
    const k0 = keysOf(c)?.[layer];
    if (o.age_divide !== 'birthday' || !k0 || k0.index === null) return run;
    let { a, b } = run;
    const [y0] = ymdOf(dnOf(a));
    const [y1] = ymdOf(dnOf(b - 1));
    for (let y = Math.max(1, y0 - 1); y <= Math.min(9999, y1); y++) {
      if (LunarYear.fromYear(y).getLeapMonth() !== bm) continue;
      const first = lunarDn(y, -bm, 1);
      const days = LunarYear.fromYear(y).getMonth(-bm)?.getDayCount() ?? 0;
      for (let dn = first; dn < first + days; dn++) {
        const mid = dn * CELLS + 6;
        if (mid < a || mid >= b || keysOf(mid)?.[layer].key === k0.key) continue;
        if (mid > c) b = Math.min(b, dayStart(dn));
        else a = Math.max(a, dayStart(dn + 1));
      }
    }
    return { ...run, a, b };
  };
  const spans = new Map<FlowLayerName, Span[]>();
  /** The span of a layer around cell `c`, read from the instant `s0` that lies in it. Memoised per run. */
  const spanOf = (layer: FlowLayerName, c: number, s0: number): Span => {
    const list = spans.get(layer) ?? [];
    spans.set(layer, list);
    const hit = list.find((r) => r.a <= c && c < r.b);
    if (hit) return hit;
    const run = runOf(layer, c);
    const span = {
      ...run,
      from: run.openA ? null : fmt(cellStart(run.a, s0)),
      to: run.openB ? null : fmt(cellStart(run.b, s0)),
    };
    list.push(span);
    return span;
  };

  return {
    natal,
    payload,
    o,
    readTz,
    forward,
    wallSec,
    cellOf,
    cellStartWall,
    cellStart,
    dnOf,
    tOf,
    dateOf,
    dnOfYmd,
    noonOf,
    lunarDn,
    dayStart,
    keysOf,
    spanOf,
    fmt,
  };
}

const checkInstants = (at: unknown): number[] => {
  if (!Array.isArray(at)) throw bad('The instants must be a list.');
  if (at.length > MAX_ZIWEI_FLOW_INSTANTS)
    throw bad(`At most ${MAX_ZIWEI_FLOW_INSTANTS} instants at a time; got ${at.length}.`);
  const secs = at.map((t, i) => {
    const p = typeof t === 'string' ? parseTimestamp(t) : undefined;
    if (!p) throw bad(`Instant ${i + 1} is not an RFC 3339 timestamp with an offset.`);
    return Math.floor(p.epochMs / 1000);
  });
  if (secs.some((s) => s < FIRST_S || s > LAST_S)) throw outOfRange();
  return secs;
};

/** The roles for a layer whose 命宫 is palace `index`, aligned with the natal palaces (iztro `getPalaceNames`). */
const palaceKeysOf = (roleKeys: string[], index: number) =>
  Array.from({ length: 12 }, (_, i) => roleKeys[mod(i - index, 12)] as string);

type HoroscopeJson = {
  lunarDate: string;
  solarDate: string;
} & Record<
  FlowLayerName,
  {
    index: number;
    name: string;
    heavenlyStem: string;
    earthlyBranch: string;
    palaceNames: string[];
    mutagen: string[];
    stars?: FlowStar[][];
    nominalAge?: number;
  }
>;

/**
 * The 紫微 layers at each of `at` (at most 64 RFC 3339 instants, in any order). Throws `ChartError`: the codes of `ziweiFacts`
 * for the person (`BIRTH_REQUIRED`, `BIRTH_TIME_UNKNOWN`, `GENDER_REQUIRED`, `GENDER_UNSUPPORTED`, `LONGITUDE_REQUIRED`,
 * `SCHOOL_UNKNOWN`, `CHART_DATA_INVALID`), `OPTION_INVALID` for more than 64 instants, an instant that is not an RFC 3339
 * timestamp or a zone that is unknown, and `DATE_OUT_OF_RANGE` for a date the library cannot read. A birth without a 时辰 is never
 * guessed. iztro is loaded lazily (`import('iztro')`).
 */
export async function ziweiFlow(
  chart: ZiweiFlowChart,
  at: readonly string[],
  opts: ZiweiFlowOptions = {},
  /** Awaited after each item, so a server can give the event loop a turn (one iztro cell costs about 9 ms). Changes nothing in the result. */
  pace?: () => Promise<void>,
): Promise<ZiweiFlow> {
  const secs = checkInstants(at);
  const cx = await prepare(chart, opts);
  const { natal, payload, o } = cx;

  // iztro's chart, built as `ziweiFacts` builds it (same options, same pack tables), to read its horoscope per cell.
  const picked = ziweiSchool(opts);
  const school = picked?.school ?? null;
  const bright = school?.brightness ? picked?.data.brightness[school.brightness] : undefined;
  const hua = school?.transformations
    ? picked?.data.transformations[school.transformations]
    : undefined;
  const { astro } = await import('iztro');
  const iztro = astro.withOptions({
    type: 'solar',
    dateStr: payload.birth.date,
    timeIndex: payload.birth.time_index,
    gender: payload.gender_used === 'male' ? '男' : '女',
    fixLeap: o.fix_leap,
    language: (o.language === 'en' ? 'en-US' : o.language) as 'zh-CN',
    config: {
      yearDivide: o.year_divide,
      horoscopeDivide: o.horoscope_divide,
      ageDivide: o.age_divide,
      dayDivide: o.late_zi_next_day ? ('forward' as const) : ('current' as const),
      algorithm: o.algorithm,
      ...(bright && {
        brightness: Object.fromEntries(
          Object.entries(bright.stars).map(([star, row]) => [
            star,
            Array.from({ length: 12 }, (_, i) => row[(i + 2) % 12] ?? ''),
          ]),
        ),
      }),
      ...(hua && { mutagens: hua.stems }),
    } as never,
  });
  const horoscopes = new Map<number, HoroscopeJson>();
  const horoscopeAt = (c: number, s: number) => {
    let h = horoscopes.get(c);
    if (!h) {
      const w = new Date(cx.wallSec(s) * 1000);
      const date = `${w.getUTCFullYear()}-${w.getUTCMonth() + 1}-${w.getUTCDate()}`;
      h = JSON.parse(JSON.stringify(iztro.horoscope(date, cx.tOf(c)))) as HoroscopeJson;
      horoscopes.set(c, h);
    }
    return h;
  };

  const itemAt = (s: number, n: number): ZiweiFlowItem => {
    const c = cx.cellOf(s);
    const keys = cx.keysOf(c);
    if (!keys) throw outOfRange();
    let h: HoroscopeJson;
    try {
      h = horoscopeAt(c, s);
    } catch (e) {
      if (e instanceof Error && /invalid/i.test(e.message)) throw outOfRange();
      throw e;
    }
    const layer = (name: FlowLayerName): ZiweiFlowLayer | ZiweiFlowOutside => {
      const lay = keys[name];
      const span = cx.spanOf(name, c, s);
      if (lay.index === null)
        return { index: null, phase: lay.phase as Phase, from: span.from, to: span.to };
      const v = h[name];
      const stemOk = o.language === 'zh-CN' ? v.heavenlyStem === lay.stem : true;
      if (v.index !== lay.index || !stemOk || (name === 'age' && v.nominalAge !== keys.nominalAge))
        throw new Error(
          `ziweiFlow: the layer rules disagree with iztro for ${name} at ${at[n]} (${v.index} ${v.heavenlyStem} against ${lay.index} ${lay.stem}).`,
        );
      return {
        index: v.index,
        name: v.name,
        heavenlyStem: v.heavenlyStem,
        earthlyBranch: v.earthlyBranch,
        stem_key: lay.stem,
        branch_key: lay.branch,
        palaceNames: v.palaceNames,
        palaceKeys: palaceKeysOf(natal.roleKeys, v.index),
        mutagen: v.mutagen,
        fly: flyingFromStem(payload, lay.stem, v.index),
        ...(v.stars && { stars: v.stars }),
        ...(name === 'age' && { nominalAge: v.nominalAge as number }),
        from: span.from as string,
        to: span.to as string,
      };
    };
    // The 时辰 holding the cell: the 子 hour is the late cell and the next day's early one, 23:00 to 01:00.
    const t = cx.tOf(c);
    const first = t === 0 ? c - 1 : c;
    const last = t === 12 ? c + 1 : c;
    const shichen = {
      from: cx.fmt(cx.cellStart(first, s)),
      to: cx.fmt(cx.cellStart(last + 1, s)),
      from_clock: reading(cx.cellStartWall(first)),
      to_clock: reading(cx.cellStartWall(last + 1)),
    };
    return {
      at: at[n] as string,
      clock: reading(cx.wallSec(s)),
      lunarDate: h.lunarDate,
      solarDate: h.solarDate,
      decadal: layer('decadal'),
      age: layer('age') as ZiweiFlowItem['age'],
      yearly: layer('yearly') as ZiweiFlowLayer,
      monthly: layer('monthly') as ZiweiFlowLayer,
      daily: layer('daily') as ZiweiFlowLayer,
      hourly: { ...(layer('hourly') as ZiweiFlowLayer), late_zi: t === 12, shichen },
    };
  };
  const items: ZiweiFlowItem[] = [];
  for (const [n, s] of secs.entries()) {
    items.push(itemAt(s, n));
    await pace?.();
  }

  // 四化 names to show per stem: the table holds zh-CN star names; the natal chart knows each star's name in the payload language.
  const local = new Map<string, string>();
  for (const p of payload.astrolabe.palaces)
    for (const k of ['majorStars', 'minorStars', 'adjectiveStars'] as const)
      for (const star of p[k]) local.set(star.key ?? star.name, star.name);
  const table = payload.mutagen_table as NonNullable<ZiweiPayload['mutagen_table']>;
  const mutagen = Object.fromEntries(
    Object.entries(table.stems).map(([stem, stars]) => [stem, stars.map((k) => local.get(k) ?? k)]),
  );
  return {
    library: payload.library,
    options: { ...o, as_of_tz: cx.readTz },
    birth: payload.birth,
    gender_used: payload.gender_used,
    mutagen_table: table,
    slice_tables: { roles: natal.roles, mutagen, natal_ming: natal.soul },
    natal: payload.astrolabe,
    items,
    ...(payload.chart_data && { chart_data: payload.chart_data }),
  };
}

// ---- the axes ----------------------------------------------------------------------------------------------------------

const internal = (what: string) => new Error(`ziweiAxis: ${what}`);

/**
 * The units of one layer inside a parent, each with its own half-open span (RFC 3339 in the read zone) that tile the parent with no gap
 * and no overlap, so a scrubber needs no calendar arithmetic. Throws like `ziweiFlow` for the person, `OPTION_INVALID` for a parent that
 * does not exist (a decadal ordinal outside the list, a month the year lacks, a malformed date) and `DATE_OUT_OF_RANGE` for a year
 * the library cannot read.
 *
 * - `decadal`: the 童限 years before the first 大限 (one unit per age), then the twelve 大限 by age (iztro's `decadalList`).
 * - `age` and `yearly` of a `decadal` unit: one unit per 虚岁 of its range (iztro's `yearlyList`); a 小限 exists only for the ages the palaces list.
 * - `monthly` of a lunar `year`: iztro's `monthlyList(year, fix_leap)`: with `fix_leap` the 闰月 is two units, 1st-15th and 16th to the end;
 *   without it one unit. NOTE: iztro's `horoscope()` moves the 流月 at the 16th of a 闰月 whatever `fix_leap` says (the option is read only when
 *   the chart is built), so without `fix_leap` the flow items still change inside that unit: an item's own span is the authority.
 * - `daily` of a lunar month; `hourly` of a civil day: 12 units with `late_zi_next_day` (the 子 hour from 23:00 of the evening before to 01:00),
 *   13 without it (the early 子 hour at the start of the day and the late one at its end, the same palace and stem).
 */
export async function ziweiAxis<S extends ZiweiAxisSpec>(
  chart: ZiweiFlowChart,
  spec: S,
  opts: ZiweiFlowOptions = {},
): Promise<ZiweiAxisOf<S>> {
  return (await axisOf(chart, spec, opts)) as ZiweiAxisOf<S>;
}

async function axisOf(
  chart: ZiweiFlowChart,
  spec: ZiweiAxisSpec,
  opts: ZiweiFlowOptions,
): Promise<ZiweiAxis> {
  const cx = await prepare(chart, opts);
  const { natal, payload, o } = cx;
  const base = { library: payload.library, options: { ...o, as_of_tz: cx.readTz } };
  const palaces = payload.astrolabe.palaces;
  const ly = natal.birthLy;
  const lunarDn = cx.lunarDn;
  /** A midday cell of the day that is lunar (`year`, `month`, `day`). */
  const cellOnLunar = (year: number, month: number, day: number) =>
    lunarDn(year, month, day) * CELLS + 6;
  /** A cell whose 虚岁 is `age`, by the convention of `age_divide`. */
  const cellOfAge = (age: number) => {
    const tries =
      o.age_divide === 'birthday'
        ? [cellOnLunar(ly + age, 1, 1), cellOnLunar(ly + age - 1, 6, 1)]
        : [cellOnLunar(ly + age - 1, 6, 1), cellOnLunar(ly + age, 1, 1)];
    const c = tries.find((x) => cx.keysOf(x)?.nominalAge === age);
    if (c === undefined) throw internal(`no day with the 虚岁 ${age}`);
    return c;
  };
  const seed = (c: number) => cx.noonOf(cx.dnOf(c));
  const span = (layer: FlowLayerName, c: number) => {
    const sp = cx.spanOf(layer, c, seed(c));
    return { from: sp.from as string, to: sp.to as string };
  };
  const keysAt = (c: number) => {
    const k = cx.keysOf(c);
    if (!k) throw outOfRange();
    return k;
  };
  const stemmed = (lay: Lay): Stemmed => ({
    index: lay.index as number,
    stem_key: lay.stem,
    branch_key: lay.branch,
  });

  // The 大限 list: 童限 first, then the 大限 by age, as iztro's `decadalList` sorts them.
  const decadals = () => {
    const sorted = [...palaces].sort((p, q) => p.decadal.range[0] - q.decadal.range[0]);
    const first = sorted[0]?.decadal.range[0] ?? 1;
    const units: { kind: 'childhood' | 'decadal'; range: [number, number] }[] = [];
    for (let a = 1; a < first && a <= CHILDHOOD.length; a++)
      units.push({ kind: 'childhood', range: [a, a] });
    for (const p of sorted) units.push({ kind: 'decadal', range: p.decadal.range });
    return units;
  };

  if (spec.layer === 'decadal') {
    const units = decadals().map(({ kind, range }, ordinal): DecadalUnit => {
      const c = cellOfAge(range[0]);
      return {
        ordinal,
        kind,
        age_range: range,
        year_range: [ly + range[0] - 1, ly + range[1] - 1],
        ...stemmed(keysAt(c).decadal),
        ...span('decadal', c),
      };
    });
    return { ...base, layer: 'decadal', units };
  }
  if (spec.layer === 'age' || spec.layer === 'yearly') {
    const parent = decadals()[spec.decadal];
    if (!parent || !Number.isInteger(spec.decadal))
      throw bad('There is no 大限 with that ordinal in the list.');
    const ages = Array.from(
      { length: parent.range[1] - parent.range[0] + 1 },
      (_, i) => parent.range[0] + i,
    );
    if (spec.layer === 'age') {
      const units = ages.flatMap((age): AgeUnit[] => {
        const c = cellOfAge(age);
        const lay = keysAt(c).age;
        return lay.index === null
          ? []
          : [{ ordinal: 0, age, year: ly + age - 1, ...stemmed(lay), ...span('age', c) }];
      });
      return { ...base, layer: 'age', units: units.map((u, ordinal) => ({ ...u, ordinal })) };
    }
    const units = ages.map((age, ordinal): YearlyUnit => {
      const c = cellOnLunar(ly + age - 1, 6, 1);
      return {
        ordinal,
        age,
        year: ly + age - 1,
        ...stemmed(keysAt(c).yearly),
        ...span('yearly', c),
      };
    });
    return { ...base, layer: 'yearly', units };
  }

  // Days and months: units are runs of iztro-days. A civil day `dn` starts at 23:00 of the evening before with `late_zi_next_day`.
  const dayStart = cx.dayStart;
  const startOf = (dn: number) => cx.fmt(cx.cellStart(dayStart(dn), cx.noonOf(dn)));
  const yearOf = (year: unknown) => {
    if (!Number.isInteger(year)) throw bad('The year is a whole number.');
    if ((year as number) < 1 || (year as number) > 9999) throw outOfRange();
    return LunarYear.fromYear(year as number);
  };
  if (spec.layer === 'monthly') {
    const year = spec.year;
    type Period = {
      month: number;
      raw: number;
      part: MonthlyUnit['part'];
      day_range: [number, number];
    };
    const periods = yearOf(year)
      .getMonthsInYear()
      .flatMap((m): Period[] => {
        const raw = m.getMonth();
        const month = Math.abs(raw);
        const last = m.getDayCount();
        return raw < 0 && o.fix_leap
          ? [
              { month, raw, part: 'first', day_range: [1, 15] },
              { month, raw, part: 'second', day_range: [16, last] },
            ]
          : [{ month, raw, part: 'normal', day_range: [1, last] }];
      });
    const starts = periods.map((p) => lunarDn(year, p.raw, p.day_range[0]));
    const edges = [...starts, lunarDn(year + 1, 1, 1)].map(startOf);
    const units = periods.map(
      (p, ordinal): MonthlyUnit => ({
        ordinal,
        year,
        month: p.month,
        is_leap: p.raw < 0,
        part: p.part,
        day_range: p.day_range,
        ...stemmed(keysAt((starts[ordinal] as number) * CELLS + 6).monthly),
        from: edges[ordinal] as string,
        to: edges[ordinal + 1] as string,
      }),
    );
    return { ...base, layer: 'monthly', units };
  }
  if (spec.layer === 'daily') {
    const month = yearOf(spec.year).getMonth(spec.leap ? -spec.month : spec.month);
    if (!month) throw bad('The year has no such lunar month.');
    const signed = spec.leap ? -spec.month : spec.month;
    const first = lunarDn(spec.year, signed, 1);
    const edges = Array.from({ length: month.getDayCount() + 1 }, (_, i) => startOf(first + i));
    const units = edges.slice(0, -1).map(
      (from, i): DailyUnit => ({
        ordinal: i,
        day: i + 1,
        solar_date: cx.dateOf(first + i),
        ...stemmed(keysAt((first + i) * CELLS + 6).daily),
        from,
        to: edges[i + 1] as string,
      }),
    );
    return { ...base, layer: 'daily', units };
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(spec.date);
  const [y, mo, d] = (m ?? []).slice(1).map(Number) as [number, number, number];
  if (!m || mo < 1 || mo > 12 || d < 1 || d > 31 || cx.dateOf(cx.dnOfYmd(y, mo, d)) !== spec.date)
    throw bad('The date is YYYY-MM-DD.');
  if (y < 1 || y > 9999) throw outOfRange();
  const dn = cx.dnOfYmd(y, mo, d);
  const seedS = cx.noonOf(dn);
  const cells: [number, number][] = cx.forward
    ? [[(dn - 1) * CELLS + 12, dn * CELLS]]
    : [[dn * CELLS, dn * CELLS]];
  for (let t = 1; t <= (cx.forward ? 11 : 12); t++) cells.push([dn * CELLS + t, dn * CELLS + t]);
  const units = cells.map(([a, z], ordinal): HourlyUnit => {
    const lay = keysAt(z).hourly;
    return {
      ordinal,
      branch: BRANCHES[cx.tOf(z) % 12] as string,
      late_zi: cx.tOf(z) === 12,
      ...stemmed(lay),
      from: cx.fmt(cx.cellStart(a, seedS)),
      to: cx.fmt(cx.cellStart(z + 1, seedS)),
    };
  });
  return { ...base, layer: 'hourly', units };
}
