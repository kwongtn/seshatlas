// Mesoamerican chart-data packs (SPEC §12.8, §12.9, MM.3a): `day-signs.yaml`, `haab-months.yaml`, `lords.yaml` and
// `schools.yaml` (which also holds the `correlations`, `aztec_alignments` and `year_bearers` rows). Names and
// conventions only: the cycle rules are code (`mesoamerican-calendar.ts`). Same hostile-input rules as ziwei and
// bazi. Unlike them a pack here is not partial: there is no library to keep, so every table and a school are needed.
import {
  type ChartDataIssues,
  contentHash,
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

/** A correlation constant must keep the day count positive and the baktun below 20 for every supported date. */
export const CORRELATION_MIN = 300_000;
export const CORRELATION_MAX = 1_000_000;
const ANCHOR_JDN_MIN = 1_000_000;
const ANCHOR_JDN_MAX = 5_000_000;
const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const FILES = ['day-signs', 'haab-months', 'lords', 'schools'] as const;
type FileName = (typeof FILES)[number];

interface RowBase {
  id: string;
  name?: I18nName;
  source?: string;
}
export interface DaySign {
  key: string;
  name: I18nName;
  /** The K'iche' name (the living count), shown only when the display option asks. */
  kiche?: I18nName;
  /** Other spellings that find this sign. */
  aka: string[];
  glyph?: string;
}
export interface DaySignTable extends RowBase {
  /** The twenty Maya signs, Imix first. */
  maya: DaySign[];
  /** The twenty Nahuatl signs, Cipactli first. */
  nahuatl: DaySign[];
}
export interface HaabMonth {
  key: string;
  name: I18nName;
  aka: string[];
  days: number;
}
export interface HaabTable extends RowBase {
  /** Eighteen periods of 20 days, then the 5-day Wayeb. */
  months: HaabMonth[];
}
export interface Lord {
  key: string;
  name: I18nName;
}
export interface LordTable extends RowBase {
  /** G1 to G9. */
  lords: Lord[];
}
export interface CorrelationRow extends RowBase {
  jdn: number;
}
export interface AztecRow extends RowBase {
  /** The day number, number and sign (a key or `aka` of the Nahuatl list) the row pins. */
  anchor?: { jdn: number; number: number; sign: string };
  follow?: 'tzolkin';
}
export interface BearerRow extends RowBase {
  /** The Haab position (0, 1 or 2) whose Tzolk'in day is the year bearer. */
  offset: number;
}
export interface MesoamericanSchool extends SchoolBase {
  day_signs: string;
  haab_months: string;
  lords: string;
  correlation: string;
  aztec_alignment: string;
  year_bearer: string;
}
export interface MesoamericanChartData {
  kind: 'mesoamerican';
  hash: string;
  day_signs: Record<string, DaySignTable>;
  haab_months: Record<string, HaabTable>;
  lords: Record<string, LordTable>;
  correlations: Record<string, CorrelationRow>;
  aztec_alignments: Record<string, AztecRow>;
  year_bearers: Record<string, BearerRow>;
  schools: MesoamericanSchool[];
  default_school: string | null;
}

/** Whether `files` holds any of the table files of this adapter (`schools` alone is shared with other adapters). */
export const hasMesoamericanData = (files: Readonly<Record<string, unknown>>) =>
  Object.keys(files).some((f) =>
    ['day-signs', 'haab-months', 'lords'].includes(
      (f.split('/').pop() ?? f).replace(/\.(ya?ml|json)$/i, ''),
    ),
  );

/** The index of a sign by key or `aka`, or -1. */
export const signIndex = (list: readonly DaySign[], k: string) =>
  list.findIndex((s) => s.key === k || s.aka.includes(k));

/** A short name or a locale table of short names; every text is one plain line (it is written into Markdown tables). */
const label = (v: unknown): I18nName | undefined => {
  const n = i18nName(v);
  const texts = typeof n === 'string' ? [n] : Object.values(n ?? {});
  return n !== undefined && texts.every((t) => plain(t, 40)) ? n : undefined;
};
const keyOf = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const int = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** Reads `list` as exactly `size` objects with the allowed keys; `one` parses each, a false return is a problem. */
function list<T>(
  v: unknown,
  size: number,
  what: string,
  file: string,
  o: Issues,
  allowed: readonly string[],
  one: (r: Record<string, unknown>) => T | undefined,
): T[] | undefined {
  if (!Array.isArray(v) || v.length !== size) {
    o.problem(file, `\`${what}\` must be a list of exactly ${size} entries.`);
    return undefined;
  }
  const out: T[] = [];
  for (const r of v) {
    const x = isObj(r) && Object.keys(r).every((k) => allowed.includes(k)) ? one(r) : undefined;
    if (x === undefined) {
      o.problem(
        file,
        `\`${what}\` has an entry that is not valid (allowed keys: ${allowed.join(', ')}).`,
      );
      return undefined;
    }
    out.push(x);
  }
  return out;
}
const akaOf = (v: unknown): string[] | undefined =>
  v === undefined
    ? []
    : Array.isArray(v) && v.length <= 5 && v.every(keyOf)
      ? (v as string[])
      : undefined;
/** Keys and spellings of one list are all different (a lookup must find one entry). */
const distinct = (xs: readonly { key: string; aka: string[] }[]) =>
  new Set(xs.flatMap((x) => [x.key, ...x.aka])).size ===
  xs.flatMap((x) => [x.key, ...x.aka]).length;

function signs(v: unknown, what: string, file: string, o: Issues): DaySign[] | undefined {
  const out = list<DaySign>(v, 20, what, file, o, ['key', 'name', 'kiche', 'aka', 'glyph'], (r) => {
    const name = label(r.name);
    const aka = akaOf(r.aka);
    const kiche = r.kiche === undefined ? undefined : label(r.kiche);
    if (!keyOf(r.key) || !name || !aka) return undefined;
    if (r.kiche !== undefined && !kiche) return undefined;
    if (r.glyph !== undefined && !keyOf(r.glyph)) return undefined;
    return {
      key: r.key,
      name,
      aka,
      ...(kiche !== undefined && { kiche }),
      ...(typeof r.glyph === 'string' && { glyph: r.glyph }),
    };
  });
  if (out && !distinct(out)) {
    o.problem(file, `\`${what}\` repeats a key or a spelling.`);
    return undefined;
  }
  return out;
}

/** Read a Mesoamerican chart-data pack's `data` files (`LoadedMethod.data`). `data` is null when `problems` is not empty. */
export function parseMesoamericanData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: MesoamericanChartData | null } {
  const o = new Issues();
  const f = filesByName(files, FILES, o);
  const first = Object.keys(files)[0] ?? '';
  if (o.problems.length === 0)
    for (const n of FILES)
      if (!f[n])
        o.problem(
          first,
          `The pack has no \`${n}.yaml\`; a Mesoamerican pack needs all four files.`,
        );
  const fileOf = (n: FileName) => f[n];
  const take = <T extends RowBase>(
    n: FileName,
    key: string,
    one: (
      id: string,
      r: Record<string, unknown>,
      file: string,
    ) => Omit<T, keyof RowBase> | undefined,
  ): Record<string, T> => {
    const x = fileOf(n);
    if (!x) return {};
    const res = entries(x.doc, key, x.file, o, (id, r) => {
      const h = head(id, r, x.file, o);
      const rest = one(id, r, x.file);
      return rest === undefined ? undefined : ({ id, ...h, ...rest } as T);
    });
    if (Object.keys(res).length === 0) o.problem(x.file, `\`${key}\` defines nothing.`);
    return res;
  };

  const day_signs = take<DaySignTable>('day-signs', 'tables', (id, r, file) => {
    const maya = signs(r.maya, `${id}.maya`, file, o);
    const nahuatl = signs(r.nahuatl, `${id}.nahuatl`, file, o);
    return maya && nahuatl ? { maya, nahuatl } : undefined;
  });
  const haab_months = take<HaabTable>('haab-months', 'tables', (id, r, file) => {
    const months = list<HaabMonth>(
      r.months,
      19,
      `${id}.months`,
      file,
      o,
      ['key', 'name', 'aka', 'days'],
      (m) => {
        const name = label(m.name);
        const aka = akaOf(m.aka);
        return keyOf(m.key) && name && aka && int(m.days, 1, 20)
          ? { key: m.key, name, aka, days: m.days }
          : undefined;
      },
    );
    if (!months) return undefined;
    // The cycle rule is code: 18 periods of 20 days and the 5-day Wayeb, 365 in all.
    if (months.some((m, i) => m.days !== (i < 18 ? 20 : 5)) || !distinct(months)) {
      o.problem(
        file,
        `\`${id}.months\` must be eighteen periods of 20 days and a last of 5 days, with different keys.`,
      );
      return undefined;
    }
    return { months };
  });
  const lords = take<LordTable>('lords', 'tables', (id, r, file) => {
    const ls = list<Lord>(r.lords, 9, `${id}.lords`, file, o, ['key', 'name'], (l) => {
      const name = label(l.name);
      return keyOf(l.key) && name ? { key: l.key, name } : undefined;
    });
    if (ls && new Set(ls.map((l) => l.key)).size !== 9) {
      o.problem(file, `\`${id}.lords\` repeats a key.`);
      return undefined;
    }
    return ls && { lords: ls };
  });

  const s = fileOf('schools');
  const correlations = take<CorrelationRow>('schools', 'correlations', (id, r, file) => {
    if (int(r.jdn, CORRELATION_MIN, CORRELATION_MAX)) return { jdn: r.jdn };
    o.problem(
      file,
      `\`${id}.jdn\` must be a whole number from ${CORRELATION_MIN} to ${CORRELATION_MAX}.`,
    );
    return undefined;
  });
  if (
    new Set(Object.values(correlations).map((c) => c.jdn)).size !== Object.keys(correlations).length
  )
    o.problem(s?.file ?? first, 'Two correlation rows have the same `jdn`.');
  const aztec_alignments = take<AztecRow>('schools', 'aztec_alignments', (id, r, file) => {
    const a = r.anchor;
    const anchored =
      isObj(a) &&
      int(a.jdn, ANCHOR_JDN_MIN, ANCHOR_JDN_MAX) &&
      int(a.number, 1, 13) &&
      keyOf(a.sign);
    if (r.follow === 'tzolkin' && a === undefined) return { follow: 'tzolkin' as const };
    if (a !== undefined && r.follow === undefined && anchored)
      return {
        anchor: { jdn: a.jdn as number, number: a.number as number, sign: a.sign as string },
      };
    o.problem(
      file,
      `\`${id}\` needs either \`follow: tzolkin\` or an \`anchor\` of \`jdn\`, \`number\` (1 to 13) and \`sign\`.`,
    );
    return undefined;
  });
  for (const row of Object.values(aztec_alignments))
    if (row.anchor)
      for (const t of Object.values(day_signs))
        if (signIndex(t.nahuatl, row.anchor.sign) < 0)
          o.problem(
            s?.file ?? first,
            `\`${row.id}\` anchors on \`${row.anchor.sign}\`, which \`${t.id}.nahuatl\` lacks.`,
          );
  const year_bearers = take<BearerRow>('schools', 'year_bearers', (id, r, file) => {
    if (int(r.offset, 0, 2)) return { offset: r.offset };
    o.problem(file, `\`${id}.offset\` must be 0, 1 or 2.`);
    return undefined;
  });

  const { schools, default_school } = schoolsOf(
    s,
    o,
    (id, row, file): Omit<MesoamericanSchool, keyof SchoolBase> | undefined => {
      // A school names all six references it needs; one the pack lacks is a problem, never a guess.
      const ref = (k: string, have: Record<string, unknown>) => {
        const v = row[k];
        if (typeof v !== 'string')
          o.problem(file, `\`${id}.${k}\` must name a table or row of the pack.`);
        else if (!Object.hasOwn(have, v))
          o.problem(file, `\`${id}.${k}\` names \`${v}\`, which the pack does not define.`);
        return typeof v === 'string' ? v : '';
      };
      return {
        day_signs: ref('day_signs', day_signs),
        haab_months: ref('haab_months', haab_months),
        lords: ref('lords', lords),
        correlation: ref('correlation', correlations),
        aztec_alignment: ref('aztec_alignment', aztec_alignments),
        year_bearer: ref('year_bearer', year_bearers),
      };
    },
  );
  if (schools.length > MAX_ITEMS) o.problem(s?.file ?? first, 'Too many schools.');
  if (s && (schools.length === 0 || default_school === null) && o.problems.length === 0)
    o.problem(s.file, 'The pack defines no school.');
  if (o.problems.length > 0) return { data: null, problems: o.problems, warnings: o.warnings };
  const docs = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : [])));
  return {
    data: {
      kind: 'mesoamerican',
      hash: contentHash(docs),
      day_signs,
      haab_months,
      lords,
      correlations,
      aztec_alignments,
      year_bearers,
      schools,
      default_school,
    },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a Mesoamerican pack's data, for the pack loader. */
export function mesoamericanDataIssues(files: Readonly<Record<string, unknown>>): ChartDataIssues {
  const { problems, warnings } = parseMesoamericanData(files);
  return { problems, warnings };
}
