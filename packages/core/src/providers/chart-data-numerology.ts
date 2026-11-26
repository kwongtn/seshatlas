// Numerology chart-data packs (SPEC §12.8, §12.15, MM.3c): `letters.yaml` (a value for each letter a to z, in as many tables as the
// schools need), `numbers.yaml` (the sets of master numbers, the karmic debt numbers, the pinnacle ages and the pairs of the bridge
// numbers) and `schools.yaml`. Numbers and ids only: the pack holds no meaning of any number. The arithmetic (the reduction, the sums,
// the scopes of a debt, the two methods of the life path, the Y rule) is code (`numerology-kernel.ts`) and a pack cannot add a rule; the
// tables and the constants are data (P4). Same hostile-input rules as the other chart-data packs; a pack here is not partial, so all
// three files and a school are needed. A key of a letter table is a lower-case letter (the id pattern), never an upper-case one.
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
  type SchoolBase,
  schoolsOf,
} from './chart-data.js';
import type { DebtScope, LifePathMethod, YRule } from './numerology-kernel.js';

const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const FILES = ['schools', 'letters', 'numbers'] as const;
/** The file that tells this adapter's pack from another's (`letters` and `schools` are shared with the gematria adapter). */
const TABLE_FILES = ['numbers'] as const;
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

/** The numbers a payload holds, in its order: the names a bridge pair and a debt `from` list may use. */
export const NUMEROLOGY_NUMBERS = [
  'life_path',
  'birthday',
  'expression',
  'soul_urge',
  'personality',
  'maturity',
] as const;
export type NumerologyNumberKey = (typeof NUMEROLOGY_NUMBERS)[number];
export const NUM_Y_RULES = ['consonant', 'vowel'] as const satisfies readonly YRule[];
export const NUM_LIFE_PATH_METHODS = [
  'reduce-parts',
  'sum-digits',
] as const satisfies readonly LifePathMethod[];
export const NUM_DEBT_SCOPES = ['compound', 'any-step'] as const satisfies readonly DebtScope[];
/** The tables of `numbers.yaml`, by id. */
const NUMBER_TABLES = ['master-sets', 'karmic-debt', 'pinnacles', 'bridge-sets'] as const;
/** The pinnacles are four; the payload has four rows. */
const PINNACLE_COUNT = 4;

export interface NumLetterTable {
  id: string;
  name?: I18nName;
  source?: string;
  range: { min: number; max: number };
  /** Lower-case letters that are always a vowel (Y is added by the option `y_rule`; W is never one). */
  vowels: string[];
  /** The value of each letter a to z. */
  values: Record<string, number>;
}
export interface NumMasterSet {
  id: string;
  numbers: number[];
  name?: I18nName;
}
export interface NumBridgeSet {
  id: string;
  pairs: [NumerologyNumberKey, NumerologyNumberKey][];
}
export interface NumKarmicDebt {
  numbers: number[];
  from: NumerologyNumberKey[];
  scopes: DebtScope[];
}
export interface NumPinnacles {
  first_ends_at: number;
  span: number;
  count: number;
}
export interface NumerologySchool extends SchoolBase {
  letters: string;
  masters: string;
  y_rule: YRule;
  life_path_method: LifePathMethod;
  debt_scope: DebtScope;
  cycle_masters: string;
  bridges: string;
}
export interface NumerologyChartData {
  kind: 'numerology';
  hash: string;
  letters: Record<string, NumLetterTable>;
  master_sets: Record<string, NumMasterSet>;
  karmic_debt: NumKarmicDebt;
  pinnacles: NumPinnacles;
  bridge_sets: Record<string, NumBridgeSet>;
  schools: NumerologySchool[];
  default_school: string | null;
}

/** Whether `files` holds a table file of this adapter (`letters` and `schools` alone are shared with other adapters). */
export const hasNumerologyData = (files: Readonly<Record<string, unknown>>) =>
  Object.keys(files).some((f) =>
    (TABLE_FILES as readonly string[]).includes(
      (f.split('/').pop() ?? f).replace(/\.(ya?ml|json)$/i, ''),
    ),
  );

const keyOf = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const intIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const onlyKeys = (o: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(o).every((k) => allowed.includes(k));
const distinct = (a: readonly unknown[]) => new Set(a).size === a.length;
const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): v is T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v);
const listOf = <T>(v: unknown, max: number, ok: (x: unknown) => x is T): T[] | undefined =>
  Array.isArray(v) && v.length <= max && v.every(ok) && distinct(v) ? (v as T[]) : undefined;

