// Gematria chart-data packs (SPEC §12.8, §12.16, MM.3c): `letters.yaml` (the 22 Hebrew letters with their glyphs and five final forms),
// `ciphers.yaml` (the ciphers: a value for each letter, or a substitution of the letters read with another cipher) and `schools.yaml`.
// Numbers and ids only: the pack holds no meaning of a letter or a number and no word with a matching value. The code knows a closed set
// of rules (a `values` cipher with its final forms, and a `substitute` cipher that reads the replaced letters with a named `values`
// cipher); a pack cannot add one. The ids of the letters are the keys of every cipher; a map keyed by a Hebrew letter would fail the id
// pattern, so the glyphs are values. Same hostile-input rules as the other chart-data packs; a pack here is not partial.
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

const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const FILES = ['schools', 'letters', 'ciphers'] as const;
/** The file that tells this adapter's pack from another's (`letters` and `schools` are shared with the numerology adapter). */
const TABLE_FILES = ['ciphers'] as const;
/** The 22 letters of the Hebrew block (U+05D0 to U+05EA) in order, without the five final forms. */
export const HEBREW_LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת';
/** The five final forms, by the glyph of the letter they belong to. */
export const HEBREW_FINALS: Readonly<Record<string, string>> = {
  כ: 'ך',
  מ: 'ם',
  נ: 'ן',
  פ: 'ף',
  צ: 'ץ',
};
const MAX_VALUE = 99_999;

export interface GemLetter {
  id: string;
  /** The letter as written inside a word. */
  glyph: string;
  /** The form at the end of a word, for five letters. */
  final?: string;
}
export interface GemLetterTable {
  id: string;
  name?: I18nName;
  source?: string;
  letters: GemLetter[];
}
interface CipherBase {
  id: string;
  name?: I18nName;
  source?: string;
}
export interface GemValuesCipher extends CipherBase {
  kind: 'values';
  /** `base`: a final form takes the value of its base letter; a map gives the value of each final form (by the id of its base letter). */
  finals: 'base' | Record<string, number>;
  values: Record<string, number>;
}
export interface GemSubstituteCipher extends CipherBase {
  kind: 'substitute';
  /** The `values` cipher that reads the replaced letters (the pack's key is `then`; the data keeps it under another name, which is not a thenable). */
  read_with: string;
  /** Letter id to the letter id that replaces it. */
  pairs: Record<string, string>;
}
export type GemCipher = GemValuesCipher | GemSubstituteCipher;
export interface GemSchool extends SchoolBase {
  letters: string;
  /** Cipher ids in the order of the payload. */
  ciphers: string[];
}
export interface GematriaChartData {
  kind: 'gematria';
  hash: string;
  letters: Record<string, GemLetterTable>;
  ciphers: Record<string, GemCipher>;
  schools: GemSchool[];
  default_school: string | null;
}

/** Whether `files` holds a table file of this adapter (`letters` and `schools` alone are shared with other adapters). */
export const hasGematriaData = (files: Readonly<Record<string, unknown>>) =>
  Object.keys(files).some((f) =>
    (TABLE_FILES as readonly string[]).includes(
      (f.split('/').pop() ?? f).replace(/\.(ya?ml|json)$/i, ''),
    ),
  );

const keyOf = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const valueIn = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_VALUE;
/** A map of at most `MAX_ITEMS` entries whose keys are ids and whose values pass `ok`. */
const mapOf = (m: Record<string, unknown>, ok: (x: unknown) => boolean) =>
  Object.keys(m).length <= MAX_ITEMS && Object.entries(m).every(([k, x]) => keyOf(k) && ok(x));
