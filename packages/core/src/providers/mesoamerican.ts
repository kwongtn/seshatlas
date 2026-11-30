// Mesoamerican calendar facts for an entity's birth date (SPEC §12.9, MM.3a): the Long Count, Tzolk'in, Haab, Calendar
// Round, thirteen-day group, Lord of the Night, year bearer and Aztec day, and last `dreamspell`, the Dreamspell count of the civil
// date (R-3a4, ADR-0133: a modern count, 1990, not the traditional one). A day is named and nothing says what it means
// (P2). The cycle rules are in `mesoamerican-calendar.ts`; names, constants and conventions come from the chart-data pack
// (`chart-data-mesoamerican.ts`), there is no library. Only the civil date of the birth is read (contract 5.4): any
// `time_known`, no gender, no place. Display names the render needs travel in `labels` (as Western's do), so a stored
// payload renders without the pack, whatever happens to the pack later.
import { ChartError, civilDateOf, requireBirthDate } from './chart.js';
import { type I18nName, pickSchool } from './chart-data.js';
import {
  type DaySign,
  type DreamspellPosition,
  dreamspellRow,
  hasMesoamericanData,
  type MesoamericanChartData,
  type MesoamericanSchool,
  parseMesoamericanData,
  signIndex,
} from './chart-data-mesoamerican.js';
import {
  type AztecAlignment,
  aztecDay,
  type CivilDate,
  checkDateRange,
  haab,
  jdnOf,
  type LongCount,
  longCount,
  lordOfNight,
  thirteenDayGroup,
  tzolkin,
  yearBearer,
} from './mesoamerican-calendar.js';
import {
  type DreamspellKin,
  dreamspellKin,
  dreamspellPositions,
} from './mesoamerican-dreamspell.js';
import { isChinese, isTraditional, type ProviderInput, type ProviderOptions } from './types.js';

export type Label = { name: I18nName; kiche?: I18nName; glyph?: string };
type Day = { number: number; sign: string };
type HaabPair = { day: number; month: string };

/** A kin of the Dreamspell count: `seal` is the pack key of the seal, `tone` the number 1 to 13. */
export type DreamspellCell = { kin: number; seal: string; tone: number };
/** The rows of the pack that the school's Dreamspell row stands for (ids), and whether its Guide table is a draft. */
export type DreamspellConventions = {
  row: string;
  guide: string;
  analog: string;
  antipode: string;
  occult: string;
  /** The row of position names, or null when the positions are called by plain words (which are UI strings, not pack data). */
  names: string | null;
  draft: boolean;
};
/**
 * The Dreamspell count of the civil date (SPEC §12.9 after R-3a4): a modern count (1990), not the Tzolk'in position, and independent
 * of the correlation. No kin on a 29 February (`leap_day`), and nothing is computed for a school that names no row (`not_in_pack`).
 */
export type DreamspellPayload = {
  count: 'dreamspell';
} & (
  | {
      kin: number;
      seal: string;
      tone: number;
      positions: {
        guide: DreamspellCell;
        analog: DreamspellCell;
        antipode: DreamspellCell;
        occult: DreamspellCell;
      };
      conventions: DreamspellConventions;
    }
  | {
      kin: null;
      seal: null;
      tone: null;
      positions: null;
      conventions: DreamspellConventions | null;
      reason: 'leap_day' | 'not_in_pack';
    }
);
/** The names the Dreamspell block uses: seals by pack key, tones by number as text, and the five position names when the row shows them. */
export type DreamspellLabels = {
  seals: Record<string, Label>;
  tones: Record<string, Label>;
  positions?: Record<DreamspellPosition, I18nName>;
};

