// Feng Shui chart-data packs (SPEC §12.8, §12.14, MM.7): `mansions.yaml`, `mountains.yaml`, `stars.yaml`, `periods.yaml`,
// `killings.yaml` and `schools.yaml`. Names and numbers only: the pack holds no meaning, no class and no gloss of any name. The
// arithmetic (the Kua number, the facing to a mountain, the flight of a plate, the period, the annual and monthly stars) is code
// (`feng-shui-kernel.ts`); the eight mansions by Kua number, the 24 mountains with their palace and polarity, the Lo Shu palaces
// with their flight order, the nine periods and the Tai Sui and Three Killings positions are data (P4). The closed sets the code
// knows (the compass points, the twelve branches and their order, the two year boundaries) cannot be extended by a pack. Same
// hostile-input rules as the other chart-data packs; a pack here is not partial, so all six files and a school are needed.
import {
  type ChartDataIssues,
  contentHash,
  convention,
  entries,
  filesByName,
  head,
  type I18nName,
  Issues,
  i18nName,
  isObj,
  type SchoolBase,
  schoolsOf,
} from './chart-data.js';

const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const FILES = ['schools', 'mansions', 'mountains', 'stars', 'periods', 'killings'] as const;
/** The files that tell this adapter's pack from another's (`schools` is shared with other adapters). */
const TABLE_FILES = ['mansions', 'mountains', 'killings'] as const;

/** The eight compass points in the order the payload lists them. */
export const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type Compass = (typeof COMPASS)[number];
/** The twelve branches (子 first), as pack ids: the year branch is `(year - 4) mod 12` into this list. */
export const FS_BRANCHES = [
  'zi',
  'chou',
  'yin',
  'mao',
  'chen',
  'si',
  'wu',
  'wei',
  'shen',
  'yu',
  'xu',
  'hai',
] as const;
export const FS_YEAR_BOUNDARIES = ['lichun', 'lunar_new_year'] as const;
export type FsYearBoundary = (typeof FS_YEAR_BOUNDARIES)[number];
export const FS_MOUNTAIN_COUNT = 24;
export const FS_PERIOD_COUNT = 9;
const KUA_NUMBERS = [1, 2, 3, 4, 6, 7, 8, 9] as const;
const KILLING_COUNT = 3;

interface RowBase {
  id: string;
  name?: I18nName;
  source?: string;
}
export interface FsTrigram {
  id: string;
  number: number;
  compass: Compass;
  name: I18nName;
}
export interface FsMansionName {
  id: string;
  name: I18nName;
}
export interface FsGroup {
  id: string;
  kuas: number[];
  name: I18nName;
}
export interface FsMansionRow {
  kua: number;
  trigram: string;
  group: string;
  /** Mansion name id to compass point: a permutation of the eight points. */
  directions: Record<string, Compass>;
}
export interface FsMansions extends RowBase {
  trigrams: FsTrigram[];
  names: FsMansionName[];
  groups: FsGroup[];
  /** The Kua number a raw 5 becomes. */
  five: { male: number; female: number };
  rows: FsMansionRow[];
}
export interface FsMountain {
  id: string;
  name: I18nName;
  from: number;
  to: number;
  palace: string;
  position: 1 | 2 | 3;
  polarity: 'yang' | 'yin';
}
export interface FsMountains extends RowBase {
  width: 15;
  mountains: FsMountain[];
}
export interface FsPalace {
  id: string;
  number: number;
  compass: Compass | 'centre';
}
export interface FsStarName {
  number: number;
  name: I18nName;
}
export interface FsStars extends RowBase {
  palaces: FsPalace[];
  /** The palace ids in the order a plate flies, the centre first. */
  flight: string[];
  /** The palace ids in the order a chart is drawn (South at the top). */
  grid: string[];
  stars: FsStarName[];
  annual: { anchor_year: number; anchor_star: number; step: 1 | -1 };
  months: {
    /** The twelve branch ids from the month of 寅. */
    order: string[];
    step: 1 | -1;
    groups: { branches: string[]; first: number }[];
  };
}
export interface FsPeriods extends RowBase {
  first_year: number;
  years: number;
  count: number;
  rows: { number: number; from: number; to: number }[];
}
export interface FsBranch {
  id: string;
  name: I18nName;
  /** The mountain the branch stands on (a mountain id of the school's mountain table). */
  mountain: string;
}
export interface FsKilling {
  id: string;
  name: I18nName;
}
export interface FsTriad {
  branches: string[];
  /** Killing id to the branch it stands on. */
  positions: Record<string, string>;
}
export interface FsKillings extends RowBase {
  branches: FsBranch[];
  killings: FsKilling[];
  triads: FsTriad[];
}
export interface FsSchool extends SchoolBase {
  mansions: string;
  mountains: string;
  stars: string;
  periods: string;
  killings: string;
  conventions: { year_boundary?: FsYearBoundary };
}
export interface FengShuiChartData {
  kind: 'feng-shui';
  hash: string;
  mansions: Record<string, FsMansions>;
  mountains: Record<string, FsMountains>;
  stars: Record<string, FsStars>;
  periods: Record<string, FsPeriods>;
  killings: Record<string, FsKillings>;
  schools: FsSchool[];
  default_school: string | null;
}