const onlyKeys = (o: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(o).every((k) => allowed.includes(k));

/** Read a gematria chart-data pack's `data` files (`LoadedMethod.data`). `data` is null when `problems` is not empty. */
export function parseGematriaData(
  files: Readonly<Record<string, unknown>>,
): ChartDataIssues & { data: GematriaChartData | null } {
  const o = new Issues();
  const f = filesByName(files, FILES, o);
  const first = Object.keys(files)[0] ?? '';
  if (o.problems.length === 0)
    for (const n of FILES)
      if (!f[n])
        o.problem(first, `The pack has no \`${n}.yaml\`; a gematria pack needs all three files.`);

  // ---- letters.yaml: the alphabet, a permutation of nothing: exactly the 22 letters in the order of the block
  const letters: Record<string, GemLetterTable> = {};
  if (f.letters) {
    const file = f.letters.file;
    const found = entries(f.letters.doc, 'tables', file, o, (id, r) => {
      const h = head(id, r, file, o);
      const list = r.letters;
      const out: GemLetter[] = [];
      if (Array.isArray(list) && list.length === HEBREW_LETTERS.length)
        for (const x of list) {
          if (
            isObj(x) &&
            onlyKeys(x, ['id', 'glyph', 'final']) &&
            keyOf(x.id) &&
            typeof x.glyph === 'string' &&
            (x.final === undefined || typeof x.final === 'string')
          )
            out.push({
              id: x.id,
              glyph: x.glyph,
              ...(x.final !== undefined && { final: x.final }),
            });
        }
      const ok =
        out.length === HEBREW_LETTERS.length &&
        new Set(out.map((l) => l.id)).size === out.length &&
        out.every(
          (l, i) =>
            l.glyph === HEBREW_LETTERS[i] && (l.final ?? '') === (HEBREW_FINALS[l.glyph] ?? ''),
        );
      if (!ok) {
        o.problem(
          file,
          `\`${id}.letters\` must list the 22 Hebrew letters (U+05D0 to U+05EA) in the order of the block, each with a different id; the final forms are written on kaf, mem, nun, pe and tsadi only.`,
        );
        return undefined;
      }
      return { id, ...h, letters: out };
    });
    Object.assign(letters, found);
    if (Object.keys(found).length === 0) o.problem(file, '`tables` defines nothing.');
  }

  // ---- ciphers.yaml
  const ciphers: Record<string, GemCipher> = {};
  if (f.ciphers) {
    const file = f.ciphers.file;
    const found = entries(f.ciphers.doc, 'tables', file, o, (id, r): GemCipher | undefined => {
      const h = head(id, r, file, o);
      const where = `\`${id}\``;
      if (r.kind === 'values') {
        const v = r.values;
        const fin = r.finals;
        const finals =
          fin === 'base'
            ? ('base' as const)
            : isObj(fin) && mapOf(fin, valueIn)
              ? (fin as Record<string, number>)
              : undefined;
        if (!isObj(v) || !mapOf(v, valueIn) || !finals) {
          o.problem(
            file,
            `${where}: a \`values\` cipher needs \`values\` (a whole number, 0 to ${MAX_VALUE}, for each letter id) and \`finals\` (\`base\`, or a map of letter id to a whole number).`,
          );
          return undefined;
        }
        return { id, ...h, kind: 'values', finals, values: v as Record<string, number> };
      }
      if (r.kind === 'substitute') {
        const p = r.pairs;
        if (!keyOf(r.then) || !isObj(p) || !mapOf(p, keyOf)) {
          o.problem(
            file,
            `${where}: a \`substitute\` cipher needs \`then\` (the id of a \`values\` cipher) and \`pairs\` (a letter id for each letter id).`,
          );
          return undefined;
        }
        return {
          id,
          ...h,
          kind: 'substitute',
          read_with: r.then,
          pairs: p as Record<string, string>,
        };
      }
      o.problem(file, `${where}.kind must be \`values\` or \`substitute\`.`);
      return undefined;
    });
    Object.assign(ciphers, found);
    if (Object.keys(found).length === 0) o.problem(file, '`tables` defines nothing.');
    for (const c of Object.values(found))
      if (c.kind === 'substitute') {
        const target = Object.hasOwn(found, c.read_with) ? found[c.read_with] : undefined;
        if (!target)
          o.problem(
            file,
            `\`${c.id}.then\` names \`${c.read_with}\`, which the file does not define.`,
          );
        else if (target.kind !== 'values')
          o.problem(
            file,
            `\`${c.id}.then\` names \`${c.read_with}\`, which is not a \`values\` cipher (a substitution that leads back to itself, or to another substitution, is refused).`,
          );
      }
  }

  // ---- schools.yaml
  const { schools, default_school } = schoolsOf(
    f.schools,
    o,
    (id, row, file): Omit<GemSchool, keyof SchoolBase> | undefined => {
      const lt = row.letters;
      const table = typeof lt === 'string' && Object.hasOwn(letters, lt) ? letters[lt] : undefined;
      if (typeof lt !== 'string')
        o.problem(file, `\`${id}.letters\` must name a table of the pack.`);
      else if (!table)
        o.problem(file, `\`${id}.letters\` names \`${lt}\`, which the pack does not define.`);
      const list = row.ciphers;
      if (
        !Array.isArray(list) ||
        list.length === 0 ||
        list.length > MAX_ITEMS ||
        !list.every(keyOf) ||
        new Set(list).size !== list.length
      ) {
        o.problem(file, `\`${id}.ciphers\` must list the ids of one or more different ciphers.`);
        return undefined;
      }
      const ids = table?.letters.map((l) => l.id) ?? [];
      const sameIds = (m: Record<string, unknown>) =>
        Object.keys(m).length === ids.length && ids.every((k) => Object.hasOwn(m, k));
      const checked = new Set<string>();
      const check = (cid: string) => {
        if (checked.has(cid)) return;
        checked.add(cid);
        const c = Object.hasOwn(ciphers, cid) ? ciphers[cid] : undefined;
        if (!c) {
          o.problem(file, `\`${id}.ciphers\` names \`${cid}\`, which the pack does not define.`);
          return;
        }
        if (!table) return;
        if (c.kind === 'values') {
          if (!sameIds(c.values))
            o.problem(
              file,
              `The cipher \`${cid}\` must give a value to each of the 22 letter ids of \`${lt}\` and to no other.`,
            );
          if (c.finals !== 'base') {
            const withFinal = new Set(table.letters.filter((l) => l.final).map((l) => l.id));
            if (!Object.keys(c.finals).every((k) => withFinal.has(k)))
              o.problem(
                file,
                `The cipher \`${cid}\` gives a final value to a letter that has no final form in \`${lt}\`.`,
              );
          }
        } else {
          if (!sameIds(c.pairs) || !Object.values(c.pairs).every((x) => ids.includes(x)))
            o.problem(
              file,
              `The cipher \`${cid}\` must replace each of the 22 letter ids of \`${lt}\` by one of them.`,
            );
          check(c.read_with);
        }
      };
      for (const cid of list as string[]) check(cid);
      return { letters: typeof lt === 'string' ? lt : '', ciphers: list as string[] };
    },
  );
  if (schools.length > MAX_ITEMS) o.problem(f.schools?.file ?? first, 'Too many schools.');
  if (f.schools && (schools.length === 0 || default_school === null) && o.problems.length === 0)
    o.problem(f.schools.file, 'The pack defines no school.');
  if (o.problems.length > 0) return { data: null, problems: o.problems, warnings: o.warnings };
  const docs = Object.fromEntries(Object.entries(f).flatMap(([k, v]) => (v ? [[k, v.doc]] : [])));
  return {
    data: {
      kind: 'gematria',
      hash: contentHash(docs),
      letters,
      ciphers,
      schools,
      default_school,
    },
    problems: [],
    warnings: o.warnings,
  };
}

/** Problems and warnings of a gematria pack's data, for the pack loader. */
export function gematriaDataIssues(files: Readonly<Record<string, unknown>>): ChartDataIssues {
  const { problems, warnings } = parseGematriaData(files);
  return { problems, warnings };
}