/** Keys in the order of SPEC §12.9, then `labels` (an addition: the names a render needs), and last `dreamspell` (R-3a4). */
export type MesoamericanPayload = {
  long_count: LongCount;
  tzolkin: Day;
  haab: HaabPair;
  calendar_round: { tzolkin: Day; haab: HaabPair };
  thirteen_day_group: { index: number; first_sign: string; day: number };
  lord_of_night: { g: number };
  year_bearer: { offset: number; number: number; sign: string };
  aztec: {
    number: number;
    sign: string;
    group: { index: number; first_sign: string };
    alignment: string;
  };
  /** No library is used. */
  library: Record<string, never>;
  options: { correlation: number; aztec_alignment: string; show_kiche: boolean };
  /** `pack` is `id@version` of the pack the data came from (null when the caller gave none). */
  pack: { pack: string | null; hash: string; school: string };
  /** The names of the signs, period and lord this payload uses, by pack key. */
  labels: {
    maya: Record<string, Label>;
    nahuatl: Record<string, Label>;
    haab: Record<string, Label>;
    lords: Record<string, Label>;
    /** Present with a kin. */
    dreamspell?: DreamspellLabels;
    /** R-3a5: the 20 Maya signs of the school's table in the count's order (the position, from 1, is the number in the Tzolk'in); no `glyph`. Absent from a payload stored before. */
    day_signs: { key: string; name: I18nName; kiche?: I18nName }[];
    /** R-3a5: the 19 periods in the order of the year, the five-day period last (the position, from 1, is the number of the period). Absent from a payload stored before. */
    haab_months: { key: string; name: I18nName }[];
  };
  /** Absent from a payload stored before R-3a4 (or by a pack without the file): drawn as `not_in_pack`. */
  dreamspell?: DreamspellPayload;
};

const parsed = new WeakMap<object, MesoamericanChartData | null>();

/** The pack's data of a call: undefined without a pack of this adapter, null when it is invalid (parsed once per object). */
function load(files: ProviderOptions['chart_data']): MesoamericanChartData | null | undefined {
  if (!files || !hasMesoamericanData(files)) return undefined; // another adapter's data in a shared bag is not ours
  if (!parsed.has(files)) parsed.set(files, parseMesoamericanData(files).data);
  return parsed.get(files);
}

/** The pack of a call, or a typed refusal: with no library behind it, no pack means no names and no constants. */
export function mesoamericanData(files: ProviderOptions['chart_data']): MesoamericanChartData {
  const d = load(files);
  if (d === undefined)
    throw new ChartError(
      'CHART_DATA_INVALID',
      'The Mesoamerican chart-data pack is not installed or not enabled.',
    );
  if (d === null)
    throw new ChartError('CHART_DATA_INVALID', 'The Mesoamerican chart-data pack is not valid.');
  return d;
}

/** What a cache key needs of the pack: null without a usable one. Never throws (a key is built before a chart is tried). */
export function mesoamericanDataKey(opts: ProviderOptions) {
  const d = load(opts.chart_data);
  if (!d) return null;
  return {
    pack: opts.chart_pack ?? null,
    hash: d.hash,
    school: pickSchool(d, opts.school)?.id ?? opts.school ?? null,
  };
}

const at = <T>(xs: readonly T[], i: number): T => {
  const x = xs[i];
  if (x === undefined)
    throw new ChartError('CHART_DATA_INVALID', 'A table of the Mesoamerican pack is too short.');
  return x;
};
const own = <T>(o: Record<string, T>, k: string | undefined): T | undefined =>
  k !== undefined && Object.hasOwn(o, k) ? o[k] : undefined;
const labelOf = (x: { name: I18nName; kiche?: I18nName; glyph?: string }): Label => ({
  name: x.name,
  ...(x.kiche !== undefined && { kiche: x.kiche }),
  ...(x.glyph !== undefined && { glyph: x.glyph }),
});

export interface MesoamericanResolved {
  school: MesoamericanSchool;
  correlation: number;
  aztec_alignment: string;
  show_kiche: boolean;
}

/**
 * The options a call resolves to: a value the person set beats the school's, which beats the pack's default school.
 * `correlation` must be the `jdn` of a row, `aztec_alignment` a row id, `school` a school of the pack.
 */
export function resolveMesoamericanOptions(
  data: MesoamericanChartData,
  opts: ProviderOptions,
): MesoamericanResolved {
  const school = pickSchool(data, opts.school);
  if (school === undefined)
    throw new ChartError('SCHOOL_UNKNOWN', 'The chart-data pack has no school with that id.');
  if (school === null)
    throw new ChartError('CHART_DATA_INVALID', 'The Mesoamerican chart-data pack has no school.');
  const row =
    opts.correlation === undefined
      ? own(data.correlations, school.correlation)
      : Object.values(data.correlations).find((c) => c.jdn === opts.correlation);
  if (!row)
    throw new ChartError(
      'OPTION_INVALID',
      'The correlation must be the day number of a correlation row of the pack.',
    );
  const alignment = own(data.aztec_alignments, opts.aztec_alignment ?? school.aztec_alignment);
  if (!alignment)
    throw new ChartError('OPTION_INVALID', 'The pack has no Aztec alignment with that id.');
  if (opts.show_kiche !== undefined && typeof opts.show_kiche !== 'boolean')
    throw new ChartError('OPTION_INVALID', 'show_kiche must be true or false.');
  return {
    school,
    correlation: row.jdn,
    aztec_alignment: alignment.id,
    show_kiche: opts.show_kiche ?? false,
  };
}

