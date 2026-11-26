// The words and the building of the chart scenes that more than one screen draws (the full pictures, the person-page
// card). Pure: a translator goes in, a core Scene (or null when the chart cannot be drawn) comes out. Nothing here
// reads the DOM, the settings or the context, so the card and the pictures cannot drift apart.
import {
  HOUSE_SYSTEMS,
  VEDIC_GRAHAS,
  type VedicPayload,
  type WesternPayload,
  type ZiweiPayload,
  ZODIAC_SIGNS,
} from '@seshatlas/core';
import {
  buildVedicNorthScene,
  buildVedicSouthScene,
  buildWesternScene,
  buildZiweiScene,
  type ChartStyle,
  type Density,
  type Scene,
  type VedicSquareInput,
  type VedicStrings,
  vedicBoxesOf,
  type WesternLayer,
  type WesternStrings,
  type ZiweiPeriodName,
  type ZiweiStrings,
} from '@seshatlas/core/chartviz';
import type { MessageKey, Params } from '../i18n/index.svelte.js';
import { aspectName, bodyName } from './labels.js';
import type { ChartLang } from './language.js';

export type Translate = (key: MessageKey, params?: Params) => string;

// ---- Western ----

export const westernStrings = (t: Translate): WesternStrings => ({
  title: t('charts.wheel.title'),
  desc: t('charts.wheel.desc'),
  asc: t('charts.wheel.asc'),
  mc: t('charts.wheel.mc'),
  retrograde: t('charts.wheel.retro'),
  signs: Object.fromEntries(
    ZODIAC_SIGNS.map((s) => [s, t(`charts.wheel.sign.${s}` as MessageKey)]),
  ) as WesternStrings['signs'],
  facts: t('charts.wheel.facts'),
  housesWith: t('charts.wheel.housesWith'),
  housesNone: t('charts.wheel.housesNone'),
  systems: Object.fromEntries(
    HOUSE_SYSTEMS.map((s) => [s, t(`charts.house.${s}` as MessageKey)]),
  ) as NonNullable<WesternStrings['systems']>,
  zodiac: {
    tropical: t('charts.wheel.tropical'),
    sidereal: t('charts.wheel.sidereal'),
  },
  noPlace: t('charts.wheel.noPlace'),
  transitCaption: t('charts.wheel.transitCaption'),
  transitDesc: t('charts.wheel.transitDesc'),
  gridTitle: t('charts.wheel.gridTitle'),
  gridDesc: t('charts.wheel.gridDesc'),
  aspectLine: t('charts.wheel.aspectLine'),
});

/**
 * The natal wheel as a scene, with the finished names in the chart language `l` (a Traditional rendering of a
 * Simplified name included). Null when the chart has no natal part.
 */
export function westernScene(
  payload: WesternPayload,
  t: Translate,
  l: ChartLang,
  density: Density,
  layers: Record<WesternLayer, boolean>,
  style?: ChartStyle,
  /** A second payload (the committed chart) drawn under this one as a muted ghost (ADR-0093). Only the learners' lab passes one. */
  reference?: WesternPayload,
): Scene | null {
  const natal = payload.natal?.status === 'ok' ? payload.natal : null;
  if (!natal) return null;
  const ids = new Set([
    ...natal.aspects.map((a) => a.aspect),
    ...(payload.transit_to_natal ?? []).map((a) => a.aspect),
  ]);
  const bodies = Object.fromEntries(
    [...natal.bodies, ...payload.transit].map((b) => [
      b.body,
      { [l]: bodyName(payload.labels, b.body, l) },
    ]),
  );
  const aspects = Object.fromEntries(
    [...ids].map((id) => [id, { [l]: aspectName(payload.labels, id, l).toLocaleLowerCase(l) }]),
  );
  return buildWesternScene(
    { ...payload, labels: { ...payload.labels, bodies, aspects } },
    {
      strings: westernStrings(t),
      density,
      language: l,
      layers,
      ...(style ? { style } : {}),
      ...(reference ? { reference } : {}),
    },
  );
}

