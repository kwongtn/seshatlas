// Chart payloads (ADR-0046) as the server sends them: plain JSON, so each shape is checked before it is
// read. Type-only imports keep iztro and the ephemeris out of the browser bundle. Nothing here
// interprets a chart: it only picks cells out of the calculation.
import type {
  BaziPayload,
  BodyPosition,
  HebrewPayload,
  HumanDesignPayload,
  MesoamericanPayload,
  WesternPayload,
  ZiweiPalace,
  ZiweiPayload,
  ZiweiPeriod,
  ZiweiStar,
} from '@seshatlas/core';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function ziweiPayload(p: unknown): ZiweiPayload | null {
  if (!isObj(p) || !isObj(p.astrolabe) || !isObj(p.horoscope) || !isObj(p.options)) return null;
  return Array.isArray(p.astrolabe.palaces) && p.astrolabe.palaces.length === 12
    ? (p as unknown as ZiweiPayload)
    : null;
}

export function baziPayload(p: unknown): BaziPayload | null {
  if (!isObj(p) || !isObj(p.pillars) || !isObj(p.day_master) || !isObj(p.da_yun)) return null;
  return isObj(p.element_counts) && isObj(p.liu_nian) && Array.isArray(p.da_yun.cycles)
    ? (p as unknown as BaziPayload)
    : null;
}

/** The extra natal blocks (lots, patterns, parallels, fixed stars; SPEC §12.4) are in the payload only while their option is on. */
const WESTERN_BLOCKS = ['lots', 'patterns', 'parallels', 'fixed_stars'] as const;
const isBlock = (b: unknown) =>
  isObj(b) && (b.status === 'unavailable' ? typeof b.reason === 'string' : b.status === 'ok');

export function westernPayload(p: unknown): WesternPayload | null {
  if (!isObj(p) || !isObj(p.options) || !Array.isArray(p.transit)) return null;
  const n = p.natal;
  if (!isObj(n) || WESTERN_BLOCKS.every((k) => n[k] === undefined || isBlock(n[k])))
    return p as unknown as WesternPayload;
  // A block that is not one is left out, so the rest of the chart still shows.
  const kept = Object.fromEntries(
    Object.entries(n).filter(([k, v]) => !WESTERN_BLOCKS.some((b) => b === k) || isBlock(v)),
  );
  return { ...p, natal: kept } as unknown as WesternPayload;
}

/** The eight calendar blocks and the recorded options must be there; `labels` may be missing (a name then shows as its key). */
export function mesoamericanPayload(p: unknown): MesoamericanPayload | null {
  if (!isObj(p) || !isObj(p.long_count) || !isObj(p.tzolkin) || !isObj(p.haab)) return null;
  if (!isObj(p.calendar_round) || !isObj(p.thirteen_day_group) || !isObj(p.lord_of_night))
    return null;
  if (!isObj(p.year_bearer) || !isObj(p.aztec) || !isObj(p.aztec.group) || !isObj(p.options))
    return null;
  return typeof p.long_count.baktun === 'number' && typeof p.tzolkin.sign === 'string'
    ? (p as unknown as MesoamericanPayload)
    : null;
}

/** The `place_withheld` answer in the place of a date or an Omer day (core's `isHebrewWithheld`, kept here so the browser takes no runtime import of the sky code). */
export const isPlaceWithheld = (v: unknown): v is { reason: 'place_withheld' } =>
  isObj(v) && v.reason === 'place_withheld';

/**
 * The date, the Omer day and the angel must have the shapes the provider writes (a date or an Omer day may be the
 * `place_withheld` answer, an Omer day may be null, an angel may be null); `labels` may be missing (a name then shows as its key).
 */
export function hebrewPayload(p: unknown): HebrewPayload | null {
  if (!isObj(p) || !isObj(p.date) || !isObj(p.options) || !isObj(p.pack)) return null;
  const date = p.date;
  const dateOk = isPlaceWithheld(date)
    ? true
    : typeof date.year === 'number' &&
      typeof date.month === 'string' &&
      typeof date.day === 'number' &&
      typeof date.leap === 'boolean';
  const omerOk = p.omer === null || typeof p.omer === 'number' || isPlaceWithheld(p.omer);
  const angelOk = p.angel === null || (isObj(p.angel) && typeof p.angel.index !== 'undefined');
  return dateOk && omerOk && angelOk ? (p as unknown as HebrewPayload) : null;
}

const isCells = (xs: unknown): boolean =>
  Array.isArray(xs) &&
  xs.every(
    (x) =>
      isObj(x) &&
      typeof x.body === 'string' &&
      [x.gate, x.line, x.colour, x.tone, x.base].every((n) => typeof n === 'number'),
  );
