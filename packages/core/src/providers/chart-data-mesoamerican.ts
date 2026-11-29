// Mesoamerican chart-data packs (SPEC §12.8, §12.9, MM.3a): `day-signs.yaml`, `haab-months.yaml`, `lords.yaml` and
// `schools.yaml` (which also holds the `correlations`, `aztec_alignments` and `year_bearers` rows). Names and
// conventions only: the cycle rules are code (`mesoamerican-calendar.ts`). Same hostile-input rules as ziwei and
// bazi. Unlike them a pack here is not partial: there is no library to keep, so every table and a school are needed.
// The one optional file is `dreamspell.yaml` (SPEC 12.8, round R-3a4): the seals, the tones and the rules of the Dreamspell count's
// four related kins; absent means no `dreamspell` property here. The file is part of `hash` when it is there (ADR-0133), so `hash`
// identifies all the data and a pack without it keeps the hash it always had.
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
import type {
  AnalogRule,
  AntipodeRule,
  DreamspellRules,
  GuideRule,
  OccultRule,
} from './mesoamerican-dreamspell.js';

/** A correlation constant must keep the day count positive and the baktun below 20 for every supported date. */
export const CORRELATION_MIN = 300_000;
export const CORRELATION_MAX = 1_000_000;
const ANCHOR_JDN_MIN = 1_000_000;
const ANCHOR_JDN_MAX = 5_000_000;
const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const FILES = ['day-signs', 'haab-months', 'lords', 'schools'] as const;
type FileName = (typeof FILES)[number];
/** The file a pack may have besides the four (R-3a4). */
export const DREAMSPELL_FILE = 'dreamspell';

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
/** A seal or a tone: its pack key and its name (names only; the number is the place in the list). */
export interface DreamspellEntry {
  key: string;
  name: I18nName;
}
/** The one list of the twenty seals, or of the thirteen tones, in the order of their numbers. */
export interface DreamspellList {
  name?: I18nName;
  source?: string;
  list: DreamspellEntry[];
}
/** The Guide table; `draft` marks it as resting on one implementation and two point checks. */
export type DreamspellGuideRow = RowBase & GuideRule & { draft: boolean };
export type DreamspellAnalogRow = RowBase & AnalogRule;
export type DreamspellAntipodeRow = RowBase & AntipodeRule;
export type DreamspellOccultRow = RowBase & OccultRule;
/** The five positions of the cross (the traditional names; a row that no Dreamspell row names shows plain words, which are not pack data). */
export const DREAMSPELL_POSITIONS = ['destiny', 'guide', 'analog', 'antipode', 'occult'] as const;
export type DreamspellPosition = (typeof DREAMSPELL_POSITIONS)[number];
export type DreamspellPositionNamesRow = RowBase & Record<DreamspellPosition, I18nName>;
/** The row that a school names: one rule row of each kind, and optionally the names of the positions. */
export interface DreamspellRow extends RowBase {
  guide: string;
  analog: string;
  antipode: string;
  occult: string;
  names?: string;
}
export interface DreamspellData {
  /** The hash of this file alone (the file is also in `MesoamericanChartData.hash`). */
  hash: string;
  seals: DreamspellList;
  tones: DreamspellList;
  guides: Record<string, DreamspellGuideRow>;
  analogs: Record<string, DreamspellAnalogRow>;
  antipodes: Record<string, DreamspellAntipodeRow>;
  occults: Record<string, DreamspellOccultRow>;
  position_names: Record<string, DreamspellPositionNamesRow>;
  rows: Record<string, DreamspellRow>;
}
export interface MesoamericanSchool extends SchoolBase {
  day_signs: string;
  haab_months: string;
  lords: string;
  correlation: string;
  aztec_alignment: string;
  year_bearer: string;
  /** The Dreamspell row this school names (R-3a4); absent for a school that names none (`not_in_pack` in the payload). */
  dreamspell?: string;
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
  /** The optional `dreamspell.yaml`; absent when the pack has none. */
  dreamspell?: DreamspellData;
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

/** A seal, tone or position name: `label`, but a single space between words is allowed ("Red Dragon"); still one plain line. */
const DS_NAME = /^[^\p{C}\p{Z}|`<>]+( [^\p{C}\p{Z}|`<>]+)*$/u;
const dsLabel = (v: unknown): I18nName | undefined => {
  const n = i18nName(v);
  const texts = typeof n === 'string' ? [n] : Object.values(n ?? {});
  return n !== undefined && texts.every((t) => t.length <= 40 && DS_NAME.test(t)) ? n : undefined;
};

