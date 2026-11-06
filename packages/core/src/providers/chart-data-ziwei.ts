// 紫微斗数 chart-data packs (ADR-0052): `brightness.yaml`, `auxiliary-stars.yaml`, `minor-stars.yaml`,
// `transformations.yaml` and `schools.yaml`. `parseZiweiData` reads and checks them (hostile-input rules of ADR-0042
// L3/L4: reserved keys, size caps, ranges, duplicates; unknown star names are only warned about).
import {
  branchIndex,
  type ChartDataIssues,
  contentHash,
  convention,
  entries,
  filesByName,
  head,
  type I18nName,
  Issues,
  isObj,
  MAX_ITEMS,
  plain,
  type SchoolBase,
  schoolsOf,
  stemIndex,
} from './chart-data.js';

/** 庙 旺 得 利 平 不 陷, as the libraries spell them; `null` = no label at that palace. */
export const BRIGHTNESS_LABELS = ['庙', '旺', '得', '利', '平', '不', '陷'] as const;
export type Brightness = (typeof BRIGHTNESS_LABELS)[number];

/** Where a rule's number comes from. Counted from zero: 正月 is 0, 子 is 0, 甲 is 0, 甲子 is 0. */
export const SOURCES = {
  lunar_month: 12,
  day_count: 30,
  hour: 12,
  year_stem: 10,
  year_branch: 12,
  year_ganzhi: 60,
} as const;
export type Source = keyof typeof SOURCES;
export const STAR_TYPES = [
  'soft',
  'tough',
  'lucun',
  'tianma',
  'flower',
  'helper',
  'adjective',
] as const;

export type Start =
  | { kind: 'branch'; palace: number }
  | { kind: 'table'; from: Source; palaces: number[] }
  | { kind: 'star'; star: string }
  | { kind: 'soul' }
  | { kind: 'body' };

/** Palace index 0 is 寅 (iztro's order); `shift` and `direction` count palaces in branch order (子 丑 寅 …). */
export interface PlacementRule {
  star: string;
  start: Start;
  /** The number of palaces to step from `start`, or null. */
  step: Source | null;
  direction: 1 | -1;
  shift: number;
  /** Which year the `year_*` sources read: the birth year (`year_divide`) or the year of the 运限 (`horoscope_divide`). */
  year_of: 'year_divide' | 'horoscope_divide';
  type: (typeof STAR_TYPES)[number] | null;
}
export interface RuleSet {
  id: string;
  name?: I18nName;
  source?: string;
  rules: PlacementRule[];
}
export interface BrightnessTable {
  id: string;
  name?: I18nName;
  source?: string;
  /** Star -> 12 labels in the order 子 丑 寅 … 亥. */
  stars: Record<string, (Brightness | null)[]>;
}
export interface MutagenTable {
  id: string;
  name?: I18nName;
  source?: string;
  /** Stem -> [化禄, 化权, 化科, 化忌] star names. */
  stems: Record<string, [string, string, string, string]>;
}
export interface ZiweiConventions {
  algorithm?: 'default' | 'zhongzhou';
  fix_leap?: boolean;
  year_divide?: 'normal' | 'exact';
  horoscope_divide?: 'normal' | 'exact';
  age_divide?: 'normal' | 'birthday';
  late_zi_next_day?: boolean;
  true_solar_time?: boolean;
}
export interface ZiweiSchool extends SchoolBase {
  brightness: string | null;
  auxiliary_stars: string | null;
  minor_stars: string | null;
  transformations: string | null;
  conventions: ZiweiConventions;
}
export interface ZiweiChartData {
  kind: 'ziwei';
  /** Content hash of the data files. */
  hash: string;
  brightness: Record<string, BrightnessTable>;
  auxiliary: Record<string, RuleSet>;
  minor: Record<string, RuleSet>;
  transformations: Record<string, MutagenTable>;
  schools: ZiweiSchool[];
  default_school: string | null;
}

const MAJOR = '紫微 天府 太阴 贪狼 巨门 廉贞 天相 天梁 七杀 天同 武曲 太阳 破军 天机'.split(' ');
/** 辅星 in the order iztro places them inside a palace. */
export const AUXILIARY_STARS =
  '左辅 右弼 文昌 文曲 天魁 天钺 禄存 天马 地空 地劫 火星 铃星 擎羊 陀罗'.split(' ');