const isStrings = (xs: unknown): boolean =>
  Array.isArray(xs) && xs.every((x) => typeof x === 'string');

/**
 * The two sets of cells, the lists and the result ids must have the shapes the provider writes, or the tab shows the failure
 * line; the angle may be null (a profile the pack's table lacks).
 */
export function humanDesignPayload(p: unknown): HumanDesignPayload | null {
  if (!isObj(p) || !isCells(p.birth) || !isCells(p.design)) return null;
  if (!isObj(p.cross) || !isObj(p.options) || !isObj(p.pack) || !isObj(p.library)) return null;
  const ok =
    typeof p.design_instant === 'string' &&
    isStrings(p.centres) &&
    isStrings(p.channels) &&
    ['type_id', 'authority_id', 'profile', 'definition_id'].every(
      (k) => typeof p[k] === 'string',
    ) &&
    (p.cross.angle_id === null || typeof p.cross.angle_id === 'string') &&
    Array.isArray(p.cross.gates) &&
    p.cross.gates.every((n) => typeof n === 'number');
  return ok ? (p as unknown as HumanDesignPayload) : null;
}

export const isPositions = (xs: unknown): xs is BodyPosition[] =>
  Array.isArray(xs) && xs.every((x) => isObj(x) && typeof x.body === 'string');

/** The palaces in the order of the chart: the 命宫 first, then 兄弟, 夫妻 ... (the same rows as the Markdown). */
export function palacesFromSoul(p: ZiweiPayload): ZiweiPalace[] {
  const a = p.astrolabe;
  const soul = Math.max(
    0,
    a.palaces.findIndex((x) => x.earthlyBranch === a.earthlyBranchOfSoulPalace),
  );
  return Array.from({ length: 12 }, (_, k) => a.palaces[(soul - k + 12) % 12]).filter(
    (x): x is ZiweiPalace => x !== undefined,
  );
}

/** Star lists use the payload's language: Chinese names are joined with 、, English ones with a comma. */
export function ziweiText(p: ZiweiPayload) {
  const english = p.options.language === 'en';
  const sep = english ? ', ' : '、';
  const names = (xs: readonly ZiweiStar[]) => xs.map((s) => s.name).join(sep);
  return {
    names,
    mutagens: (xs: readonly ZiweiStar[]) =>
      xs
        .filter((s) => s.mutagen)
        .map((s) => (english ? `${s.name} (${s.mutagen})` : `${s.name}化${s.mutagen}`))
        .join(sep),
    brightness: (xs: readonly ZiweiStar[]) =>
      xs
        .filter((s) => s.brightness)
        .map((s) => `${s.name}(${s.brightness})`)
        .join(sep),
    /** The four 四化 stars of a period, in the order 禄 权 科 忌. */
    periodMutagens: (period: ZiweiPeriod) => {
      const hua = {
        'zh-CN': ['禄', '权', '科', '忌'],
        'zh-TW': ['祿', '權', '科', '忌'],
        en: ['A', 'B', 'C', 'D'],
      }[p.options.language];
      return period.mutagen
        .map((star, i) => (english ? `${star} (${hua[i]})` : `${star}化${hua[i]}`))
        .join(sep);
    },
  };
}

/**
 * Grid cell (row, column; 1-4) of each natal palace by `index` (0 is the 寅 palace, then 卯 ... 丑 is 11):
 * the classic chart puts 巳 午 未 申 across the top and 寅 丑 子 亥 along the bottom.
 */
export const PALACE_CELL: readonly (readonly [number, number])[] = [
  [4, 1], // 寅
  [3, 1], // 卯
  [2, 1], // 辰
  [1, 1], // 巳
  [1, 2], // 午
  [1, 3], // 未
  [1, 4], // 申
  [2, 4], // 酉
  [3, 4], // 戌
  [4, 4], // 亥
  [4, 3], // 子
  [4, 2], // 丑
];

/**
 * The palace the arrow key leads to on the 4x4 grid (the centre 2x2 holds the summary): the next
 * palace in that direction, or the same one at the edge.
 */
export function neighbour(index: number, dr: number, dc: number): number {
  const at = PALACE_CELL[index];
  if (!at) return index;
  let [r, c] = at;
  for (;;) {
    r += dr;
    c += dc;
    if (r < 1 || r > 4 || c < 1 || c > 4) return index;
    const found = PALACE_CELL.findIndex((cell) => cell[0] === r && cell[1] === c);
    if (found >= 0) return found;
  }
}
