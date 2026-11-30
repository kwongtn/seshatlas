// The Hebrew date of an entity's birth (SPEC §12.10, MM.3b): the date, the day of the Omer count, and, when the person
// chooses a dating convention, one of the 72 three-letter names. Names and numbers only: nothing says what a date, a
// day of the count or a name means (P2). The calendar rules are `hebrew-calendar.ts` (own arithmetic, no `Intl`);
// names, the Omer pairings and the conventions come from the chart-data pack (`chart-data-hebrew.ts`). Only `sunset`
// and an angel dating read the sky (astronomy-engine for the sunset, the Western ephemeris backend for the Sun's
// longitude). Display names the render needs travel in `labels` (as Western's and the Mesoamerican payload's do), so a
// stored payload renders without the pack.
import { Body, Observer, SearchHourAngle } from 'astronomy-engine';
import { sunriseSunset } from '../rectify/sun/sun.js';
import { epochMs, zonedTimestamp } from '../time.js';
import { ChartError, civilDateOf, LIB_VERSIONS, requireBirth, requireBirthDate } from './chart.js';
import { type I18nName, pickSchool } from './chart-data.js';
import {
  type AngelTable,
  type HebrewChartData,
  type HebrewSchool,
  hasHebrewData,
  type MonthTable,
  type OmerTable,
  parseHebrewData,
} from './chart-data-hebrew.js';
import { getEphemerisBackend, julianDay } from './ephemeris.js';
import {
  type CivilDate,
  COMMON_MONTHS,
  checkDateRange,
  checkSkyRange,
  civilOfJdn,
  type HebrewDate,
  hebrewFromCivil,
  hebrewFromJdn,
  jdnOf,
  LEAP_MONTHS,
  omerDay,
} from './hebrew-calendar.js';
import { isChinese, isTraditional, type ProviderInput, type ProviderOptions } from './types.js';

export const HEBREW_DAY_BEGINS = ['midnight', 'sunset'] as const;
export const HEBREW_ANGEL_DATING = ['none', 'quinaries'] as const;
export type DayBegins = (typeof HEBREW_DAY_BEGINS)[number];
export type AngelDating = (typeof HEBREW_ANGEL_DATING)[number];
/** The payload's reason for a part left out because the place may not leave (SPEC §12.10; the place gate). */
export const PLACE_WITHHELD = 'place_withheld' as const;

/** A part left out of an export: `date` and `omer` under `sunset` when the place may not leave. */
export type Withheld = { reason: typeof PLACE_WITHHELD };
export const isWithheld = (v: unknown): v is Withheld =>
  typeof v === 'object' && v !== null && (v as { reason?: unknown }).reason === PLACE_WITHHELD;

export type HebrewAngel =
  | { index: number; key: string }
  /** The convention needs the instant of birth and the civil day holds a boundary: never a guess. */
  | { index: null; key: null; reason: 'time_needed' };

/** Keys in the order of SPEC §12.10, then `labels` (an addition: the names a render needs). */
export type HebrewPayload = {
  date: HebrewDate | Withheld;
  /** The day of the count, 1 to 49, or null outside it. */
  omer: number | null | Withheld;
  /** `null` while `angel_dating` is `none`. */
  angel: HebrewAngel | null;
  /** The libraries used: none for `midnight`; `astronomy-engine` for `sunset`; the ephemeris backend when a name was dated. */
  library: Record<string, string>;
  options: { day_begins: DayBegins; angel_dating: AngelDating };
  /** `pack` is `id@version` of the pack the data came from (null when the caller gave none). */
  pack: { pack: string | null; hash: string; school: string };
  /** The names this payload uses, by pack key. */
  labels: {
    /** The month key of `date` with its names (empty when the date is withheld). */
    months: Record<string, I18nName>;
    /** The pairing of the day of the count: the inner sefirah *she-be* the outer one (names only). */
    omer: { key: string; inner: I18nName; outer: I18nName } | null;
    /** The name of the row: root and ending (Hebrew letters) and the Latin spelling. */
    angel: { root: string; suffix: string; latin: string } | null;
    /** The months of the Hebrew year of the date in the calendar's order, 12 or 13 (empty when the date is withheld; SPEC 12.10). */
    year_months: { key: string; name: I18nName }[];
    /** The seven sefirot of the pack in the order of the weeks and of the days of a week; null unless `omer` is a day of the count. */
    sefirot: { key: string; name: I18nName }[] | null;
  };
};

const parsed = new WeakMap<object, HebrewChartData | null>();

