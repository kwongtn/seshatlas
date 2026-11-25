// Hebrew chart-data packs (SPEC §12.8, §12.10, MM.3b): `months.yaml`, `omer.yaml`, `angels.yaml` and `schools.yaml`.
// Names and conventions only: the calendar rules (month lengths, leap years, the postponements) are code
// (`hebrew-calendar.ts`). Same hostile-input rules as ziwei, bazi and the Mesoamerican packs; a pack here is not partial
// (no library to keep), so all four files and a school are needed.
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
  MAX_ITEMS,
  plain,
  type SchoolBase,
  schoolsOf,
} from './chart-data.js';
import { COMMON_MONTHS, LEAP_MONTHS, MONTH_KEYS, OMER_FIRST } from './hebrew-calendar.js';

const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const FILES = ['months', 'omer', 'angels', 'schools'] as const;
type FileName = (typeof FILES)[number];
/** Hebrew letters only (U+05D0 to U+05EA): no points, no punctuation, no Latin. */
const LETTERS = /^[א-ת]+$/u;
/** One plain line: a space is allowed (`Adar I`), a break, a control character, `|`, a backtick, `<` and `>` are not. */
const LINE = /^[^\p{C}\p{Zl}\p{Zp}|`<>]+$/u;
export const ANGEL_COUNT = 72;
export const SEFIRAH_COUNT = 7;

interface RowBase {
  id: string;
  name?: I18nName;
  source?: string;
}
export interface MonthTable extends RowBase {
  /** The display name of each of the 14 month keys. */
  names: Record<string, I18nName>;
}
export interface Sefirah {
  key: string;
  name: I18nName;
}
export interface OmerTable extends RowBase {
  /** The seven sefirot, in the order of the weeks (rows) and of the days of a week (columns). */
  sefirot: Sefirah[];
  /** 7 rows (the outer sefirah) of 7 pairing keys `<inner>-she-be-<outer>` (the inner sefirah is the column). */
  weeks: string[][];
}
export interface Angel {
  /** 1 to 72: the identity (three roots occur twice, so no key is made from a Hebrew name). */
  n: number;
  /** The pack key of the row. */
  key: string;
  /** Three Hebrew letters (final forms read as medial). */
  root: string;
  /** The ending: `יה` or `אל` in the built-in pack. */
  suffix: string;
  /** The Latin spelling of Agrippa's table. */
  latin: string;
}
export interface AngelTable extends RowBase {
  /** 72 rows, row n at position n. */
  angels: Angel[];
}
export interface HebrewConventions {
  day_begins?: 'midnight' | 'sunset';
  angel_dating?: 'none' | 'quinaries';
}
export interface HebrewSchool extends SchoolBase {
  months: string;
  omer: string;
  angels: string;
  conventions: HebrewConventions;
}
export interface HebrewChartData {
  kind: 'hebrew';
  hash: string;
  months: Record<string, MonthTable>;
  omer: Record<string, OmerTable>;
  angels: Record<string, AngelTable>;
  schools: HebrewSchool[];
  default_school: string | null;
}

/** Whether `files` holds any of the table files of this adapter (`schools` alone is shared with other adapters). */
export const hasHebrewData = (files: Readonly<Record<string, unknown>>) =>
  Object.keys(files).some((f) =>
    ['months', 'omer', 'angels'].includes(
      (f.split('/').pop() ?? f).replace(/\.(ya?ml|json)$/i, ''),
    ),
  );

/** A short name or a locale table of short names; each text is one plain line of at most 40 characters. */
const label = (v: unknown): I18nName | undefined => {
  const n = i18nName(v);
  const texts = typeof n === 'string' ? [n] : Object.values(n ?? {});
  return n !== undefined && texts.every((t) => t.length <= 40 && t.trim() !== '' && LINE.test(t))
    ? n
    : undefined;
};
const keyOf = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);

/** `{ name }` rows keyed by id, as `months` and `sefirot` are: the keys must be ids and the rows hold only `name`. */
function named(
  v: unknown,
  what: string,
  file: string,
  o: Issues,
): { key: string; name: I18nName }[] | undefined {
  if (!isObj(v)) {
    o.problem(file, `\`${what}\` must be a mapping of keys to \`{ name }\`.`);
    return undefined;
  }
  const keys = Object.keys(v);
  if (keys.length > MAX_ITEMS) {
    o.problem(file, `\`${what}\` has more than ${MAX_ITEMS} entries.`);
    return undefined;
  }
  const out: { key: string; name: I18nName }[] = [];
  for (const k of keys) {
    const r = v[k];
    const name = isObj(r) && Object.keys(r).every((x) => x === 'name') ? label(r.name) : undefined;
    if (!keyOf(k) || !name) {
      o.problem(file, `\`${what}\` has an entry that is not valid: a key and a plain \`name\`.`);
      return undefined;
    }
    out.push({ key: k, name });
  }
  return out;
}

