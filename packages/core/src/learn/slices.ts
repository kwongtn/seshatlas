// 流分 and 流秒 for 紫微 (M8.5 L3a, ADR-0091, plan 5.4): an EXTENSION BY ANALOGY, with no classical source and not in common use.
// Below the 流时 iztro has nothing, so these layers repeat iztro's own chain: a layer's palace is its parent's palace plus the child's
// 0-based ordinal (the 流时 is the 流日 palace plus the 时辰 branch index), and a stem comes from the parent's stem by 五鼠遁.
// Pure and isomorphic: no iztro, no zone, no place, no latitude, no sunrise, no clock (P1). The caller gives the moment and the start
// of the 时辰 as readings of ONE clock (the civil clock, or the 真太阳时 clock when the person's option shifts it), so a shift moves
// the edges and nothing else. Every number it returns is a name, an index or a time (P2).
// The rule is an ARGUMENT (`SliceRule`); `DEFAULT_SLICE_RULE` is the built-in one. A rule that is not classical must carry its note.

import { ChartError } from '../providers/chart.js';
import { BRANCHES, STEMS } from '../providers/chart-data.js';

/** A 时辰 is two hours on the clock the slices are read on. */
export const SLICE_SHI_SECONDS = 7200;

export type SliceLayerRule = {
  /** Name of the layer the slices belong to (`liu_fen`, `liu_miao`). */
  id: string;
  /** How many children each parent has: 2 to 24, or `palace_count` (12). Widths are derived from it, never fixed. */
  count: number | 'palace_count';
  /** The palace of ordinal `n`: the anchor's index plus `step` times `n`. `natal_ming` anchors every slice on the natal 命宫. */
  palace: { anchor: 'parent_index' | 'natal_ming'; step: 1 | -1 };
  /** `five_rats`: the stem of the child with branch 子 comes from the parent's stem by 五鼠遁, then follows the ordinal. */
  stem: 'five_rats' | 'inherit_parent';
  /** True only for a rule with a classical source. Everything built in here is false. */
  classical: boolean;
  /** A key of the interface catalogue for the plain "not in common use" note. Required while `classical` is false. */
  note?: string | undefined;
};

/** The layers below the 流时, in order: each is the child of the one before (the first of the 流时). */
export type SliceRule = { layers: readonly SliceLayerRule[] };

/** Plan 5.4: 流分 = 12 slices of 10 minutes, 流秒 = 12 of 50 seconds; palace = parent index + ordinal; 四化 by 五鼠遁 from the parent's stem. */
export const DEFAULT_SLICE_RULE: SliceRule = Object.freeze({
  layers: Object.freeze([
    Object.freeze({
      id: 'liu_fen',
      count: 12,
      palace: Object.freeze({ anchor: 'parent_index', step: 1 }),
      stem: 'five_rats',
      classical: false,
      note: 'learn.slices.liu_fen.note',
    } as const),
    Object.freeze({
      id: 'liu_miao',
      count: 12,
      palace: Object.freeze({ anchor: 'parent_index', step: 1 }),
      stem: 'five_rats',
      classical: false,
      note: 'learn.slices.liu_miao.note',
    } as const),
  ]),
});

/** What the pure function needs of the chart: the role names, the 四化 per stem and (for a `natal_ming` rule) the natal 命宫. */
export type SliceTables = {
  /** The twelve role names starting at 命宫, in the order of iztro's list (命宫, 父母, 福德, ...), in the language to show. */
  roles: readonly string[];
  /** 四化 star names per stem (甲 ... 癸), in the order 禄 权 科 忌, in the language to show. */
  mutagen: Readonly<Record<string, readonly string[]>>;
  /** Index of the natal 命宫 palace. Only a rule anchored on `natal_ming` reads it. */
  natal_ming?: number | undefined;
};

export type SliceInput = {
  /** The moment, read on the used clock: `YYYY-MM-DDTHH:mm:ss` (an offset after it is ignored: only the reading counts). */
  clock: string;
  /** The start of the 时辰 holding the moment, read on the same clock (23:00 for the 子 hour). */
  start: string;
  /** The palace index (0 is 寅) of the 流时 at the moment, as the flow item gives it. */
  index: number;
  /** The stem of the 流时 at the moment, as a zh-CN character. */
  stem: string;
};

export type Slice = {
  layer: string;
  /** 0-based position in the parent, from the start of the parent. */
  ordinal: number;
  count: number;
  /** The branch of the ordinal (子 + ordinal, repeating after 12) and the stem the rule gives it. */
  branch: string;
  stem: string;
  /** Palace index (0 is 寅). */
  index: number;
  /** The twelve role names for this palace as 命宫, aligned with the natal palaces by index. */
  palaceNames: string[];
  /** The 四化 of the stem, in the order 禄 权 科 忌. */
  mutagen: string[];
  /** Half-open span on the used clock, `YYYY-MM-DDTHH:mm:ss`: from <= moment < to. */
  from: string;
  to: string;
};

const bad = (message: string) => new ChartError('OPTION_INVALID', message);
const mod = (n: number, m: number) => ((n % m) + m) % m;
const ceilDiv = (n: number, d: number) => Math.floor((n + d - 1) / d);