/** The pack's data of a call: undefined without a pack of this adapter, null when it is invalid (parsed once per object). */
function load(files: ProviderOptions['chart_data']): HebrewChartData | null | undefined {
  if (!files || !hasHebrewData(files)) return undefined; // another adapter's data in a shared bag is not ours
  if (!parsed.has(files)) parsed.set(files, parseHebrewData(files).data);
  return parsed.get(files);
}

/** The pack of a call, or a typed refusal: with no library behind it, no pack means no names and no tables. */
export function hebrewData(files: ProviderOptions['chart_data']): HebrewChartData {
  const d = load(files);
  if (d === undefined)
    throw new ChartError(
      'CHART_DATA_INVALID',
      'The Hebrew chart-data pack is not installed or not enabled.',
    );
  if (d === null)
    throw new ChartError('CHART_DATA_INVALID', 'The Hebrew chart-data pack is not valid.');
  return d;
}

export interface HebrewResolved {
  school: HebrewSchool;
  day_begins: DayBegins;
  angel_dating: AngelDating;
}

function oneOf<T extends string>(what: string, v: unknown, allowed: readonly T[]): T | undefined {
  if (v === undefined) return undefined;
  if ((allowed as readonly unknown[]).includes(v)) return v as T;
  throw new ChartError('OPTION_INVALID', `${what} must be one of ${allowed.join(', ')}.`);
}

/**
 * The options a call resolves to: a value the person set beats the school's, which beats the built-in default
 * (`midnight`, `none`). `day_begins` and `angel_dating` are checked, `school` must be a school of the pack.
 */
export function resolveHebrewOptions(data: HebrewChartData, opts: ProviderOptions): HebrewResolved {
  const day = oneOf('day_begins', opts.day_begins, HEBREW_DAY_BEGINS);
  const dating = oneOf('angel_dating', opts.angel_dating, HEBREW_ANGEL_DATING);
  const school = pickSchool(data, opts.school);
  if (school === undefined)
    throw new ChartError('SCHOOL_UNKNOWN', 'The chart-data pack has no school with that id.');
  if (school === null)
    throw new ChartError('CHART_DATA_INVALID', 'The Hebrew chart-data pack has no school.');
  return {
    school,
    day_begins: day ?? school.conventions.day_begins ?? 'midnight',
    angel_dating: dating ?? school.conventions.angel_dating ?? 'none',
  };
}

// ---- the sky: the sunset and the Sun's longitude ----

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
/** The instant a civil day starts in `tz`. */
const midnightMs = (c: CivilDate, tz: string) =>
  epochMs(zonedTimestamp(`${pad(c.y, 4)}-${pad(c.m)}-${pad(c.d)}T00:00:00`, tz));
const nextDay = (c: CivilDate) => civilOfJdn(jdnOf(c) + 1);

/**
 * The sunset that ends civil day `c` at the place: the first one after the Sun's upper transit of that day (the upper
 * limb at the horizon, with refraction). The window starts at the transit, never at midnight or noon: a midnight start
 * returns the evening before at Reykjavik in June, a noon start misses the sunsets of a polar-night day (Vardo, Tromso).
 * Null: there is none (polar day or night).
 */
export function sunsetEnding(c: CivilDate, lat: number, lon: number, tz: string): number | null {
  const transit = SearchHourAngle(
    Body.Sun,
    new Observer(lat, lon, 0),
    0,
    new Date(midnightMs(c, tz)),
  );
  return sunriseSunset(lat, lon, transit.time.date.getTime()).set;
}

/**
 * The day the Hebrew date of an instant is read on, relative to its civil day `c`: +1 from the sunset that ends `c` (an
 * instant at the sunset counts as after it), -1 before the sunset that ends the day before (it falls after local
 * midnight at high latitude in summer), else 0. A day with no sunset, or whose neighbour has none, is refused.
 */
export function sunsetDayShift(
  c: CivilDate,
  atMs: number,
  lat: number,
  lon: number,
  tz: string,
): -1 | 0 | 1 {
  const ends = sunsetEnding(c, lat, lon, tz);
  const before = sunsetEnding(civilOfJdn(jdnOf(c) - 1), lat, lon, tz);
  if (ends === null || before === null)
    throw new ChartError(
      'SUNSET_UNAVAILABLE',
      'There is no sunset on this day or the day before at the birth place (polar day or night), so the Hebrew date is not computed from the sunset.',
    );
  if (atMs >= ends) return 1;
  return atMs < before ? -1 : 0;
}