/** 杂曜 in the order iztro places them inside a palace (the 中州 ones 龙德 截空 劫杀 大耗 sit after 旬空). */
export const MINOR_STARS =
  '红鸾 天喜 天姚 咸池 解神 三台 八座 恩光 天贵 龙池 凤阁 天才 天寿 台辅 封诰 天巫 华盖 天官 天福 天厨 天月 天德 月德 天空 旬空 截路 空亡 龙德 截空 劫杀 大耗 孤辰 寡宿 蜚廉 破碎 天刑 阴煞 天哭 天虚 天使 天伤 年解'.split(
    ' ',
  );
const KNOWN = new Set([...MAJOR, ...AUXILIARY_STARS, ...MINOR_STARS]);

const FILES = [
  'brightness',
  'auxiliary-stars',
  'minor-stars',
  'transformations',
  'schools',
] as const;
/** Whether `files` holds any of the ziwei data files (by name), so a provider can tell a ziwei pack from another adapter's data. */
export const hasZiweiData = (files: Readonly<Record<string, unknown>>) =>
  Object.keys(files).some((f) =>
    (FILES as readonly string[]).includes(
      (f.split('/').pop() ?? f).replace(/\.(ya?ml|json)$/i, ''),
    ),
  );

const unknownStar = (f: string, o: Issues, star: string) => {
  if (!KNOWN.has(star))
    o.warn(
      f,
      `The star \`${star}\` is not one the built-in lists know (a rule for it adds it to the chart).`,
    );
};

function parseBrightness(
  id: string,
  row: Record<string, unknown>,
  file: string,
  o: Issues,
): BrightnessTable | undefined {
  const h = head(id, row, file, o);
  const raw = row.stars;
  if (!isObj(raw)) {
    o.problem(file, `\`${id}.stars\` must be a mapping of star names to 12 labels.`);
    return undefined;
  }
  const names = Object.keys(raw);
  if (names.length > 200) o.problem(file, `\`${id}.stars\` has more than 200 stars.`);
  const stars: BrightnessTable['stars'] = {};
  for (const star of names.slice(0, 200)) {
    const list = raw[star];
    const ok =
      plain(star, 20) &&
      Array.isArray(list) &&
      list.length === 12 &&
      list.every((x) => x === null || BRIGHTNESS_LABELS.includes(x as Brightness));
    if (!ok) {
      o.problem(
        file,
        `A brightness row needs a star name and 12 labels (${BRIGHTNESS_LABELS.join(' ')} or ~) in the order 子 丑 寅 … 亥.`,
      );
      continue;
    }
    unknownStar(file, o, star);
    stars[star] = list as (Brightness | null)[];
  }
  return { id, ...h, stars };
}

function parseMutagen(
  id: string,
  row: Record<string, unknown>,
  file: string,
  o: Issues,
): MutagenTable | undefined {
  const h = head(id, row, file, o);
  const raw = row.stems;
  if (!isObj(raw)) {
    o.problem(file, `\`${id}.stems\` must be a mapping of heavenly stems to four star names.`);
    return undefined;
  }
  const stems: MutagenTable['stems'] = {};
  for (const [stem, list] of Object.entries(raw)) {
    const ok =
      stemIndex(stem) >= 0 &&
      Array.isArray(list) &&
      list.length === 4 &&
      list.every((x) => plain(x, 20)) &&
      new Set(list).size === 4;
    if (!ok) {
      o.problem(
        file,
        'A 四化 row needs a heavenly stem (甲 to 癸) and four different star names in the order 禄 权 科 忌.',
      );
      continue;
    }
    for (const s of list as string[]) unknownStar(file, o, s);
    stems[stem] = list as MutagenTable['stems'][string];
  }
  return { id, ...h, stems };
}

/** `start`: a branch (辰), `soul`, `body`, `{ star: 左辅 }` or `{ from: year_stem, table: [12 or 10 or … branches] }`. */
function parseStart(v: unknown, own: string): Start | undefined {
  if (v === 'soul') return { kind: 'soul' };
  if (v === 'body') return { kind: 'body' };
  const b = branchIndex(v);
  if (b >= 0) return { kind: 'branch', palace: (b + 10) % 12 };
  if (!isObj(v)) return undefined;
  if (typeof v.star === 'string' && Object.keys(v).length === 1)
    return plain(v.star, 20) && v.star !== own ? { kind: 'star', star: v.star } : undefined;
  const from = v.from;
  const t = v.table;
  if (
    typeof from !== 'string' ||
    !Object.hasOwn(SOURCES, from) || // own keys only: `constructor in {}` is true
    !Array.isArray(t) ||
    Object.keys(v).length !== 2
  )
    return undefined;
  const size = SOURCES[from as Source];
  const idx = t.map(branchIndex);
  if (t.length !== size || idx.some((i) => i < 0)) return undefined;
  return { kind: 'table', from: from as Source, palaces: idx.map((i) => (i + 10) % 12) };
}