/** Whether `files` holds any of the table files of this adapter (`schools` alone is shared with other adapters). */
export const hasFengShuiData = (files: Readonly<Record<string, unknown>>) =>
  Object.keys(files).some((f) =>
    (TABLE_FILES as readonly string[]).includes(
      (f.split('/').pop() ?? f).replace(/\.(ya?ml|json)$/i, ''),
    ),
  );

const keyOf = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const compassOf = (v: unknown): v is Compass =>
  typeof v === 'string' && (COMPASS as readonly string[]).includes(v);
const onlyKeys = (o: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(o).every((k) => allowed.includes(k));
const sameSet = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && new Set(a).size === a.length && b.every((x) => a.includes(x));
const keyListOf = (v: unknown, n: number): v is string[] =>
  Array.isArray(v) && v.length === n && v.every(keyOf) && new Set(v).size === n;
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Read a Feng Shui chart-data pack's `data` files (`LoadedMethod.data`). `data` is null when `problems` is not empty. */
export function parseFengShuiData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: FengShuiChartData | null } {
  const o = new Issues();
  const f = filesByName(files, FILES, o);
  const first = Object.keys(files)[0] ?? '';
  if (o.problems.length === 0)
    for (const n of FILES)
      if (!f[n])
        o.problem(first, `The pack has no \`${n}.yaml\`; a Feng Shui pack needs all six files.`);
  const take = <T extends RowBase>(
    n: (typeof TABLE_FILES)[number] | 'stars' | 'periods',
    one: (
      id: string,
      r: Record<string, unknown>,
      file: string,
    ) => Omit<T, keyof RowBase> | undefined,
  ): Record<string, T> => {
    const x = f[n];
    if (!x) return {};
    const res = entries(x.doc, 'tables', x.file, o, (id, r) => {
      const h = head(id, r, x.file, o);
      const rest = one(id, r, x.file);
      return rest === undefined ? undefined : ({ id, ...h, ...rest } as T);
    });
    if (Object.keys(res).length === 0) o.problem(x.file, '`tables` defines nothing.');
    return res;
  };
  /** A list of `{...}` rows checked by `row`; `undefined` (with one problem) when any row is not valid. */
  const rowsOf = <R>(
    file: string,
    what: string,
    v: unknown,
    n: number,
    row: (r: Record<string, unknown>) => R | undefined,
  ): R[] | undefined => {
    const out: R[] = [];
    if (Array.isArray(v) && v.length === n)
      for (const r of v) {
        const x = isObj(r) ? row(r) : undefined;
        if (x !== undefined) out.push(x);
      }
    if (out.length === n) return out;
    o.problem(file, `${what} must be a list of exactly ${n} valid entries.`);
    return undefined;
  };

  const mansions = take<FsMansions>('mansions', (id, r, file) => {
    const where = `\`${id}\``;
    const trigrams = rowsOf<FsTrigram>(file, `${where}.trigrams`, r.trigrams, 8, (t) => {
      const name = i18nName(t.name);
      return onlyKeys(t, ['id', 'number', 'compass', 'name']) &&
        keyOf(t.id) &&
        intIn(t.number, 1, 9) &&
        compassOf(t.compass) &&
        name !== undefined
        ? { id: t.id, number: t.number, compass: t.compass, name }
        : undefined;
    });
    if (
      !trigrams ||
      !sameSet(
        trigrams.map((t) => t.number),
        KUA_NUMBERS,
      ) ||
      !sameSet(
        trigrams.map((t) => t.compass),
        COMPASS,
      ) ||
      new Set(trigrams.map((t) => t.id)).size !== 8
    ) {
      o.problem(
        file,
        `${where}.trigrams must be eight trigrams numbered 1, 2, 3, 4, 6, 7, 8, 9 with each compass point once.`,
      );
      return undefined;
    }
    const names = rowsOf<FsMansionName>(file, `${where}.names`, r.names, 8, (n) => {
      const name = i18nName(n.name);
      return onlyKeys(n, ['id', 'name']) && keyOf(n.id) && name !== undefined
        ? { id: n.id, name }
        : undefined;
    });
    if (!names || new Set(names.map((n) => n.id)).size !== 8) {
      o.problem(file, `${where}.names must be eight mansions with different ids.`);
      return undefined;
    }
    const nameIds = names.map((n) => n.id);
    const groupList = Array.isArray(r.groups) ? r.groups : [];
    const groups: FsGroup[] = [];
    for (const g of groupList) {
      const name = isObj(g) ? i18nName(g.name) : undefined;
      if (
        isObj(g) &&
        onlyKeys(g, ['id', 'kuas', 'name']) &&
        keyOf(g.id) &&
        name !== undefined &&
        Array.isArray(g.kuas) &&
        g.kuas.every((k) => intIn(k, 1, 9))
      )
        groups.push({ id: g.id, kuas: g.kuas as number[], name });
    }
    if (
      groups.length !== groupList.length ||
      groups.length < 1 ||
      !sameSet(
        groups.flatMap((g) => g.kuas),
        KUA_NUMBERS,
      )
    ) {
      o.problem(file, `${where}.groups must hold each Kua number 1, 2, 3, 4, 6, 7, 8, 9 once.`);
      return undefined;
    }
    const five = r.five;
    if (
      !isObj(five) ||
      !onlyKeys(five, ['male', 'female']) ||
      !(KUA_NUMBERS as readonly unknown[]).includes(five.male) ||
      !(KUA_NUMBERS as readonly unknown[]).includes(five.female)
    ) {
      o.problem(
        file,
        `${where}.five must be \`{ male, female }\`, each a Kua number of the table.`,
      );
      return undefined;
    }
    const rows = rowsOf<FsMansionRow>(file, `${where}.rows`, r.rows, 8, (x) => {
      const t = trigrams.find((q) => q.id === x.trigram);
      const g = groups.find((q) => q.id === x.group);
      const d = x.directions;
      if (
        !t ||
        !g ||
        !onlyKeys(x, ['kua', 'trigram', 'group', 'directions']) ||
        !intIn(x.kua, 1, 9) ||
        t.number !== x.kua ||
        !g.kuas.includes(x.kua) ||
        !isObj(d) ||
        !sameSet(Object.keys(d), nameIds) ||
        !sameSet(Object.values(d), COMPASS)
      )
        return undefined;
      return {
        kua: x.kua,
        trigram: t.id,
        group: g.id,
        directions: Object.fromEntries(nameIds.map((n) => [n, d[n] as Compass])),
      };
    });
    if (
      !rows ||
      !sameSet(
        rows.map((x) => x.kua),
        KUA_NUMBERS,
      )
    ) {
      o.problem(
        file,
        `${where}.rows must be eight rows, one for each Kua number, each with its own trigram, a group that holds it and a permutation of the eight compass points over the eight names.`,
      );
      return undefined;
    }
    return {
      trigrams,
      names,
      groups,
      five: { male: five.male as number, female: five.female as number },
      rows,
    };
  });

  const mountains = take<FsMountains>('mountains', (id, r, file) => {
    const where = `\`${id}\``;
    if (r.width !== 15) {
      o.problem(file, `${where}.width must be 15 (24 mountains of 15 degrees).`);
      return undefined;
    }
    const list = rowsOf<FsMountain>(
      file,
      `${where}.mountains`,
      r.mountains,
      FS_MOUNTAIN_COUNT,
      (m) => {
        const name = i18nName(m.name);
        return onlyKeys(m, ['id', 'name', 'from', 'to', 'palace', 'position', 'polarity']) &&
          keyOf(m.id) &&
          name !== undefined &&
          typeof m.from === 'number' &&
          typeof m.to === 'number' &&
          keyOf(m.palace) &&
          intIn(m.position, 1, 3) &&
          (m.polarity === 'yang' || m.polarity === 'yin')
          ? {
              id: m.id,
              name,
              from: m.from,
              to: m.to,
              palace: m.palace,
              position: m.position as 1 | 2 | 3,
              polarity: m.polarity,
            }
          : undefined;
      },
    );
    if (!list) return undefined;
    // The spans tile the circle once: the first mountain is centred on 0 degrees, each is 15 wide and starts where the last ended.
    const tiled = list.every(
      (m, i) => m.from === mod(15 * i - 7.5, 360) && m.to === mod(15 * (i + 1) - 7.5, 360),
    );
    if (!tiled || new Set(list.map((m) => m.id)).size !== FS_MOUNTAIN_COUNT) {
      o.problem(
        file,
        `${where}.mountains must be 24 different mountains clockwise from North whose spans [from, to) are 15 degrees wide, tile 0 to 360 once, and start at 352.5.`,
      );
      return undefined;
    }
    const palaces = [...new Set(list.map((m) => m.palace))];
    const threeEach =
      palaces.length === 8 &&
      palaces.every((p) =>
        sameSet(
          list.filter((m) => m.palace === p).map((m) => m.position),
          [1, 2, 3],
        ),
      );
    if (!threeEach) {
      o.problem(
        file,
        `${where}.mountains must put three mountains, at the positions 1, 2 and 3, in each of eight palaces.`,
      );
      return undefined;
    }
    return { width: 15, mountains: list };
  });

  const stars = take<FsStars>('stars', (id, r, file) => {
    const where = `\`${id}\``;
    const palaces = rowsOf<FsPalace>(file, `${where}.palaces`, r.palaces, 9, (p) =>
      onlyKeys(p, ['id', 'number', 'compass']) &&
      keyOf(p.id) &&
      intIn(p.number, 1, 9) &&
      (compassOf(p.compass) || p.compass === 'centre')
        ? { id: p.id, number: p.number, compass: p.compass as Compass | 'centre' }
        : undefined,
    );
    const centre = palaces?.find((p) => p.compass === 'centre');
    if (
      !palaces ||
      !centre ||
      centre.number !== 5 ||
      !sameSet(
        palaces.map((p) => p.number),
        [1, 2, 3, 4, 5, 6, 7, 8, 9],
      ) ||
      !sameSet(
        palaces.map((p) => p.compass),
        [...COMPASS, 'centre'],
      ) ||
      new Set(palaces.map((p) => p.id)).size !== 9
    ) {
      o.problem(
        file,
        `${where}.palaces must be nine palaces numbered 1 to 9, one for each compass point and the centre (number 5).`,
      );
      return undefined;
    }
    const ids = palaces.map((p) => p.id);
    if (
      !keyListOf(r.flight, 9) ||
      !sameSet(r.flight, ids) ||
      r.flight[0] !== centre.id ||
      !keyListOf(r.grid, 9) ||
      !sameSet(r.grid, ids)
    ) {
      o.problem(
        file,
        `${where}.flight and \`grid\` must each list every palace once, the flight from the centre.`,
      );
      return undefined;
    }
    const names = rowsOf<FsStarName>(file, `${where}.stars`, r.stars, 9, (s) => {
      const name = i18nName(s.name);
      return onlyKeys(s, ['number', 'name']) && intIn(s.number, 1, 9) && name !== undefined
        ? { number: s.number, name }
        : undefined;
    });
    if (
      !names ||
      !sameSet(
        names.map((s) => s.number),
        [1, 2, 3, 4, 5, 6, 7, 8, 9],
      )
    ) {
      o.problem(file, `${where}.stars must name each star number 1 to 9 once.`);
      return undefined;
    }
    const a = r.annual;
    const m = r.months;
    const step = (v: unknown): v is 1 | -1 => v === 1 || v === -1;
    if (
      !isObj(a) ||
      !onlyKeys(a, ['anchor_year', 'anchor_star', 'step']) ||
      !intIn(a.anchor_year, 1, 9999) ||
      !intIn(a.anchor_star, 1, 9) ||
      !step(a.step)
    ) {
      o.problem(
        file,
        `${where}.annual must be \`{ anchor_year, anchor_star, step }\` with a step of 1 or -1.`,
      );
      return undefined;
    }
    const groupList = isObj(m) && Array.isArray(m.groups) ? m.groups : [];
    const groups = groupList.flatMap((g) =>
      isObj(g) &&
      onlyKeys(g, ['branches', 'first']) &&
      Array.isArray(g.branches) &&
      g.branches.every((b) => (FS_BRANCHES as readonly unknown[]).includes(b)) &&
      intIn(g.first, 1, 9)
        ? [{ branches: g.branches as string[], first: g.first }]
        : [],
    );
    if (
      !isObj(m) ||
      !onlyKeys(m, ['order', 'step', 'groups']) ||
      !Array.isArray(m.order) ||
      m.order.some((b, i) => b !== FS_BRANCHES[(i + 2) % 12]) ||
      m.order.length !== 12 ||
      !step(m.step) ||
      groups.length !== groupList.length ||
      !sameSet(
        groups.flatMap((g) => g.branches),
        FS_BRANCHES,
      )
    ) {
      o.problem(
        file,
        `${where}.months must list the twelve branches from yin as \`order\`, a step of 1 or -1 and \`groups\` that hold each branch once, each with a first star from 1 to 9.`,
      );
      return undefined;
    }
    return {
      palaces,
      flight: r.flight,
      grid: r.grid as string[],
      stars: names,
      annual: { anchor_year: a.anchor_year, anchor_star: a.anchor_star, step: a.step },
      months: { order: m.order as string[], step: m.step, groups },
    };
  });

  const periods = take<FsPeriods>('periods', (id, r, file) => {
    const { first_year, years, count } = r;
    const list = rowsOf<{ number: number; from: number; to: number }>(
      file,
      `\`${id}\`.rows`,
      r.rows,
      FS_PERIOD_COUNT,
      (x) =>
        onlyKeys(x, ['number', 'from', 'to']) &&
        intIn(x.number, 1, 9) &&
        intIn(x.from, 1, 9999) &&
        intIn(x.to, 1, 9999)
          ? { number: x.number, from: x.from, to: x.to }
          : undefined,
    );
    if (
      !list ||
      !intIn(first_year, 1, 9999) ||
      !intIn(years, 1, 100) ||
      count !== FS_PERIOD_COUNT ||
      list.some(
        (x, i) =>
          x.number !== i + 1 || x.from !== first_year + i * years || x.to !== x.from + years - 1,
      )
    ) {
      o.problem(
        file,
        `\`${id}\` must hold nine consecutive periods numbered 1 to 9 of \`years\` years each from \`first_year\`.`,
      );
      return undefined;
    }
    return { first_year, years, count, rows: list };
  });

  const killings = take<FsKillings>('killings', (id, r, file) => {
    const where = `\`${id}\``;
    const branches = rowsOf<FsBranch>(file, `${where}.branches`, r.branches, 12, (b) => {
      const name = i18nName(b.name);
      return onlyKeys(b, ['id', 'name', 'mountain']) &&
        keyOf(b.id) &&
        keyOf(b.mountain) &&
        name !== undefined
        ? { id: b.id, name, mountain: b.mountain }
        : undefined;
    });
    if (!branches || branches.some((b, i) => b.id !== FS_BRANCHES[i])) {
      o.problem(
        file,
        `${where}.branches must be the twelve branches zi, chou, yin, mao, chen, si, wu, wei, shen, yu, xu, hai in that order, each on a mountain.`,
      );
      return undefined;
    }
    const names = rowsOf<FsKilling>(file, `${where}.killings`, r.killings, KILLING_COUNT, (k) => {
      const name = i18nName(k.name);
      return onlyKeys(k, ['id', 'name']) && keyOf(k.id) && name !== undefined
        ? { id: k.id, name }
        : undefined;
    });
    if (!names || new Set(names.map((k) => k.id)).size !== KILLING_COUNT) {
      o.problem(file, `${where}.killings must name three positions with different ids.`);
      return undefined;
    }
    const ids = names.map((k) => k.id);
    const triads = rowsOf<FsTriad>(file, `${where}.triads`, r.triads, 4, (t) => {
      if (
        !onlyKeys(t, ['branches', ...ids]) ||
        !Array.isArray(t.branches) ||
        t.branches.length !== 3 ||
        !t.branches.every((b) => (FS_BRANCHES as readonly unknown[]).includes(b)) ||
        !ids.every((k) => (FS_BRANCHES as readonly unknown[]).includes(t[k]))
      )
        return undefined;
      return {
        branches: t.branches as string[],
        positions: Object.fromEntries(ids.map((k) => [k, t[k] as string])),
      };
    });
    if (
      !triads ||
      !sameSet(
        triads.flatMap((t) => t.branches),
        FS_BRANCHES,
      )
    ) {
      o.problem(
        file,
        `${where}.triads must be four triads of three branches that hold each of the twelve branches once, each with a branch for every killing.`,
      );
      return undefined;
    }
    return { branches, killings: names, triads };
  });

  const { schools, default_school } = schoolsOf(
    f.schools,
    o,
    (id, row, file): Omit<FsSchool, keyof SchoolBase> | undefined => {
      // A school names one table of each kind; a table the pack lacks is a problem, never a guess.
      const ref = (k: 'mansions' | 'mountains' | 'stars' | 'periods' | 'killings') => {
        const have = { mansions, mountains, stars, periods, killings }[k];
        const v = row[k];
        if (typeof v !== 'string') o.problem(file, `\`${id}.${k}\` must name a table of the pack.`);
        else if (!Object.hasOwn(have, v))
          o.problem(file, `\`${id}.${k}\` names \`${v}\`, which the pack does not define.`);
        return typeof v === 'string' ? v : '';
      };
      const school = {
        mansions: ref('mansions'),
        mountains: ref('mountains'),
        stars: ref('stars'),
        periods: ref('periods'),
        killings: ref('killings'),
      };
      const own = <T>(t: Record<string, T>, k: string): T | undefined =>
        Object.hasOwn(t, k) ? t[k] : undefined;
      const ms = own(mountains, school.mountains);
      const st = own(stars, school.stars);
      const kl = own(killings, school.killings);
      if (ms && st) {
        const outer = new Set(st.palaces.filter((p) => p.compass !== 'centre').map((p) => p.id));
        if (ms.mountains.some((m) => !outer.has(m.palace)))
          o.problem(
            file,
            `\`${id}\`: a mountain of \`${school.mountains}\` stands in a palace that \`${school.stars}\` does not define (or in the centre).`,
          );
      }
      if (ms && kl) {
        const ids = new Set(ms.mountains.map((m) => m.id));
        if (kl.branches.some((b) => !ids.has(b.mountain)))
          o.problem(
            file,
            `\`${id}\`: a branch of \`${school.killings}\` stands on a mountain that \`${school.mountains}\` does not define.`,
          );
      }
      const c = isObj(row.conventions) ? row.conventions : {};
      const year_boundary = convention(c, 'year_boundary', FS_YEAR_BOUNDARIES, id, file, o);
      return { ...school, conventions: { ...(year_boundary !== undefined && { year_boundary }) } };
    },
  );
  if (schools.length > 60) o.problem(f.schools?.file ?? first, 'Too many schools.');
  if (f.schools && (schools.length === 0 || default_school === null) && o.problems.length === 0)
    o.problem(f.schools.file, 'The pack defines no school.');
  if (o.problems.length > 0) return { data: null, problems: o.problems, warnings: o.warnings };
  const docs = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : [])));
  return {
    data: {
      kind: 'feng-shui',
      hash: contentHash(docs),
      mansions,
      mountains,
      stars,
      periods,
      killings,
      schools,
      default_school,
    },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a Feng Shui pack's data, for the pack loader. */
export function fengShuiDataIssues(files: Readonly<Record<string, unknown>>): ChartDataIssues {
  const { problems, warnings } = parseFengShuiData(files);
  return { problems, warnings };
}