// ---- 紫微 ----

/** "Options used": the labels of the Charts settings. */
export const ZIWEI_OPTION_LABEL: Record<string, MessageKey> = {
  fix_leap: 'charts.set.fixLeap',
  algorithm: 'charts.set.algorithm',
  true_solar_time: 'charts.set.trueSolar',
  language: 'charts.set.language',
  year_divide: 'charts.set.yearDivide',
  horoscope_divide: 'charts.set.horoscopeDivide',
  age_divide: 'charts.set.ageDivide',
  late_zi_next_day: 'charts.opt.lateZi',
  gender_other_as: 'charts.set.genderOther',
};
const OPTION_VALUE: Record<string, string> = {
  algorithm: 'charts.set.algorithm.',
  language: 'charts.set.language.',
  year_divide: 'charts.set.divide.',
  horoscope_divide: 'charts.set.divide.',
  age_divide: 'charts.set.age.',
  gender_other_as: 'charts.set.genderOther.',
};
/** An option's value in the settings' words; a value this version does not know stays as it is. */
export const ziweiOptionValue = (t: Translate, k: string, v: unknown): string => {
  if (typeof v === 'boolean') return t(v ? 'charts.yes' : 'charts.no');
  const prefix = OPTION_VALUE[k];
  if (!prefix) return String(v ?? t('charts.zw.none'));
  const key = `${prefix}${v ?? 'none'}` as MessageKey;
  const text = t(key);
  return text === key ? String(v) : text;
};

export const ZIWEI_PERIOD_LABEL: readonly [ZiweiPeriodName, MessageKey][] = [
  ['natal', 'charts.zw.natal'],
  ['decadal', 'charts.zw.decadal'],
  ['age', 'charts.zw.minor'],
  ['yearly', 'charts.zw.yearly'],
  ['monthly', 'charts.zw.monthly'],
  ['daily', 'charts.zw.daily'],
  ['hourly', 'charts.zw.hourly'],
];

/** The character drawn for each 四化 in the language of the calculation (the table writes the same ones). */
export const ZIWEI_HUA = {
  'zh-CN': { lu: '禄', quan: '权', ke: '科', ji: '忌' },
  'zh-TW': { lu: '祿', quan: '權', ke: '科', ji: '忌' },
  en: { lu: 'A', quan: 'B', ke: 'C', ji: 'D' },
} as const;

export function ziweiStrings(
  t: Translate,
  chartEnglish: boolean,
  lang: ZiweiPayload['options']['language'],
): ZiweiStrings {
  const english = lang === 'en';
  // Where a word is followed by another in English, a space; a Chinese pair (阳男) runs together.
  const gap = chartEnglish ? ' ' : '';
  const mutagen = ZIWEI_HUA[lang];
  return {
    title: t('charts.zw.fig.title'),
    desc: t('charts.zw.fig.desc', { marks: Object.values(mutagen).join(english ? ', ' : '、') }),
    note: t('charts.zw.fig.note'),
    sep: english ? ', ' : '、',
    soulMark: t('charts.zw.fig.life'),
    bodyMark: t('charts.zw.fig.bodyTag'),
    originalMark: t('charts.zw.fig.origin'),
    soul: t('charts.zw.soul'),
    bodyStar: t('charts.zw.body'),
    fiveElements: t('charts.zw.five'),
    yinYangGender: t('charts.zw.yinyang'),
    lunar: t('charts.zw.lunar'),
    solar: t('charts.zw.solar'),
    time: t('charts.zw.hour'),
    ganzhi: t('charts.zw.ganzhi'),
    options: t('charts.options'),
    yin: t('charts.zw.yin') + gap,
    yang: t('charts.zw.yang') + gap,
    male: t('charts.zw.male'),
    female: t('charts.zw.female'),
    yes: t('charts.yes'),
    no: t('charts.no'),
    none: t('charts.zw.none'),
    pack: t('charts.zw.pack'),
    school: t('charts.zw.school'),
    builtIn: t('charts.we.packBuiltIn'),
    optionLabels: Object.fromEntries(Object.entries(ZIWEI_OPTION_LABEL).map(([k, m]) => [k, t(m)])),
    periods: Object.fromEntries(
      ZIWEI_PERIOD_LABEL.map(([k, m]) => [k, t(m)]),
    ) as ZiweiStrings['periods'],
    mutagen,
    mutagenName: {
      lu: t('charts.zw.hua.lu'),
      quan: t('charts.zw.hua.quan'),
      ke: t('charts.zw.hua.ke'),
      ji: t('charts.zw.hua.ji'),
    },
  };
}

