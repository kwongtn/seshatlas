// Vedic chart-data packs (SPEC §12.8, §12.13, MM.5a): `rashi.yaml`, `nakshatras.yaml`, `dignities.yaml`, `dasha.yaml`,
// `year-lengths.yaml`, `panchang.yaml` and `schools.yaml`. Names and numbers only: the pack holds no meaning of a
// placement, a dignity, a period or a slot. The angles and the day division are arithmetic (code, `vedic-kernel.ts`);
// the names, the rings of lords with their years, the dignity rows, the orders of the karana, the hours and the slots,
// and the part of the day of each weekday are data (P4). The closed sets the code knows (the four dignity names, the one
// `sub_start`, the two conventions) cannot be extended by a pack. Same hostile-input rules as the other chart-data packs.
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
  note,
  type SchoolBase,
  schoolsOf,
} from './chart-data.js';

const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const FILES = [
  'schools',
  'rashi',
  'nakshatras',
  'dignities',
  'dasha',
  'year-lengths',
  'panchang',
] as const;
/** The files that tell this adapter's pack from another's (`schools` and `year-lengths` are shared with other adapters). */
const TABLE_FILES = ['rashi', 'nakshatras', 'dignities', 'dasha', 'panchang'] as const;
const SINGLE = ['tithi', 'yoga', 'vara', 'hora', 'day-parts', 'choghadiya'] as const;

export const VEDIC_GRAHAS = [
  'sun',
  'moon',
  'mars',
  'mercury',
  'jupiter',
  'venus',
  'saturn',
  'rahu',
  'ketu',
] as const;
export type VedicGraha = (typeof VEDIC_GRAHAS)[number];
/** The four dignity names the code knows. */
export const DIGNITY_NAMES = ['exalted', 'debilitated', 'moolatrikona', 'own'] as const;
export type DignityName = (typeof DIGNITY_NAMES)[number];
export const VEDIC_DAY_BEGINS = ['sunrise', 'midnight'] as const;
export type VedicDayBegins = (typeof VEDIC_DAY_BEGINS)[number];

export const RASHI_COUNT = 12;
export const NAKSHATRA_COUNT = 27;
export const PADA_COUNT = 4;
const MAX_ROWS = 200;
const MAX_LORDS = 20;
const MIN_YEAR_DAYS = 300;
const MAX_YEAR_DAYS = 400;

interface RowBase {
  id: string;
  name?: I18nName;
  source?: string;
}
export interface VedicNamed {
  id: string;
  latin: string;
}
export interface VedicRashi extends RowBase {
  rashis: VedicNamed[];
}
export interface VedicNakshatras extends RowBase {
  nakshatras: VedicNamed[];
}
export interface DignityRow {
  graha: VedicGraha;
  /** 1 = Mesha. */
  sign: number;
  /** Degrees into the sign, from (inclusive) to (exclusive). */
  from: number;
  to: number;
  name: DignityName;
}
export interface VedicDignities extends RowBase {
  rows: DignityRow[];
}
export interface DashaLord {
  id: string;
  graha?: string;
  years: number;
}
export interface VedicDasha extends RowBase {
  total_years: number;
  /** The position in the ring of the lord of nakshatra 1. */
  first_nakshatra_lord: number;
  sub_start: 'parent';
  lords: DashaLord[];
}
export interface YearLength {
  id: string;
  default: boolean;
  days: number;
  names: I18nName;
  source: string;
}
export interface TithiTable extends RowBase {
  pakshas: [string, string];
  /** The names of the first fourteen tithi of a half. */
  names: string[];
  /** The fifteenth of each half, by paksha id. */
  last: Record<string, string>;
}
export interface YogaTable extends RowBase {
  names: string[];
}
export interface KaranaTable extends RowBase {
  movable: string[];
  fixed: { at: number; id: string }[];
}
export interface VaraDay extends VedicNamed {
  lord: string;
}
export interface VaraTable extends RowBase {
  days: VaraDay[];
}
export interface HoraTable extends RowBase {
  cycle: string[];
}
export interface DayPart extends VedicNamed {
  /** The part (1 to 8) of the day for each weekday, Sunday first. */
  part: number[];
}
export interface DayPartsTable extends RowBase {
  rows: DayPart[];
}
export interface ChoghadiyaCycle {
  cycle: string[];
  /** The index in the cycle of the first slot, for each weekday, Sunday first. */
  opener: number[];
}
export interface ChoghadiyaTable extends RowBase {
  day: ChoghadiyaCycle;
  night: ChoghadiyaCycle;
  latin: Record<string, string>;
}
export interface VedicPanchang {
  tithi: TithiTable;
  yoga: YogaTable;
  karana: Record<string, KaranaTable>;
  vara: VaraTable;
  hora: HoraTable;
  dayParts: DayPartsTable;
  choghadiya: ChoghadiyaTable;
}
export interface VedicSchool extends SchoolBase {
  dignities: string;
  karana: string;
  dasha: string;
  conventions: { dasha_system?: string; day_begins?: VedicDayBegins };
}
export interface VedicChartData {
  kind: 'vedic';
  hash: string;
  rashi: VedicRashi;
  nakshatras: VedicNakshatras;
  dignities: Record<string, VedicDignities>;
  dasha: Record<string, VedicDasha>;
  year_lengths: YearLength[];
  panchang: VedicPanchang;
  schools: VedicSchool[];
  default_school: string | null;
}

