// The words and the building of the chart scenes that more than one screen draws (the full pictures, the person-page
// card). Pure: a translator goes in, a core Scene (or null when the chart cannot be drawn) comes out. Nothing here
// reads the DOM, the settings or the context, so the card and the pictures cannot drift apart.
import {
  type FengShuiPayload,
  HOUSE_SYSTEMS,
  type MesoamericanPayload,
  type NumerologyPayload,
  VEDIC_GRAHAS,
  type VedicPayload,
  type WesternPayload,
  type ZiweiPayload,
  ZODIAC_SIGNS,
} from '@seshatlas/core';
import {
  buildFengShuiFacingInputScene,
  buildFengShuiMansionsScene,
  buildFengShuiPlateScene,
  buildHebrewYearInputScene,
  buildHumanDesignCentresInputScene,
  buildKpSublordsInputScene,
  buildMesoamericanBirthScene,
  buildMesoamericanCyclesInputScene,
  buildNumerologyPinnaclesScene,
  buildVedicAshtakavargaInputScene,
  buildVedicDashaInputScene,
  buildVedicNakshatraInputScene,
  buildVedicNorthScene,
  buildVedicSouthScene,
  buildWesternCountsInputScene,
  buildWesternScene,
  buildZiweiScene,
  type ChartStyle,
  type Density,
  type FengShuiFacingInput,
  type FengShuiOrientation,
  type FengShuiPlateChoice,
  fengShuiFacingWords,
  fengShuiMansionsOf,
  fengShuiPlateOf,
  fengShuiWords,
  type HebrewYearInput,
  type HebrewYearStrings,
  type HumanDesignCentresInput,
  hebrewYearWords,
  humanDesignCentresWords,
  type KpSublordsInput,
  kpSublordsWords,
  type MesoamericanCyclesInput,
  mesoamericanBirthOf,
  mesoamericanBirthWords,
  mesoamericanCyclesWords,
  numerologyPinnaclesWords,
  type Scene,
  type VedicAshtakavargaInput,
  type VedicAshtakavargaTable,
  type VedicDashaInput,
  type VedicDivision,
  type VedicNakshatraInput,
  type VedicSquareInput,
  type VedicStrings,
  vedicAshtakavargaWords,
  vedicDashaWords,
  vedicDivisionBoxes,
  vedicNakshatraWords,
  type WesternCountsInput,
  type WesternLayer,
  type WesternStrings,
  westernCountsWords,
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
  division: t('charts.vd.fig.division'),
});

/**
 * The twelve boxes of a Vedic payload for a layout and a division (`d1`, the birth chart, by default), or null when it has none (North
 * needs the Ascendant: without the birth place it is not drawn, and the tab says why; a division the payload does not hold is null too,
 * never the birth chart in its place). On the screen the note about the equal houses is the figure's caption line, not part of the picture,
 * so the scene is built without it.
 */
export function vedicInput(
  payload: VedicPayload,
  layout: 'north' | 'south',
  division: VedicDivision = 'd1',
): VedicSquareInput | null {
  const drawn = vedicDivisionBoxes(payload, division);
  const boxes = drawn.status === 'ok' ? drawn.boxes[layout] : null;
  return boxes ? { boxes: boxes.boxes, equalHouses: false } : null;
}

/** The North or South picture, or null when it cannot be drawn (no Ascendant for North, a division the payload does not hold, or a word the picture cannot hold). */
export function vedicScene(
  payload: VedicPayload,
  t: Translate,
  layout: 'north' | 'south',
  density: Density,
  style?: ChartStyle,
  division: VedicDivision = 'd1',
): Scene | null {
  const input = vedicInput(payload, layout, division);
  if (!input) return null;
  const drawn = vedicDivisionBoxes(payload, division);
  try {
    return (layout === 'north' ? buildVedicNorthScene : buildVedicSouthScene)(input, {
      strings: vedicStrings(t),
      density,
      ...(style ? { style } : {}),
      ...(drawn.status === 'ok' && drawn.division ? { division: drawn.division } : {}),
    });
  } catch {
    return null;
  }
}

