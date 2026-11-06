// Chart-data packs (ADR-0052): method packs with `adapter: ziwei` or `bazi` whose `data:` files hold the tables a
// chart provider applies (亮度, 辅星/杂曜 placement rules, 四化, 十神 names, 藏干, 纳音, 十二长生) and the named
// schools that combine them. This file is the shared half: reading rules, hostile-input limits, the content hash.
// The ziwei and bazi halves are `chart-data-ziwei.ts` and `chart-data-bazi.ts`. Imports no runtime code besides the
// hash, so the pack loader can use it without a cycle (like `methods/iching-data.ts`, ADR-0042 L3/L4).
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { DataProblem } from '../methods/iching-data.js';

export type { DataProblem };
export type I18nName = string | Record<string, string>;
export interface ChartDataIssues {
  /** Refuse the pack (the loader reports them as `SCHEMA` errors). */
  problems: DataProblem[];
  /** Install anyway (unknown star names: a pack may add stars). */
  warnings: DataProblem[];
}

export const STEMS = '甲乙丙丁戊己庚辛壬癸';
export const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
/** 子丑寅卯辰巳午未申酉戌亥 are the order of every 12-entry list in a pack, and of the `changes` in a payload. */
export const branchIndex = (c: unknown) =>
  typeof c === 'string' && c.length === 1 ? BRANCHES.indexOf(c) : -1;
export const stemIndex = (c: unknown) =>
  typeof c === 'string' && c.length === 1 ? STEMS.indexOf(c) : -1;
/** Index 0..59 of a 干支 in the sexagenary cycle (甲子 = 0), or -1 for a pair that does not exist (甲丑). */
export function ganzhiIndex(gz: unknown): number {
  if (typeof gz !== 'string' || gz.length !== 2) return -1;
  const s = stemIndex(gz[0]);
  const b = branchIndex(gz[1]);
  for (let k = 0; s >= 0 && b >= 0 && k < 6; k++) if ((s + 10 * k) % 12 === b) return s + 10 * k;
  return -1;
}

export const MAX_NODES = 200_000;
export const MAX_ITEMS = 60;
const MAX_NAME = 200;
const MAX_SOURCE = 600;
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
const ID = /^[a-z][a-z0-9-]{0,39}$/;
const LOCALE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
/** No control, format (bidi, ZWJ) or separator characters, and none that could break a Markdown table cell or open a tag (| ` < >). */
const PLAIN = /^[^\p{C}\p{Z}|`<>]+$/u;

export const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reserved keys anywhere, or more than `MAX_NODES` nodes. */
export function hostile(root: unknown): string | null {
  const stack = [root];
  let seen = 0;
  while (stack.length) {
    const v = stack.pop();
    if (++seen > MAX_NODES) return 'The data is too large (more than 200,000 values).';
    if (typeof v !== 'object' || v === null) continue;
    for (const [k, x] of Object.entries(v)) {
      if (FORBIDDEN.has(k))
        return 'The data uses a reserved key (__proto__, constructor or prototype).';
      stack.push(x);
    }
  }
  return null;
}

/** Collects one line per kind of problem per file, at most 40 lines (a hostile table must not become 100,000 issues). */
export class Issues implements ChartDataIssues {
  problems: DataProblem[] = [];
  warnings: DataProblem[] = [];
  private seen = new Set<string>();
  private add(list: DataProblem[], file: string, message: string) {
    const k = `${file}\0${message}`;
    if (this.seen.has(k) || list.length >= 40) return;
    this.seen.add(k);
    list.push({ file, message });
  }
  problem(file: string, message: string) {
    this.add(this.problems, file, message);
  }
  warn(file: string, message: string) {
    this.add(this.warnings, file, message);
  }
}

export const plain = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max && PLAIN.test(v);
/** Free text (a source note): printable, no control characters other than newline and tab. */
export const note = (v: unknown, max = MAX_SOURCE): v is string =>
  typeof v === 'string' && v.length <= max && !/[\p{Cc}\p{Cf}]/u.test(v.replace(/[\n\t]/g, ' '));

/** A short name, or a table of locale -> name (at most 20). */
export function i18nName(v: unknown): I18nName | undefined {
  const line = (s: unknown): s is string =>
    typeof s === 'string' && s.length > 0 && s.length <= MAX_NAME && !/[\p{Cc}\p{Cf}]/u.test(s);
  if (line(v)) return v;
  if (!isObj(v)) return undefined;
  const e = Object.entries(v);
  if (e.length === 0 || e.length > 20 || !e.every(([k, x]) => LOCALE.test(k) && line(x)))
    return undefined;
  return Object.fromEntries(e) as Record<string, string>;
}

/** `id: {…}` entries of `doc[key]`, the id pattern and a count cap checked; `each` parses one entry. */
export function entries<T>(
  doc: Record<string, unknown>,
  key: string,
  file: string,
  out: Issues,
  each: (id: string, v: Record<string, unknown>) => T | undefined,
): Record<string, T> {
  const v = doc[key];
  const res: Record<string, T> = {};
  if (v === undefined) return res;
  if (!isObj(v)) {
    out.problem(file, `\`${key}\` must be a mapping of ids to tables.`);
    return res;
  }
  const keys = Object.keys(v);
  if (keys.length > MAX_ITEMS) out.problem(file, `\`${key}\` has more than ${MAX_ITEMS} entries.`);
  for (const id of keys.slice(0, MAX_ITEMS)) {
    const row = v[id];
    if (!ID.test(id))
      out.problem(
        file,
        `\`${id}\` is not a valid id (lower case letters, digits and hyphens, at most 40).`,
      );
    else if (!isObj(row)) out.problem(file, `\`${key}.${id}\` must be a mapping.`);
    else {
      const r = each(id, row);
      if (r !== undefined) res[id] = r;
    }
  }
  return res;
}