const noKin = (reason: 'leap_day' | 'not_in_pack', conventions: DreamspellConventions | null) =>
  ({
    count: 'dreamspell',
    kin: null,
    seal: null,
    tone: null,
    positions: null,
    conventions,
    reason,
  }) as const;

/** The Dreamspell block of the civil date under the school's row, and the names it uses (none without a kin). Reads no place and no correlation. */
function dreamspellOf(
  date: CivilDate,
  data: MesoamericanChartData,
  school: MesoamericanSchool,
): { block: DreamspellPayload; labels?: DreamspellLabels } {
  const ds = data.dreamspell;
  const id = school.dreamspell;
  const row = ds && id !== undefined ? own(ds.rows, id) : undefined;
  const resolved = ds && id !== undefined ? dreamspellRow(ds, id) : undefined;
  if (!ds || !row || !resolved) return { block: noKin('not_in_pack', null) };
  const conventions: DreamspellConventions = {
    row: row.id,
    guide: row.guide,
    analog: row.analog,
    antipode: row.antipode,
    occult: row.occult,
    names: row.names ?? null,
    draft: own(ds.guides, row.guide)?.draft === true,
  };
  const day = dreamspellKin(date);
  if (day.kin === null) return { block: noKin('leap_day', conventions) };
  const four = dreamspellPositions(day, resolved.rules);
  const sealKey = (k: DreamspellKin) => at(ds.seals.list, k.seal - 1).key;
  const cell = (k: DreamspellKin): DreamspellCell => ({
    kin: k.kin,
    seal: sealKey(k),
    tone: k.tone,
  });
  const used = [day, four.guide, four.analog, four.antipode, four.occult];
  const n = resolved.names;
  return {
    block: {
      count: 'dreamspell',
      kin: day.kin,
      seal: sealKey(day),
      tone: day.tone,
      positions: {
        guide: cell(four.guide),
        analog: cell(four.analog),
        antipode: cell(four.antipode),
        occult: cell(four.occult),
      },
      conventions,
    },
    labels: {
      seals: Object.fromEntries(
        used.map((k) => [sealKey(k), labelOf(at(ds.seals.list, k.seal - 1))]),
      ),
      tones: Object.fromEntries(
        used.map((k) => [String(k.tone), labelOf(at(ds.tones.list, k.tone - 1))]),
      ),
      ...(n && {
        positions: {
          destiny: n.destiny,
          guide: n.guide,
          analog: n.analog,
          antipode: n.antipode,
          occult: n.occult,
        },
      }),
    },
  };
}