/** The payload the scene shows: its options in the settings' words and the school by name, like the line under the table. */
export function ziweiSceneSource(
  payload: ZiweiPayload,
  t: Translate,
  schoolLabel?: (pack: string | null, school: string | null) => string,
): ZiweiPayload {
  const cd = payload.chart_data;
  return {
    ...payload,
    options: Object.fromEntries(
      Object.entries(payload.options).map(([k, v]) => [
        k,
        typeof v === 'boolean' ? v : ziweiOptionValue(t, k, v),
      ]),
    ) as unknown as ZiweiPayload['options'],
    chart_data: cd?.school ? { ...cd, school: schoolLabel?.(cd.pack, cd.school) ?? cd.school } : cd,
  } as ZiweiPayload;
}

/** The palace picture, or null when a text is refused (the table is the record then). */
export function ziweiScene(
  payload: ZiweiPayload,
  t: Translate,
  chartEnglish: boolean,
  schoolLabel?: (pack: string | null, school: string | null) => string,
  extra: {
    layout?: 'horizontal' | 'vertical';
    period?: ZiweiPeriodName;
    showGods?: boolean;
    flyFrom?: number;
    style?: ChartStyle | undefined;
  } = {},
): Scene | null {
  const { style, ...rest } = extra;
  try {
    return buildZiweiScene(ziweiSceneSource(payload, t, schoolLabel), {
      strings: ziweiStrings(t, chartEnglish, payload.options.language),
      ...rest,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

// ---- Vedic: the North and South Indian squares (MM.5f) ----

/** The words of the squares in the chart language: the ones core's `vedic-square-strings.ts` writes into a saved file. */
export const vedicStrings = (t: Translate): VedicStrings => ({
  northTitle: t('charts.vd.fig.northTitle'),
  southTitle: t('charts.vd.fig.southTitle'),
  northDesc: t('charts.vd.fig.northDesc'),
  northDescPlain: t('charts.vd.fig.northDescPlain'),
  southDesc: t('charts.vd.fig.southDesc'),
  southDescNoAsc: t('charts.vd.fig.southDescNoAsc'),
  asc: t('charts.vd.asc'),
  retrograde: t('charts.vd.retro'),
  graha: Object.fromEntries(
    VEDIC_GRAHAS.map((g) => [g, t(`charts.vd.abbr.${g}` as MessageKey)]),
  ) as VedicStrings['graha'],
  bySign: t('charts.vd.fig.bySign'),
});

/**
 * The twelve boxes of a Vedic payload for a layout, or null when it has none (North needs the Ascendant: without the birth place
 * it is not drawn, and the tab says why). On the screen the note about the equal houses is the figure's caption line, not part of the
 * picture, so the scene is built without it.
 */
export function vedicInput(
  payload: VedicPayload,
  layout: 'north' | 'south',
): VedicSquareInput | null {
  const boxes = vedicBoxesOf(payload)[layout];
  return boxes ? { boxes: boxes.boxes, equalHouses: false } : null;
}

/** The North or South picture, or null when it cannot be drawn (no Ascendant for North, or a word the picture cannot hold). */
export function vedicScene(
  payload: VedicPayload,
  t: Translate,
  layout: 'north' | 'south',
  density: Density,
  style?: ChartStyle,
): Scene | null {
  const input = vedicInput(payload, layout);
  if (!input) return null;
  try {
    return (layout === 'north' ? buildVedicNorthScene : buildVedicSouthScene)(input, {
      strings: vedicStrings(t),
      density,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}
