// 紫微斗数 facts for an entity's birth (SPEC §12.5) via iztro (SylarLong, MIT): the 12-palace astrolabe
// and the horoscope periods (大限 / 小限 / 流年 / 流月 / 流日 / 流时) at `as_of`. Calculation only (P2).
// iztro is loaded lazily (`import('iztro')`) so the browser bundle only pays for it when it computes.
// Every option below is passed to iztro per chart (`astro.withOptions`), never as global state, and is
// recorded in the payload (ADR-0046). School defaults are iztro's own:
//   fix_leap true (闰月 after day 15 counts as the next month), algorithm default (通行 安星法),
//   year_divide normal (年干支 changes at 正月初一, not 立春), horoscope_divide normal (运限 too),
//   age_divide normal (小限 by natural year), 晚子时 (23:00-23:59) counts as the next day
//   (`late_zi_next_day`; the app setting of that name wins when it is passed).
import { Body, HourAngle, Observer } from 'astronomy-engine';
import { epochMs } from '../time.js';
import { asOfOf, ChartError, LIB_VERSIONS, requireBirth, requireGender } from './chart.js';
import { BRANCHES, pickSchool, STEMS } from './chart-data.js';
import {
  hasZiweiData,
  parseZiweiData,
  type RuleSet,
  type ZiweiChartData,
  type ZiweiConventions,
  type ZiweiSchool,
} from './chart-data-ziwei.js';
import type { ChartLanguage, ProviderInput, ProviderOptions } from './types.js';
import { utcMs, wallParts } from './wall.js';
import { applyPlacement, type PlacementChange } from './ziwei-apply.js';

export type ZiweiStar = {
  name: string;
  type: string;
  scope: string;
  brightness?: string;
  /** 四化 label in the payload language (`禄 权 科 忌`, or `A B C D` in English). */
  mutagen?: string;
  /**
   * The star's zh-CN name: the same in every payload language and the name packs use (ADR-0065). Absent in payloads
   * stored before it existed; the picture then falls back to `name`. Not set on a period's 流曜 (`stars`).
   */
  key?: string;
};

export type ZiweiPalace = {
  /** Position in the chart: 0 is the 寅 palace, then 卯 …, 丑 is 11. */
  index: number;
  /** Palace role (命宫, 兄弟, …) in the payload language. */
  name: string;
  isBodyPalace: boolean;
  isOriginalPalace: boolean;
  heavenlyStem: string;
  earthlyBranch: string;
  majorStars: ZiweiStar[];
  minorStars: ZiweiStar[];
  adjectiveStars: ZiweiStar[];
  changsheng12: string;
  boshi12: string;
  jiangqian12: string;
  suiqian12: string;
  decadal: { range: [number, number]; heavenlyStem: string; earthlyBranch: string };
  ages: number[];
  /** The role's zh-CN name (命宫, 兄弟, …): language independent. Absent in older payloads. */
  key?: string;
  /** The palace stem as a zh-CN character (甲 … 癸), whatever the payload language. Absent in older payloads. */
  heavenlyStemKey?: string;
};

export type ZiweiPeriod = {
  /** Index of the natal palace the period's 命宫 falls in. */
  index: number;
  name: string;
  heavenlyStem: string;
  earthlyBranch: string;
  /** The twelve roles of the period, aligned with the natal palaces by index. */
  palaceNames: string[];
  /** 四化 stars in the order 禄 权 科 忌. */
  mutagen: string[];
  /** The period's 流曜 per natal palace (names carry the scope, such as `(D)`; no `key`). */
  stars?: ZiweiStar[][];
  nominalAge?: number;
  /** `palaceNames` as zh-CN role names, same order: language independent. Absent in older payloads. */
  palaceKeys?: string[];
};

export type ZiweiOptions = {
  fix_leap: boolean;
  algorithm: 'default' | 'zhongzhou';
  true_solar_time: boolean;
  language: ChartLanguage;
  year_divide: 'normal' | 'exact';
  horoscope_divide: 'normal' | 'exact';
  age_divide: 'normal' | 'birthday';
  /** 晚子时 counts as the next day (iztro `dayDivide: forward`). */
  late_zi_next_day: boolean;
  gender_other_as: 'female' | 'male' | null;
};

export type ZiweiAstrolabe = {
  gender: string;
  solarDate: string;
  lunarDate: string;
  chineseDate: string;
  rawDates: Record<string, unknown>;
  time: string;
  timeRange: string;
  sign: string;
  zodiac: string;
  earthlyBranchOfSoulPalace: string;
  earthlyBranchOfBodyPalace: string;
  soul: string;
  body: string;
  fiveElementsClass: string;
  palaces: ZiweiPalace[];
};