/** The provider's payload. Throws ChartError when the chart is not computable (never a guess). */
export function mesoamericanFacts(
  input: ProviderInput,
  opts: ProviderOptions = {},
): MesoamericanPayload {
  const date = civilDateOf(requireBirthDate(input));
  checkDateRange(date);
  const data = mesoamericanData(opts.chart_data);
  const o = resolveMesoamericanOptions(data, opts);
  const signs = data.day_signs[o.school.day_signs];
  const months = data.haab_months[o.school.haab_months];
  const lords = data.lords[o.school.lords];
  const bearer = data.year_bearers[o.school.year_bearer];
  const alignment = data.aztec_alignments[o.aztec_alignment];
  if (!signs || !months || !lords || !bearer || !alignment)
    throw new ChartError('CHART_DATA_INVALID', 'The school names a table the pack lacks.');
  const jdn = jdnOf(date);
  const n = jdn - o.correlation;

  const mayaKey = (i: number) => at(signs.maya, i).key;
  const nahuatlKey = (i: number) => at(signs.nahuatl, i).key;
  const day = (d: { number: number; sign: number }): Day => ({
    number: d.number,
    sign: mayaKey(d.sign),
  });
  const monthKey = (i: number) => at(months.months, i).key;
  const t = tzolkin(n);
  const h = haab(n);
  const hp: HaabPair = { day: h.day, month: monthKey(h.month) };
  const g = thirteenDayGroup(n);
  const by = yearBearer(n, bearer.offset);
  let how: AztecAlignment;
  if (alignment.anchor) {
    const sign = signIndex(signs.nahuatl, alignment.anchor.sign);
    if (sign < 0)
      throw new ChartError('CHART_DATA_INVALID', 'An Aztec anchor names a sign the table lacks.');
    how = { anchor: { jdn: alignment.anchor.jdn, number: alignment.anchor.number, sign } };
  } else how = { follow: 'tzolkin' };
  const az = aztecDay(jdn, n, how);
  const lord = lordOfNight(n);

  const used = (list: readonly DaySign[], idx: number[]) =>
    Object.fromEntries(idx.map((i) => [at(list, i).key, labelOf(at(list, i))]));
  const dream = dreamspellOf(date, data, o.school);
  return {
    long_count: longCount(n),
    tzolkin: day(t),
    haab: hp,
    calendar_round: { tzolkin: day(t), haab: hp },
    thirteen_day_group: { index: g.index, first_sign: mayaKey(g.first_sign), day: g.day },
    lord_of_night: { g: lord },
    year_bearer: { offset: bearer.offset, ...day(by) },
    aztec: {
      number: az.number,
      sign: nahuatlKey(az.sign),
      group: { index: az.group.index, first_sign: nahuatlKey(az.group.first_sign) },
      alignment: alignment.id,
    },
    library: {},
    options: {
      correlation: o.correlation,
      aztec_alignment: o.aztec_alignment,
      show_kiche: o.show_kiche,
    },
    pack: { pack: opts.chart_pack ?? null, hash: data.hash, school: o.school.id },
    labels: {
      maya: used(signs.maya, [t.sign, g.first_sign, by.sign]),
      nahuatl: used(signs.nahuatl, [az.sign, az.group.first_sign]),
      haab: { [monthKey(h.month)]: labelOf(at(months.months, h.month)) },
      lords: { [`g${lord}`]: labelOf(at(lords.lords, lord - 1)) },
      ...(dream.labels && { dreamspell: dream.labels }),
      day_signs: signs.maya.map((x) => ({
        key: x.key,
        name: x.name,
        ...(x.kiche !== undefined && { kiche: x.kiche }),
      })),
      haab_months: months.months.map((x) => ({ key: x.key, name: x.name })),
    },
    dreamspell: dream.block,
  };
}

// ---- rendering (zh-CN, zh-TW, en) ----

type Lang = 0 | 1 | 2; // zh-CN, zh-TW, en
const langOf = (locale: string): Lang => (isChinese(locale) ? (isTraditional(locale) ? 1 : 0) : 2);
/** [zh-CN, zh-TW, en] */
type Term = readonly [string, string, string];