/** Read a numerology chart-data pack's `data` files (`LoadedMethod.data`). `data` is null when `problems` is not empty. */
export function parseNumerologyData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: NumerologyChartData | null } {
  const o = new Issues();
  const f = filesByName(files, FILES, o);
  const first = Object.keys(files)[0] ?? '';
  if (o.problems.length === 0)
    for (const n of FILES)
      if (!f[n])
        o.problem(first, `The pack has no \`${n}.yaml\`; a numerology pack needs all three files.`);

  // ---- letters.yaml
  const letters: Record<string, NumLetterTable> = {};
  if (f.letters) {
    const file = f.letters.file;
    const found = entries(f.letters.doc, 'tables', file, o, (id, r) => {
      const h = head(id, r, file, o);
      const where = `\`${id}\``;
      const range = isObj(r.range) && onlyKeys(r.range, ['min', 'max']) ? r.range : undefined;
      const lo = range?.min;
      const hi = range?.max;
      if (!intIn(lo, 1, 9) || !intIn(hi, 1, 9) || lo > hi) {
        o.problem(file, `${where}.range must be \`{ min, max }\`, whole numbers from 1 to 9.`);
        return undefined;
      }
      const vowels = listOf(
        r.vowels,
        24,
        (x): x is string =>
          typeof x === 'string' && x.length === 1 && ALPHABET.includes(x) && x !== 'w' && x !== 'y',
      );
      if (!vowels || vowels.length === 0) {
        o.problem(
          file,
          `${where}.vowels must list one or more different letters a to z (not w or y: the option \`y_rule\` adds y, and w is never a vowel).`,
        );
        return undefined;
      }
      const v = r.values;
      if (
        !isObj(v) ||
        Object.keys(v).length !== ALPHABET.length ||
        !ALPHABET.split('').every((c) => intIn(v[c], lo, hi))
      ) {
        o.problem(
          file,
          `${where}.values must give each of the 26 lower-case letters a to z a whole number from \`range.min\` to \`range.max\`.`,
        );
        return undefined;
      }
      return {
        id,
        ...h,
        range: { min: lo, max: hi },
        vowels,
        values: Object.fromEntries(ALPHABET.split('').map((c) => [c, v[c] as number])),
      };
    });
    Object.assign(letters, found);
    if (Object.keys(found).length === 0) o.problem(file, '`tables` defines nothing.');
  }

  // ---- numbers.yaml
  const acc: {
    master_sets: Record<string, NumMasterSet>;
    karmic_debt: NumKarmicDebt | null;
    pinnacles: NumPinnacles | null;
    bridge_sets: Record<string, NumBridgeSet>;
  } = { master_sets: {}, karmic_debt: null, pinnacles: null, bridge_sets: {} };
  if (f.numbers) {
    const file = f.numbers.file;
    const seen = new Set<string>();
    /** `sets: [{ id, ... }]` of a table: each row read by `row`, ids different, 1 to `MAX_ITEMS` of them. */
    const setsOf = <T extends { id: string }>(
      id: string,
      r: Record<string, unknown>,
      what: string,
      row: (x: Record<string, unknown>) => T | undefined,
    ): Record<string, T> | undefined => {
      const list = r.sets;
      const out: Record<string, T> = {};
      if (!Array.isArray(list) || list.length === 0 || list.length > MAX_ITEMS) {
        o.problem(file, `\`${id}.sets\` must be a list of one to ${MAX_ITEMS} ${what}.`);
        return undefined;
      }
      for (const x of list) {
        const t = isObj(x) ? row(x) : undefined;
        if (!t || Object.hasOwn(out, t.id)) {
          o.problem(
            file,
            `\`${id}.sets\` must hold ${what} with different ids, each as the format describes.`,
          );
          return undefined;
        }
        out[t.id] = t;
      }
      return out;
    };
    entries(f.numbers.doc, 'tables', file, o, (id, r) => {
      seen.add(id);
      head(id, r, file, o);
      if (id === 'master-sets') {
        const sets = setsOf(id, r, 'sets of master numbers', (x) => {
          const name = x.name === undefined ? undefined : i18nName(x.name);
          const numbers = listOf(x.numbers, 20, (n): n is number => intIn(n, 10, 99));
          return onlyKeys(x, ['id', 'numbers', 'name']) &&
            keyOf(x.id) &&
            numbers &&
            (x.name === undefined || name !== undefined)
            ? { id: x.id, numbers, ...(name !== undefined && { name }) }
            : undefined;
        });
        if (sets) acc.master_sets = sets;
      } else if (id === 'karmic-debt') {
        const numbers = listOf(r.numbers, 20, (n): n is number => intIn(n, 10, 99));
        const from = listOf(r.from, NUMEROLOGY_NUMBERS.length, (x): x is NumerologyNumberKey =>
          oneOf(x, NUMEROLOGY_NUMBERS),
        );
        const scopes = listOf(r.scopes, NUM_DEBT_SCOPES.length, (x): x is DebtScope =>
          oneOf(x, NUM_DEBT_SCOPES),
        );
        if (numbers?.length && from?.length && scopes?.length)
          acc.karmic_debt = { numbers, from, scopes };
        else
          o.problem(
            file,
            `\`${id}\` must hold \`numbers\` (whole numbers from 10 to 99), \`from\` (names of the payload's numbers: ${NUMEROLOGY_NUMBERS.join(', ')}) and \`scopes\` (${NUM_DEBT_SCOPES.join(', ')}), each a list of different values.`,
          );
      } else if (id === 'pinnacles') {
        if (intIn(r.first_ends_at, 1, 99) && intIn(r.span, 1, 50) && r.count === PINNACLE_COUNT)
          acc.pinnacles = { first_ends_at: r.first_ends_at, span: r.span, count: r.count };
        else
          o.problem(
            file,
            `\`${id}\` must give \`first_ends_at\` (1 to 99), \`span\` (1 to 50) and \`count\` (${PINNACLE_COUNT}).`,
          );
      } else if (id === 'bridge-sets') {
        const sets = setsOf(id, r, 'sets of pairs', (x) => {
          const pairs = Array.isArray(x.pairs) ? x.pairs : undefined;
          const ok =
            pairs !== undefined &&
            pairs.length >= 1 &&
            pairs.length <= NUMEROLOGY_NUMBERS.length &&
            pairs.every(
              (p) =>
                Array.isArray(p) &&
                p.length === 2 &&
                oneOf(p[0], NUMEROLOGY_NUMBERS) &&
                oneOf(p[1], NUMEROLOGY_NUMBERS) &&
                p[0] !== p[1],
            );
          return onlyKeys(x, ['id', 'pairs']) && keyOf(x.id) && ok
            ? { id: x.id, pairs: pairs as NumBridgeSet['pairs'] }
            : undefined;
        });
        if (sets) acc.bridge_sets = sets;
      } else
        o.problem(
          file,
          `\`${id}\` is not a table of this format (it has ${NUMBER_TABLES.join(', ')}).`,
        );
      return {};
    });
    for (const n of NUMBER_TABLES)
      if (!seen.has(n)) o.problem(file, `\`numbers.yaml\` has no table \`${n}\`.`);
  }

  // ---- schools.yaml
  const { schools, default_school } = schoolsOf(
    f.schools,
    o,
    (id, row, file): Omit<NumerologySchool, keyof SchoolBase> | undefined => {
      const name = (k: string) => `\`${id}.${k}\``;
      const ref = (k: 'letters' | 'masters' | 'cycle_masters' | 'bridges') => {
        const have = {
          letters,
          masters: acc.master_sets,
          cycle_masters: acc.master_sets,
          bridges: acc.bridge_sets,
        }[k] as Record<string, unknown>;
        const v = row[k];
        if (typeof v !== 'string')
          o.problem(file, `${name(k)} must name a table or a row of the pack.`);
        else if (!Object.hasOwn(have, v))
          o.problem(file, `${name(k)} names \`${v}\`, which the pack does not define.`);
        return typeof v === 'string' ? v : '';
      };
      const refs = {
        letters: ref('letters'),
        masters: ref('masters'),
        cycle_masters: ref('cycle_masters'),
        bridges: ref('bridges'),
      };
      const conv = <T extends string>(k: string, allowed: readonly T[]): T => {
        const v = row[k];
        if (oneOf(v, allowed)) return v;
        o.problem(file, `${name(k)} must be one of ${allowed.join(', ')}.`);
        return allowed[0] as T;
      };
      const y_rule = conv('y_rule', NUM_Y_RULES);
      const life_path_method = conv('life_path_method', NUM_LIFE_PATH_METHODS);
      const debt_scope = conv('debt_scope', NUM_DEBT_SCOPES);
      if (acc.karmic_debt && !acc.karmic_debt.scopes.includes(debt_scope))
        o.problem(
          file,
          `${name('debt_scope')} is not one of the scopes of the table \`karmic-debt\`.`,
        );
      return { ...refs, y_rule, life_path_method, debt_scope };
    },
  );
  if (schools.length > MAX_ITEMS) o.problem(f.schools?.file ?? first, 'Too many schools.');
  if (f.schools && (schools.length === 0 || default_school === null) && o.problems.length === 0)
    o.problem(f.schools.file, 'The pack defines no school.');
  if (o.problems.length > 0 || !acc.karmic_debt || !acc.pinnacles)
    return { data: null, problems: o.problems, warnings: o.warnings };
  const docs = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : [])));
  return {
    data: {
      kind: 'numerology',
      hash: contentHash(docs),
      letters,
      master_sets: acc.master_sets,
      karmic_debt: acc.karmic_debt,
      pinnacles: acc.pinnacles,
      bridge_sets: acc.bridge_sets,
      schools,
      default_school,
    },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a numerology pack's data, for the pack loader. */
export function numerologyDataIssues(files: Readonly<Record<string, unknown>>): ChartDataIssues {
  const { problems, warnings } = parseNumerologyData(files);
  return { problems, warnings };
}