export type ZiweiHoroscope = {
  lunarDate: string;
  solarDate: string;
  decadal: ZiweiPeriod;
  age: ZiweiPeriod;
  yearly: ZiweiPeriod;
  monthly: ZiweiPeriod;
  daily: ZiweiPeriod;
  hourly: ZiweiPeriod;
};

type ZhDates = {
  lunarDate: { lunarMonth: number; lunarDay: number; isLeap: boolean };
  chineseDate: { yearly: string[] };
};

export type ZiweiPayload = {
  library: { name: 'iztro'; version: string };
  options: ZiweiOptions;
  /** The instant the periods are read at (RFC 3339), and the local date and 时辰 index given to iztro. */
  as_of: { at: string; date: string; time_index: number };
  birth: {
    /** The birth place's civil date and clock, `YYYY-MM-DDTHH:mm:ss`. */
    local: string;
    tz: string;
    time_known: 'exact' | 'approximate';
    approximate_time: boolean;
    /** Civil date and 时辰 index given to iztro (after the true solar time shift, if on). */
    date: string;
    time_index: number;
    /** Seconds added to the civil clock for 真太阳时, or null when the option is off. */
    true_solar_shift_seconds: number | null;
  };
  gender_used: 'female' | 'male';
  astrolabe: ZiweiAstrolabe;
  horoscope: ZiweiHoroscope;
  /** Present only when a chart-data pack was passed (ADR-0052): which pack, school and tables were applied. */
  chart_data?: ZiweiChartDataUsed;
  /** The 四化 table the chart used (ADR-0065), so 飞化 can be worked out from the payload alone. Absent in older payloads. */
  mutagen_table?: ZiweiMutagenTable;
};

export type ZiweiMutagenTable = {
  /** The pack's table id, or null for the library's own table. */
  id: string | null;
  /** Heavenly stem (甲 … 癸) -> the zh-CN names (= star keys) of the stars that take 禄 权 科 忌. */
  stems: Record<string, [string, string, string, string]>;
};

/** Bumped when the payload gains or changes a field; part of the cache key, so a stored snapshot of an older shape is recomputed (ADR-0065). */
export const ZIWEI_PAYLOAD_SHAPE = 2;

export type ZiweiChartDataUsed = {
  /** `id@version` of the pack (`opts.chart_pack`) and the hash of its data files. */
  pack: string | null;
  hash: string;
  school: string | null;
  brightness: string | null;
  auxiliary_stars: string | null;
  minor_stars: string | null;
  transformations: string | null;
  /** Stars the rules put somewhere else than iztro did (branches), or added. */
  changes: PlacementChange[];
};

const parsed = new WeakMap<object, ZiweiChartData>();

/** The ziwei chart-data pack a call carries (`opts.chart_data`, the pack's `LoadedMethod.data`), parsed once per object. */
export function ziweiData(files: ProviderOptions['chart_data']): ZiweiChartData | null {
  if (!files || !hasZiweiData(files)) return null; // another adapter's data in a shared options bag is not ours
  const hit = parsed.get(files);
  if (hit) return hit;
  const { data } = parseZiweiData(files);
  if (!data)
    throw new ChartError('CHART_DATA_INVALID', 'The 紫微斗数 chart-data pack is not valid.');
  parsed.set(files, data);
  return data;
}

/** The pack and school a call asks for. `school` is undefined for an id the pack lacks, null when the pack has no schools. */
export function ziweiSchool(
  opts: ProviderOptions,
): { data: ZiweiChartData; school: ZiweiSchool | null | undefined } | null {
  const data = ziweiData(opts.chart_data);
  return data ? { data, school: pickSchool(data, opts.school) } : null;
}

/** What a cache key needs of the pack: null without one (the key then equals the M6 key). */
export function ziweiDataKey(opts: ProviderOptions) {
  const d = ziweiSchool(opts);
  return d
    ? {
        pack: opts.chart_pack ?? null,
        hash: d.data.hash,
        school: d.school?.id ?? opts.school ?? null,
      }
    : null;
}

/** The resolved options (defaults applied): the same object lands in the payload and the cache key. A value passed in `opts` wins over the school's. */
export function resolveZiweiOptions(opts: ProviderOptions = {}): ZiweiOptions {
  const c: ZiweiConventions = ziweiSchool(opts)?.school?.conventions ?? {};
  return {
    fix_leap: opts.fix_leap ?? c.fix_leap ?? true,
    algorithm: opts.algorithm ?? c.algorithm ?? 'default',
    true_solar_time: opts.true_solar_time ?? c.true_solar_time ?? false,
    language: opts.language ?? 'zh-CN',
    year_divide: opts.year_divide ?? c.year_divide ?? 'normal',
    horoscope_divide: opts.horoscope_divide ?? c.horoscope_divide ?? 'normal',
    age_divide: opts.age_divide ?? c.age_divide ?? 'normal',
    late_zi_next_day: opts.late_zi_next_day ?? c.late_zi_next_day ?? true,
    gender_other_as: opts.gender_other_as ?? null,
  };
}