const T = {
  long_count: ['长计历', '長計曆', 'Long Count'],
  tzolkin: ['卓尔金历', '卓爾金曆', "Tzolk'in"],
  haab: ['哈布历', '哈布曆', 'Haab'],
  calendar_round: ['历轮', '曆輪', 'Calendar Round'],
  group: ['十三日组', '十三日組', 'Thirteen-day group'],
  lord: ['夜之主', '夜之主', 'Lord of the Night'],
  bearer: ['年载日', '年載日', 'Year bearer'],
  aztec: ['阿兹特克日', '阿茲特克日', 'Aztec day'],
  linear: [
    '线性计数，13.0.0.0.0 之后继续累加',
    '線性計數，13.0.0.0.0 之後繼續累加',
    'a linear count that goes on after 13.0.0.0.0',
  ],
  correlation: ['对应常数', '對應常數', 'Correlation'],
  oneDay: [
    '以公历日（零点至零点）为一个历日，一个历日对应一个日数',
    '以公曆日（零點至零點）為一個曆日，一個曆日對應一個日數',
    'A calendar day (midnight to midnight) gives one day count',
  ],
  fromZero: ['日从 0 起数', '日從 0 起數', 'day counted from 0'],
  kiche: ['基切语', '基切語', "K'iche'"],
  pack: ['数据包', '資料包', 'Pack'],
  school: ['流派', '流派', 'School'],
  alignment: ['对位', '對位', 'alignment'],
  // The Dreamspell section (R-3a4). The heading is the owner's label; the Chinese is for a native reader (docs/WORDING-REVIEW.md).
  dreamspell: [
    'Dreamspell 计数（现代，1990 年），不是传统计数',
    'Dreamspell 計數（現代，1990 年），不是傳統計數',
    'Dreamspell count (modern, 1990), not the traditional count',
  ],
  kin: ['KIN', 'KIN', 'kin'],
  tone: ['调性', '調性', 'tone'],
  // The plain words for the five positions of the cross (UI strings, not pack data); a row that names them gives the traditional names.
  centre: ['中央', '中央', 'Centre'],
  top: ['上', '上', 'Top'],
  right: ['右', '右', 'Right'],
  left: ['左', '左', 'Left'],
  bottom: ['下', '下', 'Bottom'],
  leapDay: [
    '2 月 29 日没有 Dreamspell KIN（该日不计入）。',
    '2 月 29 日沒有 Dreamspell KIN（該日不計入）。',
    'No Dreamspell kin on 29 February (the day is not counted).',
  ],
  notInPack: [
    '该流派未指定 Dreamspell 行，因此不作计算。',
    '該流派未指定 Dreamspell 行，因此不作計算。',
    'The school names no Dreamspell row, so nothing is computed.',
  ],
  conventionRow: ['约定行', '約定行', 'Convention row'],
  guideDraft: ['指引表为草稿', '指引表為草稿', 'the Guide table is a draft'],
} as const satisfies Record<string, Term>;

/** A name is one plain line whatever the payload holds (a stored payload is data): no line break, no `|`. */
const clean = (x: string) => x.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').replaceAll('|', '/');
function pickName(n: I18nName | undefined, locale: string): string | undefined {
  if (n === undefined) return undefined;
  if (typeof n === 'string') return clean(n);
  const lang = locale.split(/[-_]/)[0] ?? '';
  const v = n[locale] ?? n[lang] ?? n.en ?? Object.values(n)[0];
  return v === undefined ? undefined : clean(v);
}

/** The nine prompt variables `{{mesoamerican.<key>}}` (SPEC §12.9, nine after R-3a4): Markdown sections without a footer. */
export interface MesoamericanVariables {
  long_count: string;
  tzolkin: string;
  haab: string;
  calendar_round: string;
  thirteen_day_group: string;
  lord_of_night: string;
  year_bearer: string;
  aztec: string;
  dreamspell: string;
}

