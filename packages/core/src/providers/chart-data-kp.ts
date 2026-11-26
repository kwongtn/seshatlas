// KP chart-data packs (SPEC §12.8, §12.17, MM.5c): `signs.yaml`, `nakshatras.yaml`, `proportions.yaml`, `table.yaml` and
// `schools.yaml`. Names and numbers only: the pack holds no meaning of a lord, a cusp or a part of the table. The arithmetic
// (a longitude to its row and to its sub-sub part) is code, `kp-kernel.ts`; the signs with their lords, the nakshatra names, the
// ring of the nine lords with their years and the 249 rows are data (P4). The loader checks the SHAPE of the table (contiguous
// rows from 0 to the circle, none across a sign or a nakshatra, a `whole` that holds its row, every lord in the ring); that the
// rows ARE the division of the proportions is what a test re-derives, because a wrong but valid table cannot be caught here.
// The format is fixed to the circle of 360 degrees, 12 signs and 27 nakshatras, which the code reads and no pack can change.
import {
  type ChartDataIssues,
  contentHash,
  entries,
  filesByName,
  head,
  type I18nName,
  Issues,
  isObj,
  MAX_ITEMS,
  type SchoolBase,
  schoolsOf,
} from './chart-data.js';
import {
  KP_CIRCLE_ARCSEC,
  KP_NAKSHATRA_ARCSEC,
  KP_NAKSHATRA_COUNT,
  KP_SIGN_ARCSEC,
  KP_SIGN_COUNT,
} from './kp-kernel.js';

const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const FILES = ['schools', 'signs', 'nakshatras', 'proportions', 'table'] as const;
/** The files that tell this adapter's pack from another's: `nakshatras` belongs to the Vedic pack too and every pack ships `schools`. */
const MARK_FILES = ['signs', 'proportions', 'table'] as const;
const MAX_ROWS = 1000;
const MAX_LORDS = 20;
const MAX_YEARS = 1000;

interface RowBase {
  id: string;
  name?: I18nName;
  source?: string;
}
export interface KpNamed {
  id: string;
  latin: string;
}
export interface KpSign extends KpNamed {
  /** A lord id of the ring. */
  lord: string;
}
export interface KpSigns extends RowBase {
  /** The twelve signs in order from 0 degrees sidereal. */
  signs: KpSign[];
}
export interface KpNakshatras extends RowBase {
  /** The 27 nakshatras in order from 0 degrees sidereal. */
  nakshatras: KpNamed[];
}
export interface KpLord {
  id: string;
  years: number;
}
export interface KpProportions extends RowBase {
  total_years: number;
  /** The position in the ring of the lord of nakshatra 1. */
  first_star_lord: number;
  lords: KpLord[];
}
export interface KpPart {
  row: number;
  /** Arcseconds from 0 degrees: `from` inclusive, `to` exclusive. */
  from: number;
  to: number;
  /** 1 to 27. */
  nak: number;
  /** A lord id of the ring. */
  sub: string;
  /** The stretch of the whole sub part, on a row that a sign boundary cut. */
  whole: [number, number] | null;
}
export interface KpTable extends RowBase {
  total: number;
  rows: KpPart[];
}
export interface KpSchool extends SchoolBase {
  /** The id of the table of `table.yaml` this school uses. */
  table: string;
}
export interface KpChartData {
  kind: 'kp';
  hash: string;
  signs: KpSigns;
  nakshatras: KpNakshatras;
  proportions: KpProportions;
  tables: Record<string, KpTable>;
  schools: KpSchool[];
  default_school: string | null;
}

const baseName = (f: string) => (f.split('/').pop() ?? f).replace(/\.(ya?ml|json)$/i, '');
/** Whether `files` holds any of the files that mark a KP pack. */
export const hasKpData = (files: Readonly<Record<string, unknown>>) =>
  Object.keys(files).some((f) => (MARK_FILES as readonly string[]).includes(baseName(f)));