/** Read a Hebrew chart-data pack's `data` files (`LoadedMethod.data`). `data` is null when `problems` is not empty. */
export function parseHebrewData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: HebrewChartData | null } {
  const o = new Issues();
  const f = filesByName(files, FILES, o);
  const first = Object.keys(files)[0] ?? '';
  if (o.problems.length === 0)
    for (const n of FILES)
      if (!f[n])
        o.problem(first, `The pack has no \`${n}.yaml\`; a Hebrew pack needs all four files.`);
  const take = <T extends RowBase>(
    n: FileName,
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
  const sameList = (a: readonly string[], b: unknown) =>
    Array.isArray(b) && b.length === a.length && a.every((k, i) => b[i] === k);

  const months = take<MonthTable>('months', (id, r, file) => {
    const rows = named(r.months, `${id}.months`, file, o);
    if (!rows) return undefined;
    const keys = rows.map((m) => m.key);
    if (keys.length !== MONTH_KEYS.length || !MONTH_KEYS.every((k) => keys.includes(k))) {
      o.problem(file, `\`${id}.months\` must name exactly the 14 month keys of the calendar.`);
      return undefined;
    }
    // The order of the months of a year is the calendar's rule (code): the pack states it, and it must agree.
    const order = isObj(r.order) ? r.order : {};
    if (!sameList(COMMON_MONTHS, order.common) || !sameList(LEAP_MONTHS, order.leap)) {
      o.problem(
        file,
        `\`${id}.order\` must list the months of a \`common\` and of a \`leap\` year as the calendar has them.`,
      );
      return undefined;
    }
    return { names: Object.fromEntries(rows.map((m) => [m.key, m.name])) };
  });

  const omer = take<OmerTable>('omer', (id, r, file) => {
    const a = r.first;
    if (!isObj(a) || a.month !== OMER_FIRST.month || a.day !== OMER_FIRST.day) {
      o.problem(
        file,
        `\`${id}.first\` must be 16 Nisan (\`month: nisan\`, \`day: 16\`): the count is the rabbinic reading.`,
      );
      return undefined;
    }
    const sefirot = named(r.sefirot, `${id}.sefirot`, file, o);
    if (!sefirot) return undefined;
    if (
      sefirot.length !== SEFIRAH_COUNT ||
      new Set(sefirot.map((s) => s.key)).size !== SEFIRAH_COUNT
    ) {
      o.problem(file, `\`${id}.sefirot\` must name exactly ${SEFIRAH_COUNT} different sefirot.`);
      return undefined;
    }
    const w = r.weeks;
    if (
      !Array.isArray(w) ||
      w.length !== SEFIRAH_COUNT ||
      !w.every((row) => Array.isArray(row) && row.length === SEFIRAH_COUNT)
    ) {
      o.problem(
        file,
        `\`${id}.weeks\` must be ${SEFIRAH_COUNT} rows of ${SEFIRAH_COUNT} pairings.`,
      );
      return undefined;
    }
    // Row = the outer sefirah (the week), column = the inner one (the day of the week): the cell names them both.
    const weeks = w as unknown[][];
    const ok = weeks.every((row, wi) =>
      row.every(
        (cell, di) => cell === `${sefirot[di]?.key}-she-be-${sefirot[wi]?.key}` && keyOf(cell),
      ),
    );
    if (!ok) {
      o.problem(
        file,
        `\`${id}.weeks\` must hold \`<inner>-she-be-<outer>\` in each cell: the row is the week, the column the day of the week.`,
      );
      return undefined;
    }
    return { sefirot, weeks: weeks as string[][] };
  });

  const angels = take<AngelTable>('angels', (id, r, file) => {
    const list = r.angels;
    if (!Array.isArray(list) || list.length !== ANGEL_COUNT) {
      o.problem(file, `\`${id}.angels\` must be a list of exactly ${ANGEL_COUNT} rows.`);
      return undefined;
    }
    const out: Angel[] = [];
    for (const [i, row] of list.entries()) {
      const allowed = ['n', 'key', 'root', 'suffix', 'agrippa'];
      const latin = isObj(row) ? row.agrippa : undefined;
      const ok =
        isObj(row) &&
        Object.keys(row).every((k) => allowed.includes(k)) &&
        row.n === i + 1 &&
        typeof row.root === 'string' &&
        row.root.length === 3 &&
        LETTERS.test(row.root) &&
        typeof row.suffix === 'string' &&
        row.suffix.length >= 1 &&
        row.suffix.length <= 3 &&
        LETTERS.test(row.suffix) &&
        plain(latin, 40);
      const key = ok ? (row.key ?? (latin as string).toLowerCase()) : undefined;
      if (!ok || !keyOf(key)) {
        o.problem(
          file,
          `\`${id}.angels\` row ${i + 1} is not valid: \`n\` equal to its position, a \`root\` of three Hebrew letters, a \`suffix\` of Hebrew letters, a plain \`agrippa\` spelling (and a \`key\`, if the spelling is not one).`,
        );
        return undefined;
      }
      out.push({
        n: i + 1,
        key,
        root: row.root as string,
        suffix: row.suffix as string,
        latin: latin as string,
      });
    }
    if (new Set(out.map((a) => a.key)).size !== ANGEL_COUNT) {
      o.problem(file, `\`${id}.angels\` repeats a key; give the rows their own \`key\`.`);
      return undefined;
    }
    return { angels: out };
  });

  const { schools, default_school } = schoolsOf(
    f.schools,
    o,
    (id, row, file): Omit<HebrewSchool, keyof SchoolBase> | undefined => {
      // A school names the three tables it needs; one the pack lacks is a problem, never a guess.
      const ref = (k: string, have: Record<string, unknown>) => {
        const v = row[k];
        if (typeof v !== 'string') o.problem(file, `\`${id}.${k}\` must name a table of the pack.`);
        else if (!Object.hasOwn(have, v))
          o.problem(file, `\`${id}.${k}\` names \`${v}\`, which the pack does not define.`);
        return typeof v === 'string' ? v : '';
      };
      const cv = isObj(row.conventions) ? row.conventions : {};
      if (row.conventions !== undefined && !isObj(row.conventions))
        o.problem(file, `\`${id}.conventions\` must be a mapping.`);
      const known = ['day_begins', 'angel_dating'];
      if (Object.keys(cv).some((k) => !known.includes(k)))
        o.problem(
          file,
          `\`${id}.conventions\` has a key the format does not know (allowed: ${known.join(', ')}).`,
        );
      const conventions: HebrewConventions = {};
      const day = convention(cv, 'day_begins', ['midnight', 'sunset'], id, file, o);
      if (day !== undefined) conventions.day_begins = day;
      const dating = convention(cv, 'angel_dating', ['none', 'quinaries'], id, file, o);
      if (dating !== undefined) conventions.angel_dating = dating;
      return {
        months: ref('months', months),
        omer: ref('omer', omer),
        angels: ref('angels', angels),
        conventions,
      };
    },
  );
  if (schools.length > MAX_ITEMS) o.problem(f.schools?.file ?? first, 'Too many schools.');
  if (f.schools && (schools.length === 0 || default_school === null) && o.problems.length === 0)
    o.problem(f.schools.file, 'The pack defines no school.');
  if (o.problems.length > 0) return { data: null, problems: o.problems, warnings: o.warnings };
  const docs = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : [])));
  return {
    data: {
      kind: 'hebrew',
      hash: contentHash(docs),
      months,
      omer,
      angels,
      schools,
      default_school,
    },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a Hebrew pack's data, for the pack loader. */
export function hebrewDataIssues(files: Readonly<Record<string, unknown>>): ChartDataIssues {
  const { problems, warnings } = parseHebrewData(files);
  return { problems, warnings };
}
