// The words of the Feng Shui facing picture, the ring of the 24 mountains (MM.D wave 3, docs/handoffs/mm-diagrams-status.md 3.2b). Names and
// numbers only (P2): nothing here says what a mountain, a facing, a sitting, a palace or a bearing means, and no word grades anything. The words
// that the plate already says (Facing, Sitting, the compass letters, the two orientation lines and the punctuation) are the plate's own, taken
// from `feng-shui-strings.ts`, so the two pictures of the tab can never say them differently. The mountain names are never here: they come from
// the payload's `labels.mountain`. English and Simplified Chinese are plain tables; Traditional Chinese is the Simplified one put through the
// display converter as `feng-shui-strings.ts` does it (ADR-0044). Every Chinese word is a candidate for a native reader (docs/WORDING-REVIEW.md).
// The Chinese words were checked against the outlined character set: all of them are in it, so none of 针 录 止 范 围 依 is used (a synonym is).
// A `{n}` is a number and `{a}` a name, filled in by the builder.
import { toTraditional } from '../i18n/hant.js';
import {
  FENG_SHUI_STRINGS_EN,
  FENG_SHUI_STRINGS_ZH_CN,
  type FengShuiStrings,
} from './feng-shui-strings.js';

/** The words a Feng Shui facing scene needs. */
export type FengShuiFacingStrings = {
  /** The scene title (the registry's header name of the kind); the redacted label, when there is one, follows. */
  title: string;
  /** The first words of the description. A description holds no number but the bearing. */
  desc: string;
  /** The word that opens the list of the 24 names in the description. */
  listHead: string;
  /** The plate's words: the facing, the sitting, the compass points, the two orientations and the punctuation. */
  facing: string;
  sitting: string;
  compass: FengShuiStrings['compass'];
  southUp: string;
  northUp: string;
  colon: string;
  comma: string;
  semi: string;
  stop: string;
  /** The centre of the ring and the table twin. */
  bearing: string;
  palace: string;
  number: string;
  mountain: string;
  from: string;
  upTo: string;
  mark: string;
  facingMountain: string;
  sittingMountain: string;
  facingPalace: string;
  sittingPalace: string;
  /** A label: `{n}` is the number of the mountain, `{a}` its name. */
  mountainLabel: string;
  /** The typed states of the whole picture: no facing recorded, a payload stored before the 24 names were kept, any other reason. */
  facingMissing: string;
  notStored: string;
  notComputed: string;
};

const plate = (S: FengShuiStrings) => ({
  facing: S.facing,
  sitting: S.sitting,
  compass: S.compass,
  southUp: S.southUp,
  northUp: S.northUp,
  colon: S.colon,
  comma: S.comma,
  semi: S.semi,
  stop: S.stop,
});

export const FENG_SHUI_FACING_STRINGS_EN: FengShuiFacingStrings = {
  title: 'Feng Shui, twenty-four mountains and the facing',
  desc: 'Feng Shui facing: a ring of the twenty-four mountains from North, each with its number and name, a line at the bearing of the facing, and the facing mountain and the sitting mountain marked.',
  listHead: 'Mountains from North',
  ...plate(FENG_SHUI_STRINGS_EN),
  bearing: 'Bearing',
  palace: 'Palace',
  number: 'Number',
  mountain: 'Mountain',
  from: 'From',
  upTo: 'Up to',
  mark: 'Mark',
  facingMountain: 'Facing mountain',
  sittingMountain: 'Sitting mountain',
  facingPalace: 'Facing palace',
  sittingPalace: 'Sitting palace',
  mountainLabel: 'Mountain {n}: {a}',
  facingMissing: 'Not drawn: no facing is recorded for this property',
  notStored:
    'Not drawn: this chart was stored without the names of the mountains; compute it again',
  notComputed: 'Not computed',
};

export const FENG_SHUI_FACING_STRINGS_ZH_CN: FengShuiFacingStrings = {
  title: '风水二十四山与坐向',
  desc: '风水二十四山：自北起向东排列，各标出序号与名称；一条线标出朝向的度数，另标出向山与坐山。',
  listHead: '自北起的各山',
  ...plate(FENG_SHUI_STRINGS_ZH_CN),
  bearing: '朝向度数',
  palace: '宫',
  number: '序号',
  mountain: '山',
  from: '自',
  upTo: '至',
  mark: '标记',
  facingMountain: '向山',
  sittingMountain: '坐山',
  facingPalace: '向宫',
  sittingPalace: '坐宫',
  mountainLabel: '第 {n} 山：{a}',
  facingMissing: '未列出：此盘没有朝向',
  notStored: '未列出：此盘存下的结果没有各山的名称，要再算一次',
  notComputed: '未计算',
};

// The same converter as `feng-shui-strings.ts`: the Simplified table through `toTraditional`, deterministic and browser-safe.
const FIXES: readonly (readonly [string, string])[] = [
  ['醜', '丑'],
  ['藏幹', '藏干'],
];
const traditional = (s: string) =>
  FIXES.reduce((t, [a, b]) => t.replaceAll(a, b), toTraditional(s));
/** Every string in `value` (any depth) converted; the plate's own words convert to the plate's own Traditional words. */
function convert<T>(value: T): T {
  if (typeof value === 'string') return traditional(value) as T;
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convert(v)])) as T;
  return value;
}
export const FENG_SHUI_FACING_STRINGS_ZH_TW: FengShuiFacingStrings = convert(
  FENG_SHUI_FACING_STRINGS_ZH_CN,
);

/** The scene words of a file in `language`. */
export const fengShuiFacingWords = (language: 'en' | 'zh-CN' | 'zh-TW'): FengShuiFacingStrings =>
  language === 'zh-TW'
    ? FENG_SHUI_FACING_STRINGS_ZH_TW
    : language === 'zh-CN'
      ? FENG_SHUI_FACING_STRINGS_ZH_CN
      : FENG_SHUI_FACING_STRINGS_EN;