const keyOf = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const onlyKeys = (o: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(o).every((k) => allowed.includes(k));
const latinOf = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 60 && /^[A-Za-z][A-Za-z '-]*$/.test(v);

/** `[{ id, latin, ...extra }]` of exactly `n` distinct ids. */
function namedList<T extends KpNamed>(
  v: unknown,
  n: number,
  extra: readonly string[],
  read: (row: Record<string, unknown>) => T | undefined,
): T[] | undefined {
  if (!Array.isArray(v) || v.length !== n) return undefined;
  const out: T[] = [];
  for (const row of v) {
    if (!isObj(row) || !onlyKeys(row, ['id', 'latin', ...extra]) || !keyOf(row.id))
      return undefined;
    if (!latinOf(row.latin)) return undefined;
    const r = read(row);
    if (!r) return undefined;
    out.push(r);
  }
  return new Set(out.map((x) => x.id)).size === n ? out : undefined;
}

/** What is wrong with a row of the table, in one fixed sentence, or null. `prevTo` is where the row before it ended. */
function rowProblem(
  r: unknown,
  index: number,
  prevTo: number,
  ring: ReadonlySet<string> | null,
): string | null {
  if (!isObj(r) || !onlyKeys(r, ['row', 'from', 'to', 'nak', 'sub', 'whole']))
    return 'is not a row `{ row, from, to, nak, sub }` (with `whole` on a row that a sign boundary cut)';
  const { row, from, to, nak, sub, whole } = r;
  if (row !== index + 1) return 'has a `row` number that is not its place in the list (from 1)';
  if (!intIn(from, 0, KP_CIRCLE_ARCSEC) || !intIn(to, 0, KP_CIRCLE_ARCSEC))
    return 'has a `from` or a `to` that is not a whole number of arcseconds in the circle';
  if (from !== prevTo) return 'does not start where the row before it ends (the first starts at 0)';
  if (to <= from) return 'ends at or before its start';
  if (!intIn(nak, 1, KP_NAKSHATRA_COUNT)) return 'has a `nak` outside 1 to 27';
  const star = Math.floor(from / KP_NAKSHATRA_ARCSEC);
  if (nak !== star + 1 || Math.floor((to - 1) / KP_NAKSHATRA_ARCSEC) !== star)
    return 'is not inside the nakshatra that its `nak` names';
  if (Math.floor((to - 1) / KP_SIGN_ARCSEC) !== Math.floor(from / KP_SIGN_ARCSEC))
    return 'crosses the boundary of a sign';
  if (!keyOf(sub) || (ring && !ring.has(sub))) return 'has a `sub` that is not a lord of the ring';
  if (whole !== undefined) {
    if (
      !Array.isArray(whole) ||
      whole.length !== 2 ||
      !intIn(whole[0], 0, KP_CIRCLE_ARCSEC) ||
      !intIn(whole[1], 0, KP_CIRCLE_ARCSEC)
    )
      return 'has a `whole` that is not `[start, end]` in arcseconds';
    if (whole[0] > from || whole[1] < to) return 'has a `whole` that does not hold the row';
    if (
      Math.floor(whole[0] / KP_NAKSHATRA_ARCSEC) !== star ||
      Math.floor((whole[1] - 1) / KP_NAKSHATRA_ARCSEC) !== star
    )
      return 'has a `whole` that leaves its nakshatra';
  }
  return null;
}

/** Read a KP chart-data pack's `data` files (`LoadedMethod.data`). `data` is null when `problems` is not empty. */
export function parseKpData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: KpChartData | null } {
  const o = new Issues();
  const f = filesByName(files, FILES, o);
  const first = Object.keys(files)[0] ?? '';
  if (o.problems.length === 0)
    for (const n of FILES)
      if (!f[n]) o.problem(first, `The pack has no \`${n}.yaml\`; a KP pack needs all five files.`);

  /** The tables of a file (`tables:`), each through `one`. */
  const take = <T extends RowBase>(
    n: (typeof FILES)[number],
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
  /** A file that holds one table, used as it is: `default`, else the only one. */
  const sole = <T>(n: string, t: Record<string, T>, file: string | undefined): T | undefined => {
    const keys = Object.keys(t);
    const k = Object.hasOwn(t, 'default') ? 'default' : keys.length === 1 ? keys[0] : undefined;
    if (k === undefined) {
      if (file) o.problem(file, `\`${n}.yaml\` must define one table (or one named \`default\`).`);
      return undefined;
    }
    return t[k];
  };

  const proportionsT = take<KpProportions>('proportions', (id, r, file) => {
    const { total_years, first_star_lord, lords } = r;
    const ring: KpLord[] = [];
    const ringOk =
      Array.isArray(lords) &&
      lords.length >= 1 &&
      lords.length <= MAX_LORDS &&
      lords.every((l) => {
        if (
          !isObj(l) ||
          !onlyKeys(l, ['id', 'years']) ||
          !keyOf(l.id) ||
          !intIn(l.years, 1, MAX_YEARS)
        )
          return false;
        ring.push({ id: l.id, years: l.years });
        return true;
      }) &&
      new Set(ring.map((l) => l.id)).size === ring.length;
    if (!ringOk) {
      o.problem(
        file,
        `\`${id}.lords\` must be 1 to ${MAX_LORDS} different lords \`{ id, years }\` with a whole number of years from 1 to ${MAX_YEARS}.`,
      );
      return undefined;
    }
    if (
      !intIn(total_years, 1, MAX_YEARS * MAX_LORDS) ||
      ring.reduce((s, l) => s + l.years, 0) !== total_years
    ) {
      o.problem(file, `\`${id}\`: the years of the lords must total \`total_years\`.`);
      return undefined;
    }
    if (!intIn(first_star_lord, 0, ring.length - 1)) {
      o.problem(
        file,
        `\`${id}.first_star_lord\` must be a position in the ring (0 to ${ring.length - 1}).`,
      );
      return undefined;
    }
    return { total_years, first_star_lord, lords: ring };
  });
  const proportions = sole('proportions', proportionsT, f.proportions?.file);
  const ringIds = proportions ? new Set(proportions.lords.map((l) => l.id)) : null;

  const signsT = take<KpSigns>('signs', (id, r, file) => {
    const signs = namedList<KpSign>(r.signs, KP_SIGN_COUNT, ['lord'], (row) =>
      keyOf(row.lord)
        ? { id: row.id as string, latin: row.latin as string, lord: row.lord }
        : undefined,
    );
    if (!signs) {
      o.problem(
        file,
        `\`${id}.signs\` must list ${KP_SIGN_COUNT} different signs \`{ id, latin, lord }\` in order from 0 degrees.`,
      );
      return undefined;
    }
    if (ringIds && signs.some((s) => !ringIds.has(s.lord)))
      o.problem(file, `\`${id}.signs\`: the lord of a sign must be a lord of the ring.`);
    return { signs };
  });
  const nakT = take<KpNakshatras>('nakshatras', (id, r, file) => {
    // The code reads 27 nakshatras of 13 degrees 20 minutes and no other division.
    const nakshatras = namedList<KpNamed>(r.nakshatras, KP_NAKSHATRA_COUNT, [], (row) => ({
      id: row.id as string,
      latin: row.latin as string,
    }));
    if (r.count !== KP_NAKSHATRA_COUNT || !nakshatras) {
      o.problem(
        file,
        `\`${id}\`: \`count\` must be ${KP_NAKSHATRA_COUNT} and \`nakshatras\` must list ${KP_NAKSHATRA_COUNT} different nakshatras \`{ id, latin }\` in order from 0 degrees.`,
      );
      return undefined;
    }
    return { nakshatras };
  });

  const tables = take<KpTable>('table', (id, r, file) => {
    if (r.unit !== 'arcsecond' || r.total !== KP_CIRCLE_ARCSEC) {
      o.problem(
        file,
        `\`${id}\`: \`unit\` must be \`arcsecond\` and \`total\` ${KP_CIRCLE_ARCSEC} (the circle; the code reads no other division).`,
      );
      return undefined;
    }
    const list = r.rows;
    if (!Array.isArray(list) || list.length < 1 || list.length > MAX_ROWS) {
      o.problem(file, `\`${id}.rows\` must be a list of 1 to ${MAX_ROWS} rows.`);
      return undefined;
    }
    let at = 0;
    for (const [i, row] of list.entries()) {
      const why = rowProblem(row, i, at, ringIds);
      if (why !== null) {
        o.problem(file, `\`${id}.rows\`: row ${i + 1} ${why}.`);
        return undefined;
      }
      at = (row as KpPart).to;
    }
    if (at !== KP_CIRCLE_ARCSEC) {
      o.problem(file, `\`${id}.rows\` must end at ${KP_CIRCLE_ARCSEC} arcseconds.`);
      return undefined;
    }
    const rows: KpPart[] = list.map((x) => ({
      row: x.row,
      from: x.from,
      to: x.to,
      nak: x.nak,
      sub: x.sub,
      whole: x.whole === undefined ? null : [x.whole[0], x.whole[1]],
    }));
    return { total: KP_CIRCLE_ARCSEC, rows };
  });

  const { schools, default_school } = schoolsOf(
    f.schools,
    o,
    (id, row, file): Omit<KpSchool, keyof SchoolBase> | undefined => {
      // A school names the table it uses; one the pack lacks is a problem, never a guess.
      const v = row.table;
      if (typeof v !== 'string') o.problem(file, `\`${id}.table\` must name a table of the pack.`);
      else if (!Object.hasOwn(tables, v))
        o.problem(file, `\`${id}.table\` names \`${v}\`, which \`table.yaml\` does not define.`);
      return { table: typeof v === 'string' ? v : '' };
    },
  );
  if (schools.length > MAX_ITEMS) o.problem(f.schools?.file ?? first, 'Too many schools.');
  if (f.schools && (schools.length === 0 || default_school === null) && o.problems.length === 0)
    o.problem(f.schools.file, 'The pack defines no school.');
  const signs = sole('signs', signsT, f.signs?.file);
  const nakshatras = sole('nakshatras', nakT, f.nakshatras?.file);
  if (o.problems.length > 0 || !signs || !nakshatras || !proportions)
    return { data: null, problems: o.problems, warnings: o.warnings };
  const docs = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : [])));
  return {
    data: {
      kind: 'kp',
      hash: contentHash(docs),
      signs,
      nakshatras,
      proportions,
      tables,
      schools,
      default_school,
    },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a KP pack's data, for the pack loader. */
export function kpDataIssues(files: Readonly<Record<string, unknown>>): ChartDataIssues {
  const { problems, warnings } = parseKpData(files);
  return { problems, warnings };
}