const CLOCK = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/;
/** Seconds of a reading taken as UTC; a reading that is not a real date is refused. */
function seconds(reading: string, what: string): number {
  const m = typeof reading === 'string' ? CLOCK.exec(reading) : null;
  const [y, mo, d, h, mi, s] = (m ?? []).slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (!m || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59)
    throw bad(`${what} is not a clock reading (YYYY-MM-DDTHH:mm:ss).`);
  const date = new Date(0);
  date.setUTCFullYear(y, mo - 1, d);
  date.setUTCHours(h, mi, s, 0);
  if (date.getUTCMonth() !== mo - 1) throw bad(`${what} is not a real date.`);
  return date.getTime() / 1000;
}
const reading = (sec: number) => new Date(sec * 1000).toISOString().slice(0, 19);

/** Throws `ChartError` OPTION_INVALID when the rule is not usable. A rule that is not classical and has no note is refused. */
export function checkSliceRule(rule: SliceRule): void {
  const layers = (rule as { layers?: unknown } | null)?.layers;
  if (!Array.isArray(layers) || layers.length < 1 || layers.length > 4)
    throw bad('A slice rule lists one to four layers.');
  for (const layer of layers as SliceLayerRule[]) {
    const id = layer?.id;
    if (typeof id !== 'string' || id === '') throw bad('Every slice layer needs an id.');
    const c = layer.count;
    if (c !== 'palace_count' && !(Number.isInteger(c) && (c as number) >= 2 && (c as number) <= 24))
      throw bad(`Layer ${id}: count is 2 to 24 or palace_count.`);
    if (!['parent_index', 'natal_ming'].includes(layer.palace?.anchor))
      throw bad(`Layer ${id}: the palace anchor is parent_index or natal_ming.`);
    if (layer.palace.step !== 1 && layer.palace.step !== -1)
      throw bad(`Layer ${id}: the palace step is 1 or -1.`);
    if (layer.stem !== 'five_rats' && layer.stem !== 'inherit_parent')
      throw bad(`Layer ${id}: the stem rule is five_rats or inherit_parent.`);
    if (typeof layer.classical !== 'boolean') throw bad(`Layer ${id}: classical is true or false.`);
    if (!layer.classical && (typeof layer.note !== 'string' || layer.note === ''))
      throw bad(`Layer ${id} is not classical, so it must carry its note.`);
  }
}

/**
 * The slice of every layer of `rule` that holds the moment, first layer first. Throws `ChartError` OPTION_INVALID for a rule that is
 * not usable, a moment outside the 时辰 (it must satisfy start <= moment < start + 2 h on the used clock), a stem or index that is
 * not one, or a 四化 table without the stem.
 */
export function sliceAt(
  input: SliceInput,
  tables: SliceTables,
  rule: SliceRule = DEFAULT_SLICE_RULE,
): Slice[] {
  checkSliceRule(rule);
  const start = seconds(input.start, 'start');
  const t = seconds(input.clock, 'clock') - start;
  if (t < 0 || t >= SLICE_SHI_SECONDS)
    throw bad('The moment is not inside the 时辰 that starts at `start`.');
  if (!Number.isInteger(input.index) || input.index < 0 || input.index > 11)
    throw bad('The palace index is 0 to 11.');
  if (STEMS.indexOf(input.stem) < 0 || input.stem.length !== 1)
    throw bad('The stem is one of 甲乙丙丁戊己庚辛壬癸.');
  if (tables.roles.length !== 12) throw bad('The role list has twelve names.');

  const out: Slice[] = [];
  let parent = { index: input.index, stem: input.stem };
  let [lo, hi] = [0, SLICE_SHI_SECONDS];
  for (const layer of rule.layers) {
    const count = layer.count === 'palace_count' ? 12 : layer.count;
    const len = hi - lo;
    const ordinal = Math.floor(((t - lo) * count) / len);
    const from = lo + ceilDiv(ordinal * len, count);
    const to = lo + ceilDiv((ordinal + 1) * len, count);
    let anchor = parent.index;
    if (layer.palace.anchor === 'natal_ming') {
      const ming = tables.natal_ming;
      if (!Number.isInteger(ming) || (ming as number) < 0 || (ming as number) > 11)
        throw bad(`Layer ${layer.id} is anchored on the natal 命宫, which the tables do not give.`);
      anchor = ming as number;
    }
    const index = mod(anchor + layer.palace.step * ordinal, 12);
    const stem =
      layer.stem === 'inherit_parent'
        ? parent.stem
        : (STEMS[(mod(STEMS.indexOf(parent.stem), 5) * 2 + ordinal) % 10] as string);
    const mutagen = tables.mutagen[stem];
    if (!mutagen) throw bad(`The 四化 table has no row for the stem ${stem}.`);
    out.push({
      layer: layer.id,
      ordinal,
      count,
      branch: BRANCHES[ordinal % 12] as string,
      stem,
      index,
      palaceNames: Array.from({ length: 12 }, (_, i) => tables.roles[mod(i - index, 12)] as string),
      mutagen: [...mutagen],
      from: reading(start + from),
      to: reading(start + to),
    });
    parent = { index, stem };
    [lo, hi] = [from, to];
  }
  return out;
}
