// 八字 facts for an entity's birth (SPEC §12.6) via lunar-typescript (6tail, MIT). Raw facts only: four
// pillars, 日主, 十神, 五行 counts, 大运 and the 流年 of the reading year. No judgement text (P2).
// Conventions (ADR-0046), the same as the `lunar` provider's (ADR-0015):
//   - year and month pillars: the absolute instant against the 节 (立春 starts the year, not 正月初一),
//     read on the UTC+8 clock the library computes 节气 on;
//   - day and hour pillars: the birth place's local civil date and clock;
//   - 子时: 23:00-23:59 takes the next day's 日柱 only with `late_zi_next_day` (default false); its hour
//     stem is always the next day's (五鼠遁 on a continuous cycle), as in the `lunar` provider;
//   - 大运 start by the library's rule sect 1 (3 days = 1 year, 1 day = 4 months, 1 时辰 = 10 days), or sect 2
//     (`yun_method: minute`, the same ratio counted to the minute);
//   - options and schools of a chart-data pack (ADR-0052): `jie_boundary: day` changes the year and month pillars from
//     0:00 of the 节 day, `true_solar_time` shifts the clock the day and hour pillars read (the 节 stay absolute), and the
//     pack's tables rename the 十神, replace the 藏干 and supply the 纳音 and 十二长生 shown with `show_nayin` / `show_twelve_stages`.
import { LunarUtil } from 'lunar-typescript';
import { epochMs } from '../time.js';
import { asOfOf, ChartError, LIB_VERSIONS, requireBirth, requireGender } from './chart.js';
import { pickSchool } from './chart-data.js';
import {
  type BaziChartData,
  type BaziConventions,
  type BaziSchool,
  hasBaziData,
  parseBaziData,
} from './chart-data-bazi.js';
import { lunarOf } from './lunar.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { chinaWall, utcMs, type Wall, wallParts } from './wall.js';
import { trueSolarShiftSeconds } from './ziwei.js';

export type Element = '木' | '火' | '土' | '金' | '水';
export const ELEMENTS: readonly Element[] = ['木', '火', '土', '金', '水'];

export type BaziPillar = {
  stem: string;
  branch: string;
  ganzhi: string;
  stem_element: Element;
  branch_element: Element;
  /** 藏干, principal stem first. */
  hidden_stems: string[];
  /** 十神 of the stem against the 日主; `日主` for the day pillar's own stem. */
  ten_god_stem: string;
  ten_gods_hidden: string[];
  /** 纳音 of the pillar (only with `show_nayin`). */
  nayin?: string;
  /** 十二长生 stage of the branch against the 日主 (only with `show_twelve_stages`). */
  twelve_stage?: string;
};

export type BaziCycle = {
  ganzhi: string;
  ten_god_stem: string;
  /** 虚岁 range, as lunar-typescript counts it. */
  start_age: number;
  end_age: number;
  start_year: number;
  end_year: number;
};

/**
 * The resolved options. `late_zi_next_day` is always there; the others only when they differ from the default, so a call
 * without a pack or new option writes the bytes M6 wrote.
 */
export type BaziOptions = {
  late_zi_next_day: boolean;
  yun_method?: 'minute';
  jie_boundary?: 'day';
  true_solar_time?: true;
  show_nayin?: true;
  show_twelve_stages?: true;
};

export type BaziChartDataUsed = {
  /** `id@version` of the pack (`opts.chart_pack`) and the hash of its data files. */
  pack: string | null;
  hash: string;
  school: string | null;
  ten_gods: string | null;
  hidden_stems: string | null;
  nayin: string | null;
  twelve_stages: string | null;
};

export type BaziPayload = {
  library: { name: 'lunar-typescript'; version: string };
  options: BaziOptions & { gender_other_as: 'female' | 'male' | null; as_of: string };
  birth: {
    /** The birth place's civil date and clock, `YYYY-MM-DDTHH:mm:ss`. */
    local: string;
    tz: string;
    time_known: 'exact' | 'approximate';
    approximate_time: boolean;
    /** Seconds added to the civil clock for 真太阳时 (only with `true_solar_time`). */
    true_solar_shift_seconds?: number;
  };
  gender_used: 'female' | 'male';
  pillars: { year: BaziPillar; month: BaziPillar; day: BaziPillar; hour: BaziPillar };
  day_master: { stem: string; element: Element; yin_yang: '阳' | '阴' };
  /** Counts over the eight visible characters, and with the 藏干 added. */
  element_counts: { visible: Record<Element, number>; with_hidden_stems: Record<Element, number> };
  da_yun: {
    forward: boolean;
    /** Time from birth to the first 大运. */
    start: { years: number; months: number; days: number; hours: number };
    /** Civil date (UTC+8 calendar) the first 大运 starts. */
    start_date: string;
    start_age: number;
    cycles: BaziCycle[];
  };
  liu_nian: {
    year: number;
    ganzhi: string;
    ten_god_stem: string;
    /** 虚岁 in `year`. */
    age: number;
    /** Index into `da_yun.cycles`, or null before the first 大运. */
    da_yun_index: number | null;
  };
  /** Present only when a chart-data pack was passed (ADR-0052). */
  chart_data?: BaziChartDataUsed;
};