function parseRule(row: unknown, set: string, file: string, o: Issues): PlacementRule | undefined {
  const bad = (m: string) => {
    o.problem(file, `\`${set}\`: ${m}`);
    return undefined;
  };
  if (!isObj(row)) return bad('a rule must be a mapping.');
  const allowed = new Set(['star', 'start', 'step', 'direction', 'shift', 'year_of', 'type']);
  if (Object.keys(row).some((k) => !allowed.has(k)))
    return bad(
      'a rule has a key the format does not know (allowed: star, start, step, direction, shift, year_of, type).',
    );
  if (!plain(row.star, 20)) return bad('a rule needs a `star` name (at most 20 characters).');
  const start = parseStart(row.start, row.star);
  if (!start)
    return bad(
      `the \`start\` of ${row.star} must be a branch (子 to 亥), soul, body, { star: name } or { from: source, table: [branches] } with the right number of entries.`,
    );
  const step = row.step;
  if (step !== undefined && !(typeof step === 'string' && Object.hasOwn(SOURCES, step)))
    return bad(`the \`step\` of ${row.star} must be one of ${Object.keys(SOURCES).join(', ')}.`);
  const dir = row.direction ?? 'forward';
  if (dir !== 'forward' && dir !== 'backward')
    return bad(`the \`direction\` of ${row.star} must be forward or backward.`);
  const shift = row.shift ?? 0;
  if (typeof shift !== 'number' || !Number.isInteger(shift) || shift < -11 || shift > 11)
    return bad(`the \`shift\` of ${row.star} must be a whole number from -11 to 11.`);
  const yearOf = row.year_of ?? 'year_divide';
  if (yearOf !== 'year_divide' && yearOf !== 'horoscope_divide')
    return bad(`the \`year_of\` of ${row.star} must be year_divide or horoscope_divide.`);
  const type = row.type ?? null;
  if (type !== null && !STAR_TYPES.includes(type as never))
    return bad(`the \`type\` of ${row.star} must be one of ${STAR_TYPES.join(', ')}.`);
  unknownStar(file, o, row.star);
  return {
    star: row.star,
    start,
    step: (step as Source | undefined) ?? null,
    direction: dir === 'forward' ? 1 : -1,
    shift,
    year_of: yearOf,
    type: type as PlacementRule['type'],
  };
}

function parseRuleSet(
  id: string,
  row: Record<string, unknown>,
  file: string,
  o: Issues,
): RuleSet | undefined {
  const h = head(id, row, file, o);
  const raw = row.stars;
  if (!Array.isArray(raw)) {
    o.problem(file, `\`${id}.stars\` must be a list of rules.`);
    return undefined;
  }
  if (raw.length > 200) o.problem(file, `\`${id}.stars\` has more than 200 rules.`);
  const rules = raw.slice(0, 200).flatMap((r) => parseRule(r, id, file, o) ?? []);
  const seen = new Set<string>();
  for (const r of rules) {
    if (seen.has(r.star)) o.problem(file, `\`${id}\` has two rules for the star ${r.star}.`);
    seen.add(r.star);
  }
  // A rule that starts from another star's place cannot lead back to itself.
  const refs = new Map(rules.map((r) => [r.star, r.start.kind === 'star' ? r.start.star : null]));
  for (const r of rules) {
    let s = refs.get(r.star);
    for (let n = 0; s && s !== r.star && n < 200; n++) s = refs.get(s);
    if (s === r.star) {
      o.problem(
        file,
        `\`${id}\`: the rules for ${r.star} and the stars it starts from lead back to ${r.star} in a circle.`,
      );
      break;
    }
  }
  return { id, ...h, rules };
}

function checkRef(
  o: Issues,
  file: string,
  school: string,
  key: string,
  ref: string | null,
  have: Record<string, unknown> | null,
) {
  if (ref === null) return;
  if (have === null)
    o.problem(file, `\`${school}.${key}\` names \`${ref}\`, but the pack has no file for it.`);
  else if (!Object.hasOwn(have, ref))
    o.problem(file, `\`${school}.${key}\` names \`${ref}\`, which the file does not define.`);
}