function sections(p: MesoamericanPayload, locale: string) {
  const lang = langOf(locale);
  const t = (term: Term) => term[lang];
  const pick = (cn: string, tw: string, en: string) => [cn, tw, en][lang] ?? en;
  const labels = p.labels;
  const name = (l: Label | undefined, key: string) => pickName(l?.name, locale) ?? key;
  // A Maya sign, with its K'iche' name beside it only when the display option is on.
  const maya = (key: string) => {
    const l = labels?.maya[key];
    const k = p.options.show_kiche ? pickName(l?.kiche, locale) : undefined;
    return `${name(l, key)}${k ? ` (${t(T.kiche)}: ${k})` : ''}`;
  };
  const nahuatl = (key: string) => name(labels?.nahuatl[key], key);
  const month = (key: string) => name(labels?.haab[key], key);
  const head = (term: Term) => `### ${t(term)}`;
  const lc = p.long_count;
  const tz = `${p.tzolkin.number} ${maya(p.tzolkin.sign)}`;
  const hb = `${p.haab.day} ${month(p.haab.month)}`;
  // A group is named by its number and the sign it begins with (no Maya name for a group is stored).
  const group = (idx: number, first: string, day: number | null, sign: (k: string) => string) =>
    pick(
      `第 ${idx} 组（共 20 组），起于 1 ${sign(first)}${day === null ? '' : `；第 ${day} 日（共 13 日）`}`,
      `第 ${idx} 組（共 20 組），起於 1 ${sign(first)}${day === null ? '' : `；第 ${day} 日（共 13 日）`}`,
      `Group ${idx} of 20, beginning on 1 ${sign(first)}${day === null ? '' : `; day ${day} of 13`}`,
    );
  const g = p.thirteen_day_group;
  const by = p.year_bearer;
  const az = p.aztec;
  const section = (term: Term, ...lines: string[]) =>
    [head(term), '', ...lines.map((l) => `- ${l}`)].join('\n');
  // The Dreamspell count: one line for each of the five positions, in the order of the cross (a number is always set apart by a word, so
  // no run of digits reaches the redactor). A payload without the block is the same typed state as a school that names no row.
  const d = p.dreamspell;
  const ds = labels?.dreamspell;
  const dsName = (k: Record<string, Label> | undefined, key: string | number) =>
    name(own(k ?? {}, String(key)), String(key));
  const plain = [t(T.top), t(T.right), t(T.left), t(T.bottom)];
  const dsLines = (): string[] => {
    if (!d || d.kin === null) return [d?.reason === 'leap_day' ? t(T.leapDay) : t(T.notInPack)];
    const cell = (word: string, c: { kin: number; seal: string; tone: number } | undefined) =>
      c
        ? `${word}: ${dsName(ds?.seals, c.seal)}, ${t(T.kin)} ${c.kin}, ${t(T.tone)} ${c.tone} (${dsName(ds?.tones, c.tone)})`
        : undefined;
    const pn = ds?.positions;
    const word = (k: DreamspellPosition, i: number) =>
      (pn && pickName(pn[k], locale)) || (i < 0 ? t(T.centre) : (plain[i] ?? k));
    const pos = d.positions;
    return [
      cell(word('destiny', -1), { kin: d.kin, seal: d.seal, tone: d.tone }),
      cell(word('guide', 0), pos?.guide),
      cell(word('analog', 1), pos?.analog),
      cell(word('antipode', 2), pos?.antipode),
      cell(word('occult', 3), pos?.occult),
    ].filter((l): l is string => l !== undefined);
  };
  const cv = d?.conventions;
  return {
    long_count: section(
      T.long_count,
      `${t(T.long_count)}: ${lc.baktun}.${lc.katun}.${lc.tun}.${lc.winal}.${lc.kin} (baktun.katun.tun.winal.kin; ${t(T.linear)})`,
      `${t(T.correlation)}: ${p.options.correlation}`,
      t(T.oneDay),
    ),
    tzolkin: section(T.tzolkin, tz),
    haab: section(T.haab, `${hb} (${t(T.fromZero)})`),
    calendar_round: section(T.calendar_round, `${tz} ${hb}`),
    thirteen_day_group: section(T.group, group(g.index, g.first_sign, g.day, maya)),
    lord_of_night: section(
      T.lord,
      name(labels?.lords[`g${p.lord_of_night.g}`], `G${p.lord_of_night.g}`),
    ),
    year_bearer: section(
      T.bearer,
      `${by.number} ${maya(by.sign)} ${pick(
        `（本日或之前最近一个哈布历位置为 ${by.offset} 的日子的卓尔金历日）`,
        `（本日或之前最近一個哈布曆位置為 ${by.offset} 的日子的卓爾金曆日）`,
        `(the Tzolk'in day of the latest day on or before this one at Haab position ${by.offset})`,
      )}`,
    ),
    aztec: section(
      T.aztec,
      `${az.number} ${nahuatl(az.sign)}; ${group(az.group.index, az.group.first_sign, null, nahuatl)}; ${t(T.alignment)}: ${az.alignment}`,
    ),
    dreamspell: section(
      T.dreamspell,
      ...dsLines(),
      ...(cv
        ? [
            `${t(T.conventionRow)}: ${clean(String(cv.row))}${cv.draft ? `; ${t(T.guideDraft)}` : ''}`,
          ]
        : []),
    ),
  } satisfies MesoamericanVariables;
}

export const mesoamericanVariables = (
  p: MesoamericanPayload,
  locale: string,
): MesoamericanVariables => sections(p, locale);

/** The nine sections and the pack line; the provider adds the footer. */
export function renderMesoamericanBody(p: MesoamericanPayload, locale: string): string {
  const lang = langOf(locale);
  const v = sections(p, locale);
  return [
    v.long_count,
    v.tzolkin,
    v.haab,
    v.calendar_round,
    v.thirteen_day_group,
    v.lord_of_night,
    v.year_bearer,
    v.aztec,
    v.dreamspell,
    `${T.pack[lang]}: ${p.pack.pack ?? '-'} (${p.pack.hash}); ${T.school[lang]}: ${p.pack.school}`,
  ].join('\n\n');
}