const pad = (n: number) => String(n).padStart(2, '0');
const elementOf = (c: string) => (LunarUtil.WU_XING_GAN[c] ?? LunarUtil.WU_XING_ZHI[c]) as Element;
const emptyCounts = (): Record<Element, number> => ({ 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 });
const STEMS = '甲乙丙丁戊己庚辛壬癸';
export const cycleName = (year: number) => LunarUtil.JIA_ZI[(((year - 4) % 60) + 60) % 60] ?? '';

/** 十神 of stem `other` against 日主 `master` (lunar-typescript's table). */
export const tenGod = (master: string, other: string) => LunarUtil.SHI_SHEN[master + other] ?? '';

const parsed = new WeakMap<object, BaziChartData>();

/** The bazi chart-data pack a call carries (`opts.chart_data`, the pack's `LoadedMethod.data`), parsed once per object. */
export function baziData(files: ProviderOptions['chart_data']): BaziChartData | null {
  if (!files || !hasBaziData(files)) return null; // another adapter's data in a shared options bag is not ours
  const hit = parsed.get(files);
  if (hit) return hit;
  const { data } = parseBaziData(files);
  if (!data) throw new ChartError('CHART_DATA_INVALID', 'The 八字 chart-data pack is not valid.');
  parsed.set(files, data);
  return data;
}

/** The pack and school a call asks for. `school` is undefined for an id the pack lacks, null when the pack has no schools. */
export function baziSchool(
  opts: ProviderOptions,
): { data: BaziChartData; school: BaziSchool | null | undefined } | null {
  const data = baziData(opts.chart_data);
  return data ? { data, school: pickSchool(data, opts.school) } : null;
}

export interface BaziResolved {
  late_zi_next_day: boolean;
  yun_method: 'three_days' | 'minute';
  jie_boundary: 'exact' | 'day';
  true_solar_time: boolean;
  show_nayin: boolean;
  show_twelve_stages: boolean;
}

/** Defaults applied: a value passed in `opts` beats the school's convention, which beats the built-in default. */
export function resolveBaziOptions(opts: ProviderOptions = {}): BaziResolved {
  const c: BaziConventions = baziSchool(opts)?.school?.conventions ?? {};
  return {
    late_zi_next_day: opts.late_zi_next_day ?? c.late_zi_next_day ?? false,
    yun_method: opts.yun_method ?? c.yun_method ?? 'three_days',
    jie_boundary: opts.jie_boundary ?? c.jie_boundary ?? 'exact',
    true_solar_time: opts.bazi_true_solar_time ?? c.true_solar_time ?? false,
    show_nayin: opts.show_nayin ?? c.show_nayin ?? false,
    show_twelve_stages: opts.show_twelve_stages ?? c.show_twelve_stages ?? false,
  };
}

/** The options as the payload and the cache key record them: the new ones only when they are not the default. */
export function baziOptionsOf(r: BaziResolved): BaziOptions {
  return {
    late_zi_next_day: r.late_zi_next_day,
    ...(r.yun_method === 'minute' && { yun_method: 'minute' as const }),
    ...(r.jie_boundary === 'day' && { jie_boundary: 'day' as const }),
    ...(r.true_solar_time && { true_solar_time: true as const }),
    ...(r.show_nayin && { show_nayin: true as const }),
    ...(r.show_twelve_stages && { show_twelve_stages: true as const }),
  };
}

/** What a cache key needs of the pack: null without one (the key then equals the M6 key). */
export function baziDataKey(opts: ProviderOptions) {
  const d = baziSchool(opts);
  return d
    ? {
        pack: opts.chart_pack ?? null,
        hash: d.data.hash,
        school: d.school?.id ?? opts.school ?? null,
      }
    : null;
}