/** 时辰 index for iztro: 0 early 子 (00:00-00:59), 1 丑 … 11 亥, 12 late 子 (23:00-23:59). */
export const timeIndexOf = (hour: number) => (hour === 23 ? 12 : Math.floor((hour + 1) / 2));

const ymd = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
};

/**
 * Seconds to add to the civil clock to get apparent (true) solar time at longitude `lon`, from the
 * instant alone: the Sun's hour angle at that longitude plus 12 h. Independent of the zone and of DST.
 */
export function trueSolarShiftSeconds(instantMs: number, lon: number, clockHours: number): number {
  const ha = HourAngle(Body.Sun, new Date(instantMs), new Observer(0, lon, 0));
  const delta = ((((ha + 12 - clockHours + 12) % 24) + 24) % 24) - 12;
  return Math.round(delta * 3600);
}

function validate(e: unknown): never {
  if (e instanceof Error && /invalid/i.test(e.message))
    throw new ChartError(
      'DATE_OUT_OF_RANGE',
      'The 紫微斗数 library cannot chart this date (for example the days dropped in October 1582).',
    );
  throw e;
}

/** The ziwei provider's payload. Throws ChartError when the chart is not computable, RangeError for a bad timestamp. */
export async function ziweiFacts(
  input: ProviderInput,
  opts: ProviderOptions = {},
): Promise<ZiweiPayload> {
  const { birth, approximate_time } = requireBirth(input);
  const gender = requireGender(input, opts);
  const o = resolveZiweiOptions(opts);
  const w = wallParts(birth.datetime, birth.tz);
  const wallMs = utcMs(w);
  let shift: number | null = null;
  if (o.true_solar_time) {
    const lon = birth.location?.lon;
    if (lon === undefined)
      throw new ChartError(
        'LONGITUDE_REQUIRED',
        'True solar time needs the birth longitude; it is not replaced by the time zone.',
      );
    shift = trueSolarShiftSeconds(epochMs(birth.datetime), lon, w.h + w.mi / 60 + w.s / 3600);
  }
  const used = new Date(wallMs + (shift ?? 0) * 1000);
  const dateStr = ymd(used.getTime());
  const timeIndex = timeIndexOf(used.getUTCHours());
  const asOf = asOfOf(input, opts);
  const aw = wallParts(asOf, input.tz);
  const asOfDate = `${aw.y}-${aw.mo}-${aw.d}`;
  const asOfIndex = timeIndexOf(aw.h);

  const picked = ziweiSchool(opts);
  if (picked && picked.school === undefined)
    throw new ChartError('SCHOOL_UNKNOWN', 'The chart-data pack has no school with that id.');
  const school = picked?.school ?? null;
  const data = picked?.data;
  const bright = school?.brightness ? data?.brightness[school.brightness] : undefined;
  const hua = school?.transformations ? data?.transformations[school.transformations] : undefined;
  const sets: { set: RuleSet; role: 'auxiliary' | 'minor' }[] = [];
  const aux = school?.auxiliary_stars ? data?.auxiliary[school.auxiliary_stars] : undefined;
  const minor = school?.minor_stars ? data?.minor[school.minor_stars] : undefined;
  if (aux) sets.push({ set: aux, role: 'auxiliary' });
  if (minor) sets.push({ set: minor, role: 'minor' });

  const { astro, util } = await import('iztro');
  try {
    // The tables go to iztro as its own per-chart config; 子-first lists become iztro's 寅-first ones.
    const config = {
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
    };
    const build = (language: string, extra: object = {}) =>
      astro.withOptions({
        type: 'solar',
        dateStr,
        timeIndex,
        gender: gender === 'male' ? '男' : '女',
        fixLeap: o.fix_leap,
        language: language as 'zh-CN',
        config: { ...config, ...extra } as never,
      });
    const a = build(o.language === 'en' ? 'en-US' : o.language);
    const h = a.horoscope(asOfDate, asOfIndex);
    // JSON round trip: plain data, no class instances or methods. `copyright` carries the current
    // year (the clock), so it is dropped to keep the payload deterministic.
    const { copyright: _c, ...astrolabe } = JSON.parse(JSON.stringify(a)) as ZiweiAstrolabe & {
      copyright?: string;
    };
    // The same chart in zh-CN: the rules read it, and it names every star and palace role once, for all languages (keys).
    const zh = o.language === 'zh-CN' ? a : build('zh-CN');
    const zhChart = JSON.parse(JSON.stringify(zh)) as ZiweiAstrolabe & { rawDates: ZhDates };
    const toZh = new Map<string, string>();
    const toLocal = new Map<string, string>();
    zhChart.palaces.forEach((p, i) => {
      for (const k of ['majorStars', 'minorStars', 'adjectiveStars'] as const)
        p[k].forEach((star, j) => {
          const local = astrolabe.palaces[i]?.[k][j]?.name ?? star.name;
          toZh.set(local, star.name);
          toLocal.set(star.name, local);
        });
    });
    let changes: PlacementChange[] = [];
    if (sets.length) {
      // The rules read the chart in zh-CN (star names, 干支); the payload language only renames the stars.
      const dates = zhChart.rawDates;
      const flow =
        o.horoscope_divide === o.year_divide
          ? dates
          : (
              JSON.parse(JSON.stringify(build('zh-CN', { yearDivide: o.horoscope_divide }))) as {
                rawDates: ZhDates;
              }
            ).rawDates;
      const pillar = (d: ZhDates) => ({
        stem: STEMS.indexOf(d.chineseDate.yearly[0] ?? ''),
        branch: BRANCHES.indexOf(d.chineseDate.yearly[1] ?? ''),
      });
      const palaceOf = (branch: string) => (BRANCHES.indexOf(branch) + 10) % 12;
      const ld = dates.lunarDate;
      changes = applyPlacement(
        astrolabe,
        sets,
        {
          month:
            (((ld.lunarMonth + (ld.isLeap && o.fix_leap && ld.lunarDay > 15 ? 1 : 0) - 1) % 12) +
              12) %
            12,
          day_count: ld.lunarDay - 1,
          hour: timeIndex % 12,
          year: pillar(dates),
          flow_year: pillar(flow),
          soul: palaceOf(zhChart.earthlyBranchOfSoulPalace),
          body: palaceOf(zhChart.earthlyBranchOfBodyPalace),
          year_stem: dates.chineseDate.yearly[0] ?? '',
        },
        {
          brightness: (star) => bright?.stars[star],
          mutagens: (stem) => hua?.stems[stem],
        },
        {
          brightness: (star, palace) => util.getBrightness(star as never, palace),
          mutagen: (star, stem) => util.getMutagen(star as never, stem as never),
        },
        o.language,
        (zhName) => toLocal.get(zhName) ?? zhName,
        (local) => toZh.get(local) ?? local,
      );
    }
    // Language independent keys (ADR-0065), set last so stars the pack added or moved get one too.
    astrolabe.palaces.forEach((p, i) => {
      const zp = zhChart.palaces[i];
      if (zp) Object.assign(p, { key: zp.name, heavenlyStemKey: zp.heavenlyStem });
      for (const k of ['majorStars', 'minorStars', 'adjectiveStars'] as const)
        for (const star of p[k]) star.key = toZh.get(star.name) ?? star.name;
    });
    const horoscope = JSON.parse(JSON.stringify(h)) as ZiweiHoroscope;
    const zhHoroscope = (o.language === 'zh-CN'
      ? h
      : zh.horoscope(asOfDate, asOfIndex)) as unknown as ZiweiHoroscope;
    for (const k of ['decadal', 'age', 'yearly', 'monthly', 'daily', 'hourly'] as const)
      horoscope[k].palaceKeys = [...zhHoroscope[k].palaceNames];
    // The 四化 table in force: the school's table where it has the stem, else the library's own (also zh-CN names).
    const stems = Object.fromEntries(
      [...STEMS].map((stem) => [
        stem,
        hua?.stems[stem] ?? util.getMutagensByHeavenlyStem(stem as never),
      ]),
    ) as ZiweiMutagenTable['stems'];
    return {
      library: { name: 'iztro', version: LIB_VERSIONS.iztro },
      options: o,
      as_of: { at: asOf, date: asOfDate, time_index: asOfIndex },
      birth: {
        local: `${w.y}-${String(w.mo).padStart(2, '0')}-${String(w.d).padStart(2, '0')}T${String(w.h).padStart(2, '0')}:${String(w.mi).padStart(2, '0')}:${String(w.s).padStart(2, '0')}`,
        tz: birth.tz,
        time_known: birth.time_known === 'exact' ? 'exact' : 'approximate',
        approximate_time,
        date: dateStr,
        time_index: timeIndex,
        true_solar_shift_seconds: shift,
      },
      gender_used: gender,
      astrolabe,
      horoscope,
      mutagen_table: { id: hua?.id ?? null, stems },
      ...(data && {
        chart_data: {
          pack: opts.chart_pack ?? null,
          hash: data.hash,
          school: school?.id ?? null,
          brightness: bright?.id ?? null,
          auxiliary_stars: aux?.id ?? null,
          minor_stars: minor?.id ?? null,
          transformations: hua?.id ?? null,
          changes,
        },
      }),
    };
  } catch (e) {
    return validate(e);
  }
}