// ---- The cycles family (MM.D, wave 1): the Mesoamerican birth day and the two Feng Shui pictures ----
// Their words are core's own tables (`mesoamericanBirthWords`, `fengShuiWords`): the very strings a saved file is written with, in the
// chart language, so the screen and the file cannot say different things.

/** The birth-day picture, or null when the payload is not a birth page or a number is out of range (a typed state is drawn by the builder). */
export function mesoamericanBirthScene(
  payload: MesoamericanPayload,
  lang: ChartLang,
  density: Density,
  style?: ChartStyle,
): Scene | null {
  const input = mesoamericanBirthOf(payload, lang);
  if (!input) return null;
  try {
    return buildMesoamericanBirthScene(input, {
      strings: mesoamericanBirthWords(lang),
      density,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

/** The Eight Mansions compass, or null when the chart has no Kua block. */
export function fengShuiMansionsScene(
  payload: FengShuiPayload,
  lang: ChartLang,
  density: Density,
  orientation: FengShuiOrientation,
  style?: ChartStyle,
): Scene | null {
  const input = fengShuiMansionsOf(payload, lang);
  if (!input) return null;
  try {
    return buildFengShuiMansionsScene(input, {
      strings: fengShuiWords(lang).scene,
      density,
      orientation,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

/** The plate asked for (the natal one when it is not in the chart: the builder says so on its face), or null when no plate can be drawn. */
export function fengShuiPlateScene(
  payload: FengShuiPayload,
  lang: ChartLang,
  density: Density,
  orientation: FengShuiOrientation,
  plate: FengShuiPlateChoice,
  style?: ChartStyle,
): Scene | null {
  const input = fengShuiPlateOf(payload, lang);
  if (!input) return null;
  try {
    return buildFengShuiPlateScene(input, {
      strings: fengShuiWords(lang).scene,
      density,
      orientation,
      plate,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

// ---- Wave 2 (MM.D): the Vedic dasha bars and nakshatra ring, the numerology pinnacles, the Hebrew year ----
// As in wave 1 the words are core's own tables (`vedicDashaWords`, ...): the very strings a saved file is written with, in the chart
// language. The input is read once by the figure (it needs it for its table twin and its marks) and handed in; a scene core cannot draw
// (a number out of range) is null, never a half picture.

/** The dasha bars of a payload's dasha (`vedicDashaOf`), or null when there are none to draw. */
export function vedicDashaScene(
  input: VedicDashaInput | null,
  lang: ChartLang,
  density: Density,
  style?: ChartStyle,
): Scene | null {
  if (!input) return null;
  try {
    return buildVedicDashaInputScene(input, {
      language: lang,
      strings: vedicDashaWords(lang),
      density,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

/** The nakshatra ring of a payload's grahas (`vedicNakshatraOf`): the typed state of a payload without the 27 names is a scene too. */
export function vedicNakshatraScene(
  input: VedicNakshatraInput | null,
  lang: ChartLang,
  density: Density,
  style?: ChartStyle,
): Scene | null {
  if (!input) return null;
  try {
    return buildVedicNakshatraInputScene(input, {
      language: lang,
      strings: vedicNakshatraWords(lang),
      density,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

/** The pinnacles and challenges of a numerology payload; a payload with no date of birth is the typed state, a scene of one sentence. */
export function numerologyPinnaclesScene(
  payload: NumerologyPayload,
  lang: ChartLang,
  density: Density,
  style?: ChartStyle,
): Scene | null {
  try {
    return buildNumerologyPinnaclesScene(payload, {
      language: lang,
      strings: numerologyPinnaclesWords(lang),
      density,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

/**
 * The words of the Hebrew picture on the page: core's table, with the sentence of a date that turns at sunset without the place said in
 * the tab's own words (`withheld`, the same sentence the tab writes, with its full stop taken off: the builder adds its own). The saved
 * file keeps core's sentence, which avoids characters the outlined text set lacks.
 */
export const hebrewPageWords = (lang: ChartLang, withheld: string): HebrewYearStrings => ({
  ...hebrewYearWords(lang),
  placeWithheld: withheld.replace(/[.。]$/, ''),
});

/** The months and the count of a Hebrew year input, or its typed state (`place_withheld`, `not_stored`, `time_needed`). */
export function hebrewYearScene(
  input: HebrewYearInput | null,
  strings: HebrewYearStrings,
  lang: ChartLang,
  density: Density,
  style?: ChartStyle,
): Scene | null {
  if (!input) return null;
  try {
    return buildHebrewYearInputScene(input, {
      language: lang,
      strings,
      density,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

// ---- Wave 3 (MM.D): the Ashtakavarga points, the KP sub lord table, the Western counts grid, the Feng Shui facing ring and the Mesoamerican cycles ----
// The same rule: the words are core's own tables, the input is read once by the figure (it needs it for its table twin and its marks) and
// handed in; a scene core cannot draw (a number out of range) is null, never a half picture. A typed state is a scene too, but the figure
// shows its one sentence as a calm note instead.

/** The twelve boxes of one Ashtakavarga table (the seven added by default). */
export function vedicAshtakavargaScene(
  input: VedicAshtakavargaInput | null,
  lang: ChartLang,
  density: Density,
  table: VedicAshtakavargaTable,
  style?: ChartStyle,
): Scene | null {
  if (!input) return null;
  try {
    return buildVedicAshtakavargaInputScene(input, {
      language: lang,
      strings: vedicAshtakavargaWords(lang),
      density,
      table,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

/** The sub lord rows of a KP payload (`kpSublordsOf`). */
export function kpSublordsScene(
  input: KpSublordsInput | null,
  lang: ChartLang,
  density: Density,
  style?: ChartStyle,
): Scene | null {
  if (!input) return null;
  try {
    return buildKpSublordsInputScene(input, {
      language: lang,
      strings: kpSublordsWords(lang),
      density,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

/** The four by three grid of the natal bodies (`westernCountsOf`). */
export function westernCountsScene(
  input: WesternCountsInput | null,
  lang: ChartLang,
  density: Density,
  style?: ChartStyle,
): Scene | null {
  if (!input) return null;
  try {
    return buildWesternCountsInputScene(input, {
      language: lang,
      strings: westernCountsWords(lang),
      density,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

/** The ring of the 24 mountains with the facing and the sitting mountain (`fengShuiFacingOf`). */
export function fengShuiFacingScene(
  input: FengShuiFacingInput | null,
  lang: ChartLang,
  density: Density,
  orientation: FengShuiOrientation,
  style?: ChartStyle,
): Scene | null {
  if (!input) return null;
  try {
    return buildFengShuiFacingInputScene(input, {
      language: lang,
      strings: fengShuiFacingWords(lang),
      density,
      orientation,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

/** The Tzolk'in table, the Haab ring and the Calendar Round (`mesoamericanCyclesOf`). */
export function mesoamericanCyclesScene(
  input: MesoamericanCyclesInput | null,
  lang: ChartLang,
  density: Density,
  style?: ChartStyle,
): Scene | null {
  if (!input) return null;
  try {
    return buildMesoamericanCyclesInputScene(input, {
      language: lang,
      strings: mesoamericanCyclesWords(lang),
      density,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}

// ---- Wave 4 (MM.D): the Human Design centres ----

/**
 * The nine centres, the 36 channels and the gate numbers of a Human Design payload (`humanDesignCentresOf`). Only the drawn state is a scene
 * here: the typed state `pack_not_standard` is answered with core's one sentence as a note by the figure, never as a frame of the picture.
 */
export function humanDesignCentresScene(
  input: HumanDesignCentresInput | null,
  lang: ChartLang,
  density: Density,
  style?: ChartStyle,
): Scene | null {
  if (input?.status !== 'ok') return null;
  try {
    return buildHumanDesignCentresInputScene(input, {
      language: lang,
      strings: humanDesignCentresWords(lang),
      density,
      ...(style ? { style } : {}),
    });
  } catch {
    return null;
  }
}