/** The tables a school selects; a name or value a table lacks keeps the library's. */
export function tablesOf(opts: ProviderOptions) {
  const picked = baziSchool(opts);
  if (picked && picked.school === undefined)
    throw new ChartError('SCHOOL_UNKNOWN', 'The chart-data pack has no school with that id.');
  const school = picked?.school ?? null;
  const data = picked?.data;
  const gods = school?.ten_gods ? data?.ten_gods[school.ten_gods] : undefined;
  const hidden = school?.hidden_stems ? data?.hidden_stems[school.hidden_stems] : undefined;
  const nayin = school?.nayin ? data?.nayin[school.nayin] : undefined;
  const stages = school?.twelve_stages ? data?.twelve_stages[school.twelve_stages] : undefined;
  return {
    data,
    school,
    used: data && {
      pack: opts.chart_pack ?? null,
      hash: data.hash,
      school: school?.id ?? null,
      ten_gods: gods?.id ?? null,
      hidden_stems: hidden?.id ?? null,
      nayin: nayin?.id ?? null,
      twelve_stages: stages?.id ?? null,
    },
    name: (god: string) => gods?.names[god] ?? god,
    hidden: (branch: string) => hidden?.branches[branch],
    nayin: (gz: string) => nayin?.ganzhi[gz] ?? LunarUtil.NAYIN[gz] ?? '',
    /** 十二长生 of `branch` for the 日主 `stem`: the pack's row, else the library's rule (yang stems run forward, yin stems backward). */
    stage: (stem: string, branch: string) => {
      const b = BRANCHES.indexOf(branch);
      const row = stages?.stems[stem];
      if (row) return row[b] ?? '';
      const offset = LunarUtil.CHANG_SHENG_OFFSET[stem] ?? 0;
      return (
        LunarUtil.CHANG_SHENG[
          (((offset + (STEMS.indexOf(stem) % 2 === 0 ? b : -b)) % 12) + 12) % 12
        ] ?? ''
      );
    },
  };
}
export type Tables = ReturnType<typeof tablesOf>;
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';

export function pillar(
  ganzhi: string,
  master: string,
  isDay: boolean,
  t: Tables,
  o: BaziResolved,
): BaziPillar {
  const stem = ganzhi.charAt(0);
  const branch = ganzhi.charAt(1);
  const hidden = t.hidden(branch) ?? [...(LunarUtil.ZHI_HIDE_GAN[branch] ?? [])];
  return {
    stem,
    branch,
    ganzhi,
    stem_element: elementOf(stem),
    branch_element: elementOf(branch),
    hidden_stems: hidden,
    ten_god_stem: t.name(isDay ? '日主' : tenGod(master, stem)),
    ten_gods_hidden: hidden.map((h) => t.name(tenGod(isDay ? stem : master, h))),
    ...(o.show_nayin && { nayin: t.nayin(ganzhi) }),
    ...(o.show_twelve_stages && { twelve_stage: t.stage(master, branch) }),
  };
}

/** The library throws plain errors for a date it cannot read; a chart refuses that date in a typed way. */
export function calendar<T>(read: () => T): T {
  try {
    return read();
  } catch (e) {
    if (e instanceof ChartError) throw e;
    throw new ChartError(
      'DATE_OUT_OF_RANGE',
      'The 八字 library cannot chart this date (for example the days dropped in October 1582).',
    );
  }
}

/** A wall clock read from milliseconds taken as UTC (the shifted birth clock for 真太阳时). */
export function wallOfMs(ms: number): Wall {
  const [y = 0, mo = 0, d = 0, h = 0, mi = 0, s = 0] = new Date(ms)
    .toISOString()
    .slice(0, 19)
    .split(/[-T:]/)
    .map(Number);
  return { y, mo, d, h, mi, s };
}

/** The bazi provider's payload. Throws ChartError when the chart is not computable, RangeError for a bad timestamp. */
export function baziFacts(input: ProviderInput, opts: ProviderOptions = {}): BaziPayload {
  const { birth, approximate_time } = requireBirth(input);
  const gender = requireGender(input, opts);
  const o = resolveBaziOptions(opts);
  const tables = tablesOf(opts);
  const w = wallParts(birth.datetime, birth.tz);
  let shift: number | undefined;
  if (o.true_solar_time) {
    const lon = birth.location?.lon;
    if (lon === undefined)
      throw new ChartError(
        'LONGITUDE_REQUIRED',
        'True solar time needs the birth longitude; it is not replaced by the time zone.',
      );
    shift = trueSolarShiftSeconds(epochMs(birth.datetime), lon, w.h + w.mi / 60 + w.s / 3600);
  }
  const used = shift === undefined ? w : wallOfMs(utcMs(w) + shift * 1000);
  const asOf = asOfOf(input, opts);
  const localYear = wallParts(asOf, input.tz).y;
  return calendar(() =>
    baziOf(opts, o, tables, { birth, approximate_time, gender, w, used, shift, asOf, localYear }),
  );
}