/** The quinary 1 to 72 holding the Sun's tropical longitude at an instant: 5 degree arcs from 0 degrees Aries. */
function quinaryAt(ms: number): number {
  const r = getEphemerisBackend().body({ body: 'sun', jd: julianDay(ms), ayanamsa: null });
  if (!r.ok)
    throw new ChartError(
      'EPHEMERIS_UNAVAILABLE',
      'The ephemeris backend could not place the Sun for the dating of a name.',
    );
  return Math.min(72, Math.floor(r.lon / 5) + 1);
}

const own = <T>(o: Record<string, T>, k: string): T | undefined =>
  Object.hasOwn(o, k) ? o[k] : undefined;

/** The provider's payload. Throws ChartError when the chart is not computable (never a guess). */
export function hebrewFacts(input: ProviderInput, opts: ProviderOptions = {}): HebrewPayload {
  const birth = requireBirthDate(input);
  const civil = civilDateOf(birth);
  checkDateRange(civil);
  const data = hebrewData(opts.chart_data);
  const o = resolveHebrewOptions(data, opts);
  const months: MonthTable | undefined = own(data.months, o.school.months);
  const omers: OmerTable | undefined = own(data.omer, o.school.omer);
  const angels: AngelTable | undefined = own(data.angels, o.school.angels);
  if (!months || !omers || !angels)
    throw new ChartError('CHART_DATA_INVALID', 'The school names a table the pack lacks.');

  const library: Record<string, string> = {};
  let date: HebrewDate | Withheld;
  if (o.day_begins === 'sunset') {
    requireBirth(input); // BIRTH_TIME_UNKNOWN unless the time is exact or approximate (an approximate one is computed)
    const { lat, lon } = birth.location ?? {};
    if (lat === undefined || lon === undefined)
      throw new ChartError(
        'LONGITUDE_REQUIRED',
        'The sunset needs the birth place (latitude and longitude).',
      );
    checkSkyRange(civil);
    library['astronomy-engine'] = LIB_VERSIONS['astronomy-engine'];
    // The place gate: a sunset date depends on the place, so it is not computed for an export that may not carry it.
    date =
      opts.withhold_place === true
        ? { reason: PLACE_WITHHELD }
        : hebrewFromJdn(
            jdnOf(civil) + sunsetDayShift(civil, epochMs(birth.datetime), lat, lon, birth.tz),
          );
  } else date = hebrewFromCivil(civil);

  const withheld = isWithheld(date);
  const n = withheld ? null : omerDay(date as HebrewDate);
  const omer: number | null | Withheld = withheld ? { reason: PLACE_WITHHELD } : n;
  let omerLabel: HebrewPayload['labels']['omer'] = null;
  if (n !== null) {
    const week = Math.ceil(n / 7);
    const inner = omers.sefirot[n - 7 * (week - 1) - 1];
    const outer = omers.sefirot[week - 1];
    const key = omers.weeks[week - 1]?.[n - 7 * (week - 1) - 1];
    if (!inner || !outer || !key)
      throw new ChartError('CHART_DATA_INVALID', 'A table of the Hebrew pack is too short.');
    omerLabel = { key, inner: inner.name, outer: outer.name };
  }

  let angel: HebrewAngel | null = null;
  let angelLabel: HebrewPayload['labels']['angel'] = null;
  if (o.angel_dating === 'quinaries') {
    checkSkyRange(civil);
    const backend = getEphemerisBackend();
    library[backend.id] = backend.version;
    let index: number | null;
    if (birth.time_known === 'exact' || birth.time_known === 'approximate')
      index = quinaryAt(epochMs(birth.datetime));
    else {
      // The time is unknown: the name is given only when it is the same for the whole civil day (the Sun only moves forward).
      const first = quinaryAt(midnightMs(civil, birth.tz));
      index = first === quinaryAt(midnightMs(nextDay(civil), birth.tz) - 1) ? first : null;
    }
    const row = index === null ? undefined : angels.angels[index - 1];
    if (index !== null && !row)
      throw new ChartError('CHART_DATA_INVALID', 'A table of the Hebrew pack is too short.');
    if (row) {
      angel = { index: row.n, key: row.key };
      angelLabel = { root: row.root, suffix: row.suffix, latin: row.latin };
    } else angel = { index: null, key: null, reason: 'time_needed' };
  }

  return {
    date,
    omer,
    angel,
    library: Object.fromEntries(
      Object.entries(library).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    ),
    options: { day_begins: o.day_begins, angel_dating: o.angel_dating },
    pack: { pack: opts.chart_pack ?? null, hash: data.hash, school: o.school.id },
    labels: {
      months: withheld
        ? {}
        : { [(date as HebrewDate).month]: names(months, (date as HebrewDate).month) },
      omer: omerLabel,
      angel: angelLabel,
      // the order is the calendar's rule (the loader checks the pack's `order` against it); the names are the pack's
      year_months: withheld
        ? []
        : ((date as HebrewDate).leap ? LEAP_MONTHS : COMMON_MONTHS).map((key) => ({
            key,
            name: names(months, key),
          })),
      sefirot: n === null ? null : omers.sefirot.map(({ key, name }) => ({ key, name })),
    },
  };
}