/**
 * Read a ziwei chart-data pack's `data` files (`LoadedMethod.data`: file ref -> parsed YAML/JSON). `data` is null when
 * `problems` is not empty. A pack may ship any subset of the five files; what it lacks keeps the library's result.
 */
export function parseZiweiData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: ZiweiChartData | null } {
  const o = new Issues();
  const f = filesByName(files, FILES, o);
  const take = <T>(
    name: (typeof FILES)[number],
    key: string,
    one: (id: string, r: Record<string, unknown>, file: string, o: Issues) => T | undefined,
  ) =>
    f[name]
      ? entries(f[name].doc, key, f[name].file, o, (id, r) => one(id, r, f[name]?.file ?? '', o))
      : null;
  const brightness = take('brightness', 'tables', parseBrightness);
  const auxiliary = take('auxiliary-stars', 'sets', parseRuleSet);
  const minor = take('minor-stars', 'sets', parseRuleSet);
  const transformations = take('transformations', 'tables', parseMutagen);
  const { schools, default_school } = schoolsOf(
    f.schools,
    o,
    (id, row, file): Omit<ZiweiSchool, keyof SchoolBase> | undefined => {
      const cv = isObj(row.conventions) ? row.conventions : {};
      if (row.conventions !== undefined && !isObj(row.conventions))
        o.problem(file, `\`${id}.conventions\` must be a mapping.`);
      const known = [
        'algorithm',
        'fix_leap',
        'year_divide',
        'horoscope_divide',
        'age_divide',
        'late_zi_next_day',
        'true_solar_time',
      ];
      if (Object.keys(cv).some((k) => !known.includes(k)))
        o.problem(
          file,
          `\`${id}.conventions\` has a key the format does not know (allowed: ${known.join(', ')}).`,
        );
      const c: ZiweiConventions = {};
      const set = <K extends keyof ZiweiConventions>(
        k: K,
        allowed: readonly NonNullable<ZiweiConventions[K]>[],
      ) => {
        const v = convention(cv, k, allowed, id, file, o);
        if (v !== undefined) c[k] = v;
      };
      set('algorithm', ['default', 'zhongzhou']);
      set('fix_leap', [true, false]);
      set('year_divide', ['normal', 'exact']);
      set('horoscope_divide', ['normal', 'exact']);
      set('age_divide', ['normal', 'birthday']);
      set('late_zi_next_day', [true, false]);
      set('true_solar_time', [true, false]);
      const refOf = (key: string) => {
        const v = row[key];
        if (v === undefined) return null;
        if (typeof v !== 'string')
          o.problem(file, `\`${id}.${key}\` must be the id of a table or set.`);
        return typeof v === 'string' ? v : null;
      };
      const s = {
        brightness: refOf('brightness'),
        auxiliary_stars: refOf('auxiliary_stars'),
        minor_stars: refOf('minor_stars'),
        transformations: refOf('transformations'),
        conventions: c,
      };
      checkRef(o, file, id, 'brightness', s.brightness, brightness);
      checkRef(o, file, id, 'auxiliary_stars', s.auxiliary_stars, auxiliary);
      checkRef(o, file, id, 'minor_stars', s.minor_stars, minor);
      checkRef(o, file, id, 'transformations', s.transformations, transformations);
      return s;
    },
  );
  if (schools.length > MAX_ITEMS) o.problem(f.schools?.file ?? '', 'Too many schools.');
  const present = Object.values(f).filter((x) => x !== undefined);
  if (present.length === 0 && o.problems.length === 0)
    o.problem(
      Object.keys(files)[0] ?? '',
      `The pack has none of the ziwei data files (${FILES.join(', ')}).`,
    );
  if (o.problems.length > 0) return { data: null, problems: o.problems, warnings: o.warnings };
  const docs = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : [])));
  return {
    data: {
      kind: 'ziwei',
      hash: contentHash(docs),
      brightness: brightness ?? {},
      auxiliary: auxiliary ?? {},
      minor: minor ?? {},
      transformations: transformations ?? {},
      schools,
      default_school,
    },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a ziwei pack's data, for the pack loader. */
export function ziweiDataIssues(files: Readonly<Record<string, unknown>>): ChartDataIssues {
  const { problems, warnings } = parseZiweiData(files);
  return { problems, warnings };
}