/** The common head of a table or set: `name` (optional) and `source` (optional note). */
export function head(
  id: string,
  row: Record<string, unknown>,
  file: string,
  out: Issues,
): { name?: I18nName; source?: string } {
  const name = row.name === undefined ? undefined : i18nName(row.name);
  if (row.name !== undefined && name === undefined)
    out.problem(file, `\`${id}\`: \`name\` must be short text or a table of locale -> text.`);
  if (row.source !== undefined && !note(row.source))
    out.problem(
      file,
      `\`${id}\`: \`source\` must be plain text of at most ${MAX_SOURCE} characters.`,
    );
  return {
    ...(name !== undefined && { name }),
    ...(typeof row.source === 'string' && note(row.source) && { source: row.source }),
  };
}

/** Which of the pack's data files is which, by file name (any folder, `.yaml`, `.yml` or `.json`). */
export function filesByName(
  files: Readonly<Record<string, unknown>>,
  names: readonly string[],
  out: Issues,
): Record<string, { file: string; doc: Record<string, unknown> } | undefined> {
  const res: Record<string, { file: string; doc: Record<string, unknown> } | undefined> = {};
  for (const file of Object.keys(files).sort()) {
    const base = (file.split('/').pop() ?? file).replace(/\.(ya?ml|json)$/i, '');
    if (!names.includes(base)) continue;
    const doc = files[file];
    if (res[base]) out.problem(file, `Two data files are named \`${base}\`.`);
    else if (!isObj(doc)) out.problem(file, 'The file must be a mapping.');
    else {
      const h = hostile(doc);
      if (h) out.problem(file, h);
      else res[base] = { file, doc };
    }
  }
  return res;
}

/** Stable JSON: object keys sorted, so the hash does not depend on YAML key order or formatting. */
function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (isObj(v))
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canon(v[k])}`)
      .join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}

/** 16 hex characters of the SHA-256 of the pack's chart-data files (the cache key and the snapshot carry it). */
export const contentHash = (docs: Record<string, unknown>) =>
  bytesToHex(sha256(utf8ToBytes(canon(docs)))).slice(0, 16);

export interface SchoolBase {
  id: string;
  name: I18nName;
  description?: I18nName;
  source?: string;
}

/** `schools.yaml` head: `default` (a school id) and the schools; `refs` are table/set references checked by the caller. */
export function schoolsOf<C>(
  doc: { file: string; doc: Record<string, unknown> } | undefined,
  out: Issues,
  parseOne: (id: string, row: Record<string, unknown>, file: string) => C | undefined,
): { schools: (C & SchoolBase)[]; default_school: string | null } {
  if (!doc) return { schools: [], default_school: null };
  const { file } = doc;
  const found = entries(doc.doc, 'schools', file, out, (id, row) => {
    const h = head(id, row, file, out);
    const description = row.description === undefined ? undefined : i18nName(row.description);
    if (row.description !== undefined && description === undefined)
      out.problem(
        file,
        `\`${id}\`: \`description\` must be short text or a table of locale -> text.`,
      );
    const rest = parseOne(id, row, file);
    return rest === undefined
      ? undefined
      : {
          id,
          ...rest,
          name: h.name ?? id,
          ...(description !== undefined && { description }),
          ...(h.source !== undefined && { source: h.source }),
        };
  });
  const schools = Object.values(found);
  const d = doc.doc.default;
  let default_school: string | null = null;
  if (d !== undefined) {
    if (typeof d === 'string' && Object.hasOwn(found, d)) default_school = d;
    else out.problem(file, '`default` must name a school defined in the same file.');
  } else if (schools[0]) default_school = schools[0].id;
  return { schools, default_school };
}

/** A boolean / enum convention, checked; anything else is a problem. */
export function convention<T extends string | boolean>(
  row: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  id: string,
  file: string,
  out: Issues,
): T | undefined {
  const v = row[key];
  if (v === undefined) return undefined;
  if ((allowed as readonly unknown[]).includes(v)) return v as T;
  out.problem(
    file,
    `\`${id}.conventions.${key}\` must be one of ${allowed.map(String).join(', ')}.`,
  );
  return undefined;
}

/** The school a call uses: the named one, else the pack's default. `undefined` = a name the pack lacks. `null` = no schools at all. */
export function pickSchool<S extends { id: string }>(
  data: { schools: readonly S[]; default_school: string | null },
  id: string | undefined,
): S | null | undefined {
  const want = id ?? data.default_school;
  if (want === null || want === undefined) return null;
  return data.schools.find((s) => s.id === want);
}