type Parts = {
  birth: NonNullable<ProviderInput['birth']>;
  approximate_time: boolean;
  gender: 'male' | 'female';
  /** The birth place's civil clock, and the clock the day and hour pillars read (shifted for 真太阳时). */
  w: Wall;
  used: Wall;
  shift: number | undefined;
  asOf: string;
  localYear: number;
};

function baziOf(
  opts: ProviderOptions,
  o: BaziResolved,
  t: Tables,
  { birth, approximate_time, gender, w, used, shift, asOf, localYear }: Parts,
): BaziPayload {
  const local = lunarOf(used);
  const china = lunarOf(chinaWall(birth.datetime));
  const dayGz = o.late_zi_next_day ? local.getDayInGanZhiExact() : local.getDayInGanZhiExact2();
  const master = dayGz.charAt(0);
  const day = o.jie_boundary === 'day';
  const pillars = {
    year: pillar(
      day ? china.getYearInGanZhiByLiChun() : china.getYearInGanZhiExact(),
      master,
      false,
      t,
      o,
    ),
    month: pillar(
      day ? china.getMonthInGanZhi() : china.getMonthInGanZhiExact(),
      master,
      false,
      t,
      o,
    ),
    day: pillar(dayGz, master, true, t, o),
    hour: pillar(local.getTimeInGanZhi(), master, false, t, o),
  };
  const visible = emptyCounts();
  const withHidden = emptyCounts();
  for (const p of Object.values(pillars)) {
    visible[p.stem_element] += 1;
    visible[p.branch_element] += 1;
    withHidden[p.stem_element] += 1;
    withHidden[p.branch_element] += 1;
    for (const h of p.hidden_stems) withHidden[elementOf(h)] += 1;
  }

  const yun = china
    .getEightChar()
    .getYun(gender === 'male' ? 1 : 0, o.yun_method === 'minute' ? 2 : 1);
  const cycles = yun
    .getDaYun(11)
    .filter((d) => d.getIndex() > 0)
    .map((d) => ({
      ganzhi: d.getGanZhi(),
      ten_god_stem: t.name(tenGod(master, d.getGanZhi().charAt(0))),
      start_age: d.getStartAge(),
      end_age: d.getEndAge(),
      start_year: d.getStartYear(),
      end_year: d.getEndYear(),
    }));

  const flow = lunarOf(chinaWall(asOf));
  const flowGz = day ? flow.getYearInGanZhiByLiChun() : flow.getYearInGanZhiExact();
  const flowYear = cycleName(localYear) === flowGz ? localYear : localYear - 1;
  const cycleIndex = cycles.findIndex((c) => c.start_year <= flowYear && flowYear <= c.end_year);
  const start = yun.getStartSolar();
  return {
    library: { name: 'lunar-typescript', version: LIB_VERSIONS['lunar-typescript'] },
    options: { ...baziOptionsOf(o), gender_other_as: opts.gender_other_as ?? null, as_of: asOf },
    birth: {
      local: `${w.y}-${pad(w.mo)}-${pad(w.d)}T${pad(w.h)}:${pad(w.mi)}:${pad(w.s)}`,
      tz: birth.tz,
      time_known: birth.time_known === 'exact' ? 'exact' : 'approximate',
      approximate_time,
      ...(shift !== undefined && { true_solar_shift_seconds: shift }),
    },
    gender_used: gender,
    pillars,
    day_master: {
      stem: master,
      element: elementOf(master),
      yin_yang: STEMS.indexOf(master) % 2 === 0 ? '阳' : '阴',
    },
    element_counts: { visible, with_hidden_stems: withHidden },
    da_yun: {
      forward: yun.isForward(),
      start: {
        years: yun.getStartYear(),
        months: yun.getStartMonth(),
        days: yun.getStartDay(),
        hours: yun.getStartHour(),
      },
      start_date: start.toYmd(),
      start_age: cycles[0]?.start_age ?? 0,
      cycles,
    },
    liu_nian: {
      year: flowYear,
      ganzhi: flowGz,
      ten_god_stem: t.name(tenGod(master, flowGz.charAt(0))),
      age: flowYear - w.y + 1,
      da_yun_index: cycleIndex < 0 ? null : cycleIndex,
    },
    ...(t.used && { chart_data: t.used }),
  };
}