const names = (t: MonthTable, key: string): I18nName => own(t.names, key) ?? key;

/**
 * What the cache key needs beyond the birth: the resolved options (the raw ones when the pack is unusable), the pack,
 * the place for `sunset` (and whether it may leave), and the ephemeris backend for a dated name. Never throws (a key is
 * built before a chart is tried).
 */
export function hebrewKeyParts(input: ProviderInput, opts: ProviderOptions): unknown[] {
  const d = load(opts.chart_data);
  let resolved: HebrewResolved | null = null;
  if (d) {
    try {
      resolved = resolveHebrewOptions(d, opts);
    } catch {
      resolved = null; // compute() reports the typed error
    }
  }
  const dayBegins = resolved?.day_begins ?? opts.day_begins ?? null;
  const dating = resolved?.angel_dating ?? opts.angel_dating ?? null;
  const loc = input.birth?.location;
  const backend = getEphemerisBackend();
  return [
    {
      day_begins: dayBegins,
      angel_dating: dating,
      school: resolved?.school.id ?? opts.school ?? null,
    },
    // The sunset depends on the place; nothing else of this chart does.
    dayBegins === 'sunset'
      ? [loc?.lat ?? null, loc?.lon ?? null, opts.withhold_place === true]
      : null,
    dating === 'quinaries'
      ? [
          backend.id,
          backend.version,
          backend.data,
          backend.degraded?.reason ?? null,
          ...(backend.files?.length ? [backend.files.join(',')] : []),
        ]
      : null,
    d ? { pack: opts.chart_pack ?? null, hash: d.hash } : null,
  ];
}

// ---- rendering (zh-CN, zh-TW, en) ----

type Lang = 0 | 1 | 2; // zh-CN, zh-TW, en
const langOf = (locale: string): Lang => (isChinese(locale) ? (isTraditional(locale) ? 1 : 0) : 2);
/** [zh-CN, zh-TW, en] */
type Term = readonly [string, string, string];

