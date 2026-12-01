// The words of the Human Design centres picture (MM.D wave 4). Ids and numbers only (P2): nothing here says what a centre, a channel or a gate
// is or means, and no word names a type, an authority or any part of the tradition's own vocabulary. The structural words are the ones the
// Human Design tab and its render already use (`Centres`, `Channels`, `Defined`, `Not defined`), so a file and the tab say the same word.
// English and Simplified Chinese are plain tables; Traditional Chinese is the Simplified one put through the display converter. Every
// Chinese word is a candidate for a native reader (docs/WORDING-REVIEW.md).
//
// A text drawn on the picture is ONE of these values, as written (no filling in), or one number. A value that has a number in it (the title
// of a centre, "Channel 11-56, Defined") is only ever a tooltip or an accessible label, or a row of the table twin: never a drawn text.
import { toTraditional } from '../i18n/hant.js';

/** The words a Human Design centres scene needs. */
export type HumanDesignCentresStrings = {
  /** The scene title (the registry's header name of the kind); the redacted label, when there is one, follows. */
  title: string;
  /** The first words of the description: with and without the numbers at the channel ends. */
  desc: string;
  descGlyphs: string;
  /** Drawn at the top (from the density `labelled`). */
  caption: string;
  centre: string;
  channel: string;
  gate: string;
  defined: string;
  notDefined: string;
  /** The three lines of the key under the picture: what a second ring, a solid line and a dashed line are. Drawn at every density. */
  legendRing: string;
  legendSolid: string;
  legendDashed: string;
  /** The heads of the two lists in the description, and the word for an empty one. */
  definedCentres: string;
  definedChannels: string;
  none: string;
  /** The typed state: the chart was computed with a chart-data pack other than the standard one the picture is true for. */
  standardOnly: string;
  comma: string;
  stop: string;
  colon: string;
};

export const HUMAN_DESIGN_CENTRES_STRINGS_EN: HumanDesignCentresStrings = {
  title: 'Human Design centres and channels',
  desc: 'Human Design: nine centres on a ring and 36 channels as lines between the centres they join, each end marked with its gate number.',
  descGlyphs:
    'Human Design: nine centres on a ring and 36 channels as lines between the centres they join.',
  caption: 'Centres and channels',
  centre: 'Centre',
  channel: 'Channel',
  gate: 'Gate',
  defined: 'Defined',
  notDefined: 'Not defined',
  legendRing: 'Second ring: a defined centre',
  legendSolid: 'Solid line: a defined channel',
  legendDashed: 'Dashed line: a channel that is not defined',
  definedCentres: 'Defined centres',
  definedChannels: 'Defined channels',
  none: 'none',
  standardOnly:
    'This picture is drawn only for the standard tables, and this chart was calculated with another chart-data pack, so it is not drawn.',
  comma: ', ',
  stop: '.',
  colon: ': ',
};

export const HUMAN_DESIGN_CENTRES_STRINGS_ZH_CN: HumanDesignCentresStrings = {
  title: '人类图：中心与通道',
  desc: '人类图：九个中心排成一环，36 条通道是连接相应中心的线，每端标出门号。',
  descGlyphs: '人类图：九个中心排成一环，36 条通道是连接相应中心的线。',
  caption: '中心与通道',
  centre: '中心',
  channel: '通道',
  gate: '门',
  defined: '已定义',
  notDefined: '未定义',
  legendRing: '内环：已定义的中心',
  legendSolid: '实线：已定义的通道',
  legendDashed: '虚线：未定义的通道',
  definedCentres: '已定义的中心',
  definedChannels: '已定义的通道',
  none: '无',
  standardOnly: '此图只按标准的表绘制，而这张盘用的是另一个数据包，所以不显示。',
  comma: '，',
  stop: '。',
  colon: '：',
};

/** The lines a Human Design centres file adds to the export header strings: the picture's name and the approximate-time sentence. */
export type HumanDesignCentresHeaderStrings = {
  kinds: Readonly<Record<'human-design-centres', string>>;
  /** The Moon moves about 6 degrees in twelve hours, and the design moment moves with the birth time: an approximate time can change what is defined. */
  approxHumanDesign: string;
};

export const HUMAN_DESIGN_CENTRES_HEADER_EN: HumanDesignCentresHeaderStrings = {
  kinds: { 'human-design-centres': HUMAN_DESIGN_CENTRES_STRINGS_EN.title },
  approxHumanDesign: 'Birth time approximate: the defined centres and channels may be wrong.',
};

export const HUMAN_DESIGN_CENTRES_HEADER_ZH_CN: HumanDesignCentresHeaderStrings = {
  kinds: { 'human-design-centres': HUMAN_DESIGN_CENTRES_STRINGS_ZH_CN.title },
  approxHumanDesign: '出生时间是大约值：已定义的中心和通道可能不准。',
};

/** Every string in `value` (any depth) converted; numbers, booleans and keys stay as they are. */
function convert<T>(value: T): T {
  if (typeof value === 'string') return toTraditional(value) as T;
  if (Array.isArray(value)) return value.map(convert) as T;
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convert(v)])) as T;
  return value;
}

export const HUMAN_DESIGN_CENTRES_STRINGS_ZH_TW: HumanDesignCentresStrings = convert(
  HUMAN_DESIGN_CENTRES_STRINGS_ZH_CN,
);
export const HUMAN_DESIGN_CENTRES_HEADER_ZH_TW: HumanDesignCentresHeaderStrings = convert(
  HUMAN_DESIGN_CENTRES_HEADER_ZH_CN,
);

/** The scene words of a file in `language` (any `zh` other than `zh-TW` is Simplified; anything else is English). */
export const humanDesignCentresWords = (language: string): HumanDesignCentresStrings =>
  language === 'zh-TW'
    ? HUMAN_DESIGN_CENTRES_STRINGS_ZH_TW
    : language.startsWith('zh')
      ? HUMAN_DESIGN_CENTRES_STRINGS_ZH_CN
      : HUMAN_DESIGN_CENTRES_STRINGS_EN;

/** The header words of a file in `language`. */
export const humanDesignCentresHeaderWords = (language: string): HumanDesignCentresHeaderStrings =>
  language === 'zh-TW'
    ? HUMAN_DESIGN_CENTRES_HEADER_ZH_TW
    : language.startsWith('zh')
      ? HUMAN_DESIGN_CENTRES_HEADER_ZH_CN
      : HUMAN_DESIGN_CENTRES_HEADER_EN;