/**
 * Read `dreamspell.yaml` (SPEC 12.8, R-3a4). The loader refuses a seal list that is not twenty long, a tone list that is not thirteen long and
 * a Guide table that lacks one of the thirteen tones; every seal and tone key is different; a row names only tables and rules the file defines.
 */
function parseDreamspell(
  { file, doc }: { file: string; doc: Record<string, unknown> },
  o: Issues,
): DreamspellData | undefined {
  const listOf = (key: 'seals' | 'tones', size: number): DreamspellList | undefined => {
    const v = doc[key];
    if (!isObj(v)) {
      o.problem(file, `\`${key}\` must be a mapping with a \`list\` of exactly ${size} entries.`);
      return undefined;
    }
    const h = head(key, v, file, o);
    const l = list<DreamspellEntry>(v.list, size, `${key}.list`, file, o, ['key', 'name'], (r) => {
      const name = dsLabel(r.name);
      return keyOf(r.key) && name ? { key: r.key, name } : undefined;
    });
    if (l && new Set(l.map((e) => e.key)).size !== l.length) {
      o.problem(file, `\`${key}.list\` repeats a key.`);
      return undefined;
    }
    return l && { ...h, list: l };
  };
  const section = <R extends object>(
    key: string,
    one: (id: string, r: Record<string, unknown>) => R | undefined,
  ): Record<string, RowBase & R> =>
    entries(doc, key, file, o, (id, r) => {
      const h = head(id, r, file, o);
      const rest = one(id, r);
      return rest === undefined ? undefined : { id, ...h, ...rest };
    });
  const bad = (id: string, what: string): undefined => {
    o.problem(file, `\`${id}\` ${what}`);
    return undefined;
  };

  const seals = listOf('seals', 20);
  const tones = listOf('tones', 13);
  const guides = section<GuideRule & { draft: boolean }>('guides', (id, r) => {
    const moves = list<{ tone: number; move: number }>(
      r.moves,
      13,
      `${id}.moves`,
      file,
      o,
      ['tone', 'move'],
      (m) =>
        int(m.tone, 1, 13) && int(m.move, -19, 19) ? { tone: m.tone, move: m.move } : undefined,
    );
    if (!moves) return undefined;
    if (new Set(moves.map((m) => m.tone)).size !== 13) {
      bad(id, 'needs one move for each tone from 1 to 13.');
      return undefined;
    }
    if (r.draft !== undefined && typeof r.draft !== 'boolean') {
      bad(id, '`draft` must be true or false.');
      return undefined;
    }
    return {
      draft: r.draft === true,
      moves: moves.sort((a, b) => a.tone - b.tone).map((m) => m.move),
    };
  });
  const analogs = section<AnalogRule>('analogs', (id, r) =>
    int(r.seal_sum, 2, 40) ? { seal_sum: r.seal_sum } : bad(id, 'needs `seal_sum`, 2 to 40.'),
  );
  const antipodes = section<AntipodeRule>('antipodes', (id, r) =>
    int(r.seal_step, 1, 19) ? { seal_step: r.seal_step } : bad(id, 'needs `seal_step`, 1 to 19.'),
  );
  const occults = section<OccultRule>('occults', (id, r) => {
    if (!int(r.seal_sum, 2, 40) || typeof r.flip_tone !== 'boolean')
      return bad(id, 'needs `seal_sum` (2 to 40) and `flip_tone` (true or false).');
    if (!r.flip_tone)
      return r.tone_sum === undefined
        ? { seal_sum: r.seal_sum, flip_tone: false }
        : bad(id, 'has a `tone_sum` but keeps the tone (`flip_tone: false`).');
    return int(r.tone_sum, 2, 26)
      ? { seal_sum: r.seal_sum, flip_tone: true, tone_sum: r.tone_sum }
      : bad(id, 'flips the tone and needs `tone_sum`, 2 to 26.');
  });
  const position_names = section<Record<DreamspellPosition, I18nName>>(
    'position_names',
    (id, r) => {
      const out: Partial<Record<DreamspellPosition, I18nName>> = {};
      for (const p of DREAMSPELL_POSITIONS) {
        const n = dsLabel(r[p]);
        if (!n) return bad(id, `needs a short name for \`${p}\`.`);
        out[p] = n;
      }
      return out as Record<DreamspellPosition, I18nName>;
    },
  );
  const rows = section<Omit<DreamspellRow, keyof RowBase>>('rows', (id, r) => {
    const ref = (
      k: 'guide' | 'analog' | 'antipode' | 'occult' | 'names',
      have: Record<string, unknown>,
    ) => {
      const v = r[k];
      if (v === undefined && k === 'names') return undefined;
      if (typeof v !== 'string' || !Object.hasOwn(have, v)) {
        bad(
          id,
          `\`${k}\` must name a ${k === 'names' ? 'row of `position_names`' : `row of \`${k}s\``} of this file.`,
        );
        return undefined;
      }
      return v;
    };
    const guide = ref('guide', guides);
    const analog = ref('analog', analogs);
    const antipode = ref('antipode', antipodes);
    const occult = ref('occult', occults);
    const names = ref('names', position_names);
    return guide && analog && antipode && occult
      ? { guide, analog, antipode, occult, ...(names !== undefined && { names }) }
      : undefined;
  });
  return seals && tones
    ? {
        hash: contentHash({ dreamspell: doc }),
        seals,
        tones,
        guides,
        analogs,
        antipodes,
        occults,
        position_names,
        rows,
      }
    : undefined;
}

/** The rules of the kernel (`mesoamerican-dreamspell.ts`) and the position names that a Dreamspell row stands for; undefined for an id the file lacks. */
export function dreamspellRow(
  data: DreamspellData,
  id: string,
): { rules: DreamspellRules; names?: DreamspellPositionNamesRow } | undefined {
  const row = Object.hasOwn(data.rows, id) ? data.rows[id] : undefined;
  const guide = row && data.guides[row.guide];
  const analog = row && data.analogs[row.analog];
  const antipode = row && data.antipodes[row.antipode];
  const occult = row && data.occults[row.occult];
  if (!row || !guide || !analog || !antipode || !occult) return undefined;
  const names = row.names === undefined ? undefined : data.position_names[row.names];
  return {
    rules: {
      guide: { moves: guide.moves },
      analog: { seal_sum: analog.seal_sum },
      antipode: { seal_step: antipode.seal_step },
      occult: occult.flip_tone
        ? { seal_sum: occult.seal_sum, flip_tone: true, tone_sum: occult.tone_sum }
        : { seal_sum: occult.seal_sum, flip_tone: false },
    },
    ...(names !== undefined && { names }),
  };
}

/** Read a Mesoamerican chart-data pack's `data` files (`LoadedMethod.data`). `data` is null when `problems` is not empty. */
export function parseMesoamericanData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: MesoamericanChartData | null } {
  const o = new Issues();
  const f = filesByName(files, [...FILES, DREAMSPELL_FILE], o);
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

  const dsFile = f[DREAMSPELL_FILE];
  const dreamspell = dsFile ? parseDreamspell(dsFile, o) : undefined;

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
      // A Dreamspell row is optional; one the file lacks, or a file the pack lacks, is a problem (a bad file is already one).
      const ds = row.dreamspell;
      let dreamspellRow: string | undefined;
      if (ds !== undefined) {
        if (typeof ds !== 'string')
          o.problem(file, `\`${id}.dreamspell\` must name a row of dreamspell.yaml.`);
        else if (!dsFile)
          o.problem(
            file,
            `\`${id}.dreamspell\` names \`${ds}\`, but the pack has no dreamspell.yaml.`,
          );
        else if (dreamspell && !Object.hasOwn(dreamspell.rows, ds))
          o.problem(
            file,
            `\`${id}.dreamspell\` names \`${ds}\`, which dreamspell.yaml does not define.`,
          );
        else dreamspellRow = ds;
      }
      return {
        ...(dreamspellRow !== undefined && { dreamspell: dreamspellRow }),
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
  // `dreamspell.yaml` is in the hash when it is there (ADR-0133): a pack without it hashes as before.
  const docs = Object.fromEntries(
    [...FILES, DREAMSPELL_FILE].flatMap((k) => (f[k] ? [[k, f[k].doc]] : [])),
  );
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
      ...(dreamspell && { dreamspell }),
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