const T = {
  date: ['希伯来历日期', '希伯來曆日期', 'Hebrew date'],
  omer: ['俄梅珥计数', '俄梅珥計數', 'Omer count'],
  angel: ['七十二名', '七十二名', 'The 72 names'],
  pack: ['数据包', '資料包', 'Pack'],
  school: ['流派', '流派', 'School'],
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
const hebrewName = (n: I18nName | undefined) =>
  typeof n === 'object' && n !== null && typeof n.he === 'string' ? clean(n.he) : undefined;
/** A name with its Hebrew spelling beside it when the pack holds one. */
function nameWithHebrew(n: I18nName | undefined, key: string, locale: string): string {
  const shown = pickName(n, locale) ?? key;
  const he = hebrewName(n);
  return he && he !== shown ? `${shown} (${he})` : shown;
}

/** The three prompt variables `{{hebrew.<key>}}` (SPEC §12.10): Markdown sections without a footer. */
export interface HebrewVariables {
  date: string;
  omer: string;
  angel: string;
}

function sections(p: HebrewPayload, locale: string): HebrewVariables {
  const lang = langOf(locale);
  const pick = (cn: string, tw: string, en: string) => [cn, tw, en][lang] ?? en;
  const section = (term: Term, ...lines: string[]) =>
    [`### ${term[lang]}`, '', ...lines.map((l) => `- ${l}`)].join('\n');
  const withheldLine = pick(
    '未列出：此日期以日落起算，取决于出生地点，而出生地点不在此次导出范围内',
    '未列出：此日期以日落起算，取決於出生地點，而出生地點不在此次匯出範圍內',
    'Not shown: the date turns at sunset, which depends on the birth place, and the birth place is not part of this export',
  );

  // date
  let date: string;
  if (isWithheld(p.date)) date = section(T.date, withheldLine);
  else {
    const d = p.date;
    const month = nameWithHebrew(p.labels?.months?.[d.month], d.month, locale);
    date = section(
      T.date,
      pick(
        `希伯来历 ${d.year} 年 ${month} ${d.day} 日`,
        `希伯來曆 ${d.year} 年 ${month} ${d.day} 日`,
        `${d.day} ${month} ${d.year}`,
      ),
      d.leap
        ? pick(
            `${d.year} 年是闰年（13 个月）`,
            `${d.year} 年是閏年（13 個月）`,
            `The year ${d.year} is a leap year (13 months)`,
          )
        : pick(
            `${d.year} 年是平年（12 个月）`,
            `${d.year} 年是平年（12 個月）`,
            `The year ${d.year} is a common year (12 months)`,
          ),
      p.options.day_begins === 'sunset'
        ? pick(
            '一日自出生地的日落起算（太阳上缘在地平线上，计入大气折射）',
            '一日自出生地的日落起算（太陽上緣在地平線上，計入大氣折射）',
            "The day begins at sunset at the birth place (the Sun's upper limb at the horizon, with refraction)",
          )
        : pick(
            '一日自公历午夜起算',
            '一日自公曆午夜起算',
            'The day begins at civil midnight (the date is that of the civil day)',
          ),
    );
  }

  // omer
  let omer: string;
  if (isWithheld(p.omer)) omer = section(T.omer, withheldLine);
  else if (p.omer === null)
    omer = section(
      T.omer,
      pick(
        '不在计数之内（计数自 Nisan 16 日至 Sivan 5 日）',
        '不在計數之內（計數自 Nisan 16 日至 Sivan 5 日）',
        'Not in the count (the count runs from 16 Nisan to 5 Sivan)',
      ),
    );
  else {
    const l = p.labels?.omer;
    omer = section(
      T.omer,
      pick(
        `计数第 ${p.omer} 天（共 49 天）`,
        `計數第 ${p.omer} 天（共 49 天）`,
        `Day ${p.omer} of 49 of the count`,
      ),
      ...(l
        ? [
            `${pickName(l.inner, locale) ?? ''} she-be-${pickName(l.outer, locale) ?? ''}${
              hebrewName(l.inner) && hebrewName(l.outer)
                ? ` (${hebrewName(l.inner)} שב${hebrewName(l.outer)})`
                : ''
            }`,
          ]
        : []),
    );
  }

  // angel
  let angel: string;
  const a = p.angel;
  if (a === null)
    angel = section(
      T.angel,
      pick(
        '未对应：未选择对应方式',
        '未對應：未選擇對應方式',
        'Not dated: no dating convention is chosen',
      ),
    );
  else if (a.index === null)
    angel = section(
      T.angel,
      pick(
        '未对应：这一天内所对应的名有变化，需要出生时间',
        '未對應：這一天內所對應的名有變化，需要出生時間',
        'Not named: the name changes within this civil day, so the time of birth is needed',
      ),
    );
  else {
    const l = p.labels?.angel;
    angel = section(
      T.angel,
      pick(
        `第 ${a.index} 名（共 72 名）：${l ? `${l.root}${l.suffix}（${l.latin}）` : a.key}`,
        `第 ${a.index} 名（共 72 名）：${l ? `${l.root}${l.suffix}（${l.latin}）` : a.key}`,
        `Name ${a.index} of 72: ${l ? `${l.root}${l.suffix} (${l.latin})` : a.key}`,
      ),
      pick(
        '对应方式（本数据包的读法）：出生时刻太阳的回归黄经，自 0 度白羊座起每 5 度一格；宽度、起点和次序是本数据包的读法，不是任何典籍的原话',
        '對應方式（本資料包的讀法）：出生時刻太陽的回歸黃經，自 0 度白羊座起每 5 度一格；寬度、起點和次序是本資料包的讀法，不是任何典籍的原話',
        "Dating (the pack's own reading): the Sun's tropical longitude at the instant of birth, in 5 degree arcs from 0 degrees Aries; the width, the start and the order are the pack's reading, not a source's words",
      ),
    );
  }
  return { date, omer, angel };
}

export const hebrewVariables = (p: HebrewPayload, locale: string): HebrewVariables =>
  sections(p, locale);

/** The three sections and the pack line; the provider adds the footer. */
export function renderHebrewBody(p: HebrewPayload, locale: string): string {
  const lang = langOf(locale);
  const v = sections(p, locale);
  return [
    v.date,
    v.omer,
    v.angel,
    `${T.pack[lang]}: ${p.pack.pack ?? '-'} (${p.pack.hash}); ${T.school[lang]}: ${p.pack.school}`,
  ].join('\n\n');
}
