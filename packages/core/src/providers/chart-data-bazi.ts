// 八字 chart-data packs (ADR-0052): `ten-gods.yaml`, `hidden-stems.yaml`, `nayin.yaml`, `twelve-stages.yaml` and
// `schools.yaml`. Same hostile-input rules as the ziwei half. A table may be partial: what it lacks keeps the library's value.
import {
  branchIndex,
  type ChartDataIssues,
  contentHash,
  convention,
  entries,
  filesByName,
  ganzhiIndex,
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

/** The ten gods as the library names them (the keys of a `ten-gods.yaml` table), and 日主 for the day stem itself. */
export const TEN_GODS = [
  '比肩',
  '劫财',
  '食神',
  '伤官',
  '偏财',
  '正财',
  '七杀',
  '正官',
  '偏印',
  '正印',
  '日主',
] as const;

interface TableBase {
  id: string;
  name?: I18nName;
  source?: string;
}
export interface TenGodTable extends TableBase {
  /** Library name -> the name shown. */
  names: Record<string, string>;
}
export interface HiddenStemTable extends TableBase {
  /** Branch -> 藏干, principal stem first. */
  branches: Record<string, string[]>;
}
export interface NayinTable extends TableBase {
  /** 干支 -> 纳音. */
  ganzhi: Record<string, string>;
}
export interface StageTable extends TableBase {
  /** Stem -> the 12 stages of the branches 子 丑 … 亥. */
  stems: Record<string, string[]>;
}
export interface BaziConventions {
  late_zi_next_day?: boolean;
  yun_method?: 'three_days' | 'minute';
  jie_boundary?: 'exact' | 'day';
  true_solar_time?: boolean;
  show_nayin?: boolean;
  show_twelve_stages?: boolean;
}
export interface BaziSchool extends SchoolBase {
  ten_gods: string | null;
  hidden_stems: string | null;
  nayin: string | null;
  twelve_stages: string | null;
  conventions: BaziConventions;
}
export interface BaziChartData {
  kind: 'bazi';
  hash: string;
  ten_gods: Record<string, TenGodTable>;
  hidden_stems: Record<string, HiddenStemTable>;
  nayin: Record<string, NayinTable>;
  twelve_stages: Record<string, StageTable>;
  schools: BaziSchool[];
  default_school: string | null;
}

const FILES = ['ten-gods', 'hidden-stems', 'nayin', 'twelve-stages', 'schools'] as const;

/** Whether `files` holds any of the bazi data files (by name). */
export const hasBaziData = (files: Readonly<Record<string, unknown>>) =>
  Object.keys(files).some((f) =>
    (FILES as readonly string[]).includes(
      (f.split('/').pop() ?? f).replace(/\.(ya?ml|json)$/i, ''),
    ),
  );

/** A `key: value` mapping whose keys pass `okKey` and whose values pass `okVal`, at most `max` entries. */
function mapping<V>(
  v: unknown,
  max: number,
  okKey: (k: string) => boolean,
  okVal: (x: unknown) => x is V,
): Record<string, V> | undefined {
  if (!isObj(v)) return undefined;
  const e = Object.entries(v);
  if (e.length > max || !e.every(([k, x]) => okKey(k) && okVal(x))) return undefined;
  return Object.fromEntries(e) as Record<string, V>;
}
const name10 = (x: unknown): x is string => plain(x, 10);

function table<T extends TableBase>(
  key: string,
  what: string,
  build: (v: unknown) => Omit<T, keyof TableBase> | undefined,
  o: Issues,
) {
  return (id: string, row: Record<string, unknown>, file: string): T | undefined => {
    const h = head(id, row, file, o);
    const rest = build(row[key]);
    if (!rest) {
      o.problem(file, `\`${id}.${key}\` is not valid: ${what}`);
      return undefined;
    }
    return { id, ...h, ...rest } as T;
  };
}

/**
 * Read a bazi chart-data pack's `data` files (`LoadedMethod.data`). `data` is null when `problems` is not empty.
 */
export function parseBaziData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: BaziChartData | null } {
  const o = new Issues();
  const f = filesByName(files, FILES, o);
  const take = <T extends TableBase>(
    name: (typeof FILES)[number],
    one: (id: string, r: Record<string, unknown>, file: string) => T | undefined,
  ) =>
    f[name]
      ? entries(f[name].doc, 'tables', f[name].file, o, (id, r) => one(id, r, f[name]?.file ?? ''))
      : null;

  const ten_gods = take<TenGodTable>(
    'ten-gods',
    table(
      'names',
      `a mapping of the library's ten god names (${TEN_GODS.join(' ')}) to the names shown.`,
      (v) => {
        const names = mapping(
          v,
          TEN_GODS.length,
          (k) => (TEN_GODS as readonly string[]).includes(k),
          name10,
        );
        return names && { names };
      },
      o,
    ),
  );
  const hidden_stems = take<HiddenStemTable>(
    'hidden-stems',
    table(
      'branches',
      'a mapping of branches (子 to 亥) to one to three different stems.',
      (v) => {
        const branches = mapping(
          v,
          12,
          (k) => branchIndex(k) >= 0,
          (x): x is string[] =>
            Array.isArray(x) &&
            x.length >= 1 &&
            x.length <= 3 &&
            x.every((s) => stemIndex(s) >= 0) &&
            new Set(x).size === x.length,
        );
        return branches && { branches };
      },
      o,
    ),
  );
  const nayin = take<NayinTable>(
    'nayin',
    table(
      'ganzhi',
      'a mapping of 干支 (甲子 to 癸亥) to short names.',
      (v) => {
        const ganzhi = mapping(v, 60, (k) => ganzhiIndex(k) >= 0, name10);
        return ganzhi && { ganzhi };
      },
      o,
    ),
  );
  const twelve_stages = take<StageTable>(
    'twelve-stages',
    table(
      'stems',
      'a mapping of stems (甲 to 癸) to 12 short names for the branches 子 to 亥.',
      (v) => {
        const stems = mapping(
          v,
          10,
          (k) => stemIndex(k) >= 0,
          (x): x is string[] => Array.isArray(x) && x.length === 12 && x.every(name10),
        );
        return stems && { stems };
      },
      o,
    ),
  );

  const { schools, default_school } = schoolsOf(
    f.schools,
    o,
    (id, row, file): Omit<BaziSchool, keyof SchoolBase> | undefined => {
      const cv = isObj(row.conventions) ? row.conventions : {};
      if (row.conventions !== undefined && !isObj(row.conventions))
        o.problem(file, `\`${id}.conventions\` must be a mapping.`);
      const known = [
        'late_zi_next_day',
        'yun_method',
        'jie_boundary',
        'true_solar_time',
        'show_nayin',
        'show_twelve_stages',
      ];
      if (Object.keys(cv).some((k) => !known.includes(k)))
        o.problem(
          file,
          `\`${id}.conventions\` has a key the format does not know (allowed: ${known.join(', ')}).`,
        );
      const c: BaziConventions = {};
      const set = <K extends keyof BaziConventions>(
        k: K,
        allowed: readonly NonNullable<BaziConventions[K]>[],
      ) => {
        const v = convention(cv, k, allowed, id, file, o);
        if (v !== undefined) c[k] = v;
      };
      set('late_zi_next_day', [true, false]);
      set('yun_method', ['three_days', 'minute']);
      set('jie_boundary', ['exact', 'day']);
      set('true_solar_time', [true, false]);
      set('show_nayin', [true, false]);
      set('show_twelve_stages', [true, false]);
      const refOf = (key: string, have: Record<string, unknown> | null) => {
        const v = row[key];
        if (v === undefined) return null;
        if (typeof v !== 'string') o.problem(file, `\`${id}.${key}\` must be the id of a table.`);
        else if (have === null)
          o.problem(file, `\`${id}.${key}\` names \`${v}\`, but the pack has no file for it.`);
        else if (!Object.hasOwn(have, v))
          o.problem(file, `\`${id}.${key}\` names \`${v}\`, which the file does not define.`);
        return typeof v === 'string' ? v : null;
      };
      return {
        ten_gods: refOf('ten_gods', ten_gods),
        hidden_stems: refOf('hidden_stems', hidden_stems),
        nayin: refOf('nayin', nayin),
        twelve_stages: refOf('twelve_stages', twelve_stages),
        conventions: c,
      };
    },
  );
  if (schools.length > MAX_ITEMS) o.problem(f.schools?.file ?? '', 'Too many schools.');
  if (Object.values(f).every((x) => x === undefined) && o.problems.length === 0)
    o.problem(
      Object.keys(files)[0] ?? '',
      `The pack has none of the bazi data files (${FILES.join(', ')}).`,
    );
  if (o.problems.length > 0) return { data: null, problems: o.problems, warnings: o.warnings };
  const docs = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : [])));
  return {
    data: {
      kind: 'bazi',
      hash: contentHash(docs),
      ten_gods: ten_gods ?? {},
      hidden_stems: hidden_stems ?? {},
      nayin: nayin ?? {},
      twelve_stages: twelve_stages ?? {},
      schools,
      default_school,
    },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a bazi pack's data, for the pack loader. */
export function baziDataIssues(files: Readonly<Record<string, unknown>>): ChartDataIssues {
  const { problems, warnings } = parseBaziData(files);
  return { problems, warnings };
}