/** Whether `files` holds any of the table files of this adapter. */
export const hasVedicData = (files: Readonly<Record<string, unknown>>) =>
  Object.keys(files).some((f) =>
    (TABLE_FILES as readonly string[]).includes(
      (f.split('/').pop() ?? f).replace(/\.(ya?ml|json)$/i, ''),
    ),
  );

const keyOf = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const keyList = (v: unknown, n: number): v is string[] =>
  Array.isArray(v) && v.length === n && v.every(keyOf) && new Set(v).size === n;
const onlyKeys = (o: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(o).every((k) => allowed.includes(k));
/** A Latin spelling: one plain line. */
const latinOf = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 60 && /^[A-Za-z][A-Za-z '-]*$/.test(v);

/** `[{ id, latin }]` of exactly `n` distinct ids. */
function namedList(v: unknown, n: number): VedicNamed[] | undefined {
  if (!Array.isArray(v) || v.length !== n) return undefined;
  const out: VedicNamed[] = [];
  for (const row of v) {
    if (!isObj(row) || !onlyKeys(row, ['id', 'latin']) || !keyOf(row.id) || !latinOf(row.latin))
      return undefined;
    out.push({ id: row.id, latin: row.latin });
  }
  return new Set(out.map((x) => x.id)).size === n ? out : undefined;
}

/** Read a Vedic chart-data pack's `data` files (`LoadedMethod.data`). `data` is null when `problems` is not empty. */
export function parseVedicData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: VedicChartData | null } {
  const o = new Issues();
  const f = filesByName(files, FILES, o);
  const first = Object.keys(files)[0] ?? '';
  if (o.problems.length === 0)
    for (const n of FILES)
      if (!f[n])
        o.problem(first, `The pack has no \`${n}.yaml\`; a Vedic pack needs all seven files.`);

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

  const rashiT = take<VedicRashi>('rashi', (id, r, file) => {
    const rashis = namedList(r.rashis, RASHI_COUNT);
    if (!rashis) {
      o.problem(
        file,
        `\`${id}.rashis\` must list ${RASHI_COUNT} different signs \`{ id, latin }\` in order from 0 degrees.`,
      );
      return undefined;
    }
    return { rashis };
  });
  const nakT = take<VedicNakshatras>('nakshatras', (id, r, file) => {
    // The code reads 27 nakshatras of four padas and no other division (the arithmetic is 3/10 of a degree a pada).
    if (r.count !== NAKSHATRA_COUNT || r.padas !== PADA_COUNT) {
      o.problem(
        file,
        `\`${id}\`: \`count\` must be ${NAKSHATRA_COUNT} and \`padas\` ${PADA_COUNT} (the code reads no other division).`,
      );
      return undefined;
    }
    const nakshatras = namedList(r.nakshatras, NAKSHATRA_COUNT);
    if (!nakshatras) {
      o.problem(
        file,
        `\`${id}.nakshatras\` must list ${NAKSHATRA_COUNT} different nakshatras \`{ id, latin }\` in order from 0 degrees.`,
      );
      return undefined;
    }
    return { nakshatras };
  });

  const dignities = take<VedicDignities>('dignities', (id, r, file) => {
    const list = r.rows;
    const rows: DignityRow[] = [];
    const ok =
      Array.isArray(list) &&
      list.length >= 1 &&
      list.length <= MAX_ROWS &&
      list.every((row) => {
        if (!isObj(row) || !onlyKeys(row, ['graha', 'sign', 'from', 'to', 'name'])) return false;
        const { graha, sign, from, to, name } = row;
        if (
          !(VEDIC_GRAHAS as readonly unknown[]).includes(graha) ||
          !intIn(sign, 1, RASHI_COUNT) ||
          typeof from !== 'number' ||
          typeof to !== 'number' ||
          !(from >= 0 && from < to && to <= 30) ||
          !(DIGNITY_NAMES as readonly unknown[]).includes(name)
        )
          return false;
        rows.push({
          graha: graha as VedicGraha,
          sign,
          from,
          to,
          name: name as DignityName,
        });
        return true;
      });
    if (!ok) {
      o.problem(
        file,
        `\`${id}.rows\` must be 1 to ${MAX_ROWS} rows \`{ graha, sign, from, to, name }\`: a graha of the nine, a sign from 1 to 12, degrees with 0 <= from < to <= 30, and one of ${DIGNITY_NAMES.join(', ')}.`,
      );
      return undefined;
    }
    return { rows };
  });

  const dasha = take<VedicDasha>('dasha', (id, r, file) => {
    const { total_years, first_nakshatra_lord, sub_start, lords } = r;
    const ring: DashaLord[] = [];
    const ringOk =
      Array.isArray(lords) &&
      lords.length >= 1 &&
      lords.length <= MAX_LORDS &&
      lords.every((l) => {
        if (!isObj(l) || !onlyKeys(l, ['id', 'graha', 'years']) || !keyOf(l.id)) return false;
        if (l.graha !== undefined && !(VEDIC_GRAHAS as readonly unknown[]).includes(l.graha))
          return false;
        if (typeof l.years !== 'number' || !Number.isFinite(l.years) || l.years <= 0) return false;
        ring.push({
          id: l.id,
          years: l.years,
          ...(typeof l.graha === 'string' && { graha: l.graha }),
        });
        return true;
      }) &&
      new Set(ring.map((l) => l.id)).size === ring.length;
    if (!ringOk) {
      o.problem(
        file,
        `\`${id}.lords\` must be 1 to ${MAX_LORDS} different lords \`{ id, years }\` (a \`graha\` is optional) with a number of years above 0.`,
      );
      return undefined;
    }
    if (
      typeof total_years !== 'number' ||
      Math.abs(ring.reduce((s, l) => s + l.years, 0) - total_years) > 1e-9
    ) {
      o.problem(file, `\`${id}\`: the years of the lords must total \`total_years\`.`);
      return undefined;
    }
    if (!intIn(first_nakshatra_lord, 0, ring.length - 1)) {
      o.problem(
        file,
        `\`${id}.first_nakshatra_lord\` must be a position in the ring (0 to ${ring.length - 1}).`,
      );
      return undefined;
    }
    if (sub_start !== 'parent') {
      o.problem(file, `\`${id}.sub_start\` must be \`parent\` (the only start the code knows).`);
      return undefined;
    }
    return { total_years, first_nakshatra_lord, sub_start, lords: ring };
  });

  // year-lengths.yaml: `year_lengths`, a list of rows (the shape of the Western pack's file of the same name)
  const year_lengths: YearLength[] = [];
  const yl = f['year-lengths'];
  if (yl) {
    const list = yl.doc.year_lengths;
    if (!Array.isArray(list) || list.length < 1 || list.length > MAX_ITEMS)
      o.problem(yl.file, `\`year_lengths\` must be a list of 1 to ${MAX_ITEMS} rows.`);
    else
      for (const row of list) {
        const names = isObj(row) ? i18nName(row.names) : undefined;
        if (
          !isObj(row) ||
          !keyOf(row.id) ||
          names === undefined ||
          !note(row.source) ||
          typeof row.source !== 'string' ||
          (row.default !== undefined && typeof row.default !== 'boolean')
        )
          o.problem(
            yl.file,
            'A year length row needs an `id`, `names`, a `source` note and a `days` (and `default` is true or false).',
          );
        else if (
          typeof row.days !== 'number' ||
          !Number.isFinite(row.days) ||
          row.days < MIN_YEAR_DAYS ||
          row.days > MAX_YEAR_DAYS
        )
          o.problem(
            yl.file,
            `A year length is a number of days from ${MIN_YEAR_DAYS} to ${MAX_YEAR_DAYS}.`,
          );
        else if (year_lengths.some((y) => y.id === row.id))
          o.problem(yl.file, 'Two year length rows share an id.');
        else
          year_lengths.push({
            id: row.id,
            default: row.default === true,
            days: row.days,
            names,
            source: row.source,
          });
      }
    if (o.problems.length === 0 && year_lengths.filter((y) => y.default).length !== 1)
      o.problem(yl.file, 'Exactly one year length row must be `default: true`.');
  }

  // panchang.yaml: the six single tables by their fixed ids, and the karana tables (any other id)
  const panchang = (() => {
    const x = f.panchang;
    if (!x) return undefined;
    const tables = entries(x.doc, 'tables', x.file, o, (id, r) => {
      const h = head(id, r, x.file, o);
      return { id, ...h, r };
    });
    const bad = (id: string, what: string): undefined => {
      o.problem(x.file, `\`${id}\` is not valid: ${what}.`);
      return undefined;
    };
    const one = <T>(
      id: (typeof SINGLE)[number],
      read: (r: Record<string, unknown>) => T | undefined,
    ) => {
      const t = Object.hasOwn(tables, id) ? tables[id] : undefined;
      if (!t) {
        o.problem(x.file, `\`panchang.yaml\` needs a table \`${id}\`.`);
        return undefined;
      }
      const v = read(t.r);
      return v === undefined
        ? undefined
        : { id, ...(t.name && { name: t.name }), ...(t.source && { source: t.source }), ...v };
    };
    const tithi = one('tithi', (r) => {
      const { pakshas, names, last } = r;
      if (r.parts !== 30 || !keyList(pakshas, 2) || !keyList(names, 14) || !isObj(last))
        return bad('tithi', '`parts` 30, two `pakshas`, 14 `names` and a `last` for each half');
      const [a, b] = pakshas as [string, string];
      if (!onlyKeys(last, [a, b]) || !keyOf(last[a]) || !keyOf(last[b]))
        return bad('tithi', '`last` names the fifteenth tithi of each paksha');
      return {
        pakshas: [a, b] as [string, string],
        names: names as string[],
        last: { [a]: last[a] as string, [b]: last[b] as string },
      };
    });
    const yoga = one('yoga', (r) =>
      r.parts === 27 && keyList(r.names, 27)
        ? { names: r.names as string[] }
        : bad('yoga', '`parts` 27 and 27 different `names`'),
    );
    const karana: Record<string, KaranaTable> = {};
    for (const [id, t] of Object.entries(tables)) {
      if ((SINGLE as readonly string[]).includes(id)) continue;
      const { movable, fixed } = t.r;
      const fx: { at: number; id: string }[] = [];
      const ok =
        t.r.parts === 60 &&
        Array.isArray(movable) &&
        movable.length >= 1 &&
        movable.length <= 20 &&
        movable.every(keyOf) &&
        new Set(movable).size === movable.length &&
        Array.isArray(fixed) &&
        fixed.length < 60 &&
        fixed.every((row) => {
          if (
            !isObj(row) ||
            !onlyKeys(row, ['at', 'id']) ||
            !intIn(row.at, 1, 60) ||
            !keyOf(row.id)
          )
            return false;
          fx.push({ at: row.at, id: row.id });
          return true;
        }) &&
        new Set(fx.map((r) => r.at)).size === fx.length &&
        new Set([...fx.map((r) => r.id), ...movable]).size === fx.length + movable.length;
      if (!ok)
        bad(
          id,
          'a karana table has `parts` 60, a list of `movable` names and `fixed` rows `{ at, id }` with each `at` from 1 to 60 once',
        );
      else
        karana[id] = {
          id,
          ...(t.name && { name: t.name }),
          ...(t.source && { source: t.source }),
          movable: movable as string[],
          fixed: fx,
        };
    }
    const vara = one('vara', (r) => {
      const days = Array.isArray(r.days) ? r.days : [];
      const out: VaraDay[] = [];
      for (const d of days)
        if (
          isObj(d) &&
          onlyKeys(d, ['id', 'lord', 'latin']) &&
          keyOf(d.id) &&
          keyOf(d.lord) &&
          latinOf(d.latin)
        )
          out.push({ id: d.id, lord: d.lord, latin: d.latin });
      if (
        out.length !== 7 ||
        days.length !== 7 ||
        new Set(out.map((d) => d.id)).size !== 7 ||
        new Set(out.map((d) => d.lord)).size !== 7 ||
        out.some((d) => !(VEDIC_GRAHAS as readonly string[]).includes(d.lord))
      )
        return bad(
          'vara',
          'seven different weekdays `{ id, lord, latin }`, Sunday first, each with a different graha as its lord',
        );
      return { days: out };
    });
    const hora = one('hora', (r) => {
      if (r.per_day !== 12 || r.per_night !== 12 || !keyList(r.cycle, 7))
        return bad('hora', '`per_day` 12, `per_night` 12 and a `cycle` of seven different grahas');
      return { cycle: r.cycle as string[] };
    });
    const dayParts = one('day-parts', (r) => {
      const rows: DayPart[] = [];
      const ok =
        r.parts === 8 &&
        Array.isArray(r.rows) &&
        r.rows.length >= 1 &&
        r.rows.length <= 10 &&
        r.rows.every((row) => {
          if (
            !isObj(row) ||
            !onlyKeys(row, ['id', 'latin', 'part']) ||
            !keyOf(row.id) ||
            !latinOf(row.latin)
          )
            return false;
          if (
            !Array.isArray(row.part) ||
            row.part.length !== 7 ||
            !row.part.every((p) => intIn(p, 1, 8))
          )
            return false;
          rows.push({ id: row.id, latin: row.latin, part: row.part as number[] });
          return true;
        }) &&
        new Set(rows.map((p) => p.id)).size === rows.length;
      return ok
        ? { rows }
        : bad(
            'day-parts',
            '`parts` 8 and rows `{ id, latin, part }` with seven numbers from 1 to 8 (Sunday first)',
          );
    });
    const cycleOf = (v: unknown): ChoghadiyaCycle | undefined =>
      isObj(v) &&
      onlyKeys(v, ['cycle', 'opener']) &&
      keyList(v.cycle, 7) &&
      Array.isArray(v.opener) &&
      v.opener.length === 7 &&
      v.opener.every((n) => intIn(n, 0, 6))
        ? { cycle: v.cycle as string[], opener: v.opener as number[] }
        : undefined;
    const chog = one('choghadiya', (r) => {
      const day = cycleOf(r.day);
      const night = cycleOf(r.night);
      const latin = isObj(r.latin) ? r.latin : {};
      const names = Object.keys(latin);
      if (
        r.slots !== 8 ||
        !day ||
        !night ||
        names.length > 20 ||
        names.some((k) => !keyOf(k) || !latinOf(latin[k])) ||
        [...(day?.cycle ?? []), ...(night?.cycle ?? [])].some((k) => !Object.hasOwn(latin, k))
      )
        return bad(
          'choghadiya',
          '`slots` 8, a `day` and a `night` of a seven-name `cycle` and seven `opener` numbers from 0 to 6, and `latin` spellings for every name',
        );
      return { day, night, latin: latin as Record<string, string> };
    });
    if (!tithi || !yoga || !vara || !hora || !dayParts || !chog) return undefined;
    if (Object.keys(karana).length === 0) {
      o.problem(x.file, '`panchang.yaml` needs at least one karana table.');
      return undefined;
    }
    const lords = new Set(hora.cycle);
    if (vara.days.some((d) => !lords.has(d.lord)))
      o.problem(x.file, 'The `hora` cycle must hold the lord of every weekday.');
    return { tithi, yoga, karana, vara, hora, dayParts, choghadiya: chog } as VedicPanchang;
  })();

  const rashi = sole('rashi', rashiT, f.rashi?.file);
  const nakshatras = sole('nakshatras', nakT, f.nakshatras?.file);

  const { schools, default_school } = schoolsOf(
    f.schools,
    o,
    (id, row, file): Omit<VedicSchool, keyof SchoolBase> | undefined => {
      // A school names the tables it needs; one the pack lacks (or one of the wrong kind) is a problem, never a guess.
      const ref = (k: string, have: Record<string, unknown>) => {
        const v = row[k];
        if (typeof v !== 'string') o.problem(file, `\`${id}.${k}\` must name a table of the pack.`);
        else if (!Object.hasOwn(have, v))
          o.problem(
            file,
            `\`${id}.${k}\` names \`${v}\`, which the pack does not define (or is not a ${k} table).`,
          );
        return typeof v === 'string' ? v : '';
      };
      const cv = isObj(row.conventions) ? row.conventions : {};
      if (row.conventions !== undefined && !isObj(row.conventions))
        o.problem(file, `\`${id}.conventions\` must be a mapping.`);
      const known = ['dasha_system', 'day_begins'];
      if (Object.keys(cv).some((k) => !known.includes(k)))
        o.problem(
          file,
          `\`${id}.conventions\` has a key the format does not know (allowed: ${known.join(', ')}).`,
        );
      const dashaId = ref('dasha', dasha);
      const conventions: VedicSchool['conventions'] = {};
      if (cv.dasha_system !== undefined) {
        if (cv.dasha_system !== dashaId)
          o.problem(
            file,
            `\`${id}.conventions.dasha_system\` must be the id of the school's own dasha table.`,
          );
        else conventions.dasha_system = dashaId;
      }
      const day = convention(cv, 'day_begins', VEDIC_DAY_BEGINS, id, file, o);
      if (day !== undefined) conventions.day_begins = day;
      return {
        dignities: ref('dignities', dignities),
        karana: ref('karana', panchang?.karana ?? {}),
        dasha: dashaId,
        conventions,
      };
    },
  );
  if (schools.length > MAX_ITEMS) o.problem(f.schools?.file ?? first, 'Too many schools.');
  if (f.schools && (schools.length === 0 || default_school === null) && o.problems.length === 0)
    o.problem(f.schools.file, 'The pack defines no school.');
  if (o.problems.length > 0 || !rashi || !nakshatras || !panchang)
    return { data: null, problems: o.problems, warnings: o.warnings };
  const docs = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : [])));
  return {
    data: {
      kind: 'vedic',
      hash: contentHash(docs),
      rashi,
      nakshatras,
      dignities,
      dasha,
      year_lengths,
      panchang,
      schools,
      default_school,
    },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a Vedic pack's data, for the pack loader. */
export function vedicDataIssues(files: Readonly<Record<string, unknown>>): ChartDataIssues {
  const { problems, warnings } = parseVedicData(files);
  return { problems, warnings };
}
